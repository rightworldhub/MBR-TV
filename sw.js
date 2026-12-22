const VERSI = 'baiturrahman-v1';
const ASET = ['./','index.html','styles.css','app.js','manifest.json'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSI).then(c => c.addAll(ASET)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('baiturrahman-') && n !== VERSI).map(n => caches.delete(n))))
    .then(() => self.clients.claim())));
// Tampilkan dari cache, perbarui di belakang layar. Google Sheets tidak di-cache di sini.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  const baru = fetch(r).then(async res => {
    if (res.ok) await (await caches.open(VERSI)).put(r, res.clone());
    return res;
  });
  e.waitUntil(baru.catch(() => {}));
  e.respondWith(caches.match(r, {ignoreSearch: true}).then(c => c || baru));
});
