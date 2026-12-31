// The browser's database, and the way to what is stored in general. With a folder for everything (see home.js), items go
// there instead, and the database only holds what could not be written there yet. So what it has is always the newest.
// The database holds what is too large or too much for the small storage of the settings:
// - recordings: the sound as MP3, { id, tab, blob, peaks, seconds }. A meeting holds the id of its recording.
//   Also the pieces of a running recording; see putPiece().
// - meetings and texts: see meetings.js. The texts are apart, so that a list of meetings doesn't need all of them.
// - documents: files that belong to a meeting, { id, meeting, name, kind, use, text, blob }. A photo also has { at, caption }.
// - choices: the folder for everything, the folder for saving, the key for signing and the log, because only the database can keep these.
import { t } from './i18n.js';
import { RECORDINGS, TAB } from './edition.js';
import { home } from './home.js';
import { isOn, isSealedItem, openItem, sealItem } from './vault.js';

const STORE = 'recordings';
const CHOICES = 'choices';
let opening;

// The number that keeps versions of Thoth out which can't read encrypted items. They would take these for empty meetings, and
// remove the recordings that no meeting seems to have.
const ENCRYPTED = 3;

const connect = (version) => new Promise((resolve, reject) => {
  const request = indexedDB.open(RECORDINGS, version);
  request.onupgradeneeded = ({ oldVersion }) => {
    const { result } = request;
    if (oldVersion < 1) {
      result.createObjectStore(STORE, { keyPath: 'id' });
      result.createObjectStore(CHOICES);
    }
    if (oldVersion < 2) {
      result.createObjectStore('meetings', { keyPath: 'id' });
      result.createObjectStore('texts', { keyPath: 'id' });
      result.createObjectStore('documents', { keyPath: 'id' }).createIndex('meeting', 'meeting');
    }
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
function open() {
  opening ??= connect(2).catch((error) => {
    if (error?.name === 'VersionError') return connect(ENCRYPTED);
    throw error;
  });
  opening.catch(() => (opening = undefined));
  return opening;
}

// Call this before the first encrypted item is stored.
export async function keepOldVersionsOut() {
  await last;
  (await open()).close();
  opening = connect(ENCRYPTED);
  opening.catch(() => (opening = undefined));
  await opening;
}

async function transact(mode, action, name) {
  const transaction = (await open()).transaction(name, mode);
  return new Promise((resolve, reject) => {
    const request = action(transaction.objectStore(name));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request?.error);
  });
}

// Encrypting takes time, and more for a large item. So changes wait for each other, and end up in the order in which they were
// asked. `prepare` can already do its work in the meantime, and `job` gets the result.
let last = Promise.resolve();
function inOrder(prepare, job) {
  const ready = prepare();
  ready.catch(() => {});
  const next = last.then(async () => job(await ready));
  last = next.catch(() => {});
  return next;
}

// Runs `action` on the store, after all changes before it. Resolves once the change is really stored, to the result of the
// request it returned.
export const run = (mode, action, name = STORE) =>
  (mode === 'readonly' ? last.then(() => transact(mode, action, name)) : inOrder(async () => {}, () => transact(mode, action, name)));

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

// The browser can store no more than a reference to a file on the disk, or to a part of it. Then the content is gone once
// that file is changed or deleted. So what comes out of a file is first read into memory.
export const ownCopy = async (blob) => new Blob([await blob.arrayBuffer()], { type: blob.type });

// Items of any kind, in the folder for everything or in the database. `name` is that of the store.

let trouble = () => {};
export const onTrouble = (listener) => (trouble = listener); // Called when the folder for everything can't be used

const inDatabase = (name, item) => inOrder(() => sealItem(item), (sealed) => transact('readwrite', (store) => store.put(sealed), name));
// Items that can't be opened, because they are damaged or belong to a key that isn't here. They stay as they are.
export const unreadable = new Set();
async function opened(items) {
  const found = await Promise.all(items.map((item) => openItem(item).then((result) => result, () => {
    unreadable.add(item.id);
  })));
  return found.filter(Boolean);
}
const readOne = async (name, id) => {
  const item = await run('readonly', (store) => store.get(id), name);
  return item && openItem(item);
};
const readAll = async (name) => opened(await run('readonly', (store) => store.getAll(), name));
const forget = (name, ids) =>
  run('readwrite', (store) => {
    ids.forEach((id) => store.delete(id));
  }, name);

export async function put(name, item) {
  if (!home()) return inDatabase(name, item);
  try {
    await home().put(name, item);
  } catch (error) {
    // Nothing gets lost: it waits in the database until the folder is back.
    const copy = { ...item };
    for (const [key, value] of Object.entries(item)) if (value instanceof Blob) copy[key] = await ownCopy(value);
    await inDatabase(name, copy);
    trouble(error);
    return;
  }
  await forget(name, [item.id]);
}

const orTell = (promise) => promise.catch((error) => {
  trouble(error);
  throw error;
});
export const get = async (name, id) => (await readOne(name, id)) ?? (home() ? orTell(home().get(name, id)) : undefined);

const together = async (waiting, inFolder) => {
  const newest = new Set(waiting.map(({ id }) => id));
  return [...waiting, ...(home() ? await orTell(inFolder()) : []).filter(({ id }) => !newest.has(id))];
};
export const getAll = async (name) => together(await readAll(name), () => home().all(name));
export const documentsIn = async (meeting) =>
  together(await opened(await run('readonly', (store) => store.index('meeting').getAll(meeting), 'documents')), () => home().all('documents', meeting));

export async function remove(name, ids) {
  await forget(name, ids);
  if (home()) await orTell(home().remove(name, ids));
}

export const putRecording = (recording) => put(STORE, { ...recording, tab });
export const getRecording = (id) => get(STORE, id);
export const deleteRecordings = (ids) => remove(STORE, ids);

// What is in the database itself, also when there is a folder for everything. Without the pieces of a running recording.
export const waitingIds = async (name) =>
  (await run('readonly', (store) => (name === STORE ? store.getAll() : store.getAllKeys()), name)).filter((item) => !item.of).map((item) => item.id ?? item);
export const getWaiting = readOne;
export const putWaiting = inDatabase;
// The ids of what is encrypted and shouldn't be, or the other way round. Also the pieces of a recording.
export const unmatchedIds = async (name) => (await run('readonly', (store) => store.getAll(), name)).filter((item) => isSealedItem(item) !== isOn()).map(({ id }) => id);
export const dropWaiting = forget;
export const forgetEverything = async () => {
  for (const name of [STORE, 'documents', 'texts', 'meetings', CHOICES]) await run('readwrite', (store) => store.clear(), name);
};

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

// Choices always stay in the browser: the key and the folders can't be anywhere else. A folder for everything gets a copy
// of the settings among them; see home-settings.js.
let onChoice = () => {};
export const watchChoices = (listener) => (onChoice = listener);
export const loadChoice = (name) => run('readonly', (store) => store.get(name), CHOICES);
export const saveChoice = async (name, value) => {
  await run('readwrite', (store) => store.put(value, name), CHOICES);
  onChoice(name);
};

// The number of bytes in every store of the database. Texts are counted as they would be in a file.
export async function databaseBytes() {
  const result = {};
  for (const name of [STORE, 'documents', 'texts', 'meetings']) {
    const all = await run('readonly', (store) => store.getAll(), name);
    result[name] = all.reduce((sum, item) => sum + (item.sealed?.size ?? 0) + (item.blob ? item.blob.size + (item.original?.size ?? 0) : item.sealed ? 0 : new Blob([JSON.stringify(item)]).size), 0);
  }
  return result;
}

// The names of the other tabs that are open now. Asked once, before this tab takes its own lock, so that a copy of this
// tab, which has the same name, is seen as well.
let others;
const openTabs = () => (others ??= (async () => {
  if (!navigator.locks) return undefined;
  const { held } = await navigator.locks.query();
  navigator.locks.request(lockOf(tab), { mode: 'shared' }, () => new Promise(() => {})).catch(() => {});
  return new Set(held.map(({ name }) => name));
})());

// Whether Thoth is open in another tab now. Undefined if this browser can't tell.
export async function isOpenElsewhere() {
  if (!(await openTabs())) return undefined;
  const { held } = await navigator.locks.query();
  const tabs = held.map(({ name }) => name).filter((name) => name.startsWith(`${TAB}-`));
  return tabs.some((name) => name !== lockOf(tab)) || tabs.length > 1; // A copy of this tab has the same name.
}

// Removes what no meeting refers to, such as what a crash left behind. Another open tab
// may still be working on its own recordings. Call this once, at the start.
export async function tidyRecordings(used) {
  // A folder can miss a meeting for a while, such as when it is being synchronised. So nothing is removed there.
  if (home()) return;
  const open = await openTabs();
  if (!open || unreadable.size) return; // A meeting that can't be read can still have its recording.
  const all = await run('readonly', (store) => store.getAll());
  const left = all.filter((item) => !item.of && !used.includes(item.id) && !open.has(lockOf(item.tab)));
  if (left.length) await forget(STORE, left.map(({ id }) => id));
}

// A running recording is stored in pieces, so that little is lost if the browser stops the page. They are in the store of
// the recordings: pieces { id, of, tab, number, blob, levels }, and a head { id, of, tab, blob, head } with what is known
// about the recording so far. `of` is the id that the recording gets.
const pieceId = (of, number) => `${of}-${String(number).padStart(6, '0')}`;
const own = new Set(); // The recordings of this page, which are not left behind

export function putPiece(of, number, { blob, levels }, head) {
  own.add(of);
  const items = [{ id: pieceId(of, number), of, tab, number, blob, levels }, { id: `${of}-head`, of, tab, blob: new Blob(), head }];
  return inOrder(() => Promise.all(items.map(sealItem)), (sealed) => transact('readwrite', (store) => {
    for (const item of sealed) store.put(item);
  }, STORE));
}

export const deletePieces = (of) =>
  run('readwrite', (store) => {
    store.delete(IDBKeyRange.bound(`${of}-`, `${of}-~`));
  });

// The recordings that were cut off, of tabs that are gone: [{ id, head, blob, levels }].
export async function cutOff() {
  const open = await openTabs();
  if (!open) return [];
  const found = new Map();
  const left = (await run('readonly', (store) => store.getAll())).filter((item) => item.of && !own.has(item.of) && !open.has(lockOf(item.tab)));
  for (const item of await opened(left)) {
    const entry = found.get(item.of) ?? { id: item.of, pieces: [] };
    if (item.head) entry.head = item.head;
    else entry.pieces.push(item);
    found.set(item.of, entry);
  }
  return [...found.values()].filter(({ head }) => head).map(({ id, head, pieces }) => {
    pieces.sort((a, b) => a.number - b.number);
    return { id, head, blob: new Blob(pieces.map(({ blob }) => blob), { type: 'audio/mpeg' }), levels: pieces.flatMap(({ levels }) => [...levels]) };
  });
}
