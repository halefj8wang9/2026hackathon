// Dashboard — overview stats computed from real saved data only.
(function () {
  'use strict';
  var U = MiraiUI;

  function isDemo() { return MiraiStore.raw().offers.some(function (o) { return String(o.id).indexOf('demo-') === 0; }); }

  function render() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    if (new URLSearchParams(location.search).get('demo') === '1') MiraiSeed.seed(MiraiStore, true);
    else MiraiSeed.seed(MiraiStore, false);

    var st = MiraiStore.stats();
    var offers = MiraiStore.listOffers({ sort: 'updated' }).slice(0, 4);

    shellHolder.setTitle(U.esc(U.t('nav.overview')));
    var p = shellHolder.page;
    var h = '';
    if (isDemo()) h += '<div class="demo-banner">' + U.esc(U.t('dash.demoBanner')) + '</div>';

    h += '<div class="page-head"><h2>' + U.esc(U.t('dash.title')) + '</h2>' +
      '<a class="btn btn-primary" href="app.html">' + U.icon('plus') + ' ' + U.esc(U.t('dash.new')) + '</a></div>';

    h += '<div class="stat-grid">' +
      statCard(st.total, 'dash.stats.total') +
      statCard(st.drafts, 'dash.stats.draft') +
      statCard(st.coveredPositions, 'dash.stats.covered', 'dash.stats.coveredNote') +
      statCard(st.recent ? U.fmtDate(st.recent.updatedAt, U.getLang()) : '—', 'dash.recent', null, true) +
      '</div>';

    h += '<div class="panel"><p class="panel-title">' + U.esc(U.t('dash.recent')) + '</p>';
    if (!offers.length) h += '<div class="empty-state">' + U.esc(U.t('dash.empty')) + '</div>';
    else offers.forEach(function (o) { h += offerRow(o); });
    h += '</div>';
    p.innerHTML = h;
    U.applyStatic(p);
    p.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () { location.href = 'app.html?id=' + b.getAttribute('data-open'); });
    });
  }

  function statCard(num, key, noteKey, isText) {
    return '<div class="stat-card"><div class="stat-num num">' + (isText ? '<span style="font-size:17px">' + U.esc(String(num)) + '</span>' : U.esc(String(num))) + '</div>' +
      '<div class="stat-lbl">' + U.esc(U.t(key)) + '</div>' +
      (noteKey ? '<div class="stat-note">' + U.esc(U.t(noteKey)) + '</div>' : '') + '</div>';
  }

  function offerRow(o) {
    return '<div class="offer-row"><div><div class="offer-name"><a href="app.html?id=' + encodeURIComponent(o.id) + '">' + U.esc(o.name || o.job || U.t('list.untitled')) + '</a>' +
      '<span class="status-badge st-' + o.status + '">' + U.esc(U.t('status.' + o.status)) + '</span></div>' +
      '<div class="offer-meta"><span>' + U.esc([o.company, o.job, o.location].filter(Boolean).join(' · ') || '—') + '</span>' +
      '<span>' + U.esc(U.tp(MiraiStore.workersOf(o) > 0 ? 'list.workersN' : 'list.noWorkers', { n: MiraiStore.workersOf(o) })) + '</span>' +
      '<span>' + U.esc(U.tp('dash.updatedAt', { date: U.fmtDate(o.updatedAt, U.getLang()) })) + '</span></div></div>' +
      '<div class="offer-actions"><button type="button" class="btn btn-sm" data-open="' + U.esc(o.id) + '">' + U.esc(U.t('c.view')) + '</button></div></div>';
  }

  var shellHolder = MiraiShell.mount('overview', render);
  render();
})();
