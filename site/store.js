// Settings, saved transcripts and the downloaded model. All of it stays in this browser.
const HISTORY = 'thoth-history';
const SETTINGS = 'thoth-settings';
const MODEL_CACHE = 'transformers-cache';
const MAX_ITEMS = 20;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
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

export const loadHistory = () => read(HISTORY, []);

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
      localStorage.setItem(HISTORY, JSON.stringify(items));
      return true;
    } catch {
      items.pop(); // Full: make room by dropping the oldest.
    }
  }
  return false;
}

export function deleteTranscript(id) {
  localStorage.setItem(HISTORY, JSON.stringify(loadHistory().filter((item) => item.id !== id)));
}

export const clearHistory = () => localStorage.removeItem(HISTORY);

export async function modelIsStored() {
  if (!(await globalThis.caches?.has(MODEL_CACHE))) return false;
  const keys = await (await caches.open(MODEL_CACHE)).keys();
  return ['encoder_model_', 'decoder_model_', 'Nemotron-3-Diarization'].every((name) =>
    keys.some(({ url }) => url.includes(name) && url.endsWith('.onnx_data')),
  );
}

export const removeModel = () => caches.delete(MODEL_CACHE);

export async function storageUsed() {
  return (await navigator.storage?.estimate?.())?.usage ?? 0;
}
