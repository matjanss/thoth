import './shut.js'; // First, so that nothing below can go around it.
import { t } from './i18n.js';
import { MODELS } from './models.js';
import { watchNetwork } from './witness.js';

// Guards the network inside the worker. Other sites are out of reach, except the files of the models that Thoth uses, while
// the user's permission to download lasts. The worker imports this before anything else.
const MODEL_SITE = 'https://huggingface.co';
const FOLDERS = Object.values(MODELS).map(({ repo, revision }) => `/${repo}/resolve/${revision}/`);
const FILE = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/;
watchNetwork((contact) => postMessage({ type: 'contact', ...contact })); // For the receipt; see receipt.js
const browserFetch = self.fetch.bind(self);
let allowed = false;

export class NoPermission extends Error {}

export function allowDownloads(value) {
  allowed = value;
}

const isModelFile = ({ origin, pathname, search }) => origin === MODEL_SITE && !search && FOLDERS.some((folder) => pathname.startsWith(folder) && FILE.test(pathname.slice(folder.length)));

async function guardedFetch(input, options = {}) {
  const request = input instanceof Request ? input : undefined;
  const address = new URL(request ? request.url : input, location.href);
  // Files made in this browser (blob:) have the page's own origin too.
  if (address.origin === location.origin) return browserFetch(input, options);
  const method = options.method ?? request?.method ?? 'GET';
  if (!allowed || !/^(GET|HEAD)$/i.test(method) || !isModelFile(address)) throw new NoPermission(t`Thoth did not contact ${address.origin}: no permission.`);
  // A new request, with nothing in it but which part of the file is wanted.
  const range = new Headers(options.headers ?? request?.headers).get('range');
  return browserFetch(address.href, {
    method,
    headers: /^bytes=\d+-\d*$/.test(range) ? { Range: range } : {},
    signal: options.signal ?? request?.signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
}
// In some browsers fetch is on a prototype, where the original could be found again.
for (let at = self; at; at = Object.getPrototypeOf(at)) {
  if (at === self || Object.hasOwn(at, 'fetch')) Object.defineProperty(at, 'fetch', { value: guardedFetch, writable: false, configurable: false });
}
