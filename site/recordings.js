// The browser's database. It holds what is too large or too much for the small storage of the settings:
// - recordings: the sound as MP3, { id, tab, blob, peaks, seconds }. A meeting holds the id of its recording.
// - meetings and texts: see meetings.js. The texts are apart, so that a list of meetings doesn't need all of them.
// - documents: files that belong to a meeting, { id, meeting, name, kind, use, text, blob }. A photo also has { at, caption }.
// - choices: the folder for saving, the key for signing and the log, because only the database can keep these.
import { t } from './i18n.js';
import { RECORDINGS, TAB } from './edition.js';

const STORE = 'recordings';
const CHOICES = 'choices';
let opening;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(RECORDINGS, 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      const { result } = request;
      if (oldVersion < 1) {
        result.createObjectStore(STORE, { keyPath: 'id' });
        result.createObjectStore(CHOICES);
      }
      result.createObjectStore('meetings', { keyPath: 'id' });
      result.createObjectStore('texts', { keyPath: 'id' });
      result.createObjectStore('documents', { keyPath: 'id' }).createIndex('meeting', 'meeting');
    };
    request.onsuccess = () => {
      // Lets go of the database when another tab has a newer version of Thoth.
      request.result.onversionchange = () => {
        request.result.close();
        opening = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(t('Thoth is open in another tab with an older version. Close that tab and reload this one.')));
  });
  opening.catch(() => (opening = undefined));
  return opening;
}

// Runs `action` on the store. Resolves once the change is really stored, to the result of the request it returned.
export async function run(mode, action, name = STORE) {
  const transaction = (await open()).transaction(name, mode);
  return new Promise((resolve, reject) => {
    const request = action(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request?.error);
  });
}

// Every tab has a name that survives a reload, and holds a lock with that name for as long as it is open.
function tabName() {
  try {
    const name = sessionStorage.getItem(TAB) ?? crypto.randomUUID();
    sessionStorage.setItem(TAB, name);
    return name;
  } catch {
    return crypto.randomUUID();
  }
}
const tab = tabName();
const lockOf = (name) => `${TAB}-${name}`;

export const putRecording = (recording) => run('readwrite', (store) => store.put({ ...recording, tab }));
export const getRecording = (id) => run('readonly', (store) => store.get(id));
export const deleteRecordings = (ids) =>
  run('readwrite', (store) => {
    ids.forEach((id) => store.delete(id));
  });

export const saveFolder = (folder) => run('readwrite', (store) => store.put(folder, 'folder'), CHOICES);
export const loadFolder = () => run('readonly', (store) => store.get('folder'), CHOICES);

// The key for signing. If there is one already, that one stays.
export const loadKey = () => run('readonly', (store) => store.get('key'), CHOICES);
export async function saveKey(key) {
  await run('readwrite', (store) => {
    const found = store.get('key');
    found.onsuccess = () => found.result ?? store.put(key, 'key');
  }, CHOICES);
  return loadKey();
}

export const loadChoice = (name) => run('readonly', (store) => store.get(name), CHOICES);
export const saveChoice = (name, value) => run('readwrite', (store) => store.put(value, name), CHOICES);

export async function recordingBytes() {
  let total = 0;
  for (const name of [STORE, 'documents']) {
    const all = await run('readonly', (store) => store.getAll(), name);
    total += all.reduce((sum, { blob }) => sum + blob.size, 0);
  }
  return total;
}

// Removes what no meeting refers to, such as what a crash left behind. Another open tab
// may still be working on its own recordings. Call this once, at the start.
export async function tidyRecordings(used) {
  if (!navigator.locks) return;
  const { held } = await navigator.locks.query();
  // Only now, so that a copy of this tab, which has the same name, is seen as well.
  navigator.locks.request(lockOf(tab), { mode: 'shared' }, () => new Promise(() => {})).catch(() => {});
  const open = new Set(held.map(({ name }) => name));
  const all = await run('readonly', (store) => store.getAll());
  const left = all.filter((item) => !used.includes(item.id) && !open.has(lockOf(item.tab)));
  if (left.length) await deleteRecordings(left.map(({ id }) => id));
}
