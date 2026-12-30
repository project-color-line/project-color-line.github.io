// Fem egne nettlesere i samme rom, mot den ekte serveren.
import assert from 'node:assert/strict';
import { FIX, open } from './felles.mjs';
import { startSky } from '../skyserver.js';
const SKY = { allowFixture: true, away: 1800, beat: 500, grace: 6000, hostGrace: 300 }; // Kortere ventetider enn i ekte spill.
export const nettspill = {
  '14 nett: fem mobiler i samme rom': fem,
  '23 skyserveren: fem mobiler, med linje som ringer': async ({ browser, snap }) => { const s = await startSky(SKY); try { await fem({ browser, url: s.url, snap: snap && ((p, n) => snap(p, 'sky-' + n)) }); assert.ok(s.calls.ring > 20); } finally { s.stop(); } },
  '24 skyserveren: samme spill når nettet sperrer linjen': async ({ browser }) => { const s = await startSky({ ...SKY, linje: false }); try { await fem({ browser, url: s.url, sperret: true }); } finally { s.stop(); } },
};
async function fem({ browser, url, snap, sperret }) {
  const names = ['Olav', 'Henrik', 'Even', 'Sara', 'Ida'], P = {}, seen = {};
  const add = async (n, hash = '') => { const p = P[n] = await open(browser, url + hash, { names: [], settings: { sound: false }, store: { seenHow: true, draft: { groupId: null, name: 'Gjengen', players: [], rules: { hintTime: 30 } } } }); seen[n] = ''; return p; };
  const host = await add('Olav'); await host.tap('Spill på nett'); await snap?.(host, 'nett-start'); await host.tap('Lag et rom'); await host.locator('#mittnavn').fill('Olav'); await host.tap('Lag rommet');
  const code = (await host.locator('.code').innerText()).replace(/\s/g, ''); assert.match(code, /^[A-Z2-9]{5}$/);
  await host.tap('Vis QR-kode'); await snap?.(host, 'nett-qr'); await host.btn('Lukk').click(); await host.waitForTimeout(350);
  for (const [i, n] of names.slice(1).entries()) {
    const p = await add(n, i === 1 ? `#rom-${code}` : ''); if (i === 3) await p.evaluate(c => { location.hash = 'rom-' + c; }, code); // Lenken åpnes mens spillet alt er fremme.
    if (i % 2 === 0) { await p.tap('Spill på nett'); await p.tap('Bli med i et rom'); await p.locator('#romkode').fill(code.toLowerCase()); }
    if (n === 'Henrik') { await p.locator('#mittnavn').fill('olav'); await p.tap('Bli med'); await p.getByText('er allerede i rommet').waitFor(); }
    await p.locator('#mittnavn').fill(n); await p.tap('Bli med'); await p.tap('Jeg er klar');
  }
  await host.getByText('5 spillere').waitFor(); await snap?.(host, 'nett-rom'); await snap?.(P.Sara, 'nett-gjest'); await host.tap('Del ut kort');
  const words = {}; await Promise.all(names.map(async n => { const p = P[n]; words[n] = await p.hold(() => p.locator('.face-up').innerText()); assert.equal(await p.locator('.face-up').count(), 0); if (n === 'Ida') await snap?.(p, 'nett-kort'); await p.tap('Jeg har sett kortet'); }));
  assert.match(words.Olav, /Lilje/); assert.match(words.Henrik, /Tulipan/); assert.match(words.Even, /ikke/); for (const n of names) assert.ok(!(words[n].includes('Lilje') && words[n].includes('Tulipan')));
  await P.Henrik.btn('Meny').click(); await P.Henrik.btn(/^Se kortet ditt igjen/).click(); await P.Henrik.hold(async () => assert.match(await P.Henrik.locator('.face-up').innerText(), /Tulipan/)); await P.Henrik.btn('Lukk').click(); // Glemt ordet
  await P.Olav.getByText('Din tur, Olav').waitFor(); await snap?.(P.Sara, 'nett-venter'); await P.Olav.tap('Neste spiller'); await P.Henrik.getByText('Din tur, Henrik').waitFor(); await snap?.(P.Henrik, 'nett-tur');
  await P.Henrik.reload(); await P.Henrik.getByText('Din tur, Henrik').waitFor(); await P.Henrik.tap('Neste spiller'); // Oppdatert side beholder plassen.
  for (const n of ['Even', 'Sara']) await P[n].tap('Neste spiller'); await P.Ida.tap('Ferdig'); await host.tap('Gå til avstemning');
  await Promise.all(names.map(async n => { const p = P[n]; await p.getByRole('radio', { name: n === 'Even' ? 'Olav' : 'Even', exact: true }).click(); if (n === 'Ida') await snap?.(p, 'nett-stemme'); await p.btn('Bekreft stemme').dblclick(); }));
  await host.tap('Vis resultatet'); await host.tap('Fortsett'); await P.Sara.getByText('Even har én siste sjanse').waitFor(); await snap?.(P.Sara, 'nett-sjanse');
  for (const n of ['Olav', 'Henrik', 'Sara']) assert.ok(!(await P[n].content()).match(/Lilje|Tulipan/), `${n} har et hemmelig ord i siden`);
  await P.Even.tap('Skriv svaret'); await P.Even.locator('#gjett').fill('lilje'); await P.Even.tap('Se over svaret'); await P.Even.tap('Lås svaret');
  for (const n of names) await P[n].getByText('Even tok alle på senga').waitFor(); await P.Sara.waitForTimeout(1200); await snap?.(P.Sara, 'nett-resultat');
  await host.tap('Spill igjen'); await Promise.all(names.map(n => P[n].btn('Hold for å se').waitFor()));
  await host.context().close(); await P.Henrik.getByText('Olav er frakoblet').waitFor(); await snap?.(P.Henrik, 'nett-borte');
  await P.Henrik.getByText('er borte').waitFor({ timeout: 8000 }); await snap?.(P.Henrik, 'nett-ny-vert'); await P.Henrik.tap('Avbryt og del ut på nytt'); await P.Sara.getByText('4 spillere').first().waitFor();
  for (const n of names.slice(1)) assert.deepEqual(P[n].errors.filter(e => !/Failed to load|ERR_/.test(e) && !(sperret && /WebSocket/.test(e))), []);
  await Promise.all(names.slice(1).map(n => P[n].context().close()));
}
