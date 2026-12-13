// Offers list — search, sort, filter, and all offer actions.
(function () {
  'use strict';
  var U = MiraiUI, C = MiraiCalc;
  var state = { q: '', status: 'all', sort: 'updated', loc: 'all', favOnly: false };
  var STATUSES = ['all', 'draft', 'ready', 'shared', 'archived'];

  // Compact per-offer summary figures computed from real saved data.
  function figures(o) {
    var i = C.parseInputs(o.inputs || {});
    var base = i.base.provided && !i.base.invalid ? i.base.value : null;
    var remN = null;
    if (i.base.provided && i.base.value > 0) remN = C.scenarios(i).withoutOT.remaining;
    var sel = MiraiStore.preferredScenario ? MiraiStore.preferredScenario(o) : null;
    var gain = null;
    if (sel && sel.arr && base) {
      var res = C.applyArrangement(i, sel.arr, {
        housing: { mode: (sel.modes && sel.modes.housing) || (o.improvement && o.improvement.housing.mode) },
        transport: { mode: (sel.modes && sel.modes.transport) || (o.improvement && o.improvement.transport.mode) },
        oncostPct: C.parseField(sel.oncostPct != null && sel.oncostPct !== '' ? sel.oncostPct : (o.improvement && o.improvement.oncostPct)),
        marginalPct: C.parseField(sel.marginalPct != null && sel.marginalPct !== '' ? sel.marginalPct : (o.improvement && o.improvement.marginalPct))
      });
      gain = res.workerGain.perMonth;
    }
    return { base: base, remN: remN, gain: gain };
  }

  function render() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    MiraiSeed.seed(MiraiStore, false);
    shellHolder.setTitle(U.esc(U.t('nav.offers')));
    var p = shellHolder.page;
    var offers = MiraiStore.listOffers(state).filter(function (o) {
      if (state.loc !== 'all' && o.location !== state.loc) return false;
      if (state.favOnly && !o.favorite) return false;
      return true;
    });
    var cmp = MiraiStore.getCompare();

    var h = '<div class="page-head"><h2>' + U.esc(U.t('list.title')) + '</h2>' +
      '<a class="btn btn-primary" href="app.html">' + U.icon('plus') + ' ' + U.esc(U.t('nav.newOffer')) + '</a></div>';

    h += '<div class="list-tools">' +
      '<div class="search">' + U.icon('doc') + '<input type="search" id="lq" value="' + U.esc(state.q) + '" placeholder="' + U.esc(U.t('list.searchPh')) + '"></div>' +
      '<div class="chip-row" id="statusChips">' + STATUSES.map(function (s) {
        return '<button type="button" class="chipbtn' + (state.status === s ? ' active' : '') + '" data-status="' + s + '">' + U.esc(s === 'all' ? U.t('c.all') : U.t('status.' + s)) + '</button>';
      }).join('') + '</div>' +
      '<select id="lloc" title="' + U.esc(U.t('list.locFilter')) + '">' + locOptions() + '</select>' +
      '<button type="button" class="chipbtn' + (state.favOnly ? ' active' : '') + '" id="lFav" title="' + U.esc(U.t('list.favs')) + '">' + U.esc(U.t('list.favs')) + '</button>' +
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
    p.querySelector('#lloc').addEventListener('change', function (e) { state.loc = e.target.value; render(); });
    p.querySelector('#lFav').addEventListener('click', function () { state.favOnly = !state.favOnly; render(); });
    p.querySelector('#lsort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    p.querySelectorAll('[data-status]').forEach(function (b) {
      b.addEventListener('click', function () { state.status = b.getAttribute('data-status'); render(); });
    });
    p.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () { act(b.getAttribute('data-act'), b.getAttribute('data-id')); });
    });
  }

  function locOptions() {
    var locs = {};
    MiraiStore.listOffers({}).forEach(function (o) { if (o.location) locs[o.location] = 1; });
    var opts2 = ['<option value="all">' + U.esc(U.t('list.allLocations')) + '</option>'];
    Object.keys(locs).sort().forEach(function (l) {
      opts2.push('<option value="' + U.esc(l) + '"' + (state.loc === l ? ' selected' : '') + '>' + U.esc(l) + '</option>');
    });
    return opts2.join('');
  }

  function row(o, inCompare) {
    var workers = MiraiStore.workersOf(o);
    var fig = figures(o);
    var hsum = (typeof MiraiHealth !== 'undefined') ? MiraiHealth.summary(o, { thresholds: MiraiStore.getHealthThresholds() }) : null;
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

    var figBits = [];
    if (fig.base != null) figBits.push(U.t('list.fig.base') + ' ' + U.fmtYen(fig.base));
    if (fig.remN != null) figBits.push(U.t('list.fig.noOT') + ' <span class="' + (fig.remN < 0 ? 'fig-neg' : '') + '">' + U.fmtYen(Math.round(fig.remN)) + '</span>');
    if (fig.gain != null) figBits.push('<span class="fig-gain">+' + U.fmtYen(Math.round(fig.gain)) + ' ' + U.t('list.fig.prop') + '</span>');
    var healthBadge = '';
    if (hsum && hsum.counts.critical > 0) healthBadge = '<span class="hc-chip critical" title="' + U.esc(U.t('hc.title')) + '">' + hsum.counts.critical + ' ' + U.esc(U.t('hc.critical')) + '</span>';
    else if (hsum && hsum.counts.review > 0) healthBadge = '<span class="hc-chip review" title="' + U.esc(U.t('hc.title')) + '">' + hsum.counts.review + ' ' + U.esc(U.t('hc.review')) + '</span>';
    var star = '<button type="button" class="fav-star' + (o.favorite ? ' on' : '') + '" data-act="fav" data-id="' + U.esc(o.id) + '" title="' + U.esc(U.t('list.favs')) + '" aria-pressed="' + !!o.favorite + '">' + (o.favorite ? '★' : '☆') + '</button>';

    return '<div class="offer-row"><div><div class="offer-name">' + star + '<a href="app.html?id=' + encodeURIComponent(o.id) + '">' + U.esc(o.name || o.job || U.t('list.untitled')) + '</a>' +
      '<span class="status-badge st-' + o.status + '">' + U.esc(U.t('status.' + o.status)) + '</span>' + healthBadge + '</div>' +
      (figBits.length ? '<div class="offer-figs">' + figBits.join('<span class="dot-sep">·</span>') + '</div>' : '') +
      '<div class="offer-meta"><span>' + U.esc([o.company, o.job, o.location].filter(Boolean).join(' · ') || '—') + '</span>' +
      '<span>' + U.esc(U.tp(workers > 0 ? 'list.workersN' : 'list.noWorkers', { n: workers })) + '</span>' +
      '<span>' + U.esc(U.tp('dash.updatedAt', { date: U.fmtDate(o.updatedAt, U.getLang()) })) + '</span></div></div>' +
      '<div class="offer-actions">' + acts + '</div></div>';
  }

  function act(a, id) {
    var o = MiraiStore.getOffer(id);
    if (!o) return;
    if (a === 'fav') { MiraiStore.toggleFavorite(id); render(); }
    else if (a === 'dup') { MiraiStore.duplicateOffer(id); U.toast(U.t('toast.duplicated')); render(); }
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
