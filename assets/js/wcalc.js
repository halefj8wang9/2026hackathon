// Mirai Workers - financial helpers built on the shared MiraiCalc engine.
// No invented tax or insurance rates: deductions remain worker-entered
// estimates. Personal expenses never double-count employer-covered costs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(require('./calc.js')); }
  else { root.MiraiWCalc = factory(root.MiraiCalc); }
}(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var _fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function fy(n) { return '¥' + _fmt.format(Math.round(Math.abs(n))); }

  var PKEYS = ['housing', 'utilities', 'transport', 'food', 'mobile', 'healthcare', 'personal', 'remittance', 'debt', 'other'];
  var OVERLAP = ['housing', 'utilities', 'transport'];
  function num(v) { var p = C.parseField(v == null ? '' : v); return p.provided && !p.invalid ? p.value : null; }

  // Merge the employer-listed living costs with the worker's personal
  // expense profile. An expense the employer already lists can be marked
  // 'employerProvided'; it is then excluded from the personal sum so the same
  // cost is never counted twice.
  function personalExpenses(offer) {
    var o = C.parseInputs((offer && offer.inputs) || {});
    var empH = o.housing.value, empU = o.utilities.value, empT = o.transport.value;
    var exp = (offer && offer.expenses) || {};
    var items = [], personalSum = 0, excludedSum = 0;
    PKEYS.forEach(function (k) {
      var amount = 0, provided = false, excluded = false, fromEmployer = false;
      if (OVERLAP.indexOf(k) >= 0) {
        var cell = exp[k] || {};
        var amt = num(cell.amount);
        var inOffer = k === 'housing' ? empH : k === 'utilities' ? empU : empT;
        if (cell.employerProvided && inOffer > 0) {
          excluded = true; excludedSum += inOffer;
          amount = inOffer; provided = true; fromEmployer = true;
        } else if (amt != null) { amount = amt; provided = true; }
      } else {
        var v = num(exp[k]);
        if (v != null) { amount = v; provided = true; }
      }
      if (provided && !excluded) personalSum += amount;
      items.push({ key: k, amount: amount, provided: provided, excluded: excluded, fromEmployer: fromEmployer });
    });
    // living costs as the worker actually carries them: employer-listed
    // living + personal extras except excluded overlaps
    var employerLiving = empH + empU + empT;
    return { items: items, personalSum: personalSum, excludedSum: excludedSum, employerLiving: employerLiving, totalLiving: employerLiving + personalSum };
  }

  // Full worker income picture for one offer.
  function incomeSummary(offer) {
    var o = C.parseInputs((offer && offer.inputs) || {});
    var sc = C.scenarios(o);
    var pe = personalExpenses(offer);
    var goals = arguments.length > 1 ? arguments[1] : null;
    var remit = num(goals && goals.remittanceMonthly)
    // no-overtime is the worker-safe scenario, overtime the optimistic one
    var remN = sc.withoutOT.remaining - pe.personalSum;
    var remW = sc.withOT.remaining - pe.personalSum;
    var remitEach = remit == null ? 0 : remit;
    return {
      base: o.base.value, overtime: o.overtime.value, hasOT: o.overtime.provided && o.overtime.value > 0,
      takeN: sc.withoutOT.takeHome, takeW: sc.withOT.takeHome,
      dedN: sc.withoutOT.deductions, dedW: sc.withOT.deductions,
      remainingN: remN, remainingW: remW,
      personal: pe,
      // Remittance is already a personal expense line - never subtract it twice.
      saveMonthly: remN, saveAnnual: remN * 12, remitEach: remitEach,
      saveMonthlyW: remW,
      deficit: remN < 0, deficitW: remW < 0
    };
  }

  // Whether this offer supports the worker's goals under current assumptions.
  function goalsSummary(offer, goals) {
    var s = incomeSummary(offer, goals || {});
    goals = goals || {};
    var out = { monthlySavePossible: s.saveMonthly, goals: [] };
    function gnum(v) { return num(v); }
    var mSave = gnum(goals.monthlySave), reloc = gnum(goals.relocationCost), fund = gnum(goals.emergencyFund), annual = gnum(goals.annualSave);
    if (mSave != null && mSave > 0) out.goals.push({ id: 'monthlySave', target: mSave, reachable: s.saveMonthly >= mSave, note: { possible: Math.round(s.saveMonthly) } });
    if (annual != null && annual > 0) out.goals.push({ id: 'annualSave', target: annual, reachable: s.saveAnnual >= annual, note: { possible: Math.round(s.saveAnnual) } });
    if (fund != null && fund > 0) {
      var months = s.saveMonthly > 0 ? Math.ceil(fund / s.saveMonthly) : null;
      out.goals.push({ id: 'emergencyFund', target: fund, reachable: s.saveMonthly > 0, months: months });
    }
    if (reloc != null && reloc > 0) {
      var m2 = s.saveMonthly > 0 ? Math.ceil(reloc / s.saveMonthly) : null;
      out.goals.push({ id: 'relocation', target: reloc, reachable: s.saveMonthly > 0, months: m2 });
    }
    var other = gnum(goals.otherGoal);
    if (other != null && other > 0) {
      var m3 = s.saveMonthly > 0 ? Math.ceil(other / s.saveMonthly) : null;
      out.goals.push({ id: 'other', target: other, name: goals.otherGoalName || '', reachable: s.saveMonthly > 0, months: m3 });
    }
    return out;
  }

  // Worker health check: distinguishes confirmed financial problems from
  // configurable preferences and informational notes. Never labels employers.
  function whealth(offer, goals, thresholds, priorities) {
    thresholds = thresholds || { otShare: 25, housingShare: 45 };
    var th = thresholds;
    var o = C.parseInputs((offer && offer.inputs) || {});
    var s = incomeSummary(offer, goals || {});
    var fns = [];
    function add(sev, id, vars) { fns.push({ sev: sev, id: id, vars: vars || {} }); }
    var baseOk = o.base.provided && !o.base.invalid && o.base.value > 0;
    if (!baseOk) add('problem', 'w.base-missing', {});
    if (baseOk && s.remainingN < 0) add('problem', 'w.deficit', { x: fy(s.remainingN) });
    if (baseOk && s.remainingW < 0) add('problem', 'w.deficitW', { x: fy(s.remainingW) });
    var dedMiss = [];
    if (!o.taxesW.provided) dedMiss.push(1);
    if (!o.insuranceW.provided) dedMiss.push(1);
    if (baseOk && dedMiss.length) add('info', 'w.missing-ded', {});
    if (baseOk) {
      var share = s.base + s.overtime > 0 ? s.overtime / (s.base + s.overtime) * 100 : 0;
      if (share > th.otShare) add('preference', 'w.ot-share', { pct: Math.round(share), th: th.otShare });
      if (s.takeN > 0 && offer.inputs && C.parseField(offer.inputs.housing).value / s.takeN * 100 > th.housingShare) add('preference', 'w.housing-share', { pct: Math.round(C.parseField(offer.inputs.housing).value / s.takeN * 100), th: th.housingShare });
    }
    var expKeys = ['food'];
    var missExp = expKeys.filter(function (k) { return !(offer.expenses && num(offer.expenses[k]) != null); });
    if (missExp.length) add('info', 'w.missing-exp', {});
    if (offer.snapshotSelected && offer.snapshotModes && (offer.snapshotModes.housing === 'allow' || offer.snapshotModes.transport === 'allow')) add('info', 'w.allow-note', {});
    if (goals) {
      var reloc = num(goals.relocationCost);
      if (reloc == null) add('info', 'w.reloc-unset', {});
      else if (reloc > 0 && s.saveMonthly <= 0) add('preference', 'w.reloc-unreachable', {});
      var ms = num(goals.monthlySave);
      if (ms != null && ms > 0 && s.saveMonthly < ms) add('preference', 'w.save-gap', { x: fy(ms - s.saveMonthly) });
    }
    if (baseOk && !dedMiss.length) add('ok', 'w.ready', {});
    var counts = { problem: 0, preference: 0, info: 0, ok: 0 };
    fns.forEach(function (f) { counts[f.sev]++; });
    return { findings: fns, counts: counts, worst: counts.problem ? 'problem' : counts.preference ? 'preference' : 'ok' };
  }

  return { personalExpenses: personalExpenses, incomeSummary: incomeSummary, goalsSummary: goalsSummary, whealth: whealth, PERSONAL_KEYS: PKEYS, OVERLAP_KEYS: OVERLAP, num: num };
}));