(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore;
  var shell = MiraiWShell.mount('settings', render);
  function esc(x) { return U.esc(x); }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var h = '<div class="page-head"><h2 data-i18n="wn.settings"></h2></div>';
    h += '<div class="panel"><p class="panel-title" data-i18n="wset.data"></p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-sm" id="btnBackup">' + U.icon('download') + ' <span data-i18n="dash.export"></span></button>' +
      '<button type="button" class="btn btn-sm" id="btnRestore">' + U.icon('doc') + ' <span data-i18n="dash.import"></span></button>' +
      '<input type="file" id="restoreFile" accept=".json" style="display:none">' +
      '<button type="button" class="btn btn-ghost btn-sm" id="btnResetDemo">' + U.icon('archive') + ' <span data-i18n="wset.resetDemo"></span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm btn-danger" id="btnClear">' + U.icon('trash') + ' <span data-i18n="wset.clearAll"></span></button></div></div>';
    h += '<div class="panel"><p class="panel-title" data-i18n="wset.privacyT"></p>' +
      '<p class="muted small" data-i18n="wset.privacyB1"></p>' +
      '<p class="muted small" style="margin-top:6px" data-i18n="wset.privacyB2"></p>' +
      '<p class="muted small" style="margin-top:6px" data-i18n="wset.privacyB3"></p></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    var f = document.getElementById('restoreFile');
    document.getElementById('btnBackup').addEventListener('click', function () {
      var blob = new Blob([S.exportData()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mirai-worker-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
      U.toast(U.t('toast.saved'));
    });
    document.getElementById('btnRestore').addEventListener('click', function () { f.click(); });
    f.addEventListener('change', function () {
      var file = f.files && f.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var res = S.importData(String(rd.result || ''));
        f.value = '';
        if (res.ok) { U.toast(U.tp('dash.importOk', { n: res.added })); } else { U.toast(U.t('dash.importBad'), 'bad'); }
        render();
      };
      rd.readAsText(file);
    });
    document.getElementById('btnResetDemo').addEventListener('click', function () {
      U.confirmDialog(U.t('wset.resetDemoQ'), U.t('c.confirm'), function () { MiraiWorkerSeed.seed(S, true); U.toast(U.t('c.saved')); render(); });
    });
    document.getElementById('btnClear').addEventListener('click', function () {
      U.confirmDialog(U.t('wset.clearAllQ'), U.t('c.delete'), function () { S.resetAll(); U.toast(U.t('toast.deleted')); location.href = 'dashboard.html'; });
    });
  }
  render();
})();
