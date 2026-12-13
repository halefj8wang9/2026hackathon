// Compare — up to 3 saved offers side by side with common chart scales.
(function () {
  'use strict';
  var U = MiraiUI, C = MiraiCalc;

  function render() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    MiraiSeed.seed(MiraiStore, false);
    shellHolder.setTitle(U.esc(U.t('nav.compare')));
    var p = shellHolder.page;
    var all = MiraiStore.listOffers({});
    var sel = MiraiStore.getCompare().map(function (id) { return MiraiStore.getOffer(id); }).filter(Boolean);

    var h = '<div class="page-head"><h2>' + U.esc(U.t('x.title')) + '</h2></div>' +
      '<p class="muted small">' + U.esc(U.tp('x.internalNote', { org: MiraiStore.activeOrg() })) + '</p>' +
      '<p class="muted small">' + U.esc(U.t('x.sub')) + '</p>';

    h += '<p class="panel-title" style="margin-top:16px">' + U.esc(U.t('x.pick')) + '</p><div class="xpick">';
    if (!all.length) h += '<span class="muted small">' + U.esc(U.t('x.empty')) + '</span>';
    all.forEach(function (o) {
      var on = sel.some(function (s) { return s.id === o.id; });
      h += '<button type="button" class="xpick-chip' + (on ? ' active' : '') + '" data-pick="' + U.esc(o.id) + '">' + U.esc(o.name || o.job || U.t('list.untitled')) + (o.status === 'archived' ? ' <span class="muted small">(' + U.esc(U.t('status.archived')) + ')</span>' : '') + '</button>';
    });
    h += '</div>';

    if (!sel.length) shellHolder.page.innerHTML = h + '<div class="panel empty-state">' + U.esc(U.t('x.sub')) + '</div>';
    else shellHolder.page.innerHTML = h + table(sel);

    shellHolder.page.querySelectorAll('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-pick');
        var before = MiraiStore.getCompare();
        MiraiStore.toggleCompare(id);
        var after = MiraiStore.getCompare();
        if (before.indexOf(id) < 0 && after.indexOf(id) < 0) U.toast(U.t('x.limit'));
        render();
      });
    });
  }

  function metric(o) {
    var i = C.parseInputs(o.inputs);
    var sc = C.scenarios(i);
    var scn = MiraiStore.preferredScenario(o);
    var sel = scn && scn.arr ? scn.arr : (o.improvement && o.improvement.selected);
    var gain = null, cost = null;
    if (sel && (sel.salary > 0 || sel.housing > 0 || sel.transport > 0)) {
      var res = C.applyArrangement(i, sel, {
        housing: { mode: (scn && scn.modes && scn.modes.housing) || (o.improvement.housing && o.improvement.housing.mode) },
        transport: { mode: (scn && scn.modes && scn.modes.transport) || (o.improvement.transport && o.improvement.transport.mode) },
        oncostPct: C.parseField(scn && scn.oncostPct != null && scn.oncostPct !== '' ? scn.oncostPct : o.improvement.oncostPct),
        marginalPct: C.parseField(scn && scn.marginalPct != null && scn.marginalPct !== '' ? scn.marginalPct : o.improvement.marginalPct)
      });
      gain = res.workerGain.perMonth; cost = res.employerCost.perMonth;
    }
    return { base: i.base.value, ot: i.overtime.value, ded: sc.withOT.deductions,
      housing: i.housing.value, utilities: i.utilities.value, transport: i.transport.value,
      remN: sc.withoutOT.remaining, remW: sc.withOT.remaining, gain: gain, cost: cost };
  }

  function table(sel) {
    var ms = sel.map(metric);
    function maxOf(key) { return Math.max.apply(null, ms.map(function (m) { return m[key]; }).concat([1])); }
    function hiIdx(key) { var mx = maxOf(key); var idx = -1; ms.forEach(function (m, i) { if (m[key] === mx && mx > 0) idx = i; }); return idx; }

    function headerRow() {
      var h = '<div class="xcell head"></div>';
      sel.forEach(function (o) {
        h += '<div class="xcell head">' + U.esc(o.name || o.job || U.t('list.untitled')) +
          '<span class="sub">' + U.esc([o.company, U.tp('x.updated', { date: U.fmtDate(o.updatedAt, U.getLang()) })].filter(Boolean).join(' · ')) + '</span></div>';
      });
      return h;
    }
    function row(labelKey, key, signed) {
      var mx = Math.max.apply(null, ms.map(function (m) { var v = m[key]; return v == null || v < 0 ? 0 : v; }).concat([1]));
      var h = '<div class="xcell metric">' + U.esc(U.t(labelKey)) + '</div>';
      ms.forEach(function (m, i) {
        var v = m[key];
        var bar = '';
        if (v != null && isFinite(v)) {
          var w = mx > 0 ? Math.min(100, Math.abs(v) / mx * 100) : 0;
          bar = '<div class="xbar"><span style="width:' + w.toFixed(1) + '%"></span></div>';
        }
        h += '<div class="xcell"><span class="v">' + (v == null ? U.esc(U.t('x.none')) : U.esc((signed ? U.fmtYenSigned(v) : U.fmtYen(v)))) + '</span>' + bar + '</div>';
      });
      return h;
    }
    function barRow(labelKey, key) {
      var mx = maxOf(key), hi = hiIdx(key);
      var h = '<div class="xcell metric">' + U.esc(U.t(labelKey)) + '</div>';
      ms.forEach(function (m, i) {
        var v = m[key];
        var w = mx > 0 ? Math.max(0, v / mx * 100) : 0;
        h += '<div class="xcell"><span class="v' + (i === hi ? ' hi' : '') + (v < 0 ? '" style="color:var(--bad)' : '') + '">' + U.esc(U.fmtYen(v)) + '</span>' +
          '<div class="xbar"><span style="width:' + w.toFixed(1) + '%"></span></div></div>';
      });
      return h;
    }

    function grp(labelKey) { return '<div class="xgroup">' + U.esc(U.t(labelKey)) + '</div>'; }
    return '<div class="xscroll"><div class="xgrid" style="grid-template-columns: 200px repeat(' + sel.length + ', minmax(180px, 1fr))">' + headerRow() +
      grp('x.grp.pay') +
      row('x.m.base', 'base') + row('x.m.overtime', 'ot') + row('x.m.deductions', 'ded') +
      row('x.m.housing', 'housing') + row('x.m.utilities', 'utilities') + row('x.m.transport', 'transport') +
      grp('x.grp.after') +
      barRow('x.m.remN', 'remN') + barRow('x.m.remW', 'remW') +
      grp('x.grp.prop') +
      row('x.m.gain', 'gain', true) + row('x.m.cost', 'cost', true) +
      '</div></div>';
  }

  var shellHolder = MiraiShell.mount('compare', render);
  render();
})();
