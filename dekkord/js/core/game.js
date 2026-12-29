// Regelmotoren. Én bestemt fase om gangen, og bare gyldige handlinger slipper gjennom.
// Brukes både av lokalspillet og av serveren. Ingen DOM, ingen klokke og ingen tilfeldighet utenom det som sendes inn.
import { assignRoles, chaosCounts, eitherBad, hintSeconds, isBad, isBlind, modeById, needsPair, resolveCounts, ROLES, rosterText, setupProblem, shuffle, SPECIAL } from './rules.js';
import { clean, guessIsRight, hintProblem, HINT_PROBLEMS } from './words.js';

export const DEFENSE_SECONDS = 15;
export class GameError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message = 'Handlingen gjelder ikke akkurat nå.') => { throw new GameError(code, message); };

/* ---------- klokke ---------- */
const newTimer = (s, now) => s > 0 ? { total: s * 1000, endsAt: now + s * 1000, left: null } : null;
export const timeLeft = (t, now) => !t ? null : Math.max(0, t.endsAt == null ? t.left : t.endsAt - now);
export const isPaused = t => !!t && t.endsAt == null;
const pauseTimer = (t, now) => t && t.endsAt != null ? { ...t, left: timeLeft(t, now), endsAt: null } : t;
const resumeTimer = (t, now) => t && t.endsAt == null ? { ...t, endsAt: now + t.left, left: null } : t;

/* ---------- start ---------- */
// Gjengens siste partier, det siste først. Uten dem ville trekningen kunne gi den samme spilleren samme rolle gang på gang.
export const remember = (past, s) => [{ roles: s.joke ? {} : s.roles, start: s.starter, targets: Object.values(s.targets) }, ...(Array.isArray(past) ? past : [])].slice(0, 8);

// Trekker rolleantallet før utdeling, slik at ordtrekningen vet om modusen trenger ett eller to ord.
// «pairs» er usann når det ikke finnes flere ordpar å trekke.
export function planGame(rules, n, rng, { joke = false, past = [], pairs = true } = {}) {
  const problem = setupProblem(rules, n);
  if (problem) fail('oppsett', problem);
  if (modeById(rules.mode).joke) return { joke: true, counts: { mrwhite: n }, needPair: false };
  if (joke) return { joke: true, each: true, counts: { imposter: n }, needPair: false };
  const counts = resolveCounts(rules, n) ?? chaosCounts(n, rng, { special: rules.chaosSpecial });
  if (eitherBad(rules, n) && pairs) {
    const [a, b] = past.map(g => Object.values(g.roles ?? {}).find(r => r === 'imposter' || r === 'mrwhite')), white = a && a === b ? 1 : 0.65;
    if (rng() < (!a ? 0.5 : a === 'mrwhite' ? white : 1 - white)) Object.assign(counts, { imposter: 1, mrwhite: 0 });
  }
  return { joke: false, counts, needPair: needsPair(counts) };
}

export function createGame({ id, players, rules, plan, word, rng, now, past = [], device = 'en', written = false, forceRoles = null, forceStart = null }) {
  const ids = players.map(p => p.id);
  if (new Set(ids).size !== ids.length) fail('oppsett', 'To spillere har samme ID.');
  const { joke, counts, needPair } = plan;
  if ((!joke && !word) || (plan.each && word?.each?.length !== ids.length)) fail('ord', 'Det finnes ikke noe ord å dele ut.');
  const roles = forceRoles ?? assignRoles(ids, counts, rng, past);
  const s = {
    v: 1, id, device, written, players: players.map(({ id, name, color, symbol }) => ({ id, name, color, symbol })),
    rules, joke, counts, roles,
    // Tullerunden har ingen fasit, men beholder en kategori slik at skjermene ser ut som i et vanlig parti.
    words: joke ? { pairId: null, category: word?.category ?? null, civ: null, alt: null, ok: [], ...(plan.each ? { each: Object.fromEntries(ids.map((p, i) => [p, word.each[i]])) } : {}) }
      : { pairId: word.pairId, category: word.category, civ: word.civ, alt: needPair ? word.alt : null, ok: word.ok ?? [] },
    protects: {}, targets: {}, bounty: [],
    round: 1, active: ids, out: [], starter: null, order: [],
    phase: 'utdeling', step: { done: [], seen: false, open: false }, n: 0,
    hints: [], votes: [], guesses: [], timer: null, startedAt: now, endedAt: null, result: null,
  };
  const imps = ids.filter(p => roles[p] === 'imposter');
  for (const p of ids) {
    if (roles[p] === 'livvakt') s.protects[p] = imps[Math.floor(rng() * imps.length)];
    if (roles[p] === 'jeger') {
      const all = rules.mode === 'duell' ? imps : ids.filter(x => x !== p && roles[x] !== 'jeger'), fresh = all.filter(x => !past[0]?.targets?.includes(x)), list = fresh.length ? fresh : all;
      s.targets[p] = list[Math.floor(rng() * list.length)];
    }
  }
  s.starter = forceStart ?? pickStart(s, rng, past.map(g => g.start));
  s.order = roundOrder(s, rng);
  return s;
}

