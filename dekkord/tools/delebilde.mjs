// Lager bildet som vises når noen deler lenken til nettsiden. Kjøres bare når forsiden endrer utseende.
import { chromium, startServer } from '../tests/nettleser/felles.mjs';
const srv = await startServer(9320), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await p.goto(srv.url + 'index.html'); await p.addStyleTag({ content: '.top,.cta,.turn,.help,main,.app,footer{display:none!important}.hero{height:630px;min-height:0!important}.first{padding:0 70px!important;grid-template-columns:1.25fr .75fr!important}h1{font-size:104px!important}.pitch p{font-size:29px!important;line-height:1.4}.deck{width:310px!important}.pitch::before{content:"DEKKORD";display:block;font:700 34px/1 var(--display);color:var(--ink);margin-bottom:26px}' });
await p.locator('.pitch p').first().evaluate(e => { e.textContent = 'Norsk Imposter-spill for 3 til 20 venner rundt én mobil.'; }); await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: new URL('../nettside/bilder/del.jpg', import.meta.url).pathname, type: 'jpeg', quality: 88 }); await b.close(); srv.stop();
