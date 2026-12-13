// Mirai Workers demo data (clearly fictional). Reset only replaces wdemo-* entries.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.MiraiWorkerSeed = factory(); }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SEED_V = 1;
  function sample() {
    var offers = [
      {
        id: 'wdemo-toyota', name: 'Nagoya Precision Parts — Line operator',
        company: 'Nagoya Precision Parts Co.', job: 'Line operator', location: 'Toyota City, Aichi',
        source: 'snapshot-import', status: 'checking', favorite: true,
        original: null,
        inputs: { base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000', taxesN: '10500', insuranceN: '25900', housing: '42000', utilities: '9500', transport: '8000' },
        details: { employmentType: 'fullTime', contractPeriod: '', workHours: '168', overtimeHours: '20', fixedOvertimeAllowance: '', bonus: '', companyHousing: '', housingDeduction: '', transportAllowanceActual: '', effectiveDate: '2027-04-01', contact: '' },
        expenses: { housing: { amount: '42000', employerProvided: true }, utilities: { amount: '9500', employerProvided: true }, transport: { amount: '8000', employerProvided: true }, food: '35000', mobile: '3500', healthcare: '4000', personal: '8000', remittance: '30000', debt: '', other: '' },
        snapshotSelected: { salary: 4000, housing: 12000, transport: 8000 },
        snapshotModes: { housing: 'reimb', transport: 'reimb' },
        notes: '', createdAt: '2026-12-10T02:00:00.000Z', updatedAt: '2026-12-12T08:00:00.000Z'
      },
      {
        id: 'wdemo-kanto', name: 'Kanto Logistics Center — Picker/packer',
        company: 'Kanto Logistics Center Co.', job: 'Picker / packer', location: 'Kazo, Saitama',
        source: 'manual', status: 'checking', favorite: false,
        original: null,
        inputs: { base: '192000', overtime: '46000', taxesW: '13500', insuranceW: '31000', taxesN: '', insuranceN: '', housing: '55000', utilities: '10000', transport: '11000' },
        details: { employmentType: 'contract', contractPeriod: '1 year', workHours: '', overtimeHours: '32', fixedOvertimeAllowance: '', bonus: '', companyHousing: '', housingDeduction: '', transportAllowanceActual: '', effectiveDate: '', contact: '' },
        expenses: { housing: { amount: '55000', employerProvided: true }, utilities: { amount: '10000', employerProvided: true }, transport: { amount: '11000', employerProvided: false }, food: '38000', mobile: '3500', healthcare: '4000', personal: '9000', remittance: '30000', debt: '', other: '' },
        notes: 'Higher overtime estimate - check how stable it is',
        createdAt: '2026-12-11T02:00:00.000Z', updatedAt: '2026-12-11T09:00:00.000Z'
      }
    ];
    var profiles = [{
      id: 'wdemo-prof-dorm', name: 'Shared dorm (basic)',
      items: { housing: { amount: '42000', employerProvided: true }, utilities: { amount: '9500', employerProvided: true }, transport: { amount: '8000', employerProvided: true }, food: '35000', mobile: '3500', healthcare: '4000', personal: '8000', remittance: '30000', debt: '', other: '' },
      createdAt: '2026-12-10T02:00:00.000Z', updatedAt: '2026-12-10T02:00:00.000Z'
    }];
    var goals = { monthlySave: '30000', annualSave: '360000', emergencyFund: '500000', remittanceMonthly: '30000', relocationCost: '480000', otherGoal: '', otherGoalName: '' };
    var priorities = { guaranteedSalary: 5, housingSupport: 4, transportSupport: 2, workHours: 3, overtimeIndependence: 5, savingsPotential: 4, remittanceCapacity: 5, contractStability: 4 };
    var questions = {
      'wdemo-kanto': [{ id: 'wdemo-q1', text: 'How many hours of overtime per month is the ¥46,000 estimate based on, and how many were worked on average last year?', source: 'generated', createdAt: '2026-12-11T09:00:00.000Z', answered: false, edited: false }]
    };
    return { offers: offers, profiles: profiles, goals: goals, priorities: priorities, questions: questions, requests: {}, compare: [], seededV: SEED_V, schemaV: 1 };
  }
  function seed(store, force) {
    var db = store.raw();
    if (!force && db.seededV === SEED_V) return false;
    var s = sample();
    function isDemo(x) { return String(x.id).indexOf('wdemo-') === 0; }
    db.offers = db.offers.filter(function (o) { return !isDemo(o); }).concat(s.offers);
    db.profiles = db.profiles.filter(function (p) { return !isDemo(p); }).concat(s.profiles);
    db.goals = s.goals; db.priorities = s.priorities;
    Object.keys(s.questions).forEach(function (oid) {
      db.questions[oid] = (db.questions[oid] || []).filter(function (q) { return !isDemo(q); }).concat(s.questions[oid]);
    });
    db.seededV = SEED_V;
    store.save();
    return true;
  }
  return { seed: seed, SEED_V: SEED_V };
}));