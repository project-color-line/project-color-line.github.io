// Spillserveren når den ikke har eget minne, slik som på Supabase. Reglene og hemmeligholdet er de samme som i room.js.
// Hvert rom ligger i databasen. Hver forespørsel leser rommet, gjør én ting og lagrer hvis ingen andre rakk å lagre først.
import { Room, RoomError } from './room.js';

const LETTERS = 'ABCDEFGHJKMNPQRTUVWXY346789', bytes = n => crypto.getRandomValues(new Uint8Array(n)), hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const letter = () => { for (;;) { const b = bytes(1)[0]; if (b < 243) return LETTERS[b % 27]; } }; // 243 = 9 × 27, så alle bokstaver er like sannsynlige.
const hash = async t => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: HEAD });

// lager: databasen. ring(tema, seq): sier fra til mobilene i rommet. linje: { url, nokkel } som mobilene lytter på.
// away: så lenge kan en mobil være stille før den regnes som frakoblet. beat: hvor ofte mobilene gir livstegn.
export function createSky({ lager, ring = () => {}, linje = null, salt = '', allowFixture = false, away = 26000, beat = 10000, grace, hostGrace, maxRooms = 500 }) {
  const hits = new Map(), many = () => { throw new RoomError('mange', 'For mange forsøk. Vent litt og prøv igjen.', 429); };
  const calm = (key, max, per) => { const now = Date.now(); if (hits.size > 5000) hits.clear(); const h = hits.get(key); if (!h || now > h.until) hits.set(key, { n: 1, until: now + per }); else if (++h.n > max) many(); };
  const limit = async (what, ip, max, sec) => { if (!await lager.forsok(what + ':' + (await hash(salt + ip)).slice(0, 32), max, sec)) many(); }; // Adressen lagres aldri, bare et avtrykk.
  const opts = now => ({ now: () => now, rng, allowFixture, grace, hostGrace });
  const seen = (room, id) => { const v = room.view(id); return v.borte ? v : { ...v, linje: linje && { ...linje, tema: room.tema }, beat }; };

  // Leser, gjør og lagrer. Var noen andre raskere, prøves alt på nytt mot den nye tilstanden.
  async function step(code, token, fn, { cold = false, join = false } = {}) {
    for (let i = 0; i < 12; i++) {
      const row = await lager.se(code, token, cold); if (!row) throw new RoomError('kode', 'Fant ikke noe rom med denne koden.', 404);
      const room = Room.from(row.hot, row.cold, opts(row.now)), before = room.seq, me = room.members.find(m => m.tokenHash === token);
      if (!join && !me) throw new RoomError('ukjent', 'Du er ikke med i dette rommet lenger.', 401);
      room.presence(row.seen, away); room.tick();
      const out = { room, id: me?.id, ...fn?.(room, me) };
      if (room.seq === before) return out;
      if (room.members.length ? await lager.lagre(code, row.v, room.hot(), cold ? room.cold() : null, join ? token : null) : await lager.slett(code, row.v)) { ring(room.tema, room.seq); return out; }
      await new Promise(r => setTimeout(r, 10 + Math.random() * 30 * (i + 1)));
    }
    throw new RoomError('travel', 'Det skjer mye i rommet akkurat nå. Prøv igjen.', 503);
  }
  async function body(req, max) {
    const t = Number(req.headers.get('content-length')) > max ? null : await req.text(); if (t == null || t.length > max) throw new RoomError('stor', 'Meldingen er for stor.', 413);
    try { const v = JSON.parse(t || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* under */ }
    throw new RoomError('format', 'Meldingen kunne ikke leses.', 400);
  }
  const enter = (room, name, token) => { const m = room.join({ name: String(name ?? ''), tokenHash: token }); room.connect(m.id); return { id: m.id }; };

  async function api(req, path, ip) {
    if (path === 'status' && req.method === 'GET') { if (!await lager.klar()) throw new RoomError('nede', 'Spillserveren er ikke klar.', 503); return json(200, { dekkord: 1, sky: 1 }); }
    const [, code, what] = /^rooms(?:\/([A-Za-z0-9]{5})\/(join|look|do))?$/.exec(path) ?? [null, null, 'ukjent'];
    if (what === 'ukjent') throw new RoomError('sti', 'Fant ikke siden.', 404);
    if (req.method !== 'POST') throw new RoomError('metode', 'Metoden støttes ikke.', 405);
    if (!code || what === 'join') {
      await limit(code ? 'bli' : 'lag', ip, code ? 60 : 20, 60);
      const b = await body(req, 4096), secret = hex(bytes(24)), token = await hash(secret);
      if (code) { const { room, id } = await step(code.toUpperCase(), token, r => enter(r, b.name, token), { join: true }); return json(201, { code: room.code, id, token: secret, view: seen(room, id) }); }
      for (let i = 0; i < 6; i++) {
        const room = new Room(Array.from({ length: 5 }, letter).join(''), opts(await lager.tid())); room.tema = 'rom-' + hex(bytes(12));
        const { id } = enter(room, b.name, token), r = await lager.ny(room.code, room.hot(), room.cold(), token, maxRooms);
        if (r === 'ok') return json(201, { code: room.code, id, token: secret, view: seen(room, id) });
        if (r === 'fullt') throw new RoomError('fullt', 'Det er for mange rom akkurat nå. Prøv igjen senere.', 503);
      }
      throw new RoomError('fullt', 'Kunne ikke lage rommet. Prøv igjen.', 503);
    }
    const secret = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.get('authorization') ?? '')?.[1]; if (!secret) throw new RoomError('ukjent', 'Du er ikke med i dette rommet lenger.', 401);
    const token = await hash(secret); calm(token, 90, 5000);
    if (what === 'look') { const { room, id } = await step(code.toUpperCase(), token); return json(200, seen(room, id)); }
    const a = await body(req, 600000), { room, id } = await step(code.toUpperCase(), token, (r, me) => { r.do(me.id, a); }, { cold: ['start', 'avbryt'].includes(a.type) });
    return json(200, { ok: true, view: seen(room, id) });
  }

  return async (req, ip = 'ukjent') => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    try { return await api(req, new URL(req.url).pathname.split('/api/')[1] ?? '', ip); }
    catch (e) {
      if (e instanceof RoomError) return json(e.status, { error: e.code, message: e.message });
      console.error('Uventet feil i serveren:', e?.name, e?.sted ?? ''); return json(500, { error: 'feil', message: 'Noe gikk galt på serveren.' }); // Aldri spilldata i loggen.
    }
  };
}
