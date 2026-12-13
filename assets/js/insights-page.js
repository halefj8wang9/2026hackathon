(function () {
  'use strict';
  var U = MiraiUI, I = MiraiInsights;
  var shell = MiraiShell.mount('insights', render);
  var sel = null, createOpen = false;
  function esc(x) { return U.esc(x); }
  function render() {
    if (typeof shell === 'undefined' || !shell) return;
    MiraiSeed.seed(MiraiStore, false);
    if (typeof MiraiInsightSeed !== 'undefined') MiraiInsightSeed.seed();
    shell.setTitle(U.esc(U.t('ins.title')));
    var org = MiraiStore.activeOrg ? MiraiStore.activeOrg() : '';
    var surveys = I.listSurveys(org);
    if (!sel && surveys.length) sel = surveys[0].id;
    var p = shell.page;
    var h = '<div class="page-head"><h2 data-i18n="ins.title"></h2>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="btnResp">' + U.icon('share') + ' <span data-i18n="ins.respondent"></span></button>' +
      '<button type="button" class="btn btn-primary" id="btnNew">' + U.icon('plus') + ' <span data-i18n="ins.newRound"></span></button></div></div>';
    h += '<p class="muted small" data-i18n="ins.sub"></p>';
    h += '<div class="hint" style="margin-bottom:12px;padding:10px 12px;border:1px solid var(--good);background:var(--good-soft);border-radius:10px;color:var(--good)">' + U.icon('check') + ' ' + esc(U.t('ins.privacyNote')) + '</div>';
    if (createOpen) h += createForm();
    h += '<div class="xpick" style="margin-bottom:12px">' + surveys.map(function (s) {
      return '<button type="button" class="xpick-chip' + (s.id === sel ? ' active' : '') + '" data-sid="' + esc(s.id) + '">' + esc(s.month + ' · ' + (s.title || '—')) + '</button>';
    }).join('') + '</div>';
    if (!surveys.length) h += '<div class="panel empty-state" data-i18n="ins.empty"></div>';
    else h += detail(I.getSurvey(sel));
    p.innerHTML = h;
    U.applyStatic(p);
    wire(p);
  }
  function createForm() {
    return '<div class="panel" style="margin-bottom:12px"><p class="panel-title" data-i18n="ins.newRound"></p>' +
      '<div class="field-row"><div class="field"><label for="svMonth">' + esc(U.t('ins.month')) + '</label><input type="month" id="svMonth" value="' + new Date().toISOString().slice(0, 7) + '"></div>' +
      '<div class="field"><label for="svTitle">' + esc(U.t('ins.roundTitle')) + '</label><input type="text" id="svTitle" maxlength="60" value="" placeholder="' + esc(U.t('ins.roundTitlePh')) + '"></div></div>' +
      '<div class="field"><label for="svWorkplace">' + esc(U.t('ins.workplace')) + '</label><input type="text" id="svWorkplace" maxlength="60" placeholder="' + esc(U.t('ins.workplacePh')) + '"></div>' +
      '<p class="hint" data-i18n="ins.fixedQuestion"></p>' +
      '<div class="field"><label for="svCustom">' + esc(U.t('ins.customQ')) + '</label><input type="text" id="svCustom" maxlength="120" placeholder="' + esc(U.t('ins.customQPh')) + '"></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-ghost" id="svCancel">' + esc(U.t('c.cancel')) + '</button>' +
      '<button type="button" class="btn btn-primary" id="svCreate">' + esc(U.t('c.create')) + '</button></div></div>';
  }
  function detail(s) {
    if (!s) return '';
    var r = I.visibleResults(s.id);
    var h = '<div class="panel"><div class="page-head" style="margin-bottom:6px"><div><strong>' + esc(s.month + ' · ' + (s.title || '—')) + '</strong>' +
      '<div class="off-meta small muted">' + esc(s.workplace || '') + '</div></div>' +
      '<div class="offer-actions"><button type="button" class="btn btn-sm btn-ghost" data-del-sv>' + U.icon('trash') + '</button></div></div>';
    if (r.hidden) {
      h += '<div class="empty-state">' + esc(U.tp('ins.hidden', { total: r.total, min: r.min })) + '</div>';
      h += '<p class="hint" style="margin-top:8px" data-i18n="ins.hiddenWhy"></p>';
    } else {
      h += '<p class="muted small" style="margin-bottom:8px">' + esc(U.tp('ins.respondents', { n: r.total })) + '</p>';
      r.questions.forEach(function (q) {
        h += '<div class="ins-q">' + headerFor(q) + bars(q) + '</div>';
      });
    }
    // fix note + edit
    h += '<div class="ins-fix"><strong data-i18n="ins.fix"></strong>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:6px">' +
      '<input type="text" id="fixNoteIn" maxlength="160" value="' + esc(s.fixNote || '') + '" data-i18n-ph="ins.fixPh">' +
      '<button type="button" class="btn btn-sm" id="btnFixSave">' + esc(U.t('c.save')) + '</button></div></div>';
    h += compareBlock(s);
    h += '</div>';
    return h;
  }
  function headerFor(q) { var title = q.custom ? esc(q.custom) : '<span data-i18n="' + esc(q.text ? q.text + '.title' : '') + '"></span>'; return '<p class="ins-q-title"><span>' + title + '</span> <span class="muted small">' + esc(U.tp('ins.answered', { n: q.answered })) + '</span></p>'; }
  function bars(q) {
    var counts = q.counts, entries;
    if (q.key && (counts.yes != null || counts.no != null)) entries = [['yes', counts.yes || 0, 'ins.yes'], ['no', counts.no || 0, 'ins.no']];
    else entries = ['1', '2', '3', '4', '5'].map(function (k) { return [k, counts[k] || 0, k]; });
    var tot = Math.max(1, q.answered);
    return '<div class="ins-bars">' + entries.map(function (e) {
      var pct = Math.round(e[1] / tot * 100);
      return '<div class="ins-barline"><span class="ins-lbl">' + esc(U.t(e[2])) + '</span><div class="xbar ins-bar"><span style="width:' + pct + '%"></span></div><span class="ins-pct num">' + e[1] + ' · ' + pct + '%</span></div>';
    }).join('') + '</div>';
  }
  function compareBlock(s) {
    var org = MiraiStore.activeOrg ? MiraiStore.activeOrg() : '';
    var surveys = I.listSurveys(org);
    var idx = surveys.findIndex(function (x) { return x.id === s.id; });
    if (idx < 0 || idx + 1 >= surveys.length) return '';
    var older = surveys[idx + 1];
    var rNew = I.visibleResults(s.id), rOld = I.visibleResults(older.id);
    if (rNew.hidden || rOld.hidden) return '';
    var h = '<div class="panel" style="margin-top:12px"><p class="panel-title">' + esc(U.tp('ins.followup', { a: older.month, b: s.month })) + '</p>';
    s.questions.forEach(function (q) {
      var n1 = (rOld.questions.find(function (x) { return x.key === q.key; }) || {}).counts || {}, n2 = (rNew.questions.find(function (x) { return x.key === q.key; }) || {}).counts || {};
      function share(cnt, choice, tot) { return tot ? Math.round((cnt[choice] || 0) / tot * 100) : 0; }
      if ((n1.yes != null) || (n2.yes != null)) {
        var tot1 = (n1.yes || 0) + (n1.no || 0), tot2 = (n2.yes || 0) + (n2.no || 0);
        var pct1 = tot1 ? Math.round((n1.yes || 0) / tot1 * 100) : 0, pct2 = tot2 ? Math.round((n2.yes || 0) / tot2 * 100) : 0;
        var d2 = pct2 - pct1;
        h += '<div class="ins-q">' + headerFor(q).replace('ins.answered', 'x') + '<div class="ins-delta">';
        h += '<span class="num">' + pct1 + '%</span><span>→</span><span class="num">' + pct2 + '%</span>' +
          '<span class="' + (d2 >= 0 ? 'fig-gain' : 'fig-neg') + '">' + (d2 >= 0 ? '+' : '') + d2 + ' ' + esc(U.t('ins.pts')) + '</span></div></div>';
      }
    });
    h += '<p class="hint" data-i18n="ins.followupNote"></p></div>';
    return h;
  }
  function wire(p) {
    p.querySelectorAll('[data-sid]').forEach(function (b) { b.addEventListener('click', function () { sel = b.getAttribute('data-sid'); render(); }); });
    var nb = p.querySelector('#btnNew'); if (nb) nb.addEventListener('click', function () { createOpen = !createOpen; render(); });
    var rb = p.querySelector('#btnResp'); if (rb) rb.addEventListener('click', function () { window.open('ianswer.html' + (sel ? '?id=' + sel : ''), '_blank'); });
    var ca = p.querySelector('#svCancel'); if (ca) ca.addEventListener('click', function () { createOpen = false; render(); });
    var cr = p.querySelector('#svCreate'); if (cr) cr.addEventListener('click', function () {
      var org = MiraiStore.activeOrg ? MiraiStore.activeOrg() : '';
      var baseQs = ['rent-clear', 'housing-ok', 'ot-clear'].map(function (k) { return { key: k, type: k === 'housing-ok' ? 'scale' : 'yesno', text: k === 'rent-clear' ? 'q.rent' : k === 'housing-ok' ? 'q.housing' : 'q.ot' }; });
      var cv = document.getElementById('svCustom').value.trim();
      if (cv) baseQs.push({ key: 'custom-' + Date.now().toString(36), type: 'yesno', text: null, custom: cv });
      I.createSurvey({ month: document.getElementById('svMonth').value, title: document.getElementById('svTitle').value.trim(), workplace: document.getElementById('svWorkplace').value.trim(), questions: baseQs, orgId: org });
      createOpen = false; render();
    });
    var fs = p.querySelector('#btnFixSave'); if (fs) fs.addEventListener('click', function () { I.updateSurvey(sel, { fixNote: document.getElementById('fixNoteIn').value.trim() }); U.toast(U.t('toast.saved')); render(); });
    var dl = p.querySelector('[data-del-sv]'); if (dl) dl.addEventListener('click', function () {
      U.confirmDialog(U.t('ins.delQ'), U.t('c.delete'), function () { I.removeSurvey(sel); sel = null; render(); });
    });
  }
  render();
})();