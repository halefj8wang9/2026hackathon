(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc;
  var shell = MiraiWShell.mount('savings', render);
  var FIELDS = [['monthlySave', 'ws.f.monthlySave'], ['annualSave', 'ws.f.annualSave'], ['emergencyFund', 'ws.f.emergencyFund'], ['remittanceMonthly', 'ws.f.remittanceMonthly'], ['relocationCost', 'ws.f.relocationCost'], ['otherGoal', 'ws.f.otherGoal']];
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var g = S.getGoals();
    var h = '<div class="page-head"><h2 data-i18n="wn.savings"></h2></div><p class="muted small" data-i18n="ws.sub"></p>';
    h += '<div class="grid-2"><div><fieldset class="fgroup"><legend data-i18n="ws.goals"></legend>';
    FIELDS.forEach(function (f) {
      h += '<div class="field"><label for="g-' + f[0] + '" data-i18n="' + f[1] + '"></label><div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="g-' + f[0] + '" value="' + esc(g[f[0]] || '') + '"></div></div>';
    });
    h += '<div class="field"><label for="g-otherGoalName" data-i18n="ws.f.otherGoalName"></label><input type="text" id="g-otherGoalName" maxlength="60" value="' + esc(g.otherGoalName || '') + '"></div>';
    h += '</fieldset><p class="hint" data-i18n="ws.uncertainty"></p></div>';
    h += '<div class="results-col"><div id="gsRes"></div></div></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    U.moneyifyAll(p);
    renderTable();
    p.querySelectorAll('input').forEach(function (n) {
      n.addEventListener('input', function () {
        var ng = {};
        FIELDS.forEach(function (f) { ng[f[0]] = document.getElementById('g-' + f[0]).value.trim(); });
        ng.otherGoalName = document.getElementById('g-otherGoalName').value.trim();
        S.setGoals(ng);
        renderTable();
      });
    });
  }
  function renderTable() {
    var box = document.getElementById('gsRes');
    if (!box) return;
    var goals = S.getGoals();
    var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var h = '<div class="panel"><p class="panel-title" data-i18n="ws.perOffer"></p>';
    if (!offers.length) { box.innerHTML = h + '<div class="empty-state" data-i18n="wo.emptyAll"></div>'; U.applyStatic(box); return; }
    offers.forEach(function (o) {
      var s = W.incomeSummary(o, goals);
      var r = W.goalsSummary(o, goals);
      h += '<div class="scn-row"><div class="scn-main"><strong>' + esc(o.name || o.job || '—') + '</strong>' +
        '<div class="offer-figs"><span>' + esc(U.t('wd.saveMo')) + ' <span class="' + (s.saveMonthly < 0 ? 'fig-neg' : 'fig-gain') + '">' + yens(s.saveMonthly) + '</span></span>' +
        '<span class="dot-sep">·</span><span data-i18n="wov.saveYr"></span> ' + yens(s.saveAnnual) + '</div>';
      if (r.goals.length) {
        h += '<div class="goal-rows" style="margin-top:8px">';
        r.goals.forEach(function (gl) {
          var target = gl.target;
          var achieved = Math.max(0, gl.note && gl.note.possible != null ? gl.note.possible : Math.round(s.saveMonthly));
          var cover = target > 0 ? Math.min(100, achieved / target * 100) : 0;
          var done = achieved >= target - 1e-9;
          h += '<div class="goal-row"><div class="goal-lbl"><span>' + esc(U.t('wd.goal.' + gl.id)) + '</span>' +
            '<span class="goal-nums"><strong class="' + (done ? 'fig-gain' : '') + '">' + yen(achieved) + '</strong> / ' + yen(target) + '</span></div>' +
            '<div class="goal-track"><span class="goal-fill' + (done ? ' done' : '') + '" style="width:' + cover.toFixed(1) + '%"></span></div>' +
            (gl.months != null ? '<div class="goal-sub">' + esc(U.tp('wd.months', { n: gl.months })) + '</div>' : '') +
            (done ? '<span class="hc-chip ok">' + esc(U.t('wd.onTrack')) + '</span>' : '') +
            '</div>';
        });
        h += '</div>';
      }
      h += '</div></div>';
    });
    h += '<p class="hint" data-i18n="ws.relationship"></p></div>';
    box.innerHTML = h;
    U.applyStatic(box);
  }
  function yens(n) { return U.fmtYenSigned(Math.round(n)); }
  render();
})();
