// Spillskjermene. De samme delene brukes på én mobil og på nett.
import { html, plain, useState, useEffect, useRef, useLayoutEffect, Button, IconButton, Sheet, cx, nav, ask, buzz, sound, useNow, useWakeLock, useBack, clockText, joinNames, lockTaps, genitive, toast } from './lib.js';
import { Icon, Avatar, CardBack, Mark, Star, RoleIcon } from './art.js';
import { RoleChip } from './setup.js';
import { db, patch, set } from '../store.js';
import { cardFor, countsLine, dealTurn, defenseTurn, hintTurn, isPaused, timeLeft, voteTurn } from '../core/game.js';
import { ROLES } from '../core/rules.js';
import { clean, hintProblem, HINT_PROBLEMS } from '../core/words.js';
import { abortLocal, play, startLocal } from '../local.js';

export const wordSize = (word, max = 3.1, min = 1.2) => {
  const longest = Math.max(...word.split(/[\s-]+/).map(w => [...w].length), 1);
  return `clamp(${min}rem, ${(100 / (longest * 0.6)).toFixed(1)}cqw, ${max}rem)`;
};

/* ---------- ramme ---------- */
export const Bars = ({ n, on }) => html`<div class="bars" aria-hidden="true">${Array.from({ length: n }, (_, i) => html`<i class=${i < on ? 'on' : ''} />`)}</div>`;
export function Stage({ left, right, bars, foot, children, menu, k }) {
  return html`<div class="screen play" key=${k}>
    <header class="top"><span class="mono">${left}</span><div class="right"><span class="mono">${right}</span>${menu && html`<${IconButton} n="more" label="Spillmeny" cls="edge" onClick=${menu} />`}</div></header>
    ${bars}<main class="scroll">${children}</main>${foot && html`<footer class="foot">${foot}</footer>`}
  </div>`;
}

export function Ring({ total, left, children, calm }) {
  const f = total ? Math.max(0, Math.min(1, left / total)) : 1, len = 2 * Math.PI * 106;
  return html`<div class=${cx('ring', total && left <= 0 && 'zero')}><svg class="r" viewBox="0 0 220 220" aria-hidden="true"><circle class="disc" cx="110" cy="110" r="102" /><circle cx="110" cy="110" r="106" /><circle class="now" cx="110" cy="110" r="106" stroke-dasharray=${len} stroke-dashoffset=${len * (1 - f)} /></svg><div class="in">${children}</div></div>`;
}
// clock = { total, paused, left(now) }
export function Timer({ clock, idle, onZero }) {
  const now = useNow(!!clock && !clock.paused), left = clock ? clock.left(now) : 0, rang = useRef(false);
  useEffect(() => { if (clock && left <= 0 && !rang.current) { rang.current = true; sound('tid'); buzz([30, 50, 30]); onZero?.(); } if (left > 0) rang.current = false; }, [left <= 0, !!clock]);
  if (!clock) return html`<${Ring}>${idle}<//>`;
  return html`<div role="timer" aria-label=${left > 0 ? `${Math.ceil(left / 1000)} sekunder igjen` : 'Tiden er ute'}><${Ring} total=${clock.total} left=${left}>
    ${left > 0 ? html`<strong>${clockText(left)}</strong><span class="mono">${Math.ceil(left / 1000) > 60 ? 'Minutter' : clock.paused ? 'Pause' : 'Sekunder'}</span>` : html`<strong style="font-size:1.7rem;max-width:5em;text-align:center">Tiden er ute</strong>`}<//></div>`;
}
export const localClock = t => t ? { total: t.total, paused: isPaused(t), left: now => timeLeft(t, now) } : null;

/* ---------- privat kort ---------- */
// Rollen står øverst og er det største på kortet. Så kommer ordet, og nederst en kort forklaring.
export function CardFace({ card }) {
  const word = (w, max) => html`<div class="word" style=${{ '--ws': wordSize(w, max) }}>${w}</div>`;
  return html`<div class=${cx('face-up', !card.role && 'unsure')} style=${{ '--rc': card.role ? `var(--r-${card.role})` : 'var(--accent)' }}>
    <header><span class="badge">${card.role ? html`<${RoleIcon} role=${card.role} size="30" />` : '?'}</span>
      <div class="who"><span class="mono">${card.role ? 'Du er' : 'Er du'}</span><h2 style=${{ '--n': Math.max(...card.label.split(/[ ]+/).map(w => w.length), card.role ? card.label.length : 0) * 0.62, '--max': card.role ? '2.7rem' : '1.9rem' }}>${card.label}</h2></div></header>
    <div class="cq">${card.kind === 'tomt' ? html`<p class="sayno">${card.title}</p>`
      : card.kind === 'to' ? html`<div class="two-words"><div><span class="mono">Sivile</span>${word(card.civ, 2)}</div><div><span class="mono">Imposter</span>${word(card.alt, 2)}</div></div>`
      : html`<span class="mono">Ditt ord</span>${word(card.word)}`}</div>
    <p class="job">${card.note}${card.tip && html` <b>Tips: ${card.tip}.</b>`}</p>
  </div>`;
}

