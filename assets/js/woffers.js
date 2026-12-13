// Mirai Workers - my offers: manual entry, snapshot import, manage, compare picks.
(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc;
  var state = { q: '', status: 'all', sort: 'updated' };
  var shell = MiraiWShell.mount('offers', render);
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }

  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var offers = S.listOffers(state);
    var cmp = S.getCompare();
    var goals = S.getGoals();
    var h = '<div class="page-head"><h2 data-i18n="wn.offers"></h2>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn" id="btnImport">' + U.icon('doc') + ' <span data-i18n="wo.import"></span></button>' +
      '<button type="button" class="btn btn-primary" id="btnNew">' + U.icon('plus') + ' <span data-i18n="wo.new"></span></button></div></div>';
    h += '<p class="muted small" style="margin-bottom:14px" data-i18n="wo.sub"></p>';
    h += '<div class="list-tools">' +
      '<div class="search">' + U.icon('doc') + '<input type="search" id="wq" value="' + esc(state.q) + '" data-i18n-ph="wo.searchPh"></div>' +
      '<div class="chip-row">' +
      ['all', 'new', 'checking', 'deciding', 'archived', 'fav'].map(function (t) {
        return '<button type="button" class="chipbtn' + (state.status === t ? ' active' : '') + '" data-st="' + t + '">' + esc(t === 'all' ? U.t('c.all') : t === 'fav' ? U.t('list.favs') : U.t('wk.st.' + t)) + '</button>';
      }).join('') + '</div></div>';
    h += '<div class="panel">';
    if (!S.listOffers({}).length) h += '<div class="empty-state" data-i18n="wo.emptyAll"></div>';
    else if (!offers.length) h += '<div class="empty-state" data-i18n="wo.empty"></div>';
    offers.forEach(function (o) { h += row(o, cmp.indexOf(o.id) >= 0, goals); });
    h += '</div>';
    if (cmp.length) h += '<div class="compare-bar"><span>' + esc(U.tp('list.selectedForCompare', { n: cmp.length })) + '</span><a class="btn btn-sm" href="compare.html" data-i18n="list.compareGo"></a></div>';
    h += '<input type="file" id="snapFile" accept=".json,application/json" style="display:none">';
    p.innerHTML = h;
    U.applyStatic(p);
    p.querySelector('#wq').addEventListener('input', function (e) { state.q = e.target.value; render(); });
    p.querySelectorAll('[data-st]').forEach(function (b) { b.addEventListener('click', function () { state.status = b.getAttribute('data-st'); render(); }); });
    p.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act'), b.getAttribute('data-id')); }); });
    document.getElementById('btnNew').addEventListener('click', function () {
      var o = S.createOffer({ name: '', source: 'manual' });
      location.href = 'offer.html?id=' + encodeURIComponent(o.id);
    });
    var file = document.getElementById('snapFile');
    document.getElementById('btnImport').addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var parsed = MiraiSnap.parseSnapshot(String(rd.result || ''));
        file.value = '';
        if (!parsed.ok) { U.toast(U.t('wo.importBad'), 'bad'); return; }
        var res = S.importSnapshot(parsed.snapshot);
        if (!res.ok) { U.toast(U.t('wo.importBad'), 'bad'); return; }
        if (res.duplicate) { U.toast(U.t('wo.importDup'), 'bad'); return; }
        U.toast(U.t('wo.imported'));
        render();
      };
      rd.readAsText(f);
    });
  }

  function row(o, inCompare, goals) {
    var s = W.incomeSummary(o, goals);
    var acts = '';
    acts += '<a class="btn btn-sm" href="offer.html?id=' + encodeURIComponent(o.id) + '">' + esc(U.t('c.view')) + '</a>';
    acts += '<button class="btn btn-sm" data-act="fav" data-id="' + esc(o.id) + '" title="' + esc(U.t('list.favs')) + '">' + (o.favorite ? '<span style="color:#e8a33c">★</span>' : '☆') + '</button>';
    acts += '<button class="btn btn-sm" data-act="dup" data-id="' + esc(o.id) + '" title="' + esc(U.t('c.duplicate')) + '">' + U.icon('copy') + '</button>';
    acts += '<button class="btn btn-sm' + (inCompare ? ' btn-primary' : '') + '" data-act="compare" data-id="' + esc(o.id) + '" title="' + esc(U.t('c.compare')) + '">' + U.icon('compare') + '</button>';
    acts += '<button class="btn btn-sm" data-act="archive" data-id="' + esc(o.id) + '" title="' + esc(U.t(o.status === 'archived' ? 'c.unarchive' : 'c.archive')) + '">' + U.icon('archive') + '</button>';
    acts += '<button class="btn btn-sm btn-ghost" data-act="del" data-id="' + esc(o.id) + '" title="' + esc(U.t('c.delete')) + '">' + U.icon('trash') + '</button>';
    var figs = '<span>' + esc(U.t('list.fig.base')) + ' ' + yen(s.base) + '</span>' +
      '<span class="dot-sep">·</span><span>' + esc(U.t('wd.after')) + ' <span class="' + (s.remainingN < 0 ? 'fig-neg' : '') + '">' + yen(s.remainingN) + '</span></span>' +
      '<span class="dot-sep">·</span><span>' + esc(U.t('wd.saveMo')) + ' ' + yen(s.saveMonthly) + '</span>';
    return '<div class="offer-row"><div><div class="offer-name"><a href="offer.html?id=' + encodeURIComponent(o.id) + '">' + esc(o.name || o.job || '—') + '</a>' +
      '<span class="status-badge st-' + (o.status === 'archived' ? 'archived' : 'draft') + '">' + esc(U.t('wk.st.' + o.status)) + '</span>' +
      (o.original ? '<span class="status-badge st-ready">' + esc(U.t('wk.fromEmployer')) + '</span>' : '') + '</div>' +
      '<div class="offer-meta"><span>' + esc([o.company, o.job, o.location].filter(Boolean).join(' · ') || '—') + '</span></div>' +
      (o.notes ? '<div class="offer-meta"><span style="color:var(--ink-soft)">' + esc(o.notes) + '</span></div>' : '') +
      '<div class="offer-figs">' + figs + '</div></div>' +
      '<div class="offer-actions">' + acts + '</div></div>';
  }

  function act(a, id) {
    var o = S.getOffer(id);
    if (!o) return;
    if (a === 'fav') { S.updateOffer(id, { favorite: !o.favorite }); render(); }
    else if (a === 'dup') { S.duplicateOffer(id); U.toast(U.t('toast.duplicated')); render(); }
    else if (a === 'archive') { S.updateOffer(id, { status: o.status === 'archived' ? 'new' : 'archived' }); U.toast(U.t(o.status === 'archived' ? 'toast.unarchived' : 'toast.archived')); render(); }
    else if (a === 'compare') { S.toggleCompare(id); render(); }
    else if (a === 'del') {
      U.confirmDialog(U.tp('list.deleteConfirm', { name: o.name || o.job || '—' }), U.t('c.delete'), function () {
        S.removeOffer(id); U.toast(U.t('toast.deleted')); render();
      });
    }
  }
  render();
})();
