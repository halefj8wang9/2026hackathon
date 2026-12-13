(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore;
  var shell = MiraiWShell.mount('priorities', render);
  var KEYS = ['guaranteedSalary', 'housingSupport', 'transportSupport', 'workHours', 'overtimeIndependence', 'savingsPotential', 'remittanceCapacity', 'contractStability'];
  function esc(x) { return U.esc(x); }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var pr = S.getPriorities();
    var h = '<div class="page-head"><h2 data-i18n="wn.priorities"></h2></div><p class="muted small" data-i18n="wp.sub"></p>';
    h += '<div class="panel">';
    KEYS.forEach(function (k) {
      var v = +pr[k] || 0;
      h += '<div class="field"><label for="pr-' + k + '" data-i18n="wp.k.' + k + '"></label>' +
        '<input type="range" min="1" max="5" step="1" value="' + v + '" id="pr-' + k + '" class="budget-slider">' +
        '<div class="prio-scale"><span class="muted small" data-i18n="wp.low"></span><strong id="prv-' + k + '">' + v + '</strong><span class="muted small" data-i18n="wp.high"></span></div></div>';
    });
    h += '</div><div class="panel"><p class="panel-title" data-i18n="wp.tradeTitle"></p><p class="muted small" data-i18n="wp.tradeBody"></p></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    KEYS.forEach(function (k) {
      var el = document.getElementById('pr-' + k);
      el.addEventListener('input', function () {
        var np = S.getPriorities();
        np[k] = +el.value;
        S.setPriorities(np);
        document.getElementById('prv-' + k).textContent = el.value;
      });
    });
  }
  render();
})();
