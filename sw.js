// Offline režim: aplikace se otevře i bez signálu.
// Vlastní soubory: vždy nejdřív z internetu (nová verze se projeví hned po obnovení stránky), bez signálu z mezipaměti.
// Knihovny Firebase a písmo: z mezipaměti (adresy mají v sobě verzi, nemění se).
const CACHE = 'cleo-v2';
const SHELL = ['./', 'index.html', 'app.js', 'config.js', 'styles.css', 'icon.svg', 'manifest.webmanifest'];
const STATIC = /^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;
  if (STATIC.test(url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (new URL(url).origin !== self.location.origin) return;
  // no-cache: vždy se zeptá GitHubu, jestli není nová verze (jinak by prohlížeč až 10 minut držel starou).
  e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))));
});
