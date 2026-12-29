import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
createServer(async (q, r) => { let p = normalize(decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(root, p)); r.writeHead(200, { 'content-type': T[extname(p)] ?? 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(process.env.PORT ?? 8080);
