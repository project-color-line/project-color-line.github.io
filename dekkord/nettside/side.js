// Prøvekortet øverst, og installasjon. Resten av siden virker uten JavaScript.
const $ = id => document.getElementById(id), card = $('kort'), front = $('forside');

/* ---------- prøvekortet ---------- */
const NAMES = ['Olav', 'Henrik', 'Sara', 'Ida', 'Jonas', 'Nora'], PAIRS = [['Vaffel', 'Pannekake'], ['Kaffe', 'Te'], ['Hytte', 'Lavvo'], ['Troll', 'Nisse'], ['Lefse', 'Lompe']];
const ROLES = {
  sivil: ['Sivil', 'De fleste har samme ord som deg. Finn den som bløffer.'],
  imposter: ['Imposter', 'De andre har et ord som ligner. Lat som du har det samme.'],
  mrwhite: ['Mr. White', 'Lytt til de andre og bløff deg gjennom runden.'],
};
let turn = 0, round = [], pair = PAIRS[0], open = false, timer, pressedAt = 0;
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const deal = () => { pair = PAIRS[Math.floor(turn / NAMES.length) % PAIRS.length]; round = shuffle(['sivil', 'sivil', 'sivil', 'sivil', 'imposter', 'mrwhite']); };
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const icon = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#r-' + id); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };
function show() {
  const role = round[turn % NAMES.length], [name, job] = ROLES[role], word = role === 'imposter' ? pair[1] : pair[0];
  front.className = 'front ' + role;
  front.replaceChildren(el('span', 'who', el('span', 'badge', icon(role)), el('span', '', 'Du er ', el('b', '', name))), role === 'mrwhite' ? el('span', 'word none', el('b', '', 'Du har ikke fått noe ord.')) : el('span', 'word', 'Ditt ord ', el('b', '', word)), el('span', 'job', job));
  open = true; card.classList.remove('press'); card.classList.add('open'); card.setAttribute('aria-pressed', 'true'); $('hjelp').textContent = 'Slipp for å skjule det'; navigator.vibrate?.(12);
}
function hide() {
  clearTimeout(timer); card.classList.remove('press'); if (!open) return;
  open = false; card.classList.remove('open'); card.setAttribute('aria-pressed', 'false'); turn++; if (turn % NAMES.length === 0) deal();
  const next = NAMES[turn % NAMES.length]; $('tur').querySelector('b').textContent = next; card.querySelector('.sr').textContent = 'Kortet til ' + next; $('hjelp').textContent = 'Hold på kortet for å se det';
  setTimeout(() => { if (!open) front.replaceChildren(); }, 380);
}
const press = () => { if (open) return; clearTimeout(timer); pressedAt = performance.now(); card.classList.add('press'); timer = setTimeout(show, 220); };
deal();
card.addEventListener('pointerdown', e => { if (e.button > 0 || !e.isPrimary) return; if (e.pointerType === 'mouse') card.setPointerCapture(e.pointerId); press(); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) card.addEventListener(t, () => { if (!open && t === 'pointerup' && performance.now() - pressedAt < 220) $('hjelp').textContent = 'Hold litt lenger'; hide(); });
card.addEventListener('contextmenu', e => e.preventDefault());
card.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(); } });
card.addEventListener('keyup', hide);
// Skjermlesere sender bare et klikk. Da åpnes kortet, og neste klikk lukker det.
card.addEventListener('click', e => { if (e.detail === 0 && performance.now() - pressedAt > 400) open ? hide() : show(); });

/* ---------- appen ---------- */
const os = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : null;
if (os) { const box = $('telefoner'); box.prepend(box.querySelector(`[data-os="${os}"]`)); }
let ask = null; const install = $('installer');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; install.hidden = false; });
addEventListener('appinstalled', () => { install.hidden = true; });
install.querySelector('button').addEventListener('click', async () => { const a = ask; ask = null; install.hidden = true; await a?.prompt(); });
try { if (isSecureContext) navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* Noen rammer sperrer dette. */ }
