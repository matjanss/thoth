// Lets the page open without a connection. Transformers.js stores the model itself.
// Publishing replaces "dev" with the commit, so every release stores a complete set of its own files.
const APP = 'thoth-app-dev';
const LIBRARIES = 'thoth-libraries';
const FILES = ['./', 'style.css', 'app.js', 'audio.js', 'format.js', 'speakers.js', 'store.js', 'worker.js', 'diarize.js', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
  );
  self.skipWaiting();
});

async function activate() {
  for (const name of await caches.keys()) {
    if (name.startsWith('thoth-app-') && name !== APP) await caches.delete(name);
  }
  await self.clients.claim();
}
self.addEventListener('activate', (event) => event.waitUntil(activate()));

async function fromNetwork(request, store) {
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    caches.open(store).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Network first, so that a new version shows up on the next visit.
    event.respondWith(
      fromNetwork(request, APP).catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? Response.error()),
    );
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    // These addresses contain a version, so a stored copy never goes stale.
    event.respondWith(caches.match(request).then((hit) => hit ?? fromNetwork(request, LIBRARIES)));
  }
});
