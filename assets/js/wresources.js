(function () {
  'use strict';
  var U = MiraiUI;
  var shell = MiraiWShell.mount('resources', render);
  var q = '';
  function esc(x) { return U.esc(x); }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    var p = shell.page;
    var lang = U.getLang();
    var terms = MiraiGlossary.list().filter(function (t) {
      if (!q) return true;
      var hay = (t.term + ' ' + t.ja + ' ' + t.id + ' ' + t.en + ' ' + t.jaa + ' ' + t.ida).toLowerCase();
      return hay.indexOf(q.toLowerCase()) >= 0;
    });
    var h = '<div class="page-head"><h2 data-i18n="wn.resources"></h2></div><p class="muted small" data-i18n="wr.resSub"></p>';
    h += '<div class="search" style="max-width:420px;margin-bottom:12px">' + U.icon('doc') + '<input type="search" id="gq" value="' + esc(q) + '" data-i18n-ph="wr.resSearch"></div>';
    h += '<div class="panel">';
    if (!terms.length) h += '<div class="empty-state" data-i18n="wr.resNone"></div>';
    terms.forEach(function (t) {
      h += '<details class="faq-item" style="margin-bottom:0;border:0;border-bottom:1px solid var(--line);border-radius:0"><summary style="padding:11px 4px">' + esc(lang === 'ja' ? t.ja : lang === 'id' ? t.id : t.term) + ' <span class="muted small" style="font-weight:400">(' + esc(lang === 'ja' ? t.term : t.ja) + ')</span></summary>' +
        '<p style="padding:0 4px 12px">' + esc(lang === 'ja' ? t.jaa : lang === 'id' ? t.ida : t.en) + '</p></details>';
    });
    h += '</div><p class="hint" data-i18n="wr.resDisclaimer"></p>';
    p.innerHTML = h;
    U.applyStatic(p);
    var gq = document.getElementById('gq');
    if (gq) gq.addEventListener('input', function () { q = gq.value; render(); });
  }
  render();
})();
