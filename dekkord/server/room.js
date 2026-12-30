// Ett privat rom. All spillinformasjon bor her. Hver spiller får bare sitt eget kort.
import { act, cardFor, createGame, GameError, hintTurn, defenseTurn, isOver, isPaused, planGame, remember, publicView, stepKey, timeLeft } from '../js/core/game.js';
import { DEFAULT_RULES, modeById, needsPair, sanitizeRules, setupProblem } from '../js/core/rules.js';
import { buildCatalog, clean, drawEach, drawWord, LEVEL_IDS, makeItem, norm, pool, reshuffle } from '../js/core/words.js';
import { countGame, jokeIsNext, makeRecord, newSeries, seriesDone, standings } from '../js/core/evening.js';
import { newId } from '../js/core/rng.js';

export const GRACE = 90000, HOST_GRACE = 12000, MAX_PLAYERS = 20, NAME_MAX = 24, STUCK = 45000;
const HOT = ['code', 'tema', 'members', 'host', 'locked', 'written', 'rules', 'game', 'rec', 'series', 'past', 'seq', 'touched', 'autoPaused', 'since'], COLD = ['used', 'custom', 'edits'];
export class RoomError extends Error { constructor(code, message, status = 409) { super(message); this.code = code; this.status = status; } }
const fail = (code, message, status) => { throw new RoomError(code, message, status); };

export class Room {
  constructor(code, { rng = Math.random, now = Date.now, allowFixture = false, grace = GRACE, hostGrace = HOST_GRACE } = {}) {
    Object.assign(this, { code, rng, now, allowFixture, grace, hostGrace, members: [], host: null, locked: false, written: false, rules: { ...DEFAULT_RULES }, game: null, rec: null, series: null, used: [], custom: [], edits: {}, past: [], seq: 0, touched: now(), autoPaused: false, since: 0 });
  }
  get status() { return this.game ? (isOver(this.game) ? 'resultat' : 'spill') : 'lobby'; }
  get playing() { return this.status === 'spill'; }
  member(id) { return this.members.find(m => m.id === id); }
  inGame(id) { return !!this.game?.players.some(p => p.id === id); }

  join({ name, tokenHash }) {
    const n = clean(name).slice(0, NAME_MAX);
    if (!n) fail('navn', 'Skriv navnet ditt.', 400);
    if (this.locked) fail('last', 'Rommet er låst av verten.');
    if (this.members.length >= MAX_PLAYERS) fail('fullt', 'Rommet er fullt.');
    if (this.members.some(m => norm(m.name) === norm(n)) || (this.playing && this.game.players.some(p => norm(p.name) === norm(n)))) fail('opptatt', `${n} er allerede i rommet. Velg et annet navn.`);
    const free = (key, max) => { for (let i = 0; i < max; i++) if (!this.members.some(m => m[key] === i)) return i; return this.members.length % max; };
    const m = { id: newId('n'), tokenHash, name: n, color: free('color', 10), symbol: free('symbol', 12), ready: false, streams: 0, awaySince: this.now(), gone: false };
    this.members.push(m); this.host ??= m.id; this.touch(); return m;
  }
  touch() { this.touched = this.now(); this.seq++; }

  /* ---------- for servere uten eget minne ---------- */
  // Ordlistene er store og trengs bare når det deles ut. Derfor ligger de for seg.
  hot() { return Object.fromEntries(HOT.map(k => [k, this[k]])); }
  cold() { return Object.fromEntries(COLD.map(k => [k, this[k]])); }
  static from(hot, cold, opt) { return Object.assign(new Room(hot.code, opt), hot, cold ?? {}); }
  // Uten åpne forbindelser avgjør siste livstegn hvem som er her. seen: tokenHash -> tidspunkt.
  presence(seen, after) {
    const now = this.now();
    for (const m of this.members) {
      const at = seen[m.tokenHash] ?? m.awaySince ?? now, here = now - at < after;
      if (here && m.awaySince != null) { m.streams = 0; this.connect(m.id); }
      else if (!here && m.awaySince == null) { m.streams = 1; this.disconnect(m.id); m.awaySince = at; }
    }
  }