// Kortet åpnes etter 350 ms og lukkes i samme øyeblikk som fingeren slipper.
export const HOLD_MS = 350;
export function SecretCard({ name, getCard, seen, onOpen, onClose, foot, below, after = 'Du kan se kortet igjen før du går videre.' }) {
  const [st, setSt] = useState('closed'), mode = db.settings.reveal, ref = useRef('closed'), timer = useRef(), auto = useRef();
  const to = s => { ref.current = s; setSt(s); };
  const close = () => {
    clearTimeout(timer.current); clearTimeout(auto.current);
    const was = ref.current; if (was === 'closed') return;
    to('closed');
    if (was === 'open') { onClose?.(); sound('kort'); }
  };
  const press = () => {
    if (ref.current !== 'closed') return;
    to('press'); clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (ref.current !== 'press' || document.hidden) return close();
      if (onOpen && onOpen() === false) return close();
      to('open'); sound('kort'); buzz(15);
      if (db.settings.reveal === 'trykk') auto.current = setTimeout(close, db.settings.autoClose * 1000);
    }, HOLD_MS);
  };
  useEffect(() => {
    const hide = () => close(), vis = () => document.hidden && close();
    addEventListener('blur', hide); addEventListener('pagehide', hide); document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('blur', hide); removeEventListener('pagehide', hide); document.removeEventListener('visibilitychange', vis); close(); };
  }, []);
  const hold = mode === 'hold' ? {
    onPointerDown: e => { if (e.button > 0 || e.isPrimary === false) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* eldre nettlesere */ } press(); },
    onPointerUp: close, onPointerCancel: close, onLostPointerCapture: close, onContextMenu: e => e.preventDefault(),
    onKeyDown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(); } }, onKeyUp: close, onBlur: close,
  } : {};
  const open = st === 'open';
  return html`<div class=${cx('mid', open && 'isopen')} style="flex:1">
      <h1 class=${[...name].length > 12 ? 'long' : open || seen ? 'big' : 'huge'}>${name}</h1>
      <div class="cardspot"><div class=${cx('flip', st === 'press' && 'press')} ...${hold}>${open ? html`<${CardFace} card=${getCard()} />` : html`<${CardBack} />`}</div></div>
      <p class=${open ? '' : 'note'} style="min-height:1.5em;font-size:1rem">${open ? html`<b>${mode === 'hold' ? 'Slipp for å skjule' : 'Kortet skjules snart av seg selv'}</b>` : below}</p>
    </div>
    <div class="stack gap cardfoot">
      ${seen && html`<div key="next" class="later" style=${open || st === 'press' ? { visibility: 'hidden' } : null}>${foot}</div>`}
      ${mode === 'hold'
        ? html`<button key="hold" type="button" class=${cx('btn', open ? 'open' : seen ? 'line' : 'main')} style="touch-action:none" ...${hold}><span>${open ? 'Kortet er åpent' : seen ? 'Hold for å se igjen' : 'Hold for å se'}</span></button>`
        : html`<button key="tap" type="button" class=${cx('btn', open ? 'open' : seen ? 'line' : 'main')} onClick=${() => open ? close() : press()}><span>${open ? 'Skjul' : seen ? 'Vis igjen' : 'Vis'}</span></button>`}
      ${open || seen ? html`<p class="note" style="text-align:center;min-height:48px;display:grid;place-items:center">${after}</p>`
        : html`<button type="button" class="btn quiet" onClick=${() => { close(); patch('settings', { reveal: mode === 'hold' ? 'trykk' : 'hold' }); }}>${mode === 'hold' ? 'Trykk for å vise i stedet' : 'Hold for å se i stedet'}</button>`}
    </div>`;
}

