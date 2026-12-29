// Settings, saved transcripts and the downloaded models. All of it stays in this browser.
import { DEV, HISTORY, isOwnCache, MODEL_CACHE, SETTINGS, WRITING } from './edition.js';
import { MODELS, storedModels } from './models.js';

const MAX_ITEMS = 20;
// Both versions share one limited space for transcripts, and a full one drops the oldest. So dev keeps its own
// transcripts per tab, which has a separate space, until the tab closes.
const transcripts = () => (DEV ? sessionStorage : localStorage);

function read(key, fallback, storage = () => localStorage) {
  try {
    return JSON.parse(storage().getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export const loadSettings = () => read(SETTINGS, {});
export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS, JSON.stringify(settings));
  } catch {
    // Storage is blocked: settings last until the page closes.
  }
}

// Remembers per tab that a summary is being written. Browsers reload a page that runs out of memory, without a warning,
// and then this is still there.
export function setWriting(on) {
  try {
    if (on) sessionStorage.setItem(WRITING, 'true');
    else sessionStorage.removeItem(WRITING);
  } catch {
    // Storage is blocked: then nothing is noticed.
  }
}
export function wasWriting() {
  const found = read(WRITING, false, () => sessionStorage);
  setWriting(false);
  return found;
}

export const loadHistory = () => read(HISTORY, [], transcripts);

// Returns false if the transcript could not be saved.
export const saveTranscript = (item) =>
  write([item, ...loadHistory().filter((other) => other.id !== item.id)].slice(0, MAX_ITEMS), item);

// Saves a correction in place. A transcript that was deleted from the history stays deleted.
export function updateTranscript(item) {
  const items = loadHistory().map((other) => (other.id === item.id ? item : other));
  return !items.includes(item) || write(items, item);
}

function write(items, item) {
  while (items.includes(item)) {
    try {
      transcripts().setItem(HISTORY, JSON.stringify(items));
      return true;
    } catch {
      items.pop(); // Full: make room by dropping the oldest.
    }
  }
  return false;
}

export function deleteTranscript(id) {
  transcripts().setItem(HISTORY, JSON.stringify(loadHistory().filter((item) => item.id !== id)));
}

export const clearHistory = () => transcripts().removeItem(HISTORY);

// Per model: how much of it is stored, and whether it can be used.
export async function modelsInStorage() {
  if (!(await globalThis.caches?.has(MODEL_CACHE))) return storedModels([]);
  const cache = await caches.open(MODEL_CACHE);
  const files = (await cache.keys()).map(async (request) => {
    const response = await cache.match(request, { ignoreVary: true });
    return { url: request.url, bytes: Number(response?.headers.get('content-length')) || 0 };
  });
  return storedModels(await Promise.all(files));
}

export async function removeModel(key) {
  const cache = await caches.open(MODEL_CACHE);
  for (const request of await cache.keys()) {
    if (request.url.includes(`/${MODELS[key].repo}/`)) await cache.delete(request, { ignoreVary: true });
  }
}

// Counted here, because Safari's own estimate stays the same for a while after something is removed.
export async function storageUsed() {
  let total = 2 * (transcripts().getItem(HISTORY)?.length ?? 0) + 2 * (localStorage.getItem(SETTINGS)?.length ?? 0);
  for (const name of ((await globalThis.caches?.keys()) ?? []).filter(isOwnCache)) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request, { ignoreVary: true });
      // For a compressed file this is the size of the download. Only small files come without a size.
      total += Number(response?.headers.get('content-length')) || (await response?.blob())?.size || 0;
    }
  }
  return total;
}
