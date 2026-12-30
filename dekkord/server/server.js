// DEKKORD på nett. Ingen avhengigheter. Start med: node server/server.js
import { createServer } from 'node:http';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Room, RoomError } from './room.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.apk': 'application/vnd.android.package-archive', '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8' };
const PUBLIC = /^(index\.html|spill\.html|sw\.js|manifest\.webmanifest|(css|js|fonts|icons|nettside|last-ned)\/[\w./-]+)$/;
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'";
const LETTERS = 'ABCDEFGHJKMNPQRTUVWXY346789';
const secure = n => randomInt(n), rng = () => randomInt(2 ** 32) / 2 ** 32, hash = t => createHash('sha256').update(t).digest('hex');

export function lanAddress() {
  for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return null;
}

export function createDekkord({ allowFixture = false, beat = 10000, tick = 1000, emptyFor = 600000, maxRooms = 500, trustProxy = false, grace, hostGrace } = {}) {
  const rooms = new Map(), streams = new Map(), hits = new Map(); // streams: kode -> Set({ id, res })
  const limit = (key, max, per) => { const now = Date.now(), h = hits.get(key); if (!h || now > h.until) { hits.set(key, { n: 1, until: now + per }); return; } if (++h.n > max) throw new RoomError('mange', 'For mange forsøk. Vent litt og prøv igjen.', 429); };
  const push = room => { for (const s of streams.get(room.code) ?? []) send(s, room); };
  const send = (s, room) => { const v = room.view(s.id); s.res.write(JSON.stringify(v) + '\n'); if (v.borte) s.res.end(); };

  const timers = [
    setInterval(() => { for (const room of rooms.values()) { if (room.tick()) push(room); if (!room.members.some(m => m.awaySince == null) && Date.now() - room.touched > emptyFor) { rooms.delete(room.code); streams.delete(room.code); } } for (const [k, h] of hits) if (Date.now() > h.until) hits.delete(k); }, tick),
    setInterval(() => { for (const set of streams.values()) for (const s of set) s.res.write('\n'); }, beat),
  ];
  timers.forEach(t => t.unref());

  async function body(req, max) {
    let size = 0; const parts = [];
    for await (const c of req) { size += c.length; if (size > max) throw new RoomError('stor', 'Meldingen er for stor.', 413); parts.push(c); }
    try { const v = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* under */ }
    throw new RoomError('format', 'Meldingen kunne ikke leses.', 400);
  }
  const json = (res, status, data) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };

  async function api(req, res, path, ip) {
    if (path === 'status' && req.method === 'GET') { const lan = /^(localhost|127\.|\[::1\])/.test(req.headers.host ?? '') ? lanAddress() : null; return json(res, 200, { dekkord: 1, lan: lan ? `http://${lan}:${req.socket.localPort}/` : null }); }
    if (path === 'rooms' && req.method === 'POST') {
      limit('lag' + ip, 20, 60000); if (rooms.size >= maxRooms) throw new RoomError('fullt', 'Det er for mange rom akkurat nå. Prøv igjen senere.', 503);
      const b = await body(req, 4096); let code; do code = Array.from({ length: 5 }, () => LETTERS[secure(LETTERS.length)]).join(''); while (rooms.has(code));
      const room = new Room(code, { rng, allowFixture, grace, hostGrace }), token = randomBytes(24).toString('hex'), m = room.join({ name: String(b.name ?? ''), tokenHash: hash(token) });
      rooms.set(code, room); return json(res, 201, { code, id: m.id, token });
    }
    const [, code, what] = /^rooms\/([A-Za-z0-9]{1,8})\/(join|stream|do)$/.exec(path) ?? [];
    if (!code) throw new RoomError('ukjent', 'Fant ikke siden.', 404);
    if (what === 'join') limit('bli' + ip, 60, 60000);
    const room = rooms.get(code.toUpperCase()); if (!room) throw new RoomError('kode', 'Fant ikke noe rom med denne koden.', 404);
    if (what === 'join' && req.method === 'POST') {
      const b = await body(req, 4096), token = randomBytes(24).toString('hex'), m = room.join({ name: String(b.name ?? ''), tokenHash: hash(token) });
      push(room); return json(res, 201, { code: room.code, id: m.id, token });
    }
    const token = /^Bearer ([a-f0-9]{48})$/.exec(req.headers.authorization ?? '')?.[1], me = token && room.members.find(m => m.tokenHash === hash(token));
    if (!me) throw new RoomError('ukjent', 'Du er ikke med i dette rommet lenger.', 401);
    if (what === 'stream' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
      const set = streams.get(room.code) ?? new Set(), s = { id: me.id, res }; streams.set(room.code, set);
      const mine = [...set].filter(x => x.id === me.id); if (mine.length >= 4) mine[0].res.end();
      set.add(s); room.connect(me.id); push(room);
      res.on('error', () => {}); res.on('close', () => { set.delete(s); room.disconnect(me.id); push(room); }); return;
    }
    if (what === 'do' && req.method === 'POST') { limit('do' + me.id, 60, 5000); const a = await body(req, 600000); room.do(me.id, a); push(room); return json(res, 200, { ok: true }); }
    throw new RoomError('metode', 'Metoden støttes ikke.', 405);
  }

  const server = createServer(async (req, res) => {
    const ip = (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress;
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    try {
      const path = normalize(decodeURIComponent(req.url.split('?')[0])).split(sep).join('/').replace(/^\/+/, '');
      if (path.startsWith('api/')) {
        // Spillet kan ligge på en annen adresse enn serveren. Tilgangen ligger i en egen hodelinje, aldri i kapsler.
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', 'authorization, content-type'); res.setHeader('access-control-max-age', '600');
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        return await api(req, res, path.slice(4), ip);
      }
      const file = path === '' || path === '.' ? 'spill.html' : path === 'spill' ? 'spill.html' : path; // Serveradressen går rett til spillet.
      if (!['GET', 'HEAD'].includes(req.method) || !PUBLIC.test(file)) { res.writeHead(404); return res.end('Fant ikke siden.'); }
      let data = await readFile(join(ROOT, file)); if (file === 'spill.html') data = String(data).replace(/(name="dekkord-server" content=")[^"]*/, '$1'); // Denne serveren er spillserveren.
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'content-security-policy': CSP }); res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof RoomError) return json(res, e.status, { error: e.code, message: e.message });
      if (e?.code === 'ENOENT' || e instanceof URIError) { res.writeHead(404); return res.end('Fant ikke siden.'); }
      console.error('Uventet feil i serveren:', e?.name); json(res, 500, { error: 'feil', message: 'Noe gikk galt på serveren.' }); // Aldri spilldata i loggen.
    }
  });
  server.on('close', () => timers.forEach(clearInterval));
  return { server, rooms };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT) || 8080;
  const { server } = createDekkord({ allowFixture: process.env.DEKKORD_TEST === '1', trustProxy: process.env.TRUST_PROXY === '1', ...(process.env.DEKKORD_TEST === '1' ? { tick: 200, grace: Number(process.env.DEKKORD_GRACE) || undefined, hostGrace: Number(process.env.DEKKORD_HOSTGRACE) || undefined } : {}) });
  server.listen(port, () => { const lan = lanAddress(); console.log(`DEKKORD kjører.\nPå denne maskinen: http://localhost:${port}/${lan ? `\nPå mobiler på samme nett: http://${lan}:${port}/` : ''}`); });
}
