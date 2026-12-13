// Landing page — seeds demo data, renders live before/after from the actual seed.
(function () {
  'use strict';
  var U = MiraiUI, C = MiraiCalc;

  MiraiSeed.seed(MiraiStore, false);

  document.querySelectorAll('.lang-btn').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-lang') === U.getLang());
    b.addEventListener('click', function () {
      U.setLang(b.getAttribute('data-lang'));
      document.querySelectorAll('.lang-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      U.applyStatic();
      renderBA();
    });
  });

  document.getElementById('previewImg').addEventListener('error', function () {
    this.closest('.land-preview').style.display = 'none';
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

  function renderBA() {
    function hasSelection(o) { var s = o && o.improvement && o.improvement.selected; return !!(s && (s.salary > 0 || s.housing > 0 || s.transport > 0)); }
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

    function panel(title, scn, note, hi) {
      var gross = scn.gross + (note && note.supp ? note.supp : 0);
      var parts = segs(o, scn);
      if (note && note.supp) parts = parts.map(function (p) { return p; });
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
      var prop = { taxes: res.proposed.withoutOT.deductions * 0.3, insurance: res.proposed.withoutOT.deductions * 0.7, housing: o.housing.value, utilities: o.utilities.value, transport: o.transport.value, remaining: res.proposed.withoutOT.remaining, gross: res.proposed.withoutOT.gross + res.workerGain.supportFace };
      // display taxes/insurance split proportional to entered shares
      var entered = o.taxesW.value + o.insuranceW.value;
      var shareT = entered > 0 ? o.taxesW.value / entered : 0;
      prop.taxes = res.proposed.withoutOT.deductions * shareT;
      prop.insurance = res.proposed.withoutOT.deductions * (1 - shareT);
      h2 = panel(U.t('cmp.proposed'), prop, { supp: 0, txt: '+' + U.fmtYen(res.workerGain.perMonth) + U.t('opt.pm') });
    } else {
      h2 = '<div class="panel empty-state">' + U.esc(U.t('cmp.none')) + '</div>';
    }
    document.getElementById('baWrap').innerHTML = cur + h2;
  }

  U.applyStatic();
  renderBA();
})();
