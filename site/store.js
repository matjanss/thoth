// Settings and the downloaded models. All of it stays in this browser.
import { HISTORY, isOwnCache, MODEL_CACHE, SETTINGS, WRITING } from './edition.js';
import { MODELS, storedModels } from './models.js';
import { recordingBytes } from './recordings.js';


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

// Transcripts from before they were in the database. Removed from here once they are there.
export const oldHistory = () => [localStorage, sessionStorage].flatMap((storage) => read(HISTORY, [], () => storage));
export function dropOldHistory() {
  localStorage.removeItem(HISTORY);
  sessionStorage.removeItem(HISTORY);
}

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
  let total = 2 * (localStorage.getItem(SETTINGS)?.length ?? 0);
  total += await recordingBytes().catch(() => 0);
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