// «recent» er de siste som begynte, den siste først. Halve bordet får begynne før noen får gjøre det igjen.
function pickStart(s, rng, recent) {
  let list = s.active;
  if (s.round === 1 && !s.rules.whiteCanStart && !s.joke) {
    const others = list.filter(p => s.roles[p] !== 'mrwhite');
    if (others.length) list = others;
  }
  for (let k = Math.max(1, Math.floor((s.active.length - 1) / 2)); k > 0; k--) {
    const fresh = list.filter(p => !recent.slice(0, k).includes(p));
    if (fresh.length) { list = fresh; break; }
  }
  return list[Math.floor(rng() * list.length)];
}
function roundOrder(s, rng) {
  if (s.rules.order === 'tilfeldig') return [s.starter, ...shuffle(s.active.filter(p => p !== s.starter), rng)];
  const i = s.active.indexOf(s.starter);
  return [...s.active.slice(i), ...s.active.slice(0, i)];
}
function nextSeat(s) {
  const seats = s.players.map(p => p.id), from = seats.indexOf(s.starter);
  for (let k = 1; k <= seats.length; k++) { const p = seats[(from + k) % seats.length]; if (s.active.includes(p)) return p; }
}

/* ---------- hjelpere ---------- */
export const nameOf = (s, pid) => s.players.find(p => p.id === pid)?.name ?? '';
export const dealTurn = s => s.phase === 'utdeling' ? s.active.find(p => !s.step.done.includes(p)) : null;
export const voteTurn = s => s.phase === 'avstemning' ? s.active.find(p => !s.step.voted.includes(p)) : null;
export const hintTurn = s => s.phase === 'hint' ? s.order[s.step.i] : null;
export const defenseTurn = s => s.phase === 'forsvar' ? s.step.order[s.step.i] : null;
export const isOver = s => s.phase === 'resultat';
// Skiller parti, runde og steg. Sendes med nettverkshandlinger slik at forsinkede trykk kan forkastes.
export const stepKey = s => `${s.id}/${s.round}/${s.phase}/${s.n}`;

const go = (s, phase, step, seconds, now) => { s.phase = phase; s.step = step; s.n++; s.timer = newTimer(seconds, now); };
// På delt mobil venter klokken til mobilen ligger på bordet og noen trykker «Start runden».
const startHints = (s, now) => go(s, 'hint', { i: 0, ready: s.device !== 'en' }, s.device === 'en' ? 0 : hintSeconds(s.rules), now);
const startBallot = (s, ballot, candidates, now) => go(s, 'avstemning', { ballot, candidates, tally: {}, voted: [], named: [], open: false, ...(s.rules.simple ? { point: true } : {}) }, s.device === 'en' ? 0 : s.rules.voteTime, now);

function finish(s, result, now) {
  s.result = { ...result, bounty: s.bounty.map(b => b.hunter) };
  s.endedAt = now;
  go(s, 'resultat', {}, 0, now);
}
const team = (s, t) => s.players.map(p => p.id).filter(p => ROLES[s.roles[p]].team === t);

// Rekkefølgen følger spesifikasjonen: riktig gjetning er allerede avgjort før denne kalles.
function afterElimination(s, now, rng) {
  const bad = s.active.filter(p => isBad(s.roles[p]));
  const threats = bad.filter(p => s.roles[p] !== 'livvakt');
  if (!threats.length) return finish(s, { winner: 'sivile', pids: team(s, 'sivil'), why: 'ute' }, now);
  if (bad.length >= s.active.length - bad.length) return finish(s, { winner: 'bedragere', pids: team(s, 'bedrager'), why: 'antall' }, now);
  nextRound(s, now, rng);
}
function nextRound(s, now, rng) {
  s.round++;
  s.starter = s.rules.order === 'tilfeldig' ? pickStart(s, rng, [s.starter]) : nextSeat(s);
  s.order = roundOrder(s, rng);
  startHints(s, now);
}

