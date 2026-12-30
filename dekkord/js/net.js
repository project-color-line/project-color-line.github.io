// Forbindelsen til rommet. Lever utenfor skjermene, slik at den tåler at verten åpner innstillinger.
import { db, set, notify } from './store.js';
import { addRecord } from './core/evening.js';
import { norm } from './core/words.js';

const remote = () => !!document.querySelector('meta[name=dekkord-server]')?.content?.trim();
const base = () => { const m = document.querySelector('meta[name=dekkord-server]')?.content?.trim(); return m ? m.replace(/\/*$/, '/') : new URL('.', location.href.split('#')[0]).href; };
export const net = { view: null, state: 'av', lan: null, sky: false, at: 0, onGame: null, onGone: null };
let ctrl = null, run = 0, tries = 0, timer, lastByte = 0, stop = () => {};

export async function probe() {
  if (!location.protocol.startsWith('http')) return false;
  try { const r = await fetch(base() + 'api/status', { signal: AbortSignal.timeout(remote() ? 9000 : 4000), cache: 'no-store' }); if (!r.ok) return false; const j = await r.json(); net.lan = j.lan ?? null; net.sky = !!j.sky; return j.dekkord === 1; } catch { return false; }
}
async function call(path, body, token) {
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch(base() + 'api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) }); break; }
    catch { if (!token || i >= 2) return { error: 'nett', message: 'Fikk ikke kontakt med spillserveren. Sjekk nettet og prøv igjen.' }; await new Promise(x => setTimeout(x, 500 * (i + 1))); }
  }
  try { const j = await r.json(); return !r.ok && !j.error ? { error: 'nett', message: 'Spillserveren svarte ikke som den skulle. Prøv igjen.' } : j; } catch { return { error: 'nett', message: 'Spillserveren svarte ikke som den skulle. Prøv igjen.' }; }
}
async function enter(path, name) { const r = await call(path, { name }); if (r.error) return r; set('myName', name); set('net', { code: r.code, id: r.id, token: r.token }); connect(); if (r.view) take(r.view); return r; }
export const createRoom = name => enter('rooms', name);
export const joinRoom = (code, name) => enter(`rooms/${encodeURIComponent(code)}/join`, name);
export async function send(type, extra = {}) {
  const me = db.net; if (!me) return { error: 'ukjent', message: 'Du er ikke i noe rom.' };
  const r = await call(`rooms/${me.code}/do`, { type, ...extra }, me.token); if (r.view && type !== 'ga' && db.net === me) take(r.view); return r;
}
export const roomLink = () => `${net.lan ?? (remote() ? location.href.split(/[?#]/)[0] : base())}#rom-${db.net?.code}`;

export function connect() {
  const me = db.net, n = ++run; clearTimeout(timer); ctrl?.abort(); stop(); if (!me) return; ctrl = new AbortController();
  net.state = net.view ? 'brutt' : 'kobler'; notify();
  if (net.sky) { stop = follow(me, () => n === run && db.net === me); return; }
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
// En server uten eget minne holder ingen strøm åpen. Den ringer når noe er nytt, og da henter mobilen sitt eget bilde av rommet.
// Uten linje spør mobilen oftere i stedet, så spillet går videre på nett som sperrer slike linjer.
function follow(me, alive) {
  let busy = false, more = false, line = null, up = false, ref = 0, pause = 5000, t, redial, beat;
  const look = async () => {
    if (busy) { more = true; return; } busy = true; clearTimeout(t); let ok = false, v = null;
    do {
      more = false; ok = false;
      try {
        const r = await fetch(`${base()}api/rooms/${me.code}/look`, { method: 'POST', headers: { authorization: `Bearer ${me.token}` }, signal: AbortSignal.timeout(9000), cache: 'no-store' }), j = await r.json();
        if (!alive()) return; if (['ukjent', 'kode'].includes(j.error)) return gone();
        if (r.ok && j.me) { ok = true; v = j; lastByte = Date.now(); take(j); } else if (j.borte) return gone();
      } catch { /* prøver igjen under */ }
    } while (more && ok && alive());
    busy = false; if (!alive()) return;
    if (ok) dial(v.linje); else { net.state = 'brutt'; notify(); }
    t = setTimeout(look, !ok ? Math.min(5000, 400 * 2 ** tries++) : up ? v.beat ?? 10000 : Math.min(2500, v.beat ?? 2500));
  };
  const dial = w => {
    if (line || !w || !alive() || typeof WebSocket === 'undefined') return;
    let s; try { s = line = new WebSocket(`${w.url}?apikey=${encodeURIComponent(w.nokkel)}&vsn=1.0.0`); } catch { return; }
    const topic = 'realtime:' + w.tema, say = (to, event, payload) => s.readyState === 1 && s.send(JSON.stringify({ topic: to, event, payload, ref: String(++ref), join_ref: '1' }));
    s.onopen = () => { say(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }); beat = setInterval(() => say('phoenix', 'heartbeat', {}), 20000); };
    s.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; } if (m.topic !== topic || !alive()) return;
      if (m.event === 'phx_reply' && !up) { if (m.payload?.status === 'ok') { up = true; pause = 5000; look(); } else s.close(); }
      if (m.event === 'broadcast' && !(m.payload?.payload?.seq <= net.view?.seq)) look();
      if (['phx_error', 'phx_close'].includes(m.event)) s.close();
    };
    s.onclose = () => { clearInterval(beat); if (line !== s || !alive()) return; up = false; look(); redial = setTimeout(() => { line = null; if (alive()) look(); }, pause); pause = Math.min(60000, pause * 2); };
  };
  look();
  return () => { clearTimeout(t); clearTimeout(redial); clearInterval(beat); const s = line; line = null; s?.close(); };
}
function take(v) {
  if (v.borte) return gone();
  if (net.view && v.code === net.view.code && v.seq < net.view.seq) return; // Et eldre svar som kom sent frem.
  tries = 0; net.state = 'pa'; net.at = Date.now(); net.view = v;
  if (v.rec) keep(v.rec);
  if (v.status !== 'lobby' && v.me.playing) net.onGame?.();
  notify();
}
function gone() { const was = db.net; drop(); if (was) net.onGone?.(); }
function drop() { run++; ctrl?.abort(); stop(); clearTimeout(timer); net.view = null; net.state = 'av'; if (db.net) set('net', null); else notify(); }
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
