// Mirai Workers shell - header + scrollable tab navigation shared by all worker pages.
// Usage: MiraiWShell.mount('dashboard', renderPage) -> { setTitle, page }
(function () {
  'use strict';
  var U = MiraiUI;
  var NAV = [
    { key: 'dashboard', href: 'dashboard.html', icon: 'overview', label: 'wn.dash' },
    { key: 'offers', href: 'offers.html', icon: 'offers', label: 'wn.offers' },
    { key: 'compare', href: 'compare.html', icon: 'compare', label: 'wn.compare' },
    { key: 'costs', href: 'costs.html', icon: 'doc', label: 'wn.costs' },
    { key: 'savings', href: 'savings.html', icon: 'check', label: 'wn.savings' },
    { key: 'priorities', href: 'priorities.html', icon: 'globe', label: 'wn.priorities' },
    { key: 'questions', href: 'questions.html', icon: 'edit', label: 'wn.questions' },
    { key: 'requests', href: 'request.html', icon: 'share', label: 'wn.requests' },
    { key: 'protect', href: 'protect.html', icon: 'check', label: 'wn.protect' },
    { key: 'resources', href: 'resources.html', icon: 'doc', label: 'wn.resources' },
    { key: 'settings', href: 'settings.html', icon: 'building', label: 'wn.settings' }
  ];
  function mount(active, renderPage) {
    var app = document.getElementById('app');
    var shell = document.createElement('div');
    shell.className = 'wshell';
    var tabs = NAV.map(function (n) {
      return '<a class="wtab' + (n.key === active ? ' active' : '') + '" href="' + n.href + '">' + U.icon(n.icon) + '<span data-i18n="' + n.label + '"></span></a>';
    }).join('');
    shell.innerHTML =
      '<header class="wtop">' +
        '<a class="slogo" href="../../index.html"><span class="brand-mark">MIRAI</span><span class="brand-tag" data-i18n="wn.brand"></span></a>' +
        '<span class="spacer"></span>' +
        '<div class="lang-switch" role="group" aria-label="Language">' +
          '<button type="button" class="lang-btn" data-lang="ja">日本語</button>' +
          '<button type="button" class="lang-btn" data-lang="en">EN</button>' +
          '<button type="button" class="lang-btn" data-lang="id">ID</button>' +
        '</div>' +
      '</header>' +
      '<nav class="wtabs" role="tablist">' + tabs + '</nav>' +
      '<main class="wpage" id="page"></main>';
    app.appendChild(shell);
    U.applyStatic(shell);
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === U.getLang());
      b.addEventListener('click', function () {
        U.setLang(b.getAttribute('data-lang'));
        document.querySelectorAll('.lang-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        U.applyStatic(shell);
        if (renderPage) renderPage();
      });
    });
    if (renderPage) renderPage();
    return {
      setTitle: function (html) { var t = document.getElementById('wtitle'); if (t) t.innerHTML = html; },
      page: document.getElementById('page')
    };
  }
  window.MiraiWShell = { mount: mount, NAV: NAV };
})();