function closeBallot(s, now) {
  const { ballot, tally, named, candidates } = s.step;
  s.votes.push({ round: s.round, ballot, tally: { ...tally }, ...(s.rules.namedVotes ? { named } : {}) });
  const max = Math.max(...Object.values(tally));
  const top = candidates.filter(p => tally[p] === max);
  go(s, 'opptelling', { ballot, top, shown: false }, 0, now);
}

// Felles for hemmelig stemme og for gjenger som peker på hverandre.
function settle(s, top, ballot, now, rng) {
  if (s.joke) return finish(s, { winner: 'tull', pids: [], why: 'tull', top }, now);
  if (top.length === 1) return eliminate(s, top[0], now);
  if (ballot === 1) return go(s, 'forsvar', { order: top, i: 0 }, DEFENSE_SECONDS, now);
  nextRound(s, now, rng);
}

function eliminate(s, pid, now) {
  s.active = s.active.filter(p => p !== pid);
  s.out.push({ pid, round: s.round });
  for (const h of s.active) if (s.targets[h] === pid) s.bounty.push({ hunter: h, target: pid, round: s.round });
  const role = s.roles[pid];
  if (role === 'narr') return finish(s, { winner: 'solo', pids: [pid], role: 'narr', why: 'narr' }, now);
  if (role === 'mrwhite') return go(s, 'sistesjanse', { pid }, 0, now);
  go(s, 'eliminert', { pid }, 0, now);
}

/* ---------- handlinger ---------- */
const only = (s, pid, turn) => { if (pid !== turn) fail('tur', 'Det er ikke din tur.'); };
const timed = {
  pause: (s, a, { now }) => { if (!s.timer) fail('tid'); s.timer = pauseTimer(s.timer, now); },
  resume: (s, a, { now }) => { if (!s.timer) fail('tid'); s.timer = resumeTimer(s.timer, now); },
};
const ACTIONS = {
  utdeling: {
    // open/close brukes bare på delt mobil. På nett ligger kortet hos hver enkelt.
    open: (s, a) => { only(s, a.pid, dealTurn(s)); s.step.open = true; s.step.seen = true; },
    close: s => { s.step.open = false; },
    confirm: (s, a, { now }) => {
      if (s.device === 'en') {
        only(s, a.pid, dealTurn(s));
        if (!s.step.seen) fail('usett', 'Se kortet før du går videre.');
        if (s.step.open) fail('apent', 'Skjul kortet før du går videre.');
      } else if (!s.active.includes(a.pid) || s.step.done.includes(a.pid)) fail('tur', 'Kortet er allerede bekreftet.');
      s.step.done.push(a.pid); s.step.seen = false; s.step.open = false;
      if (s.device === 'en') s.n++;
      if (s.step.done.length === s.active.length) startHints(s, now);
    },
  },
  hint: {
    ...timed,
    // Enkel runde: hintene gis høyt uten at mobilen følger turen.
    talk: (s, a, { now }) => { if (!s.rules.simple || s.step.ready) fail('fase'); go(s, 'diskusjon', {}, s.rules.discussTime, now); },
    begin: (s, a, { now }) => { if (s.step.ready) fail('fase'); s.step.ready = true; s.timer = newTimer(hintSeconds(s.rules), now); },
    next: (s, a, { now }) => {
      if (!s.step.ready) fail('fase');
      const pid = hintTurn(s);
      if (a.pid != null) only(s, a.pid, pid);
      const text = clean(a.text);
      if (s.written && !a.skip) {
        const bad = hintProblem(text, s.hints.map(h => h.text));
        if (bad) fail(bad, HINT_PROBLEMS[bad]);
      }
      if (text && (s.written || s.rules.hintLog)) s.hints.push({ round: s.round, pid, text: text.slice(0, 60) });
      if (s.step.i + 1 < s.order.length) go(s, 'hint', { i: s.step.i + 1, ready: true }, hintSeconds(s.rules), now);
      else go(s, 'diskusjon', {}, s.rules.discussTime, now);
    },
    back: (s, a, { now }) => {
      if (s.step.i === 0 || s.device !== 'en') fail('tilbake');
      const pid = s.order[s.step.i - 1];
      s.hints = s.hints.filter(h => !(h.round === s.round && h.pid === pid));
      go(s, 'hint', { i: s.step.i - 1, ready: true }, hintSeconds(s.rules), now);
    },
  },
  diskusjon: {
    ...timed,
    more: (s, a, { now }) => {
      if (!s.timer) fail('tid');
      const left = timeLeft(s.timer, now) + 30000, paused = isPaused(s.timer);
      s.timer = { total: Math.max(s.timer.total, left), endsAt: paused ? null : now + left, left: paused ? left : null };
    },
    vote: (s, a, { now }) => startBallot(s, 1, [...s.active], now),
  },
  avstemning: {
    ...timed,
    open: (s, a, { now }) => { only(s, a.pid, voteTurn(s)); s.step.open = true; s.timer = newTimer(s.rules.voteTime, now); },
    point: (s, a, { now, rng }) => {
      const st = s.step, top = st.candidates.filter(p => a.targets?.includes(p));
      if (!st.point) fail('fase');
      if (!top.length || top.length !== new Set(a.targets).size) fail('kandidat', 'Velg den som fikk flest fingre.');
      s.votes.push({ round: s.round, ballot: st.ballot, tally: {}, pointed: top });
      settle(s, top, st.ballot, now, rng);
    },
    cast: (s, a, { now }) => {
      const st = s.step;
      if (st.point) fail('fase');
      if (!s.active.includes(a.pid)) fail('ute', 'Du er ute av partiet og kan ikke stemme.');
      if (st.voted.includes(a.pid)) fail('stemt', 'Stemmen din er allerede registrert.');
      if (s.device === 'en') { only(s, a.pid, voteTurn(s)); if (!st.open) fail('lukket'); }
      if (a.target === a.pid) fail('selv', 'Du kan ikke stemme på deg selv.');
      if (!st.candidates.includes(a.target)) fail('kandidat', 'Velg en av spillerne på listen.');
      st.tally[a.target] = (st.tally[a.target] ?? 0) + 1;
      if (s.rules.namedVotes) st.named.push({ from: a.pid, to: a.target }); // Bare når gruppen har avtalt det før start.
      st.voted.push(a.pid); st.open = false;
      if (s.device === 'en') s.n++;
      if (st.voted.length === s.active.length) closeBallot(s, now);
      else if (s.device === 'en') s.timer = null;
    },
  },
  opptelling: {
    show: s => { s.step.shown = true; },
    next: (s, a, { now, rng }) => {
      if (!s.step.shown) fail('skjult', 'Vis resultatet først.');
      const { top, ballot } = s.step;
      settle(s, top, ballot, now, rng);
    },
  },
  forsvar: {
    ...timed,
    next: (s, a, { now }) => {
      const { order, i } = s.step;
      if (i + 1 < order.length) go(s, 'forsvar', { order, i: i + 1 }, DEFENSE_SECONDS, now);
      else startBallot(s, 2, order, now);
    },
  },
  eliminert: { next: (s, a, { now, rng }) => afterElimination(s, now, rng) },
  sistesjanse: {
    guess: (s, a, { now }) => {
      only(s, a.pid, s.step.pid);
      const text = clean(a.text).slice(0, 60);
      if (!text) fail('tomt', 'Skriv et svar.');
      const right = guessIsRight(text, s.words);
      s.guesses.push({ pid: a.pid, text, right });
      if (right) finish(s, { winner: 'solo', pids: [a.pid], role: 'mrwhite', why: 'gjettet', text }, now);
      else go(s, 'feilgjett', { pid: a.pid }, 0, now);
    },
  },
  feilgjett: { next: (s, a, { now, rng }) => afterElimination(s, now, rng) },
  resultat: {},
};

