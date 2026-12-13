// Mirai — DEMONSTRATION seed data. Clearly fictional, manufacturing-flavored.
// Seeded once on first run; "Reset demo" restores. No real companies or salaries.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiSeed = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SEED_V = 5;
  function t(iso) { return iso; }

  function sample() {
    var offers = [
      {
        id: 'demo-line-toyota', name: 'Line operators — Toyota City Plant',
        company: 'Nagoya Precision Parts Co.', job: 'Line operator', location: 'Toyota City, Aichi',
        orgId: 'org-nagoya',
        status: 'ready',
        inputs: { base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000', taxesN: '10500', insuranceN: '25900', housing: '42000', utilities: '9500', transport: '8000' },
        improvement: {
          budget: '25000', workers: '12', replacementCost: '900000',
          salary: { enabled: true, max: '15000' },
          housing: { enabled: true, max: '12000', mode: 'reimb' },
          transport: { enabled: true, max: '8000', mode: 'reimb' },
          oncostPct: '15', marginalPct: '18',
          selected: null
        },
        details: { employmentType: 'fullTime', contractPeriod: '', workHours: '168', overtimeHours: '20', fixedOvertimeAllowance: '', bonus: '', companyHousing: false, housingDeduction: '', transportAllowanceActual: '', effectiveDate: '2027-01-05', contact: '' },
        createdAt: t('2026-12-04T02:10:00.000Z'), updatedAt: t('2026-12-11T07:40:00.000Z'),
        sharedAt: null, snapshot: null
      },
      {
        id: 'demo-qc-kiyosu', name: 'Quality inspectors — Kiyosu Plant',
        company: 'Nagoya Precision Parts Co.', job: 'Quality inspector', location: 'Kiyosu, Aichi',
        orgId: 'org-nagoya',
        status: 'draft',
        inputs: { base: '210000', overtime: '16000', taxesW: '15000', insuranceW: '32000', taxesN: '', insuranceN: '', housing: '58000', utilities: '12000', transport: '6000' },
        improvement: {
          budget: '', workers: '3', replacementCost: '',
          salary: { enabled: true, max: '20000' },
          housing: { enabled: true, max: '15000', mode: 'reimb' },
          transport: { enabled: true, max: '6000', mode: 'reimb' },
          oncostPct: '15', marginalPct: '', selected: null
        },
        createdAt: t('2026-12-09T01:25:00.000Z'), updatedAt: t('2026-12-10T05:05:00.000Z'),
        sharedAt: null, snapshot: null
      },
      {
        id: 'demo-forklift-nagakute', name: 'Forklift operators — Nagakute DC',
        company: 'Nagoya Precision Parts Co.', job: 'Forklift operator', location: 'Nagakute, Aichi',
        orgId: 'org-nagoya',
        status: 'shared',
        inputs: { base: '178000', overtime: '24000', taxesW: '11500', insuranceW: '28000', taxesN: '', insuranceN: '', housing: '45000', utilities: '9000', transport: '7500' },
        improvement: {
          budget: '20000', workers: '6', replacementCost: '900000',
          salary: { enabled: false, max: '10000' },
          housing: { enabled: true, max: '10000', mode: 'reimb' },
          transport: { enabled: true, max: '7500', mode: 'reimb' },
          oncostPct: '15', marginalPct: '18',
          selected: { salary: 0, housing: 10000, transport: 7500, source: 'manual' }
        },
        createdAt: t('2026-11-27T02:00:00.000Z'), updatedAt: t('2026-12-06T08:20:00.000Z'),
        sharedAt: t('2026-12-06T08:20:00.000Z'),
        snapshot: {
          capturedAt: t('2026-12-06T08:20:00.000Z'),
          name: 'Forklift operators — Nagakute DC',
          company: 'Mikawa Metal Works Co.', job: 'Forklift operator', location: 'Nagakute, Aichi',
          inputs: { base: '178000', overtime: '24000', taxesW: '11500', insuranceW: '28000', taxesN: '', insuranceN: '', housing: '45000', utilities: '9000', transport: '7500' },
          selected: { salary: 0, housing: 10000, transport: 7500, source: 'manual' },
          calcCtx: { housingMode: 'reimb', transportMode: 'reimb', oncostPct: '15', marginalPct: '18' },
          status: 'ready'
        }
      },
      {
        id: 'demo-weld-ichinomiya', name: 'Welding crew — Ichinomiya Works',
        company: 'Nagoya Precision Parts Co.', job: 'Welder', location: 'Ichinomiya, Aichi',
        orgId: 'org-nagoya',
        status: 'draft',
        inputs: { base: '180000', overtime: '68000', taxesW: '', insuranceW: '', taxesN: '', insuranceN: '', housing: '62000', utilities: '', transport: '9500' },
        improvement: {
          budget: '', workers: '9', replacementCost: '',
          salary: { enabled: true, max: '18000' },
          housing: { enabled: true, max: '12000', mode: 'reimb' },
          transport: { enabled: true, max: '9000', mode: 'reimb' },
          oncostPct: '', marginalPct: '18', selected: null
        },
        createdAt: t('2026-12-08T02:00:00.000Z'), updatedAt: t('2026-12-12T06:30:00.000Z'),
        sharedAt: null, snapshot: null
      },
      {
        id: 'demo-packaging-2025', name: 'Packaging crew — Kasugai Plant (FY2025)',
        company: 'Nagoya Precision Parts Co.', job: 'Packaging staff', location: 'Kasugai, Aichi',
        orgId: 'org-nagoya',
        status: 'archived',
        inputs: { base: '168000', overtime: '18000', taxesW: '9500', insuranceW: '25000', taxesN: '', insuranceN: '', housing: '38000', utilities: '8000', transport: '7000' },
        improvement: {
          budget: '', workers: '8', replacementCost: '',
          salary: { enabled: true, max: '' },
          housing: { enabled: true, max: '', mode: 'reimb' },
          transport: { enabled: true, max: '', mode: 'reimb' },
          oncostPct: '', marginalPct: '', selected: null
        },
        createdAt: t('2026-04-14T02:00:00.000Z'), updatedAt: t('2026-08-30T06:00:00.000Z'),
        sharedAt: null, snapshot: null
      }
    ];

    var hiddenOwari = [
      {
        id: 'demo-owari-1', name: 'Assembly crew — Gifu Works',
        company: 'Owari Fabrication Co.', job: 'Assembly worker', location: 'Gifu City, Gifu',
        orgId: 'org-owari', status: 'ready',
        inputs: { base: '190000', overtime: '22000', taxesW: '12500', insuranceW: '30000', taxesN: '', insuranceN: '', housing: '48000', utilities: '10000', transport: '7000' },
        improvement: { budget: '15000', workers: '5', replacementCost: '', salary: { enabled: true, max: '10000' }, housing: { enabled: true, max: '8000', mode: 'reimb' }, transport: { enabled: true, max: '7000', mode: 'reimb' }, oncostPct: '15', marginalPct: '18', selected: null },
        details: { employmentType: '', contractPeriod: '', workHours: '', overtimeHours: '', fixedOvertimeAllowance: '', bonus: '', companyHousing: false, housingDeduction: '', transportAllowanceActual: '', effectiveDate: '', contact: '' },
        scenarios: [], favorite: false,
        createdAt: t('2026-12-05T02:00:00.000Z'), updatedAt: t('2026-12-05T02:00:00.000Z'), sharedAt: null, snapshot: null
      }
    ];

    var templates = [{
      id: 'demo-tpl-line', name: 'Manufacturing — operator base',
      company: '', job: 'Line operator', location: '',
      inputs: { base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000', taxesN: '', insuranceN: '', housing: '42000', utilities: '9500', transport: '8000' },
      improvement: {
        budget: '', workers: '1', replacementCost: '',
        salary: { enabled: true, max: '15000' },
        housing: { enabled: true, max: '12000', mode: 'reimb' },
        transport: { enabled: true, max: '8000', mode: 'reimb' },
        oncostPct: '15', marginalPct: '18', selected: null
      },
      createdAt: t('2026-12-04T03:00:00.000Z'), updatedAt: t('2026-12-04T03:00:00.000Z')
    }];

    return { offers: offers.concat(hiddenOwari), templates: templates, compare: [], seededV: SEED_V };
  }

  // Demo reset only ever replaces demo-* entries. Offers and templates the
  // user created themselves are never touched by seeding or "Reset demo".
  function seed(store, force) {
    var db = store.raw();
    if (!force && db.seededV === SEED_V) return false;
    var s = sample();
    function isDemo(x) { return String(x.id).indexOf('demo-') === 0; }
    db.offers = db.offers.filter(function (o) { return !isDemo(o); }).concat(s.offers);
    db.templates = db.templates.filter(function (t) { return !isDemo(t); }).concat(s.templates);
    db.compare = (db.compare || []).filter(function (id) { return db.offers.some(function (o) { return o.id === id; }); });
    db.seededV = s.seededV;
    store.save();
    return true;
  }

  return { seed: seed, SEED_V: SEED_V };
}));
