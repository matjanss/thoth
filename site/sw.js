// Lets the page open without a connection. Transformers.js stores the model itself.
// Publishing replaces "dev" with the commit, so every release stores a complete set of its own files.
// The dev version is in dev/, inside the stable one's folder. Each has its own storage; see edition.js.
const FOLDER = new URL('./', location.href).pathname;
const PREFIX = FOLDER.endsWith('/dev/') ? 'dev-thoth-' : 'thoth-';
const APP = PREFIX + 'thoth-app-dev'.slice(6);
const LIBRARIES = `${PREFIX}lib`;
const FILES = ['./', 'style.css', 'start.js', 'app.js', 'i18n.js', 'lang/nl.js', 'lang/de.js', 'lang/es.js', 'lang/fr.js', 'lang/it.js', 'archive.js', 'device.js', 'documents.js', 'dom.js', 'hash.js', 'labels.js', 'library.js', 'lock.js', 'meetings.js', 'package.js', 'privacy.js', 'seal.js', 'zip.js', 'audio.js', 'calls.js', 'live.js', 'folder.js', 'home.js', 'home-door.js', 'home-settings.js', 'model-files.js', 'moving.js', 'storage.js', 'copies.js', 'vault.js', 'vault-door.js', 'windows.js', 'terms.js', 'mp3.js', 'mp3-worker.js', 'recordings.js', 'tap.js', 'format.js', 'models.js', 'speakers.js', 'store.js', 'summary.js', 'summary-kinds.js', 'worker.js', 'writer.js', 'engine.js', 'markdown.js', 'net.js', 'shut.js', 'trusted.js', 'shelf-items.js', 'diarize.js', 'edition.js', 'words.js', 'moments.js', 'ask.js', 'outline.js', 'parked.js', 'open-points.js', 'notes.js', 'agenda.js', 'desk.js', 'brief.js', 'change.js', 'ask-all.js', 'kinds.js', 'mindmap.js', 'extras.js', 'fun.js', 'quiet.js', 'price.json', 'witness.js', 'receipt.js', 'floating.js', 'photos.js', 'batches.js', 'place-batch.js', 'merge.js', 'merge-meetings.js', 'originals.js', 'minutes.js', 'word.js', 'opendocument.js', 'exports.js', 'map-files.js', 'xml.js', 'icon.svg', 'fonts/latin.woff2', 'fonts/latin-ext.woff2', 'manifest.webmanifest'];

// First needed when a recording starts, or to open what is encrypted, which can be without a connection. The other libraries
// come with the models.
const NEEDED = ['lib/wasm-media-encoders-0.7.0/WasmMediaEncoder.min.js', 'lib/wasm-media-encoders-0.7.0/mp3.wasm', 'lib/age-0.4.0/age.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([
    caches.open(APP).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))),
    caches.open(LIBRARIES).then((cache) => cache.addAll(NEEDED)),
  ]));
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

// GitHub Pages can't send rules along with a file, so they are added here. A worker doesn't follow the rule in index.html,
// and that one can't forbid other sites to show Thoth inside a page of theirs.
// All models are in one folder there. The files themselves come from other addresses, to which that site refers.
const MODEL_SITES = 'https://huggingface.co/onnx-community/ https://*.hf.co';
const workerRule = (sites) => `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: ${sites}`;
const ruleFor = ({ mode, url }) => {
  const [, name] = /\/(worker|writer|mp3-worker)\.js$/.exec(new URL(url).pathname) ?? [];
  if (name) return workerRule(name === 'mp3-worker' ? '' : MODEL_SITES);
  return mode === 'navigate' ? "frame-ancestors 'none'" : undefined;
};
async function withRule(request, answer) {
  const response = await answer;
  const rule = ruleFor(request);
  if (!rule || !response.ok) return response;
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', rule);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function fromNetwork(request, store) {
  // Asks the server whether a file changed. Without this, the browser can use some files of an earlier version for 10 minutes.
  const response = await fetch(request, { cache: 'no-cache' });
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
    event.respondWith(withRule(request,
      fromNetwork(request, APP).catch(async () => (await stored(APP, request, { ignoreSearch: true })) ?? Response.error()),
    ));
  }
});
