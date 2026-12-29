// Lager PNG-ikonene fra icons/ikon.svg. Kjøres bare når ikonet endres.
import { chromium } from '../tests/nettleser/felles.mjs';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../icons/ikon.svg', import.meta.url), 'utf8'), full = svg.replace(' rx="116"', ''), b = await chromium.launch();
for (const [name, size, src, scale] of [['ikon-192', 192, svg, 1], ['ikon-512', 512, svg, 1], ['apple-180', 180, full, 1], ['maskert-512', 512, full, 0.78]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0;background:${src === full ? '#101019' : 'transparent'};display:grid;place-items:center;height:100vh}svg{width:${size * scale}px;height:${size * scale}px;display:block}</style>${src}`);
  await p.screenshot({ path: new URL(`../icons/${name}.png`, import.meta.url).pathname, omitBackground: true }); await p.close();
}
await b.close();
