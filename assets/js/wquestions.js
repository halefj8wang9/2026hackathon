(function () {
  'use strict';
  var U = MiraiUI, S = MiraiWorkerStore, W = MiraiWCalc;
  var shell = MiraiWShell.mount('questions', render);
  var offerId = new URLSearchParams(location.search).get('id');
  function esc(x) { return U.esc(x); }
  function offersWithQuestions() {
    var map = {};
    S.listOffers({}).forEach(function (o) {
      var list = S.listQuestions(o.id);
      var sug = MiraiWQGen.suggest(o, W.incomeSummary(o, S.getGoals()), S.getGoals(), 'en').length;
      map[o.id] = { o: o, list: list, suggN: sug };
    });
    return map;
  }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiWorkerSeed.seed(S, false);
    var p = shell.page;
    var offers = S.listOffers({}).filter(function (o) { return o.status !== 'archived'; });
    var h = '<div class="page-head"><h2 data-i18n="wn.questions"></h2></div><p class="muted small" data-i18n="wqu.sub"></p>';
    if (!offers.length) { shell.page.innerHTML = h + '<div class="panel empty-state" data-i18n="wo.emptyAll"></div>'; U.applyStatic(shell.page); return; }
    if (!offerId && offers[0]) offerId = offers[0].id;
    // offer picker
    h += '<div class="xpick" style="margin-bottom:14px">' + offers.map(function (o) {
      return '<button type="button" class="xpick-chip' + (o.id === offerId ? ' active' : '') + '" data-oid="' + esc(o.id) + '">' + esc(o.name || o.job || '—') + '</button>';
    }).join('') + '</div>';
    var o = S.getOffer(offerId);
    if (!o) { shell.page.innerHTML = h; U.applyStatic(shell.page); return; }
    // suggestions
    var list = S.listQuestions(offerId);
    var existingTexts = list.map(function (q) { return q.text; });
    var sug = MiraiWQGen.suggest(o, W.incomeSummary(o, S.getGoals()), S.getGoals(), U.getLang()).filter(function (s2) { return existingTexts.indexOf(s2.text) < 0; });
    h += '<div class="panel"><p class="panel-title" data-i18n="wqu.sugg"></p>';
    if (!sug.length) h += '<p class="muted small" data-i18n="wqu.noSugg"></p>';
    else {
      sug.forEach(function (s2) {
        h += '<div class="hc-item info"><span class="hc-dot"></span><div class="hc-body"><p class="hc-title" style="font-weight:600">' + esc(s2.text) + '</p>' +
          '<button type="button" class="btn btn-ghost btn-sm hc-goto" data-addq="' + esc(s2.id) + '" data-qtext="' + esc(s2.text) + '" data-i18n="wqu.addThis"></button></div></div>';
      });
      h += '<button type="button" class="btn btn-sm" id="btnAddAll" style="margin-top:6px" data-i18n="wqu.addAll"></button>';
    }
    h += '</div><div class="panel"><p class="panel-title" data-i18n="wqu.mine"></p>';
    if (!list.length) h += '<p class="muted small" data-i18n="wqu.none"></p>';
    list.forEach(function (q) {
      h += '<div class="scn-row"><input type="checkbox" data-ans="' + q.id + '"' + (q.answered ? ' checked' : '') + ' title="' + esc(U.t('wqu.answered')) + '">' +
        '<div class="scn-main"><span' + (q.answered ? ' style="text-decoration:line-through;color:var(--ink-faint)"' : '') + '>' + esc(q.text) + '</span>' +
        (q.edited ? '<span class="badge badge-adj">' + esc(U.t('wqu.edited')) + '</span>' : '') + '</div>' +
        '<div class="offer-actions">' +
        '<button class="btn btn-sm btn-ghost" data-editq="' + q.id + '">' + U.icon('edit') + '</button>' +
        '<button class="btn btn-sm btn-ghost" data-delq="' + q.id + '">' + U.icon('trash') + '</button></div></div>';
    });
    h += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<input type="text" id="newQ" maxlength="240" data-i18n-ph="wqu.customPh" style="flex:1;min-width:200px">' +
      '<button type="button" class="btn btn-primary btn-sm" id="btnAddQ" data-i18n="wqu.addCustom"></button></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">' +
      '<label data-i18n="wqu.copyLang"></label> <select id="copyLang"><option value="en">English</option><option value="ja">日本語</option><option value="id">Bahasa</option></select>' +
      '<button type="button" class="btn btn-sm" id="btnCopyQ">' + U.icon('copy') + ' <span data-i18n="wqu.copy"></span></button>' +
      '<button type="button" class="btn btn-sm" id="btnPrintQ">' + U.icon('download') + ' <span data-i18n="wqu.sheet"></span></button></div></div>';
    p.innerHTML = h;
    U.applyStatic(p);
    wire(o);
  }
  function wire(o) {
    var p = shell.page;
    p.querySelectorAll('[data-oid]').forEach(function (b) { b.addEventListener('click', function () { offerId = b.getAttribute('data-oid'); render(); }); });
    p.querySelectorAll('[data-addq]').forEach(function (b) { b.addEventListener('click', function () { S.addQuestion(o.id, { text: b.getAttribute('data-qtext'), source: 'generated' }); render(); }); });
    var all = p.querySelector('#btnAddAll');
    if (all) all.addEventListener('click', function () {
      var sug = MiraiWQGen.suggest(o, W.incomeSummary(o, S.getGoals()), S.getGoals(), U.getLang());
      sug.forEach(function (s2) { S.addQuestion(o.id, { text: s2.text, source: 'generated' }); });
      render();
    });
    p.querySelectorAll('[data-ans]').forEach(function (cb) { cb.addEventListener('change', function () { S.updateQuestion(o.id, cb.getAttribute('data-ans'), { answered: cb.checked }); render(); }); });
    p.querySelectorAll('[data-delq]').forEach(function (b) { b.addEventListener('click', function () { S.removeQuestion(o.id, b.getAttribute('data-delq')); render(); }); });
    p.querySelectorAll('[data-editq]').forEach(function (b) {
      b.addEventListener('click', function () {
        var q = S.listQuestions(o.id).find(function (x) { return x.id === b.getAttribute('data-editq'); });
        var v = prompt(U.t('wqu.editPrompt'), q.text);
        if (v != null && v.trim()) { S.updateQuestion(o.id, q.id, { text: v.trim() }); render(); }
      });
    });
    var bq = p.querySelector('#btnAddQ');
    if (bq) bq.addEventListener('click', function () {
      var el = document.getElementById('newQ');
      var t = el.value.trim();
      if (t) { S.addQuestion(o.id, { text: t, source: 'custom' }); el.value = ''; render(); }
    });
    var cp = p.querySelector('#btnCopyQ');
    if (cp) cp.addEventListener('click', function () {
      var lang = document.getElementById('copyLang').value;
      var lines = S.listQuestions(o.id).map(function (q) { return '- ' + q.text; });
      var text = (o.name || o.job || 'Offer') + '\n' + (o.company || '') + '\n\n' + lines.join('\n');
      navigator.clipboard.writeText(text).then(function () { U.toast(U.t('s3.copied')); });
    });
    var pq = p.querySelector('#btnPrintQ');
    if (pq) pq.addEventListener('click', function () { printSheet(o); });
  }
  function printSheet(o) {
    var lang = U.getLang();
    var h = '<div class="a4"><header class="a4-head"><div><div class="a4-brand">MIRAI</div>' +
      '<div class="a4-brand-sub">' + esc(U.t('wqu.sheetTitle', lang)) + '</div></div>' +
      '<div class="a4-meta">' + esc(o.company || '') + ' · ' + esc(new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : lang === 'id' ? 'id-ID' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date())) + '</div></header>' +
      '<section class="a4-kv">' + (o.job ? '<div><strong>' + esc(U.t('sum.job', lang).replace('{title}', '')) + '</strong> ' + esc(o.job) + '</div>' : '') + (o.location ? '<div><strong>' + esc(U.t('sum.location', lang).replace('{loc}', '')) + '</strong> ' + esc(o.location) + '</div>' : '') + '</section>' +
      '<table class="a4-table"><tbody>';
    S.listQuestions(o.id).forEach(function (q, i) {
      h += '<tr><th scope="row"><span>' + (i + 1) + '.</span></th><td>' + esc(q.text) + (q.answered ? ' <small>[' + esc(U.t('wqu.answered', lang)) + ']</small>' : '') + '</td></tr>';
    });
    h += '</tbody></table><p class="a4-disc">' + esc(U.t('wqu.sheetNote', lang)) + '</p><footer class="a4-foot">MIRAI — ' + esc(U.t('foot.note', lang)) + '</footer></div>';
    document.getElementById('a4host').innerHTML = h;
    window.print();
  }
  render();
})();
