// Etterligner det skyserveren får av Supabase: en database, og en linje som ringer mobilene. Brukes bare i testene.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createSky } from '../server/sky.js';

const copy = x => x == null ? null : JSON.parse(JSON.stringify(x)), wait = () => new Promise(r => setTimeout(r, Math.random() * 4)); // Som et ekte kall: tar litt tid og kan flettes med andre.
export function memory() {
  const rom = new Map(), forsok = new Map();
  return {
    rom, klar: async () => true, tid: async () => Date.now(),
    async forsok(k, max, sek) { const f = forsok.get(k), now = Date.now(); if (!f || f.til < now) { forsok.set(k, { n: 1, til: now + sek * 1000 }); return 1 <= max; } return ++f.n <= max; },
    async ny(kode, hot, cold, hash, maks) { await wait(); if (rom.size >= maks) return 'fullt'; if (rom.has(kode)) return 'finnes'; rom.set(kode, { v: 1, hot: copy(hot), cold: copy(cold), seen: { [hash]: Date.now() } }); return 'ok'; },
    async se(kode, hash, cold) { await wait(); const r = rom.get(kode); if (!r) return null; if (r.hot.members.some(m => m.tokenHash === hash)) r.seen[hash] = Date.now(); const out = copy({ v: r.v, hot: r.hot, seen: r.seen, now: Date.now(), cold: cold ? r.cold : null }); await wait(); return out; },
    async lagre(kode, v, hot, cold, hash) { await wait(); const r = rom.get(kode); if (r?.v !== v) return false; r.v++; r.hot = copy(hot); if (cold) r.cold = copy(cold); if (hash) r.seen[hash] = Date.now(); return true; },
    async slett(kode, v) { return rom.get(kode)?.v === v && rom.delete(kode); },
  };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export async function startSky({ port = 0, lager = memory(), linje = true, ...opt } = {}) {
  const socks = new Set(), calls = { api: 0, ring: 0 }; let base;
  const text = s => { const b = Buffer.from(s), h = b.length < 126 ? Buffer.from([0x81, b.length]) : Buffer.from([0x81, 126, b.length >> 8, b.length & 255]); return Buffer.concat([h, b]); };
  const ring = (tema, seq) => { calls.ring++; for (const s of socks) if (s.tema === 'realtime:' + tema) s.write(text(JSON.stringify({ topic: s.tema, event: 'broadcast', ref: null, payload: { type: 'broadcast', event: 'nytt', payload: { seq } } }))); };
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path.startsWith('/fn/api/')) {
      calls.api++; const parts = []; for await (const c of req) parts.push(c);
      const r = await sky(new Request(base + req.url.slice(1), { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body: Buffer.concat(parts) } : {}) }), '127.0.0.1');
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
    }
    try {
      const file = path === '/' ? '/spill.html' : path; if (file.includes('..')) throw 0; let data = await readFile(new URL('..' + file, import.meta.url));
      if (file === '/spill.html') data = String(data).replace(/(name="dekkord-server" content=")[^"]*/, `$1${base}fn/`);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  server.on('upgrade', (req, s) => {
    if (!server.linje) return s.destroy();
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    socks.add(s); let buf = Buffer.alloc(0); s.on('close', () => socks.delete(s)); s.on('error', () => {});
    s.on('data', d => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 6) return; let n = buf[1] & 127, o = 2; if (n === 126) { n = buf.readUInt16BE(2); o = 4; } if (buf.length < o + 4 + n) return;
        const mask = buf.subarray(o, o + 4), body = Buffer.from(buf.subarray(o + 4, o + 4 + n).map((x, i) => x ^ mask[i % 4])), op = buf[0] & 15; buf = buf.subarray(o + 4 + n);
        if (op === 8) return s.end(); if (op !== 1) continue;
        const m = JSON.parse(body); if (m.event === 'phx_join') s.tema = m.topic;
        s.write(text(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })));
      }
    });
  });
  server.linje = linje; await new Promise(r => server.listen(port, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  const sky = createSky({ lager, ring, salt: 'test', linje: { url: base.replace('http', 'ws') + 'linje', nokkel: 'test' }, ...opt });
  return { url: base, lager, calls, server, cut: () => { for (const s of socks) s.destroy(); }, stop: () => { for (const s of socks) s.destroy(); server.closeAllConnections(); server.close(); } };
}