// Tar en tilstand og en handling og gir en ny tilstand. Kaster GameError hvis handlingen er ugyldig.
export function act(state, action, ctx) {
  if (action.key != null && action.key !== stepKey(state)) fail('gammel', 'Runden har gått videre.');
  const handler = Object.hasOwn(ACTIONS, state.phase) && Object.hasOwn(ACTIONS[state.phase], action.type) ? ACTIONS[state.phase][action.type] : null;
  if (!handler) fail('fase');
  const next = structuredClone(state);
  handler(next, action, ctx);
  return next;
}

// Lukker private skjermer og stopper klokken. Brukes når partiet lagres og hentes frem igjen.
export function shelve(state, now) {
  const s = structuredClone(state);
  if (s.step.open) s.step.open = false;
  s.timer = pauseTimer(s.timer, now);
  return s;
}

/* ---------- det hver enkelt får se ---------- */
// Kortet sier hvilken rolle spilleren har, og hva rollen går ut på med én eller to korte setninger.
// «label» er rollen slik den skal stå. Er den usikker, er «role» tom, og alle som kan være i samme situasjon får like kort.
export function cardFor(s, pid) {
  const role = s.roles[pid], blind = isBlind(s.rules), w = s.words;
  if (!role) return null;
  const card = (kind, note, more) => ({ kind, role, label: ROLES[role].name, note, ...more });
  if (role === 'mrwhite') return card('tomt', `Lytt til de andre og bløff deg gjennom runden.${s.joke ? '' : ' Ryker du, får du gjette ordet én gang.'}`, { title: 'Du har ikke fått noe ord.', tip: s.rules.whiteTip ? w.category : null });
  if (role === 'agent') return card('to', 'Du vet begge ordene. Hjelp Imposteren uten å bli oppdaget.', { civ: w.civ, alt: w.alt });
  if (role === 'narr') return card('ord', 'Få de andre til å stemme deg ut. Da vinner du alene.', { word: w.civ });
  if (role === 'livvakt') { const x = nameOf(s, s.protects[pid]); return card('ord', `${x} er Imposter. Pass på at ${x} ikke blir stemt ut.`, { word: w.civ }); }
  if (role === 'jeger') return card('ord', `Få de andre til å stemme ut ${nameOf(s, s.targets[pid])} mens du selv er med.`, { word: w.civ });
  // I tullerunden ser kortet ut som et vanlig kort i samme modus, også der ingen ellers er Imposter.
  const plan = { ...(s.joke ? resolveCounts(s.rules, s.players.length) : s.counts), ...(eitherBad(s.rules, s.players.length) && { imposter: 1 }) }, word = w.each ? w.each[pid] : role === 'sivil' ? w.civ : w.alt;
  if (role === 'imposter' && !blind && (!w.each || plan.imposter)) return card('ord', 'De andre har et ord som ligner. Lat som du har det samme.', { word });
  // Muldvarpen og blinde Impostere får nøyaktig samme kort som de sivile.
  const might = ['Sivil', blind && (s.rules.mode === 'kaos' || plan.imposter) && 'Imposter', plan.muldvarp && 'Muldvarp'].filter(Boolean);
  if (might.length === 1) return { kind: 'ord', role: 'sivil', label: ROLES.sivil.name, word, note: 'De fleste har samme ord som deg. Finn den som bløffer.' };
  return { kind: 'ord', role: null, label: might.length > 2 ? 'Sivil eller bedrager?' : might.join(' eller ') + '?', word, note: 'Ingen vet det sikkert ennå. Hør om de andre har samme ord som deg.' };
}

