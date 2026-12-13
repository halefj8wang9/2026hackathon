// Mirai Workers - offer detail + personal income simulator.
(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc, C = MiraiCalc;
  var shell = MiraiWShell.mount('offers', render);
  if (shell && shell.page) shell.page.classList.add('page-full'); // worker offer uses full width
  var id = new URLSearchParams(location.search).get('id');
  function doc() { return S.getOffer(id); }
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function yens(n) { return U.fmtYenSigned(Math.round(n)); }
  var INPUT_KEYS = ['base', 'overtime', 'taxesW', 'insuranceW', 'taxesN', 'insuranceN', 'housing', 'utilities', 'transport'];
  var PKEYS = W.PERSONAL_KEYS, OVERLAP = W.OVERLAP_KEYS;
  var PLBL = { housing: 's1.housing', utilities: 's1.utilities', transport: 's1.transport', food: 'wx.food', mobile: 'wx.mobile', healthcare: 'wx.healthcare', personal: 'wx.personal', remittance: 'wx.remittance', debt: 'wx.debt', other: 'wx.other' };

  function collect() {
    S.updateOfferDeep(id, function (d) {
      ['name', 'company', 'job', 'location'].forEach(function (k) {
        var el = document.getElementById('i-meta-' + k); if (el) d[k] = el.value.trim();
      });
      INPUT_KEYS.forEach(function (k) {
        var el = document.getElementById('i-in-' + k); if (el) d.inputs[k] = el.value.trim();
      });
      var oh = document.getElementById('i-det-overtimeHours'); if (oh) d.details.overtimeHours = oh.value.trim();
      PKEYS.forEach(function (k) {
        var el = document.getElementById('i-exp-' + k);
        if (OVERLAP.indexOf(k) >= 0) {
          if (el) d.expenses[k].amount = el.value.trim();
          var ck = document.getElementById('i-expf-' + k); if (ck) d.expenses[k].employerProvided = ck.checked;
        } else if (el) d.expenses[k] = el.value.trim();
      });
    });
  }

  function mf(id2, val, ph) {
    return '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="' + id2 + '" value="' + esc(val == null ? '' : val) + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '></div>';
  }
  function fldT(id2, label, inner, hint) {
    return '<div class="field"><label for="' + id2 + '">' + esc(label) + '</label>' + inner + (hint ? '<p class="hint">' + esc(hint) + '</p>' : '') + '</div>';
  }

  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var o = doc();
    var p = shell.page;
    if (!o) { p.innerHTML = '<div class="panel empty-state" data-i18n="wov.missing"></div>'; U.applyStatic(p); return; }
    var h = '';
    if (o.original) h += '<div class="demo-banner" style="background:var(--blue-soft);color:var(--blue-ink);border:1px solid var(--blue)">' + esc(U.t('wov.originalNote')) + ' <button type="button" class="btn btn-sm" data-act="revert" style="margin-left:8px">' + esc(U.t('wov.revert')) + '</button></div>';
    else h += '<div class="demo-banner" style="background:var(--warn-soft);color:var(--warn)">' + esc(U.t('wov.manualNote')) + '</div>';

    h += '<div class="grid-2"><div>';
    h += '<fieldset class="fgroup"><legend data-i18n="wov.meta"></legend>';
    h += fldT('i-meta-name', U.t('s1.name'), '<input type="text" id="i-meta-name" maxlength="80" value="' + esc(o.name || '') + '">');
    h += '<div class="field-row">' + fldT('i-meta-company', U.t('s1.company'), '<input type="text" id="i-meta-company" maxlength="80" value="' + esc(o.company || '') + '">') + fldT('i-meta-job', U.t('s1.job'), '<input type="text" id="i-meta-job" maxlength="80" value="' + esc(o.job || '') + '">') + '</div>';
    h += fldT('i-meta-location', U.t('s1.location'), '<input type="text" id="i-meta-location" maxlength="80" value="' + esc(o.location || '') + '">');
    h += '</fieldset>';
    h += '<fieldset class="fgroup"><legend data-i18n="wov.pay"></legend><div class="field-row-3">' +
      fldT('i-in-base', U.t('s1.base'), mf('i-in-base', o.inputs.base, '185,000')) +
      fldT('i-in-overtime', U.t('wov.otPay'), mf('i-in-overtime', o.inputs.overtime, '28,000'), U.t('wov.otPayHint')) +
      fldT('i-det-overtimeHours', U.t('det.overtimeHours'), '<input type="text" inputmode="decimal" maxlength="6" id="i-det-overtimeHours" value="' + esc(o.details.overtimeHours || '') + '" placeholder="20">') +
      '</div>';
    var baseN = +String(o.inputs.base).replace(/[^0-9]/g, ''), otH = +String(o.details.overtimeHours).replace(/[^0-9.]/g, ''), otP = +String(o.inputs.overtime).replace(/[^0-9]/g, '');
    if (baseN > 0 && otH > 0 && otP > 0) h += '<p class="hint">' + esc(U.tp('wov.hourly', { x: yen(otP / otH) })) + '</p>';
    h += '</fieldset>';
    h += '<fieldset class="fgroup"><legend data-i18n="wov.deduc"></legend><div class="field-row">' +
      fldT('i-in-taxesW', U.t('s1.taxes'), mf('i-in-taxesW', o.inputs.taxesW, '12,000'), U.t('wov.myDeduc')) +
      fldT('i-in-insuranceW', U.t('s1.insurance'), mf('i-in-insuranceW', o.inputs.insuranceW, '29,000'), U.t('wov.myDeduc')) +
      '</div></fieldset>';
    h += '<details class="adv"><summary data-i18n="wov.dedN"></summary><div><div class="field-row">' +
      fldT('i-in-taxesN', U.t('s1.taxesN'), mf('i-in-taxesN', o.inputs.taxesN)) +
      fldT('i-in-insuranceN', U.t('s1.insuranceN'), mf('i-in-insuranceN', o.inputs.insuranceN)) +
      '</div></div></details>';

    h += '<fieldset class="fgroup"><legend data-i18n="wov.expTitle"></legend><p class="hint" style="margin-bottom:8px">' + esc(U.t('wov.expNote')) + '</p>';
    PKEYS.forEach(function (k) {
      var isOver = OVERLAP.indexOf(k) >= 0;
      var v = isOver ? o.expenses[k].amount : o.expenses[k];
      var empAmt = isOver ? +String(k === 'housing' ? o.inputs.housing : k === 'utilities' ? o.inputs.utilities : o.inputs.transport).replace(/[^0-9]/g, '') : 0;
      var cb = isOver && empAmt > 0 ? '<label class="lever-check" style="margin-top:4px"><input type="checkbox" id="i-expf-' + k + '"' + (o.expenses[k].employerProvided ? ' checked' : '') + '> <span>' + esc(U.tp('wov.empCovers', { x: yen(empAmt) })) + '</span></label>' : '';
      h += '<div class="field"><label for="i-exp-' + k + '">' + esc(U.t(PLBL[k])) + '</label>' + mf('i-exp-' + k, v) + cb + '</div>';
    });
    h += '</fieldset></div>';
    h += '<div class="results-col"><div id="wres"></div></div></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    U.moneyifyAll(p);
    renderResults();
    p.querySelectorAll('#page input, #page select').forEach(function (n) {
      if (n.id === 'selStatus') return;
      var evt = n.type === 'checkbox' ? 'change' : 'input';
      n.addEventListener(evt, function () { collect(); renderResults(); });
    });
  }

  function stat(k, v) { return '<div class="wstat-row"><span class="k" data-i18n="' + k + '"></span><span class="v">' + esc(v) + '</span></div>'; }

  function renderResults() {
    var o = doc(); if (!o) return;
    var box = document.getElementById('wres'); if (!box) return;
    var goals = S.getGoals();
    if (!goals.remittanceMonthly) goals.remittanceMonthly = o.expenses.remittance;
    var s = W.incomeSummary(o, goals);
    var wh = W.whealth(o, goals, null, S.getPriorities());
    var h = '<div class="panel">';
    h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '<span class="panel-title" style="margin:0" data-i18n="wov.results"></span>' +
      '<div><select id="selStatus">' + ['new', 'checking', 'deciding', 'archived'].map(function (t) { return '<option value="' + t + '"' + (o.status === t ? ' selected' : '') + '>' + esc(U.t('wk.st.' + t)) + '</option>'; }).join('') + '</select>' +
      ' <button type="button" class="fav-star" data-act="fav" aria-pressed="' + !!o.favorite + '">' + (o.favorite ? '<span style="color:#e8a33c;font-size:18px">★</span>' : '<span style="font-size:18px">☆</span>') + '</button></div></div>';
    h += '<div class="big-duo">' +
      '<div class="big-box primary"><p class="big-box-label" data-i18n="wov.safe"></p><p class="big-num' + (s.remainingN < 0 ? ' neg' : '') + '">' + yen(s.remainingN) + '</p></div>' +
      '<div class="big-box"><p class="big-box-label" data-i18n="wov.withOT"></p><p class="big-num' + (s.remainingW < 0 ? ' neg' : '') + '">' + yen(s.remainingW) + '</p></div></div>';
    h += '<div class="wstat-rows">' +
      stat('wov.guaranteed', yen(s.takeN)) +
      stat('wov.variable', '+' + yen(Math.max(0, s.takeW - s.takeN))) +
      stat('wov.dedLine', '-' + yen(s.dedN) + ' / -' + yen(s.dedW)) +
      stat('wov.personalLine', '-' + yen(s.personal.personalSum)) +
      '</div>';
    h += '<div class="sum-total"><p class="sum-total-cap" data-i18n="wov.saveTitle"></p>' +
      '<div class="sum-total-line primary"><span class="k" data-i18n="wd.saveMo"></span><span class="v' + (s.saveMonthly < 0 ? ' neg' : '') + '">' + yens(s.saveMonthly) + '</span></div>' +
      '<div class="sum-total-line"><span class="k" data-i18n="wov.saveYr"></span><span class="v' + (s.saveAnnual < 0 ? ' neg' : '') + '">' + yens(s.saveAnnual) + '</span></div>' +
      (s.personal.excludedSum > 0 ? '<p class="hint" style="margin-top:4px">' + esc(U.tp('wov.excludedExp', { x: yen(s.personal.excludedSum) })) + '</p>' : '') +
      '</div>';
    var flags = wh.findings.filter(function (f) { return f.sev === 'problem' || f.sev === 'preference'; });
    if (flags.length) {
      h += '<ul class="note-list" style="margin-top:10px">';
      flags.forEach(function (f) {
        h += '<li class="' + (f.sev === 'problem' ? 'danger' : 'warn') + '">' + esc(U.tp('wq.' + f.id, f.vars)) + '</li>';
      });
      h += '</ul>';
    }
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<a class="btn btn-sm" href="questions.html?id=' + encodeURIComponent(o.id) + '">' + U.icon('edit') + ' <span data-i18n="wov.questions"></span></a>' +
      '<a class="btn btn-sm" href="request.html?id=' + encodeURIComponent(o.id) + '">' + U.icon('share') + ' <span data-i18n="wov.request"></span></a>' +
      '<a class="btn btn-sm" href="savings.html">' + U.icon('check') + ' <span data-i18n="wov.goalsLink"></span></a></div>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="dup">' + U.icon('copy') + ' <span data-i18n="c.duplicate"></span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="archive">' + U.icon('archive') + ' <span data-i18n="' + (o.status === 'archived' ? 'c.unarchive' : 'c.archive') + '"></span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="del">' + U.icon('trash') + ' <span data-i18n="c.delete"></span></button></div>';
    h += '<p class="hint" style="margin-top:10px" data-i18n="wov.myAssumptions"></p></div>';
    box.innerHTML = h;
    U.applyStatic(box);
    box.querySelectorAll('[data-act]').forEach(function (b) { b.addEventListener('click', function () { act(b.getAttribute('data-act')); }); });
    var ss = box.querySelector('#selStatus');
    if (ss) ss.addEventListener('change', function () { S.updateOffer(id, { status: ss.value }); render(); });
  }

  function act(a) {
    var o = doc();
    if (a === 'fav') { S.updateOffer(id, { favorite: !o.favorite }); render(); }
    else if (a === 'dup') { var c = S.duplicateOffer(id); U.toast(U.t('toast.duplicated')); if (c) location.href = 'offer.html?id=' + encodeURIComponent(c.id); }
    else if (a === 'archive') { S.updateOffer(id, { status: o.status === 'archived' ? 'new' : 'archived' }); U.toast(U.t(o.status === 'archived' ? 'toast.unarchived' : 'toast.archived')); render(); }
    else if (a === 'revert') { U.confirmDialog(U.t('wov.revertConfirm'), U.t('wov.revert'), function () { S.revertToOriginal(id); U.toast(U.t('toast.saved')); render(); }); }
    else if (a === 'del') { U.confirmDialog(U.tp('list.deleteConfirm', { name: o.name || o.job || '—' }), U.t('c.delete'), function () { S.removeOffer(id); location.href = 'offers.html'; }); }
  }
  render();
})();
