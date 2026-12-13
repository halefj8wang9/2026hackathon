// Mirai shell — sidebar + topbar shared by all employer pages.
// Usage: MiraiShell.mount('overview'|'offers'|'compare'|'templates'|'app', renderPage)
(function () {
  'use strict';
  var U = MiraiUI;

  var NAV = [
    { key: 'overview', href: 'dashboard.html', icon: 'overview', label: 'nav.overview' },
    { key: 'offers', href: 'offers.html', icon: 'offers', label: 'nav.offers' },
    { key: 'compare', href: 'compare.html', icon: 'compare', label: 'nav.compare' },
    { key: 'templates', href: 'templates.html', icon: 'templates', label: 'nav.templates' },
    { key: 'insights', href: 'insights.html', icon: 'check', label: 'nav.insights' }
  ];

  function mount(active, renderPage) {
    var app = document.getElementById('app');
    var shell = document.createElement('div');
    shell.className = 'shell';

    var navHtml = NAV.map(function (n) {
      return '<a class="snav-link' + (n.key === active ? ' active' : '') + '" href="' + n.href + '">' + U.icon(n.icon) + '<span data-i18n="' + n.label + '"></span></a>';
    }).join('');

    shell.innerHTML =
      '<aside class="sidebar">' +
        '<a class="slogo" href="../index.html"><span class="brand-mark">MIRAI</span><span class="brand-tag" data-i18n="brand.tagline"></span></a>' +
        '<nav class="snav">' + navHtml + '</nav>' +
        '<div class="sside-foot">' +
          '<div class="org-badge" id="orgBadge" title="' + "" + '"></div>' +
          '<a class="btn btn-primary btn-block" href="app.html">' + U.icon('plus') + '<span data-i18n="nav.newOffer"></span></a>' +
          '<button type="button" class="btn btn-ghost btn-block btn-sm" id="btnResetDemo">' + U.icon('archive') + '<span data-i18n="c.resetDemo"></span></button>' +
          '<div class="lang-switch slim" role="group" aria-label="Language">' +
            '<button type="button" class="lang-btn" data-lang="ja">日本語</button>' +
            '<button type="button" class="lang-btn" data-lang="en">EN</button>' +
            '<button type="button" class="lang-btn" data-lang="id">ID</button>' +
          '</div>' +
        '</div>' +
      '</aside>' +
      '<div class="shell-backdrop" id="shellBackdrop" aria-hidden="true"></div>' +
      '<div class="main-col">' +
        '<header class="topbar">' +
          '<button type="button" class="btn btn-ghost btn-sm topbar-menu" id="btnMenu" aria-label="Menu">' + U.icon('menu') + '</button>' +
          '<div class="topbar-title" id="pageTitle"></div>' +
        '</header>' +
        '<main class="page" id="page"></main>' +
      '</div>';

    app.appendChild(shell);
    U.applyStatic(shell); // fill data-i18n spans in the sidebar/footer

    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === U.getLang());
      b.addEventListener('click', function () {
        U.setLang(b.getAttribute('data-lang'));
        document.querySelectorAll('.lang-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        U.applyStatic(shell); // sidebar labels are not part of renderPage()
        renderPage && renderPage();
      });
    });

    document.getElementById('btnResetDemo').addEventListener('click', function () {
      U.confirmDialog(U.t('c.resetDemo') + '?', U.t('c.confirm'), function () {
        MiraiStore.resetAll();
        MiraiSeed.seed(MiraiStore, true);
        U.toast(U.t('c.saved'));
        renderPage && renderPage();
      });
    });
    (function () {
      var menuBtn = document.getElementById('btnMenu');
      var backdrop = document.getElementById('shellBackdrop');
      function setOpen(on) {
        shell.classList.toggle('nav-open', on);
        menuBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
      }
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.addEventListener('click', function () { setOpen(!shell.classList.contains('nav-open')); });
      if (backdrop) backdrop.addEventListener('click', function () { setOpen(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
      // close after navigating via a sidebar link on mobile
      shell.querySelectorAll('.snav-link').forEach(function (a) {
        a.addEventListener('click', function () { setOpen(false); });
      });
    })();

    // organization switcher (only shown when more than one organization exists locally)
    (function () {
      var badge = document.getElementById('orgBadge');
      if (!badge || typeof MiraiStore.orgs !== 'function') return;
      var orgs = MiraiStore.orgs();
      var cur = MiraiStore.activeOrg();
      if (orgs.length < 2) { badge.innerHTML = '<span class="org-name">' + U.esc(cur) + '</span>'; return; }
      badge.innerHTML = '<select id="orgSel" class="org-sel">' + orgs.map(function (id) { return '<option value="' + U.esc(id) + '"' + (id === cur ? ' selected' : '') + '>' + U.esc(id) + '</option>'; }).join('') + '</select>';
      var sel = document.getElementById('orgSel');
      sel.addEventListener('change', function () { MiraiStore.setActiveOrg(sel.value); renderPage && renderPage(); });
    })();

    renderPage && renderPage();
    if (!MiraiStore.storageOk()) { MiraiUI.toast(MiraiUI.t('c.storageFailed'), 'bad'); }
    return {
      setTitle: function (html) { document.getElementById('pageTitle').innerHTML = html; },
      page: document.getElementById('page')
    };
  }

  window.MiraiShell = { mount: mount };
})();
