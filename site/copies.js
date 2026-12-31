// The folder for copies: next to, or instead of, what Thoth keeps itself. Every meeting has a folder of its own in it, with the
// same files as a ZIP; see package.js. A ZIP would make Chrome send its name and code to Google. Older versions of Thoth
// did write ZIP files, and those can still be read. With encryption, every file ends in SEALED, and the folder also holds the
// key, encrypted with the password; see vault.js.
import { deleteFile, fileExists, freeName, writeFile } from './folder.js';
import { holdsMeetings, isPackageName, ownFiles } from './package.js';
import { readSeal } from './seal.js';
import { isKeyFile, isOn, opens, seal, SEALED, unseal } from './vault.js';

const FACTS = 'meeting.json';
const CONTENTS = 'signature/contents.txt';
const KEYS = { key: 'Thoth-key', recovery: 'Thoth-recovery' };
const KEY = /^Thoth[- ](key|recovery)[- ]([0-9a-f]+)\.age\.txt$/; // The first ones had spaces.
const isMissing = (error) => ['NotFoundError', 'TypeMismatchError'].includes(error?.name);
const orNothing = (promise) => promise.catch((error) => {
  if (isMissing(error)) return undefined;
  throw error;
});
const plainName = (name) => (name.endsWith(SEALED) ? name.slice(0, -SEALED.length) : name);
const isZip = (name) => /\.zip$/i.test(plainName(name));

// The files in the folder of a meeting: a Map from the name without SEALED to { name, handle }. Of a file that is there
// twice, because encrypting it was cut off, the encrypted one.
async function filesIn(at, path = '') {
  const files = new Map();
  for await (const [name, handle] of at.entries()) {
    if (handle.kind === 'directory') {
      if (!path) for (const [inside, file] of await filesIn(handle, `${name}/`)) files.set(inside, file);
    } else if (!name.endsWith('.crswap')) { // Which the browser makes while it writes
      const plain = path + plainName(name);
      if (!files.has(plain) || name.endsWith(SEALED)) files.set(plain, { name: path + name, handle });
    }
  }
  return files;
}
const contentOf = async ({ name, handle }) => {
  const file = await handle.getFile();
  return name.endsWith(SEALED) ? unseal(file) : file;
};

const factsIn = async (at) => (await orNothing(at.getFileHandle(FACTS + SEALED))) ?? orNothing(at.getFileHandle(FACTS));

// What is in the folder, in the form that archive.readFile() takes. A folder of a meeting has `open` instead of the content.
// Also works on a folder that can only be read; see folderOf() in home.js.
export async function listCopies(folder) {
  const found = [];
  for await (const [name, handle] of folder.entries()) {
    const copy = await describe(name, handle);
    if (copy) found.push(copy);
  }
  return found;
}
async function describe(name, handle) {
  if (handle.kind === 'file') return isPackageName(name) ? handle.getFile() : undefined;
  const facts = await (await factsIn(handle))?.getFile();
  return facts && {
    name, size: facts.size, lastModified: facts.lastModified, facts,
    open: async () => new Map([...(await filesIn(handle))].map(([file, entry]) => [file, () => contentOf(entry)])),
  };
}
export const readCopy = async (folder, name) => describe(name, await folder.getDirectoryHandle(name));

// Whether a meeting is still there with everything that belongs to it. Asked before it leaves Thoth.
export async function isWhole(folder, { saved, recording, documents = [], photos = [] }) {
  if (isPackageName(saved.name)) return fileExists(folder, saved.name);
  const at = await orNothing(folder.getDirectoryHandle(saved.name));
  if (!at) return false;
  const names = [...(await filesIn(at)).keys()];
  const count = (start) => names.filter((name) => name.startsWith(start)).length;
  return names.includes(FACTS) && (!recording || names.includes('recording.mp3')) && count('documents/') >= documents.length && count('photos/') >= photos.length;
}

// The keys in the folder, as from lockKeys()
export async function keysIn(folder) {
  const found = {};
  for await (const [name, handle] of folder.entries()) {
    const [, part, mark] = KEY.exec(name) ?? [];
    if (!mark || handle.kind !== 'file') continue;
    const text = await (await handle.getFile()).text();
    if (isKeyFile(text)) (found[mark] ??= { mark })[part] = text;
  }
  return Object.values(found).filter(({ key }) => key);
}

export const copyExists = fileExists;
export const freeCopyName = (folder, base) => freeName(folder, base, ['']);

