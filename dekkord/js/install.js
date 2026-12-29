// Installasjon på hjemskjermen og bruk uten nett.
import { notify } from './store.js';
let prompt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const install = {
  // skjult: allerede installert, eller siden kan ikke installeres herfra
  state() {
    if (standalone() || !globalThis.isSecureContext || !document.querySelector('link[rel=manifest]') || location.protocol === 'file:') return 'skjult';
    if (prompt) return 'klar';
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : 'android';
  },
  async ask() { const p = prompt; prompt = null; await p?.prompt(); notify(); },
};
export function startInstall() {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; notify(); });
  addEventListener('appinstalled', () => { prompt = null; notify(); });
  if ('serviceWorker' in navigator && isSecureContext && document.querySelector('link[rel=manifest]') && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