  /* ---------- tilkobling ---------- */
  connect(id) { const m = this.member(id); if (!m) return; m.streams++; m.awaySince = null; if (this.autoPaused && !this.blocked()) this.auto('resume'); this.touch(); }
  disconnect(id) { const m = this.member(id); if (!m) return; m.streams = Math.max(0, m.streams - 1); if (!m.streams) { m.awaySince = this.now(); if (this.blocked() && this.playing && this.game.timer && !isPaused(this.game.timer)) this.auto('pause'); } this.touch(); }
  auto(type) { try { this.game = act(this.game, { type }, { now: this.now(), rng: this.rng }); this.autoPaused = type === 'pause'; } catch { this.autoPaused = false; } }
  // Hvem partiet venter på akkurat nå. En uavklart privat handling settes på pause når den som skal handle, er borte.
  needed() {
    const s = this.game; if (!this.playing) return [];
    return { utdeling: () => s.active.filter(p => !s.step.done.includes(p)), hint: () => [hintTurn(s)], avstemning: () => s.active.filter(p => !s.step.voted.includes(p)), forsvar: () => [defenseTurn(s)], sistesjanse: () => [s.step.pid] }[s.phase]?.() ?? [];
  }
  away(id) { const m = this.member(id); return !m || m.awaySince != null; }
  blocked() { return this.needed().some(p => this.away(p)); }

  // Kalles jevnlig. Bytter vert, og fjerner dem som har vært borte lenge når det ikke pågår et parti.
  tick() {
    const now = this.now(), before = this.seq, host = this.member(this.host);
    if (this.members.length && (!host || (host.awaySince != null && now - host.awaySince >= this.hostGrace))) {
      const from = this.members.indexOf(host), order = [...this.members.slice(from + 1), ...this.members.slice(0, Math.max(0, from))].filter(m => m.awaySince == null);
      const next = (this.playing && order.find(m => this.game.active.includes(m.id))) || order[0];
      if (next) { this.host = next.id; next.ready = true; this.touch(); }
    }
    if (!this.playing) { const n = this.members.length; this.members = this.members.filter(m => m.awaySince == null || now - m.awaySince < this.grace); if (this.members.length !== n) this.touch(); }
    if (this.playing) for (const m of this.members) if (m.awaySince != null && !m.gone && now - m.awaySince >= this.grace) { m.gone = true; this.touch(); }
    for (const m of this.members) if (m.awaySince == null) m.gone = false;
    return this.seq !== before;
  }

  /* ---------- handlinger ---------- */
  do(id, a) {
    const m = this.member(id); if (!m) fail('ukjent', 'Du er ikke med i dette rommet lenger.', 401);
    const host = () => { if (this.host !== id) fail('vert', 'Bare verten kan gjøre dette.', 403); };
    const lobby = () => { if (this.playing) fail('igang', 'Partiet er allerede i gang.'); };
    switch (a.type) {
      case 'klar': lobby(); m.ready = !!a.on; break;
      case 'las': host(); this.locked = !!a.on; break;
      case 'fjern': { host(); lobby(); if (a.pid === id) fail('selv', 'Du kan ikke fjerne deg selv.', 400); this.members = this.members.filter(x => x.id !== a.pid); break; }
      case 'regler': {
        host(); lobby(); const rules = sanitizeRules(a.rules), named = rules.namedVotes !== this.rules.namedVotes;
        this.rules = rules; this.written = !!a.written; if (named) for (const x of this.members) if (x.id !== id) x.ready = false; break;
      }
      case 'start': host(); lobby(); this.start(a, a.again); break;
      case 'lobby': host(); lobby(); this.game = null; this.rec = null; break;
      case 'avbryt': { host(); if (!this.playing) fail('fase', 'Det er ikke noe parti å avbryte.'); this.game = null; this.rec = null; this.autoPaused = false; if (a.again) this.start({}, true); break; }
      case 'ga': this.leave(id); break;
      case 'spill': this.play(id, a); break;
      default: fail('ukjent', 'Ukjent handling.', 400);
    }
    this.touch();
  }
  leave(id) {
    this.members = this.members.filter(m => m.id !== id);
    if (this.host === id) this.host = null;
    if (this.playing && this.game.timer && this.blocked() && !isPaused(this.game.timer)) this.auto('pause');
    if (!this.host) { const m = this.members.find(x => x.awaySince == null && (!this.playing || this.game.active.includes(x.id))) ?? this.members[0]; if (m) { this.host = m.id; m.ready = true; } }
  }