export const countsLine = s => modeById(s.rules.mode).joke ? 'Alle er Mr. White' : modeById(s.rules.mode).auto ? rosterText(s.rules, s.players.length) : 'Antallet er hemmelig';

// Det som er offentlig ved bordet akkurat nå. Inneholder aldri ord, roller som ikke er avslørt, eller hvem som stemte på hvem.
export function publicView(s, now) {
  const over = isOver(s), st = s.step, step = {};
  if (s.phase === 'utdeling') step.done = st.done;
  if (s.phase === 'hint') step.i = st.i;
  if (s.phase === 'forsvar') Object.assign(step, { order: st.order, i: st.i });
  if (s.phase === 'avstemning') Object.assign(step, { ballot: st.ballot, candidates: st.candidates, voted: st.voted });
  if (s.phase === 'opptelling') Object.assign(step, { ballot: st.ballot, shown: st.shown, top: st.shown ? st.top : null });
  if (['eliminert', 'sistesjanse', 'feilgjett'].includes(s.phase)) step.pid = st.pid;
  return {
    id: s.id, key: stepKey(s), players: s.players, rules: s.rules, round: s.round, phase: s.phase, step,
    active: s.active, order: s.order, written: s.written, counts: countsLine(s),
    category: s.rules.category === 'offentlig' && !over ? s.words.category : null,
    out: s.out.map(o => ({ ...o, role: over || s.rules.revealRoles || s.roles[o.pid] === 'mrwhite' ? s.roles[o.pid] : null })),
    hints: s.written || s.rules.hintLog ? s.hints : [],
    timer: s.timer ? { total: s.timer.total, left: timeLeft(s.timer, now), paused: isPaused(s.timer) } : null,
    result: over ? resultOf(s) : null,
  };
}

export function resultOf(s) {
  return {
    ...s.result, joke: s.joke, mode: s.rules.mode, lightning: s.rules.lightning,
    civ: s.words.civ, alt: s.words.alt, each: s.words.each ?? null, category: s.joke && !s.words.each ? null : s.words.category,
    roles: s.roles, out: s.out, rounds: s.round, ms: s.endedAt - s.startedAt,
    votes: s.votes, guesses: s.guesses, hints: s.hints, targets: s.targets, points: pointsFor(s),
  };
}

export function pointsFor(s) {
  const r = s.result, pts = {};
  if (!r || r.winner === 'tull') return pts;
  for (const p of r.pids) pts[p] = r.winner === 'solo' ? 2 : 1;
  for (const h of r.bounty) pts[h] = (pts[h] ?? 0) + 1;
  return pts;
}
export { SPECIAL };
