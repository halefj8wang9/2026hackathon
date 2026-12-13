// Mirai — centralized deterministic calculation engine (v3, platform).
// Pure functions only. No AI, no invented tax rates, no network calls.
// Every deduction is an employer-entered estimate; Mirai never computes Japanese taxes.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiCalc = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_MONEY = 99999999;      // yen, hard reject above
  var MAX_BASE = 9999999;        // yen/month, reject beyond
  var MAX_WORKERS = 99999;

  // ---------- parsing: missing is not zero ----------
  function parseField(raw) {
    if (raw == null) return { value: 0, provided: false, invalid: false };
    var s = String(raw).replace(/[,¥%\s]/g, '').trim();
    if (s === '') return { value: 0, provided: false, invalid: false };
    // Strict well-formed-number check - no permissive prefix parsing.
    if (!/^\d+(\.\d+)?$/.test(s)) return { value: 0, provided: false, invalid: true };
    var n = Number(s);
    if (!isFinite(n) || n < 0) return { value: 0, provided: false, invalid: true };
    return { value: n, provided: true, invalid: false };
  }

  var INPUT_FIELDS = ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'];
  function parseInputs(raw) {
    raw = raw || {};
    var o = {};
    INPUT_FIELDS.forEach(function (k) { o[k] = parseField(raw[k]); });
    return o;
  }
  function values(o) {
    var v = {};
    INPUT_FIELDS.forEach(function (k) { v[k] = o[k].value; });
    return v;
  }
  // Fields whose absence overstates the worker's result. N-scenario deductions
  // are optional (fallback = same as with-OT, labeled).
  var CORE_FIELDS = ['taxesW', 'insuranceW', 'housing', 'utilities', 'transport'];
  function missingCore(o) {
    var m = [], invalid = [];
    CORE_FIELDS.forEach(function (k) {
      if (o[k].invalid) invalid.push(k);
      else if (!o[k].provided) m.push(k);
    });
    if (o.base.invalid) invalid.push('base'); else if (!o.base.provided) m.push('base');
    return { missing: m, invalid: invalid };
  }

  function living(o) { return o.housing.value + o.utilities.value + o.transport.value; }

  // Effective deduction rate from the with-overtime entries only (for display).
  function effectiveRateW(o) {
    var g = o.base.value + o.overtime.value;
    return g > 0 ? (o.taxesW.value + o.insuranceW.value) / g : 0;
  }
  // Marginal rate applied to salary increases and taxable allowances.
  // Separate employer estimate when provided; otherwise falls back to the
  // with-OT effective rate — always labeled in the UI.
  function marginalRate(o, adv) {
    if (adv && adv.marginalPct && adv.marginalPct.provided && isFinite(adv.marginalPct.value)) {
      return { rate: adv.marginalPct.value / 100, source: 'entered' };
    }
    return { rate: effectiveRateW(o), source: 'effective' };
  }

  // ---------- scenarios ----------
  function scenario(o, withOT) {
    var gross = o.base.value + (withOT ? o.overtime.value : 0);
    var taxes, insurance, dedNote = null;
    if (withOT) {
      taxes = o.taxesW.value; insurance = o.insuranceW.value;
    } else {
      var sepT = o.taxesN.provided && !o.taxesN.invalid;
      var sepI = o.insuranceN.provided && !o.insuranceN.invalid;
      taxes = sepT ? o.taxesN.value : o.taxesW.value;
      insurance = sepI ? o.insuranceN.value : o.insuranceW.value;
      if (!sepT || !sepI) dedNote = 'same-as-wot'; // employer did not enter separate estimate
    }
    var deductions = taxes + insurance;
    var takeHome = Math.max(0, gross - deductions);
    var liv = living(o);
    return {
      withOT: !!withOT, gross: gross, taxes: taxes, insurance: insurance,
      deductions: deductions, takeHome: takeHome, living: liv,
      housing: o.housing.value, utilities: o.utilities.value, transport: o.transport.value,
      remaining: takeHome - liv, dedNote: dedNote, rateW: effectiveRateW(o)
    };
  }
  function scenarios(o) { return { withOT: scenario(o, true), withoutOT: scenario(o, false) }; }

  // ---------- proposed arrangement ----------
  function arrClean(arr) {
    arr = arr || {};
    ['salary', 'housing', 'transport'].forEach(function (k) {
      var n = parseFloat(String(arr[k] == null ? '' : arr[k]).replace(/[,¥\s]/g, ''));
      arr[k] = !isFinite(n) || n < 0 ? 0 : n;
    });
    return arr;
  }

  // Worker net gain for one support lever, honoring reimbursement caps.
  // mode 'reimb': reduces the worker's out-of-pocket cost; cannot exceed that
  //   expense (expense reimbursements are not income).
  // mode 'allow': cash allowance; treated as taxable income at the marginal rate.
  function supportOutcome(mode, face, expense, mr) {
    if (mode === 'reimb') {
      var counted = Math.min(face, expense);
      return { mode: 'reimb', counted: counted, overCap: Math.max(0, face - expense), net: counted, taxPart: 0 };
    }
    return { mode: 'allow', counted: face, overCap: 0, net: face * (1 - mr), taxPart: face * mr };
  }

  function applyArrangement(o, arr, imp) {
    arr = arrClean({ salary: arr.salary, housing: arr.housing, transport: arr.transport });
    imp = imp || {};
    var m = marginalRate(o, { marginalPct: imp.marginalPct });
    var mr = m.rate;
    var on = imp.oncostPct && imp.oncostPct.provided ? imp.oncostPct.value : 0;

    var housingExp = o.housing.value, transportExp = o.transport.value;
    var hOut = supportOutcome(imp.housing && imp.housing.mode, arr.housing, housingExp, mr);
    var tOut = supportOutcome(imp.transport && imp.transport.mode, arr.transport, transportExp, mr);

    var raiseNet = arr.salary * (1 - mr);
    var raiseTax = arr.salary * mr;

    // Employer cost: face amounts + employer contributions on the raise.
    var employerContribution = arr.salary * on / 100;
    var cost = {
      salary: arr.salary,
      employerContribution: employerContribution,
      supports: arr.housing + arr.transport,
      perMonth: arr.salary + employerContribution + arr.housing + arr.transport,
      perYear: 0,
      oncostMissing: !!(arr.salary > 0 && !(imp.oncostPct && imp.oncostPct.provided))
    };
    cost.perYear = cost.perMonth * 12;

    var worker = {
      fromSalary: raiseNet,
      fromHousing: hOut.net,
      fromTransport: tOut.net,
      perMonth: raiseNet + hOut.net + tOut.net,
      perYear: 0,
      supportCounted: hOut.counted + tOut.counted,
      supportFace: arr.housing + arr.transport,
      supportOverCap: hOut.overCap + tOut.overCap,
      supportTax: hOut.taxPart + tOut.taxPart,
      housingMode: hOut.mode, transportMode: tOut.mode
    };
    worker.perYear = worker.perMonth * 12;

    function propSc(withOT) {
      var baseSc = scenario(o, withOT);
      var allowanceGross = (hOut.mode === 'allow' ? arr.housing : 0) + (tOut.mode === 'allow' ? arr.transport : 0);
      var gross = baseSc.gross + arr.salary + allowanceGross;
      var deductions = baseSc.deductions + raiseTax + worker.supportTax;
      return { withOT: !!withOT, gross: gross, deductions: deductions, dedNote: baseSc.dedNote,
        remaining: baseSc.remaining + worker.perMonth };
    }
    var hasAmounts = arr.salary > 0 || arr.housing > 0 || arr.transport > 0;
    return {
      arr: arr, marginalRate: mr, marginalSource: m.source,
      proposed: { withOT: propSc(true), withoutOT: propSc(false) },
      employerCost: cost, workerGain: worker, hasAmounts: hasAmounts
    };
  }

  // ---------- optimizer v2: three genuinely distinct arrangements ----------
  // Returns { options:[{name:'maxBenefit'|'salaryFocused'|'balanced', ...}], rankable, ... }
  function optimize(o, budget, avail, adv, opt) {
    opt = opt || {};
    var precision = opt.precision === 5000 || opt.precision === 100 || opt.precision === 500 ? opt.precision : 1000;
    budget = Math.max(0, +budget || 0);
    avail = avail || {};
    var m = marginalRate(o, { marginalPct: adv.marginalPct });
    var mr = m.rate;
    var on = adv.oncostPct && adv.oncostPct.provided ? adv.oncostPct.value : 0;
    var salCostK = 1 + on / 100;

    var en = ['salary', 'housing', 'transport'].filter(function (k) {
      return avail[k] && avail[k].enabled && (+avail[k].max || 0) > 0;
    });
    if (budget <= 0 || en.length === 0) return { options: [], rankable: false, rate: mr };

    var step = precision;
    if (budget > 60000) step = Math.max(step, 5000);
    if (budget > 0 && budget < step) step = 1000;
    function capF(k) {
      var raw = (+avail[k].max || 0);
      // Reimbursement faces never exceed the eligible expense on file.
      if (k !== 'salary' && avail[k].mode !== 'allow') {
        var exp = k === 'housing' ? o.housing.value : o.transport.value;
        raw = Math.min(raw, exp);
      }
      return Math.floor(raw / step) * step;
    }
    var capS = avail.salary && avail.salary.enabled ? Math.min(capF('salary'), Math.floor(budget / salCostK / step) * step) : 0;
    var capH = avail.housing && avail.housing.enabled ? Math.min(capF('housing'), Math.floor(budget / step) * step) : 0;
    var capT = avail.transport && avail.transport.enabled ? Math.min(capF('transport'), Math.floor(budget / step) * step) : 0;

    function costOf(s, h, t) { return s * salCostK + h + t; }
    function gainOf(s, h, t) {
      return s * (1 - mr) +
        supportOutcome(avail.housing && avail.housing.mode, h, o.housing.value, mr).net +
        supportOutcome(avail.transport && avail.transport.mode, t, o.transport.value, mr).net;
    }

    var total = (capS / step + 1) * (capH / step + 1) * (capT / step + 1);
    var approximate = false;
    if (total > 400000) { var bumped = Math.ceil(Math.pow(total, 1 / 3) / 1000) * step || step; if (bumped > step) { approximate = true; step = bumped; } }

    function scan(pred) {
      var best = null;
      for (var s = 0; s <= capS; s += step)
        for (var h = 0; h <= capH; h += step)
          for (var t = 0; t <= capT; t += step) {
            if (s === 0 && h === 0 && t === 0) continue;
            var c = costOf(s, h, t);
            if (c > budget + 1e-9) continue;
            if (!pred(s, h, t)) continue;
            var g = gainOf(s, h, t);
            if (!best || g > best.gain + 1e-9 || (Math.abs(g - best.gain) < 1e-9 && c < best.cost))
              best = { salary: s, housing: h, transport: t, gain: g, cost: c };
          }
      return best;
    }

    var maxBenefit = scan(function () { return true; });
    var salaryFocused = scan(function (s, h, t) { return s > 0 && h === 0 && t === 0; });
    if (!salaryFocused) salaryFocused = scan(function (s, h, t) { return s > 0 && (h + t) <= costOf(s, 0, 0); });
    var housingFocused = scan(function (s, h, t) { return s === 0 && h > 0 && t <= h; });
    var balanced = scan(function (s, h, t) { return s > 0 && (h > 0 || t > 0); });

    var seen = {}, options = [];
    [[maxBenefit, 'maxBenefit'], [salaryFocused, 'salaryFocused'], [housingFocused, 'housingFocused'], [balanced, 'balanced']].forEach(function (pair) {
      var op = pair[0];
      if (!op) return;
      var key = op.salary + '|' + op.housing + '|' + op.transport;
      if (seen[key]) return;
      seen[key] = true;
      op.name = pair[1];
      var res = applyArrangement(o, op, {
        housing: avail.housing || {}, transport: avail.transport || {},
        oncostPct: adv.oncostPct, marginalPct: adv.marginalPct
      });
      op.worker = res.workerGain; op.employer = res.employerCost;
      options.push(op);
    });

    // Compensation efficiency: worker benefit per yen of employer cost.
    // Null when the arrangement costs nothing (undefined ratio, not 'free').
    options.forEach(function (op) { op.efficiency = op.cost > 1e-9 ? op.gain / op.cost : null; });

    // Which limits hold each arrangement back. Lets the UI explain, per option,
    // which constraint prevents a bigger improvement instead of hand-waving it.
    var capInfo = {
      salary: { cap: capS, max: +((avail.salary && avail.salary.max) || 0), expense: null },
      housing: { cap: capH, max: +((avail.housing && avail.housing.max) || 0), expense: o.housing.value },
      transport: { cap: capT, max: +((avail.transport && avail.transport.max) || 0), expense: o.transport.value }
    };
    options.forEach(function (op) {
      var binds = [];
      if (op.salary > 0 && capS > 0 && op.salary >= capS - 1e-9) binds.push('salary');
      if (op.housing > 0 && capH > 0 && op.housing >= capH - 1e-9) binds.push('housing');
      if (op.transport > 0 && capT > 0 && op.transport >= capT - 1e-9) binds.push('transport');
      if (budget - op.cost < step - 1e-9 || budget - op.cost <= 1e-9) binds.push('budget');
      op.binds = binds;
    });
    options.sort(function (a, b) { return b.gain - a.gain || a.cost - b.cost; });

    // Salary-only benchmark: the best arrangement that uses only a raise,
    // under the same budget. Every card is compared against it.
    var benchmarkOp = options.find(function (op2) { return op2.name === 'salaryFocused'; }) || null;

    var miss = missingCore(o);
    var dedMissing = miss.missing.indexOf('taxesW') >= 0 || miss.missing.indexOf('insuranceW') >= 0 ||
                     miss.invalid.indexOf('taxesW') >= 0 || miss.invalid.indexOf('insuranceW') >= 0;
    var salaryPossible = avail.salary && avail.salary.enabled && (+avail.salary.max || 0) > 0;
    var oncostMissing = salaryPossible && !(adv.oncostPct && adv.oncostPct.provided);
    var marginalMissing = salaryPossible && !(adv.marginalPct && adv.marginalPct.provided);
    // No "best" claim when deduction estimates, employer contribution, or the
    // marginal rate on raises is unknown and a raise is on the table.
    var rankable = !(dedMissing || oncostMissing || marginalMissing);
    options.forEach(function (op, i) { op.best = rankable && i === 0 && op.name === 'maxBenefit'; });

    return { options: options, rankable: rankable, rate: mr, rateSource: m.source,
      dedMissing: dedMissing, oncostMissing: oncostMissing, marginalMissing: marginalMissing,
      benchmark: benchmarkOp, levers: capInfo, step: step, precision: precision, approximate: approximate, remainingBudgetHint: null };
  }

  // ---------- compensation frontier ----------
  // For every budget point: the best salary-only arrangement vs the best
  // arrangement overall, under the same levers and contribution settings.
  function frontier(o, avail, adv, points) {
    points = points && points.length ? points : [5000, 10000, 15000, 20000, 25000, 30000, 40000];
    var salOnly = { salary: (avail && avail.salary) || {}, housing: { enabled: false, max: 0 }, transport: { enabled: false, max: 0 } };
    return points.map(function (b) {
      var optR = optimize(o, b, avail, adv);
      var salR = optimize(o, b, salOnly, adv);
      function firstGain(r) { return r.options && r.options.length ? r.options[0] : null; }
      var optBest = firstGain(optR);
      var salBest = firstGain(salR);
      return {
        budget: b,
        salaryOnly: salBest ? salBest.gain : 0,
        salaryOnlyCost: salBest ? salBest.cost : 0,
        optimized: optBest ? optBest.gain : 0,
        optimizedCost: optBest ? optBest.cost : 0,
        diff: (optBest ? optBest.gain : 0) - (salBest ? salBest.gain : 0)
      };
    });
  }

  // ---------- sensitivity: outcomes under deduction-rate what-ifs ----------
  // Tax/insurance estimates carry uncertainty. This shows how the selected
  // arrangement moves when the marginal deduction rate shifts by +/- deltaPts
  // percentage points. It is an explicit what-if display, never a prediction.
  function sensitivity(o, arr, imp, deltaPts) {
    var d = deltaPts == null ? 5 : Math.abs(deltaPts);
    var m = marginalRate(o, { marginalPct: imp.marginalPct });
    var base = m.rate;
    function at(rate) {
      var r = applyArrangement(o, arr, {
        housing: imp.housing || {}, transport: imp.transport || {},
        oncostPct: imp.oncostPct, marginalPct: { value: rate * 100, provided: true, invalid: false }
      });
      return { rate: rate, workerGainMo: r.workerGain.perMonth,
        remainingN: r.proposed.withoutOT.remaining, remainingW: r.proposed.withOT.remaining };
    }
    var pts = [Math.max(0, base - d / 100), base, Math.min(1, base + d / 100)];
    return { baseRate: base, baseSource: m.source, deltaPts: d, points: pts.map(at) };
  }

  // ---------- does the recommended arrangement change with the rate? ----------
  // Re-optimizes at -delta/base/+delta deduction-rate points and reports whether
  // the winning amounts move. Keeps every constraint identical; only the rate shifts.
  function sensitivityRanking(o, budget, avail, adv, deltaPts) {
    var d = deltaPts == null ? 5 : Math.abs(deltaPts);
    var m = marginalRate(o, { marginalPct: adv && adv.marginalPct });
    var base = m.rate;
    function topAt(rate) {
      var r = optimize(o, budget, avail, { oncostPct: adv.oncostPct, marginalPct: { value: rate * 100, provided: true, invalid: false } });
      var t = r.options && r.options.length ? r.options[0] : null;
      return t ? { salary: t.salary, housing: t.housing, transport: t.transport, gain: t.gain, name: t.name } : null;
    }
    var low = topAt(Math.max(0, base - d / 100));
    var mid = topAt(base);
    var high = topAt(Math.min(1, base + d / 100));
    function eq(a, b) { return a && b && a.salary === b.salary && a.housing === b.housing && a.transport === b.transport; }
    return {
      low: low, mid: mid, high: high, baseRate: base, baseSource: m.source, deltaPts: d,
      recommendationChanges: !(eq(low, mid) && eq(mid, high))
    };
  }

  // ---------- does the recommended arrangement change with the rate? ----------
  // Re-optimizes at -delta/base/+delta deduction-rate points and reports whether
  // the winning amounts move. Keeps every constraint identical; only the rate shifts.
  function sensitivityRanking(o, budget, avail, adv, deltaPts) {
    var d = deltaPts == null ? 5 : Math.abs(deltaPts);
    var m = marginalRate(o, { marginalPct: adv && adv.marginalPct });
    var base = m.rate;
    function topAt(rate) {
      var r = optimize(o, budget, avail, { oncostPct: adv.oncostPct, marginalPct: { value: rate * 100, provided: true, invalid: false } });
      var t = r.options && r.options.length ? r.options[0] : null;
      return t ? { salary: t.salary, housing: t.housing, transport: t.transport, gain: t.gain, name: t.name } : null;
    }
    var low = topAt(Math.max(0, base - d / 100));
    var mid = topAt(base);
    var high = topAt(Math.min(1, base + d / 100));
    function eq(a, b) { return a && b && a.salary === b.salary && a.housing === b.housing && a.transport === b.transport; }
    return {
      low: low, mid: mid, high: high, baseRate: base, baseSource: m.source, deltaPts: d,
      recommendationChanges: !(eq(low, mid) && eq(mid, high))
    };
  }

  // ---------- compensation efficiency ----------
  // Additional worker benefit per yen of additional employer cost.
  // Returns null when cost is zero: the ratio is undefined, not infinite.
  function efficiency(gain, cost) {
    if (!(cost > 0)) return null;
    return gain / cost;
  }

  // ---------- retention break-even ----------
  function retention(annualAddComp, replacementCost) {
    var rc = parseField(replacementCost);
    var a = Math.max(0, +annualAddComp || 0);
    if (!rc.provided || rc.invalid || rc.value <= 0) return { computable: false, reason: 'no-replacement-cost' };
    if (a <= 0) return { computable: false, reason: 'no-selection' };
    return { computable: true, avoid: Math.ceil(a / rc.value), replacementCost: rc.value, annualAddComp: a };
  }

  // ---------- validation ----------
  function validate(o, workersRaw) {
    var errors = [], warnings = [];
    var b = o.base;
    if (!b.provided || b.value <= 0) errors.push({ field: 'base', code: 'required' });
    else if (b.value > MAX_BASE) errors.push({ field: 'base', code: 'too-large' });
    INPUT_FIELDS.forEach(function (k) {
      var f = o[k];
      if (f.invalid) errors.push({ field: k, code: 'invalid' });
      else if (f.provided && f.value > MAX_MONEY) errors.push({ field: k, code: 'too-large' });
    });
    if (o.overtime.provided && o.base.provided && o.overtime.value > o.base.value && o.base.value > 0) {
      warnings.push({ field: 'overtime', code: 'ot-exceeds-base' });
    }
    var sc = scenarios(o);
    if (sc.withOT.gross > 0 && sc.withOT.deductions / sc.withOT.gross > 0.4) {
      warnings.push({ field: 'taxesW', code: 'deductions-high' });
    }
    if (sc.withOT.takeHome > 0 && o.housing.value / sc.withOT.takeHome > 0.6) {
      warnings.push({ field: 'housing', code: 'housing-high' });
    }
    if (sc.withoutOT.remaining < 0 && o.base.provided) {
      warnings.push({ field: 'housing', code: 'deficit-no-ot' });
    }
    var w = parseFloat(String(workersRaw == null ? '1' : workersRaw).replace(/[,\s]/g, ''));
    if (!isFinite(w) || w < 1 || w > MAX_WORKERS || Math.floor(w) !== w) {
      errors.push({ field: 'workers', code: 'invalid' });
    }
    return { errors: errors, warnings: warnings, ok: errors.length === 0 };
  }

  return {
    MAX_MONEY: MAX_MONEY, MAX_BASE: MAX_BASE, MAX_WORKERS: MAX_WORKERS,
    parseField: parseField, parseInputs: parseInputs, values: values,
    missingCore: missingCore, living: living,
    effectiveRateW: effectiveRateW, marginalRate: marginalRate,
    scenario: scenario, scenarios: scenarios,
    arrClean: arrClean, supportOutcome: supportOutcome,
    applyArrangement: applyArrangement, optimize: optimize,
    efficiency: efficiency,
    frontier: frontier, sensitivity: sensitivity, sensitivityRanking: sensitivityRanking, sensitivityRanking: sensitivityRanking,
    retention: retention, validate: validate
  };
}));