  start({ custom, edits, used, fixture, mix }, again) {
    const here = this.members.filter(m => m.awaySince == null);
    if (!again) { const wait = here.filter(m => !m.ready && m.id !== this.host); if (wait.length) fail('klar', `Venter på ${wait.map(m => m.name).join(', ')}.`); }
    const rules = { ...this.rules, hintLog: false, simple: false }, problem = setupProblem(rules, here.length);
    if (problem) fail('oppsett', problem);
    if (custom) this.custom = readPacks(custom);
    if (edits && typeof edits === 'object') this.edits = readEdits(edits);
    if (Array.isArray(used)) this.used = [...new Set([...this.used, ...used.filter(x => typeof x === 'string').slice(-4000)])];
    const mode = modeById(rules.mode);
    if (!rules.series || mode.joke) this.series = null;
    else if (!this.series || this.series.length !== rules.series || seriesDone(this.series)) this.series = newSeries({ id: newId('s'), groupId: 'nett', length: rules.series, joke: rules.joke, rng: this.rng });
    const joke = jokeIsNext(this.series), cat = buildCatalog({ custom: this.custom, edits: this.edits }), pairs = mix || pool(cat, { packs: rules.packs, levels: rules.levels, needPair: true }).some(i => !this.used.includes(i.id));
    const plan = planGame(rules, here.length, this.rng, { joke, past: this.past, pairs });
    const items = pool(cat, { packs: rules.packs, levels: rules.levels, needPair: joke || plan.needPair });
    if (!items.length && !plan.joke) fail('tomt', 'Utvalget har ingen ord på dette nivået.');
    if (mix) this.used = reshuffle(items, this.used);
    let word = plan.each ? drawEach(cat, rules.packs, here.length, this.rng) : plan.joke ? drawWord(pool(cat, { packs: 'alle', levels: ['lett', 'normal'] }), [], this.rng) : drawWord(items, this.used, this.rng, plan.needPair);
    if (!word) fail('brukt', 'Dere har spilt alle disse parene.');
    let forceRoles = null, forceStart = null;
    if (this.allowFixture && fixture && !plan.joke) {
      forceRoles = Object.fromEntries(here.map(m => [m.id, fixture.roles?.[m.name] ?? 'sivil'])); plan.counts = {};
      for (const r of Object.values(forceRoles)) if (r !== 'sivil') plan.counts[r] = (plan.counts[r] ?? 0) + 1;
      plan.needPair = needsPair(plan.counts); if (fixture.word) word = { ...word, ...fixture.word }; forceStart = here.find(m => m.name === fixture.start)?.id ?? null;
    }
    this.game = createGame({ id: newId('p'), players: here, rules, plan, word, rng: this.rng, now: this.now(), past: this.past, device: 'nett', written: this.written, forceRoles, forceStart });
    if (!plan.joke) this.used.push(word.pairId);
    this.past = remember(this.past, this.game); this.rec = null; this.autoPaused = false; this.since = this.now();
    for (const m of this.members) m.ready = true;
  }

