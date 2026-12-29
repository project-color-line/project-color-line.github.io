// Hjelpere for nettlesertestene. Playwright er forhåndsinstallert, eller installeres med «npm i -D playwright».
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
export const NAMES = ['Olav', 'Henrik', 'Even', 'Sara', 'Ida', 'Jonas'];
export const FIX = { roles: { Henrik: 'imposter', Even: 'mrwhite' }, word: { pairId: 'p:lilje~tulipan', category: 'Blomster og planter', civ: 'Lilje', alt: 'Tulipan', ok: [] }, start: 'Olav' };

export async function startServer(port, env = {}) {
  const p = spawn(process.execPath, [new URL('../../server/server.js', import.meta.url).pathname], { env: { ...process.env, PORT: port, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/spill.html`)).ok) return { url: `http://127.0.0.1:${port}/`, stop: () => p.kill() }; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('Serveren startet ikke');
}
const player = (n, i) => ({ id: 'm' + n.toLowerCase(), name: n, color: i % 10, symbol: i % 12 });
export async function open(browser, url, { w = 390, h = 844, scale = 1, fix = FIX, names = NAMES, rules = {}, settings = {}, store = {}, touch = true, media = {}, site = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, locale: 'nb-NO', ...media });
  const page = await ctx.newPage(); page.errors = []; page.setDefaultTimeout(6000);
  page.on('pageerror', e => page.errors.push(e.message)); page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/404/.test(m.text())) page.errors.push(m.text()); });
  await page.addInitScript(({ fix, players, rules, settings, store }) => {
    globalThis.__DEKKORD_TEST__ = fix;
    if (sessionStorage.sadd) return; sessionStorage.sadd = 1;
    const put = (k, v) => localStorage.setItem('dekkord:1:' + k, JSON.stringify(v));
    if (players.length) { put('seenHow', true); put('draft', { groupId: null, name: 'Gjengen', players, rules }); }
    put('settings', settings); for (const k in store) put(k, store[k]);
  }, { fix, players: names.map(player), rules, settings, store });
  await page.goto(url); await page.locator(site ? '#kort' : '#app .screen').waitFor().catch(() => { throw new Error('Siden startet ikke: ' + page.errors.join(' | ')); }); await page.evaluate(() => document.fonts.ready);
  page.btn = (name, opt = {}) => page.getByRole('button', { name, ...opt });
  page.tap = async (name, opt) => { await page.waitForFunction(() => !('laas' in document.documentElement.dataset)); await page.btn(name, opt).click(); };
  page.hold = async (fn, name = /^Hold for å se/) => {
    await page.waitForFunction(() => !('laas' in document.documentElement.dataset));
    const b = await page.btn(name).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.locator('.face-up').waitFor(); const out = await fn?.(); await page.mouse.up(); return out;
  };
  page.deal = async (n = names.length, each) => { for (let i = 0; i < n; i++) { await page.hold(() => each?.(i)); await page.tap('Skjul og gå videre'); } };
  page.hints = async (n = names.length) => { await page.tap('Start runden'); for (let i = 0; i < n; i++) await page.tap(i < n - 1 ? 'Neste spiller' : 'Start diskusjon'); };
  page.votes = async (votes, { start = true } = {}) => {
    if (start) await page.tap('Gå til avstemning');
    for (const [from, to] of votes) { await page.tap(`Jeg er ${from}`); await page.getByRole('radio', { name: to, exact: true }).click(); await page.tap('Bekreft stemme'); }
  };
  page.allVote = (who, names, other) => page.votes(names.map(n => [n, n === who ? other : who]));
  return page;
}
