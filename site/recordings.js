// The sound that belongs to the saved transcripts, as MP3. Too large for the storage of the transcripts themselves, so
// it is in the browser's database: { id, tab, blob, peaks, seconds }. A transcript holds the id of its recording, and
// "Transcribe again" gives two transcripts the same one.
import { RECORDINGS, TAB } from './edition.js';

const STORE = 'recordings';
const CHOICES = 'choices'; // Holds the folder for saving, because only the database can keep one.
let opening;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(RECORDINGS, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.result.createObjectStore(CHOICES);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  opening.catch(() => (opening = undefined));
  return opening;
}

// Runs `action` on the store. Resolves once the change is really stored, to the result of the request it returned.
async function run(mode, action, name = STORE) {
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

export async function recordingBytes() {
  const all = await run('readonly', (store) => store.getAll());
  return all.reduce((sum, { blob }) => sum + blob.size, 0);
}

// Removes what no transcript refers to: left behind by a crash, or by a closed tab of the dev version. Another open tab
// may still be working on its own recordings, or have transcripts that this one can't see. Call this once, at the start.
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
