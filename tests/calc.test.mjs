// Mirai v3 — unit tests: calc engine, store layer, i18n consistency, seed.
// Run: node tests/calc.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// localStorage shim for Node
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k), clear: () => mem.clear()
};

const require = createRequire(import.meta.url);
const C = require('../assets/js/calc.js');
const S = require('../assets/js/store.js');
const SEED = require('../assets/js/seed.js');

let passed = 0, failed = 0;
const ok = (cond, name) => { cond ? passed++ : (failed++, console.error('FAIL: ' + name)); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ---------- parsing ----------
ok(C.parseField('').provided === false, 'blank is missing');
ok(C.parseField('0').provided === true, 'typed zero provided');
ok(C.parseField('-5').invalid === true, 'negative invalid');
ok(C.parseField('185,000').value === 185000, 'commas parsed');

const full = C.parseInputs({
  base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000',
  taxesN: '10500', insuranceN: '25900', housing: '42000', utilities: '9500', transport: '8000'
});
const noN = C.parseInputs({
  base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000',
  taxesN: '', insuranceN: '', housing: '42000', utilities: '9500', transport: '8000'
});

// ---------- scenarios: separate estimates, fallback labeled ----------
const scFull = C.scenarios(full);
ok(scFull.withOT.deductions === 41000, 'W deductions as entered');
ok(scFull.withoutOT.deductions === 36400, 'N uses separate estimates (10,500+25,900)');
ok(scFull.withoutOT.dedNote === null, 'no fallback note when separate provided');
const scSame = C.scenarios(noN);
ok(scSame.withoutOT.deductions === 41000, 'blank N falls back to same as W');
ok(scSame.withoutOT.dedNote === 'same-as-wot', 'fallback is labeled');
ok(scSame.withoutOT.gross === 185000 && scSame.withOT.gross === 213000, 'guaranteed base vs OT split');
ok(scFull.withoutOT.remaining === 185000 - 36400 - 59500, 'no-OT remaining exact');

// NOT proportional: changing OT does not rescale N deductions
const noOT = C.parseInputs({ base: '185000', overtime: '', taxesW: '12000', insuranceW: '29000', taxesN: '', insuranceN: '', housing: '42000', utilities: '9500', transport: '8000' });
ok(C.scenarios(noOT).withoutOT.deductions === 41000, 'no proportional scaling');

// ---------- marginal rate ----------
ok(near(C.marginalRate(full, { marginalPct: C.parseField('18') }).rate, 0.18), 'entered marginal wins');
ok(near(C.marginalRate(full, { marginalPct: C.parseField('') }).rate, 41000 / 213000), 'falls back to effective, labeled');

// ---------- support outcomes: reimbursement vs allowance ----------
const reimb = C.supportOutcome('reimb', 15000, 42000, 0.18);
ok(reimb.net === 15000 && reimb.mode === 'reimb', 'reimbursement face within cap');
const reimbCap = C.supportOutcome('reimb', 50000, 42000, 0.18);
ok(reimbCap.net === 42000 && reimbCap.overCap === 8000, 'reimbursement cannot exceed expense');
const allow = C.supportOutcome('allow', 15000, 42000, 0.18);
ok(near(allow.net, 15000 * 0.82) && near(allow.taxPart, 15000 * 0.18), 'allowance taxed at marginal');

// ---------- applyArrangement ----------
const imp = { housing: { mode: 'reimb' }, transport: { mode: 'reimb' }, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') };
const arr = { salary: 4000, housing: 12000, transport: 8000 };
const res = C.applyArrangement(full, arr, imp);
ok(near(res.workerGain.fromSalary, 4000 * 0.82), 'raise net at 18% marginal');
ok(res.workerGain.fromHousing === 12000 && res.workerGain.fromTransport === 8000, 'reimbursements full net');
ok(near(res.employerCost.employerContribution, 600), 'employer contribution separate');
ok(res.employerCost.perMonth === 4000 * 1.15 + 20000, 'employer monthly exact');
// row integrity: proposed remaining = scenario remaining + worker gain
ok(near(res.proposed.withoutOT.remaining, scFull.withoutOT.remaining + res.workerGain.perMonth), 'no double counting: proposed = base scenario + gain');

const impA = { housing: { mode: 'allow' }, transport: { mode: 'reimb' }, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') };
const resA = C.applyArrangement(full, arr, impA);
ok(near(resA.workerGain.fromHousing, 12000 * 0.82), 'allowance net at marginal');
ok(near(resA.workerGain.supportTax, 12000 * 0.18), 'tax only on allowance, not reimbursement');

// ---------- optimizer: three distinct named options ----------
const avail = { salary: { enabled: true, max: 15000 }, housing: { enabled: true, max: 12000, mode: 'reimb' }, transport: { enabled: true, max: 8000, mode: 'reimb' } };
const optz = C.optimize(full, 25000, avail, { oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
ok(optz.options.length >= 2, 'distinct arrangements generated: ' + optz.options.length);
ok(optz.options.every(o => o.employer.perMonth <= 25000 + 1e-9), 'every option within budget');
ok(optz.options.every(o => o.housing <= 12000), 'improvement maxima respected');
ok(optz.options.some(o => o.name === 'maxBenefit'), 'max-benefit option present');
ok(optz.options.some(o => o.name === 'salaryFocused' || o.name === 'balanced'), 'distinct class present');
ok(optz.rankable === true && optz.options[0].best === true, 'best flagged when fully specified');
// reimbursement caps bind at expenses even if maxima set higher
const availHigh = { salary: { enabled: false, max: 0 }, housing: { enabled: true, max: 99000, mode: 'reimb' }, transport: { enabled: false, max: 0 } };
const optzCap = C.optimize(full, 90000, availHigh, { oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
ok(optzCap.options[0].housing <= 42000, 'reimbursement capped at recorded expense');
// ranking withheld when marginal unknown with raises enabled
const optzNoMarg = C.optimize(full, 25000, avail, { oncostPct: C.parseField('15'), marginalPct: C.parseField('') });
ok(optzNoMarg.rankable === false && !optzNoMarg.options[0].best, 'no best claim without marginal rate when raises enabled');
ok(optzNoMarg.options.length > 0, 'options still generated without ranking');
const optzDet = C.optimize(full, 25000, avail, { oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
ok(JSON.stringify(optzDet.options.map(o => [o.salary, o.housing, o.transport])) === JSON.stringify(optz.options.map(o => [o.salary, o.housing, o.transport])), 'optimizer deterministic');
// ---------- optimizer v2: housing class, benchmark, binds, efficiency ----------
const availH = { salary: { enabled: true, max: 2000 }, housing: { enabled: true, max: 12000, mode: 'reimb' }, transport: { enabled: true, max: 8000, mode: 'reimb' } };
const optzH = C.optimize(full, 25000, availH, { oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
ok(optzH.options.some(o => o.name === 'housingFocused'), 'housing-focused class generated when distinct');
ok(optzH.options.find(o => o.name === 'housingFocused').salary === 0, 'housing-focused uses no raise');
const ben = optz.benchmark;
ok(ben && ben.name === 'salaryFocused' && ben.housing === 0 && ben.transport === 0, 'salary-only benchmark exposed');
const mb = optz.options.find(o => o.name === 'maxBenefit');
ok(mb.gain > ben.gain, 'max-benefit beats salary-only benchmark');
ok(mb.binds.includes('budget'), 'binding constraint reported: budget: ' + mb.binds.join(','));
ok(mb.binds.includes('housing') && mb.binds.includes('transport'), 'expense caps reported as binding');
ok(Math.abs(mb.efficiency - mb.gain / mb.cost) < 1e-9, 'efficiency = gain / cost');
ok(optz.levers.housing.expense === 42000, 'lever info exposes the recorded expense cap');
// efficiency helper: zero-cost is null, not infinite
ok(C.efficiency(1000, 2000) === 0.5, 'efficiency helper basic');
ok(C.efficiency(500, 0) === null, 'zero-cost efficiency is null (undefined, not infinite)');
ok(C.efficiency(0, 500) === 0, 'zero-gain efficiency is 0');

// ---------- frontier ----------
const fr = C.frontier(full, avail, { oncostPct: C.parseField('15'), marginalPct: C.parseField('18') }, [5000, 10000, 25000]);
ok(fr.length === 3, 'frontier returns one row per budget point');
ok(fr.every(p => p.optimized >= p.salaryOnly - 1e-9), 'optimized never worse than salary-only');
ok(fr[2].diff > 0, 'optimized beats salary-only at 25k budget: diff ' + fr[2].diff);
ok(Math.abs(fr[2].salaryOnly - (15000 * (1 - 0.18))) < 1e-6, 'salary-only at 25k = 15000 raise net of marginal rate');
ok(fr.every(p => isFinite(p.diff) && isFinite(p.optimizedCost)), 'frontier values finite');

// ---------- sensitivity ----------
const sen = C.sensitivity(full, { salary: 10000, housing: 0, transport: 0 }, { housing: {}, transport: {}, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') }, 5);
ok(sen.points.length === 3 && Math.abs(sen.points[1].rate - 0.18) < 1e-9, 'sensitivity around entered rate');
ok(sen.points[0].workerGainMo > sen.points[2].workerGainMo, 'lower deduction rate -> higher worker gain');
ok(Math.abs(sen.points[1].workerGainMo - 10000 * 0.82) < 1e-6, 'base point uses entered rate');
const senFallback = C.sensitivity(full, { salary: 10000, housing: 0, transport: 0 }, { housing: {}, transport: {}, oncostPct: C.parseField('15'), marginalPct: C.parseField('') }, 5);
ok(Math.abs(senFallback.baseRate - C.effectiveRateW(full)) < 1e-9 && senFallback.baseSource === 'effective', 'sensitivity falls back to effective rate when marginal unset');

// ---------- precision ----------
const optFine = C.optimize(full, 7300, { salary: { enabled: true, max: 7300 }, housing: { enabled: false, max: 0 }, transport: { enabled: false, max: 0 } }, { oncostPct: C.parseField('0'), marginalPct: C.parseField('10') }, { precision: 100 });
ok(optFine.options[0].salary === 7300, 'fine precision reaches 100-yen steps');
ok(optFine.step === 100, 'step reflects precision');
const optCoarse = C.optimize(full, 7300, { salary: { enabled: true, max: 7300 }, housing: { enabled: false, max: 0 }, transport: { enabled: false, max: 0 } }, { oncostPct: C.parseField('0'), marginalPct: C.parseField('10') });
ok(optCoarse.options[0].salary === 7000, 'default precision uses 1,000-yen steps');

// ---------- negative remaining income displays accurately ----------
const poor = C.parseInputs({ base: '150000', overtime: '', taxesW: '9000', insuranceW: '22000', taxesN: '', insuranceN: '', housing: '130000', utilities: '12000', transport: '8000' });
const scPoor = C.scenarios(poor);
ok(scPoor.withoutOT.remaining === 119000 - 150000, 'negative remaining computed, not clamped: ' + scPoor.withoutOT.remaining);
ok(scPoor.withoutOT.remaining === -31000, 'deficit value exact (-31,000)');
const poorArr = C.applyArrangement(poor, { salary: 0, housing: 20000, transport: 0 }, { housing: { mode: 'reimb' }, transport: { mode: 'reimb' }, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
ok(poorArr.proposed.withoutOT.remaining === -11000, 'proposed deficit still exact after support (-11,000)');

// ---------- retention ----------
ok(C.retention(24600 * 12 * 12, '900000').avoid === 4, 'avoided departures = ceil(annual/replacement)');
ok(!C.retention(24600 * 12 * 12, '').computable, 'unknown replacement -> not computable');
ok(!C.retention(0, '900000').computable, 'zero additional cost -> not computable');

// ---------- validation ----------
const vOk = C.validate(full, '12');
ok(vOk.ok && vOk.errors.length === 0, 'valid offer passes');
const vBad1 = C.validate(C.parseInputs({ base: '' }), '1');
ok(vBad1.errors.some(e => e.field === 'base' && e.code === 'required'), 'base required');
const vBad2 = C.validate(C.parseInputs({ base: '15000000' }), '1');
ok(vBad2.errors.some(e => e.field === 'base' && e.code === 'too-large'), 'unrealistically large base rejected');
const vBad3 = C.validate(C.parseInputs({ base: '185000', overtime: '-1' }), '1');
ok(vBad3.errors.some(e => e.field === 'overtime' && e.code === 'invalid'), 'negative rejected');
const vBad4 = C.validate(full, '0.5');
ok(vBad4.errors.some(e => e.field === 'workers'), 'worker count must be integer >= 1');
const vWarn = C.validate(C.parseInputs({ base: '185000', overtime: '200000', taxesW: '12000', insuranceW: '29000', taxesN: '', insuranceN: '', housing: '42000', utilities: '9500', transport: '8000' }), '1');
ok(vWarn.warnings.some(w => w.code === 'ot-exceeds-base'), 'unrealistic OT warns');

console.log('calc+validation: ' + passed + ' passed, ' + failed + ' failed');

// ---------- store layer ----------
mem.clear();
const db = require('../assets/js/store.js'); // fresh require anyway (same instance is fine after clear)

// seed
mem.clear();
const S2 = require('../assets/js/store.js');
const seeded = SEED.seed(S2, false);
ok(seeded === true && S2.raw().offers.length === 6, 'demo seeds 5 own-org offers + 1 hidden other-org offer');
ok(S2.listOffers({}).length === 5, 'active org sees only its own 5 offers (org isolation)');
ok(S2.getOffer('demo-owari-1') === null, 'other organization record is invisible to reads');
ok(SEED.seed(S2, false) === false, 'seeding is idempotent');
ok(S2.raw().templates.length === 1, 'demo template seeded');

// offer CRUD
const o1 = S2.createOffer({ name: 'Test Offer', company: 'X Co' });
ok(S2.getOffer(o1.id).name === 'Test Offer', 'create + get');
S2.updateOfferDeep(o1.id, o => { o.inputs.base = '200000'; });
ok(S2.getOffer(o1.id).inputs.base === '200000', 'deep update persists');

// persistence across "reload"
const json = mem.get('mirai.emp.db.v5');
ok(json && json.includes('Test Offer'), 'localStorage contains the offer');
delete require.cache[require.resolve('../assets/js/store.js')];
const S3 = require('../assets/js/store.js');
ok(S3.getOffer(o1.id) !== null, 'data survives module reload (persisted)');
// ---------- Mirai Insights: aggregation-only + small-group hiding ----------
{
  delete require.cache[require.resolve('../assets/js/insights.js')];
  localStorage.clear();
  const I = require('../assets/js/insights.js');
  const sv = I.createSurvey({ month: '2026-11', title: 'T', questions: [{ key: 'rent-clear', type: 'yesno', text: 'q.rent' }, { key: 'housing-ok', type: 'scale', text: 'q.housing' }] });
  ok(I.visibleResults(sv.id).hidden === true, 'zero responses hidden');
  I.answer(sv.id, [{ key: 'rent-clear', choice: 'yes' }, { key: 'housing-ok', choice: '4' }]);
  I.answer(sv.id, [{ key: 'rent-clear', choice: 'no' }, { key: 'housing-ok', choice: '5' }]);
  ok(I.visibleResults(sv.id).hidden === true, 'below minimum group stays hidden');
  ok(I.visibleResults(sv.id).total === 2, 'respondent count tracked');
  const keys = Object.keys(I.raw());
  ok(JSON.stringify(I.raw().results).indexOf('user') < 0 && JSON.stringify(I.raw().results).indexOf('id-') < 0, 'no identity fields anywhere in the results store');
  for (let n = 0; n < 3; n++) I.answer(sv.id, [{ key: 'rent-clear', choice: 'yes' }, { key: 'housing-ok', choice: '4' }]);
  const vis = I.visibleResults(sv.id);
  ok(vis.hidden === false && vis.total === 5, 'results unlock exactly at the minimum group size');
  const rent = vis.questions.find(q => q.key === 'rent-clear');
  ok(rent.counts.yes === 4 && rent.counts.no === 1, 'aggregate counts correct');
  I.answer(sv.id, [{ key: 'rent-clear', choice: 'maybe' }]);
  ok(I.visibleResults(sv.id).questions.find(q => q.key === 'rent-clear').counts.yes === 4, 'invalid choices rejected');
  // scenario persistence through storage round-trip
  delete require.cache[require.resolve('../assets/js/insights.js')];
  const I2 = require('../assets/js/insights.js');
  ok(I2.visibleResults(sv.id).total === 5, 'counts survive reload');
}

// ---------- strict numeric parsing ----------
ok(C.parseField('12ab').invalid === true, 'malformed "12ab" rejected');
ok(C.parseField('1e3').invalid === true, 'exponent notation "1e3" rejected');
ok(C.parseField('12.34.5').invalid === true, 'double decimal rejected');
ok(C.parseField('abc').invalid === true, 'non-numeric rejected');
ok(C.parseField('-50').invalid === true, 'negative rejected');
ok(C.parseField('12,000').provided && C.parseField('12,000').value === 12000, 'thousands separators still accepted');
ok(C.parseField('18.5').provided && C.parseField('18.5').value === 18.5, 'decimal accepted');

// ---------- proposed gross reconciliation: allowance vs reimbursement ----------
{
  const oA = C.parseInputs({ base: '180000', overtime: '20000', taxesW: '12000', insuranceW: '28000', taxesN: '', insuranceN: '', housing: '45000', utilities: '9000', transport: '7000' });
  const reimbRes = C.applyArrangement(oA, { salary: 8000, housing: 5000, transport: 3000 }, { housing: { mode: 'reimb' }, transport: { mode: 'reimb' }, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
  ok(reimbRes.proposed.withOT.gross === 180000 + 20000 + 8000, 'reimbursement-mode supports are NOT gross income');
  const allowRes = C.applyArrangement(oA, { salary: 8000, housing: 5000, transport: 3000 }, { housing: { mode: 'allow' }, transport: { mode: 'allow' }, oncostPct: C.parseField('15'), marginalPct: C.parseField('18') });
  ok(allowRes.proposed.withOT.gross === 180000 + 20000 + 8000 + 5000 + 3000, 'cash allowances ARE gross income');
  ok(allowRes.workerGain.supportTax > 0, 'cash allowances taxed at the marginal rate');
  ok(reimbRes.workerGain.supportTax === 0, 'reimbursements never taxed');
}

// ---------- optimizer: independent brute-force reference ----------
{
  const oR = C.parseInputs({ base: '100000', overtime: '', taxesW: '8000', insuranceW: '15000', taxesN: '', insuranceN: '', housing: '30000', utilities: '5000', transport: '4000' });
  const availR = { salary: { enabled: true, max: 6000 }, housing: { enabled: true, max: 4000, mode: 'reimb' }, transport: { enabled: true, max: 3000, mode: 'reimb' } };
  const advR = { oncostPct: C.parseField('10'), marginalPct: C.parseField('10') };
  const resR = C.optimize(oR, 8000, availR, advR);
  let ref = null;
  for (let sa = 0; sa <= 6000; sa += 1000)
    for (let h = 0; h <= 4000; h += 1000)
      for (let t = 0; t <= 3000; t += 1000) {
        const c2 = sa * 1.1 + h + t;
        if (c2 > 8000 + 1e-9 || (sa === 0 && h === 0 && t === 0)) continue;
        const g = sa * 0.9 + Math.min(h, 30000) + Math.min(t, 4000);
        if (!ref || g > ref.g) ref = { s: sa, h, t, g };
      }
  ok(ref && resR.options.length > 0, 'reference computed');
  ok(resR.options[0].salary === ref.s && resR.options[0].housing === ref.h && resR.options[0].transport === ref.t, 'optimizer matches independent brute-force reference');
}

// ---------- advisory plausibility rules ----------
{
  const H = require('../assets/js/health.js');
  const mk = (extra) => Object.assign({ inputs: { base: '150000', overtime: '', taxesW: '12000', insuranceW: '29000', taxesN: '', insuranceN: '', housing: '', utilities: '', transport: '' }, improvement: { budget: '', workers: '1', salary: { enabled: true, max: '' }, housing: { enabled: true, max: '', mode: 'reimb' }, transport: { enabled: true, max: '', mode: 'reimb' }, oncostPct: '', marginalPct: '' }, details: { workHours: '' } }, extra || {});
  ok(H.check(mk(), {}).findings.some(f => f.id === 'minwage-low'), 'below-floor monthly salary flagged');
  ok(!H.check(mk({}), {}).findings.some(f => f.id === 'ot-hourly-low'), 'no spurious OT warning when values are sane or absent');
  const sane = mk({}); sane.inputs.base = '190000';
  ok(!H.check(sane, {}).findings.some(f => f.id === 'minwage-low'), '190,000/mo clears the default floor');
  const badOT = mk({}); badOT.inputs.base = '190000'; badOT.inputs.overtime = '10000'; badOT.details = { overtimeHours: '20' };
  ok(H.check(badOT, {}).findings.some(f => f.id === 'ot-hourly-low'), 'implausibly low OT hourly rate flagged');
  ok(!H.check(mk(), { thresholds: { otShare: 25, housingShare: 60, transportAbs: 10000, hourlyFloor: 500 } }).findings.some(f => f.id === 'minwage-low'), 'custom floor 500 clears 150,000/mo');
}

// ---------- legacy improvement shapes are deep-restored ----------
{
  localStorage.clear();
  delete require.cache[require.resolve('../assets/js/store.js')];
  mem.set('mirai.emp.db.v5', JSON.stringify({ offers: [{ id: 'leg-1', name: 'L', status: 'draft', inputs: {}, improvement: { budget: '20000', workers: '2' } }], templates: [], compare: [] }));
  const SL = require('../assets/js/store.js');
  const lo = SL.getOffer('leg-1');
  ok(lo.improvement.housing.mode === 'reimb' && lo.improvement.salary.enabled === true && typeof lo.improvement.transport.max === 'string', 'legacy improvement gains full lever shape');
  ok(lo.improvement.budget === '20000', 'legacy values preserved');
}

// ---------- storage failures are explicit ----------
{
  const realSet = localStorage.setItem;
  localStorage.setItem = function () { throw new Error('quota'); };
  delete require.cache[require.resolve('../assets/js/store.js')];
  const SF = require('../assets/js/store.js');
  SF.createOffer({ name: 'Will fail to persist' });
  ok(SF.storageOk() === false, 'storage failure is recorded explicitly');
  ok(SF.raw().offers.length >= 1, 'in-memory work is preserved despite the write failure');
  localStorage.setItem = realSet;
  delete require.cache[require.resolve('../assets/js/store.js')];
  const SG = require('../assets/js/store.js');
  ok(SG.storageOk() === true, 'storage recovers when writes succeed again');
}

// ---------- unauthorized cross-organization operations ----------
{
  localStorage.clear();
  delete require.cache[require.resolve('../assets/js/store.js')];
  const SO = require('../assets/js/store.js');
  const mine = SO.createOffer({ name: 'Mine' });
  SO.setActiveOrg('org-other');
  const theirs = SO.createOffer({ name: 'Theirs' });
  ok(SO.getOffer(mine.id) === null, 'cross-org read denied');
  ok(SO.removeOffer(mine.id) === false, 'cross-org delete denied');
  ok(SO.updateOffer(mine.id, { name: 'hijacked' }) === null, 'cross-org update denied');
  ok(SO.updateOffer(theirs.id, { orgId: 'org-nagoya' }).orgId === 'org-other', 'update cannot transfer record ownership');
  ok(SO.exportData().includes('Theirs') && !SO.exportData().includes('Mine'), 'export contains only the active organization');
  SO.setActiveOrg('org-nagoya');
  ok(SO.getOffer(theirs.id) === null && SO.getOffer(mine.id) !== null, 'switching back restores own view only');
}

// ---------- duplicate import detection ----------
{
  localStorage.clear();
  delete require.cache[require.resolve('../assets/js/wstore.js')];
  const WI = require('../assets/js/wstore.js');
  const SNAP2 = require('../assets/js/snap.js'); const snap2 = SNAP2.buildOfferSnapshot({ name: 'S', company: 'C', job: 'J', location: 'L', status: 'ready', inputs: { base: '185000', overtime: '', taxesW: '', insuranceW: '', taxesN: '', insuranceN: '', housing: '', utilities: '', transport: '' }, details: {}, improvement: { selected: null } }, null);
  WI.importSnapshot(snap2);
  const dup = WI.importSnapshot(snap2);
  ok(dup.ok && dup.duplicate === true, 'importing the same snapshot twice is detected');
  ok(WI.listOffers({}).length === 1, 'duplicate import does not create another copy');
}

// ---------- worker platform: store, calc glue, snapshot format ----------
const WS = require('../assets/js/wstore.js');
const WC = require('../assets/js/wcalc.js');
const SNAP = require('../assets/js/snap.js');
{

  localStorage.clear();
  const w = WS.createOffer({ name: 'Mine', inputs: { base: '185000', overtime: '28000', taxesW: '12000', insuranceW: '29000', taxesN: '10500', insuranceN: '25900', housing: '42000', utilities: '9500', transport: '8000' } });
  WS.updateOfferDeep(w.id, d => { d.expenses.food = '35000'; });
  const pe = WC.personalExpenses(WS.getOffer(w.id));
  ok(pe.personalSum === 35000, 'personal expenses count non-overlapping only');
  WS.updateOfferDeep(w.id, d => { d.expenses.housing = { amount: '44000', employerProvided: true }; d.expenses.remittance = '30000'; });
  const pe2 = WC.personalExpenses(WS.getOffer(w.id));
  ok(pe2.excludedSum === 42000, 'employer-provided housing excluded from personal sum (¥42,000 offer, not the edited ¥44,000)');
  ok(pe2.personalSum === 35000 + 30000, 'no double counting of employer-covered housing');
  const is = WC.incomeSummary(WS.getOffer(w.id), {});
  ok(is.remainingN === 89100 - 65000, 'worker income after expenses matches engine math');
  ok(is.saveMonthly === is.remainingN, 'savings never subtracts remittance twice');
  const gs = WC.goalsSummary(WS.getOffer(w.id), { monthlySave: '20000', relocationCost: '480000' });
  const reloc = gs.goals.find(g => g.id === 'relocation');
  ok(reloc && reloc.months === Math.ceil(480000 / is.saveMonthly), 'relocation months = ceil(cost / monthly savings)');
  // snapshot import keeps original; worker edits live in a separate copy
  const snap = SNAP.buildOfferSnapshot({ name: 'A', company: 'X Co', job: 'Op', location: 'L', status: 'ready', inputs: w.inputs, details: {}, improvement: { selected: { salary: 3000, housing: 0, transport: 0 }, housing: { mode: 'reimb' }, transport: { mode: 'reimb' }, oncostPct: '15', marginalPct: '18', budget: '25000', workers: '9', replacementCost: '900000', scenarios: [{ id: 'x' }] } }, null);
  ok(!('budget' in snap.offer) && !('oncostPct' in snap.offer) && !('workers' in snap.offer) && !('scenarios' in snap.offer), 'snapshot never carries employer-private fields');
  ok(snap.offer.selected.salary === 3000, 'worker-facing improvement amounts are included');
  const parsed = SNAP.parseSnapshot(JSON.stringify(snap));
  ok(parsed.ok, 'snapshot round-trips');
  const imp = WS.importSnapshot(snap);
  ok(imp.ok && imp.offer.original.inputs.base === '185000', 'imported offer keeps immutable original');
  WS.updateOfferDeep(imp.offer.id, d => { d.inputs.base = '90000'; });
  ok(WS.getOffer(imp.offer.id).inputs.base === '90000', 'worker copy editable');
  WS.revertToOriginal(imp.offer.id);
  ok(WS.getOffer(imp.offer.id).inputs.base === '185000', 'revert restores untouched employer original');
  ok(WS.getOffer(imp.offer.id).original.inputs.base === '185000', 'original itself never mutated by edits or reverts');
}

// legacy v3 databases migrate forward instead of vanishing
(function () {
  mem.clear();
  const legacy = { offers: [{ id: 'old-1', name: 'Old', company: '', job: '', location: '', status: 'draft', inputs: {}, improvement: S.emptyImprovement(), createdAt: 'x', updatedAt: 'x', sharedAt: null, snapshot: null }], templates: [], compare: [], seededV: 3 };
  mem.set('mirai.db.v3', JSON.stringify(legacy));
  delete require.cache[require.resolve('../assets/js/store.js')];
  const S4 = require('../assets/js/store.js');
  ok(S4.getOffer('old-1') !== null, 'v3 offer migrates to v4');
  ok(Array.isArray(S4.getOffer('old-1').scenarios), 'migrated offer gains scenarios array');
  ok(S4.getOffer('old-1').status === 'draft', 'migration preserves status');
  // malformed stored data is sanitized instead of crashing
  mem.clear();
  mem.set('mirai.emp.db.v5', '{broken json');
  delete require.cache[require.resolve('../assets/js/store.js')];
  const S5 = require('../assets/js/store.js');
  ok(Array.isArray(S5.listOffers({})), 'malformed db falls back to empty');
  mem.clear();
  mem.set('mirai.emp.db.v5', JSON.stringify({ offers: [null, { id: 7 }, { id: 'fine', name: 5, status: 'weird' }] }));
  delete require.cache[require.resolve('../assets/js/store.js')];
  const S6 = require('../assets/js/store.js');
  ok(S6.listOffers({}).length === 1 && S6.getOffer('fine').status === 'draft', 'sanitizer drops corrupt entries and normalizes');
})();

// duplicate
const dup = S3.duplicateOffer(o1.id);
ok(dup && dup.id !== o1.id && dup.status === 'draft', 'duplicate resets to draft');
ok(dup.inputs.base === '200000', 'duplicate copies inputs');

// snapshot immutability
S3.updateOfferDeep(o1.id, o => { o.improvement.selected = { salary: 5000, housing: 12000, transport: 0 }; o.status = 'ready'; });
const snap = S3.captureSnapshot(o1.id);
ok(snap.selected.salary === 5000 && snap.status === 'shared' || snap.status === 'ready', 'snapshot captured');
S3.updateOfferDeep(o1.id, o => { o.improvement.selected.salary = 99000; o.inputs.base = '111'; });
const snapAfter = S3.getOffer(o1.id).snapshot;
ok(snapAfter.selected.salary === 5000, 'share snapshot immutable after later edits');
ok(snapAfter.inputs.base === '200000', 'snapshot inputs frozen');
ok(S3.getOffer(o1.id).status === 'shared', 'ready offer becomes shared after capture');

// compare max 3
['a','b','c','d'].forEach(id => S3.createOffer({ name: 'cmp-' + id }));
S3.clearCompare();
S3.raw().offers.filter(o => o.name.startsWith('cmp-')).forEach(o => S3.toggleCompare(o.id));
ok(S3.getCompare().length === 3, 'compare selection capped at 3');

// stats only from real data
const st = S3.stats();
ok(st.total === S3.listOffers({}).length, 'total matches org-scoped store list');
ok(typeof st.coveredPositions === 'number', 'covered positions computed');

// templates
const o1Fresh = S3.getOffer(o1.id); // S3 deserialized its own copy; the original reference is stale
const t1 = S3.createTemplate(o1Fresh, 'Tpl A');
ok(S3.listTemplates().some(t => t.id === t1.id), 'template created from offer');
S3.updateTemplate(t1.id, { name: 'Tpl B' });
ok(S3.getTemplate(t1.id).name === 'Tpl B', 'template renamed');
const fromTpl = S3.offerFromTemplate(t1.id);
ok(fromTpl && fromTpl.inputs.base === '111', 'offer from template carries values');

// ---------- i18n consistency ----------
{
  const src = readFileSync(new URL('../assets/js/i18n.js', import.meta.url), 'utf8');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(src + '\nthis.I18N = I18N;', sandbox);
  const I18N = sandbox.I18N;
  const enKeys = Object.keys(I18N.en).sort();
  for (const l of ['ja', 'id']) {
    ok(JSON.stringify(Object.keys(I18N[l]).sort()) === JSON.stringify(enKeys), l + ' key set == en');
    Object.keys(I18N[l]).forEach(k => ok(typeof I18N[l][k] === 'string' && I18N[l][k].length > 0, l + '.' + k + ' non-empty'));
  }
  ok(!enKeys.some(k => k.indexOf('.') > 0 && !I18N.en[k]), 'no broken keys');
}

console.log((passed) + ' passed, ' + (failed) + ' failed (total)');
process.exit(failed ? 1 : 0);
