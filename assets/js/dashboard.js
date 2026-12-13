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
      statCard(st.scenariosTotal, 'dash.stats.scenarios') +
      '</div>';

    // offers that need attention, from the deterministic health check
    if (typeof MiraiHealth !== 'undefined') {
      var flagged = MiraiStore.listOffers({}).filter(function (o) { return o.status !== 'archived'; }).map(function (o) {
        return { o: o, h: MiraiHealth.summary(o, { thresholds: MiraiStore.getHealthThresholds(),
          oncostPct: o.improvement && o.improvement.oncostPct, marginalPct: o.improvement && o.improvement.marginalPct }) };
      }).filter(function (x) { return x.h.counts.critical > 0 || x.h.counts.review > 0; });
      flagged.sort(function (a, b) { return (b.h.counts.critical - a.h.counts.critical) || (b.h.counts.review - a.h.counts.review); });
      h += '<div class="panel att-panel"><p class="panel-title">' + U.esc(U.t('dash.attention')) + '</p>';
      if (!flagged.length) {
        h += '<p class="muted small">' + U.esc(U.t('dash.noAttention')) + '</p>';
      } else {
        flagged.slice(0, 4).forEach(function (x) {
          var chips = '';
          if (x.h.counts.critical) chips += '<span class="hc-chip critical">' + x.h.counts.critical + ' ' + U.esc(U.t('hc.critical')) + '</span>';
          if (x.h.counts.review) chips += '<span class="hc-chip review">' + x.h.counts.review + ' ' + U.esc(U.t('hc.review')) + '</span>';
          h += '<div class="offer-row"><div><div class="offer-name"><a href="app.html?id=' + encodeURIComponent(x.o.id) + '">' + U.esc(x.o.name || x.o.job || U.t('list.untitled')) + '</a>' + chips + '</div>' +
            '<div class="offer-meta"><span>' + U.esc([x.o.company, x.o.job].filter(Boolean).join(' · ') || '—') + '</span></div></div>' +
            '<div class="offer-actions"><a class="btn btn-sm" href="app.html?id=' + encodeURIComponent(x.o.id) + '">' + U.esc(U.t('c.view')) + '</a></div></div>';
        });
        if (flagged.length > 4) h += '<p class="muted small" style="margin-top:6px">' + U.esc(U.tp('dash.moreAttention', { n: flagged.length - 4 })) + '</p>';
      }
      h += '</div>';
    }

    // quick actions, incl. JSON backup/restore (data stays on this device)
    h += '<div class="quick-row"><span class="quick-lbl">' + U.esc(U.t('dash.quick')) + '</span>' +
      '<a class="qa-chip" href="app.html">' + U.icon('plus') + '<span>' + U.esc(U.t('dash.new')) + '</span></a>' +
      '<a class="qa-chip" href="offers.html">' + U.icon('offers') + '<span>' + U.esc(U.t('nav.offers')) + '</span></a>' +
      '<button type="button" class="qa-chip" id="btnBackup">' + U.icon('download') + '<span>' + U.esc(U.t('dash.export')) + '</span></button>' +
      '<button type="button" class="qa-chip" id="btnRestore">' + U.icon('doc') + '<span>' + U.esc(U.t('dash.import')) + '</span></button>' +
      '<input type="file" id="restoreFile" accept=".json,application/json" style="display:none"></div>';

    h += '<div class="panel"><p class="panel-title">' + U.esc(U.t('dash.recent')) + '</p>';
    if (!offers.length) h += '<div class="empty-state">' + U.esc(U.t('dash.empty')) + '</div>';
    else offers.forEach(function (o) { h += offerRow(o); });
    h += '</div>';
    p.innerHTML = h;
    U.applyStatic(p);
    p.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () { location.href = 'app.html?id=' + b.getAttribute('data-open'); });
    });
    var bb = document.getElementById('btnBackup');
    if (bb) bb.addEventListener('click', function () {
      var blob = new Blob([MiraiStore.exportData()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mirai-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
      U.toast(U.t('toast.saved'));
    });
    var br = document.getElementById('btnRestore'), rf = document.getElementById('restoreFile');
    if (br && rf) {
      br.addEventListener('click', function () { rf.click(); });
      rf.addEventListener('change', function () {
        var f = rf.files && rf.files[0];
        if (!f) return;
        var rd = new FileReader();
        rd.onload = function () {
          var res = MiraiStore.importData(String(rd.result || ''));
          rf.value = '';
          if (res.ok) { U.toast(U.tp('dash.importOk', { n: res.added })); render(); }
          else U.toast(U.t('dash.importBad'), 'bad');
        };
        rd.readAsText(f);
      });
    }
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
