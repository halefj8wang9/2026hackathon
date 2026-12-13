// Offers list — search, sort, filter, and all offer actions.
(function () {
  'use strict';
  var U = MiraiUI;
  var state = { q: '', status: 'all', sort: 'updated' };
  var STATUSES = ['all', 'draft', 'ready', 'shared', 'archived'];

  function render() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    MiraiSeed.seed(MiraiStore, false);
    shellHolder.setTitle(U.esc(U.t('nav.offers')));
    var p = shellHolder.page;
    var offers = MiraiStore.listOffers(state);
    var cmp = MiraiStore.getCompare();

    var h = '<div class="page-head"><h2>' + U.esc(U.t('list.title')) + '</h2>' +
      '<a class="btn btn-primary" href="app.html">' + U.icon('plus') + ' ' + U.esc(U.t('nav.newOffer')) + '</a></div>';

    h += '<div class="list-tools">' +
      '<div class="search">' + U.icon('doc') + '<input type="search" id="lq" value="' + U.esc(state.q) + '" placeholder="' + U.esc(U.t('list.searchPh')) + '"></div>' +
      '<div class="chip-row" id="statusChips">' + STATUSES.map(function (s) {
        return '<button type="button" class="chipbtn' + (state.status === s ? ' active' : '') + '" data-status="' + s + '">' + U.esc(s === 'all' ? U.t('c.all') : U.t('status.' + s)) + '</button>';
      }).join('') + '</div>' +
      '<select id="lsort">' +
        ['updated', 'name', 'workers'].map(function (s) {
          return '<option value="' + s + '"' + (state.sort === s ? ' selected' : '') + '>' + U.esc(U.t('list.sort.' + s)) + '</option>';
        }).join('') + '</select>' +
      '</div>';

    h += '<div class="panel">';
    if (!MiraiStore.listOffers({}).length) h += '<div class="empty-state">' + U.esc(U.t('list.emptyAll')) + '</div>';
    else if (!offers.length) h += '<div class="empty-state">' + U.esc(U.t('list.empty')) + '</div>';
    else offers.forEach(function (o) { h += row(o, cmp.indexOf(o.id) >= 0); });
    h += '</div>';

    if (cmp.length) {
      h += '<div class="compare-bar"><span>' + U.esc(U.tp('list.selectedForCompare', { n: cmp.length })) + '</span>' +
        '<a class="btn btn-sm" href="compare.html">' + U.esc(U.t('list.compareGo')) + ' ' + '</a></div>';
    }

    p.innerHTML = h;

    p.querySelector('#lq').addEventListener('input', function (e) { state.q = e.target.value; renderListOnly(); });
    p.querySelector('#lsort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    p.querySelectorAll('[data-status]').forEach(function (b) {
      b.addEventListener('click', function () { state.status = b.getAttribute('data-status'); render(); });
    });
    p.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () { act(b.getAttribute('data-act'), b.getAttribute('data-id')); });
    });
  }

  function row(o, inCompare) {
    var workers = MiraiStore.workersOf(o);
    var acts = '';
    acts += '<a class="btn btn-sm" href="app.html?id=' + encodeURIComponent(o.id) + '">' + U.esc(U.t('c.view')) + '</a>';
    acts += '<button class="btn btn-sm" data-act="dup" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('c.duplicate')) + '">' + U.icon('copy') + '</button>';
    if (o.status !== 'archived') {
      acts += '<a class="btn btn-sm" href="share.html?id=' + encodeURIComponent(o.id) + '" title="' + U.esc(U.t('c.share')) + '">' + U.icon('share') + '</a>';
      acts += '<button class="btn btn-sm" data-act="archive" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('c.archive')) + '">' + U.icon('archive') + '</button>';
    } else {
      acts += '<button class="btn btn-sm" data-act="unarchive" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('c.unarchive')) + '">' + U.icon('archive') + '</button>';
    }
    acts += '<button class="btn btn-sm' + (inCompare ? ' btn-primary' : '') + '" data-act="compare" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('c.compare')) + '">' + U.icon('compare') + '</button>';
    acts += '<button class="btn btn-sm btn-ghost" data-act="del" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('c.delete')) + '">' + U.icon('trash') + '</button>';

    return '<div class="offer-row"><div><div class="offer-name"><a href="app.html?id=' + encodeURIComponent(o.id) + '">' + U.esc(o.name || o.job || U.t('list.untitled')) + '</a>' +
      '<span class="status-badge st-' + o.status + '">' + U.esc(U.t('status.' + o.status)) + '</span></div>' +
      '<div class="offer-meta"><span>' + U.esc([o.company, o.job, o.location].filter(Boolean).join(' · ') || '—') + '</span>' +
      '<span>' + U.esc(U.tp(workers > 0 ? 'list.workersN' : 'list.noWorkers', { n: workers })) + '</span>' +
      '<span>' + U.esc(U.tp('dash.updatedAt', { date: U.fmtDate(o.updatedAt, U.getLang()) })) + '</span></div></div>' +
      '<div class="offer-actions">' + acts + '</div></div>';
  }

  function act(a, id) {
    var o = MiraiStore.getOffer(id);
    if (!o) return;
    if (a === 'dup') { MiraiStore.duplicateOffer(id); U.toast(U.t('toast.duplicated')); render(); }
    else if (a === 'archive') { MiraiStore.updateOffer(id, { status: 'archived' }); U.toast(U.t('toast.archived')); render(); }
    else if (a === 'unarchive') { MiraiStore.updateOffer(id, { status: 'draft' }); U.toast(U.t('toast.unarchived')); render(); }
    else if (a === 'compare') {
      MiraiStore.toggleCompare(id); render();
    }
    else if (a === 'del') {
      U.confirmDialog(U.tp('list.deleteConfirm', { name: o.name || o.job || U.t('list.untitled') }), U.t('c.delete'), function () {
        MiraiStore.removeOffer(id); U.toast(U.t('toast.deleted')); render();
      });
    }
  }

  function renderListOnly() { render(); }

  var shellHolder = MiraiShell.mount('offers', render);
  render();
})();
