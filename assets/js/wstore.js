// Mirai Workers - independent storage namespace (mirai.worker.db.v1).
// Logically separated from the employer store. NOTE: logical separation
// only - real multi-tenant authorization requires server-side enforcement.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiWorkerStore = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var KEY = 'mirai.worker.db.v1';
  var SEED_FLAG_VERSION = 1;
  function blankDb() {
    return { offers: [], profiles: [], goals: null, priorities: null, questions: {}, requests: {}, compare: [], payslips: {}, prefs: {}, seededV: 0, schemaV: 1 };
  }
  function loadRaw() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && Array.isArray(d.offers)) return Object.assign(blankDb(), d); }
    } catch (e) {}
    return blankDb();
  }
  var db = loadRaw();
  var storageFailed = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); storageFailed = false; }
    catch (e) { storageFailed = true; }
  }
  function storageOk() { return !storageFailed; }
  function uid(prefix) { return (prefix || 'w') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function now() { return new Date().toISOString(); }
  function emptyInputs() { return { base: '', overtime: '', taxesW: '', insuranceW: '', taxesN: '', insuranceN: '', housing: '', utilities: '', transport: '' }; }
  function emptyDetails() { return { employmentType: '', contractPeriod: '', workHours: '', overtimeHours: '', fixedOvertimeAllowance: '', bonus: '', companyHousing: '', housingDeduction: '', transportAllowanceActual: '', effectiveDate: '', contact: '' }; }
  function emptyExpenses() {
    return { housing: { amount: '', employerProvided: false }, utilities: { amount: '', employerProvided: false }, transport: { amount: '', employerProvided: false }, food: '', mobile: '', healthcare: '', personal: '', remittance: '', debt: '', other: '' };
  }
  function emptyGoals() { return { monthlySave: '', annualSave: '', emergencyFund: '', remittanceMonthly: '', relocationCost: '', otherGoal: '', otherGoalName: '' }; }
  function emptyPriorities() { return { guaranteedSalary: 3, housingSupport: 3, transportSupport: 2, workHours: 3, overtimeIndependence: 3, savingsPotential: 3, remittanceCapacity: 3, contractStability: 3 }; }
  function createOffer(patch) {
    var o = Object.assign({
      id: uid('wo'), name: '', company: '', job: '', location: '',
      source: 'manual', original: null,
      status: 'new', favorite: false,
      inputs: emptyInputs(), details: emptyDetails(),
      expenses: emptyExpenses(), profileId: null, notes: '',
      snapshotSelected: null, snapshotModes: null,
      createdAt: now(), updatedAt: now()
    }, patch || {});
    db.offers.unshift(o); save(); return o;
  }
  function getOffer(id) { return db.offers.find(function (o) { return o.id === id; }) || null; }
  function updateOffer(id, patch) {
    var o = getOffer(id); if (!o) return null;
    delete patch.id; delete patch.createdAt; delete patch.original;
    Object.assign(o, patch); o.updatedAt = now(); save(); return o;
  }
  function updateOfferDeep(id, mutator) {
    var o = getOffer(id); if (!o) return null; mutator(o); o.updatedAt = now(); save(); return o;
  }
  function duplicateOffer(id) {
    var o = getOffer(id); if (!o) return null;
    var copy = JSON.parse(JSON.stringify(o));
    copy.id = uid('wo'); copy.name = (o.name || o.job || 'Offer') + ' (copy)'; copy.status = 'new'; copy.favorite = false;
    copy.createdAt = now(); copy.updatedAt = copy.createdAt;
    db.offers.unshift(copy); save(); return copy;
  }
  function removeOffer(id) {
    var i = db.offers.findIndex(function (o) { return o.id === id; });
    if (i >= 0) { db.offers.splice(i, 1); db.compare = db.compare.filter(function (c) { return c !== id; }); save(); return true; }
    return false;
  }
  function importSnapshot(snap) {
    if (!snap || snap.kind !== 'mirai-offer-snapshot' || !snap.offer) return { ok: false, error: 'bad-format' };
    var src = snap.offer;
    // duplicate detection: same employer-issued snapshot imported twice
    var fp = [src.company, src.job, src.location, src.inputs && src.inputs.base, snap.exportedAt].join('|');
    var dup = db.offers.find(function (o) {
      if (!o.original) return false;
      var og = o.original;
      return [og.company, og.job, og.location, og.inputs && og.inputs.base, og.exportedAt].join('|') === fp;
    });
    if (dup) return { ok: true, duplicate: true, offer: dup };
    var o = createOffer({
      name: src.name || src.job || '', company: src.company || '', job: src.job || '', location: src.location || '',
      source: 'snapshot-import',
      original: JSON.parse(JSON.stringify({ company: src.company, job: src.job, location: src.location, inputs: src.inputs, details: src.details || {}, selected: src.selected || null, modes: src.modes || null, status: src.status || 'ready', exportedAt: snap.exportedAt })),
      inputs: JSON.parse(JSON.stringify(src.inputs || emptyInputs())),
      details: Object.assign(emptyDetails(), src.details || {}),
      snapshotSelected: src.selected || null, snapshotModes: src.modes || null
    });
    return { ok: true, offer: o };
  }
  function revertToOriginal(id) {
    var o = getOffer(id); if (!o || !o.original) return null;
    o.inputs = JSON.parse(JSON.stringify(o.original.inputs));
    o.details = JSON.parse(JSON.stringify(o.original.details || emptyDetails()));
    o.updatedAt = now(); save(); return o;
  }
  function listOffers(filter) {
    filter = filter || {};
    var arr = db.offers.slice();
    if (filter.status && filter.status !== 'all') arr = arr.filter(function (o) { return filter.status === 'fav' ? o.favorite : o.status === filter.status; });
    if (filter.q) { var q = String(filter.q).toLowerCase(); arr = arr.filter(function (o) { return [o.name, o.company, o.job, o.location].join(' ').toLowerCase().indexOf(q) >= 0; }); }
    arr.sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); });
    return arr;
  }
  function stats() {
    var active = db.offers.filter(function (o) { return o.status !== 'archived'; });
    return { total: db.offers.length, active: active.length, checking: db.offers.filter(function (o) { return o.status === 'checking'; }).length, profiles: db.profiles.length, questionsOpen: Object.keys(db.questions).reduce(function (a, oid) { return a + db.questions[oid].filter(function (q) { return !q.answered; }).length; }, 0), recent: db.offers.slice().sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); })[0] || null };
  }
  function createProfile(name, items) { var p = { id: uid('wp'), name: name || 'Profile', items: JSON.parse(JSON.stringify(items || emptyExpenses())), createdAt: now(), updatedAt: now() }; db.profiles.push(p); save(); return p; }
  function getProfile(id) { return db.profiles.find(function (p) { return p.id === id; }) || null; }
  function updateProfile(id, patch) { var p = getProfile(id); if (!p) return null; if (patch.name != null) p.name = patch.name; if (patch.items) p.items = JSON.parse(JSON.stringify(patch.items)); p.updatedAt = now(); save(); return p; }
  function duplicateProfile(id) { var p = getProfile(id); if (!p) return null; return createProfile(p.name + ' (copy)', p.items); }
  function removeProfile(id) { var i = db.profiles.findIndex(function (p) { return p.id === id; }); if (i < 0) return false; db.profiles.splice(i, 1); db.offers.forEach(function (o) { if (o.profileId === id) o.profileId = null; }); save(); return true; }
  function listProfiles() { return db.profiles.slice(); }
  function getGoals() { if (!db.goals) db.goals = emptyGoals(); return db.goals; }
  function setGoals(g) { db.goals = Object.assign(emptyGoals(), g); save(); return db.goals; }
  function getPriorities() { if (!db.priorities) db.priorities = emptyPriorities(); return db.priorities; }
  function setPriorities(p) { db.priorities = Object.assign(emptyPriorities(), p); save(); return db.priorities; }
  function listQuestions(offerId) { return (db.questions[offerId] || []).slice(); }
  function addQuestion(offerId, q) { if (!db.questions[offerId]) db.questions[offerId] = []; var item = { id: uid('wq'), text: q.text || '', source: q.source || 'custom', createdAt: now(), answered: false, edited: !!q.edited }; db.questions[offerId].push(item); save(); return item; }
  function updateQuestion(offerId, qid, patch) { var list = db.questions[offerId] || []; var q = list.find(function (x) { return x.id === qid; }); if (!q) return null; if (patch.text != null) { q.text = patch.text; q.edited = true; } if (patch.answered != null) q.answered = !!patch.answered; save(); return q; }
  function removeQuestion(offerId, qid) { var list = db.questions[offerId] || []; var i = list.findIndex(function (x) { return x.id === qid; }); if (i >= 0) { list.splice(i, 1); save(); return true; } return false; }
  function allOpenQuestions() { var out = []; Object.keys(db.questions).forEach(function (oid) { db.questions[oid].forEach(function (q) { if (!q.answered) out.push({ offerId: oid, q: q }); }); }); return out; }
  function getRequest(offerId) { return db.requests[offerId] || null; }
  function saveRequest(offerId, req) { if (req) delete req.offerId; var prev = db.requests[offerId] || { createdAt: now() }; db.requests[offerId] = Object.assign({}, prev, req || {}, { updatedAt: now() }); save(); return db.requests[offerId]; }
  function removeRequest(offerId) { if (db.requests[offerId]) { delete db.requests[offerId]; save(); return true; } return false; }
  function listPayslips(offerId) { return (db.payslips[offerId] || []).slice(); }
  function addPayslip(offerId, values, issues) {
    if (!db.payslips[offerId]) db.payslips[offerId] = [];
    var p = { id: uid('wp2'), at: now(), values: JSON.parse(JSON.stringify(values)), issues: JSON.parse(JSON.stringify(issues || [])) };
    db.payslips[offerId].unshift(p);
    if (db.payslips[offerId].length > 24) db.payslips[offerId] = db.payslips[offerId].slice(0, 24);
    save(); return p;
  }
  function removePayslip(offerId, pid) {
    var list = db.payslips[offerId] || [];
    var i = list.findIndex(function (x) { return x.id === pid; });
    if (i >= 0) { list.splice(i, 1); save(); return true; } return false;
  }
  function getCompare() { return db.compare.slice(0, 3); }
  function toggleCompare(id) { var i = db.compare.indexOf(id); if (i >= 0) db.compare.splice(i, 1); else if (db.compare.length < 3) db.compare.push(id); save(); return db.compare.indexOf(id) >= 0; }
  function clearCompare() { db.compare = []; save(); }
  function exportData() { return JSON.stringify({ app: 'mirai-worker', schemaV: 1, exportedAt: now(), offers: db.offers, profiles: db.profiles, goals: db.goals, priorities: db.priorities, questions: db.questions, requests: db.requests }, null, 2); }
  function importData(text) {
    var d; try { d = JSON.parse(text); } catch (e) { return { ok: false, error: 'not-json' }; }
    if (!d || d.app !== 'mirai-worker' || !Array.isArray(d.offers)) return { ok: false, error: 'bad-shape' };
    var added = 0;
    d.offers.forEach(function (o) { if (!o || typeof o !== 'object') return; o.id = getOffer(o.id) ? uid('wo') : o.id; o.status = o.status === 'archived' ? 'archived' : 'new'; db.offers.unshift(o); added++; });
    if (Array.isArray(d.profiles)) d.profiles.forEach(function (p) { if (p && !getProfile(p.id)) db.profiles.push(p); });
    if (d.goals) db.goals = Object.assign(emptyGoals(), d.goals);
    if (d.priorities) db.priorities = Object.assign(emptyPriorities(), d.priorities);
    if (d.questions && typeof d.questions === 'object') Object.keys(d.questions).forEach(function (oid) { if (db.questions[oid]) db.questions[oid] = db.questions[oid].concat(d.questions[oid]); });
    save(); return { ok: true, added: added };
  }
  function resetAll() { db = blankDb(); save(); }
  function raw() { return db; }
  return {
    save: save, raw: raw, resetAll: resetAll,
    emptyInputs: emptyInputs, emptyDetails: emptyDetails, emptyExpenses: emptyExpenses, emptyGoals: emptyGoals, emptyPriorities: emptyPriorities,
    createOffer: createOffer, getOffer: getOffer, updateOffer: updateOffer, updateOfferDeep: updateOfferDeep, duplicateOffer: duplicateOffer, removeOffer: removeOffer,
    importSnapshot: importSnapshot, revertToOriginal: revertToOriginal, listOffers: listOffers, stats: stats,
    createProfile: createProfile, getProfile: getProfile, updateProfile: updateProfile, duplicateProfile: duplicateProfile, removeProfile: removeProfile, listProfiles: listProfiles,
    getGoals: getGoals, setGoals: setGoals, getPriorities: getPriorities, setPriorities: setPriorities,
    listQuestions: listQuestions, addQuestion: addQuestion, updateQuestion: updateQuestion, removeQuestion: removeQuestion, allOpenQuestions: allOpenQuestions,
    getRequest: getRequest, saveRequest: saveRequest, removeRequest: removeRequest,
    listPayslips: listPayslips, addPayslip: addPayslip, removePayslip: removePayslip,
    getCompare: getCompare, toggleCompare: toggleCompare, clearCompare: clearCompare,
    exportData: exportData, importData: importData, storageOk: storageOk, SEED_FLAG_VERSION: SEED_FLAG_VERSION
  };
}));