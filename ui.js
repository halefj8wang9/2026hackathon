// Mirai UI kit — shared shell, sidebar, icons, toasts, confirms, formatters.
// Loaded by every app page (page scripts call MiraiUI.init).
(function () {
  'use strict';
  var NS = 'mirai.v3.lang';

  var numFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function fmtYen(n) { if (!isFinite(n)) return '—'; return (n < 0 ? '-¥' : '¥') + numFmt.format(Math.round(Math.abs(n))); }
  function fmtYenSigned(n) { return (n >= 0 ? '+' : '-') + '¥' + numFmt.format(Math.round(Math.abs(n))); }
  function fmtPct(f, d) { return (f * 100).toFixed(d == null ? 1 : d); }
  function fmtNum(n) { return numFmt.format(n); }
  function fmtDate(iso, lang) {
    if (!iso) return '—';
    var d = new Date(iso);
    var loc = lang === 'ja' ? 'ja-JP' : lang === 'id' ? 'id-ID' : 'en-US';
    return new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'short', day: 'numeric' }).format(d);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var lang = localStorage.getItem(NS) || 'en';
  function t(key, l) {
    var L = l || lang;
    return (I18N[L] && I18N[L][key]) || I18N.en[key] || key;
  }
  function tp(key, vars, l) {
    var s = t(key, l);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }
  function getLang() { return lang; }
  function setLang(l) { lang = l; localStorage.setItem(NS, l); }
  function applyStatic(rootEl) {
    (rootEl || document).querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    (rootEl || document).querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
  }

  // ---------- icons (inline SVG, 16x16 stroke) ----------
  var ICONS = {
    overview: '<path d="M3 3h5v7H3zM10 3h4v4h-4zM10 9h4v4h-4zM3 12h5v2H3z"/>',
    offers: '<path d="M4 2h8a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V3a1 1 0 011-1zM6 5h4M6 8h4"/>',
    compare: '<path d="M5 3v10M11 3v10M3 6h4M9 6h4M3 10h4M9 10h4"/>',
    templates: '<path d="M3 3h10v4H3zM3 9h5v5H3zM10 9h3v5h-3z"/>',
    plus: '<path d="M8 3v10M3 8h10"/>',
    copy: '<path d="M5 5h8v8H5zM3 3h8v2"/>',
    archive: '<path d="M3 4h10v3H3zM4 7v5h8V7M7 9h2"/>',
    trash: '<path d="M4 5h8M6 5V3h4v2M5 5l1 8h4l1-8"/>',
    share: '<path d="M10 6L13 9l-3 3M13 9H6a3 3 0 00-3 3v1"/>',
    globe: '<circle cx="8" cy="8" r="5"/><path d="M3 8h10M8 3c2 2 2 8 0 10M8 3c-2 2-2 8 0 10"/>',
    download: '<path d="M8 3v8M5 8l3 3 3-3M4 13h8"/>',
    edit: '<path d="M10 3l2 2-7 7H3v-2z"/>',
    check: '<path d="M3 8l3 3 7-7"/>',
    arrow: '<path d="M3 8h10M9 4l4 4-4 4"/>',
    back: '<path d="M13 8H3M7 4L3 8l4 4"/>',
    warn: '<path d="M8 3l6 11H2z"/><path d="M8 8v3M8 12.5v.5"/>',
    menu: '<path d="M3 4h10M3 8h10M3 12h10"/>',
    building: '<path d="M4 13V5h8v8M4 13h8M6 7h1M6 9h1M9 7h1M9 9h1M6 13v-2h4v2"/>',
    doc: '<path d="M4 2h6l3 3v9H4zM10 2v3h3"/>'
  };
  function icon(name, cls) {
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  // ---------- toasts ----------
  function toast(msg, kind) {
    var wrap = document.getElementById('toastWrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toastWrap'; wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    var el = document.createElement('div');
    el.className = 'toast' + (kind === 'bad' ? ' bad' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 10);
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 250); }, 2200);
  }

  // ---------- confirm modal ----------
  function confirmDialog(text, confirmLabel, onYes) {
    var ov = document.createElement('div');
    ov.className = 'modal-ov';
    ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><p class="modal-text">' + esc(text) + '</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-x>' + esc(t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-danger" data-y>' + esc(confirmLabel || t('c.confirm')) + '</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    ov.querySelector('[data-y]').addEventListener('click', function () { ov.remove(); onYes(); });
  }

  // ---------- money inputs: thousands separators on blur, raw on focus ----------
  function moneyify(input) {
    function format() {
      var p = MiraiCalc.parseField(input.value);
      input.value = p.provided && !p.invalid ? fmtNum(p.value) : input.value;
    }
    function raw() {
      var p = MiraiCalc.parseField(input.value);
      if (p.provided && !p.invalid) input.value = String(p.value);
    }
    input.addEventListener('blur', format);
    input.addEventListener('focus', raw);
    format();
  }
  function moneyifyAll(rootEl) {
    (rootEl || document).querySelectorAll('input[data-money]').forEach(moneyify);
  }

  window.MiraiUI = {
    t: t, tp: tp, getLang: getLang, setLang: setLang, applyStatic: applyStatic,
    fmtYen: fmtYen, fmtYenSigned: fmtYenSigned, fmtPct: fmtPct, fmtNum: fmtNum, fmtDate: fmtDate,
    esc: esc, icon: icon, toast: toast, confirmDialog: confirmDialog, moneyify: moneyify, moneyifyAll: moneyifyAll
  };
})();
