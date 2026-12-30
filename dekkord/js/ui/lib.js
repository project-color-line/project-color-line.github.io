// Små byggeklosser som alle skjermene deler.
import { html, render, h, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from '../vendor/preact-htm.js';
import { db, subscribe } from '../store.js';
export { html, render, h, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback };

export const useStore = () => { const [, f] = useState(0); useEffect(() => subscribe(() => f(n => n + 1)), []); return db; };
// Slår av autokorrektur. Som egenskap ville «off» blitt lest som sann, så dette må settes som attributt.
export const plain = e => e?.setAttribute('autocorrect', 'off');
export const cx = (...a) => a.filter(Boolean).join(' ');

/* ---------- navigasjon ---------- */
// Nettleserens tilbakeknapp går ett steg opp, eller åpner spillmenyen midt i et parti.
const listeners = new Set();
export const nav = {
  stack: [{ name: 'hjem', params: {} }],
  onBack: [], // øverste ark eller spillskjerm kan fange tilbake
  get top() { return this.stack.at(-1); },
  emit() { lockTaps(); listeners.forEach(f => f()); },
  go(name, params = {}) { this.stack.push({ name, params }); push(); this.emit(); },
  swap(name, params = {}) { this.stack[this.stack.length - 1] = { name, params }; this.emit(); },
  // Hopper til en skjerm med forsiden under. Private skjermer kan aldri nås igjen med tilbake.
  root(name, params = {}) { this.stack = name === 'hjem' ? [{ name, params }] : [{ name: 'hjem', params: {} }, { name, params }]; push(); this.emit(); },
  back() { if (this.stack.length > 1) { this.stack.pop(); this.emit(); } },
};
function push() { try { history.pushState({ d: 1 }, ''); } catch { /* Noen rammer tillater ikke historikk. */ } }
export function startNav() {
  try { history.replaceState({ d: 0 }, ''); } catch { /* samme */ }
  addEventListener('popstate', () => {
    if (/^#rom-/i.test(location.hash)) return; // Noen åpnet lenken til et rom. Det er ikke et tilbaketrykk.
    const catcher = nav.onBack.at(-1);
    if (catcher) { catcher(); push(); return; }
    if (nav.stack.length > 1) { nav.back(); if (nav.stack.length > 1) push(); }
  });
}
// Android-appen spør her når tilbakeknappen trykkes. Svaret er nei på forsiden, og da legges appen bort.
globalThis.dekkordBack = () => { const c = nav.onBack.at(-1); if (c) c(); else if (nav.stack.length > 1) nav.back(); else return false; return true; };
export const useNav = () => { const [, f] = useState(0); useEffect(() => { const g = () => f(n => n + 1); listeners.add(g); return () => listeners.delete(g); }, []); return nav.top; };
export function useBack(fn, active = true) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const g = () => ref.current(); nav.onBack.push(g);
    return () => { nav.onBack = nav.onBack.filter(x => x !== g); };
  }, [active]);
}

/* ---------- trykksperre ---------- */
// Etter hvert skjermbytte ignoreres trykk et øyeblikk. Et dobbelttrykk treffer da aldri neste persons skjerm.
let lockUntil = 0, lockTimer;
export function lockTaps(ms = 320) {
  lockUntil = performance.now() + ms;
  document.documentElement.dataset.laas = '';
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => delete document.documentElement.dataset.laas, ms);
}
if (typeof document !== 'undefined') for (const t of ['pointerdown', 'click', 'keydown']) document.addEventListener(t, e => {
  // Enter i et tekstfelt sender skjemaet via et klikk uten peker. Det er aldri et feiltrykk.
  if (performance.now() < lockUntil && !e.target.matches?.('input,textarea') && !(t === 'click' && e.detail === 0 && document.activeElement?.matches('input'))) { e.stopPropagation(); e.preventDefault(); }
}, true);

