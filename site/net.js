import { t } from './i18n.js';
import { watchNetwork } from './witness.js';

// Guards the network inside the worker. Other sites are out of reach, except the model site while
// the user's permission to download lasts. The worker imports this before anything else.
const MODEL_SITE = 'https://huggingface.co';
watchNetwork((contact) => postMessage({ type: 'contact', ...contact })); // For the receipt; see receipt.js
const browserFetch = self.fetch.bind(self);
let allowed = false;

// The other ways to reach a site. Nothing here needs them. sw.js gives the worker a rule for import(), which can't be removed.
for (const name of ['XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'Worker', 'SharedWorker']) delete self[name];

export class NoPermission extends Error {}

export function allowDownloads(value) {
  allowed = value;
}

self.fetch = async (input, options) => {
  const { origin } = new URL(input instanceof Request ? input.url : input, location.href);
  // Files made in this browser (blob:) have the page's own origin too.
  if (origin === location.origin) return browserFetch(input, options);
  if (!allowed || origin !== MODEL_SITE) throw new NoPermission(t`Thoth did not contact ${origin}: no permission.`);
  return browserFetch(input, { ...options, credentials: 'omit', referrerPolicy: 'no-referrer' });
};
