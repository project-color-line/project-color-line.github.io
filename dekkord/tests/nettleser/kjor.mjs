// npm run test:nettleser [-- del av navn] [-- --bilder mappe]
import { mkdirSync } from 'node:fs';
import { chromium, startServer } from './felles.mjs';
import { lokalt } from './lokalt.mjs';
import { nettspill } from './nett.mjs';
const args = process.argv.slice(2), bi = args.indexOf('--bilder'), dir = bi >= 0 ? args.splice(bi, 2)[1] : null, only = args[0];
if (dir) mkdirSync(dir, { recursive: true });
const srv = await startServer(Number(process.env.PORT) || 8190, { DEKKORD_TEST: '1', DEKKORD_GRACE: '3000', DEKKORD_HOSTGRACE: '800' }), browser = await chromium.launch(), t0 = Date.now();
const queue = Object.entries({ ...lokalt, ...nettspill }).filter(([n]) => !only || only.split(',').some(o => n.startsWith(o))); let bad = 0; const total = queue.length;
const snap = dir && (async (p, n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${n}.png` }); });
await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = queue.shift());) { const [name, f] = x, t = Date.now(); try { const p = await f({ browser: { newContext: async o => { const c = await browser.newContext(o); c.on('page', q => { q.navn = name; }); return c; } }, url: srv.url, snap }); await p?.context().close(); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { bad++; if (dir) { let i = 0; for (const c of browser.contexts()) for (const q of c.pages()) if (q.navn === name) await q.screenshot({ path: `${dir}/FEIL-${name.slice(0, 3).trim()}-${i++}.png` }).catch(() => {}); } console.log(`FEIL  ${name}\n${e.stack.split('\n').slice(0, 26).join('\n')}`); } } }));
await browser.close(); srv.stop(); console.log(`${total - bad} av ${total} besto på ${Math.round((Date.now() - t0) / 1000)} s.`); process.exit(bad ? 1 : 0);
