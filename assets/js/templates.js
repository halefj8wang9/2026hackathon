// Templates — save offers as reusable starting points; create, rename, use, delete.
(function () {
  'use strict';
  var U = MiraiUI;

  function render() {
    if (typeof shellHolder === 'undefined' || !shellHolder) return;
    MiraiSeed.seed(MiraiStore, false);
    shellHolder.setTitle(U.esc(U.t('nav.templates')));
    var p = shellHolder.page;
    var tpls = MiraiStore.listTemplates();

    var h = '<div class="page-head"><h2>' + U.esc(U.t('tpl.title')) + '</h2>' +
      '<button type="button" class="btn btn-primary" id="btnNewTpl">' + U.icon('plus') + ' ' + U.esc(U.t('tpl.new')) + '</button></div>' +
      '<p class="muted small">' + U.esc(U.t('tpl.sub')) + '</p>';

    h += '<div class="panel" style="margin-top:16px">';
    if (!tpls.length) h += '<div class="empty-state">' + U.esc(U.t('tpl.empty')) + '</div>';
    tpls.forEach(function (t) {
      h += '<div class="offer-row"><div><div class="offer-name">' + U.esc(t.name) + '</div>' +
        '<div class="offer-meta"><span>' + U.esc([t.company, t.job, t.location].filter(Boolean).join(' · ') || '—') + '</span>' +
        '<span>' + U.esc(U.tp('tpl.updatedAt', { date: U.fmtDate(t.updatedAt, U.getLang()) })) + '</span></div></div>' +
        '<div class="offer-actions">' +
        '<a class="btn btn-sm btn-primary" href="app.html?from=' + encodeURIComponent(t.id) + '">' + U.esc(U.t('tpl.use')) + '</a>' +
        '<a class="btn btn-sm" href="app.html?tpl=' + encodeURIComponent(t.id) + '">' + U.esc(U.t('tpl.edit')) + '</a>' +
        '<button type="button" class="btn btn-sm" data-rename="' + U.esc(t.id) + '">' + U.esc(U.t('c.rename')) + '</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-del="' + U.esc(t.id) + '">' + U.icon('trash') + '</button>' +
        '</div></div>';
    });
    h += '</div>';
    p.innerHTML = h;

    var bnt = document.getElementById('btnNewTpl');
    if (bnt) bnt.addEventListener('click', function () {
      var blank = { name: '', company: '', job: '', location: '', orgId: MiraiStore.activeOrg(), inputs: MiraiStore.emptyInputs(), improvement: MiraiStore.emptyImprovement() };
      var t2 = MiraiStore.createTemplate(blank, '');
      location.href = 'app.html?tpl=' + encodeURIComponent(t2.id);
    });

    p.querySelectorAll('[data-rename]').forEach(function (b) {
      b.addEventListener('click', function () { renameDialog(b.getAttribute('data-rename')); });
    });
    p.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = MiraiStore.getTemplate(b.getAttribute('data-del'));
        U.confirmDialog(U.tp('list.deleteTemplateConfirm', { name: t ? t.name : '—' }), U.t('c.delete'), function () {
          MiraiStore.removeTemplate(b.getAttribute('data-del')); U.toast(U.t('toast.deleted')); render();
        });
      });
    });
  }

  function renameDialog(id) {
    var t = MiraiStore.getTemplate(id);
    if (!t) return;
    var ov = document.createElement('div');
    ov.className = 'modal-ov';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' +
      '<div class="field"><label for="tplName">' + U.esc(U.t('c.rename')) + '</label>' +
      '<input id="tplName" type="text" maxlength="80" value="' + U.esc(t.name) + '"></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-x>' + U.esc(U.t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" data-y>' + U.esc(U.t('c.save')) + '</button></div></div>';
    document.body.appendChild(ov);
    var inp = ov.querySelector('#tplName'); inp.focus(); inp.select();
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.querySelector('[data-y]').addEventListener('click', function () {
      var v = inp.value.trim();
      if (v) { MiraiStore.updateTemplate(id, { name: v }); U.toast(U.t('toast.saved')); }
      ov.remove(); render();
    });
  }

  var shellHolder = MiraiShell.mount('templates', render);
  render();
})();
