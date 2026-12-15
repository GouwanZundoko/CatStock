const scope = self.registration.scope;
const prefix = 'neko-home:' + scope + ':';
const cacheName = prefix + 'v6';
const files = [
  'index.html', 'manifest.json', 'css/style.css',
  'js/app.js', 'js/db.js', 'js/utils.js', 'js/inventory.js', 'js/calendar.js',
  'js/history.js', 'js/settings.js', 'js/export.js', 'js/firebase.js',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png'
];
const urls = new Set(files.map(file => new URL(file, scope).href));
const shell = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && (url.pathname === new URL(scope).pathname || url.pathname === new URL(shell).pathname)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(shell)) || fetch(request)));
  } else if (urls.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) || fetch(request)));
  }
});
