// DEKKORD har flyttet til https://dekkord-imposter.github.io/.
// Denne filen erstatter den gamle, rydder bort spillfilene den la på enheten, og slår seg selv av. Da slipper neste besøk til den nye adressen.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dekkord-')).map(k => caches.delete(k)))).then(() => self.registration.unregister())));
