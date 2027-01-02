// Keeps the app shell available offline. Data never passes through here: only files of this folder.
const CACHE = 'prep-shell-v9';
const SHELL = ['./', 'index.html', 'app.css', 'theme.js', 'app.js', 'engine.js', 'logic.js', 'store.js', 'dom.js', 'look.js',
  'art.js', 'creatures.js', 'climb.js', 'stickers.js', 'scene.js', 'shell.js', 'today.js', 'recall.js', 'play.js',
  'work.js', 'pages.js', 'roadmap.js', 'visuals.js', 'visuals.css', 'assets/LondrinaSolid-Black.woff2', 'assets/FamiljenGrotesk.woff2', 'assets/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('prep-shell') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first, so a new version shows up at once; the cache is the offline fallback. The cost: if the connection
// drops during the very first load after a release, a new file may be missing until the next load online.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // 'no-cache' revalidates, so scripts from two releases are never mixed.
  event.respondWith(fetch(event.request.url, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(event.request, copy)); }
    return res;
  }).catch(() => caches.match(event.request, { ignoreSearch: true })));
});
