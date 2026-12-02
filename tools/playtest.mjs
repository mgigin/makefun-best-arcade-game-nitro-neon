// NITRO NEON — headless playtest over the Chrome DevTools Protocol.
// Drives the real game with synthetic keys and asserts the loop works:
// title -> race -> score rises -> nitro heats -> crash costs a credit ->
// 3 crashes end the race with a final score -> R restarts.
// Usage: node tools/playtest.mjs [baseUrl]
// Exit 0 = all assertions passed, 1 = a failure, 2 = console errors.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://127.0.0.1:8091/';
const port = 9345;

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const candidates = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const playwright = join(process.env.HOME ?? '', '.cache', 'ms-playwright');
  if (existsSync(playwright)) {
    for (const entry of readdirSync(playwright).sort().reverse()) {
      if (!entry.startsWith('chromium-')) continue;
      for (const dir of ['chrome-linux64', 'chrome-linux']) candidates.push(join(playwright, entry, dir, 'chrome'));
    }
  }
  candidates.push('/opt/meta-chromium/chrome');
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error('No Chrome found: set CHROME_BIN');
  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
const consoleErrors = [];
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

const chrome = spawn(findChrome(), [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  '--user-data-dir=/tmp/nitro-neon-playtest-profile',
  '--window-size=1280,720',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  'about:blank',
], { stdio: 'ignore' });

let ws = null;
let nextId = 1;
const pending = new Map();

function send(method, params) {
  return new Promise((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    const timer = setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }
    }, 15000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    try { ws.send(JSON.stringify({ id, method, params: params ?? {} })); }
    catch (e) { clearTimeout(timer); pending.delete(id); reject(e); }
  });
}

async function evalJs(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (res?.exceptionDetails) throw new Error(`eval failed: ${JSON.stringify(res.exceptionDetails)}`);
  return res?.result?.value;
}

const KEYCODES = { Enter: 13, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Shift: 16, r: 82, ' ': 32 };
async function key(type, k) {
  await send('Input.dispatchKeyEvent', {
    type: type === 'down' ? 'rawKeyDown' : 'keyUp',
    key: k, code: k === ' ' ? 'Space' : k, windowsVirtualKeyCode: KEYCODES[k] ?? 0,
  });
}
async function tap(k) { await key('down', k); await sleep(60); await key('up', k); }

async function main() {
  let targets = null;
  for (let i = 0; i < 90; i += 1) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await sleep(500); }
  }
  if (!targets) throw new Error('Chrome DevTools endpoint never came up');
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails?.text ?? 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base });
  await sleep(1500);

  check('boots to title', (await evalJs('window.__nitro && window.__nitro.phase')) === 'title');
  await tap('Enter');
  await sleep(300);
  check('Enter starts the race', (await evalJs('window.__nitro.phase')) === 'race');

  // Headless SwiftShader renders slowly, so wait on GAME time, not wall time.
  async function waitGame(sec) {
    const t0 = await evalJs('window.__nitro.time');
    const wall0 = Date.now();
    while (Date.now() - wall0 < 150000) {
      await sleep(400);
      const t1 = await evalJs('window.__nitro.time');
      if (t1 - t0 >= sec) return t1 - t0;
    }
    throw new Error(`game time did not advance ${sec}s`);
  }

  // Accelerate for 6 game-seconds.
  await key('down', 'ArrowUp');
  await waitGame(6);
  const speed = await evalJs('window.__nitro.speed');
  const score = await evalJs('window.__nitro.score');
  check('accelerating builds speed', speed > 6000, `speed=${Math.round(speed)}`);
  check('score increases with distance', score > 50, `score=${Math.floor(score)}`);

  // Steer: playerX must move.
  const x0 = await evalJs('window.__nitro.playerX');
  await key('down', 'ArrowLeft');
  await waitGame(0.7);
  await key('up', 'ArrowLeft');
  const x1 = await evalJs('window.__nitro.playerX');
  check('steering moves the car', x1 < x0 - 0.05, `x ${x0.toFixed(2)} -> ${x1.toFixed(2)}`);
  await key('down', 'ArrowRight');
  await waitGame(0.7);
  await key('up', 'ArrowRight');

  // Nitro: boost raises speed and heat.
  const heat0 = await evalJs('window.__nitro.heat');
  await key('down', 'Shift');
  await waitGame(1.5);
  const boosting = await evalJs('window.__nitro.boosting');
  const heat1 = await evalJs('window.__nitro.heat');
  await key('up', 'Shift');
  check('nitro boosts', boosting === true, `boosting=${boosting}`);
  check('nitro builds heat', heat1 > heat0 + 5, `heat ${heat0.toFixed(1)} -> ${heat1.toFixed(1)}`);

  // Crash: teleport onto the nearest traffic car and match its speed so the
  // next frame still overlaps it. Reset credits first: the player may have
  // already lost some organically while accelerating and steering.
  await key('up', 'ArrowUp');
  await evalJs('window.__nitro.credits = 3; window.__nitro.damage = 0;');
  let crashCount = 0;
  for (let hit = 1; hit <= 6; hit += 1) {
    const before = await evalJs('window.__nitro.credits');
    const phaseBefore = await evalJs('window.__nitro.phase');
    if (phaseBefore !== 'race') break;
    await evalJs(`(() => { const g = window.__nitro; const c = g.race.world.cars.find((c) => c.kind === 'traffic' && c.z > g.totalDistance); if (c) { g.totalDistance = c.z; g.position = g.totalDistance % g.race.world.trackLength; g.playerX = c.offset; c.speed = g.speed; } })()`);
    await waitGame(0.3);
    const credits = await evalJs('window.__nitro.credits');
    const phase = await evalJs('window.__nitro.phase');
    console.log(`  after crash ${hit}: credits ${before} -> ${credits}, phase=${phase}`);
    if (credits < before) crashCount += 1;
  }
  const finalPhase = await evalJs('window.__nitro.phase');
  const finalScore = await evalJs('window.__nitro.over && window.__nitro.over.score');
  check('crashes cost credits', crashCount >= 3, `crashCount=${crashCount}`);
  check('3 crashes end the race', finalPhase === 'over', `phase=${finalPhase}`);
  check('game over shows a final score', typeof finalScore === 'number' && finalScore > 0, `finalScore=${finalScore}`);

  // Restart with R.
  await tap('r');
  await waitGame(0.2);
  check('R restarts instantly', (await evalJs('window.__nitro.phase')) === 'race');
  check('restart resets score', (await evalJs('window.__nitro.score')) < 50);

  if (consoleErrors.length > 0) {
    console.log(`CONSOLE ERRORS (${consoleErrors.length}):`);
    for (const e of consoleErrors) console.log(`  ${e}`);
  } else {
    console.log('no console errors');
  }
  if (failures.length > 0) {
    console.log(`FAILURES: ${failures.join(', ')}`);
    process.exitCode = 1;
  } else if (consoleErrors.length > 0) {
    process.exitCode = 2;
  } else {
    console.log('PLAYTEST ALL PASS');
  }
}

try {
  await main();
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  chrome.kill();
}
