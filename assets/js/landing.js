// Landing page - seeds demo data, renders the live before/after and the
// interactive "move the budget" preview from the actual calculation engine.
(function () {
  'use strict';
  var U = MiraiUI, C = MiraiCalc;

  MiraiSeed.seed(MiraiStore, false);

  var tryState = { budget: 25000, mode: 'optimized' };

  document.querySelectorAll('.lang-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-lang') === U.getLang());
    b.addEventListener('click', function () {
      U.setLang(b.getAttribute('data-lang'));
      document.querySelectorAll('.lang-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      U.applyStatic();
      renderBA();
      renderTry();
    });
  });

  function bar(gross, parts) {
    var h = '<div class="bar" style="height:18px">';
    parts.forEach(function (p) { if (p.v > 0) h += '<span class="' + p.cls + '" style="width:' + (p.v / gross * 100).toFixed(2) + '%" title="' + U.esc(p.label + ' ' + U.fmtYen(p.v)) + '"></span>'; });
    return h + '</div>';
  }
  function segs(o, sc) {
    return [
      { label: U.t('legend.taxes'), cls: 'seg-taxes', v: sc.taxes },
      { label: U.t('legend.insurance'), cls: 'seg-insurance', v: sc.insurance },
      { label: U.t('legend.housing'), cls: 'seg-housing', v: sc.housing },
      { label: U.t('legend.utilities'), cls: 'seg-utilities', v: sc.utilities },
      { label: U.t('legend.transport'), cls: 'seg-transport', v: sc.transport },
      { label: U.t('legend.remaining'), cls: 'seg-remaining', v: Math.max(0, sc.remaining) }
    ];
  }

  // Demo offer used for the landing experiments: the seeded Toyota City line operators.
  function demoOffer() {
    var offers = MiraiStore.listOffers({});
    return offers.find(function (o) { return o.id === 'demo-line-toyota'; }) || offers[0] || null;
  }
  function demoCalcParts() {
    var demo = demoOffer();
    if (!demo) return null;
    var o = C.parseInputs(demo.inputs);
    return { offer: demo, o: o };
  }

  function renderBA() {
    function hasSelection(o2) { var s = o2 && o2.improvement && o2.improvement.selected; return !!(s && (s.salary > 0 || s.housing > 0 || s.transport > 0)); }
    var offers = MiraiStore.listOffers({});
    var demo = offers.find(hasSelection) || offers[0];
    if (!demo) { document.getElementById('baWrap').innerHTML = ''; return; }
    var o = C.parseInputs(demo.inputs);
    var sc = C.scenarios(o);
    var sel = demo.improvement.selected;
    var res = sel ? C.applyArrangement(o, sel, {
      housing: { mode: demo.improvement.housing.mode }, transport: { mode: demo.improvement.transport.mode },
      oncostPct: C.parseField(demo.improvement.oncostPct), marginalPct: C.parseField(demo.improvement.marginalPct)
    }) : null;

    function panel(title, scn, note) {
      var gross = scn.gross + (note && note.supp ? note.supp : 0);
      var parts = segs(o, scn);
      return '<div class="panel"><p class="panel-title">' + U.esc(title) + '</p>' +
        '<p class="big-num' + (scn.remaining < 0 ? ' neg' : '') + '" style="font-size:26px;margin-bottom:8px">' + U.esc(U.fmtYen(scn.remaining)) + '</p>' +
        '<p class="small muted" style="margin-bottom:8px">' + U.esc(U.t('chart.withoutOT')) + ' · ' + U.esc(U.t('chart.gross')) + ' ' + U.esc(U.fmtYen(gross)) + '</p>' +
        bar(gross, parts) +
        (note && note.txt ? '<p class="small" style="margin-top:8px;color:var(--good);font-weight:700">' + U.esc(note.txt) + '</p>' : '') +
        '</div>';
    }

    var cur = panel(U.t('cmp.current'), sc.withoutOT);
    var h2;
    if (res) {
      var entered = o.taxesW.value + o.insuranceW.value;
      var shareT = entered > 0 ? o.taxesW.value / entered : 0;
      // Reimbursements are not income - they never inflate gross pay. Only the engine's
      // allow-mode allowances belong in gross, which res.proposed already contains.
      var prop = { taxes: res.proposed.withoutOT.deductions * shareT, insurance: res.proposed.withoutOT.deductions * (1 - shareT), housing: o.housing.value, utilities: o.utilities.value, transport: o.transport.value, remaining: res.proposed.withoutOT.remaining, gross: res.proposed.withoutOT.gross };
      h2 = panel(U.t('cmp.proposed'), prop, { supp: 0, txt: '+' + U.fmtYen(res.workerGain.perMonth) + U.t('opt.pm') });
    } else {
      h2 = '<div class="panel empty-state">' + U.esc(U.t('cmp.none')) + '</div>';
    }
    document.getElementById('baWrap').innerHTML = cur + h2;
  }

  // ---------- interactive preview ----------
  function renderTry() {
    var parts = demoCalcParts();
    var slider = document.getElementById('tryBudget');
    if (!slider) return;
    if (!parts) {
      document.getElementById('tryGain').textContent = '-';
      return;
    }
    var o = parts.o, demo = parts.offer;
    var im = demo.improvement;
    var adv = { oncostPct: C.parseField(im.oncostPct), marginalPct: C.parseField(im.marginalPct) };
    var availAll = {
      salary: { enabled: im.salary.enabled, max: C.parseField(im.salary.max).value },
      housing: { enabled: im.housing.enabled, max: C.parseField(im.housing.max).value, mode: im.housing.mode },
      transport: { enabled: im.transport.enabled, max: C.parseField(im.transport.max).value, mode: im.transport.mode }
    };
    var avail = availAll;
    if (tryState.mode === 'salary') avail = { salary: availAll.salary, housing: { enabled: false, max: 0 }, transport: { enabled: false, max: 0 } };
    else if (tryState.mode === 'housing') avail = { salary: { enabled: false, max: 0 }, housing: availAll.housing, transport: availAll.transport };

    var res = C.optimize(o, tryState.budget, avail, adv);
    var best = res.options && res.options.length ? res.options[0] : null;
    var sal = C.optimize(o, tryState.budget, { salary: availAll.salary, housing: { enabled: false, max: 0 }, transport: { enabled: false, max: 0 } }, adv);
    var salBest = sal.options && sal.options.length ? sal.options[0] : null;

    document.getElementById('tryBudgetVal').textContent = U.fmtYen(tryState.budget) + U.t('opt.pm');
    document.getElementById('tryGain').textContent = best ? '+' + U.fmtYen(Math.round(best.worker.perMonth)) : '-';
    document.getElementById('tryCost').textContent = best ? '+' + U.fmtYen(Math.round(best.employer.perMonth)) + U.t('opt.pm') : '-';
    var delta = best && salBest ? best.worker.perMonth - salBest.worker.perMonth : 0;
    var dEl = document.getElementById('tryDelta');
    dEl.textContent = (delta > 0.5 ? '+' + U.fmtYen(Math.round(delta)) : '±¥0') + U.t('opt.pm');
    var eff = best ? C.efficiency(best.worker.perMonth, best.employer.perMonth) : null;
    document.getElementById('tryEff').textContent = eff == null ? '-' : ('¥' + eff.toFixed(2) + ' / ¥1');
    // allocation bar of the winning arrangement
    var ab = document.getElementById('tryAlloc');
    if (best) {
      var segs2 = [
        ['al-salary', best.employer.salary, U.t('s2.raise')],
        ['al-oncost', best.employer.employerContribution, U.t('opt.epartsOn') || 'contributions'],
        ['al-housing', best.housing, U.t('s2.housingSub')],
        ['al-transport', best.transport, U.t('s2.transportSub')]
      ].filter(function (p2) { return p2[1] > 0; });
      var tot = Math.max(1, best.employer.perMonth);
      ab.innerHTML = segs2.map(function (p2) {
        return '<span class="' + p2[0] + '" style="width:' + (p2[1] / tot * 100).toFixed(2) + '%" title="' + U.esc(p2[2] + ' ' + U.fmtYen(p2[1])) + '"></span>';
      }).join('');
    } else {
      ab.innerHTML = '';
    }
  }

  var slider = document.getElementById('tryBudget');
  if (slider) {
    slider.value = tryState.budget;
    slider.addEventListener('input', function () { tryState.budget = +slider.value; renderTry(); });
  }
  document.querySelectorAll('#tryModes [data-mode]').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-mode') === tryState.mode);
    b.addEventListener('click', function () {
      tryState.mode = b.getAttribute('data-mode');
      document.querySelectorAll('#tryModes [data-mode]').forEach(function (x) { x.classList.toggle('active', x === b); });
      renderTry();
    });
  });

  U.applyStatic();
  renderBA();
  renderTry();
})();
