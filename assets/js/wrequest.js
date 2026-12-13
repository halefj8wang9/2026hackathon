(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc, C = MiraiCalc;
  var shell = MiraiWShell.mount('requests', render);
  var offerId = new URLSearchParams(location.search).get('id');
  function esc(x) { return U.esc(x); }
  function yen(n) { return U.fmtYen(Math.round(n)); }
  function doc() { return S.getOffer(offerId); }
  function req0() { return S.getRequest(offerId) || { targetRemaining: '', asks: { salary: '', housing: '', transport: '', other: '' }, otherLabel: '', overtimeNote: '', note: '', include: { expenses: false, goals: false, relocation: false, personalNote: false } }; }

  function collect() {
    var r = req0();
    r.targetRemaining = val('rq-target');
    r.asks.salary = val('rq-salary');
    r.asks.housing = val('rq-housing');
    r.asks.transport = val('rq-transport');
    r.asks.other = val('rq-other');
    r.otherLabel = val('rq-otherLabel');
    r.overtimeNote = val('rq-otnote');
    r.note = val('rq-note');
    r.include.expenses = ck('rq-inc-exp');
    r.include.goals = ck('rq-inc-goals');
    r.include.relocation = ck('rq-inc-reloc');
    r.include.personalNote = ck('rq-inc-note');
    S.saveRequest(offerId, r);
    return r;
  }
  function val(id2) { var el = document.getElementById(id2); return el ? el.value.trim() : ''; }
  function ck(id2) { var el = document.getElementById(id2); return el ? el.checked : false; }

  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var h = '<div class="page-head"><h2 data-i18n="wn.requests"></h2></div><p class="muted small" data-i18n="wr.sub"></p>';
    if (!offers.length) { shell.page.innerHTML = h + '<div class="panel empty-state" data-i18n="wo.emptyAll"></div>'; U.applyStatic(shell.page); return; }
    if (!offerId && offers[0]) offerId = offers[0].id;
    h += '<div class="xpick" style="margin-bottom:14px">' + offers.map(function (o) {
      var has = !!S.getRequest(o.id);
      return '<button type="button" class="xpick-chip' + (o.id === offerId ? ' active' : '') + '" data-oid="' + esc(o.id) + '">' + esc(o.name || o.job || '—') + (has ? ' ●' : '') + '</button>';
    }).join('') + '</div>';
    var o = doc();
    if (!o) { shell.page.innerHTML = h; U.applyStatic(shell.page); return; }
    var r = req0();
    var goals = S.getGoals();
    if (!goals.remittanceMonthly) goals.remittanceMonthly = o.expenses.remittance;
    var s = W.incomeSummary(o, goals);
    var target = MiraiCalc.parseField(r.targetRemaining);
    var gap = target.provided ? target.value - s.remainingN : null;
    var askSum = MiraiCalc.parseField(r.asks.salary).value + MiraiCalc.parseField(r.asks.housing).value + MiraiCalc.parseField(r.asks.transport).value + MiraiCalc.parseField(r.asks.other).value;

    h += '<div class="grid-2"><div>';
    h += '<fieldset class="fgroup"><legend data-i18n="wr.target"></legend>';
    h += '<div class="field"><label for="rq-target" data-i18n="wr.targetLbl"></label><div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="rq-target" value="' + esc(r.targetRemaining) + '" placeholder="' + Math.round(s.remainingN + 10000) + '"></div>' +
      '<p class="hint">' + esc(U.tp('wr.current', { x: yen(s.remainingN) })) + '</p></div></fieldset>';
    h += '<fieldset class="fgroup"><legend data-i18n="wr.asks"></legend><p class="hint" style="margin-bottom:8px" data-i18n="wr.asksNote"></p>';
    h += '<div class="field-row">' + mf('rq-salary', 's2.raise', r.asks.salary) + mf('rq-housing', 's2.housingSub', r.asks.housing) + '</div>';
    h += '<div class="field-row">' + mf('rq-transport', 's2.transportSub', r.asks.transport) + mf('rq-other', 'wr.otherAsk', r.asks.other) + '</div>';
    h += '<div class="field"><label for="rq-otherLabel" data-i18n="wr.otherLabel"></label><input type="text" id="rq-otherLabel" maxlength="60" value="' + esc(r.otherLabel || '') + '" data-i18n-ph="wr.otherLabelPh"></div>';
    h += '<div class="field"><label for="rq-otnote" data-i18n="wr.otNote"></label><input type="text" id="rq-otnote" maxlength="160" value="' + esc(r.overtimeNote || '') + '" data-i18n-ph="wr.otNotePh"></div>';
    h += '</fieldset>';
    h += '<fieldset class="fgroup rq-includes"><legend data-i18n="wr.shareCtl"></legend><p class="hint" style="margin-bottom:8px" data-i18n="wr.shareNote"></p>';
    h += '<label class="lever-check"><input type="checkbox" id="rq-inc-exp"' + (r.include.expenses ? ' checked' : '') + '> <span data-i18n="wr.incExp"></span></label>';
    h += '<label class="lever-check"><input type="checkbox" id="rq-inc-goals"' + (r.include.goals ? ' checked' : '') + '> <span data-i18n="wr.incGoals"></span></label>';
    h += '<label class="lever-check"><input type="checkbox" id="rq-inc-reloc"' + (r.include.relocation ? ' checked' : '') + '> <span data-i18n="wr.incReloc"></span></label>';
    h += '<label class="lever-check"><input type="checkbox" id="rq-inc-note"' + (r.include.personalNote ? ' checked' : '') + '> <span data-i18n="wr.incNote"></span></label>';
    h += '<div class="field" style="margin-top:8px"><label for="rq-note" data-i18n="wr.note"></label><textarea id="rq-note" rows="3" maxlength="400" data-i18n-ph="wr.notePh">' + esc(r.note || '') + '</textarea></div>';
    h += '</fieldset></div>';
    h += '<div class="results-col"><div id="rqRes"></div></div></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    U.moneyifyAll(p);
    renderRes(o, r, s, target, gap, askSum);
    p.querySelectorAll('#page input, #page textarea').forEach(function (n) {
      n.addEventListener(n.type === 'checkbox' ? 'change' : 'input', function () { var r2 = collect(); renderRes(doc(), r2, W.incomeSummary(doc(), goals), MiraiCalc.parseField(r2.targetRemaining), null, MiraiCalc.parseField(r2.asks.salary).value + MiraiCalc.parseField(r2.asks.housing).value + MiraiCalc.parseField(r2.asks.transport).value + MiraiCalc.parseField(r2.asks.other).value); });
    });
    p.querySelectorAll('[data-oid]').forEach(function (b) { b.addEventListener('click', function () { offerId = b.getAttribute('data-oid'); render(); }); });
  }
  function mf(id2, lbl, v) {
    return '<div class="field"><label for="' + id2 + '" data-i18n="' + (lbl[0] === 's' ? lbl : 'wr.otherAsk') + '"></label><div class="money"><span class="yen">¥</span><input type="text" inputmode="numeric" data-money id="' + id2 + '" value="' + esc(v || '') + '" placeholder="0"></div></div>';
  }
  function renderRes(o, r, s, target, gapIgnore, askSum) {
    var box = document.getElementById('rqRes'); if (!box) return;
    var gap = target && target.provided ? target.value - s.remainingN : null;
    var h = '<div class="panel"><p class="panel-title" data-i18n="wr.preview"></p>';
    h += '<div class="big-duo">' +
      '<div class="big-box"><p class="big-box-label" data-i18n="wr.now"></p><p class="big-num">' + yen(s.remainingN) + '</p></div>' +
      '<div class="big-box primary"><p class="big-box-label" data-i18n="wr.targetShort"></p><p class="big-num">' + (target && target.provided ? yen(target.value) : '—') + '</p></div></div>';
    if (gap != null) {
      h += '<p class="big-num" style="font-size:19px;color:' + (gap > 0 ? 'var(--warn)' : 'var(--good)') + '">' + (gap > 0 ? esc(U.tp('wr.gap', { x: yen(gap) })) : esc(U.t('wr.gapMet'))) + '</p>';
      var cover = Math.min(100, askSum / Math.max(1, gap) * 100);
      h += '<div class="budget-track"><div class="budget-fill" style="width:' + cover.toFixed(1) + '%"></div></div>' +
        '<p class="budget-label">' + esc(U.tp('wr.cover', { x: yen(askSum), pct: Math.round(cover) })) + '</p>';
    } else h += '<p class="muted small" data-i18n="wr.noTarget"></p>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button type="button" class="btn btn-primary" id="btnPrintReq">' + U.icon('download') + ' <span data-i18n="wr.export"></span></button>' +
      '<button type="button" class="btn" id="btnJsonReq">' + U.icon('doc') + ' <span data-i18n="wr.exportJson"></span></button></div>' +
      '<p class="hint" style="margin-top:10px" data-i18n="wr.disclaimer"></p></div>';
    box.innerHTML = h;
    U.applyStatic(box);
    box.querySelector('#btnPrintReq').addEventListener('click', function () { printReq(o, collect()); });
    box.querySelector('#btnJsonReq').addEventListener('click', function () {
      var r2 = collect();
      var payload = { app: 'mirai-worker', kind: 'mirai-compensation-request', v: 1, exportedAt: new Date().toISOString(), company: o.company || '', job: o.job || '', request: r2 };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mirai-request-' + (o.company ? o.company.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'offer') + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
      U.toast(U.t('toast.saved'));
    });
  }
  function printReq(o, r) {
    var lang = U.getLang();
    var h = '<div class="a4"><header class="a4-head"><div><div class="a4-brand">MIRAI</div>' +
      '<div class="a4-brand-sub">' + esc(U.t('wr.docTitle', lang)) + '</div></div>' +
      '<div class="a4-meta">' + esc(U.tp('sum.prepared.nocompany', { date: new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : lang === 'id' ? 'id-ID' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date()) }, lang)) + '</div></header>' +
      '<section class="a4-kv">' + (o.company ? '<div><strong>' + esc(U.t('s1.company', lang)) + '</strong> ' + esc(o.company) + '</div>' : '') + (o.job ? '<div><strong>' + esc(U.t('sum.job', lang).replace('{title}', '')) + '</strong> ' + esc(o.job) + '</div>' : '') + '</section>' +
      '<p class="a4-banner info">' + esc(U.t('wr.docBanner', lang)) + '</p>';
    var rows = [];
    function amt(v) { var p = MiraiCalc.parseField(v); return p.provided && p.value > 0 ? p.value : 0; }
    if (amt(r.asks.salary)) rows.push([U.t('s2.raise', lang), '+' + yen(amt(r.asks.salary)) + U.t('opt.pm', lang)]);
    if (amt(r.asks.housing)) rows.push([U.t('s2.housingSub', lang), '+' + yen(amt(r.asks.housing)) + U.t('opt.pm', lang)]);
    if (amt(r.asks.transport)) rows.push([U.t('s2.transportSub', lang), '+' + yen(amt(r.asks.transport)) + U.t('opt.pm', lang)]);
    if (amt(r.asks.other)) rows.push([(r.otherLabel || U.t('wr.otherAsk', lang)), '+' + yen(amt(r.asks.other)) + U.t('opt.pm', lang)]);
    if (r.overtimeNote) rows.push([U.t('wr.otNoteDoc', lang), r.overtimeNote]);
    if (!rows.length) rows.push(['—', '—']);
    h += '<table class="a4-table"><tbody>' + rows.map(function (rw) { return '<tr><th scope="row"><span>' + esc(rw[0]) + '</span></th><td>' + esc(rw[1]) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (r.include.expenses || r.include.goals || r.include.relocation || (r.include.personalNote && r.note)) {
      h += '<p class="a4-excluded"><strong>' + esc(U.t('wr.sharedInfo', lang)) + '</strong></p><table class="a4-table"><tbody>';
      if (r.include.relocation) { var g = S.getGoals(); if (g.relocationCost) h += '<tr><th scope="row"><span>' + esc(U.t('ws.f.relocationCost', lang)) + '</span></th><td>' + esc(yen(+String(g.relocationCost).replace(/[^0-9]/g, ''))) + '</td></tr>'; }
      if (r.include.goals) {
        var g2 = S.getGoals();
        if (g2.monthlySave) h += '<tr><th scope="row"><span>' + esc(U.t('ws.f.monthlySave', lang)) + '</span></th><td>' + esc(yen(+String(g2.monthlySave).replace(/[^0-9]/g, ''))) + '</td></tr>';
        if (g2.remittanceMonthly) h += '<tr><th scope="row"><span>' + esc(U.t('ws.f.remittanceMonthly', lang)) + '</span></th><td>' + esc(yen(+String(g2.remittanceMonthly).replace(/[^0-9]/g, ''))) + '</td></tr>';
      }
      if (r.include.personalNote && r.note) h += '<tr><th scope="row"><span>' + esc(U.t('wr.note', lang)) + '</span></th><td>' + esc(r.note) + '</td></tr>';
      h += '</tbody></table>';
    }
    h += '<p class="a4-disc">' + esc(U.t('wr.docDisc', lang)) + '</p><footer class="a4-foot">MIRAI — ' + esc(U.t('foot.note', lang)) + '</footer></div>';
    document.getElementById('a4host').innerHTML = h;
    window.print();
  }
  render();
})();