/* ---------- stemmeseddel og gjetning ---------- */
export function Ballot({ candidates, onCast, busy }) {
  const [pick, setPick] = useState(null), sent = useRef(false);
  const cast = () => { if (!pick || sent.current) return; sent.current = true; if (onCast(pick) === false) sent.current = false; };
  return { list: html`<div class="picks" role="radiogroup" aria-label="Kandidater" style="width:100%">${candidates.map(p => html`<button type="button" class="pick" role="radio" aria-checked=${pick === p.id ? 'true' : 'false'} key=${p.id} onClick=${() => { setPick(p.id); buzz(8); }}><${Avatar} p=${p} size="38" /><b style="text-align:left">${p.name}</b><span class="tick"><${Icon} n="check" size="15" /></span></button>`)}</div>`,
    button: html`<p class="note" style="text-align:center">Du kan endre valget før du bekrefter.</p><${Button} arrow disabled=${!pick || busy} onClick=${cast}>Bekreft stemme<//>` };
}
export function GuessForm({ onLock }) {
  const [text, setText] = useState(''), [check, setCheck] = useState(false), t = clean(text), sent = useRef(false);
  const lock = () => { if (sent.current) return; sent.current = true; onLock(t); };
  if (check) return html`<div class="mid"><p class="sub">Du svarer</p><p class="guess" style="font-size:2.3rem;color:var(--head)">${t}</p><p>Du har bare dette ene forsøket. Sjekk skrivemåten.</p></div>
    <div class="stack gap cardfoot"><${Button} icon="lock" onClick=${lock}>Lås svaret<//><${Button} kind="line" onClick=${() => setCheck(false)}>Endre<//></div>`;
  return html`<form class="mid" style="flex:1" onSubmit=${e => { e.preventDefault(); document.activeElement?.blur(); if (t) setCheck(true); }}>
      <label class="big" style="font-family:var(--display);font-weight:700;color:var(--head);line-height:1.15" for="gjett">Hva var ordet til de sivile?</label>
      <input id="gjett" name="svar-${Math.floor(performance.timeOrigin)}" class="field" style="text-align:center;font:700 1.5rem/1.2 var(--word)" value=${text} maxlength="60" autocomplete="off" ref=${plain} autocapitalize="off" spellcheck=${false} data-lpignore="true" enterkeyhint="done" onInput=${e => setText(e.target.value)} />
      <p>Store og små bokstaver er det samme.</p>
      <button type="submit" class="btn main" disabled=${!t}><span>Se over svaret</span></button></form>`;
}

const STARTERS = ['Hvilke to hint passer dårligst sammen?', 'Hvem brukte lengst tid på å finne et ord?', 'Hvilket hint kunne passet til hva som helst?', 'Hvem har vært stille lenge?', 'Hvilket hint overrasket dere mest?', 'Hvem vil forklare hintet sitt?', 'Hvem har dere glemt å snakke om?', 'Hvilket hint var tryggest?', 'Er det noen som bare hang seg på et annet hint?', 'Hvem ville du stolt på akkurat nå?'];
export const starterFor = (id, round) => STARTERS[([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) + round) % STARTERS.length]; // Nytt spørsmål i hver runde.
export const HintList = ({ hints, players, round, onPick, quote }) => html`<div class="hints">${hints.map((h, i) => { const p = players.find(x => x.id === h.pid); const body = html`<${Avatar} p=${p} size="32" symbol=${false} /><b>${h.text}</b><small>${p.name}${round ? '' : `, runde ${h.round}`}</small>`; return onPick ? html`<button type="button" class="hintline" key=${i} style=${quote === i ? 'box-shadow:inset 0 0 0 1.5px var(--link)' : ''} onClick=${() => onPick(h, i)}>${body}<${Icon} n="quote" size="18" /></button>` : html`<div class="hintline" key=${i}>${body}</div>`; })}</div>`;
export const Crowd = ({ players, active, size = 50 }) => html`<div class="crowd">${players.map(p => html`<span class=${cx('face', !active.includes(p.id) && 'gone')} key=${p.id}><${Avatar} p=${p} size=${size} />${p.name}</span>`)}</div>`;

