// Turns sound into an MP3 while it comes in, so that a long recording never has to fit in memory as plain sound.
// A classic worker, because the library is not a module. LAME itself is the .wasm file next to it.
const FOLDER = './lib/wasm-media-encoders-0.7.0/';
const BITRATE = 128;
const PIECE = 5; // Seconds of sound after which a recording hands over what is new, so that it can be stored
// For the receipt of a meeting; see witness.js, which a classic worker can't import.
try {
  new PerformanceObserver((list) => {
    for (const { name, startTime } of list.getEntries()) self.postMessage({ type: 'contact', address: name, at: performance.timeOrigin + startTime });
  }).observe({ type: 'resource', buffered: true });
} catch {
  // This browser doesn't tell.
}
importScripts('./shut.js');
// Nothing here needs another site.
const browserFetch = self.fetch.bind(self);
for (let at = self; at; at = Object.getPrototypeOf(at)) {
  if (at !== self && !Object.hasOwn(at, 'fetch')) continue;
  Object.defineProperty(at, 'fetch', { value: async (address, options) => {
    if (new URL(address.url ?? address, location.href).origin !== location.origin) throw new TypeError('No permission');
    return browserFetch(address, options);
  } });
}
importScripts(`${FOLDER}WasmMediaEncoder.min.js`);

const loading = self.WasmMediaEncoder.createEncoder('audio/mpeg', new URL(`${FOLDER}mp3.wasm`, location.href).href);
const parts = [];
let ready;
let given = 0; // Parts that were handed over
let samplesPerSecond;
let count = 0; // Samples so far
let next; // Samples at which the next piece is due. Undefined without pieces

function give() {
  if (next === undefined || given === parts.length) return;
  self.postMessage({ type: 'piece', blob: new Blob(parts.slice(given), { type: 'audio/mpeg' }), seconds: count / samplesPerSecond });
  given = parts.length;
  next = count + PIECE * samplesPerSecond;
}

async function handle({ type, rate, samples, pieces }) {
  const encoder = await loading;
  if (type === 'start') {
    encoder.configure({ sampleRate: rate, channels: 1, bitrate: BITRATE });
    samplesPerSecond = rate;
    if (pieces) next = PIECE * rate;
  } else if (type === 'add') {
    parts.push(encoder.encode([samples]).slice()); // The encoder uses its own copy again.
    count += samples.length;
    self.postMessage({ type: 'added' });
    if (count >= next) give();
  } else if (type === 'give') {
    give();
  } else {
    parts.push(encoder.finalize().slice());
    self.postMessage({ type: 'done', blob: new Blob(parts, { type: 'audio/mpeg' }) });
  }
}

// One after the other, also while the library is still loading.
self.onmessage = ({ data }) => {
  ready = Promise.resolve(ready)
    .then(() => handle(data))
    .catch((error) => self.postMessage({ type: 'error', text: String(error?.message ?? error) }));
};
