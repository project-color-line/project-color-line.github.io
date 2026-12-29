// Alt som lagres på enheten. Hver del har sin egen nøkkel. Uten lagring lever alt i minnet.
import { DEFAULT_RULES, sanitizeRules } from './core/rules.js';
import { shelve } from './core/game.js';
import { newId } from './core/rng.js';

const PREFIX = 'dekkord:1:';
export const DEFAULT_SETTINGS = { theme: 'midnatt', sound: true, vibrate: true, calm: false, big: false, reveal: 'hold', autoClose: 6, awake: true };
export const STARTER_SETS = [
  { id: 'hytta', name: 'På hytta', rules: { ...DEFAULT_RULES, mode: 'blandet', series: 5, joke: true, levels: ['lett', 'normal'], discussTime: 0 } },
  { id: 'friminutt', name: 'Friminutt', rules: { ...DEFAULT_RULES, mode: 'klassisk', lightning: true, discussTime: 30, levels: ['lett'] } },
  { id: 'kaosgjeng', name: 'Kaos med gjengen', rules: { ...DEFAULT_RULES, mode: 'kaos', chaosSpecial: true, order: 'tilfeldig', levels: ['normal', 'vanskelig'] } },
];
const fresh = () => ({
  settings: { ...DEFAULT_SETTINGS }, seenHow: false,
  groups: [], sets: STARTER_SETS, draft: { groupId: null, name: 'Gjengen', players: [], rules: { ...DEFAULT_RULES } },
  custom: [], edits: {}, used: {}, history: [], series: null, live: null, past: {}, net: null, myName: '',
});

export let persistent = true;
let storage = null;
try { storage = globalThis.localStorage; storage.setItem(PREFIX + 'test', '1'); storage.removeItem(PREFIX + 'test'); } catch { storage = null; persistent = false; }

try { storage?.removeItem(PREFIX + 'last'); } catch { /* Ble brukt før «past». */ }

export const db = fresh();
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
for (const k of Object.keys(db)) {
  try {
    const raw = storage?.getItem(PREFIX + k);
    if (raw == null) continue;
    const v = JSON.parse(raw);
    if (Array.isArray(db[k]) ? Array.isArray(v) : isObj(db[k]) ? isObj(v) : true) db[k] = isObj(db[k]) ? { ...db[k], ...v } : v;
  } catch { /* En ødelagt del skal ikke stoppe resten. */ }
}
db.draft.rules = sanitizeRules(db.draft.rules);
db.sets = db.sets.filter(s => s?.rules).map(s => ({ ...s, rules: sanitizeRules(s.rules) }));
// Et avbrutt parti hentes alltid frem med lukkede kort og stoppet klokke.
if (db.live) { try { db.live = { ...db.live, game: shelve(db.live.game, db.live.savedAt), paused: true }; } catch { db.live = null; } }

const subs = new Set();
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const notify = () => subs.forEach(f => f());
export function set(key, value) {
  db[key] = typeof value === 'function' ? value(db[key]) : value;
  if (storage) {
    try {
      if (db[key] == null) storage.removeItem(PREFIX + key);
      else storage.setItem(PREFIX + key, JSON.stringify(key === 'live' ? { ...db.live, game: shelve(db.live.game, Date.now()), savedAt: Date.now() } : db[key]));
    } catch { persistent = false; }
  }
  notify();
}
export const patch = (key, part) => set(key, { ...db[key], ...part });
export const setRules = part => patch('draft', { rules: { ...db.draft.rules, ...part } });
export function wipe() {
  const f = fresh();
  for (const k of Object.keys(f)) set(k, f[k]);
}

/* ---------- vennegjenger ---------- */
export const NAME_MAX = 24;
export function saveGroup({ id, name, players }) {
  const g = { id: id ?? newId('g'), name: name.trim() || 'Gjengen', players, at: Date.now() };
  set('groups', list => [g, ...list.filter(x => x.id !== g.id)]);
  return g;
}
export function freeLook(players) {
  const colors = players.map(p => p.color), symbols = players.map(p => p.symbol);
  const pick = (n, taken) => { for (let i = 0; i < n; i++) if (!taken.includes(i)) return i; return taken.length % n; };
  return { color: pick(10, colors), symbol: pick(12, symbols) };
}
