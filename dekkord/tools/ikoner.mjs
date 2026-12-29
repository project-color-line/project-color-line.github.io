// Lager PNG-ikonene fra icons/ikon.svg. Kjøres bare når ikonet endres.
import { chromium } from '../tests/nettleser/felles.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../icons/ikon.svg', import.meta.url), 'utf8'), full = svg.replace(' rx="116"', ''), b = await chromium.launch();
for (const [name, size, src, scale] of [['ikon-192', 192, svg, 1], ['ikon-512', 512, svg, 1], ['apple-180', 180, full, 1], ['maskert-512', 512, full, 0.78]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0;background:${src === full ? '#101019' : 'transparent'};display:grid;place-items:center;height:100vh}svg{width:${size * scale}px;height:${size * scale}px;display:block}</style>${src}`);
  await p.screenshot({ path: new URL(`../icons/${name}.png`, import.meta.url).pathname, omitBackground: true }); await p.close();
}
// Android: ferdig ikon for eldre telefoner, og et gjennomsiktig lag for ikoner med valgfri form.
const mask = svg.replace(/<rect width="512"[^>]*>/, ''), dir = d => { const u = new URL(`../android/res/mipmap-${d}/`, import.meta.url).pathname; mkdirSync(u, { recursive: true }); return u; };
for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) for (const [name, size, src, scale] of [['ikon', 48 * k, svg, 1], ['ikon_foran', 108 * k, mask, 0.62]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0;display:grid;place-items:center;height:100vh}svg{width:${size * scale}px;height:${size * scale}px;display:block}</style>${src}`);
  await p.screenshot({ path: `${dir(d)}${name}.png`, omitBackground: true }); await p.close();
}
await b.close();
