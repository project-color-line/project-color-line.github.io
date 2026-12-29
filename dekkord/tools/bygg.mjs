// Oppdaterer fillisten i sw.js, og lager dist/dekkord.html: hele lokalspillet i én fil.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const root = new URL('..', import.meta.url).pathname, read = f => readFileSync(root + f);
const walk = d => readdirSync(root + d).flatMap(f => statSync(`${root}${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : `${d}/${f}`);
const files = ['index.html', 'manifest.webmanifest', ...['css', 'js', 'fonts', 'icons'].flatMap(walk)].filter(f => !/\.(txt|md)$/.test(f)).sort();
const version = createHash('sha256').update(files.map(f => f + createHash('sha256').update(read(f)).digest('hex')).join()).digest('hex').slice(0, 12);
writeFileSync(root + 'sw.js', read('sw.js').toString().replace(/const VERSION = .*;/, `const VERSION = '${version}';`).replace(/const FILES = \[[^\]]*\];/, `const FILES = ${JSON.stringify(files)};`));

const js = (await build({ entryPoints: [root + 'js/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', charset: 'utf8', legalComments: 'none', write: false })).outputFiles[0].text;
let css = read('css/app.css').toString().replace(/url\(["']?\.\.\/(fonts\/[^"')]+)["']?\)/g, (_, f) => `url(data:font/woff2;base64,${read(f).toString('base64')})`);
css = (await build({ stdin: { contents: css, loader: 'css' }, minify: true, write: false, target: 'es2022' })).outputFiles[0].text;
const icon = `data:image/svg+xml,${encodeURIComponent(read('icons/ikon.svg').toString())}`;
let page = read('index.html').toString()
  .replace(/<!-- Adressen til[^\n]*\n<meta name="dekkord-server"[^\n]*\n/, '').replace(/<link rel="manifest"[^>]*>\n?/, '').replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '')
  .replace(/<link rel="icon"[^>]*>/, () => `<link rel="icon" href="${icon}">`).replace(/<link rel="(modulepreload|preload)"[^>]*>\n?/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`);
const about = 'DEKKORD er et norsk selskapsspill for 3 til 20 venner rundt én mobil, i samme sjanger som Imposter, Undercover og Mr. White. Alle får et hemmelig ord, men noen får et annet ord eller ikke noe ord. Spillerne holder inne et kort for å se ordet, gir hint, diskuterer og stemmer. Mørk flate med lavendelfargede kort og en maske.';
const notice = ['preact', 'htm', 'uqr', 'space-grotesk', 'dm-sans', 'dm-mono', 'atkinson-hyperlegible-next'].map(n => { const t = read(`lisenser/${n}.txt`).toString(); return `${n}: ${(t.match(/Copyright \(?[^\n]*\d{4}[^\n]*/) ?? [''])[0].trim()} ${n === 'preact' || n === 'uqr' ? 'MIT' : n === 'htm' ? 'Apache-2.0' : 'SIL OFL 1.1'}`; }).join('\n').replace(/--/g, '-');
page = page.replace(/(<title>[^<]*<\/title>\n)/, (_, t) => `${t}<meta name="claude:search" content="${about}">\n<!-- Lisenser\n${notice}\n-->\n`);
mkdirSync(root + 'dist', { recursive: true }); writeFileSync(root + 'dist/dekkord.html', page);
console.log(`Versjon ${version}. ${files.length} filer i sw.js. dist/dekkord.html er ${Math.round(page.length / 1024)} kB.`);
