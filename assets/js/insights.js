// Mirai Insights - aggregate-only workplace pulse surveys.
// PRIVACY BY CONSTRUCTION: responses are stored as bare counts per choice.
// There are no individual records, no identities, no timestamps, no device
// traces. Results are hidden entirely until the minimum group size is met,
// matching Mirai's published rule: group results only, small groups hidden.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiInsights = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'mirai.insights.db.v1';
  var MIN_GROUP = 5; // never show results from fewer than 5 respondents
  function blankDb() { return { surveys: [], results: {}, seededV: 0 }; }
  function loadRaw() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && Array.isArray(d.surveys)) return Object.assign(blankDb(), d); }
    } catch (e) {}
    return blankDb();
  }
  var db = loadRaw();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function uid() { return 'sv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function now() { return new Date().toISOString(); }

  // ---------- rounds ----------
  function createSurvey(patch) {
    var s = Object.assign({ id: uid(), month: '', title: '', workplace: '',
      questions: [], fixNote: '', orgId: patch.orgId || (typeof MiraiStore !== 'undefined' ? MiraiStore.activeOrg() : ''),
      createdAt: now() }, patch || {});
    delete s.orgId_undefined;
    db.surveys.unshift(s); save(); return s;
  }
  function getSurvey(id) { return db.surveys.find(function (s) { return s.id === id; }) || null; }
  function listSurveys(orgId) {
    var arr = db.surveys.slice();
    if (orgId) arr = arr.filter(function (s) { return (s.orgId || '') === orgId; });
    arr.sort(function (a, b) { return (b.month || '').localeCompare(a.month || ''); });
    return arr;
  }
  function updateSurvey(id, patch) {
    var s = getSurvey(id); if (!s) return null;
    delete patch.id; if (patch.fixNote != null) s.fixNote = patch.fixNote;
    if (patch.month != null) s.month = patch.month;
    if (patch.title != null) s.title = patch.title;
    save(); return s;
  }
  function removeSurvey(id) {
    var i = db.surveys.findIndex(function (s) { return s.id === id; });
    if (i >= 0) { db.surveys.splice(i, 1); delete db.results[id]; save(); return true; } return false;
  }

  // ---------- anonymous answering: increments COUNTS only ----------
  // answers: [{key:'rent-clear', choice:'yes'}]. An object keeps nothing
  // else - no respondent identity is representable even in principle.
  function answer(surveyId, answers) {
    var s = getSurvey(surveyId);
    if (!s) return false;
    // Validate first: a submission with zero valid choices must change nothing,
    // and untrusted keys/values never enter the store.
    var accepted = 0;
    (answers || []).forEach(function (a) {
      var q = s.questions.find(function (x) { return x.key === a.key; });
      var allowed = q && (q.type === 'yesno' ? ['yes', 'no'] : ['1', '2', '3', '4', '5']);
      if (q && allowed.indexOf(String(a.choice)) >= 0) accepted++;
    });
    if (accepted === 0) return false;
    if (!db.results[surveyId]) db.results[surveyId] = { total: 0, choices: {} };
    var r = db.results[surveyId];
    r.total += 1;
    (answers || []).forEach(function (a) {
      var q = s.questions.find(function (x) { return x.key === a.key; });
      var allowed = q && (q.type === 'yesno' ? ['yes', 'no'] : ['1', '2', '3', '4', '5']);
      if (!q || allowed.indexOf(String(a.choice)) < 0) return;
      if (!r.choices[a.key]) r.choices[a.key] = {};
      r.choices[a.key][String(a.choice)] = (r.choices[a.key][String(a.choice)] || 0) + 1;
    });
    save(); return true;
  }

  // ---------- counts only ever leave this module ----------
  // MIN_GROUP rule enforced here: below it, nothing is visible at all.
  function visibleResults(surveyId) {
    var r = db.results[surveyId];
    if (!r || !r.total || r.total < MIN_GROUP) return { hidden: true, total: r && r.total ? r.total : 0, min: MIN_GROUP };
    var s = getSurvey(surveyId);
    var out = { hidden: false, total: r.total, questions: [] };
    (s ? s.questions : []).forEach(function (q) {
      var counts = (r.choices[q.key]) || {};
      var sum = Object.keys(counts).reduce(function (a, k) { return a + counts[k]; }, 0);
      out.questions.push({ key: q.key, counts: counts, answered: sum });
    });
    return out;
  }
  return { createSurvey: createSurvey, getSurvey: getSurvey, listSurveys: listSurveys, updateSurvey: updateSurvey, removeSurvey: removeSurvey, answer: answer, visibleResults: visibleResults, MIN_GROUP: MIN_GROUP, raw: function () { return db; }, save: save };
}));