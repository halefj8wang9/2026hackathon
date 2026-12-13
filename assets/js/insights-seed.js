// Mirai Insights demo: the translated rent-breakdown pilot (fictional).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiInsightSeed = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var V = 1;
  function seed() {
    var db = MiraiInsights.raw();
    if (db.seededV === V) return false;
    var org = (typeof MiraiStore !== 'undefined' && MiraiStore.activeOrg) ? MiraiStore.activeOrg() : 'org-nagoya';
    db.surveys = db.surveys.filter(function (s) { return String(s.id).indexOf('demo-') !== 0; });
    var qs = [
      { key: 'rent-clear', type: 'yesno', text: 'q.rent' },
      { key: 'housing-ok', type: 'scale', text: 'q.housing' },
      { key: 'ot-clear', type: 'yesno', text: 'q.ot' }
    ];
    var oct = { id: 'demo-rent-2026-10', month: '2026-10', title: 'New arrival check-in', workplace: 'Toyota City Plant', questions: qs, fixNote: '', orgId: org, createdAt: '2026-10-05T01:00:00.000Z' };
    var nov = { id: 'demo-rent-2026-11', month: '2026-11', title: 'Follow-up after translated rent breakdown', workplace: 'Toyota City Plant', questions: qs, fixNote: 'Added a translated rent breakdown to the payslip envelope.', orgId: org, createdAt: '2026-11-06T01:00:00.000Z' };
    db.surveys.unshift(nov); db.surveys.unshift(oct);
    db.results['demo-rent-2026-10'] = { total: 16, choices: { 'rent-clear': { yes: 8, no: 8 }, 'housing-ok': { 1: 1, 2: 3, 3: 6, 4: 4, 5: 2 }, 'ot-clear': { yes: 5, no: 11 } } };
    db.results['demo-rent-2026-11'] = { total: 16, choices: { 'rent-clear': { yes: 13, no: 3 }, 'housing-ok': { 1: 0, 2: 2, 3: 5, 4: 6, 5: 3 }, 'ot-clear': { yes: 8, no: 8 } } };
    db.seededV = V;
    MiraiInsights.save();
    return true;
  }
  return { seed: seed, V: V };
}));