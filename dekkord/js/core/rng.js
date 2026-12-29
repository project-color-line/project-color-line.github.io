// Ekte tilfeldighet i vanlige spill. Testene bruker seeded().
export const random = () => { const b = new Uint32Array(1); globalThis.crypto.getRandomValues(b); return b[0] / 2 ** 32; };
export const newId = (prefix = '') => prefix + [...globalThis.crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
