// Mirai — local persistence layer. One document: offers, templates, selections.
// No backend. Share views are stored snapshots (immutable), not live references.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiStore = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY = 'mirai.db.v3';
  var SEED_FLAG_VERSION = 3;

  function blankDb() { return { offers: [], templates: [], compare: [], seededV: 0 }; }
  function loadRaw() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var d = JSON.parse(raw); if (d && Array.isArray(d.offers)) return Object.assign(blankDb(), d); }
    } catch (e) {}
    return blankDb();
  }
  var db = loadRaw();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function uid(prefix) { return (prefix || 'o') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function now() { return new Date().toISOString(); }

  function emptyInputs() {
    return { base: '', overtime: '', taxesW: '', insuranceW: '', taxesN: '', insuranceN: '', housing: '', utilities: '', transport: '' };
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

  // ---------- offers ----------
  function createOffer(patch) {
    var o = Object.assign({
      id: uid('o'), name: '', company: '', job: '', location: '',
      status: 'draft',
      inputs: emptyInputs(),
      improvement: emptyImprovement(),
      createdAt: now(), updatedAt: now(),
      sharedAt: null, snapshot: null
    }, patch || {});
    db.offers.unshift(o);
    save();
    return o;
  }
  function getOffer(id) { return db.offers.find(function (o) { return o.id === id; }) || null; }
  function updateOffer(id, patch) {
    var o = getOffer(id);
    if (!o) return null;
    delete patch.id; delete patch.createdAt; delete patch.snapshot;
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
    copy.sharedAt = null; copy.snapshot = null;
    copy.createdAt = now(); copy.updatedAt = now();
    db.offers.unshift(copy);
    save();
    return copy;
  }
  function removeOffer(id) {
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
    if (o.status === 'ready') o.status = 'shared';
    o.updatedAt = now();
    save();
    return o.snapshot;
  }

  function listOffers(filter) {
    filter = filter || {};
    var arr = db.offers.slice();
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
    var total = db.offers.length;
    var drafts = db.offers.filter(function (o) { return o.status === 'draft'; }).length;
    var archived = db.offers.filter(function (o) { return o.status === 'archived'; }).length;
    // Sum of "workers affected" per offer. Multiple offers may cover the same
    // people — this is a sum across offers, not a headcount.
    var coveredPositions = db.offers.reduce(function (a, o) { return o.status === 'archived' ? a : a + workersOf(o); }, 0);
    var recent = db.offers.slice().sort(function (a, b) { return (b.updatedAt || '').localeCompare(a.updatedAt || ''); })[0] || null;
    return { total: total, drafts: drafts, archived: archived, coveredPositions: coveredPositions, recent: recent };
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
      createdAt: now(), updatedAt: now()
    };
    db.templates.unshift(t);
    save();
    return t;
  }
  function listTemplates() { return db.templates.slice(); }
  function getTemplate(id) { return db.templates.find(function (t) { return t.id === id; }) || null; }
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
  function getCompare() { return db.compare.slice(0, 3); }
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
    emptyInputs: emptyInputs, emptyImprovement: emptyImprovement,
    createOffer: createOffer, getOffer: getOffer, updateOffer: updateOffer,
    updateOfferDeep: updateOfferDeep, duplicateOffer: duplicateOffer, removeOffer: removeOffer,
    captureSnapshot: captureSnapshot, listOffers: listOffers, workersOf: workersOf, stats: stats,
    createTemplate: createTemplate, listTemplates: listTemplates, getTemplate: getTemplate,
    updateTemplate: updateTemplate, removeTemplate: removeTemplate, offerFromTemplate: offerFromTemplate,
    getCompare: getCompare, toggleCompare: toggleCompare, clearCompare: clearCompare,
    SEED_FLAG_VERSION: SEED_FLAG_VERSION
  };
}));
