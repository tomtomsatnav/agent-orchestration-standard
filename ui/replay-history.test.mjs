// node ui/replay-history.test.mjs : Replay appears after the history log was empty, or after a failed history fetch, once events exist.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)); let fails = 0;
const ok = (n, c) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + n); };
const flush = () => new Promise((r) => setImmediate(r));
function mkEl(tag) {
  const el = { tag, children: [], className: '', textContent: '', hidden: false, id: '', attrs: {}, listeners: {}, style: {}, parentNode: null,
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    insertBefore(c, ref) { if (!ref || this.children.indexOf(ref) < 0) return this.appendChild(c); this.children.splice(this.children.indexOf(ref), 0, c); c.parentNode = this; return c; },
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(e, f) { (this.listeners[e] = this.listeners[e] || []).push(f); },
    contains(n) { return this === n || this.children.some((c) => c === n || (c.contains && c.contains(n))); },
    getBoundingClientRect() { return { bottom: 40, width: 600, left: 0, top: 0, height: 20 }; }, querySelector() { return null; } };
  return el;
}
const hist = (n) => ({ count: n, first_ts: '2026-12-26T12:00:00.000Z', last_ts: '2026-12-26T12:05:00.000Z', markers: [] });
const empty = { count: 0, first_ts: null, last_ts: null, markers: [] };
async function boot(script) {
  const fetches = [], queue = script.slice();
  const fetch = (url) => { fetches.push(String(url)); const next = queue.shift(); if (next instanceof Error) return Promise.reject(next); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(next) }); };
  const cbs = [];
  const body = mkEl('body'), live = mkEl('div'), stage = mkEl('div');
  live.id = 'live-ind'; stage.id = 'stage'; body.appendChild(live);
  const app = { onState(cb) { cbs.push(cb); return function () {}; }, getState() { return null; } };
  const win = { AosApp: app, fetch, innerWidth: 1200, addEventListener() {} };
  const doc = { body, documentElement: mkEl('html'), readyState: 'complete', createElement: mkEl,
    getElementById: (id) => (id === 'live-ind' ? live : id === 'stage' ? stage : null),
    querySelector() { return null; }, addEventListener() {} };
  doc.documentElement.style = { setProperty() {} };
  const ctx = vm.createContext({ window: win, document: doc, fetch, console, Date, Math, Number, Object, Array, String, JSON, Error, isFinite, Promise, setTimeout, clearTimeout, setInterval, clearInterval });
  ctx.window = win; vm.runInContext(fs.readFileSync(path.join(dir, 'global.js'), 'utf8'), ctx);
  const btn = body.children.filter((c) => c.className === 'aos-replay-btn')[0];
  const liveState = () => ({ mode: 'live', alerts: [], cost: null });
  const push = async () => { cbs[0](liveState()); await flush(); await flush(); };
  return { fetches, btn, push };
}
const historyCalls = (fetches) => fetches.filter((u) => u.indexOf('/api/history') >= 0).length;
const emptyThenEvents = await boot([empty, hist(2)]);
await emptyThenEvents.push();
ok('empty log hides Replay', emptyThenEvents.btn && emptyThenEvents.btn.hidden === true && historyCalls(emptyThenEvents.fetches) === 1);
await emptyThenEvents.push();
ok('events after an empty log show Replay', historyCalls(emptyThenEvents.fetches) === 2 && emptyThenEvents.btn.hidden === false);
const failedThenEvents = await boot([new Error('down'), hist(1)]);
await failedThenEvents.push();
ok('a failed history fetch hides Replay', failedThenEvents.btn.hidden === true && historyCalls(failedThenEvents.fetches) === 1);
await failedThenEvents.push();
ok('a later live state retries a failed history fetch', historyCalls(failedThenEvents.fetches) === 2 && failedThenEvents.btn.hidden === false);
process.exit(fails ? 1 : 0);
