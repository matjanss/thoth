// Settings and the downloaded models. These stay in this browser, unless the user chose a folder for everything.
import { HISTORY, isOwnCache, MODEL_CACHE, SETTINGS, WRITING } from './edition.js';
import { MODELS, storedModels } from './models.js';
import { openModels } from './model-files.js';
import { forgetEverything } from './recordings.js';

function read(key, fallback, storage = () => localStorage) {
  try {
    return JSON.parse(storage().getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

let onSettings = () => {};
export const watchSettings = (listener) => (onSettings = listener);
export const loadSettings = () => read(SETTINGS, {});
export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS, JSON.stringify(settings));
  } catch {
    // Storage is blocked: settings last until the page closes.
  }
  onSettings();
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
export const modelsInStorage = async () => storedModels(await (await openModels()).list());

export async function removeModel(key) {
  const models = await openModels();
  for (const { url } of await models.list()) if (url.includes(`/${MODELS[key].repo}/`)) await models.delete(url);
}

// The page itself, for use without a connection. Counted here, because Safari's own estimate stays the same for a while
// after something is removed.
export async function appBytes() {
  let total = 0;
  for (const name of ((await globalThis.caches?.keys()) ?? []).filter((name) => isOwnCache(name) && name !== MODEL_CACHE)) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const response = await cache.match(request, { ignoreVary: true });
      // For a compressed file this is the size of the download. Only small files come without a size.
      total += Number(response?.headers.get('content-length')) || (await response?.blob())?.size || 0;
    }
  }
  return total;
}

// Everything but the page itself. Load the page again afterwards.
export async function wipe() {
  await forgetEverything();
  await globalThis.caches?.delete(MODEL_CACHE);
  dropOldHistory();
  localStorage.removeItem(SETTINGS);
}
