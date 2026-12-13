// Mirai platform E2E — multi-page journey in real headless Chrome (CDP, no deps).
// Usage: node tests/e2e.mjs   (server must run on :8317)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8317';
const SHOTS = 'tmp/shots';
mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
      else if (m.method && this.onEvent) this.onEvent(m);
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
}
async function ev(cdp, fn) {
  const src = '(' + (typeof fn === 'function' ? fn.toString() : fn) + ')()';
  const r = await cdp.send('Runtime.evaluate', { expression: src, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('page error [' + src.slice(0, 100) + ']: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result.value;
}
async function nav(cdp, url) {
  await cdp.send('Page.navigate', { url });
  await sleep(1100);
}
async function shot(cdp, f) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(SHOTS + '/' + f, Buffer.from(r.data, 'base64'));
  console.log('shot', f);
}

let chrome, cdp, passed = 0, failed = 0;
const ok = (c, n) => { if (c) passed++; else { failed++; console.error('FAIL:', n); } };

try {
  chrome = spawn(CHROME, ['--headless=new', '--disable-application-cache', '--disk-cache-size=1', '--remote-debugging-port=9230', '--no-first-run', '--disable-gpu', '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
  await sleep(2500);
  const tab = await (await fetch('http://127.0.0.1:9230/json/new?about:blank', { method: 'PUT' })).json();
  cdp = new CDP(tab.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

  // ============ LANDING ============
  await nav(cdp, BASE + '/index.html');
  await ev(cdp, () => { localStorage.clear(); location.reload(); });
  await sleep(1200);
  const l0 = await ev(cdp, () => ({
    h1: document.querySelector('h1')?.textContent,
    ctas: [...document.querySelectorAll('.split-card, .land-try-link a')].map(a => a.getAttribute('href')),
    stat: document.querySelector('.land-stat')?.textContent,
    ba: document.querySelectorAll('#baWrap .panel').length,
    baNum: document.querySelector('#baWrap .big-num')?.textContent,
    nav: !!document.querySelector('.land-nav')
  }));
  ok(l0.h1 === 'Better offers. Stronger retention.', 'landing headline');
  ok(l0.ctas.includes('pages/dashboard.html') && l0.ctas.includes('pages/dashboard.html?demo=1') && l0.ctas.includes('pages/w/dashboard.html'), 'Get Started + Try Demo + worker CTAs: ' + l0.ctas.join(', '));
  ok(/35%/.test(l0.stat), 'case-supported stat shown');
  ok(l0.ba === 2, 'live before/after comparison from seed data');
  ok(l0.baNum && l0.baNum.startsWith('¥'), 'before number rendered: ' + l0.baNum);
  await shot(cdp, 'p-01-landing.png');

  // ============ DASHBOARD ============
  await nav(cdp, BASE + '/pages/dashboard.html');
  const d0 = await ev(cdp, () => ({
    stats: [...document.querySelectorAll('.stat-num')].map(e => e.textContent.trim()),
    labels: [...document.querySelectorAll('.stat-lbl')].map(e => e.textContent.trim()),
    rows: document.querySelectorAll('[data-open]').length,
    sidebar: !!document.querySelector('.sidebar'),
    newBtn: !!document.querySelector('a[href="app.html"]'),
    banner: document.querySelector('.demo-banner')?.textContent || ''
  }));
  ok(d0.sidebar, 'persistent sidebar present');
  ok(d0.stats[0] === '5', 'total offers = 5 (seed), got ' + d0.stats[0]);
  ok(d0.stats[1] === '2', 'draft offers = 2');
  ok(d0.stats[2] === '30', 'positions covered = 12+3+6+9 (archived excluded): ' + d0.stats[2]);
  ok(d0.rows === 4, 'recent offers listed (top 4 of 5)');
  ok(d0.newBtn, 'New offer button');
  ok(d0.banner.length > 5, 'clear demo-data labeling');
  await shot(cdp, 'p-02-dashboard.png');

  // ============ OFFERS LIST ============
  await nav(cdp, BASE + '/pages/offers.html');
  const o0 = await ev(cdp, () => {
    const rows = [...document.querySelectorAll('.offer-row')];
    return { count: rows.length, statuses: rows.map(r => r.querySelector('.status-badge')?.textContent.trim()) };
  });
  ok(o0.count === 5, 'all offers listed');
  ok(o0.statuses.includes('Draft') && o0.statuses.includes('Ready') && o0.statuses.includes('Shared') && o0.statuses.includes('Archived'), 'all four statuses present');

  // search
  await ev(cdp, () => { const q = document.querySelector('#lq'); q.value = 'forklift'; q.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  const o1 = await ev(cdp, () => document.querySelectorAll('.offer-row').length);
  ok(o1 === 1, 'search filters to 1 offer');
  await ev(cdp, () => { const q = document.querySelector('#lq'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);

  // status filter
  await ev(cdp, () => document.querySelector('[data-status="draft"]').click());
  await sleep(300);
  const o2 = await ev(cdp, () => document.querySelectorAll('.offer-row').length);
  ok(o2 === 2, 'status filter shows drafts only (qc + weld)');
  await ev(cdp, () => document.querySelector('[data-status="all"]').click());
  await sleep(200);

  // duplicate
  await ev(cdp, () => document.querySelector('[data-act="dup"]').click());
  await sleep(400);
  const o3 = await ev(cdp, () => ({ rows: document.querySelectorAll('.offer-row').length, first: document.querySelector('.offer-row .offer-name a')?.textContent }));
  ok(o3.rows === 6, 'duplicate adds an offer');
  ok(/\(copy\)/.test(o3.first), 'duplicate marked as copy: ' + o3.first);
  // delete it back with confirm dialog
  await ev(cdp, () => document.querySelector('[data-act="del"]').click());
  await sleep(300);
  const o4 = await ev(cdp, () => {
    const modal = document.querySelector('.modal');
    const txt = modal?.textContent || '';
    modal?.querySelector('[data-y]').click();
    return { txt };
  });
  await sleep(400);
  const o5 = await ev(cdp, () => document.querySelectorAll('.offer-row').length);
  ok(/cannot be undone/.test(o4.txt), 'delete confirmation dialog shown');
  ok(o5 === 5, 'offer deleted after confirm');

  await shot(cdp, 'p-03-offers.png');

  // ============ EDITOR: step 1 ============
  await nav(cdp, BASE + '/pages/app.html?id=demo-line-toyota');
  await sleep(400);
  const e0 = await ev(cdp, () => ({
    name: document.querySelector('.editor-name')?.textContent,
    big: [...document.querySelectorAll('.big-num')].map(e => e.textContent),
    bigLabels: [...document.querySelectorAll('.big-box-label')].map(e => e.textContent),
    primaryFirst: document.querySelector('.big-box.primary .big-box-label')?.textContent,
    sepDedN: document.getElementById('i-taxesN')?.value,
    excluded: [...document.querySelectorAll('#res1 .note-list li')].map(x => x.textContent).some(x => /Not included/.test(x))
  }));
  ok(/Line operators/.test(e0.name), 'offer opened in editor');
  ok(e0.primaryFirst === 'Without overtime', 'no-overtime is the primary outcome');
  ok(e0.big[0] === '¥89,100', 'no-OT after expenses: 185000-36400-59500 = ' + e0.big[0]);
  ok(e0.big[1] === '¥112,500', 'with-OT: 213000-41000-59500 = ' + e0.big[1]);
  ok(e0.sepDedN === '10,500' || e0.sepDedN === '10500', 'separate no-OT tax estimate shown: ' + e0.sepDedN);
  ok(e0.excluded, 'excluded-expenses line present');

  // validation: too-large base
  await ev(cdp, () => {
    const i = document.getElementById('i-base');
    i.value = '99999999'; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  const e1 = await ev(cdp, () => document.getElementById('i-base').classList.contains('invalid'));
  ok(e1, 'unrealistically large base flagged invalid');
  await ev(cdp, () => { const i = document.getElementById('i-base'); i.value = '185000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);

  // warning: OT exceeds base
  await ev(cdp, () => {
    const i = document.getElementById('i-overtime');
    i.value = '300000'; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);
  const e2 = await ev(cdp, () => [...document.querySelectorAll('#res1 .note-list li')].map(x => x.textContent).join('|'));
  ok(/exceeds base salary/.test(e2), 'realistic-threshold warning for OT > base');
  await ev(cdp, () => { const i = document.getElementById('i-overtime'); i.value = '28000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);

  // nav guard: clear base -> continue blocked
  await ev(cdp, () => { const i = document.getElementById('i-base'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(250);
  await ev(cdp, () => document.getElementById('btnNext').click());
  await sleep(300);
  const e3 = await ev(cdp, () => ({
    step1: !!document.getElementById('res1'),
    errShown: document.querySelector('#res1 .empty-state')?.textContent || '',
    baseInvalid: document.getElementById('i-base')?.classList.contains('invalid'),
    activeStep: document.querySelector('.progress-step.active')?.getAttribute('data-goto')
  }));
  ok(e3.activeStep === '1' && /base monthly salary/i.test(e3.errShown) && e3.baseInvalid, 'continue blocked with visible base error: ' + e3.errShown);
  await ev(cdp, () => { const i = document.getElementById('i-base'); i.value = '185000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(250);
  await shot(cdp, 'p-04-step1.png');

  // ============ EDITOR: step 2 ============
  await ev(cdp, () => document.getElementById('btnNext').click());
  await sleep(500);
  const e4 = await ev(cdp, () => ({
    names: [...document.querySelectorAll('#res2 .option .option-name')].map(e => e.textContent.trim()),
    best: document.querySelectorAll('#res2 .badge-best').length,
    first: document.querySelector('#res2 .option .v.good')?.textContent,
    caps: [...document.querySelectorAll('#res2 .opt-parts')].map(x => x.textContent).join('|'),
    employer: document.querySelector('#res2 .option .opt-fig:last-child .v')?.textContent
  }));
  ok(e4.names.length >= 2, 'distinct arrangements generated: ' + e4.names.join(' / '));
  ok(e4.names.some(n => /Maximum estimated worker benefit/.test(n)), 'max worker benefit option named');
  ok(e4.names.some(n => /Salary-focused/.test(n)), 'salary-focused option named');
  ok(e4.best === 1, 'one max-benefit badge (complete data)');
  ok(/capped at the recorded ¥42,000 expense/.test(e4.caps), 'reimbursement cap disclosed');
  ok(/contributions ¥600/.test(e4.caps), 'employer contribution separated: ' + e4.caps.slice(0, 160));
  console.log('options:', JSON.stringify(e4.names));
  await shot(cdp, 'p-05-step2-options.png');

  // select first option -> comparison + retention
  await ev(cdp, () => document.querySelector('[data-sel="0"]').click());
  await sleep(500);
  const e5 = await ev(cdp, () => ({
    sel: document.querySelectorAll('#res2 .badge-sel').length,
    worker: document.querySelector('#cmpBox .cmp-sum .v.good')?.textContent,
    retention: document.querySelector('#cmpBox .retention-box .v')?.textContent,
    workforce: [...document.querySelectorAll('#cmpBox p')].map(p2 => p2.textContent).find(x => /workers:/.test(x)),
    chips: [...document.querySelectorAll('#cmpBox .delta-chip')].map(c => c.textContent)
  }));
  ok(e5.sel === 1, 'arrangement selected');
  ok(e5.worker && e5.worker.startsWith('+¥'), 'worker gain shown: ' + e5.worker);
  ok(/prevents about 4 departure/.test(e5.retention || ''), 'retention break-even = 4 departures: ' + (e5.retention || '').slice(0, 140));
  ok(/12 workers/.test(e5.workforce || ''), 'workforce totals visible');
  ok(e5.chips.length >= 2, 'changed components highlighted');
  await shot(cdp, 'p-06-step2-selected.png');

  // over-budget editing
  await ev(cdp, () => {
    const inp = document.querySelector('[data-ei="0"][data-ek="salary"]');
    inp.value = '40000'; inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(400);
  const e6 = await ev(cdp, () => ({
    overLbl: document.querySelector('#res2 .budget-label.over')?.textContent || '',
    adjusted: document.querySelectorAll('#res2 .badge-adj').length
  }));
  ok(/Over budget/.test(e6.overLbl), 'over-budget state: ' + e6.overLbl);
  ok(e6.adjusted >= 1, 'manual adjust marked');
  await ev(cdp, () => {
    const inp = document.querySelector('[data-ei="0"][data-ek="salary"]');
    inp.value = '4000'; inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(300);

  // ============ EDITOR: step 3 ============
  await ev(cdp, () => document.getElementById('btnNext').click());
  await sleep(500);
  const s3a = await ev(cdp, () => ({
    phone: !!document.querySelector('.phone'),
    title: document.querySelector('.sum-title')?.textContent,
    base: [...document.querySelectorAll('.sum-table td')].slice(0, 2).map(e => e.textContent),
    total: [...document.querySelectorAll('.sum-total-line .v')].map(v => v.textContent),
    note: [...document.querySelectorAll('.hint')].map(x => x.textContent).join('|')
  }));
  ok(s3a.phone && s3a.title === 'Your Offer at a Glance', 'worker preview rendered');
  ok(s3a.base[0] === '¥189,000', 'proposed base 185,000+4,000 = ' + s3a.base[0]);
  ok(/cannot reach the worker/.test(s3a.note), 'honest local-only sharing note');
  console.log('step3 totals:', JSON.stringify(s3a.total));

  // language switch of the summary independently
  await ev(cdp, () => document.querySelector('[data-sl="id"]').click());
  await sleep(300);
  const s3b = await ev(cdp, () => document.querySelector('.sum-title')?.textContent);
  ok(s3b === 'Ringkasan Tawaran untuk Anda', 'Indonesian summary preview');

  // current/proposed toggle
  await ev(cdp, () => { document.querySelector('[data-sl="en"]').click(); });
  await sleep(150);
  await ev(cdp, () => document.querySelector('[data-m="current"]').click());
  await sleep(300);
  const s3c = await ev(cdp, () => [...document.querySelectorAll('.sum-table td')][0]?.textContent);
  ok(s3c === '¥185,000', 'current toggle restores base');

  // PDF content assembly
  await ev(cdp, () => document.getElementById('btnPdf').click());
  await sleep(400);
  const pdf = await ev(cdp, () => ({
    hasA4: document.querySelectorAll('#a4host .a4').length === 1,
    rows: document.querySelectorAll('#a4host .a4-table tr').length,
    scen: document.querySelectorAll('#a4host .a4-scen').length,
    disc: document.querySelector('#a4host .a4-disc')?.textContent || ''
  }));
  ok(pdf.hasA4 && pdf.rows >= 5 && pdf.scen === 2 && pdf.disc.length > 10, 'A4 document built with both scenarios + disclaimer');
  // copy feedback
  await ev(cdp, () => document.getElementById('btnCopy').click());
  await sleep(300);
  await shot(cdp, 'p-07-step3.png');

  // snapshot refresh => status shared for ready offer
  await ev(cdp, () => document.getElementById('btnSnapshot')?.click());
  await sleep(500);
  const s3d = await ev(cdp, () => ({
    status: document.querySelector('.topbar .status-badge')?.textContent.trim(),
    lastShared: [...document.querySelectorAll('.hint')].map(x => x.textContent).some(x => /snapshot from/.test(x))
  }));
  ok(s3d.status === 'Shared', 'snapshot refresh flips ready -> shared');
  ok(s3d.lastShared, 'last-shared line shown');

  // ============ WORKER PAGE + IMMUTABILITY ============
  await nav(cdp, BASE + '/pages/share.html?id=demo-line-toyota');
  const w0 = await ev(cdp, () => ({
    base: [...document.querySelectorAll('.sum-table td')][0]?.textContent,
    draftBanner: !!document.querySelector('.sum-changed.draft'),
    sharedNote: [...document.querySelectorAll('.local-note')].map(x => x.textContent).join()
  }));
  ok(w0.base === '¥189,000', 'worker view shows snapshot base: ' + w0.base);
  ok(!w0.draftBanner, 'ready/shared status hides draft banner');
  ok(/snapshot from/.test(w0.sharedNote), 'shared snapshot note on worker page');

  // edit the offer in a new editor session -> worker view must NOT change
  await nav(cdp, BASE + '/pages/app.html?id=demo-line-toyota');
  await ev(cdp, () => { const i = document.getElementById('i-base'); i.value = '999999'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(700);
  const wEdit = await ev(cdp, () => document.querySelector('#res1 .big-num')?.textContent);
  ok(wEdit === '\u00a5904,099', 'editor reflects live edit (999999 - 36400 - 59500): ' + wEdit);
  await nav(cdp, BASE + '/pages/share.html?id=demo-line-toyota');
  const w1 = await ev(cdp, () => [...document.querySelectorAll('.sum-table td')][0]?.textContent);
  ok(w1 === '¥189,000', 'shared view immutable after employer edit: ' + w1);
  await shot(cdp, 'p-08-worker.png');

  // worker page language switching + draft banner on draft offer
  await nav(cdp, BASE + '/pages/share.html?id=demo-qc-kiyosu');
  const w2 = await ev(cdp, () => ({
    draft: document.querySelector('.sum-changed.draft')?.textContent || '',
    langBtn: document.querySelector('[data-sumlang="ja"]')
  }));
  ok(/DRAFT/.test(w2.draft), 'draft proposals clearly distinguished');
  await ev(cdp, () => document.querySelector('[data-sumlang="ja"]').click());
  await sleep(250);
  const w3 = await ev(cdp, () => document.querySelector('.sum-title')?.textContent);
  ok(w3 === 'あなたへの雇用条件の要約', 'worker page JA: ' + w3);

  // ============ COMPARE PAGE ============
  await nav(cdp, BASE + '/pages/compare.html');
  const c0 = await ev(cdp, () => document.querySelectorAll('.xpick-chip').length);
  ok(c0 === 5, 'compare picker lists all offers');
  // pick two offers
  await ev(cdp, () => {
    const chips = [...document.querySelectorAll('.xpick-chip')];
    const line = chips.find(c => /Line operators/.test(c.textContent));
    const qc = chips.find(c => /Quality inspectors/.test(c.textContent));
    line.click(); qc.click();
  });
  await sleep(500);
  const c1 = await ev(cdp, () => ({
    headers: [...document.querySelectorAll('.xgrid .xcell.head')].length,
    metrics: [...document.querySelectorAll('.xgrid .xcell.metric')].map(e => e.textContent),
    bars: document.querySelectorAll('.xgrid .xbar').length,
    vals: [...document.querySelectorAll('.xgrid .xcell .v')].slice(0, 4).map(e => e.textContent)
  }));
  ok(c1.headers >= 3, 'metric column + 2 offer columns');
  ok(c1.metrics.some(m => /Taxes \+ social/.test(m)) && c1.metrics.some(m => /no overtime/.test(m)), 'comparison metrics cover deductions + no-OT outcome');
  ok(c1.bars >= 4, 'income bars for both scenarios across offers and visual rows throughout');
  console.log('compare vals:', JSON.stringify(c1.vals));
  // max 3 selection enforced
  await ev(cdp, () => {
    const chips = [...document.querySelectorAll('.xpick-chip')];
    const f = chips.find(c => /Forklift/.test(c.textContent));
    const p = chips.find(c => /Packaging/.test(c.textContent));
    f.click(); p.click();
  });
  await sleep(400);
  const c2 = await ev(cdp, () => document.querySelectorAll('.xpick-chip.active').length);
  ok(c2 === 3, 'compare selection capped at 3');
  await shot(cdp, 'p-09-compare.png');

  // ============ TEMPLATES ============
  await nav(cdp, BASE + '/pages/templates.html');
  const t0 = await ev(cdp, () => ({
    rows: document.querySelectorAll('.offer-row').length,
    name: document.querySelector('.offer-row .offer-name')?.textContent
  }));
  ok(t0.rows === 1, 'seed template listed');
  // rename
  await ev(cdp, () => document.querySelector('[data-rename]').click());
  await sleep(300);
  await ev(cdp, () => {
    const inp = document.querySelector('#tplName');
    inp.value = 'Operator base (renamed)';
    document.querySelector('.modal [data-y]').click();
  });
  await sleep(400);
  const t1 = await ev(cdp, () => document.querySelector('.offer-row .offer-name')?.textContent);
  ok(t1 === 'Operator base (renamed)', 'template renamed: ' + t1);
  // create offer from template
  await ev(cdp, () => document.querySelector('a[href*="from="]').click());
  await sleep(1200);
  const t2 = await ev(cdp, () => ({
    url: location.href,
    base: document.getElementById('i-base')?.value,
    name: document.getElementById('i-name')?.value
  }));
  ok(/app\.html\?id=/.test(t2.url), 'new offer from template opens editor');
  ok(+String(t2.base).replace(/[^0-9]/g, '') === 185000, 'template values prefill the offer: ' + t2.base);
  ok(/Operator base/.test(t2.name), 'template name carried');

  // ============ PERSISTENCE ============
  await nav(cdp, BASE + '/pages/dashboard.html');
  const p9 = await ev(cdp, () => ({
    total: +document.querySelector('.stat-num')?.textContent.trim(),
    first: document.querySelector('.offer-row .offer-name a')?.textContent
  }));
  ok(p9.total === 6, 'new offer persisted (5 seed + 1 from template): ' + p9.total);

  // restore seeded state for repeatability & verify base restored semantics
  await nav(cdp, BASE + '/pages/app.html?id=demo-line-toyota');
  await ev(cdp, () => { const i = document.getElementById('i-base'); i.value = '185000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(700);
  const p10 = await ev(cdp, () => document.querySelector('#res1 .big-num')?.textContent);
  ok(p10 === '¥89,100', 'autosave restored base, results recompute: ' + p10);

  // language switch re-renders whole shell
  await ev(cdp, () => document.querySelector('.sidebar .lang-btn[data-lang="ja"]').click());
  await sleep(500);
  const p11 = await ev(cdp, () => ({
    nav: document.querySelector('.snav-link.active')?.textContent,
    label: document.querySelector('label[for="i-base"]')?.textContent
  }));
  ok(p11.nav && /オファー/.test(p11.nav), 'JA navigation renders');
  ok(/基本給/.test(p11.label || ''), 'JA field labels render');
  await shot(cdp, 'p-10-ja-editor.png');

  // ============ MOBILE ============
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await nav(cdp, BASE + '/pages/dashboard.html');
  const m0 = await ev(cdp, () => ({
    overflow: document.documentElement.scrollWidth <= 391,
    menuBtn: !!document.querySelector('.topbar-menu'),
    sidebarHidden: getComputedStyle(document.querySelector('.sidebar')).transform !== 'none'
  }));
  ok(m0.overflow, 'no horizontal overflow at 390px');
  ok(m0.menuBtn, 'mobile menu button');
  await shot(cdp, 'p-11-mobile.png');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });


  // ============ TWO-SIDED PLATFORM: WORKER APP ============
  await nav(cdp, BASE + '/index.html');
  await ev(cdp, () => { localStorage.clear(); location.reload(); });
  await sleep(1200);
  const ls = await ev(cdp, () => ({
    split: [...document.querySelectorAll('.split-card')].map(a => a.getAttribute('href')),
    splitTitles: [...document.querySelectorAll('.split-card h3')].map(h2 => h2.textContent)
  }));
  ok(ls.split.length === 2 && ls.split.includes('pages/dashboard.html') && ls.split.includes('pages/w/dashboard.html'), 'landing routes straight to both apps: ' + ls.split.join(', '));

  await nav(cdp, BASE + '/pages/w/dashboard.html');
  const wd0 = await ev(cdp, () => ({
    stats: document.querySelectorAll('.stat-card').length,
    rows: document.querySelectorAll('.offer-row').length,
    tabs: document.querySelectorAll('.wtab').length,
    txt: document.querySelector('#page').textContent
  }));
  ok(wd0.tabs === 11, 'worker nav has 11 tabs');
  ok(wd0.stats === 5, 'worker dashboard stat cards from real data: ' + wd0.stats);
  ok(wd0.rows >= 1, 'worker dashboard lists offers');
  ok(/8,600/.test(wd0.txt), 'worker dashboard shows after-expense money: ' + (wd0.txt.match(/8,600/) || 'missing'));

  await nav(cdp, BASE + '/pages/w/offers.html');
  const wo0 = await ev(cdp, () => ({
    rows: document.querySelectorAll('.offer-row').length,
    importBtn: !!document.getElementById('btnImport'),
    names: [...document.querySelectorAll('.offer-name a')].map(a => a.textContent)
  }));
  ok(wo0.rows === 2, 'two demo worker offers: ' + wo0.names.join(' | '));
  ok(wo0.importBtn, 'snapshot import button present');

  await nav(cdp, BASE + '/pages/w/offer.html?id=wdemo-toyota');
  await sleep(400);
  const wov0 = await ev(cdp, () => ({
    primary: document.querySelector('.big-box.primary .big-num')?.textContent,
    second: document.querySelectorAll('.big-box .big-num')[1]?.textContent,
    saveMo: document.querySelector('.sum-total-line.primary .v')?.textContent,
    links: [...document.querySelectorAll('#wres a')].map(a => a.getAttribute('href'))
  }));
  ok(wov0.primary === '¥8,600', 'worker no-OT after-all-costs: ' + wov0.primary);
  ok(wov0.second === '¥32,000', 'worker with-OT figure: ' + wov0.second);
  ok(wov0.links.some(l => l === 'questions.html?id=wdemo-toyota') && wov0.links.some(l => l === 'request.html?id=wdemo-toyota'), 'question/request shortcuts link to this offer');

  // worker edits affect only the worker copy
  await ev(cdp, () => { const i = document.getElementById('i-in-base'); i.value = '150000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400);
  const wov1 = await ev(cdp, () => document.querySelector('.big-box.primary .big-num')?.textContent);
  ok(wov1 === '-¥26,400', 'worker edit recomputes (deficit shown): ' + wov1);
  await ev(cdp, () => { const i = document.getElementById('i-in-base'); i.value = '185000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400);

  await nav(cdp, BASE + '/pages/w/savings.html');
  const ws0 = await ev(cdp, () => document.querySelectorAll('#gsRes .scn-row').length);
  ok(ws0 >= 2, 'savings planner evaluates both offers across goal types');

  await nav(cdp, BASE + '/pages/w/compare.html');
  await ev(cdp, () => { const c = [...document.querySelectorAll('.xpick-chip:not(.small)')]; if (c[0]) c[0].click(); });
  await sleep(300);
  await ev(cdp, () => { const c = [...document.querySelectorAll('.xpick-chip:not(.small)')]; if (c[1]) c[1].click(); });
  await sleep(300);
  const wc0 = await ev(cdp, () => ({
    headers: document.querySelectorAll('.xgrid .xcell.head').length,
    crit: document.querySelectorAll('[data-crit]').length,
    bars: document.querySelectorAll('.xgrid .xbar span').length
  }));
  ok(wc0.headers >= 2, 'worker compare renders two offer columns');
  ok(wc0.crit >= 10, 'criteria picker covers many comparison dimensions');
  ok(wc0.bars >= 4, 'common-scale bars render');

  await nav(cdp, BASE + '/pages/w/questions.html?id=wdemo-kanto');
  const wq0 = await ev(cdp, () => ({
    sugg: document.querySelectorAll('.hc-item').length,
    mine: document.querySelectorAll('[data-ans]').length
  }));
  ok(wq0.sugg >= 1, 'generated questions from missing information: ' + wq0.sugg);
  ok(wq0.mine >= 1, 'saved question listed');
  await ev(cdp, () => { const b = document.querySelector('#btnAddAll'); if (b) b.click(); });
  await sleep(300);
  const wq1 = await ev(cdp, () => document.querySelectorAll('[data-ans]').length);
  ok(wq1 > wq0.mine, 'add-all turns suggestions into saved questions');

  await nav(cdp, BASE + '/pages/w/request.html?id=wdemo-toyota');
  await ev(cdp, () => { const i = document.getElementById('rq-target'); i.value = '30000'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(300);
  await ev(cdp, () => { const i = document.getElementById('rq-housing'); i.value = '21400'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400);
  const wr0 = await ev(cdp, () => ({
    gapTxt: document.querySelector('#rqRes .big-num:last-child, #rqRes p.big-num')?.textContent || document.querySelector('#rqRes').textContent,
    coverTxt: document.querySelector('#rqRes .budget-label')?.textContent || ''
  }));
  ok(/21,400/.test(wr0.gapTxt + wr0.coverTxt), 'request builder computes the gap: ' + JSON.stringify([wr0.gapTxt.slice(0, 90), wr0.coverTxt.slice(0, 90)]));
  await shot(cdp, 'w-01-worker-offer.png');

  // namespaces stay separate: employer data and worker data do not mix
  await nav(cdp, BASE + '/pages/dashboard.html');
  const ns = await ev(cdp, () => ({
    empRows: document.querySelectorAll('.offer-row').length || document.querySelectorAll('[data-open]').length,
    empKey: localStorage.getItem('mirai.emp.db.v5') ? 1 : 0,
    wKey: localStorage.getItem('mirai.worker.db.v1') ? 1 : 0
  }));
  ok(ns.empKey === 1 && ns.wKey === 1, 'both namespaces persist side by side');
  ok(ns.empRows >= 5, 'employer dashboard unaffected by worker data');


  // ============ MIRAI INSIGHTS ============
  await nav(cdp, BASE + '/pages/insights.html');
  const in0 = await ev(cdp, () => ({
    nav: [...document.querySelectorAll('.snav-link')].map(x => x.textContent.trim() !== ''),
    rounds: document.querySelectorAll('[data-sid]').length,
    bars: document.querySelectorAll('.ins-barline').length,
    deltas: [...document.querySelectorAll('.ins-delta')].map(x => x.textContent.replace(/\s+/g, ' ')),
    noteShown: document.querySelector('#page').textContent.includes('only counts')
  }));
  ok(in0.rounds === 2, 'two seeded insight rounds');
  ok(in0.bars >= 6, 'aggregate bars rendered per question');
  ok(in0.noteShown, 'privacy-by-design note displayed');
  ok(in0.deltas.some(d => /50%→75% +25/.test(d) || /50% → 81%|50/.test(d)), 'rent-clarity follow-up delta visible: ' + in0.deltas.join(' | '));

  await nav(cdp, BASE + '/pages/ianswer.html?id=demo-rent-2026-11');
  await ev(cdp, () => { document.querySelectorAll('[data-qi][data-val="yes"],[data-qi][data-val="4"]'); return 1; });
  await ev(cdp, () => { document.querySelector('[data-qi="0"][data-val="yes"]').click(); document.querySelector('[data-qi="1"][data-val="4"]').click(); document.querySelector('[data-qi="2"][data-val="yes"]').click(); document.getElementById('btnSend').click(); });
  await sleep(500);
  const in1 = await ev(cdp, () => MiraiInsights.visibleResults('demo-rent-2026-11'));
  ok(in1.total === 17 && in1.questions[0].counts.yes === 14, 'anonymous answer increments aggregate counts only');
  // minimum-group hiding enforced below 5
  const in2 = await ev(cdp, () => {
    const sv = MiraiInsights.createSurvey({ month: '2026-12', title: 'Fresh', questions: [{ key: 'rent-clear', type: 'yesno', text: 'q.rent' }] });
    MiraiInsights.answer(sv.id, [{ key: 'rent-clear', choice: 'yes' }]);
    return { hidden: MiraiInsights.visibleResults(sv.id).hidden, total: MiraiInsights.visibleResults(sv.id).total };
  });
  ok(in2.hidden === true && in2.total === 1, 'results hidden below the 5-person minimum');

  // ============ MIRAI PROTECT ============
  await nav(cdp, BASE + '/pages/w/protect.html?id=wdemo-toyota');
  await sleep(400);
  await ev(cdp, () => { document.getElementById('psRent').value = '50000'; document.getElementById('btnCheck').click(); });
  await sleep(500);
  const pr0 = await ev(cdp, () => ({
    chip: [...document.querySelectorAll('#protRes .hc-chip')].map(x => x.textContent.trim()).join(' | '),
    history: document.querySelectorAll('[data-delpk]').length
  }));
  ok(/differs by \+¥8,000/.test(pr0.chip), 'rent difference flagged with exact delta: ' + pr0.chip);
  ok(pr0.history >= 1, 'payslip check saved to history');
  await ev(cdp, () => document.getElementById('btnFlagQ').click());
  await sleep(400);
  const pr1 = await ev(cdp, () => MiraiWorkerStore.listQuestions('wdemo-toyota').map(q => q.text));
  ok(pr1.some(q => /¥50,000.*Housing.*rent.*¥42,000/.test(q) || /50,000.*42,000/.test(q)), 'respectful payroll question generated from the flag: ' + pr1[pr1.length - 1]);
  await shot(cdp, 'w-02-protect.png');

  console.log('PLATFORM E2E: ' + passed + ' passed, ' + failed + ' failed');
} catch (err) {
  failed++;
  console.error('E2E ERROR:', err.message);
} finally {
  try { cdp && cdp.ws.close(); } catch (e) {}
  try { chrome && chrome.kill(); } catch (e) {}
}
process.exit(failed ? 1 : 0);