/* ---------- lyd og vibrasjon ---------- */
let audio;
function tone(freq, at, len, vol = 0.05, type = 'sine') {
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.02);
}
// Lydene er de samme uansett rolle.
const SOUNDS = {
  trykk: () => tone(420, 0, 0.06, 0.03, 'triangle'),
  kort: () => { tone(300, 0, 0.09, 0.04, 'triangle'); tone(520, 0.05, 0.1, 0.03, 'triangle'); },
  tid: () => { tone(660, 0, 0.2, 0.05); tone(495, 0.2, 0.32, 0.05); },
  avslor: () => { tone(262, 0, 0.18, 0.045, 'triangle'); tone(330, 0.13, 0.18, 0.045, 'triangle'); tone(392, 0.26, 0.4, 0.05, 'triangle'); },
  seier: () => [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.11, 0.42, 0.045, 'triangle')),
};
export function sound(name) {
  if (!db.settings.sound) return;
  try { audio ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); SOUNDS[name]?.(); } catch { /* lyd er aldri nødvendig */ }
}
export const buzz = (p = 12) => { if (db.settings.vibrate) try { navigator.vibrate?.(p); } catch { /* samme */ } };

export function useNow(active, every = 200) {
  const [, f] = useState(0);
  useEffect(() => { if (!active) return; const id = setInterval(() => f(n => n + 1), every); return () => clearInterval(id); }, [active, every]);
  return Date.now();
}
export function useWide() {
  const q = matchMedia('(min-width: 820px)'), [on, set] = useState(q.matches);
  useEffect(() => { const f = () => set(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return on;
}
export function useWakeLock(on) {
  useEffect(() => {
    if (!on || !db.settings.awake || !navigator.wakeLock) return;
    let lock, dead = false;
    const get = async () => { try { if (!document.hidden) { lock = await navigator.wakeLock.request('screen'); if (dead) lock.release(); } } catch { /* ikke støttet */ } };
    get(); document.addEventListener('visibilitychange', get);
    return () => { dead = true; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, [on]);
}

/* ---------- beskjeder og bekreftelse ---------- */
let toastSet, askSet;
export const toast = (text, action) => toastSet?.({ text, action, id: Math.random() });
export const ask = opts => new Promise(done => askSet?.({ ...opts, done }));
export function Overlays() {
  const [t, setT] = useState(null), [a, setA] = useState(null);
  toastSet = setT; askSet = setA;
  useEffect(() => { if (!t) return; const id = setTimeout(() => setT(null), t.action ? 6000 : 3200); return () => clearTimeout(id); }, [t]);
  const answer = v => { a.done(v); setA(null); lockTaps(); };
  return html`<div class="toasts" role="status" aria-live="polite">${t && html`<div class="toast" key=${t.id}><span>${t.text}</span>${t.action && html`<button onClick=${() => { t.action.do(); setT(null); }}>${t.action.name}</button>`}</div>`}</div>
    ${a && html`<${Sheet} title=${a.title} onClose=${() => answer(false)} small>
      ${a.text && html`<p>${a.text}</p>`}
      <div class="stack gap">
        <${Button} kind=${a.danger ? 'danger' : 'main'} onClick=${() => answer(true)}>${a.yes}<//>
        <${Button} kind="line" onClick=${() => answer(false)}>${a.no ?? 'Avbryt'}<//>
      </div><//>`}`;
}

/* ---------- komponenter ---------- */
import { Icon } from './art.js';
export { Icon };
export function Button({ kind = 'main', icon, arrow, children, onClick, silent, cls, ...rest }) {
  return html`<button type="button" class=${cx('btn', kind, arrow && 'arrow', cls)} onClick=${e => { if (!silent) { sound('trykk'); buzz(8); } onClick?.(e); }} ...${rest}>
    ${icon && html`<${Icon} n=${icon} />`}<span>${children}</span>${arrow && html`<${Icon} n="right" />`}</button>`;
}
export const IconButton = ({ n, label, onClick, cls, size, ...rest }) => html`<button type="button" class=${cx('iconbtn', cls)} aria-label=${label} title=${label} onClick=${onClick} ...${rest}><${Icon} n=${n} size=${size} /></button>`;

export function Screen({ title, left, right, back = true, foot, children, cls, onBack }) {
  return html`<div class=${cx('screen', cls)}>
    <header class="top">
      ${left ?? (back ? html`<${IconButton} n="back" label="Tilbake" cls="edge" onClick=${onBack ?? (() => nav.back())} />` : html`<i />`)}
      ${title && html`<h1>${title}</h1>`}<div class="right">${right}</div>
    </header>
    <main class="scroll">${children}</main>
    ${foot && html`<footer class="foot">${foot}</footer>`}
  </div>`;
}

// Ark fra bunnen. Fokus holdes inne, Escape og tilbake lukker.
export function Sheet({ title, onClose, children, foot, small }) {
  const ref = useRef();
  useBack(onClose);
  useEffect(() => {
    const before = document.activeElement; ref.current.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  const keys = e => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    if (e.key !== 'Tab') return;
    const f = [...ref.current.querySelectorAll('button:not(:disabled),input,select,textarea,a[href]')]; if (!f.length) return;
    if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === ref.current)) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  };
  return html`<div class="shade" onClick=${e => e.target === e.currentTarget && onClose()}>
    <section class=${cx('sheet', small && 'small')} role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${ref} onKeyDown=${keys}>
      <header><h2>${title}</h2><${IconButton} n="x" label="Lukk" cls="edge" onClick=${onClose} /></header>
      <div class="body">${children}</div>${foot && html`<footer>${foot}</footer>`}
    </section></div>`;
}
export const Row = ({ label, value, onClick, sub }) => html`<button type="button" class="row" onClick=${onClick}><span class="lab">${label}${sub && html`<small>${sub}</small>`}</span><b>${value}</b><${Icon} n="chev" size="18" /></button>`;
export const Toggle = ({ label, sub, on, onChange, disabled }) => html`<button type="button" role="switch" aria-checked=${on ? 'true' : 'false'} class="row toggle" disabled=${disabled} onClick=${() => { buzz(8); onChange(!on); }}><span class="lab">${label}${sub && html`<small>${sub}</small>`}</span><i class="switch"><i /></i></button>`;
export const Choice = ({ label, sub, value, options, onChange }) => html`<div class="choice"><div class="lab">${label}${sub && html`<small>${sub}</small>`}</div>
  <div class="chips" role="radiogroup" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" role="radio" aria-checked=${v === value ? 'true' : 'false'} class=${cx('chip', v === value && 'on')} onClick=${() => { buzz(8); onChange(v); }}>${t}</button>`)}</div></div>`;
export const Stepper = ({ label, sub, value, min = 0, max = 9, onChange }) => html`<div class="row stepper"><span class="lab">${label}${sub && html`<small>${sub}</small>`}</span>
  <span class="step"><${IconButton} n="minus" label=${'Færre: ' + label} disabled=${value <= min} onClick=${() => { buzz(8); onChange(value - 1); }} /><b aria-live="polite">${value}</b><${IconButton} n="plus" label=${'Flere: ' + label} disabled=${value >= max} onClick=${() => { buzz(8); onChange(value + 1); }} /></span></div>`;
export const Tabs = ({ value, options, onChange, label }) => html`<div class="tabs" role="tablist" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" role="tab" aria-selected=${v === value ? 'true' : 'false'} class=${v === value ? 'on' : ''} onClick=${() => onChange(v)}>${t}</button>`)}</div>`;
export const Empty = ({ title, text, children }) => html`<div class="empty"><h2>${title}</h2><p>${text}</p>${children}</div>`;
export const joinNames = list => new Intl.ListFormat('nb', { type: 'conjunction' }).format(list);
export const clockText = ms => { const s = Math.ceil(ms / 1000); return s > 60 ? `${Math.floor(s / 60)}.${String(s % 60).padStart(2, '0')}` : String(s); };
export const durationText = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'under ett minutt' : m === 1 ? '1 minutt' : `${m} minutter`; };
export const genitive = n => /[sxz]$/i.test(n) ? `${n}’` : `${n}s`;