/* ---------- lokalspill ---------- */
const player = (s, id) => s.players.find(p => p.id === id);
export function Local() {
  const live = db.live, [menu, setMenu] = useState(false);
  useBack(() => setMenu(true), !!live);
  useWakeLock(!!live);
  useEffect(() => {
    const vis = () => { const g = db.live?.game; if (document.hidden && g?.timer && !isPaused(g.timer) && timeLeft(g.timer, Date.now()) > 0) play('pause'); };
    document.addEventListener('visibilitychange', vis); return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  if (!live) return html`<div class="screen" />`;
  const s = live.game, open = () => setMenu(true);
  const view = live.paused ? html`<${Resume} s=${s} live=${live} />` : html`<${Phase} s=${s} menu=${open} key=${s.phase + s.n} />`;
  return html`${view}${menu && html`<${GameMenu} s=${s} onClose=${() => setMenu(false)} />`}`;
}
function Resume({ s, live }) {
  return html`<${Stage} left="Pause" right=${`Runde ${s.round}`} foot=${html`<${Button} arrow onClick=${() => { set('live', { ...db.live, paused: false }); lockTaps(); }}>Fortsett partiet<//><${Button} kind="quiet" onClick=${quit}>Avslutt partiet<//>`}>
    <div class="mid"><${Mark} size="96" /><h1 class="big">Partiet venter på dere</h1><p class="sub">Ingen kort er åpne. Dere fortsetter der dere slapp.</p><${Crowd} players=${s.players} active=${s.active} size="44" /></div><//>`;
}
async function quit() {
  if (await ask({ title: 'Avslutte partiet?', text: 'Partiet blir borte og gir ingen poeng.', yes: 'Avslutt partiet', no: 'Spill videre', danger: true })) { nav.root('hjem'); abortLocal(); return true; }
}
// Har noen glemt ordet, kan de se sitt eget kort igjen fra menyen. Bare de som alt har sett kortet sitt og fortsatt er med, står i listen.
// Mens Mr. White gjetter, er valget borte, for da sitter hen alene med mobilen.
const mayPeek = s => s.phase === 'sistesjanse' ? [] : s.active.filter(id => s.phase !== 'utdeling' || s.step.done.includes(id));
function Peek({ s, pid, setPid, onClose }) {
  const [seen, setSeen] = useState(false), p = pid && player(s, pid), who = useRef(null);
  useLayoutEffect(() => { document.querySelector('.sheet')?.focus({ preventScroll: true }); }, [pid]); // Før noen rekker å holde på kortet.
  useEffect(() => { // Klokken står mens noen ser.
    const t = db.live?.game.timer; if (!t || isPaused(t) || timeLeft(t, Date.now()) <= 0) return;
    play('pause'); return () => { const x = db.live?.game.timer; if (x && isPaused(x) && !db.live.paused) play('resume'); };
  }, []);
  // Etterpå får alle vite hvem som så, så ingen kan titte på andres kort i smug.
  useEffect(() => () => { if (who.current) toast(`${who.current} så på kortet sitt.`); }, []);
  if (p) return html`<div class="mycard again" key=${pid}><${SecretCard} name=${p.name} getCard=${() => cardFor(s, pid)} seen=${seen} onOpen=${() => { who.current = p.name; setSeen(true); }}
    below=${`Bare ${p.name} skal se kortet.`} after="Samme kort som før." foot=${html`<${Button} onClick=${onClose}>Skjul og spill videre<//>`} /></div>`;
  return html`<p>Velg navnet ditt. Bare du skal se på skjermen.</p>
    <div class="picks">${mayPeek(s).map(id => html`<button type="button" class="pick" key=${id} onClick=${() => { setPid(id); buzz(8); }}><${Avatar} p=${player(s, id)} size="38" /><b style="text-align:left">${player(s, id).name}</b><${Icon} n="chev" size="18" /></button>`)}</div>`;
}
function GameMenu({ s, onClose }) {
  const [peek, setPeek] = useState(false), [pid, setPid] = useState(null);
  if (peek) return html`<${Sheet} title=${pid ? 'Kortet ditt' : 'Hvem har glemt ordet?'} onClose=${onClose}><${Peek} s=${s} pid=${pid} setPid=${setPid} onClose=${onClose} /><//>`;
  const again = async () => { if (await ask({ title: 'Dele ut på nytt?', text: 'Partiet avbrytes uten poeng, og alle får nye kort.', yes: 'Del ut nye kort', danger: true })) { onClose(); abortLocal(); if (startLocal()) nav.root('oppsett', { start: true }); } };
  return html`<${Sheet} title="Spillmeny" onClose=${onClose}>
    <p>${countsLine(s)}</p>
    <div class="stack gap"><${Button} onClick=${onClose}>Spill videre<//>
      ${mayPeek(s).length > 0 && html`<${Button} kind="line" icon="card" onClick=${() => setPeek(true)}><span class="two">Se kortet ditt igjen<small>Hvis du har glemt ordet</small></span><//>`}
      <${Button} kind="line" onClick=${() => patch('settings', { sound: !db.settings.sound })}>${db.settings.sound ? 'Slå av lyden' : 'Slå på lyden'}<//>
      <${Button} kind="line" onClick=${again}>Avbryt og del ut på nytt<//>
      <${Button} kind="quiet" onClick=${async () => { if (await quit()) onClose(); }}>Avslutt partiet<//></div><//>`;
}

function Phase({ s, menu }) {
  return { utdeling: Deal, hint: Hint, diskusjon: Discuss, avstemning: Vote, opptelling: Tally, forsvar: Defense, eliminert: Out, sistesjanse: Last, feilgjett: Wrong }[s.phase]?.({ s, menu }) ?? null;
}

function Deal({ s, menu }) {
  const pid = dealTurn(s), p = player(s, pid), i = s.step.done.length + 1, n = s.active.length, seen = s.step.seen;
  return html`<${Stage} left=${s.step.open ? 'Privat kort' : 'Utdeling'} right=${`${i} av ${n}`} menu=${!s.step.open && menu} bars=${html`<${Bars} n=${n} on=${i} />`}>
    <p class="sub" style=${{ visibility: s.step.open ? 'hidden' : 'visible', marginBottom: '-4px' }}>${seen ? 'Kortet tilhører' : 'Gi mobilen til'}</p>
    <${SecretCard} name=${p.name} getCard=${() => cardFor(s, pid)} seen=${seen} onOpen=${() => play('open', { pid })} onClose=${() => play('close')}
      below=${s.rules.namedVotes && !s.rules.simple ? html`Bare ${p.name} skal se kortet. Stemmene vises med navn etter partiet.` : `Bare ${p.name} skal se kortet.`}
      foot=${html`<${Button} arrow onClick=${() => play('confirm', { pid })}>Skjul og gå videre<//>`} />
  <//>`;
}

function Hint({ s, menu }) {
  const pid = hintTurn(s), p = player(s, pid), i = s.step.i, n = s.order.length, next = s.order[i + 1], [text, setText] = useState('');
  const clock = localClock(s.timer), lastRound = s.votes.at(-1), t = clean(text), warn = t ? hintProblem(t, s.hints.map(h => h.text)) : null;
  if (!s.step.ready && s.rules.simple) return html`<${Stage} left=${`Runde ${s.round}`} right=${`${n} spillere`} menu=${menu} foot=${html`<${Button} arrow onClick=${() => play('talk')}>Alle har gitt hint<//>`}>
    <div class="mid"><p class="sub">${s.round === 1 ? 'Legg mobilen på bordet' : 'Ny runde, nye hint'}</p><${Avatar} p=${p} size="104" /><h1 class="big">${p.name} begynner</h1><p>Si ett ord hver, i denne rekkefølgen.${s.rules.category === 'offentlig' ? html` Kategorien er <b>${s.words.category}</b>.` : ''}</p>
      <div class="crowd">${s.order.map(id => html`<span class="face" key=${id}><${Avatar} p=${player(s, id)} size="44" />${player(s, id).name}</span>`)}</div><p class="note">${countsLine(s)}.</p></div><//>`;
  if (!s.step.ready) return html`<${Stage} left=${`Runde ${s.round}`} right=${`${n} spillere`} menu=${menu} foot=${html`<${Button} arrow onClick=${() => play('begin')}>Start runden<//>`}>
    <div class="mid"><h1 class="big">${s.round === 1 ? 'Legg mobilen midt på bordet' : 'Ny runde, nye hint'}</h1><p class="sub"><b>${p.name}</b> begynner.${s.rules.category === 'offentlig' ? html` Kategorien er <b>${s.words.category}</b>.` : ''}</p>
      <div class="crowd" style="margin-top:8px">${s.order.map((id, k) => html`<span class="face" key=${id}><${Avatar} p=${player(s, id)} size=${k ? 44 : 58} />${player(s, id).name}</span>`)}</div>
      <p class="note">${s.round === 1 ? countsLine(s) + '.' : 'Alle beholder ordet sitt. Ingen hint kan gjentas.'}</p></div><//>`;
  return html`<${Stage} left=${`Runde ${s.round}`} right=${`Hint ${i + 1} av ${n}`} menu=${menu} bars=${html`<${Bars} n=${n} on=${i + 1} />`}
    foot=${html`<${Button} arrow onClick=${() => play('next', { pid, text: t })}>${next ? 'Neste spiller' : 'Start diskusjon'}<//>
      ${clock ? html`<${Button} kind="text" onClick=${() => play(clock.paused ? 'resume' : 'pause')}>${clock.paused ? 'Fortsett klokken' : 'Sett på pause'}<//>` : i > 0 && html`<${Button} kind="quiet" icon="undo" onClick=${() => play('back')}>Tilbake til ${player(s, s.order[i - 1]).name}<//>`}`}>
    <div class="mid"><div><h1 class="big">Din tur, ${p.name}</h1><p class="sub" style="margin-top:6px">Si ett ord.</p></div>
      <${Timer} clock=${clock} idle=${html`<${Avatar} p=${p} size="116" />`} />
      ${s.rules.hintLog && html`<div style="width:100%"><input id="hintord" class="field" style="text-align:center" value=${text} maxlength="60" placeholder="Noter hintet" aria-label=${`Hintet til ${p.name}`} autocomplete="off" ref=${plain} spellcheck=${false} enterkeyhint="done" onInput=${e => setText(e.target.value)} onKeyDown=${e => e.key === 'Enter' && e.target.blur()} />${warn && html`<p class="err" style="margin-top:6px">${HINT_PROBLEMS[warn]}</p>`}</div>`}
      <p>${next ? html`Neste spiller er ${player(s, next).name}` : 'Siste hint i runden'}${s.rules.category === 'offentlig' ? html`<br /><span class="note">Kategori: ${s.words.category}</span>` : ''}</p></div><//>`;
}

function Discuss({ s, menu }) {
  const clock = localClock(s.timer), first = player(s, s.active[0]), now = useNow(!!clock && !clock.paused, 500), over = clock && clock.left(now) <= 0, hints = s.hints;
  return html`<${Stage} left=${`Runde ${s.round}`} right="Diskusjon" menu=${menu} foot=${html`<${Button} arrow onClick=${() => play('vote')}>Gå til avstemning<//>
      ${clock && html`<div class="pair"><${Button} kind="line" onClick=${() => play('more')}>+30 sek<//><${Button} kind="line" disabled=${over} onClick=${() => play(clock.paused ? 'resume' : 'pause')}>${clock.paused ? 'Fortsett' : 'Pause'}<//></div>`}`}>
    <div class="mid"><h1 class="big">Hvem bløffer?</h1>
      ${clock && html`<${Timer} clock=${clock} />`}
      ${over && html`<p class="lead"><b>${s.rules.simple ? 'Gjør dere klare til å peke.' : `Gi mobilen til ${first.name}, som stemmer først.`}</b></p>`}
      ${!over && html`<p class="starter">${starterFor(s.id, s.round)}</p>`}
      <${Crowd} players=${s.players.filter(p => s.active.includes(p.id))} active=${s.active} size="44" />
      ${hints.length > 0 && html`<div style="width:100%"><h2 class="sec">Alle hintene</h2><${HintList} hints=${hints} players=${s.players} /></div>`}</div><//>`;
}

// Nøytral overlevering. Hverken roller eller tidligere valg finnes på skjermen.
export const Handover = ({ left, right, p, note, button, onGo, menu, bars }) => html`<${Stage} left=${left} right=${right} menu=${menu} bars=${bars} foot=${html`<${Button} arrow onClick=${onGo}>${button}<//>`}>
  <div class="mid"><p class="sub">Gi mobilen til</p><h1 class="huge">${p.name}</h1><div class="cardspot low"><div class="flip"><${CardBack} tone="b" /></div></div><p>${note}</p></div><//>`;

// Enkel runde: alle peker samtidig, og én trykker på den som fikk flest fingre.
function Point({ s, menu }) {
  const st = s.step, [on, setOn] = useState([]), flip = id => { setOn(on.includes(id) ? on.filter(x => x !== id) : [...on, id]); buzz(8); };
  return html`<${Stage} left=${st.ballot === 2 ? 'Omvalg' : 'Avstemning'} right=${`Runde ${s.round}`} menu=${menu} foot=${html`<p class="note" style="text-align:center">Ble det likt, velger dere alle som fikk flest.</p><${Button} arrow disabled=${!on.length} onClick=${() => { if (play('point', { targets: on })) sound('avslor'); }}>${!on.length ? 'Velg en spiller' : on.length === 1 ? `Stem ut ${player(s, on[0]).name}` : 'Det ble likt'}<//>`}>
    <div style="width:100%;text-align:left;margin-bottom:18px"><h1 style="font-size:1.75rem">Tell til tre og pek</h1><p style="margin-top:6px">Hvem fikk flest fingre?</p></div>
    <div class="picks" role="group" aria-label="Kandidater" style="width:100%">${st.candidates.map(id => player(s, id)).map(p => html`<button type="button" class="pick" role="checkbox" aria-checked=${on.includes(p.id) ? 'true' : 'false'} key=${p.id} onClick=${() => flip(p.id)}><${Avatar} p=${p} size="38" /><b style="text-align:left">${p.name}</b><span class="tick"><${Icon} n="check" size="15" /></span></button>`)}</div><//>`;
}
function Vote({ s, menu }) {
  if (s.step.point) return html`<${Point} s=${s} menu=${menu} />`;
  const st = s.step, pid = voteTurn(s), p = player(s, pid), n = s.active.length, bars = html`<${Bars} n=${n} on=${st.voted.length + 1} />`;
  const cands = st.candidates.filter(c => c !== pid).map(c => player(s, c));
  if (!st.open) return html`<${Handover} left=${st.ballot === 2 ? 'Omvalg' : 'Hemmelig stemme'} right=${`${st.voted.length + 1} av ${n}`} p=${p} menu=${menu} bars=${bars} note=${st.ballot === 2 ? `Bare ${joinNames(st.candidates.map(c => player(s, c).name))} står på listen nå.` : `Bare ${p.name} skal se stemmeseddelen.`} button=${`Jeg er ${p.name}`} onGo=${() => play('open', { pid })} />`;
  return html`<${VoteOpen} s=${s} p=${p} cands=${cands} />`;
}
function VoteOpen({ s, p, cands }) {
  const b = Ballot({ candidates: cands, onCast: t => play('cast', { pid: p.id, target: t }) }), clock = localClock(s.timer);
  useEffect(() => { // Bytter noen app midt i stemmen, dekkes seddelen til.
    const vis = () => { if (document.hidden && db.live?.game.phase === 'avstemning') set('live', { ...db.live, game: { ...db.live.game, step: { ...db.live.game.step, open: false } } }); };
    document.addEventListener('visibilitychange', vis); return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  return html`<${Stage} left="Hemmelig stemme" right=${p.name} foot=${b.button}>
    <div style="width:100%;text-align:left;margin-bottom:18px"><h1 style="font-size:1.75rem">Hvem mistenker du?</h1><p style="margin-top:6px">Bare du kan se valget ditt.</p>${clock && html`<${VoteClock} clock=${clock} />`}</div>${b.list}<//>`;
}
export function VoteClock({ clock }) {
  const left = clock.left(useNow(!clock.paused, 300));
  return html`<p class="note" role="timer">${left > 0 ? `${Math.ceil(left / 1000)} sekunder igjen` : 'Tiden er ute. Ta den tiden du trenger for å bekrefte.'}</p>`;
}

export function TallyView({ s, top, ballot, shown, onShow, onNext, joke, menu, right, waiting }) {
  const names = top?.map(id => player(s, id));
  if (!shown) return html`<${Stage} left=${`Runde ${s.round}`} right=${right ?? 'Opptelling'} menu=${menu} foot=${onShow ? html`<${Button} arrow onClick=${() => { onShow(); sound('avslor'); buzz([15, 40, 15]); }}>Vis resultatet<//>` : waiting}>
    <div class="mid"><h1 class="big">Alle har stemt</h1><p class="sub">Legg mobilen midt på bordet.</p><div class="cardspot low"><div class="flip"><${CardBack} /></div></div></div><//>`;
  const one = names.length === 1;
  return html`<${Stage} left=${`Runde ${s.round}`} right=${right ?? 'Opptelling'} menu=${menu} foot=${onNext ? html`<${Button} arrow onClick=${onNext}>${one ? 'Fortsett' : ballot === 1 && !joke ? 'Start forsvar' : 'Fortsett'}<//>` : waiting}>
    <div class="mid reveal">${one ? html`<p class="sub">Flest stemmer</p><${Avatar} p=${names[0]} size="132" /><h1 class="huge">${names[0].name}</h1>`
      : html`<p class="sub">Likt antall stemmer</p><div class="crowd">${names.map(p => html`<${Avatar} p=${p} size="84" key=${p.id} />`)}</div><h1 class="big">${joinNames(names.map(p => p.name))}</h1><p>${ballot === 1 ? 'De får 15 sekunder hver til å forsvare seg. Så stemmer dere på nytt.' : 'Det ble likt igjen. Ingen ryker denne runden.'}</p>`}</div><//>`;
}
const Tally = ({ s, menu }) => html`<${TallyView} s=${s} top=${s.step.shown ? s.step.top : null} ballot=${s.step.ballot} shown=${s.step.shown} joke=${false} menu=${menu} onShow=${() => play('show')} onNext=${() => play('next')} />`;

function Defense({ s, menu }) {
  const p = player(s, defenseTurn(s)), next = s.step.order[s.step.i + 1], clock = localClock(s.timer);
  return html`<${Stage} left="Forsvar" right=${`${s.step.i + 1} av ${s.step.order.length}`} menu=${menu} bars=${html`<${Bars} n=${s.step.order.length} on=${s.step.i + 1} />`}
    foot=${html`<${Button} arrow onClick=${() => play('next')}>${next ? `Neste: ${player(s, next).name}` : 'Stem på nytt'}<//><${Button} kind="text" onClick=${() => play(clock.paused ? 'resume' : 'pause')}>${clock.paused ? 'Fortsett klokken' : 'Sett på pause'}<//>`}>
    <div class="mid"><h1 class="big">${p.name} forsvarer seg</h1><p class="sub">Hvorfor skal ${p.name} få bli?</p><${Timer} clock=${clock} /></div><//>`;
}

export function OutView({ s, p, role, foot, menu }) {
  return html`<${Stage} left=${`Runde ${s.round}`} right="Ute" menu=${menu} foot=${foot}><div class="mid reveal"><${Avatar} p=${p} size="112" /><h1 class="big">${p.name} er ute</h1>
    ${role ? html`<span style="font-size:1.25rem"><${RoleChip} role=${role} /></span><p>${role === 'sivil' ? 'Dere stemte ut en av deres egne.' : 'Ordet er fortsatt hemmelig.'}</p>` : html`<p>Rollen blir ikke vist før partiet er over.</p>`}</div><//>`;
}
const Out = ({ s, menu }) => html`<${OutView} s=${s} p=${player(s, s.step.pid)} role=${s.rules.revealRoles ? s.roles[s.step.pid] : null} menu=${menu} foot=${html`<${Button} arrow onClick=${() => play('next')}>Fortsett<//>`} />`;

function Last({ s, menu }) { return html`<${LastChance} s=${s} menu=${menu} />`; }
function LastChance({ s, menu }) {
  const p = player(s, s.step.pid), [open, setOpen] = useState(false);
  if (!open) return html`<${Stage} left=${`Runde ${s.round}`} right="Mr. White" menu=${menu} foot=${html`<${Button} arrow onClick=${() => { setOpen(true); lockTaps(); }}>Jeg er ${p.name}<//>`}>
    <div class="mid reveal"><${Avatar} p=${p} size="104" /><h1 class="big">${p.name} har én siste sjanse</h1><p class="sub">Gi mobilen til ${p.name}. Bare ${p.name} skal skrive.</p></div><//>`;
  return html`<${Stage} left="Siste sjanse" right=${p.name}><${GuessForm} onLock=${text => play('guess', { pid: p.id, text })} /><//>`;
}
export const WrongView = ({ s, p, foot, menu }) => html`<${Stage} left=${`Runde ${s.round}`} right="Mr. White" menu=${menu} foot=${foot}><div class="mid reveal"><${Avatar} p=${p} size="96" cls="gone" /><h1 class="big">Det var feil</h1><p class="sub">${p.name} er ute av partiet. Ordet er fortsatt hemmelig.</p></div><//>`;
const Wrong = ({ s, menu }) => html`<${WrongView} s=${s} p=${player(s, s.step.pid)} menu=${menu} foot=${html`<${Button} arrow onClick=${() => play('next')}>Fortsett<//>`} />`;
