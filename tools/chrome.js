// A small Chrome DevTools Protocol client, used instead of a browser-testing package.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = process.env.CHROME_PATH ? [process.env.CHROME_PATH] : [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export async function launch({ width = 390, height = 760, scale = 1, touch = false } = {}) {
  const binary = CANDIDATES.find(existsSync);
  if (!binary) throw new Error('Chrome not found. Set CHROME_PATH to its executable.');
  const profile = await mkdtemp(join(tmpdir(), 'bowling-chrome-'));
  const args = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
  ];
  // CI machines have no GPU, and Ubuntu runners block Chrome's sandbox.
  if (process.env.CI) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox');
  const proc = spawn(binary, [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  // Without this, a script that fails partway leaves Chrome running.
  const stop = () => proc.kill('SIGKILL');
  process.once('exit', stop);
  const cleanUp = async () => {
    process.off('exit', stop);
    if (proc.exitCode === null && proc.signalCode === null) {
      const exited = new Promise(ok => proc.once('exit', ok));
      stop();
      await exited;
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };

  try {
    const endpoint = await new Promise((ok, fail) => {
      let log = '';
      const timer = setTimeout(() => fail(new Error(`Chrome did not start:\n${log}`)), 30_000);
      proc.stderr.on('data', chunk => {
        log += chunk;
        const found = log.match(/DevTools listening on (ws:\S+)/);
        if (found) { clearTimeout(timer); ok(found[1]); }
      });
      proc.once('exit', () => { clearTimeout(timer); fail(new Error(`Chrome exited early:\n${log}`)); });
    });
    const targets = await (await fetch(`http://${new URL(endpoint).host}/json/list`)).json();
    const page = await connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Log.enable');
    // Otherwise the page gets no focus events.
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.resize(width, height, scale, touch);
    return { ...page, close: async () => { page.disconnect(); await cleanUp(); } };
  } catch (e) {
    await cleanUp();
    throw e;
  }
}

const MOUSE = { start: 'mousePressed', move: 'mouseMoved', end: 'mouseReleased' };
const TOUCH = { start: 'touchStart', move: 'touchMove', end: 'touchEnd' };

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = () => fail(new Error('DevTools connection failed')); });
  const pending = new Map();
  const listeners = new Set();
  const errors = [];
  let id = 0;

  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.fail(new Error(`${p.method}: ${m.error.message}`)); else p.ok(m.result);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    for (const l of listeners) l(m);
  };
  socket.onclose = () => { for (const p of pending.values()) p.fail(new Error('Chrome disconnected')); pending.clear(); };

  const send = (method, params = {}) => new Promise((ok, fail) => {
    pending.set(++id, { ok, fail, method });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const wait = ms => new Promise(ok => setTimeout(ok, ms));

  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (expression, timeout = 15_000) => {
    const end = Date.now() + timeout;
    for (;;) {
      const value = await evaluate(expression);
      if (value) return value;
      if (Date.now() > end) throw new Error(`Timed out waiting for: ${expression}`);
      await wait(50);
    }
  };
  const goto = async target => {
    let listener;
    let timer;
    const loaded = new Promise((ok, fail) => {
      listener = m => { if (m.method === 'Page.loadEventFired') ok(); };
      listeners.add(listener);
      timer = setTimeout(() => fail(new Error(`${target} did not finish loading`)), 20_000);
    });
    try {
      const { errorText } = await send('Page.navigate', { url: target });
      if (errorText) throw new Error(`${target}: ${errorText}`);
      await loaded;
    } finally {
      clearTimeout(timer);
      listeners.delete(listener);
    }
  };
  const centre = async selector => {
    const point = await evaluate(`(() => {
      const e = document.querySelector(${JSON.stringify(selector)});
      if (!e) return null;
      e.scrollIntoView({ block: 'nearest' });
      const r = e.getBoundingClientRect();
      return r.width && r.height ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
    })()`);
    if (!point) throw new Error(`Not visible: ${selector}`);
    return point;
  };
  const mouse = (type, x, y, timestamp) => send('Input.dispatchMouseEvent', { type, x, y, timestamp, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });

  // points: [[x, y], ...], spread evenly over `ms`. Times are set here, or slow frames would slow the gesture down.
  const gesture = async (points, ms, at) => {
    const start = Date.now() / 1000;
    const time = i => start + (i * ms) / points.length / 1000;
    await at('start', ...points[0], time(0));
    for (let i = 1; i < points.length; i++) { await wait(ms / points.length); await at('move', ...points[i], time(i)); }
    await at('end', ...points.at(-1), time(points.length));
  };

  return {
    send, evaluate, until, goto, wait, errors,
    disconnect: () => socket.close(),
    resize: async (width, height, deviceScaleFactor = 1, touch = false) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: touch });
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
    },
    click: async selector => {
      const { x, y } = await centre(selector);
      await mouse('mousePressed', x, y);
      await mouse('mouseReleased', x, y);
    },
    key: async (key, code = key) => {
      const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined;
      const windowsVirtualKeyCode = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] ?? key.toUpperCase().charCodeAt(0);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text, windowsVirtualKeyCode });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
    },
    drag: (points, ms) => gesture(points, ms, (stage, x, y, timestamp) => mouse(MOUSE[stage], x, y, timestamp)),
    swipe: (points, ms) => gesture(points, ms, (stage, x, y, timestamp) => send('Input.dispatchTouchEvent', {
      type: TOUCH[stage], touchPoints: stage === 'end' ? [] : [{ x, y }], timestamp,
    })),
    screenshot: async (file, options = {}) => {
      const { data } = await send('Page.captureScreenshot', { format: 'png', ...options });
      const image = Buffer.from(data, 'base64');
      if (file) await writeFile(file, image);
      return image;
    },
  };
}