async function put(at, path, content) {
  const [name, parent] = path.split('/').reverse();
  await writeFile(parent ? await at.getDirectoryHandle(parent, { create: true }) : at, name, content);
}
async function drop(at, path) {
  const [name, parent] = path.split('/').reverse();
  const place = parent ? await orNothing(at.getDirectoryHandle(parent)) : at;
  if (place) await orNothing(place.removeEntry(name));
}
const text = async (files, name) => (files.has(name) ? (await contentOf(files.get(name))).text() : undefined);

// The files that Thoth itself put there. What the user added stays.
async function writtenBefore(there) {
  try {
    return ownFiles(JSON.parse((await text(there, FACTS)) ?? '{}'));
  } catch {
    return ownFiles({}); // Damaged, or encrypted with another key
  }
}

// Writes the files of a meeting, [{ name, blob, sha256 }], or only what changed. What is no longer part of it goes.
export async function writeCopy(folder, name, files) {
  const at = await folder.getDirectoryHandle(name, { create: true });
  const there = await filesIn(at);
  const isOwn = await writtenBefore(there);
  const list = await text(there, CONTENTS).catch(() => undefined);
  const sums = list ? readSeal({ list }).files : new Map();
  const sealed = isOn();
  const end = sealed ? SEALED : '';
  const isSame = async ({ name: file, blob, sha256 }) => {
    const old = there.get(file);
    if (!old || old.name !== file + end || !sha256 || sums.get(file) !== sha256) return false;
    return sealed || (await old.handle.getFile()).size === blob.size;
  };
  for (const file of files) {
    if (!(await isSame(file))) await put(at, file.name + end, sealed ? await seal(file.blob) : file.blob);
    await drop(at, file.name + (sealed ? '' : SEALED));
  }
  const wanted = new Set(files.map((file) => file.name));
  for (const [file, old] of there) if (!wanted.has(file) && isOwn(file)) await drop(at, old.name);
}

export async function removeCopy(folder, name) {
  if (isPackageName(name)) {
    await deleteFile(folder, name);
    return;
  }
  const at = await orNothing(folder.getDirectoryHandle(name));
  if (!at) return;
  const there = await filesIn(at);
  const isOwn = await writtenBefore(there);
  for (const [file, { name: path }] of there) if (isOwn(file)) await drop(at, path);
  // Fails for a folder that still holds something of the user.
  for (const path of ['documents', 'photos', 'signature']) await at.removeEntry(path).catch(() => {});
  await folder.removeEntry(name).catch(() => {});
}

// Encrypts all copies, or the other way round. Resolves to how many files changed. `onDone` gets the old and the new name of a ZIP, because only that changes.
export async function matchCopies(folder, onDone = async () => {}) {
  const sealed = isOn();
  let count = 0;
  const change = async (at, name, handle) => {
    const file = await handle.getFile();
    const changed = sealed ? name + SEALED : plainName(name);
    await put(at, changed, sealed ? await seal(file) : await unseal(file));
    count++;
    return changed;
  };
  const entries = [];
  for await (const entry of folder.entries()) entries.push(entry);
  for (const [name, handle] of entries) {
    if (handle.kind === 'file') {
      if (!isZip(name) || name.endsWith(SEALED) === sealed) continue;
      const file = await handle.getFile();
      if (sealed ? !(await holdsMeetings(file)) : !(await opens(file))) continue;
      const changed = await change(folder, name, handle);
      await onDone(name, changed);
      await deleteFile(folder, name);
    } else if (await factsIn(handle)) {
      const facts = await (await factsIn(handle)).getFile();
      if (!sealed && plainName(facts.name) !== facts.name && !(await opens(facts))) continue; // With somebody else's key
      const there = await filesIn(handle);
      const isOwn = await writtenBefore(there);
      const files = [...there].filter(([plain]) => !sealed || isOwn(plain)).map(([, file]) => file);
      // The facts last: until then, the folder counts as not done.
      files.sort((a, b) => (plainName(a.name) === FACTS) - (plainName(b.name) === FACTS));
      for (const { name: path, handle: old } of files) {
        if (path.endsWith(SEALED) !== sealed) {
          await change(handle, path, old);
          await drop(handle, path);
        }
      }
    }
  }
  return count;
}

// `locked` as from lockKeys()
const keyName = (part, { mark }) => `${KEYS[part]}-${mark}${SEALED}`;
const oldKeyName = (...of) => keyName(...of).replaceAll('-', ' ');
export async function writeCopyKey(folder, locked) {
  for (const part of Object.keys(KEYS)) {
    await writeFile(folder, keyName(part, locked), locked[part]);
    await deleteFile(folder, oldKeyName(part, locked));
  }
}
export async function removeCopyKey(folder, locked) {
  for (const part of Object.keys(KEYS)) for (const name of [keyName, oldKeyName]) await deleteFile(folder, name(part, locked));
}
