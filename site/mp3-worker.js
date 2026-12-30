// Turns sound into an MP3 while it comes in, so that a long recording never has to fit in memory as plain sound.
// A classic worker, because the library is not a module. LAME itself is the .wasm file next to it.
const FOLDER = './lib/wasm-media-encoders-0.7.0/';
const BITRATE = 128;
// For the receipt of a meeting; see witness.js, which a classic worker can't import.
try {
  new PerformanceObserver((list) => {
    for (const { name, startTime } of list.getEntries()) self.postMessage({ type: 'contact', address: name, at: performance.timeOrigin + startTime });
  }).observe({ type: 'resource', buffered: true });
} catch {
  // This browser doesn't tell.
}
importScripts(`${FOLDER}WasmMediaEncoder.min.js`);

const loading = self.WasmMediaEncoder.createEncoder('audio/mpeg', new URL(`${FOLDER}mp3.wasm`, location.href).href);
const parts = [];
let ready;

async function handle({ type, rate, samples }) {
  const encoder = await loading;
  if (type === 'start') {
    encoder.configure({ sampleRate: rate, channels: 1, bitrate: BITRATE });
  } else if (type === 'add') {
    parts.push(encoder.encode([samples]).slice()); // The encoder uses its own copy again.
    self.postMessage({ type: 'added' });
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
