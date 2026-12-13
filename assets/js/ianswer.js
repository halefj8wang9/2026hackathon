(function () {
  'use strict';
  var U = MiraiUI, I = MiraiInsights;
  var app = document.getElementById('app');
  var id = new URLSearchParams(location.search).get('id');
  function esc(x) { return U.esc(x); }
  function header(langBtns) {
    return '<div class="worker-topbar"><a class="slogo" href="../index.html"><span class="brand-mark">MIRAI</span><span class="brand-tag"> Insights</span></a>' +
      '<div class="lang-switch" role="group">' + langBtns + '</div></div>';
  }
  function langBtns() {
    return ['ja', 'en', 'id'].map(function (l) { return '<button type="button" class="lang-btn' + (U.getLang() === l ? ' active' : '') + '" data-lang="' + l + '">' + (l === 'ja' ? '日本語' : l === 'en' ? 'EN' : 'ID') + '</button>'; }).join('');
  }
  function render() {
    var surveys = I.listSurveys('');
    if (!id && surveys.length) id = surveys[0].id;
    var h = header();
    if (!surveys.length) { app.innerHTML = h + '<div class="wk-hero"><div class="panel empty-state" data-i18n="insa.none"></div></div>'; U.applyStatic(app); wire(); return; }
    var s = null;
    if (id) s = I.getSurvey(id);
    // 'not found after answering' state handled by #done
    h += '<div class="wk-hero" id="content">';
    if (!s) { h += '<div class="panel empty-state" data-i18n="insa.none"></div></div>'; app.innerHTML = h; U.applyStatic(app); wire(); return; }
    h += '<p class="wk-kicker">MIRAI INSIGHTS</p><h1 style="font-size:24px;margin-bottom:4px">' + esc(s.title || s.month) + '</h1>' +
      '<p class="sub">' + esc(s.workplace || '') + (s.month ? ' · ' + esc(s.month) : '') + '</p>' +
      '<div class="panel"><p class="hint" data-i18n="insa.intro"></p>';
    s.questions.forEach(function (q, qi) {
      h += '<div class="field" style="margin-top:8px"><label>' + qTitle(q) + '</label>' + choicesFor(q, qi) + '</div>';
    });
    h += '<button type="button" class="btn btn-primary btn-block" id="btnSend" style="margin-top:14px" data-i18n="insa.send"></button>' +
      '</div><p class="local-note" data-i18n="insa.privacy"></p></div>';
    app.innerHTML = h;
    U.applyStatic(app);
    wire(s);
  }
  function qTitle(q) {
    if (q.custom) return esc(q.custom);
    return esc(U.t(q.text + '.title'));
  }
  function choicesFor(q, qi) {
    var opts = q.type === 'scale' ? ['1', '2', '3', '4', '5'] : ['yes', 'no'];
    return '<div class="seg" role="group">' + opts.map(function (o) {
      var lbl = q.type === 'scale' ? o : U.t('ins.' + o);
      return '<button type="button" class="seg-btn" data-qi="' + qi + '" data-val="' + o + '">' + esc(lbl) + '</button>';
    }).join('') + '</div>';
  }
  var answers = {};
  function wire(s) {
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () { U.setLang(b.getAttribute('data-lang')); render(); });
    });
    document.querySelectorAll('[data-qi]').forEach(function (b) {
      b.addEventListener('click', function () {
        var qi = b.getAttribute('data-qi');
        answers[qi] = b.getAttribute('data-val');
        document.querySelectorAll('[data-qi="' + qi + '"]').forEach(function (x) { x.classList.toggle('active', x === b); });
      });
    });
    var bs = document.getElementById('btnSend');
    if (bs) bs.addEventListener('click', function () {
      if (!s) return;
      var need = s.questions.length;
      var got = 0;
      s.questions.forEach(function (q, qi) { if (answers[qi] !== undefined) got++; });
      if (got < need) { U.toast(U.t('insa.answerAll'), 'bad'); return; }
      var list = s.questions.map(function (q, qi) { return { key: q.key, choice: answers[qi] }; });
      I.answer(s.id, list);
      app.innerHTML = header() + '<div class="wk-hero"><div class="panel" style="text-align:center;padding:40px 20px">' +
        '<p style="font-size:20px;font-weight:800;margin-bottom:8px" data-i18n="insa.thanks"></p>' +
        '<p class="muted small" data-i18n="insa.thanksNote"></p></div></div>';
      U.applyStatic(app);
      wire();
    });
  }
  render();
})();