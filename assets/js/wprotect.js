(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc, C = MiraiCalc;
  var shell = MiraiWShell.mount('protect', render);
  var offerId = new URLSearchParams(location.search).get('id');
  var TOL = 500; // small rounding tolerance in yen
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function doc() { return S.getOffer(offerId); }

  // Comparison lines: [payslip field, offer-field-derived expected, label key]
  function linesOf(o) {
    var i = C.parseInputs(o.inputs);
    return [
      ['psBase', i.base.provided && !i.base.invalid ? i.base.value : null, 'prot.base'],
      ['psOvertime', i.overtime.provided && i.overtime.value > 0 ? i.overtime.value : null, 'prot.overtime'],
      ['psDeductions', (o.inputs.taxesW || o.inputs.insuranceW) ? i.taxesW.value + i.insuranceW.value : null, 'prot.deductions'],
      ['psRent', o.inputs.housing ? i.housing.value : null, 's1.housing'],
      ['psUtilities', o.inputs.utilities ? i.utilities.value : null, 's1.utilities'],
      ['psTransport', o.inputs.transport ? i.transport.value : null, 's1.transport']
    ];
  }
  function assess(o, values) {
    return linesOf(o).map(function (L) {
      var actual = C.parseField(values[L[0]]);
      var expected = L[1];
      var st = 'fill', diff = null;
      if (!actual.provided) st = 'skip';
      else if (actual.invalid) st = 'invalid';
      else if (expected == null) st = 'noOffer';
      else {
        diff = actual.value - expected;
        st = Math.abs(diff) <= TOL ? 'match' : 'flag';
      }
      return { field: L[0], label: L[2], expected: expected, actual: actual, state: st, diff: diff };
    });
  }
  function discrepantToQuestion(a, o, lang) {
    return U.tp('prot.questionFromFlag', { label: U.t(a.label, lang), p: yen(a.actual.value), e: yen(a.expected) }, lang);
  }

  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var h = '<div class="page-head"><h2 data-i18n="wn.protect"></h2></div><p class="muted small" data-i18n="prot.sub"></p>';
    h += '<details class="adv" style="margin-bottom:12px"><summary data-i18n="prot.about"></summary><p class="hint" data-i18n="prot.aboutBody"></p></details>';
    if (!offers.length) { shell.page.innerHTML = h + '<div class="panel empty-state" data-i18n="wo.emptyAll"></div>'; U.applyStatic(shell.page); return; }
    if (!offerId) offerId = offers[0].id;
    h += '<div class="xpick" style="margin-bottom:14px">' + offers.map(function (o2) {
      return '<button type="button" class="xpick-chip' + (o2.id === offerId ? ' active' : '') + '" data-oid="' + esc(o2.id) + '">' + esc(o2.name || o2.job || '—') + '</button>';
    }).join('') + '</div>';
    var o = doc();
    if (!o) { shell.page.innerHTML = h; U.applyStatic(shell.page); return; }

    h += '<div class="grid-2"><div>';
    h += '<fieldset class="fgroup"><legend data-i18n="prot.enter"></legend><p class="hint" style="margin-bottom:8px" data-i18n="prot.enterNote"></p>';
    var LINES = linesOf(o);
    LINES.forEach(function (L) {
      h += '<div class="field"><label for="' + L[0] + '" data-i18n="' + L[2] + '"></label>' +
        '<div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="' + L[0] + '" placeholder="' + (L[1] != null ? U.fmtNum(L[1]) : '') + '"></div>' +
        (L[1] != null ? '<p class="hint">' + esc(U.tp('prot.offerSays', { x: yen(L[1]) })) + '</p>' : '<p class="hint" data-i18n="prot.notInOffer"></p>') + '</div>';
    });
    h += '<div class="field"><label for="psNote" data-i18n="prot.note"></label><input type="text" id="psNote" maxlength="80" data-i18n-ph="prot.notePh"></div>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary" id="btnCheck" data-i18n="prot.check"></button>' +
      '<button type="button" class="btn btn-ghost" id="btnClearP" data-i18n="s1.clear"></button></div>';
    h += '<p class="hint" style="margin-top:8px" data-i18n="prot.localNote"></p></fieldset></div>';
    h += '<div class="results-col"><div id="protRes"></div></div></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    U.moneyifyAll(p);
    renderSide(o, null);
    p.querySelectorAll('[data-oid]').forEach(function (b) { b.addEventListener('click', function () { offerId = b.getAttribute('data-oid'); render(); }); });
    p.querySelector('#btnClearP').addEventListener('click', function () {
      ['psBase', 'psOvertime', 'psDeductions', 'psRent', 'psUtilities', 'psTransport'].forEach(function (f2) { document.getElementById(f2).value = ''; });
      renderSide(o, null);
    });
    p.querySelector('#btnCheck').addEventListener('click', function () {
      var values = {};
      ['psBase', 'psOvertime', 'psDeductions', 'psRent', 'psUtilities', 'psTransport'].forEach(function (f2) { values[f2] = document.getElementById(f2).value.trim(); });
      var assessed = assess(o, values);
      var flags = assessed.filter(function (a) { return a.state === 'flag'; });
      S.addPayslip(offerId, values, flags.map(function (f2) { return { field: f2.field, diff: Math.round(f2.diff) }; }));
      renderSide(o, assessed);
    });
  }

  function renderSide(o, assessed) {
    var box = document.getElementById('protRes');
    if (!box) return;
    var h = '';
    if (assessed) {
      var flagged = assessed.filter(function (a) { return a.state === 'flag'; });
      h += '<div class="panel"><p class="panel-title" data-i18n="prot.result"></p>';
      if (!flagged.length) h += '<p class="hc-chip ok">' + esc(U.t('prot.allClose')) + '</p><p class="muted small" style="margin-top:8px" data-i18n="prot.allCloseNote"></p>';
      assessed.forEach(function (a) {
        if (a.state === 'skip' || a.state === 'invalid') return;
        var status, cls;
        if (a.state === 'match') { status = U.t('prot.match'); cls = 'hc-chip ok'; }
        else if (a.state === 'noOffer') { status = U.t('prot.noOfferLbl'); cls = 'hc-chip info'; }
        else { status = U.tp('prot.differsSimple', { x: U.fmtYenSigned(Math.round(a.diff)) }); cls = 'hc-chip critical'; }
        h += '<div class="wstat-row"><span class="k" data-i18n="' + a.label + '"></span><span class="v">' + U.fmtYen(Math.round(a.actual.value)) + ' <span class="' + cls + '">' + esc(status) + '</span></span></div>';
      });
      if (flagged.length) {
        h += '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-primary btn-sm" id="btnFlagQ" data-i18n="prot.makeQuestions"></button></div>';
        h += '<p class="hint" style="margin-top:8px" data-i18n="prot.flagNote"></p>';
      }
      h += '</div>';
    }
    // saved checks
    var hist = S.listPayslips(offerId || '');
    h += '<div class="panel"><p class="panel-title" data-i18n="prot.history"></p>';
    if (!hist.length) h += '<div class="empty-state" data-i18n="prot.noHistory"></div>';
    else hist.slice(0, 8).forEach(function (pk) {
      var n = pk.issues.length;
      h += '<div class="offer-row"><div><div class="offer-name">' + esc(U.fmtDate(pk.at, U.getLang())) + (n ? ' <span class="hc-chip critical">' + esc(U.tp('prot.flagsN', { n: n })) + '</span>' : ' <span class="hc-chip ok">' + esc(U.t('prot.match')) + '</span>') + '</div></div>' +
        '<div class="offer-actions"><button type="button" class="btn btn-sm btn-ghost" data-delpk="' + pk.id + '">' + U.icon('trash') + '</button></div></div>';
    });
    h += '</div>';
    box.innerHTML = h;
    U.applyStatic(box);
    var bq = box.querySelector('#btnFlagQ');
    if (bq) bq.addEventListener('click', function () {
      var flags = assessed.filter(function (a) { return a.state === 'flag'; });
      flags.forEach(function (a) { S.addQuestion(offerId, { text: discrepantToQuestion(a, doc(), U.getLang()), source: 'protect' }); });
      U.toast(U.tp('prot.questionsAdded', { n: flags.length }));
    });
    box.querySelectorAll('[data-delpk]').forEach(function (b) {
      b.addEventListener('click', function () { S.removePayslip(offerId, b.getAttribute('data-delpk')); renderSide(doc(), assessed); });
    });
  }
  render();
})();
