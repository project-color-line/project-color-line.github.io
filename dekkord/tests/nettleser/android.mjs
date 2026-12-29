// Spiller med index.html slik den ligger i APK-en, uten nett og med en etterligning av broen til Android.
// Bruk: node tests/nettleser/android.mjs <mappe der APK-en er pakket ut>. Erstatter ikke prøving på en ekte telefon.
import assert from 'node:assert/strict';
import { chromium, open, NAMES } from './felles.mjs';
const url = 'file://' + process.argv[2] + '/assets/index.html', b = await chromium.launch(), three = NAMES.slice(0, 3);
const bro = () => { globalThis.kall = []; globalThis.DekkordApp = { awake: v => kall.push(['awake', v]), bars: c => kall.push(['bars', c]), save: (n, t, d) => kall.push(['save', n, t, d.length]) }; Object.defineProperty(navigator, 'wakeLock', { value: undefined, configurable: true }); };
const newContext = b.newContext.bind(b); b.newContext = async o => { const c = await newContext({ ...o, offline: true }); await c.addInitScript(bro); return c; };
const p = await open(b, url, { names: three, rules: { hintLog: true }, fix: { roles: { Even: 'mrwhite' }, word: { pairId: 'p:a~b', category: 'Blomster', civ: 'Lilje', alt: 'Tulipan', ok: [] }, start: 'Olav' } });
const back = async () => { const r = await p.evaluate(() => dekkordBack()); await p.waitForTimeout(400); return r; }, calls = k => p.evaluate(x => kall.filter(c => c[0] === x), k);
assert.equal(await back(), false, 'forsiden legger appen bort'); assert.equal(await p.btn('Spill på nett').count(), 0);
await p.tap('Innstillinger'); await p.getByRole('radio', { name: /Papir/ }).click(); assert.match((await calls('bars')).at(-1)[1], /^#[0-9a-f]{6}$/i); await p.getByRole('radio', { name: /Midnatt/ }).click(); assert.equal(await back(), true);
await p.tap('Spill på én mobil'); await p.tap('Flere valg'); await back(); await p.tap('Del ut kort'); await p.deal(3); assert.deepEqual((await calls('awake')).at(-1), ['awake', true]);
assert.equal(await back(), true); await p.getByRole('dialog').waitFor(); await back(); assert.equal(await p.getByRole('dialog').count(), 0, 'tilbake lukker menyen');
await p.tap('Start runden'); for (const [i, h] of ['hage', 'linjal', 'pen'].entries()) { await p.locator('#hintord').fill(h); await p.tap(i < 2 ? 'Neste spiller' : 'Start diskusjon'); }
await p.reload(); await p.tap(/^Fortsett partiet/); await p.tap('Fortsett partiet'); await p.allVote('Even', three, 'Olav'); await p.tap('Vis resultatet'); await p.tap('Fortsett'); await p.tap('Jeg er Even'); await p.locator('#gjett').fill('x'); await p.tap('Se over svaret'); await p.tap('Lås svaret'); await p.tap('Fortsett');
await p.getByText('De sivile vant').waitFor(); await p.tap('Vis roller og stemmetall'); await p.tap(/linjal/); await p.locator('#hvorfor').fill('Leste feil'); await p.tap('Lagre sitatet'); await p.tap('Lag delekort'); await p.locator('.sharepic').waitFor(); await p.waitForTimeout(400); await p.tap('Del eller lagre'); await p.waitForFunction(() => kall.some(c => c[0] === 'save'));
const s = (await calls('save'))[0]; assert.deepEqual(s.slice(0, 3), ['save', 'dekkord-sitat.png', 'image/png']); assert.ok(s[3] > 10000); assert.deepEqual(p.errors, []);
console.log('ok    Android-filen: helt parti uten nett, tilbakeknapp, omstart, våken skjerm, linjefarger og deling'); await b.close();
