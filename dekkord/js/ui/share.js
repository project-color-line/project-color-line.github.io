// Delekort og filer. Ingenting sendes noe sted av seg selv.
import { toast } from './lib.js';

const token = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function lines(c, text, width) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    let word = w;
    while (c.measureText(word).width > width) { let k = word.length; while (k > 1 && c.measureText(word.slice(0, k)).width > width) k--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, k)); word = word.slice(k); }
    if (c.measureText(line ? line + ' ' + word : word).width > width) { out.push(line); line = word; } else line = line ? line + ' ' + word : word;
  }
  if (line) out.push(line); return out;
}
export async function drawShareCard({ quote, why, word, name }) {
  await document.fonts?.ready;
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), bg = token('--bg'), ink = token('--k-ink');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2, H / 2); c.rotate(-0.035); c.translate(-W / 2, -H / 2);
  const g = c.createLinearGradient(110, 110, 970, 1240); g.addColorStop(0, token('--ka-1')); g.addColorStop(1, token('--ka-2'));
  c.beginPath(); c.roundRect(105, 105, 870, 1140, 90); c.fillStyle = g; c.fill(); c.save(); c.clip();
  c.strokeStyle = token('--ka-line'); c.lineWidth = 3; c.globalAlpha = 0.75;
  for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(190, 190, 520 + 34 * i, 560 + 46 * i, 0, 0, 7); c.stroke(); c.beginPath(); c.ellipse(900, 1290, 470 + 24 * i, 440 + 38 * i, 0, 0, 7); c.stroke(); }
  c.restore(); c.globalAlpha = 1;
  c.save(); c.translate(W / 2, 290); c.rotate(-0.157); c.fillStyle = ink; c.beginPath(); c.roundRect(-165, -48, 330, 96, 48); c.fill(); c.fillStyle = token('--k-eye');
  for (const [x, a] of [[-55, 0.24], [54, -0.27]]) { c.save(); c.translate(x, 0); c.rotate(a); c.beginPath(); c.roundRect(-33, -15, 66, 30, 13); c.fill(); c.restore(); } c.restore();
  // Tekstfelt med jevn bakgrunn, slik at linjene aldri går gjennom ordene.
  let size = 104, q; do { c.font = `700 ${size}px "Atkinson Next", Verdana, sans-serif`; q = lines(c, `«${quote}»`, 700); size -= 6; } while ((q.length > 3 || Math.max(...q.map(l => c.measureText(l).width)) > 700) && size > 44);
  const lh = (size + 6) * 1.12; c.font = '500 40px "DM Sans", sans-serif'; const w2 = why ? lines(c, why, 690).slice(0, 4) : [];
  const box = 90 + q.length * lh + (name ? 62 : 0) + (w2.length ? 24 + w2.length * 54 : 0) + (word ? 130 : 0) + 40, top = Math.max(400, 780 - box / 2);
  c.fillStyle = token('--flate'); c.beginPath(); c.roundRect(170, top, 740, box, 48); c.fill();
  c.textAlign = 'center'; c.fillStyle = token('--head'); let y = top + 60 + lh * 0.72;
  c.font = `700 ${size + 6}px "Atkinson Next", Verdana, sans-serif`; for (const l of q) { c.fillText(l, W / 2, y); y += lh; }
  c.fillStyle = token('--body'); y -= 6;
  if (name) { c.font = '700 40px "DM Sans", sans-serif'; c.fillText(name, W / 2, y); y += 62; }
  if (w2.length) { c.font = '500 40px "DM Sans", sans-serif'; y += 14; for (const l of w2) { c.fillText(l, W / 2, y); y += 54; } }
  if (word) { y += 34; c.font = '500 34px "DM Sans", sans-serif'; c.fillText('Ordet var', W / 2, y); y += 62; c.fillStyle = token('--head'); let ws = 56; do c.font = `700 ${ws}px "Atkinson Next", Verdana, sans-serif`; while (c.measureText(word).width > 680 && --ws > 20); c.fillText(word, W / 2, y); }
  c.fillStyle = ink; c.font = '700 54px "Space Grotesk", sans-serif'; c.fillText('DEKKORD', W / 2, 1180); c.restore();
  return new Promise(r => cv.toBlob(r, 'image/png'));
}

// Rekkefølge: delingsmenyen, Claude sin egen nedlasting, vanlig nedlasting.
// I Android-appen åpnes telefonens egen delemeny, der filen også kan lagres.
const android = (name, blob) => new Promise(done => { const r = new FileReader(); r.onload = () => { globalThis.DekkordApp.save(name, blob.type || 'application/octet-stream', String(r.result).split(',')[1]); done(true); }; r.onerror = () => done(false); r.readAsDataURL(blob); });
export async function shareImage(blob) {
  const file = new File([blob], 'dekkord-sitat.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  saveFile('dekkord-sitat.png', blob);
}
export async function saveFile(name, blob) {
  if (globalThis.DekkordApp) return android(name, blob);
  if (globalThis.claude?.use) {
    try { const d = await Promise.race([globalThis.claude.use('downloads'), new Promise(r => setTimeout(r, 2500, null))]); if (d) { await d.save({ filename: name, data: blob }); return true; } } catch { return false; }
    toast('Nedlasting er sperret her. Hold på bildet, eller bruk «Kopier».'); return false;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
