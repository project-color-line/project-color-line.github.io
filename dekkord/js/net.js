// Forbindelsen til rommet. Lever utenfor skjermene, slik at den tåler at verten åpner innstillinger.
import { db, set, notify } from './store.js';
import { addRecord } from './core/evening.js';
import { norm } from './core/words.js';

const base = () => { const m = document.querySelector('meta[name=dekkord-server]')?.content?.trim(); return m ? m.replace(/\/*$/, '/') : new URL('.', location.href.split('#')[0]).href; };
export const net = { view: null, state: 'av', lan: null, at: 0, onGame: null, onGone: null };
let ctrl = null, run = 0, tries = 0, timer, lastByte = 0;

export async function probe() {
  if (!location.protocol.startsWith('http')) return false;
  try { const r = await fetch(base() + 'api/status', { signal: AbortSignal.timeout(4000), cache: 'no-store' }); if (!r.ok) return false; const j = await r.json(); net.lan = j.lan ?? null; return j.dekkord === 1; } catch { return false; }
}
async function call(path, body, token) {
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch(base() + 'api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) }); break; }
    catch { if (!token || i >= 2) return { error: 'nett', message: 'Fikk ikke kontakt med spillserveren. Sjekk nettet og prøv igjen.' }; await new Promise(x => setTimeout(x, 500 * (i + 1))); }
  }
  try { return await r.json(); } catch { return { error: 'nett', message: 'Spillserveren svarte ikke som den skulle. Prøv igjen.' }; }
}
async function enter(path, name) { const r = await call(path, { name }); if (r.error) return r; set('myName', name); set('net', { code: r.code, id: r.id, token: r.token }); connect(); return r; }
export const createRoom = name => enter('rooms', name);
export const joinRoom = (code, name) => enter(`rooms/${encodeURIComponent(code)}/join`, name);
export const send = (type, extra = {}) => db.net ? call(`rooms/${db.net.code}/do`, { type, ...extra }, db.net.token) : Promise.resolve({ error: 'ukjent', message: 'Du er ikke i noe rom.' });
export const roomLink = () => `${net.lan ?? base()}#rom-${db.net?.code}`;

export function connect() {
  const me = db.net, n = ++run; clearTimeout(timer); ctrl?.abort(); if (!me) return; ctrl = new AbortController();
  net.state = net.view ? 'brutt' : 'kobler'; notify();
  const again = () => { if (n !== run || db.net !== me) return; net.state = 'brutt'; notify(); timer = setTimeout(connect, Math.min(5000, 400 * 2 ** tries++)); };
  (async () => {
    try {
      const r = await fetch(`${base()}api/rooms/${me.code}/stream`, { headers: { authorization: `Bearer ${me.token}` }, signal: ctrl.signal, cache: 'no-store' });
      if (r.status === 401 || r.status === 404) return gone();
      if (!r.ok) return again();
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (n !== run) return; if (done) break;
        lastByte = Date.now(); buf += value; const lines = buf.split('\n'); buf = lines.pop();
        const last = lines.filter(Boolean).at(-1); if (last) take(JSON.parse(last));
      }
      again();
    } catch { again(); }
  })();
}
function take(v) {
  if (v.borte) return gone();
  tries = 0; net.state = 'pa'; net.at = Date.now(); net.view = v;
  if (v.rec) keep(v.rec);
  if (v.status !== 'lobby' && v.me.playing) net.onGame?.();
  notify();
}
function gone() { const was = db.net; drop(); if (was) net.onGone?.(); }
function drop() { run++; ctrl?.abort(); clearTimeout(timer); net.view = null; net.state = 'av'; if (db.net) set('net', null); else notify(); }
export async function leave() { const p = send('ga'); drop(); await p; }

// Resultatet lagres hos hver enkelt. Statistikken på nett følger navnet, siden ID-ene er nye i hvert rom.
function keep(rec) {
  if (db.history.some(h => h.id === rec.id)) return;
  let t = JSON.stringify(rec); for (const p of rec.players) t = t.replaceAll(JSON.stringify(p.id), JSON.stringify('navn:' + norm(p.name)));
  const r = JSON.parse(t); set('history', addRecord(db.history, r)); set('used', { ...db.used, nett: [...new Set([...(db.used.nett ?? []), ...(rec.pairId ? [rec.pairId] : [])])] });
}
if (typeof document !== 'undefined') {
  const wake = () => { if (!document.hidden && db.net && (net.state !== 'pa' || Date.now() - lastByte > 14000)) { tries = 0; connect(); } };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); setInterval(wake, 5000);
}
