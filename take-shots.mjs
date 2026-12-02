// Takes the game's screenshots (and runs the scripted browser play-test) with headless
// Chrome over its DevTools protocol. No dependencies beyond Node's standard library.
//   node take-shots.mjs            take the four shots from shots.json
//   node take-shots.mjs --playtest play the game in the browser with scripted keys
// Chrome: /opt/meta-chromium/chrome (or CHROME env). Serves game/ on port 8091 itself.

import { spawn, execSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = process.env.CHROME ?? '/home/hatch/workspace/makefun/tools/chrome-linux64/chrome';
const PORT = 8091;
const DEBUG_PORT = 9223;
const SHOTS = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error(`never came up: ${url}`);
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
  }
  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(result.exceptionDetails)}`);
    return result.result.value;
  }
  async waitFor(expression, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return true;
      } catch { /* page still loading */ }
      await sleep(200);
    }
    throw new Error(`timed out waiting for: ${expression}`);
  }
  async key(type, code, key, keyCode) {
    await this.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
  }
  async keyPress(code, key, keyCode) {
    await this.key('rawKeyDown', code, key, keyCode);
    await this.key('keyUp', code, key, keyCode);
  }
  async screenshot(path) {
    const shot = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(path, Buffer.from(shot.data, 'base64'));
  }
}

async function main() {
  const playtest = process.argv.includes('--playtest');
  const server = spawn(process.execPath, [join(here, 'serve.ts')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  const profile = join(here, '.chrome-profile');
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,720', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    await waitForHttp(`http://localhost:${PORT}/`);
    await waitForHttp(`http://localhost:${DEBUG_PORT}/json/version`);
    const target = await (await fetch(`http://localhost:${DEBUG_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    const cdp = new CDP(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    if (playtest) {
      await cdp.send('Page.navigate', { url: `http://localhost:${PORT}/?seed=7` });
      await cdp.waitFor(`typeof window.__game !== 'undefined'`);
      const before = await cdp.evaluate(`({screen: __game.screen, score: __game.score, lives: __game.lives, wave: __game.wave})`);
      console.log('before start:', JSON.stringify(before));
      await cdp.keyPress('Space', ' ', 32);
      await sleep(1000);
      const started = await cdp.evaluate(`__game.screen`);
      console.log('after Space, screen:', started);
      // Steer and play for 12 seconds, sampling the state.
      const keys = [['ArrowLeft', 'ArrowLeft', 37], ['ArrowRight', 'ArrowRight', 39], ['ArrowUp', 'ArrowUp', 38], ['ArrowDown', 'ArrowDown', 40]];
      for (let s = 0; s < 12; s += 1) {
        const [code, key, kc] = keys[s % keys.length];
        await cdp.key('rawKeyDown', code, key, kc);
        await sleep(450);
        await cdp.key('keyUp', code, key, kc);
        await sleep(50);
        if (s === 5) await cdp.keyPress('Space', ' ', 32); // bomb mid-game
      }
      const mid = await cdp.evaluate(`({screen: __game.screen, score: __game.score, lives: __game.lives, wave: __game.wave, bombs: __game.bombs})`);
      console.log('after 12s play:', JSON.stringify(mid));
      await cdp.screenshot(join(here, 'screenshots', '0-playtest.jpg'));
      // Keep playing recklessly until game over (or 5 minutes), then screenshot it.
      let over = false;
      for (let s = 0; s < 300 && !over; s += 1) {
        await cdp.key('rawKeyDown', 'ArrowLeft', 'ArrowLeft', 37);
        await sleep(300);
        await cdp.key('keyUp', 'ArrowLeft', 'ArrowLeft', 37);
        over = await cdp.evaluate(`__game.over === true`);
      }
      const end = await cdp.evaluate(`({screen: __game.screen, score: __game.score, lives: __game.lives, wave: __game.wave})`);
      console.log('game over reached:', over, JSON.stringify(end));
      await cdp.screenshot(join(here, 'screenshots', '0-gameover-test.jpg'));
      ws.close();
      return;
    }

    for (const shot of SHOTS) {
      await cdp.send('Page.navigate', { url: `http://localhost:${PORT}/${shot.query}` });
      await cdp.waitFor(`window.__shotReady === true`);
      const state = await cdp.evaluate(`(window.__shotState || null)`);
      await cdp.screenshot(join(here, 'screenshots', shot.name));
      console.log(`shot ${shot.name} <- ${shot.query}`);
    }
    ws.close();
  } finally {
    chrome.kill();
    server.kill();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
