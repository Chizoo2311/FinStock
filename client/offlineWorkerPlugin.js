// Cache only build assets and the public app shell, never authenticated API data.
export const offlineWorkerPlugin = () => ({
  name: 'finstock-offline-shell',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const files = ['/index.html', ...Object.keys(bundle).filter((name) => name.startsWith('assets/')).map((name) => `/${name}`)];
    const version = `finstock-shell-${Date.now()}`;
    this.emitFile({ type: 'asset', fileName: 'pos-sw.js', source: `
const CACHE = ${JSON.stringify(version)};
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('finstock-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match('/index.html'))));
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.pathname)) || fetch(event.request)));
  }
});
` });
  }
});
