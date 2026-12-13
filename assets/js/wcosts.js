(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc;
  var shell = MiraiWShell.mount('costs', render);
  var PKEYS = W.PERSONAL_KEYS, OVERLAP = W.OVERLAP_KEYS;
  var PLBL = { housing: 's1.housing', utilities: 's1.utilities', transport: 's1.transport', food: 'wx.food', mobile: 'wx.mobile', healthcare: 'wx.healthcare', personal: 'wx.personal', remittance: 'wx.remittance', debt: 'wx.debt', other: 'wx.other' };
  var editId = null;
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function pnum(v) { var p = MiraiCalc.parseField(v == null ? '' : v); return p.provided && !p.invalid ? p.value : 0; }
  function total(items) {
    var t = 0;
    PKEYS.forEach(function (k) { var cell = items[k] || {}; t += OVERLAP.indexOf(k) >= 0 ? (cell.employerProvided ? 0 : pnum(cell.amount)) : pnum(items[k]); });
    return t;
  }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var profs = S.listProfiles();
    var h = '<div class="page-head"><h2 data-i18n="wn.costs"></h2>';
    if (!editId) h += '<button type="button" class="btn btn-primary" id="btnNewP">' + U.icon('plus') + ' <span data-i18n="wc.newProfile"></span></button>';
    h += '</div><p class="muted small" data-i18n="wc.costsSub"></p>';
    if (editId) {
      var pr = S.getProfile(editId);
      if (pr) h += editor(pr);
      else editId = null;
    } else {
      h += '<div class="panel">';
      if (!profs.length) h += '<div class="empty-state" data-i18n="wc.noProfiles"></div>';
      profs.forEach(function (pr) {
        h += '<div class="offer-row"><div><div class="offer-name">' + esc(pr.name) + '</div>' +
          '<div class="offer-meta"><span>' + esc(U.tp('wc.perMonth', { x: yen(total(pr.items)) })) + '</span></div></div>' +
          '<div class="offer-actions">' +
          '<button class="btn btn-sm" data-edit="' + pr.id + '" data-i18n="wc.edit"></button>' +
          '<button class="btn btn-sm" data-dup="' + pr.id + '">' + U.icon('copy') + '</button>' +
          '<button class="btn btn-sm btn-ghost" data-del="' + pr.id + '">' + U.icon('trash') + '</button>' +
          '</div></div>';
      });
      h += '</div>';
      h += '<div class="panel"><p class="panel-title" data-i18n="wc.applyTitle"></p>';
      var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
      if (!offers.length) h += '<div class="empty-state" data-i18n="wo.emptyAll"></div>';
      offers.forEach(function (o) {
        h += '<div class="offer-row"><div><div class="offer-name">' + esc(o.name || o.job || '—') + '</div></div>' +
          '<div><select data-apply="' + o.id + '"><option value="">' + esc(U.t('wc.noProfileSel')) + '</option>' +
          profs.map(function (pr) { return '<option value="' + pr.id + '"' + (o.profileId === pr.id ? ' selected' : '') + '>' + esc(pr.name) + '</option>'; }).join('') + '</select></div></div>';
      });
      h += '</div>';
    }
    p.innerHTML = h;
    U.applyStatic(p);
    wire();
  }
  function editor(pr) {
    var h = '<div class="panel"><div class="page-head" style="margin-bottom:10px"><h2 style="font-size:17px">' + esc(pr.name) + '</h2>' +
      '<div style="display:flex;gap:8px"><button type="button" class="btn btn-sm" id="pSave" data-i18n="c.save"></button><button type="button" class="btn btn-ghost btn-sm" id="pBack">←</button></div></div>';
    h += '<div class="field"><label for="pName">' + esc(U.t('wc.profileName')) + '</label><input type="text" id="pName" maxlength="60" value="' + esc(pr.name) + '"></div>';
    h += '<p class="hint" data-i18n="wc.overlapNote"></p>';
    PKEYS.forEach(function (k) {
      var isOver = OVERLAP.indexOf(k) >= 0;
      var cell = pr.items[k] || {};
      var v = isOver ? cell.amount : pr.items[k];
      var cb = isOver ? '<label class="lever-check" style="margin-top:4px"><input type="checkbox" id="ep-' + k + '"' + (cell.employerProvided ? ' checked' : '') + '> <span data-i18n="wc.employerCovers"></span></label>' : '';
      h += '<div class="field"><label for="ei-' + k + '">' + esc(U.t(PLBL[k])) + '</label><div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="ei-' + k + '" value="' + esc(v == null ? '' : v) + '"></div>' + cb + '</div>';
    });
    h += '</div>';
    return h;
  }
  function wire() {
    var p = shell.page;
    var bn = p.querySelector('#btnNewP');
    if (bn) bn.addEventListener('click', function () { var np = S.createProfile(U.t('wc.defaultProfile'), S.emptyExpenses()); editId = np.id; render(); });
    p.querySelectorAll('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { editId = b.getAttribute('data-edit'); render(); }); });
    p.querySelectorAll('[data-dup]').forEach(function (b) { b.addEventListener('click', function () { S.duplicateProfile(b.getAttribute('data-dup')); U.toast(U.t('toast.duplicated')); render(); }); });
    p.querySelectorAll('[data-del]').forEach(function (b) { b.addEventListener('click', function () {
      U.confirmDialog(U.t('wc.delProfile'), U.t('c.delete'), function () { S.removeProfile(b.getAttribute('data-del')); U.toast(U.t('toast.deleted')); render(); });
    }); });
    var ps = p.querySelector('#pSave');
    if (ps) ps.addEventListener('click', function () {
      var items = {};
      PKEYS.forEach(function (k) {
        var el = document.getElementById('ei-' + k);
        if (OVERLAP.indexOf(k) >= 0) items[k] = { amount: el ? el.value.trim() : '', employerProvided: document.getElementById('ep-' + k) ? document.getElementById('ep-' + k).checked : false };
        else items[k] = el ? el.value.trim() : '';
      });
      S.updateProfile(editId, { name: document.getElementById('pName').value.trim(), items: items });
      // apply edited profile to any offers bound to it
      S.raw().offers.forEach(function (o) { if (o.profileId === editId) { S.updateOfferDeep(o.id, function (d) { d.expenses = JSON.parse(JSON.stringify(items)); }); } });
      U.toast(U.t('toast.saved')); editId = null; render();
    });
    var pb = p.querySelector('#pBack'); if (pb) pb.addEventListener('click', function () { editId = null; render(); });
    p.querySelectorAll('[data-apply]').forEach(function (sel) { sel.addEventListener('change', function () {
      var oid = sel.getAttribute('data-apply');
      var pr = S.getProfile(sel.value);
      S.updateOfferDeep(oid, function (d) { d.profileId = sel.value || null; if (pr) d.expenses = JSON.parse(JSON.stringify(pr.items)); });
      U.toast(U.t('toast.saved'));
    }); });
  }
  render();
})();
