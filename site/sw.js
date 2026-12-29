// Lets the page open without a connection. Transformers.js stores the model itself.
// Publishing replaces "dev" with the commit, so every release stores a complete set of its own files.
// The dev version is in dev/, inside the stable one's folder. Each has its own storage; see edition.js.
const FOLDER = new URL('./', location.href).pathname;
const PREFIX = FOLDER.endsWith('/dev/') ? 'dev-thoth-' : 'thoth-';
const APP = PREFIX + 'thoth-app-dev'.slice(6);
const LIBRARIES = `${PREFIX}lib`;
const FILES = ['./', 'style.css', 'app.js', 'audio.js', 'calls.js', 'live.js', 'tap.js', 'format.js', 'models.js', 'speakers.js', 'store.js', 'summary.js', 'worker.js', 'writer.js', 'engine.js', 'markdown.js', 'net.js', 'diarize.js', 'edition.js', 'icon.svg', 'fonts/latin.woff2', 'fonts/latin-ext.woff2', 'manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
  );
  self.skipWaiting();
});

async function activate() {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== APP && name !== LIBRARIES) await caches.delete(name);
  }
  await self.clients.claim();
}
self.addEventListener('activate', (event) => event.waitUntil(activate()));

// Only this version's own copy: caches.match() would also look in the other one's.
const stored = async (store, request, options) => (await caches.open(store)).match(request, options);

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
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith(`${FOLDER}dev/`)) return;
  if (url.pathname.includes('/lib/')) {
    // These addresses contain a version, so a stored copy never goes stale.
    event.respondWith(stored(LIBRARIES, request).then((hit) => hit ?? fromNetwork(request, LIBRARIES)));
  } else {
    // Network first, so that a new version shows up on the next visit.
    event.respondWith(
      fromNetwork(request, APP).catch(async () => (await stored(APP, request, { ignoreSearch: true })) ?? Response.error()),
    );
  }
});
