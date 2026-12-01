// Runs the real content script on a fake Google Photos page in headless Chrome. Needs Node 22+ and Chrome.
// Set CHROME to the browser's path if it isn't found.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/vision/content.css">
<style>body{margin:0;background:#131314;color:#eee;overflow:hidden}#wrap{position:fixed;inset:60px 0 0 0}#sc{position:absolute;inset:0;overflow-y:auto;scrollbar-width:none}#g{height:2500px}
#gs{position:absolute;right:0;top:0;bottom:0;width:40px}#side{position:fixed;left:0;bottom:0;width:220px;z-index:3;background:#222}</style>
<div id="side"><div>Storage</div><div style="height:14px;overflow:hidden"><div id="gbar" style="height:5px;background:#8ab4f8"></div></div><div><div>7.7 GB of 15 GB used</div></div></div>
<div id="wrap"><div id="sc"><div id="g"></div></div><div id="gs">google</div></div>
<script src="/tests/google.js"></script><script src="/vision/lib.js"></script><script src="/vision/content.js"></script>`;
const server = http.createServer((req, res) => {
  const file = req.url.match(/^\/(vision|tests)\/([\w.]+)$/);
  if (!file) { res.setHeader('content-type', 'text/html'); res.end(html); return; }
  res.setHeader('content-type', file[2].endsWith('.css') ? 'text/css' : 'text/javascript');
  res.end(fs.readFileSync(path.join(root, file[1], file[2])));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const chromePath = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
assert.ok(chromePath, 'Chrome not found: set CHROME to its path');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-test-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1400,900', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank']);

const errors = [];
let socket;
try {
  const port = await new Promise((resolve, reject) => {
    let text = '';
    chrome.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) resolve(m[1]); });
    chrome.on('exit', () => reject(new Error(`Chrome stopped: ${text}`)));
    setTimeout(() => reject(new Error(`Chrome did not start: ${text}`)), 20000);
  });
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === 'page');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    waiting.get(m.id)?.(m);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');

  // Runs a function in the page with helpers: q, all, section, go, until, wait.
  const helpers = `const q=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)],wait=(ms)=>new Promise(r=>setTimeout(r,ms)),
    until=async(f,what)=>{for(let i=0;i<200;i++){const v=f();if(v)return v;await wait(50)}throw new Error('timed out: '+(what??f))},
    section=()=>q('.pm-section:not([hidden])',q('#sc')),go=async(p)=>{history.pushState(0,'',p);await wait(700)};`;
  const run = async (f) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(async()=>{${helpers}return (${f})()})()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const open = async (where) => {
    await send('Page.navigate', { url: base + where });
    await run(() => until(() => document.readyState === 'complete' && window.fake));
  };
  const view = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    fs.writeFileSync(path.join(process.env.SHOTS, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
  };
  const test = async (name, f) => { await f(); console.log(`ok  ${name}`); };

  await view(1400, 900);
  await open('/u/0/');

  await test('timeline continues into older accounts with dates and no overlap', async () => {
    const r = await run(async () => {
      await until(() => section()?.textContent.includes('End of all selected accounts'));
      q('#sc').scrollTop = 2450;
      const grid = await until(() => all('.pm-days', section()).find((g) => g.children.length));
      const box = grid.getBoundingClientRect();
      return { months: all('h3', section()).length, days: all('h4', grid).length, spill: [...grid.children].some((c) => c.getBoundingClientRect().right > box.right + 1 || c.getBoundingClientRect().bottom > box.bottom + 1), accounts: all('h2', section()).map((h) => h.textContent) };
    });
    assert.ok(r.months > 30 && r.days > 0 && !r.spill);
    assert.deepEqual(r.accounts, ['From user1@example.com', 'From user2@example.com']);
    await shot('timeline');
  });

  await test('slider replaces Google’s and reaches the oldest account', async () => {
    const r = await run(async () => {
      const bar = await until(() => all('#pm-scrub b').length >= 3 && q('#pm-scrub').clientHeight && q('#pm-scrub'));
      const box = bar.getBoundingClientRect();
      bar.setPointerCapture = () => {};
      bar.dispatchEvent(new PointerEvent('pointerdown', { clientX: box.left + 5, clientY: box.top + box.height * 0.9, buttons: 1, bubbles: true }));
      await until(() => all('.pm-days a', section()).some((a) => a.title === 'user2@example.com'));
      return { google: getComputedStyle(q('#gs')).visibility, years: all('#pm-scrub b').length };
    });
    assert.equal(r.google, 'hidden');
    assert.ok(r.years >= 3);
  });

  await test('second load uses the cache', async () => {
    await open('/u/0/');
    const calls = await run(async () => { await until(() => section()?.textContent.includes('End of all')); return fake.calls.filter((c) => c[1] === 'lcxiM').length; });
    assert.equal(calls, 3); // one newest-photo check per account
  });

  await test('search, people, albums and storage combine accounts', async () => {
    const r = await run(async () => {
      const out = {};
      const button = await until(() => q('#pm-storage button'));
      button.click();
      out.storage = [button.textContent, q('#pm-info').innerText.includes('14 GB / 15 GB')];
      q('#pm-info').hidePopover();
      await go('/u/0/search/beach');
      await until(() => all('.pm-days a', section()).length === 30);
      out.headings = all('h4', section()).length;
      await go('/u/0/people');
      await until(() => all('.pm-face', section()).length > 3);
      out.people = all('.pm-faces', section())[0].innerText.split('\n').filter((t) => t.length > 1);
      out.badges = all('.pm-badge', section()).length;
      all('.pm-face', section())[0].click();
      await until(() => all('.pm-days a', section()).length === 15);
      await go('/u/0/albums');
      await until(() => all('.pm-face', section()).length === 3);
      out.albums = all('.pm-tile', section()).map((t) => t.innerText.replace(/\n+/g, ' '));
      return out;
    });
    assert.deepEqual(r.storage, ['33.7 GB of 45 GB used ›', true]);
    assert.ok(r.headings > 5);
    assert.deepEqual(r.people, ['Asha Rao', 'Dad', 'Mum']);
    assert.equal(r.badges, 2);
    assert.match(r.albums[0], /Goa 6 items/);
  });

  await test('Vision window mixes accounts by date from any account', async () => {
    await open('/u/2/'); // the oldest account is open
    const r = await run(async () => {
      (await until(() => q('#pm-open'))).click();
      await until(() => all('#pm-hub .pm-month').length > 30);
      const months = all('#pm-hub .pm-month').map((e) => e.pmBlock.start);
      const jump = q('#pm-hub select');
      const both = all('#pm-hub .pm-month').findIndex((e) => e.pmBlock.accounts.length === 2);
      jump.selectedIndex = both;
      jump.onchange();
      const month = all('#pm-hub .pm-month')[both];
      await until(() => all('a', month).length);
      const days = all('a', month).map((a) => a.title);
      return { sorted: months.every((m, i) => !i || m < months[i - 1]), accounts: [...new Set(days)].sort(), options: jump.options.length, months: months.length, behind: all('.pm-month', q('#sc')).length };
    });
    assert.ok(r.sorted && r.options === r.months);
    assert.deepEqual(r.accounts, ['user1@example.com', 'user2@example.com']);
    assert.equal(r.behind, 0); // nothing from the window leaks into Google's page
    await shot('all');
  });

  await test('favourites, videos, on this day and duplicates', async () => {
    const r = await run(async () => {
      const tab = (name) => q(`#pm-hub button[name="${name}"]`).click();
      const links = () => all('#pm-hub .pm-section a');
      const out = {};
      tab('favourites');
      await until(() => links().length === 9);
      all('#pm-hub button').find((b) => b.textContent === 'Show more').click();
      await until(() => links().length === 15);
      out.sorted = links().map((a) => a.title)[0];
      tab('videos');
      await until(() => links().length === 15);
      tab('screenshots');
      await until(() => q('#pm-hub').innerText.includes('No screenshots found'));
      tab('today');
      await until(() => links().length > 0);
      out.today = all('#pm-hub h3').map((h) => h.textContent);
      tab('copies');
      (await until(() => all('#pm-hub button').find((b) => b.textContent === 'Look for duplicates'))).click();
      await until(() => / possible/.test(q('#pm-hub p').textContent));
      out.rows = all('#pm-hub .pm-copies').length;
      out.copies = q('#pm-hub p').textContent;
      return out;
    });
    assert.equal(r.sorted, 'user0@example.com');
    assert.ok(r.today.includes('1 year ago'));
    assert.match(r.copies, /1 set of copies · 1 possible/);
    assert.equal(r.rows, 2);
    await shot('copies');
  });

  await test('select and download sends only the chosen photos', async () => {
    const r = await run(async () => {
      const links = all('#pm-hub .pm-copies a');
      q('.pm-check', links[0]).click();
      links[1].click(); // while selecting, clicking a photo selects it
      const out = { count: q('#pm-picker span').textContent, marked: all('.pm-selected').length, inHub: q('#pm-hub').contains(q('#pm-picker')) };
      q('#pm-picker button').click();
      await until(() => fake.sent.length);
      await wait(100);
      out.sent = fake.sent[0];
      out.after = [q('#pm-picker span').textContent, all('.pm-selected').length];
      q('#pm-hub header > button').click();
      await wait(100);
      out.closed = !q('#pm-hub').open;
      return out;
    });
    assert.deepEqual([r.count, r.marked, r.inHub], ['2 selected', 2, true]);
    assert.equal(r.sent.type, 'download');
    assert.equal(r.sent.urls.length, 2);
    assert.ok(r.sent.urls.every((u) => /=dv?\?authuser=\d$/.test(u)));
    assert.deepEqual(r.after, ['Started 2 downloads', 0]);
    assert.ok(r.closed);
  });

  await test('same-tab viewer steps across months and accounts', async () => {
    await open('/u/0/');
    const r = await run(async () => {
      await until(() => section()?.textContent.includes('End of all'));
      fake.change({ sameTab: { newValue: true } });
      q('#sc').scrollTop = 2450;
      const first = await until(() => q('.pm-days a', section()));
      first.click();
      const viewer = q('#pm-viewer');
      const start = q('header span', viewer).textContent;
      for (let i = 0; i < 120; i++) { viewer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(10); }
      await wait(200);
      const end = q('header span', viewer).textContent;
      viewer.close();
      return { start, end };
    });
    assert.notEqual(r.start, r.end);
  });

  await test('expired session renews, and a changed format is reported', async () => {
    const r = await run(async () => {
      fake.refuse = true;
      await go('/u/0/search/beach');
      await until(() => all('.pm-days a', section()).length === 30);
      const before = Boolean(q('#pm-notice'));
      fake.weird = true;
      await go('/u/0/search/hills');
      await until(() => q('#pm-notice'));
      return { before, text: q('#pm-notice').innerText };
    });
    assert.equal(r.before, false);
    assert.match(r.text, /Report it/);
  });

  await test('phone size: smaller rows, nothing wider than the screen', async () => {
    await view(390, 800, true);
    await open('/u/0/');
    const r = await run(async () => {
      await until(() => section()?.textContent.includes('End of all'));
      q('#sc').scrollTop = 2450;
      const link = await until(() => q('.pm-days a', section()));
      const out = { row: link.getBoundingClientRect().height, wide: all('.pm-days > *', section()).some((e) => e.getBoundingClientRect().right > innerWidth) };
      q('#pm-open').click();
      await until(() => all('#pm-hub .pm-days a').length);
      out.hub = q('#pm-hub').scrollWidth <= innerWidth;
      return out;
    });
    assert.ok(r.row < 170 && !r.wide && r.hub, JSON.stringify(r));
    await shot('phone');
  });

  assert.deepEqual(errors, []);
  console.log('all page checks passed');
} finally {
  socket?.close();
  chrome.kill();
  server.close();
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome may still hold a file */ }
}
process.exit(0);
