// Mirai Workers - dashboard: everything computed from the worker's own saved data.
(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc, C = MiraiCalc;
  var shell = MiraiWShell.mount('dashboard', render);
  MiraiWorkerSeed.seed(S, false);
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }

  function bestOffer() {
    var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var best = null, bestSave = -Infinity;
    offers.forEach(function (o) {
      var s = W.incomeSummary(o, S.getGoals());
      if (isFinite(s.saveMonthly) && s.saveMonthly > bestSave) { bestSave = s.saveMonthly; best = { o: o, s: s }; }
    });
    return best;
  }
  function stat(num, key) { return '<div class="stat-card"><div class="stat-num num">' + esc(String(num)) + '</div><div class="stat-lbl">' + esc(U.t(key)) + '</div></div>'; }

  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var st = S.stats();
    var goals = S.getGoals();
    var best = bestOffer();
    var p = shell.page;
    var h = '';
    h += '<div class="page-head"><h2 data-i18n="wd.title"></h2><a class="btn btn-primary" href="offers.html">' + U.icon('plus') + ' <span data-i18n="wd.new"></span></a></div>';
    h += '<p class="muted small" style="margin-bottom:14px" data-i18n="wd.sub"></p>';
    var saveMo = best ? best.s.saveMonthly : 0;
    var remN = best ? best.s.remainingN : 0;
    h += '<div class="stat-grid">' +
      stat(st.active, 'wd.stats.offers') +
      stat(best ? U.esc(yen(best.s.takeN)) : '—', 'wd.stats.incomeN') +
      stat(best ? esc((best.s.remainingN < 0 ? '' : '') + yen(best.s.remainingN)) : '—', 'wd.stats.after') +
      stat(best ? yen(saveMo) : '—', 'wd.stats.saveMo') +
      stat(st.questionsOpen, 'wd.stats.questions') +
      '</div>';
    if (best && best.s.remainingN < 0) h += '<ul class="note-list"><li class="danger">' + esc(U.t('wd.deficitNote')) + '</li></ul>';
    // savings goals progress
    h += '<div class="panel"><p class="panel-title" data-i18n="wd.goalsTitle"></p>';
    if (!best) h += '<div class="empty-state" data-i18n="wd.empty"></div>';
    else {
      var g = W.goalsSummary(best.o, goals);
      h += '<p class="muted small" style="margin-bottom:10px">' + esc(U.tp('wd.goalsFrom', { name: best.o.name || best.o.job || best.o.company })) + '</p>';
      if (!g.goals.length) h += '<p class="muted small" data-i18n="wd.noGoals"></p>';
      g.goals.forEach(function (gl) {
        var target = gl.target;
        var achieved = Math.max(0, gl.note && gl.note.possible != null ? gl.note.possible : 0);
        var cover = target > 0 ? Math.min(100, achieved / target * 100) : 0;
        var done = achieved >= target - 1e-9;
        var months = gl.months != null ? U.tp('wd.months', { n: gl.months }) : '';
        h += '<div class="goal-row"><div class="goal-lbl"><span>' + esc(U.t('wd.goal.' + gl.id)) + '</span>' +
          '<span class="goal-nums"><strong class="' + (done ? 'fig-gain' : '') + '">' + yen(achieved) + '</strong> / ' + yen(target) + '</span></div>' +
          '<div class="goal-track"><span class="goal-fill' + (done ? ' done' : '') + '" style="width:' + cover.toFixed(1) + '%"></span></div></div>' +
          '<div>' + (done ? '<span class="hc-chip ok">' + esc(U.t('wd.onTrack')) + '</span>' : '<span class="hc-chip review">' + esc(U.t('wd.gap')) + '</span>') + '</div></div>';
      });
      h += '<p class="hint" style="margin-top:8px" data-i18n="wd.goalsNote"></p>';
    }
    h += '</div>';
    // attention: offers with problems/preferences
    var flagged = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; }).map(function (o) { return { o: o, r: W.whealth(o, goals, null, S.getPriorities()) }; }).filter(function (x) { return x.r.counts.problem || x.r.counts.preference; });
    h += '<div class="panel"><p class="panel-title" data-i18n="wd.attention"></p>';
    if (!flagged.length) h += '<p class="muted small" data-i18n="wd.noAttention"></p>';
    else flagged.slice(0, 4).forEach(function (x) {
      var chips = '';
      if (x.r.counts.problem) chips += '<span class="hc-chip critical">' + x.r.counts.problem + ' ' + esc(U.t('wk.sev.problem')) + '</span>';
      if (x.r.counts.preference) chips += '<span class="hc-chip review">' + x.r.counts.preference + ' ' + esc(U.t('wk.sev.preference')) + '</span>';
      h += '<div class="offer-row"><div><div class="offer-name"><a href="offer.html?id=' + encodeURIComponent(x.o.id) + '">' + esc(x.o.name || x.o.job || '—') + '</a>' + chips + '</div>' +
        '<div class="offer-meta"><span>' + esc([x.o.company, x.o.location].filter(Boolean).join(' · ') || '—') + '</span></div></div>' +
        '<div class="offer-actions"><a class="btn btn-sm" href="offer.html?id=' + encodeURIComponent(x.o.id) + '" data-i18n="c.view"></a></div></div>';
    });
    h += '</div>';
    // recent activity
    h += '<div class="panel"><p class="panel-title" data-i18n="wd.recent"></p>';
    var rec = S.listOffers({}).slice(0, 4);
    if (!rec.length) h += '<div class="empty-state" data-i18n="wd.empty"></div>';
    rec.forEach(function (o) {
      var s = W.incomeSummary(o, goals);
      h += '<div class="offer-row"><div><div class="offer-name">' + (o.favorite ? '<span class="fav-star on" style="display:inline">★</span>' : '') + '<a href="offer.html?id=' + encodeURIComponent(o.id) + '">' + esc(o.name || o.job || '—') + '</a>' + (o.original ? '<span class="status-badge st-ready">' + esc(U.t('wk.fromEmployer')) + '</span>' : '') + '</div>' +
        '<div class="offer-figs"><span>' + esc(U.t('list.fig.base')) + ' ' + yen(s.base) + '</span><span class="dot-sep">·</span><span>' + esc(U.t('wd.after')) + ' ' + yen(s.remainingN) + '</span><span class="dot-sep">·</span><span>' + esc(U.tp('dash.updatedAt', { date: U.fmtDate(o.updatedAt, U.getLang()) })) + '</span></div></div>' +
        '<div class="offer-actions"><a class="btn btn-sm" href="offer.html?id=' + encodeURIComponent(o.id) + '" data-i18n="c.view"></a></div></div>';
    });
    h += '</div>';
    p.innerHTML = h;
    U.applyStatic(p);
  }
  render();
})();
