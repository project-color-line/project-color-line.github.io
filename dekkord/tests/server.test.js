// Ekte HTTP mot en ekte server, med flere uavhengige klienter.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDekkord } from '../server/server.js';
import { DEFAULT_RULES } from '../js/core/rules.js';

const FIX = { roles: { Henrik: 'imposter', Even: 'mrwhite' }, word: { pairId: 'p:test', category: 'Blomster og planter', civ: 'Lilje', alt: 'Tulipan', ok: [] }, start: 'Olav' };
let app, base;
before(async () => { app = createDekkord({ allowFixture: true, tick: 40, beat: 200, grace: 700, hostGrace: 250 }); await new Promise(r => app.server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${app.server.address().port}/`; });
after(() => { app.server.closeAllConnections(); app.server.close(); });

const post = async (path, body, token) => { const r = await fetch(base + 'api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
class Client {
  constructor(name) { this.name = name; this.raw = ''; this.waits = new Set(); }
  async enter(code) { Object.assign(this, await post(code ? `rooms/${code}/join` : 'rooms', { name: this.name })); assert.ok(this.token, this.message); await this.open(); return this; }
  async open() {
    this.view = null; this.ctrl = new AbortController(); const r = await fetch(`${base}api/rooms/${this.code}/stream`, { headers: { authorization: 'Bearer ' + this.token }, signal: this.ctrl.signal }); assert.equal(r.status, 200);
    (async () => { let buf = ''; const d = new TextDecoder(); try { for await (const c of r.body) { buf += d.decode(c, { stream: true }); const l = buf.split('\n'); buf = l.pop(); for (const x of l) if (x) { this.raw += x; this.view = JSON.parse(x); this.waits.forEach(f => f()); } } } catch { /* frakoblet */ } })();
    await this.until(v => v);
  }
  close() { this.ctrl.abort(); }
  until(ok, what = '') { return new Promise((res, rej) => { const t = setTimeout(() => { this.waits.delete(f); rej(new Error(`${this.name} ventet forgjeves ${what}: ${JSON.stringify(this.view)?.slice(0, 500)}`)); }, 3000), f = () => { if (this.view && ok(this.view)) { clearTimeout(t); this.waits.delete(f); res(this.view); } }; this.waits.add(f); f(); }); }
  do(type, x = {}) { return post(`rooms/${this.code}/do`, { type, ...x }, this.token); }
  act(act, x = {}) { return this.do('spill', { act, key: this.view.game.key, ...x }); }
  phase(p) { return this.until(v => v.game?.phase === p, p); }
}
async function room(names, { rules = {}, written = false, fixture = FIX, start = true } = {}) {
  const host = await new Client(names[0]).enter(), all = [host]; for (const n of names.slice(1)) all.push(await new Client(n).enter(host.code));
  await host.do('regler', { rules: { ...DEFAULT_RULES, ...rules }, written }); await Promise.all(all.map(c => c.do('klar', { on: true })));
  if (start) { const r = await host.do('start', { fixture }); assert.ok(r.ok, r.message); await Promise.all(all.map(c => c.phase('utdeling'))); }
  const by = Object.fromEntries(all.map(c => [c.name, c])); return { host, all, by, close: () => all.forEach(c => c.close()) };
}
const SIX = ['Olav', 'Henrik', 'Even', 'Sara', 'Ida', 'Jonas'];
const deal = all => Promise.all(all.map(c => c.act('confirm')));
async function hints(g) { await g.host.phase('hint'); const order = g.host.view.game.order; for (let i = 0; i < order.length; i++) { const c = g.all.find(x => x.id === order[i]); await c.until(v => v.game?.phase === 'hint' && v.game.step.i === i); assert.ok((await c.act('next', { text: `hint${c.view.game.round}${'abcdefgh'[i]}` })).ok); } await Promise.all(g.all.filter(c => c.view.me).map(c => c.phase('diskusjon'))); }
async function ballot(g, votes) { await Promise.all(Object.keys(votes).map(n => g.by[n].phase('avstemning'))); await Promise.all(Object.entries(votes).map(([a, b]) => g.by[a].act('cast', { target: g.by[b].id }))); await g.host.phase('opptelling'); await g.host.act('show'); await g.host.until(v => v.game?.step.shown); }

test('seks klienter spiller et helt parti, og ingen får andres kort', async t => {
  const g = await room(SIX); t.after(g.close);
  const cards = Object.fromEntries(g.all.map(c => [c.name, c.view.me.card]));
  assert.deepEqual([cards.Olav.word, cards.Sara.word, cards.Ida.word, cards.Jonas.word], Array(4).fill('Lilje')); assert.equal(cards.Henrik.word, 'Tulipan'); assert.equal(cards.Even.kind, 'tomt');
  await deal(g.all); await hints(g); await g.host.act('vote'); await ballot(g, { Olav: 'Even', Henrik: 'Even', Even: 'Olav', Sara: 'Even', Ida: 'Even', Jonas: 'Even' });
  await g.host.act('next'); await Promise.all(g.all.map(c => c.phase('sistesjanse')));
  // Alt som er sendt frem til nå. Ingen klient har fått noe den ikke skal ha, heller ikke verten.
  for (const c of g.all) {
    if (c.name !== 'Henrik') assert.ok(!c.raw.includes('Tulipan'), `${c.name} fikk Imposterens ord`);
    if (['Henrik', 'Even'].includes(c.name)) assert.ok(!c.raw.includes('Lilje'), `${c.name} fikk de siviles ord`);
    for (const x of ['"imposter"', '"roles"', '"tally"', '"named"', 'tokenHash', 'jokeAfter', '"protects"', '"targets"']) assert.ok(!(x === '"imposter"' && c.name === 'Henrik' ? c.raw.replaceAll(/"card":\{[^}]*\}/g, '') : c.raw).includes(x), `${c.name} fikk ${x}`); // Imposteren ser bare rollen på sitt eget kort
    for (const o of g.all) if (o !== c) assert.ok(!c.raw.includes(o.token));
  }
  assert.equal((await g.by.Sara.act('guess', { text: 'Lilje' })).ok, undefined);
  assert.ok((await g.by.Even.act('guess', { text: ' LILJE ' })).ok);
  for (const c of g.all) { const v = await c.phase('resultat'); assert.equal(v.rec.winner, 'solo'); assert.equal(v.rec.civ, 'Lilje'); assert.equal(v.rec.votes[0].named, undefined); assert.equal(v.me.card, undefined); }
});

test('ugyldige og gjentatte handlinger forkastes', async t => {
  const g = await room(SIX.slice(0, 5)); t.after(g.close); const { Olav, Henrik, Even, Sara, Ida } = g.by;
  assert.ok((await Sara.act('confirm')).ok); assert.equal((await Sara.act('confirm')).ok, undefined);
  assert.equal((await Henrik.act('cast', { target: Olav.id })).ok, undefined);
  assert.equal((await Henrik.do('start', {})).status, 403); assert.equal((await Henrik.do('avbryt', {})).status, 403); assert.equal((await Henrik.do('fjern', { pid: Sara.id })).status, 403);
  assert.equal((await post(`rooms/${Olav.code}/do`, { type: 'klar', on: true }, 'a'.repeat(48))).status, 401);
  assert.equal((await fetch(`${base}api/rooms/${Olav.code}/stream`)).status, 401);
  await Promise.all([Olav, Henrik, Even, Ida].map(c => c.act('confirm'))); await Promise.all(g.all.map(c => c.phase('hint')));
  assert.equal((await Henrik.act('next')).status, 403, 'feil spiller kan ikke ta turen');
  const old = Olav.view.game.key; await Olav.act('next'); await Olav.until(v => v.game.step.i === 1); assert.equal((await Olav.do('spill', { act: 'next', key: old })).error, 'gammel');
  for (const c of [Henrik, Even, Sara, Ida]) { await c.until(v => v.game.order[v.game.step.i] === c.id && v.game.phase === 'hint'); await c.act('next'); }
  await Promise.all(g.all.map(c => c.phase('diskusjon'))); assert.equal((await Sara.act('vote')).status, 403); await Olav.act('vote'); await Promise.all(g.all.map(c => c.phase('avstemning')));
  assert.equal((await Sara.act('cast', { target: Sara.id })).error, 'selv'); assert.equal((await Sara.act('cast', { target: 'finnesikke' })).error, 'kandidat');
  const twice = await Promise.all([Sara.act('cast', { target: Henrik.id }), Sara.act('cast', { target: Henrik.id })]); assert.equal(twice.filter(x => x.ok).length, 1, 'dobbelttrykk gir én stemme');
  await Promise.all([Olav, Even, Ida].map(c => c.act('cast', { target: Henrik.id }))); await Henrik.act('cast', { target: Olav.id }); await Olav.phase('opptelling');
  await Olav.act('show'); await Olav.until(v => v.game.step.shown); assert.deepEqual(Olav.view.game.step.top, [Henrik.id]);
  await Olav.act('next'); await Olav.phase('eliminert'); await Olav.act('next'); await Henrik.until(v => v.game.phase === 'hint' && v.game.round === 2); // Den som er ute, kan se på, men ikke handle.
  assert.equal((await Henrik.act('next')).status, 403);
});

test('frakoblet spiller beholder plass og kort, og klokken venter', async t => {
  const g = await room(SIX.slice(0, 5), { rules: { hintTime: 15 } }); t.after(g.close); const { Olav, Henrik } = g.by;
  await deal(g.all); await Olav.phase('hint'); await Olav.act('next'); await Henrik.until(v => v.game.step.i === 1);
  Henrik.close(); const v = await Olav.until(v => v.game.missing.length === 1); assert.equal(v.game.timer.paused, true, 'klokken stopper'); assert.equal(v.game.phase, 'hint');
  await Henrik.open(); const back = await Henrik.until(v => v.game.missing.length === 0); assert.equal(back.me.card.word, 'Tulipan'); assert.equal(back.game.timer.paused, false);
  Henrik.close(); await Olav.until(v => v.members.find(m => m.name === 'Henrik').left === 0, 'plassen utløper'); assert.equal(Olav.view.game.phase, 'hint', 'fravær avgjør ingenting');
  assert.ok((await Olav.do('avbryt', { again: true })).ok); const n = await Olav.until(v => v.game?.players.length === 4); assert.equal(n.game.phase, 'utdeling'); assert.equal(n.game.round, 1);
});

test('ny vert tar over uten å få hemmeligheter', async t => {
  const g = await room(SIX.slice(0, 5)); t.after(g.close); const { Olav, Henrik, Sara } = g.by;
  Olav.close(); const v = await Henrik.until(v => v.host === Henrik.id, 'ny vert'); assert.equal(v.me.host, true); assert.ok(!Henrik.raw.includes('Lilje'));
  await Olav.open(); const o = await Olav.until(v => v.game); assert.equal(o.me.host, false); assert.equal(o.me.card.word, 'Lilje'); assert.equal((await Olav.do('avbryt', {})).status, 403);
  assert.ok((await Henrik.do('avbryt', {})).ok); await Sara.until(v => v.status === 'lobby');
});

test('nye spillere venter på neste parti, og rommet kan låses', async t => {
  const g = await room(SIX.slice(0, 5)); t.after(g.close); const late = await new Client('Tuva').enter(g.host.code); t.after(() => late.close());
  assert.equal(late.view.game, null); assert.equal(late.view.me.playing, false); assert.equal((await late.do('spill', { act: 'confirm', key: g.host.view.game.key })).status, 403);
  await deal(g.all); await g.host.phase('hint'); assert.ok(!/Lilje|Tulipan/.test(late.raw));
  assert.equal((await post(`rooms/${g.host.code}/join`, { name: 'sara' })).error, 'opptatt');
  await g.host.do('las', { on: true }); assert.equal((await post(`rooms/${g.host.code}/join`, { name: 'Pia' })).error, 'last'); assert.equal((await post('rooms/ZZZZZ/join', { name: 'Pia' })).error, 'kode');
  await g.host.do('avbryt', { again: true }); await late.until(v => v.game?.players.length === 6); assert.ok(late.view.me.card);
});

test('fullt rom og venting på spillere som ikke er klare', async t => {
  const g = await room(['Vert', 'Aa', 'Bb'], { start: false }); t.after(g.close);
  await g.by.Aa.do('klar', { on: false }); assert.equal((await g.host.do('start', {})).error, 'klar');
  for (let i = 0; i < 17; i++) assert.equal((await post(`rooms/${g.host.code}/join`, { name: 'Spiller ' + i })).status, 201);
  assert.equal((await post(`rooms/${g.host.code}/join`, { name: 'Nummer 21' })).error, 'fullt');
  await g.host.do('fjern', { pid: g.by.Bb.id }); await new Promise(r => setTimeout(r, 60)); assert.equal(g.by.Bb.view.borte, true);
});

test('skriftlige hint, navngitte stemmer, likt to ganger og serie', async t => {
  const g = await room(['Olav', 'Henrik', 'Even', 'Sara', 'Ida'], { written: true, rules: { namedVotes: true, series: 3 } }); t.after(g.close); const { Olav, Henrik } = g.by;
  await deal(g.all); await Olav.phase('hint'); assert.equal((await Olav.act('next', { text: '' })).error !== undefined, true); assert.equal((await Olav.act('next', { text: 'to ord' })).ok, undefined);
  await Olav.act('next', { text: 'hage' }); await Henrik.until(v => v.game.hints.length === 1); assert.equal((await Henrik.act('next', { text: 'Hage' })).ok, undefined, 'gjentatt hint stoppes');
  await Henrik.act('next', { text: 'løk' }); for (const n of ['Even', 'Sara', 'Ida']) { const c = g.by[n]; await c.until(v => v.game.order[v.game.step.i] === c.id); await c.act('next', { text: 'ord' + n }); }
  await Olav.phase('diskusjon'); await Olav.act('vote'); await ballot(g, { Olav: 'Henrik', Even: 'Henrik', Henrik: 'Olav', Sara: 'Olav', Ida: 'Sara' }); assert.equal(Olav.view.game.step.top.length, 2);
  await Olav.act('next'); await Olav.phase('forsvar'); for (let i = 0; i < 2; i++) { await Olav.until(v => v.game.phase === 'forsvar' && v.game.step.i === i); const c = g.all.find(x => x.id === Olav.view.game.step.order[i]); await c.until(v => v.game.key === Olav.view.game.key); await c.act('next'); }
  await Promise.all(g.all.map(c => c.until(v => v.game.step.ballot === 2))); await ballot(g, { Olav: 'Henrik', Even: 'Henrik', Henrik: 'Olav', Sara: 'Olav', Ida: 'Henrik' }); await Olav.act('next'); await Olav.phase('eliminert'); await Olav.act('next');
  await Olav.until(v => v.game.round === 2); await hints(g.all.length && { ...g, all: g.all.filter(c => c !== Henrik) }); await Olav.act('vote'); await ballot(g, { Olav: 'Even', Sara: 'Even', Ida: 'Even', Even: 'Olav' }); await Olav.act('next');
  await g.by.Even.phase('sistesjanse'); await g.by.Even.act('guess', { text: 'tulipan' }); await Olav.phase('feilgjett'); assert.equal(Olav.view.rec, null); await Olav.act('next');
  const v = await Olav.phase('resultat'); assert.equal(v.rec.winner, 'sivile'); assert.equal(v.rec.votes[0].named.length, 5); assert.equal(v.series.played, 1); assert.equal(v.series.rows.filter(r => r.points === 1).length, 3);
});

test('rollene går på omgang i nettrommet også', async t => {
  const g = await room(SIX.slice(0, 5), { start: false }); t.after(g.close); const seq = []; let key = null;
  assert.ok((await g.host.do('start', {})).ok);
  for (let i = 0; i < 9; i++) {
    if (i) assert.ok((await g.host.do('avbryt', { again: true })).ok);
    const views = await Promise.all(g.all.map(c => c.until(v => v.game?.phase === 'utdeling' && v.game.id !== key && v.me.card))); key = views[0].game.id;
    seq.push(views.map(v => v.me.card.role)); assert.deepEqual(seq.at(-1).filter(r => r !== 'sivil').sort(), ['imposter', 'mrwhite']); assert.ok(!('past' in views[0]) && !/"past"/.test(g.host.raw), 'tidligere roller skal ikke sendes ut');
  }
  g.all.forEach((_, p) => { for (let i = 2; i < seq.length; i++) assert.ok([0, 1, 2].some(k => seq[i - k][p] === 'sivil'), JSON.stringify(seq)); });
});

test('serveren gir ikke fra seg interne filer', async () => {
  for (const p of ['package.json', 'server/room.js', 'server/server.js', 'tests/hjelp.js', '../index.html', '%2e%2e/%2e%2e/etc/passwd', 'js/%2e%2e/package.json', '.git/config']) assert.equal((await fetch(base + p)).status === 200 && !p.startsWith('..'), false, p);
  for (const p of ['', 'spill.html', 'index.html', 'nettside/side.css', 'js/app.js', 'css/app.css', 'fonts/dm-sans.woff2']) assert.equal((await fetch(base + p)).status, 200, p);
  assert.equal((await fetch(base + 'api/rooms', { method: 'POST', body: '{' })).status, 400); assert.equal((await fetch(base + 'api/rooms', { method: 'POST', body: JSON.stringify({ name: 'x'.repeat(9000) }) })).status, 413);
});
