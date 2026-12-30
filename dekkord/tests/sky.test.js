// Spillserveren uten eget minne. DEKKORD_LAGER kan peke på en modul som gir en ekte database i stedet for minnet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSky } from './skyserver.js';
import { DEFAULT_RULES } from '../js/core/rules.js';

const FIX = { roles: { Henrik: 'imposter', Even: 'mrwhite' }, word: { pairId: 'p:test', category: 'Blomster og planter', civ: 'Lilje', alt: 'Tulipan', ok: [] }, start: 'Olav' };
const SIX = ['Olav', 'Henrik', 'Even', 'Sara', 'Ida', 'Jonas'], lager = process.env.DEKKORD_LAGER ? await (await import(process.env.DEKKORD_LAGER)).default() : undefined;
let s, quick;
before(async () => { s = await startSky({ allowFixture: true, lager }); quick = await startSky({ allowFixture: true, lager, away: 250, grace: 700, hostGrace: 100 }); });
after(async () => { s.stop(); quick.stop(); await lager?.lukk?.(); });

const post = async (srv, path, body, token) => { const r = await fetch(srv.url + 'fn/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body ?? {}) }), t = await r.text(); return { status: r.status, raw: t, ...JSON.parse(t) }; };
class Client {
  constructor(srv, name) { Object.assign(this, { srv, name, raw: '' }); }
  keep(r) { this.raw += r.raw; if (r.view) this.view = r.view; else if (r.me) this.view = r; return r; }
  async enter(code) { const r = this.keep(await post(this.srv, code ? `rooms/${code}/join` : 'rooms', { name: this.name })); assert.ok(r.token, r.message); this.raw = this.raw.replaceAll(r.token, ''); Object.assign(this, { token: r.token, code: r.code, id: r.id }); return this; }
  async look() { return this.keep(await post(this.srv, `rooms/${this.code}/look`, {}, this.token)); }
  async do(type, x = {}) { return this.keep(await post(this.srv, `rooms/${this.code}/do`, { type, ...x }, this.token)); }
  async act(act, x = {}) { return this.do('spill', { act, key: this.view.game.key, ...x }); }
  async phase(p) { await this.look(); assert.equal(this.view.game?.phase, p, this.name); return this.view; }
}
async function room(srv, names, rules = {}, fixture = FIX) {
  const host = await new Client(srv, names[0]).enter(), all = [host, ...await Promise.all(names.slice(1).map(n => new Client(srv, n).enter(host.code)))]; // Alle blir med samtidig.
  assert.ok((await host.do('regler', { rules: { ...DEFAULT_RULES, ...rules } })).ok); await Promise.all(all.map(c => c.do('klar', { on: true }))); const r = await host.do('start', { fixture }); assert.ok(r.ok, r.message);
  await Promise.all(all.map(c => c.phase('utdeling'))); return { host, all, by: Object.fromEntries(all.map(c => [c.name, c])) };
}
async function hints(g) { const order = (await g.host.phase('hint')).game.order; for (const id of order) { const c = g.all.find(x => x.id === id); await c.phase('hint'); assert.ok((await c.act('next')).ok); } }

test('status, ukjente rom og CORS', async () => {
  assert.deepEqual(await (await fetch(s.url + 'fn/api/status')).json(), { dekkord: 1, sky: 1 });
  const o = await fetch(s.url + 'fn/api/rooms', { method: 'OPTIONS' }); assert.equal(o.status, 204); assert.equal(o.headers.get('access-control-allow-origin'), '*'); assert.match(o.headers.get('access-control-allow-headers'), /authorization/);
  assert.equal((await post(s, 'rooms/ZZZZZ/join', { name: 'Ola' })).error, 'kode'); assert.equal((await post(s, 'rooms/ZZZZZ/look', {}, 'a'.repeat(48))).error, 'kode'); assert.equal((await post(s, 'tull')).status, 404); assert.equal((await post(s, 'rooms', { name: '' })).error, 'navn');
  const a = await new Client(s, 'Olav').enter(); assert.equal((await post(s, `rooms/${a.code}/look`, {}, 'b'.repeat(48))).status, 401); assert.equal((await post(s, `rooms/${a.code}/look`)).status, 401); assert.equal((await post(s, `rooms/${a.code.toLowerCase()}/join`, { name: 'olav' })).error, 'opptatt');
});

test('seks mobiler spiller et helt parti samtidig, og ingen får andres kort', async () => {
  const g = await room(s, SIX); const cards = Object.fromEntries(g.all.map(c => [c.name, c.view.me.card]));
  assert.deepEqual([cards.Olav.word, cards.Sara.word, cards.Ida.word, cards.Jonas.word], Array(4).fill('Lilje')); assert.equal(cards.Henrik.word, 'Tulipan'); assert.equal(cards.Even.kind, 'tomt');
  assert.ok((await Promise.all(g.all.map(c => c.act('confirm')))).every(r => r.ok), 'alle bekrefter i samme øyeblikk'); await hints(g); await g.host.phase('diskusjon'); assert.ok((await g.host.act('vote')).ok);
  await Promise.all(g.all.map(c => c.phase('avstemning'))); const votes = await Promise.all(g.all.map(c => c.act('cast', { target: (c.name === 'Even' ? g.by.Olav : g.by.Even).id }))); assert.ok(votes.every(r => r.ok), JSON.stringify(votes.map(v => v.message)));
  await g.host.phase('opptelling'); await g.host.act('show'); await g.host.act('next'); await Promise.all(g.all.map(c => c.phase('sistesjanse')));
  for (const c of g.all) { // Alt som er sendt til nå. Ingen har fått noe den ikke skal ha, heller ikke verten.
    if (c.name !== 'Henrik') assert.ok(!c.raw.includes('Tulipan'), `${c.name} fikk Imposterens ord`); if (['Henrik', 'Even'].includes(c.name)) assert.ok(!c.raw.includes('Lilje'), `${c.name} fikk de siviles ord`);
    for (const x of ['"roles"', '"tally"', '"named"', 'tokenHash', 'jokeAfter', '"seen"']) assert.ok(!c.raw.includes(x), `${c.name} fikk ${x}`);
    for (const o of g.all) if (o !== c) assert.ok(!c.raw.includes(o.token));
  }
  assert.ok((await g.by.Even.act('guess', { text: ' LILJE ' })).ok); for (const c of g.all) { const v = await c.phase('resultat'); assert.equal(v.rec.winner, 'solo'); assert.equal(v.me.card, undefined); }
  assert.ok((await g.host.do('start', { again: true })).ok); await g.by.Ida.phase('utdeling');
});

test('gjentatte og ugyldige trykk forkastes', async () => {
  const g = await room(s, SIX.slice(0, 5)), { Sara, Henrik, Olav } = g.by;
  const twice = await Promise.all([Sara.act('confirm'), Sara.act('confirm')]); assert.equal(twice.filter(r => r.ok).length, 1); assert.equal((await Henrik.do('start')).status, 403); assert.equal((await Henrik.do('avbryt')).status, 403); assert.ok((await Henrik.act('cast', { target: Olav.id })).error);
});

test('alle som trykker i samme øyeblikk, blir med på hver sin plass', async () => {
  const host = await new Client(s, 'Vert').enter(), all = await Promise.all(Array.from({ length: 12 }, (_, i) => new Client(s, 'Spiller ' + i).enter(host.code))); await host.look();
  assert.equal(host.view.members.length, 13); assert.equal(new Set(host.view.members.map(m => m.color + '/' + m.symbol)).size >= 12, true); assert.equal(new Set(all.map(c => c.id)).size, 12);
});

test('den som blir stille, regnes som borte, kommer tilbake, og verten byttes', async () => {
  const g = await room(quick, SIX.slice(0, 4)), [host, ...rest] = g.all, later = ms => new Promise(r => setTimeout(r, ms)), live = async (ms, cs) => { for (const t = Date.now(); Date.now() - t < ms; await later(60)) await Promise.all(cs.map(c => c.look())); };
  await live(450, rest); assert.notEqual(rest[0].view.host, host.id); assert.equal(rest[0].view.members.find(m => m.id === host.id).on, false); assert.deepEqual(rest[0].view.game.missing, [host.id]);
  await host.look(); assert.equal(host.view.me.card.word, 'Lilje', 'kortet er det samme'); await rest[0].look(); assert.equal(rest[0].view.members.find(m => m.id === host.id).on, true); assert.deepEqual(rest[0].view.game.missing.includes(host.id), false);
});

test('rommet slettes når den siste går, og den som går, er ute', async () => {
  const a = await new Client(s, 'Olav').enter(), b = await new Client(s, 'Ida').enter(a.code); assert.equal((await a.do('ga')).view.borte, true); assert.equal((await a.look()).status, 401); await b.look(); assert.equal(b.view.host, b.id);
  await b.do('ga'); assert.equal((await b.look()).error, 'kode');
});

test('for mange nye rom fra samme adresse stoppes', async () => {
  const own = await startSky({ lager: undefined }); try { const r = await Promise.all(Array.from({ length: 24 }, () => post(own, 'rooms', { name: 'Olav' }))); assert.equal(r.filter(x => x.status === 201).length, 20); assert.equal(r.filter(x => x.status === 429).length, 4); } finally { own.stop(); }
});
