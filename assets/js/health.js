// Mirai - Offer Health Check. Deterministic, rule-based review of one offer.
// No AI, no invented risk scores, no legal certification. Findings point back
// at the exact input that caused them so the employer can review it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(require('./calc.js')); }
  else { root.MiraiHealth = factory(root.MiraiCalc); }
}(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var _fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function fy(n) { return '¥' + _fmt.format(Math.round(Math.abs(n))); }

  // offer: store offer object. opts: { thresholds, arr, modes, oncostPct, marginalPct }
  // thresholds are advisory defaults the employer can change, not legal requirements.
  function check(offer, opts) {
    opts = opts || {};
    var th = opts.thresholds || { otShare: 25, housingShare: 60, transportAbs: 10000 };
    var o = C.parseInputs((offer && offer.inputs) || {});
    var imp = (offer && offer.improvement) || {};
    var det = (offer && offer.details) || {};
    var findings = [];
    function add(sev, id, field, step, vars) {
      findings.push({ sev: sev, id: id, field: field || null, step: step || 1, vars: vars || {} });
    }

    var invalids = [];
    ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'].forEach(function (k) {
      if (o[k].invalid) invalids.push(k);
    });
    if (invalids.length) add('critical', 'invalid', invalids[0], 1, { list: invalids.join(', ') });

    var baseOk = o.base.provided && !o.base.invalid && o.base.value > 0;
    if (!baseOk) add('critical', 'base-missing', 'base', 1);
    else if (o.base.value > C.MAX_BASE) add('critical', 'base-huge', 'base', 1);

    var sc = C.scenarios(o);

    // budget & arrangement problems (step 2)
    var sel = opts.arr || null;
    var budget = C.parseField(imp.budget);
    if (sel && (sel.salary > 0 || sel.housing > 0 || sel.transport > 0) && baseOk) {
      var res = C.applyArrangement(o, sel, {
        housing: { mode: (opts.modes && opts.modes.housing) || (imp.housing && imp.housing.mode) },
        transport: { mode: (opts.modes && opts.modes.transport) || (imp.transport && imp.transport.mode) },
        oncostPct: C.parseField(opts.oncostPct != null ? opts.oncostPct : imp.oncostPct),
        marginalPct: C.parseField(opts.marginalPct != null ? opts.marginalPct : imp.marginalPct)
      });
      if (budget.provided && budget.value > 0 && res.employerCost.perMonth > budget.value + 1e-9) {
        add('critical', 'over-budget', 'budget', 2, { x: fy(res.employerCost.perMonth - budget.value) });
      }
      var salMax = C.parseField(imp.salary && imp.salary.max).value || 0;
      var houMax = C.parseField(imp.housing && imp.housing.max).value || 0;
      var traMax = C.parseField(imp.transport && imp.transport.max).value || 0;
      var overSal = imp.salary && imp.salary.enabled && salMax > 0 && sel.salary > salMax + 1e-9;
      var overHous = imp.housing && imp.housing.enabled && houMax > 0 && sel.housing > houMax + 1e-9;
      var overTr = imp.transport && imp.transport.enabled && traMax > 0 && sel.transport > traMax + 1e-9;
      if (overSal || overHous || overTr) add('critical', 'over-max', null, 2);
      if (res.workerGain.supportOverCap > 0) add('review', 'reimb-over', null, 2, { x: fy(res.workerGain.supportOverCap) });
      if (sel.salary > 0 && !C.parseField(opts.oncostPct != null ? opts.oncostPct : imp.oncostPct).provided) add('review', 'oncost-missing', 'oncost', 2);
      if (sel.salary > 0 && !C.parseField(opts.marginalPct != null ? opts.marginalPct : imp.marginalPct).provided) add('review', 'marginal-missing', 'marginal', 2);
    }
    var w = parseFloat(String(imp.workers == null ? '1' : imp.workers).replace(/[,\s]/g, ''));
    if (!isFinite(w) || w < 1 || Math.floor(w) !== w) add('review', 'workers-bad', 'workers', 2);

    if (baseOk) {
      var grossW = sc.withOT.gross;
      if (o.overtime.provided && o.overtime.value > 0) {
        var share = o.overtime.value / grossW * 100;
        if (share > th.otShare) add('review', 'ot-share', 'overtime', 1, { pct: Math.round(share), th: th.otShare });
      }
      var takeN = sc.withoutOT.takeHome;
      if (takeN > 0 && o.housing.value / takeN * 100 > th.housingShare) add('review', 'housing-share', 'housing', 1, { pct: Math.round(o.housing.value / takeN * 100), th: th.housingShare });
      if (o.transport.value > th.transportAbs) add('review', 'transport-high', 'transport', 1, { x: fy(o.transport.value), th: fy(th.transportAbs) });
      if (grossW > 0 && sc.withOT.deductions / grossW > 0.4) add('review', 'deductions-inconsistent', 'taxesW', 1, { pct: Math.round(sc.withOT.deductions / grossW * 100) });
      // Advisory plausibility: figures that look unrealistic for Japan factory work.
      // These are NOT legal judgments - just sanity cues, fully configurable.
      var wh2 = C.parseField(det.workHours);
      var floor = th.hourlyFloor || 1000;
      if (wh2.provided && wh2.value > 0) {
        var hr = o.base.value / wh2.value;
        if (hr < floor) add('review', 'minwage-low', 'base', 1, { x: Math.round(hr), th: floor });
      } else if (o.base.value < floor * 160) {
        add('review', 'minwage-low', 'base', 1, { x: Math.round(o.base.value), th: floor * 160 });
      }
      var otHr = C.parseField(det.overtimeHours);
      if (o.overtime.value > 0 && otHr.provided && otHr.value > 0) {
        var othr = o.overtime.value / otHr.value;
        if (othr < floor) add('review', 'ot-hourly-low', 'overtime', 1, { x: Math.round(othr), th: floor });
      }
      if (sc.withOT.gross > 0 && sc.withOT.deductions > 0 && sc.withOT.deductions / sc.withOT.gross < 0.08) {
        add('info', 'deductions-low', 'taxesW', 1, { pct: Math.round(sc.withOT.deductions / sc.withOT.gross * 100) });
      }
      var fot = C.parseField(det.fixedOvertimeAllowance);
      if (fot.provided && fot.value > 0 && o.overtime.value > 0) add('info', 'fixed-ot-check', null, 1);
      if (sc.withoutOT.remaining < 0) add('critical', 'deficit', null, 1, { x: fy(sc.withoutOT.remaining) });
    }

    // missing information
    var dedMiss = [];
    if (!o.taxesW.provided) dedMiss.push('taxesW');
    if (!o.insuranceW.provided) dedMiss.push('insuranceW');
    if (baseOk && dedMiss.length) add('review', 'missing-deductions', dedMiss[0], 1, {});
    var livMiss = ['housing', 'utilities', 'transport'].filter(function (k) { return !o[k].provided; });
    if (baseOk && livMiss.length) add('review', 'missing-living', livMiss[0], 1, { list: livMiss.join(', ') });
    if (baseOk && dedMiss.length === 0 && (!o.taxesN.provided || !o.insuranceN.provided)) add('info', 'no-separate-n', null, 1);
    if ((imp.housing && imp.housing.mode === 'allow') || (imp.transport && imp.transport.mode === 'allow')) add('info', 'allow-taxed', null, 2);

    // confirmed information
    if (baseOk) add('ok', 'ok-base', null, 1);
    if (dedMiss.length === 0) add('ok', 'ok-deductions', null, 1);
    if (o.taxesN.provided && o.insuranceN.provided) add('ok', 'ok-separate-n', null, 1);
    if (C.parseField(imp.oncostPct).provided) add('ok', 'ok-oncost', null, 2);
    if (offer && offer.snapshot) add('ok', 'ok-snapshot', null, 1);

    var counts = { critical: 0, review: 0, info: 0, ok: 0 };
    findings.forEach(function (f) { counts[f.sev]++; });
    var worst = counts.critical > 0 ? 'critical' : counts.review > 0 ? 'review' : 'ok';
    return { findings: findings, counts: counts, worst: worst, thresholds: th };
  }

  function summary(offer, opts) {
    var r = check(offer, opts);
    return { counts: r.counts, worst: r.worst };
  }

  return { check: check, summary: summary };
}));