  play(id, { act: type, key, target, text }) {
    if (!this.game || isOver(this.game)) fail('fase', 'Partiet er ferdig.');
    if (!this.inGame(id)) fail('ute', 'Du blir med fra neste parti.', 403);
    if (key !== stepKey(this.game)) fail('gammel', 'Runden har gått videre.'); // Forsinkede og gjentatte trykk stopper her.
    const s = this.game, now = this.now(), host = this.host === id, active = s.active.includes(id), a = { type, key, pid: id };
    const timeOut = s.timer ? timeLeft(s.timer, now) <= 0 : now - this.since > STUCK;
    const can = (ok, why) => { if (!ok) fail('tur', why ?? 'Det er ikke din tur.', 403); };
    switch (`${s.phase}/${type}`) {
      case 'utdeling/confirm': break;
      case 'hint/next': {
        if (hintTurn(s) === id) { a.text = text; break; }
        can(host && (timeOut || this.away(hintTurn(s))), host ? 'Vent til tiden er ute.' : undefined); a.pid = null; a.skip = true; break; // Verten kan hjelpe turen videre uten at noen straffes.
      }
      case 'forsvar/next': can(defenseTurn(s) === id || (host && (timeOut || this.away(defenseTurn(s)))), host ? 'Vent til tiden er ute.' : undefined); break;
      case 'diskusjon/vote': can(host || (active && s.timer && timeOut), 'Verten starter avstemningen.'); break;
      case 'hint/pause': case 'hint/resume': case 'diskusjon/pause': case 'diskusjon/resume': case 'diskusjon/more': case 'forsvar/pause': case 'forsvar/resume': case 'avstemning/pause': case 'avstemning/resume':
      case 'opptelling/show': case 'opptelling/next': case 'eliminert/next': case 'feilgjett/next': can(host, 'Verten styrer dette.'); break;
      case 'avstemning/cast': a.target = target; break;
      case 'sistesjanse/guess': a.text = text; break;
      default: fail('fase', 'Handlingen gjelder ikke akkurat nå.');
    }
    const was = s.n;
    try { this.game = act(s, a, { now, rng: this.rng }); } catch (e) { if (e instanceof GameError) fail(e.code, e.message); throw e; }
    if (this.game.n !== was) {
      this.since = now; this.autoPaused = false;
      if (isOver(this.game)) { this.rec = makeRecord(this.game, { groupId: 'nett', seriesId: this.series?.id ?? null }); if (this.series) this.series = countGame(this.series, this.game); }
      else if (this.game.timer && this.blocked()) this.auto('pause');
    }
  }

  /* ---------- det hver enkelt får ---------- */
  view(id) {
    const now = this.now(), m = this.member(id), s = this.game, mine = this.inGame(id); if (!m) return { borte: true };
    const view = {
      seq: this.seq, code: this.code, status: this.status, host: this.host, locked: this.locked, written: this.written, rules: this.rules,
      members: this.members.map(x => ({ id: x.id, name: x.name, color: x.color, symbol: x.symbol, ready: x.ready || x.id === this.host, on: x.awaySince == null, left: x.awaySince == null ? null : Math.max(0, this.grace - (now - x.awaySince)) })),
      me: { id, host: this.host === id, ready: m.ready, playing: mine }, game: null, rec: null,
      series: this.series ? { length: this.series.length, played: this.series.games.length, done: seriesDone(this.series), rows: standings(this.series, this.rec?.players ?? this.members).map(({ id, name, color, symbol, points, place }) => ({ id, name, color, symbol, points, place })) } : null,
    };
    if (s && mine) {
      const { result, ...pub } = publicView(s, now);
      view.game = { ...pub, missing: this.needed().filter(p => this.away(p)), stuckIn: s.timer ? null : Math.max(0, STUCK - (now - this.since)) };
      if (this.playing) view.me.card = cardFor(s, id); else view.rec = this.rec;
    }
    return view;
  }
}

function readPacks(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 60).map(p => ({ id: String(p?.id ?? '').slice(0, 40), name: clean(String(p?.name ?? '')).slice(0, 40) || 'Egne ord', type: p?.type === 'enkel' ? 'enkel' : 'par', items: (Array.isArray(p?.items) ? p.items : []).slice(0, 1500).map(i => makeItem({ a: String(i?.a ?? ''), b: String(i?.b ?? ''), level: LEVEL_IDS.includes(i?.level) ? i.level : 'normal', okA: (Array.isArray(i?.okA) ? i.okA : []).map(String).join(','), okB: (Array.isArray(i?.okB) ? i.okB : []).map(String).join(',') }, p?.type === 'enkel' ? 'enkel' : 'par')).filter(i => i.a) })).filter(p => p.id);
}
function readEdits(e) {
  const out = {}; const words = v => (Array.isArray(v) ? v : []).slice(0, 20).map(x => String(x).slice(0, 60));
  for (const [k, v] of Object.entries(e).slice(0, 2000)) if (v && typeof v === 'object' && !['__proto__', 'constructor', 'prototype'].includes(k)) out[k] = { ...(LEVEL_IDS.includes(v.level) ? { level: v.level } : {}), ...(v.okA ? { okA: words(v.okA) } : {}), ...(v.okB ? { okB: words(v.okB) } : {}), ...(v.off ? { off: true } : {}) };
  return out;
}
