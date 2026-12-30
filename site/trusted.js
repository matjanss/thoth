// The only scripts that the page may start: its workers and the service worker. index.html forbids every other text to become
// a script (Trusted Types), so a mistake elsewhere can't turn words from a meeting into code.
const SCRIPTS = ['./worker.js', './writer.js', './mp3-worker.js', './sw.js'];
const policy = globalThis.trustedTypes?.createPolicy('thoth', {
  createScriptURL(address) {
    if (!SCRIPTS.includes(address)) throw new TypeError(address);
    return address;
  },
});
const script = (address) => policy?.createScriptURL(address) ?? address;

const PATIENCE = 15000; // Milliseconds. Some browsers have no service worker, for example in a private window.
let ready;
// Resolves once sw.js can give the workers their rule for the network, which is a few seconds after the very first visit.
export function openGuard() {
  ready ??= Promise.race([
    (async () => {
      await navigator.serviceWorker?.register(script('./sw.js'));
      await navigator.serviceWorker?.ready;
    })().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, PATIENCE)),
  ]);
  return ready;
}

// Works like a Worker, but only starts once it has its rule. What it gets before that waits.
export function startWorker(address, options) {
  const waiting = [];
  let worker;
  let ended = false;
  const own = {
    onmessage: null,
    onerror: null,
    postMessage: (...message) => (worker ? worker.postMessage(...message) : waiting.push(message)),
    terminate() {
      ended = true;
      worker?.terminate();
    },
  };
  openGuard().then(() => {
    if (ended) return;
    worker = new Worker(script(address), options);
    worker.onmessage = (event) => own.onmessage?.(event);
    worker.onerror = (event) => own.onerror?.(event);
    for (const message of waiting.splice(0)) worker.postMessage(...message);
  });
  return own;
}
