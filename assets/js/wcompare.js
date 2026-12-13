(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc, C = MiraiCalc;
  var shell = MiraiWShell.mount('compare', render);
  var CRITERIA = [
    ['base', 'wc.m.base'], ['ot', 'wc.m.ot'], ['ded', 'wc.m.ded'],
    ['housing', 's1.housing'], ['transport', 's1.transport'],
    ['hours', 'wc.m.hours'], ['contract', 'wc.m.contract'], ['bonus', 'wc.m.bonus'],
    ['food', 'wx.food'], ['remit', 'wx.remittance'],
    ['remN', 'wc.m.remN'], ['remW', 'wc.m.remW'], ['saveM', 'wc.m.saveM'], ['saveY', 'wc.m.saveY'],
    ['reloc', 'wc.m.reloc']
  ];
  var selCrit = JSON.parse(localStorage.getItem('mirai.w.crit') || 'null') || CRITERIA.map(function (c) { return c[0]; });
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function metric(o) {
    var goals = S.getGoals();
    if (!goals.remittanceMonthly) goals.remittanceMonthly = o.expenses.remittance;
    var s = W.incomeSummary(o, goals);
    var r = W.goalsSummary(o, goals);
    return { base: s.base, ot: s.overtime, ded: s.dedW, housing: +String(o.inputs.housing).replace(/[^0-9]/g, '') || 0, transport: +String(o.inputs.transport).replace(/[^0-9]/g, '') || 0,
      hours: o.details.workHours || '—', contract: o.details.contractPeriod || '—', bonus: o.details.bonus || '—',
      food: +String(o.expenses.food).replace(/[^0-9]/g, '') || 0, remit: +String(o.expenses.remittance).replace(/[^0-9]/g, '') || 0,
      remN: s.remainingN, remW: s.remainingW, saveM: s.saveMonthly, saveY: s.saveAnnual,
      reloc: (function () { var g = r.goals.find(function (g2) { return g2.id === 'relocation'; }); return g ? (g.months != null ? g.months : null) : null; })() };
  }
  function fitBullets(o, m) {
    var pr = S.getPriorities();
    var out = [];
    function hi(w) { return (pr[w] || 0) >= 4; }
    if (hi('guaranteedSalary') && m.base >= 180000) out.push('wc.fit.highBase');
    if (hi('overtimeIndependence') && m.base > 0 && m.ot / m.base <= 0.12) out.push('wc.fit.lowOT');
    if (hi('savingsPotential') && m.saveM >= 30000) out.push('wc.fit.saveOk');
    if (hi('housingSupport') && m.housing <= 45000) out.push('wc.fit.housingOk');
    if (hi('remittanceCapacity') && m.remit > 0 && m.remN >= m.remit) out.push('wc.fit.remitOk');
    var warn = [];
    if (m.saveM < 0) warn.push('wc.trade.deficit');
    if (out.length === 0) warn.push('wc.trade.none');
    return { fit: out, warn: warn };
  }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var all = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var sel = S.getCompare().map(function (id) { return S.getOffer(id); }).filter(Boolean);
    var h = '<div class="page-head"><h2 data-i18n="wn.compare"></h2></div><p class="muted small" data-i18n="wc.sub"></p>';
    h += '<p class="panel-title" style="margin-top:12px" data-i18n="x.pick"></p><div class="xpick">';
    if (!all.length) h += '<span class="muted small" data-i18n="wo.emptyAll"></span>';
    all.forEach(function (o) {
      var on = sel.some(function (x) { return x.id === o.id; });
      h += '<button type="button" class="xpick-chip' + (on ? ' active' : '') + '" data-pick="' + esc(o.id) + '">' + esc(o.name || o.job || '—') + '</button>';
    });
    h += '</div>';
    h += '<p class="panel-title" data-i18n="wc.criteria"></p><div class="xpick" id="critPick">';
    CRITERIA.forEach(function (c) {
      var on = selCrit.indexOf(c[0]) >= 0;
      h += '<button type="button" class="xpick-chip small' + (on ? ' active' : '') + '" data-crit="' + c[0] + '">' + esc(U.t(c[1])) + '</button>';
    });
    h += '</div>';
    if (!sel.length) { shell.page.innerHTML = h + '<div class="panel empty-state" data-i18n="x.sub"></div>'; U.applyStatic(shell.page); wire(); return; }
    var ms = sel.map(metric);
    function maxOf(k) { return Math.max.apply(null, ms.map(function (m) { return Math.max(0, m[k]); }).concat([1])); }
    function row(k, opts) {
      opts = opts || {};
      var crit = CRITERIA.find(function (c0) { return c0[0] === k; });
      var out = '<div class="xcell metric">' + esc(crit ? U.t(crit[1]) : k) + '</div>';
      ms.forEach(function (m, i) {
        var v = m[k];
        if (v == null) { out += '<div class="xcell"><span class="v muted">—</span></div>'; return; }
        var bar = '';
        if (opts.bar && isFinite(v)) bar = '<div class="xbar"><span style="width:' + Math.max(0, Math.min(100, Math.abs(v) / (maxOf(k) || 1) * 100)).toFixed(1) + '%' + (v < 0 ? ';background:var(--bad)' : '') + '"></span></div>';
        out += '<div class="xcell"><span class="v' + (v < 0 ? '" style="color:var(--bad)' : '') + '">' + esc(opts.fmt ? opts.fmt(v) : yen(v)) + '</span>' + bar + '</div>';
      });
      return out;
    }
    h += '<div class="xscroll"><div class="xgrid" style="grid-template-columns: 180px repeat(' + sel.length + ', minmax(170px, 1fr))"><div class="xcell head"></div>';
    sel.forEach(function (o) { h += '<div class="xcell head">' + esc(o.name || o.job || '—') + '<span class="sub">' + esc(o.company || '') + '</span></div>'; });
    if (selCrit.indexOf('base') >= 0) h += row('base', { bar: true });
    if (selCrit.indexOf('ot') >= 0) h += row('ot', { bar: true });
    if (selCrit.indexOf('ded') >= 0) h += row('ded', { bar: true });
    if (selCrit.indexOf('housing') >= 0) h += row('housing', { bar: true });
    if (selCrit.indexOf('transport') >= 0) h += row('transport', { bar: true });
    if (selCrit.indexOf('hours') >= 0) h += row('hours', { fmt: function (v) { return v; } });
    if (selCrit.indexOf('contract') >= 0) h += row('contract', { fmt: function (v) { return v; } });
    if (selCrit.indexOf('bonus') >= 0) h += row('bonus', { fmt: function (v) { return +String(v).replace(/[^0-9]/g, '') ? yen(+String(v).replace(/[^0-9]/g, '')) : v; } });
    if (selCrit.indexOf('food') >= 0) h += row('food', { bar: true });
    if (selCrit.indexOf('remit') >= 0) h += row('remit', { bar: true });
    if (selCrit.indexOf('remN') >= 0) h += row('remN', { bar: true });
    if (selCrit.indexOf('remW') >= 0) h += row('remW', { bar: true });
    if (selCrit.indexOf('saveM') >= 0) h += row('saveM', { bar: true });
    if (selCrit.indexOf('saveY') >= 0) h += row('saveY');
    if (selCrit.indexOf('reloc') >= 0) h += row('reloc', { fmt: function (v) { return U.tp('wd.months', { n: v }); } });
    h += '</div></div>';
    // priorities fit (trade-offs, never a ranking)
    h += '<p class="panel-title" style="margin-top:14px" data-i18n="wc.fitTitle"></p><div class="xscroll"><div class="xgrid" style="grid-template-columns: 180px repeat(' + sel.length + ', minmax(170px, 1fr))"><div class="xcell head"></div>';
    sel.forEach(function (o) { h += '<div class="xcell head">' + esc(o.name || o.job || '—') + '</div>'; });
    sel.forEach(function (o, i) {
      if (i === 0) h = h; // columns align below
    });
    h += '<div class="xcell metric" data-i18n="wc.fitRow"></div>';
    sel.forEach(function (o, i) {
      var fb = fitBullets(o, ms[i]);
      var bits = fb.fit.map(function (k) { return '<span class="delta-chip">' + esc(U.t(k)) + '</span>'; });
      var wr = fb.warn.map(function (k) { return '<span class="muted small">' + esc(U.t(k)) + '</span>'; });
      bits = bits.concat(wr);
      h += '<div class="xcell">' + (bits.length ? bits.join(' ') : '—') + '</div>';
    });
    h += '</div></div><p class="hint" style="margin-top:8px" data-i18n="wc.fitNote"></p>';
    shell.page.innerHTML = h;
    U.applyStatic(shell.page);
    wire();
  }
  function wire() {
    shell.page.querySelectorAll('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () { S.toggleCompare(b.getAttribute('data-pick')); render(); });
    });
    shell.page.querySelectorAll('[data-crit]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-crit');
        var i = selCrit.indexOf(k);
        if (i >= 0) selCrit.splice(i, 1); else selCrit.push(k);
        localStorage.setItem('mirai.w.crit', JSON.stringify(selCrit));
        render();
      });
    });
  }
  render();
})();
