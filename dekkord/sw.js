// Legger hele spillet på enheten, slik at lokalspillet virker i flymodus. VERSION og FILES fylles ut av «npm run build».
const VERSION = '8720630caef4';
const FILES = ["css/app.css","fonts/atkinson-next.woff2","fonts/dm-mono.woff2","fonts/dm-sans.woff2","fonts/space-grotesk.woff2","icons/apple-180.png","icons/ikon-192.png","icons/ikon-512.png","icons/ikon.svg","icons/maskert-512.png","js/app.js","js/core/evening.js","js/core/game.js","js/core/rng.js","js/core/rules.js","js/core/wordbank.js","js/core/words.js","js/install.js","js/local.js","js/net.js","js/store.js","js/ui/art.js","js/ui/history.js","js/ui/home.js","js/ui/lib.js","js/ui/online.js","js/ui/play.js","js/ui/result.js","js/ui/settings.js","js/ui/setup.js","js/ui/share.js","js/ui/words.js","js/vendor/preact-htm.js","js/vendor/uqr.js","manifest.webmanifest","spill.html"];
const CACHE = 'dekkord-' + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dekkord-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || url.pathname.startsWith(scope.pathname + 'api/')) return;
  const file = url.pathname.slice(scope.pathname.length), page = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async c => {
    // Forsiden og nedlastinger hentes fra nettet. Uten nett åpnes spillet i stedet.
    if (page && !/^spill(\.html)?$/.test(file)) return fetch(e.request).catch(() => c.match('spill.html'));
    return (await c.match(page ? 'spill.html' : url.pathname, { ignoreSearch: true })) ?? fetch(e.request);
  }));
});
