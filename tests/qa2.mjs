// Mirai visual-QA screenshot capture - every page, desktop + mobile, EN/JA.
// Usage: node tests/qa2.mjs   (server must run on :8317, Chrome required)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://127.0.0.1:8317';
mkdirSync('tmp/shots', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); }
    };
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
}
async function ev(cdp, fn) {
  const src = '(' + (typeof fn === 'function' ? fn.toString() : fn) + ')()';
  const r = await cdp.send('Runtime.evaluate', { expression: src, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}

const chrome = spawn(CHROME, ['--headless=new', '--disable-application-cache', '--disk-cache-size=1', '--remote-debugging-port=9226', '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let tab = null;
for (let i = 0; i < 20; i++) { try { tab = await (await fetch('http://127.0.0.1:9226/json/new?about:blank', { method: 'PUT' })).json(); break; } catch (e) { await sleep(500); } }
if (!tab) { console.log('no chrome'); chrome.kill(); process.exit(1); }
const cdp = new CDP(tab.webSocketDebuggerUrl);
await cdp.connect();
await cdp.send('Page.enable'); await cdp.send('Runtime.enable');

async function shot(f) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync('tmp/shots/' + f, Buffer.from(r.data, 'base64'));
  console.log('saved', f);
}
async function nav(url, wait = 1150) {
  await cdp.send('Page.navigate', { url });
  await sleep(wait);
}

try {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await nav(BASE + '/index.html');
  await ev(cdp, () => { localStorage.clear(); location.reload(); });
  await sleep(1300);
  await nav(BASE + '/index.html');
  await shot('qa-landing.png');
  await nav(BASE + '/pages/dashboard.html');
  await shot('qa-dashboard.png');
  await nav(BASE + '/pages/offers.html');
  await shot('qa-offers.png');
  await nav(BASE + '/pages/compare.html');
  await ev(cdp, () => { const c = [...document.querySelectorAll('.xpick-chip')]; if (c[0]) c[0].click(); });
  await sleep(400);
  await ev(cdp, () => { const c = [...document.querySelectorAll('.xpick-chip')]; if (c[1]) c[1].click(); });
  await sleep(400);
  await shot('qa-compare.png');
  await nav(BASE + '/pages/templates.html');
  await shot('qa-templates.png');
  await nav(BASE + '/pages/app.html?id=demo-line-toyota');
  await shot('qa-edit-step1.png');
  await ev(cdp, () => document.getElementById('btnNext').click());
  await sleep(500);
  await shot('qa-edit-step2.png');
  await ev(cdp, () => document.querySelector('[data-sel=\'0\']').click());
  await sleep(400);
  await ev(cdp, () => document.getElementById('btnNext').click());
  await sleep(500);
  await shot('qa-edit-step3.png');
  await nav(BASE + '/pages/share.html?id=demo-line-toyota');
  await shot('qa-worker.png');
  await ev(cdp, () => document.querySelector('[data-sumlang=\'ja\']').click());
  await sleep(400);
  await shot('qa-worker-ja.png');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 1, mobile: false });
  await ev(cdp, () => { document.getElementById('wPdf').click(); return 1; });
  await sleep(600);
  await cdp.send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(500);
  await shot('qa-a4print.png');
  await cdp.send('Emulation.setEmulatedMedia', { media: '' });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await nav(BASE + '/pages/dashboard.html');
  await shot('qa-mobile-dashboard.png');
  await nav(BASE + '/pages/app.html?id=demo-line-toyota');
  await shot('qa-mobile-editor.png');
  await nav(BASE + '/pages/share.html?id=demo-forklift-nagakute');
  await shot('qa-mobile-worker.png');
} finally {
  try { cdp.ws.close(); } catch (e) {}
  try { chrome.kill(); } catch (e) {}
}
console.log('done');
