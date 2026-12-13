// Mirai - local persistence layer (v4). One document: offers, scenarios,
// templates, compare picks, preferences. No backend; share views are stored
// immutable snapshots, not live references. Malformed data is sanitized on load
// and v3 databases are migrated automatically.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiStore = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY = 'mirai.emp.db.v5';
  var LEGACY_KEYS = ['mirai.db.v4', 'mirai.db.v3'];
  var SEED_FLAG_VERSION = 5;
  var EXPORT_VERSION = 5;
  var DEFAULT_ORG = 'org-nagoya';

  function blankDb() { return { offers: [], templates: [], compare: [], seededV: 0, prefs: {}, schemaV: EXPORT_VERSION }; }

  // Sanitize a parsed db: never let malformed or partial entries break the app.
  function sanitizeDb(d) {
    var base = blankDb();
    if (!d || typeof d !== 'object') return base;
    base.templates = Array.isArray(d.templates) ? d.templates.filter(function (t) { return t && typeof t === 'object'; }) : [];
    base.compare = Array.isArray(d.compare) ? d.compare.filter(function (c) { return typeof c === 'string'; }) : [];
    base.seededV = typeof d.seededV === 'number' ? d.seededV : 0;
    base.prefs = d.prefs && typeof d.prefs === 'object' ? d.prefs : {};
    base.schemaV = EXPORT_VERSION;
    var offers = Array.isArray(d.offers) ? d.offers : [];
    base.offers = offers.filter(function (o) { return o && typeof o === 'object' && typeof o.id === 'string'; }).map(function (o) {
      if (typeof o.name !== 'string') o.name = '';
      ['company', 'job', 'location', 'status'].forEach(function (k) { if (typeof o[k] !== 'string') o[k] = ''; });
      optsStatus(o);
      if (!o.inputs || typeof o.inputs !== 'object') o.inputs = emptyInputs();
      // deep-restore the improvement shape: legacy records may carry only
      // {budget, workers} and would crash anywhere a lever is read
      o.improvement = Object.assign(emptyImprovement(), o.improvement && typeof o.improvement === 'object' ? o.improvement : {});
      ['salary', 'housing', 'transport'].forEach(function (k) {
        var fb = { enabled: true, max: '' };
        if (k !== 'salary') fb.mode = 'reimb';
        o.improvement[k] = Object.assign(fb, o.improvement[k] && typeof o.improvement[k] === 'object' ? o.improvement[k] : {});
        if (k !== 'salary' && o.improvement[k].mode !== 'allow' && o.improvement[k].mode !== 'reimb') o.improvement[k].mode = 'reimb';
      });
      o.details = Object.assign(emptyDetails(), typeof o.details === 'object' ? o.details : {});
      o.scenarios = Array.isArray(o.scenarios) ? o.scenarios.filter(function (sc) { return sc && typeof sc === 'object' && typeof sc.id === 'string'; }) : [];
      o.versions = Array.isArray(o.versions) ? o.versions.slice(0, 20) : (o.snapshot ? [{ v: 1, capturedAt: o.snapshot.capturedAt, inputs: JSON.parse(JSON.stringify(o.snapshot.inputs || {})), selected: JSON.parse(JSON.stringify(o.snapshot.selected || null)) }] : []);
      o.orgId = typeof o.orgId === 'string' && o.orgId ? o.orgId : DEFAULT_ORG;
      o.favorite = !!o.favorite;
      return o;
    });
    return base;
  }

  function activeOrg() {
    var p = db.prefs;
    if (p && typeof p.activeOrg === 'string' && p.activeOrg) return p.activeOrg;
    return DEFAULT_ORG;
  }
  function setActiveOrg(id) { if (!db.prefs) db.prefs = {}; db.prefs.activeOrg = id; save(); }
  function orgs() {
    var ids = { DEFAULT_ORG: 1 };
    ids[activeOrg()] = 1;
    db.offers.forEach(function (o) { ids[o.orgId || DEFAULT_ORG] = 1; });
    return Object.keys(ids);
  }

  // Migrate a v3 offer: improvement.selected becomes the first (preferred) scenario.
  function migrateV3(d) {
    (d.offers || []).forEach(function (o) {
      o.favorite = false;
      o.details = emptyDetails();
      o.scenarios = [];
      var sel = o.improvement && o.improvement.selected;
      if (sel && (sel.salary > 0 || sel.housing > 0 || sel.transport > 0)) {
        o.scenarios.push({
          id: uid('s'), name: 'Saved arrangement',
          budget: o.improvement.budget || '',
          arr: { salary: sel.salary, housing: sel.housing, transport: sel.transport },
          oncostPct: o.improvement.oncostPct || '', marginalPct: o.improvement.marginalPct || '',
          workers: o.improvement.workers || '1', replacementCost: o.improvement.replacementCost || '',
          modes: { housing: o.improvement.housing && o.improvement.housing.mode, transport: o.improvement.transport && o.improvement.transport.mode },
          notes: '', createdAt: o.updatedAt || now(), updatedAt: o.updatedAt || now(),
          preferred: true, source: 'migrated'
        });
      }
    });
    return d;
  }

  function tagOrg(d) {
    (d.offers || []).forEach(function (o) { if (o && typeof o === 'object' && !o.orgId) o.orgId = DEFAULT_ORG; });
    (d.templates || []).forEach(function (t) { if (t && typeof t === 'object' && !t.orgId) t.orgId = DEFAULT_ORG; });
    return d;
  }

  function loadRaw() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && Array.isArray(d.offers)) return sanitizeDb(tagOrg(d)); }
      // migrate legacy versions forward instead of losing user data
      for (var i = 0; i < LEGACY_KEYS.length; i++) {
        var lr = localStorage.getItem(LEGACY_KEYS[i]);
        if (!lr) continue;
        var legacy = JSON.parse(lr);
        if (legacy && Array.isArray(legacy.offers)) return sanitizeDb(tagOrg(migrateV3(legacy)));
      }
    } catch (e) {}
    return blankDb();
  }
  var db = loadRaw();
  var storageFailed = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); storageFailed = false; }
    catch (e) { storageFailed = true; } // explicit, surfaced by the shell - never silent
  }
  function storageOk() { return !storageFailed; }
  function uid(prefix) { return (prefix || 'o') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function now() { return new Date().toISOString(); }

  function emptyInputs() {
    return { base: '', overtime: '', taxesW: '', insuranceW: '', taxesN: '', insuranceN: '', housing: '', utilities: '', transport: '' };
  }
  // Order-independent by design: sanitizeDb runs during module init, before
  // later module-level vars are assigned. Keep this check literal.
  function optsStatus(o) {
    if (['draft', 'ready', 'approved', 'shared', 'archived'].indexOf(o.status) < 0) o.status = 'draft';
  }
  function emptyImprovement() {
    return {
      budget: '', workers: '1', replacementCost: '',
      salary: { enabled: true, max: '' },
      housing: { enabled: true, max: '', mode: 'reimb' },
      transport: { enabled: true, max: '', mode: 'reimb' },
      oncostPct: '', marginalPct: '',
      selected: null // {salary, housing, transport, source}
    };
  }

  // Japanese employment context (all optional, collapsed in the UI by default).
  function emptyDetails() {
    return {
      employmentType: '', contractPeriod: '', workHours: '', overtimeHours: '',
      fixedOvertimeAllowance: '', bonus: '', companyHousing: false,
      housingDeduction: '', transportAllowanceActual: '', effectiveDate: '', contact: ''
    };
  }

  // ---------- offers ----------
  function createOffer(patch) {
    var o = Object.assign({
      id: uid('o'), name: '', company: '', job: '', location: '',
      status: 'draft',
      inputs: emptyInputs(),
      improvement: emptyImprovement(),
      details: emptyDetails(), scenarios: [], favorite: false,
      orgId: (patch && patch.orgId) || activeOrg(),
      createdAt: now(), updatedAt: now(),
      sharedAt: null, snapshot: null
    }, patch || {});
    if (patch && patch.details) o.details = Object.assign(emptyDetails(), patch.details);
    if (patch && Array.isArray(patch.scenarios)) o.scenarios = patch.scenarios;
    db.offers.unshift(o);
    save();
    return o;
  }
  // Organization boundary: never return or modify another organization's record.
  function getOffer(id) {
    var o = db.offers.find(function (x) { return x.id === id; }) || null;
    if (o && (o.orgId || DEFAULT_ORG) !== activeOrg()) return null;
    return o;
  }
  function updateOffer(id, patch) {
    var o = getOffer(id);
    if (!o) return null;
    delete patch.id; delete patch.createdAt; delete patch.snapshot; delete patch.orgId; // ownership never transfers via updates
    Object.assign(o, patch);
    o.updatedAt = now();
    save();
    return o;
  }
  // Deep-merge helpers used by the editor (inputs/improvement are nested).
  function updateOfferDeep(id, mutator) {
    var o = getOffer(id);
    if (!o) return null;
    mutator(o);
    o.updatedAt = now();
    save();
    return o;
  }
  function duplicateOffer(id) {
    var o = getOffer(id);
    if (!o) return null;
    var copy = JSON.parse(JSON.stringify(o));
    copy.id = uid('o');
    copy.name = (o.name || o.job || 'Offer') + ' (copy)';
    copy.status = 'draft';
    copy.favorite = o.favorite || false;
    copy.sharedAt = null; copy.snapshot = null;
    copy.createdAt = now(); copy.updatedAt = now();
    db.offers.unshift(copy);
    save();
    return copy;
  }
  function removeOffer(id) {
    if (!getOffer(id)) return false; // org boundary: never delete another organization's record
    var i = db.offers.findIndex(function (o) { return o.id === id; });
    if (i >= 0) { db.offers.splice(i, 1); db.compare = db.compare.filter(function (c) { return c !== id; }); save(); return true; }
    return false;
  }
  // Immutable share snapshot: shared offers never change when the employer edits later.
  function captureSnapshot(id) {
    var o = getOffer(id);
    if (!o) return null;
    o.snapshot = {
      capturedAt: now(),
      name: o.name, company: o.company, job: o.job, location: o.location,
      inputs: JSON.parse(JSON.stringify(o.inputs)),
      selected: o.improvement && o.improvement.selected ? JSON.parse(JSON.stringify(o.improvement.selected)) : null,
      calcCtx: o.improvement ? {
        housingMode: o.improvement.housing && o.improvement.housing.mode,
        transportMode: o.improvement.transport && o.improvement.transport.mode,
        oncostPct: o.improvement.oncostPct, marginalPct: o.improvement.marginalPct
      } : null,
      status: o.status
    };
    o.sharedAt = o.snapshot.capturedAt;
    if (!Array.isArray(o.versions)) o.versions = [];
    o.versions.unshift({ v: o.versions.length + 1, capturedAt: o.sharedAt,
      inputs: JSON.parse(JSON.stringify(o.inputs)), selected: o.improvement && o.improvement.selected ? JSON.parse(JSON.stringify(o.improvement.selected)) : null });
    if (o.versions.length > 20) o.versions = o.versions.slice(0, 20);
    if (o.status === 'ready' || o.status === 'approved') o.status = 'shared';
    o.updatedAt = now();
    save();
    return o.snapshot;
  }

  function listOffers(filter) {
    filter = filter || {};
    var arr = db.offers.filter(function (o) { return (o.orgId || DEFAULT_ORG) === activeOrg(); });
    if (filter.status && filter.status !== 'all') arr = arr.filter(function (o) { return o.status === filter.status; });
    if (filter.q) {
      var q = String(filter.q).toLowerCase();
      arr = arr.filter(function (o) {
        return [o.name, o.company, o.job, o.location].join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    var sort = filter.sort || 'updated';
    arr.sort(function (a, b) {
      if (sort === 'name') return (a.name || '').localeCompare(b.name || '');
      if (sort === 'workers') return workersOf(b) - workersOf(a);
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
    return arr;
  }
  function workersOf(o) {
    var n = parseInt(String(o.improvement && o.improvement.workers || '').replace(/[^0-9]/g, ''), 10);
    return isFinite(n) && n > 0 ? n : 0;
  }
  // All stats computed from real saved data only.
  function stats() {
    var mine = db.offers.filter(function (o) { return (o.orgId || DEFAULT_ORG) === activeOrg(); });
    var total = mine.length;
    var drafts = mine.filter(function (o) { return o.status === 'draft'; }).length;
    var archived = mine.filter(function (o) { return o.status === 'archived'; }).length;
    // Sum of "workers affected" per offer. Multiple offers may cover the same
    // people — this is a sum across offers, not a headcount.
    var coveredPositions = mine.reduce(function (a, o) { return o.status === 'archived' ? a : a + workersOf(o); }, 0);
    var recent = mine.slice().sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); })[0] || null;
    var scenariosTotal = mine.reduce(function (a, o) { return a + (Array.isArray(o.scenarios) ? o.scenarios.length : 0); }, 0);
    var favorites = mine.filter(function (o) { return o.favorite; }).length;
    return { total: total, drafts: drafts, archived: archived, coveredPositions: coveredPositions, recent: recent, scenariosTotal: scenariosTotal, favorites: favorites };
  }

  // ---------- scenarios (saved arrangements inside one offer) ----------
  function scenarioArr(sc) {
    var a = sc && sc.arr ? sc.arr : {};
    return { salary: +a.salary || 0, housing: +a.housing || 0, transport: +a.transport || 0 };
  }
  function getScenario(offerId, scId) {
    var o = getOffer(offerId); if (!o) return null;
    return (o.scenarios || []).find(function (sc) { return sc.id === scId; }) || null;
  }
  function createScenario(offerId, sc) {
    var o = getOffer(offerId); if (!o) return null;
    var clean = {
      id: uid('s'), name: (sc.name || '').trim() || 'Scenario ' + ((o.scenarios || []).length + 1),
      budget: sc.budget != null ? String(sc.budget) : '',
      arr: scenarioArr(sc),
      oncostPct: sc.oncostPct != null ? String(sc.oncostPct) : '',
      marginalPct: sc.marginalPct != null ? String(sc.marginalPct) : '',
      workers: sc.workers != null ? String(sc.workers) : '1',
      replacementCost: sc.replacementCost != null ? String(sc.replacementCost) : '',
      modes: { housing: sc.modes && sc.modes.housing, transport: sc.modes && sc.modes.transport },
      notes: sc.notes || '', createdAt: now(), updatedAt: now(),
      preferred: false, source: sc.source || 'manual'
    };
    if (!o.scenarios) o.scenarios = [];
    o.scenarios.unshift(clean);
    o.updatedAt = now(); save();
    return clean;
  }
  function updateScenario(offerId, scId, patch) {
    var sc = getScenario(offerId, scId); if (!sc) return null;
    delete patch.id; delete patch.createdAt;
    if (patch.arr) { sc.arr = scenarioArr(patch); delete patch.arr; }
    Object.assign(sc, patch);
    sc.updatedAt = now();
    var o = getOffer(offerId); o.updatedAt = sc.updatedAt;
    save();
    return sc;
  }
  function duplicateScenario(offerId, scId) {
    var sc = getScenario(offerId, scId); if (!sc) return null;
    var copy = JSON.parse(JSON.stringify(sc));
    copy.id = uid('s'); copy.name = sc.name + ' (copy)'; copy.preferred = false;
    copy.createdAt = now(); copy.updatedAt = copy.createdAt;
    getOffer(offerId).scenarios.unshift(copy); save();
    return copy;
  }
  function removeScenario(offerId, scId) {
    var o = getOffer(offerId); if (!o || !o.scenarios) return false;
    var i = o.scenarios.findIndex(function (sc) { return sc.id === scId; });
    if (i < 0) return false;
    o.scenarios.splice(i, 1); o.updatedAt = now(); save();
    return true;
  }
  // Exactly one preferred scenario per offer; workers see only that one.
  // The offer itself (baseline inputs) is never modified by selecting.
  function setPreferredScenario(offerId, scId) {
    var o = getOffer(offerId); if (!o) return null;
    var found = null;
    (o.scenarios || []).forEach(function (sc) {
      var on = scId && sc.id === scId;
      if (on) found = sc;
      sc.preferred = on;
    });
    o.updatedAt = now(); save();
    return found;
  }
  // What the worker-facing summary and comparisons use. Falls back to the
  // legacy ad-hoc selection so saved v3 drafts keep working.
  function preferredScenario(offer) {
    var list = (offer && offer.scenarios) || [];
    if (list.length) {
      // scenarios exist: workers only ever see the one explicitly preferred
      return list.find(function (sc) { return sc.preferred; }) || null;
    }
    var sel = offer && offer.improvement && offer.improvement.selected;
    if (sel && (sel.salary > 0 || sel.housing > 0 || sel.transport > 0)) {
      return { id: '_working', name: '', arr: { salary: sel.salary, housing: sel.housing, transport: sel.transport },
        oncostPct: offer.improvement.oncostPct, marginalPct: offer.improvement.marginalPct,
        workers: offer.improvement.workers, replacementCost: offer.improvement.replacementCost,
        modes: { housing: offer.improvement.housing && offer.improvement.housing.mode, transport: offer.improvement.transport && offer.improvement.transport.mode },
        preferred: true, source: 'working' };
    }
    return null;
  }

  // ---------- favorites ----------
  function toggleFavorite(id) {
    var o = getOffer(id); if (!o) return false;
    o.favorite = !o.favorite; o.updatedAt = now(); save();
    return o.favorite;
  }

  // ---------- preferences & health-check thresholds (advisory, not legal) ----------
  var DEFAULT_HEALTH = { otShare: 25, housingShare: 60, transportAbs: 10000, hourlyFloor: 1000 };
  function getHealthThresholds() {
    var p = db.prefs && db.prefs.health;
    return {
      otShare: p && isFinite(+p.otShare) ? +p.otShare : DEFAULT_HEALTH.otShare,
      housingShare: p && isFinite(+p.housingShare) ? +p.housingShare : DEFAULT_HEALTH.housingShare,
      transportAbs: p && isFinite(+p.transportAbs) ? +p.transportAbs : DEFAULT_HEALTH.transportAbs,
      hourlyFloor: p && isFinite(+p.hourlyFloor) ? +p.hourlyFloor : DEFAULT_HEALTH.hourlyFloor
    };
  }
  function setHealthThresholds(t) {
    if (!db.prefs) db.prefs = {};
    db.prefs.health = { otShare: +t.otShare || 0, housingShare: +t.housingShare || 0, transportAbs: +t.transportAbs || 0, hourlyFloor: +t.hourlyFloor || 0 };
    save();
  }
  function resetHealthThresholds() { if (db.prefs) delete db.prefs.health; save(); }

  // ---------- backup: JSON export / validated import ----------
  function exportData() {
    return JSON.stringify({ app: 'mirai', schemaV: EXPORT_VERSION, exportedAt: now(), orgId: activeOrg(),
      offers: db.offers.filter(function (o) { return (o.orgId || DEFAULT_ORG) === activeOrg(); }),
      templates: db.templates.filter(function (t) { return (t.orgId || DEFAULT_ORG) === activeOrg(); }) }, null, 2);
  }
  function importData(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return { ok: false, error: 'not-json' }; }
    if (!d || !Array.isArray(d.offers)) return { ok: false, error: 'bad-shape' };
    var clean = sanitizeDb({ offers: d.offers, templates: Array.isArray(d.templates) ? d.templates : [] });
    var added = 0;
    clean.offers.forEach(function (o) {
      // never collide with existing ids; imported offers arrive as fresh drafts in the ACTIVE org
      if (getOffer(o.id)) o.id = uid('o');
      o.orgId = activeOrg();
      var dupEmp = db.offers.find(function (x) { return x !== o && x.name === o.name && x.company === o.company && x.job === o.job && String(x.inputs && x.inputs.base) === String(o.inputs && o.inputs.base); });
      if (dupEmp) { o.id = uid('o'); o.name = (o.name || o.job || 'Offer') + ' (imported)'; }
      o.status = o.status === 'archived' ? 'archived' : 'draft';
      o.snapshot = null; o.sharedAt = null;
      db.offers.unshift(o); added++;
    });
    clean.templates.forEach(function (t) {
      if (!t) return;
      t.orgId = activeOrg();
      if (!Array.isArray(db.templates) || !getTemplate(t.id)) db.templates.push(t);
    });
    save();
    return { ok: true, added: added };
  }

  // ---------- templates ----------
  function createTemplate(fromOffer, name) {
    var t = {
      id: uid('t'),
      name: name || fromOffer.name || fromOffer.job || 'Template',
      inputs: JSON.parse(JSON.stringify(fromOffer.inputs)),
      improvement: (function () {
        var imp = JSON.parse(JSON.stringify(fromOffer.improvement || emptyImprovement()));
        imp.selected = null; imp.budget = ''; imp.workers = '1';
        return imp;
      })(),
      company: fromOffer.company || '', job: fromOffer.job || '', location: fromOffer.location || '',
      orgId: fromOffer.orgId || activeOrg(),
      createdAt: now(), updatedAt: now()
    };
    db.templates.unshift(t);
    save();
    return t;
  }
  function listTemplates() { return db.templates.filter(function (t) { return (t.orgId || DEFAULT_ORG) === activeOrg(); }); }
  function getTemplate(id) {
    var t = db.templates.find(function (x) { return x.id === id; }) || null;
    if (t && (t.orgId || DEFAULT_ORG) !== activeOrg()) return null;
    return t;
  }
  function updateTemplate(id, patch) {
    var t = getTemplate(id);
    if (!t) return null;
    if (patch.name != null) t.name = patch.name;
    if (patch.inputs) t.inputs = patch.inputs;
    if (patch.improvement) t.improvement = patch.improvement;
    if (patch.company != null) t.company = patch.company;
    if (patch.job != null) t.job = patch.job;
    if (patch.location != null) t.location = patch.location;
    t.updatedAt = now();
    save();
    return t;
  }
  function removeTemplate(id) {
    if (!getTemplate(id)) return false;
    var i = db.templates.findIndex(function (t) { return t.id === id; });
    if (i >= 0) { db.templates.splice(i, 1); save(); return true; }
    return false;
  }
  function offerFromTemplate(id) {
    var t = getTemplate(id);
    if (!t) return null;
    return createOffer({
      name: t.name, company: t.company, job: t.job, location: t.location,
      inputs: JSON.parse(JSON.stringify(t.inputs)),
      improvement: JSON.parse(JSON.stringify(t.improvement))
    });
  }

  // ---------- compare selection ----------
  function getCompare() { return db.compare.filter(function (id) { return !!getOffer(id); }).slice(0, 3); }
  function toggleCompare(id) {
    var i = db.compare.indexOf(id);
    if (i >= 0) db.compare.splice(i, 1);
    else if (db.compare.length < 3) db.compare.push(id);
    save();
    return db.compare.indexOf(id) >= 0;
  }
  function clearCompare() { db.compare = []; save(); }

  function resetAll() { db = blankDb(); save(); }
  function raw() { return db; }

  return {
    save: save, raw: raw, resetAll: resetAll,
    activeOrg: activeOrg, setActiveOrg: setActiveOrg, orgs: orgs, DEFAULT_ORG: DEFAULT_ORG,
    storageOk: storageOk,
    emptyInputs: emptyInputs, emptyImprovement: emptyImprovement,
    createOffer: createOffer, getOffer: getOffer, updateOffer: updateOffer,
    updateOfferDeep: updateOfferDeep, duplicateOffer: duplicateOffer, removeOffer: removeOffer,
    captureSnapshot: captureSnapshot, listOffers: listOffers, workersOf: workersOf, stats: stats,
    createTemplate: createTemplate, listTemplates: listTemplates, getTemplate: getTemplate,
    updateTemplate: updateTemplate, removeTemplate: removeTemplate, offerFromTemplate: offerFromTemplate,
    getCompare: getCompare, toggleCompare: toggleCompare, clearCompare: clearCompare,
    emptyDetails: emptyDetails,
    getScenario: getScenario, createScenario: createScenario, updateScenario: updateScenario,
    duplicateScenario: duplicateScenario, removeScenario: removeScenario,
    setPreferredScenario: setPreferredScenario, preferredScenario: preferredScenario,
    toggleFavorite: toggleFavorite,
    getHealthThresholds: getHealthThresholds, setHealthThresholds: setHealthThresholds,
    resetHealthThresholds: resetHealthThresholds, DEFAULT_HEALTH: DEFAULT_HEALTH,
    exportData: exportData, importData: importData,
    SEED_FLAG_VERSION: SEED_FLAG_VERSION, EXPORT_VERSION: EXPORT_VERSION
  };
}));
