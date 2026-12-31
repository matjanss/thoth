// A folder on the disk that holds everything instead of the browser's own storage. Only Edge and Chrome let a page keep
// one. In the folder that the user picks, Thoth makes a folder of its own (HOME in edition.js), with in it:
// - meetings/ and texts/: a .json for every meeting, as in the database; see meetings.js
// - recordings/ and documents/: a .json for each, and the file itself next to it
// - models/: the files from Hugging Face, by name and version
// - settings.json: a copy of the settings; see home-settings.js
// With encryption, all files in the first four end in SEALED, and key.age.txt and recovery.age.txt hold the key; see vault.js.
import { HOME, OLD_HOME } from './edition.js';
import { writeFile } from './folder.js';
import { cleanItem } from './shelf-items.js';
import { isKeyFile, isOn, seal, SEALED, SealError, sealText, unseal, unsealText } from './vault.js';

export const SHELVES = ['recordings', 'documents', 'texts', 'meetings']; // In the order in which they are copied: a meeting comes after what it refers to.
const AT_ONCE = 32; // Files that are read at the same time
// Chrome asks Google whether a file that a page writes is safe, with its name, size and SHA-256, unless the name ends in one
// of these (measured in Chromium 159; .json also). So every other file gets .txt behind its own ending.
export const QUIET = /\.(mp3|pdf|txt|md|csv|jpe?g|png|webp|gif)$/i;
const KNOWN = /\.(docx?|xlsx?|pptx?|od[tsp]|heic)$/i;

const isMissing = (error) => ['NotFoundError', 'TypeMismatchError'].includes(error?.name);
const orNothing = (promise) => promise.catch((error) => {
  if (isMissing(error)) return undefined;
  throw error;
});

// An id as the name of a file. One that came with a file from elsewhere can hold anything.
const safe = (id) => String(id).replace(/[^\w-]/g, (sign) => `%${sign.codePointAt(0).toString(16)}`);
const baseOf = (shelf, { id, meeting }) => (shelf === 'documents' ? `${safe(meeting)}.${safe(id)}` : safe(id));
const endingOf = (shelf, name = '') => (shelf === 'recordings' ? '.mp3' : QUIET.exec(name)?.[0].toLowerCase() ?? `${KNOWN.exec(name)?.[0].toLowerCase() ?? ''}.txt`);

const KEYS = { key: `key${SEALED}`, recovery: `recovery${SEALED}` };
const isFacts = (name) => name.endsWith('.json') || name.endsWith(`.json${SEALED}`);
const plainName = (name) => (name.endsWith(SEALED) ? name.slice(0, -SEALED.length) : name);
// Of a file with these names, the one that Thoth doesn't write now
const otherName = (name) => (name.endsWith(SEALED) ? plainName(name) : `${name}${SEALED}`);
// The part of a file's name that all files of an item have, and that no other item has
const stemOf = (shelf, name) => name.split('.', shelf === 'documents' ? 2 : 1).join('.').replace(/-original$/, '');

const REPO = /^https:\/\/huggingface\.co\/([\w.-]+\/[\w.-]+)\/resolve\/([\w.-]+)\/([\w./-]+)(?:\?([\w.=-]+))?$/;
// The path of a model's file below models/. A name can't hold a question mark, so that becomes an @. See also QUIET.
export function modelPath(url) {
  const [, repo, revision, file, query] = REPO.exec(url) ?? [];
  const name = `${file}${query ? `@${query}` : ''}`;
  const path = repo && [...repo.split('/'), revision, ...(name.endsWith('.json') ? name : `${name}.txt`).split('/')];
  return path && path.every((part) => part && !/^\.+$/.test(part)) ? path : undefined;
}
export function modelUrl([owner, name, revision, ...file]) {
  return `https://huggingface.co/${owner}/${name}/resolve/${revision}/${file.join('/').replace(/\.txt$/, '').replace('@', '?')}`;
}

// What is in a folder with that layout. `root` is a folder of the browser, or one from folderOf().
export function openShelves(root) {
  const read = new WeakMap(); // Which file the content of an item came from
  const turns = new Map(); // The last job for each file, because two at once could end in the wrong order
  const damaged = []; // Names of files that can't be read

  const inTurn = (name, job) => {
    const next = (turns.get(name) ?? Promise.resolve()).catch(() => {}).then(job);
    turns.set(name, next);
    next.catch(() => {}).then(() => turns.get(name) === next && turns.delete(name));
    return next;
  };
  const folder = (name, create = false) => root.getDirectoryHandle(name, { create });
  // Tells a file that isn't there from a whole folder that is gone, such as on a disk that was taken out.
  const find = async (name) => {
    const found = await orNothing(folder(name));
    if (!found) for await (const _ of root.keys()) break; // Fails if everything is gone.
    return found;
  };

  async function readItem(shelf, at, name) {
    const file = await orNothing(at.getFileHandle(name));
    if (!file) return undefined;
    let item;
    try {
      const facts = await file.getFile();
      item = JSON.parse(await (name.endsWith(SEALED) ? unsealText(facts) : facts.text()));
    } catch (error) {
      if (!(error instanceof SyntaxError || error instanceof SealError)) throw error;
    }
    if (typeof item?.id !== 'string' || `${baseOf(shelf, item)}.json` !== plainName(name)) {
      damaged.push(`${shelf}/${name}`); // Also a second copy that a synchronising program made
      return undefined;
    }
    for (const [key, value] of Object.entries(item)) {
      if (!value?.$file) continue;
      const content = await orNothing(at.getFileHandle(value.$file).then((handle) => handle.getFile()));
      if (!content) {
        damaged.push(`${shelf}/${value.$file}`);
        return undefined;
      }
      try {
        item[key] = value.$file.endsWith(SEALED) ? await unseal(content, value.type) : content.slice(0, content.size, value.type);
      } catch (error) {
        if (!(error instanceof SealError)) throw error;
        damaged.push(`${shelf}/${value.$file}`);
        return undefined;
      }
      read.set(item[key], value.$file);
    }
    return cleanItem(shelf, item);
  }

  // The names of the .json files, without reading them. Of one that is there twice, because encrypting it was cut off, only
  // the encrypted one, which is the newest.
  async function list(shelf) {
    const at = await find(shelf);
    const names = new Set();
    if (at) for await (const name of at.keys()) if (isFacts(name)) names.add(name);
    return [...names].filter((name) => name.endsWith(SEALED) || !names.has(`${name}${SEALED}`));
  }
  const readKey = async (name) => {
    const file = await orNothing(root.getFileHandle(name));
    const text = file && (await (await file.getFile()).text());
    return isKeyFile(text) ? text : undefined;
  };

  async function* files(at, path = []) {
    for await (const [name, handle] of at.entries()) {
      if (handle.kind === 'directory') yield* files(handle, [...path, name]);
      else if (!name.endsWith('.crswap')) yield { path: [...path, name], handle }; // Which the browser makes while it writes
    }
  }

  const modelFolder = async (path, create) => {
    let at = await folder('models', create);
    for (const name of path.slice(0, -1)) at = await at.getDirectoryHandle(name, { create });
    return at;
  };

  return {
    name: root.name,
    damaged,
    list,
    // Reads one of the files that list() names.
    read: async (shelf, name) => readItem(shelf, await folder(shelf), name),
    async get(shelf, id) {
      const at = await find(shelf);
      return at && inTurn(`${shelf}/${safe(id)}`, async () => (await readItem(shelf, at, `${safe(id)}.json${SEALED}`)) ?? readItem(shelf, at, `${safe(id)}.json`));
    },
    // With `meeting`, only the documents of that one
    async all(shelf, meeting) {
      const at = await find(shelf);
      const names = (await list(shelf)).filter((name) => meeting === undefined || name.startsWith(`${safe(meeting)}.`));
      const items = [];
      for (let i = 0; i < names.length; i += AT_ONCE) {
        items.push(...(await Promise.all(names.slice(i, i + AT_ONCE).map((name) => inTurn(`${shelf}/${stemOf(shelf, name)}`, () => readItem(shelf, at, name))))));
      }
      return items.filter(Boolean);
    },
    // Resolves once everything is on the disk.
    put(shelf, item) {
      const base = baseOf(shelf, item);
      return inTurn(`${shelf}/${base}`, async () => {
        const at = await folder(shelf, true);
        const facts = { ...item };
        const sealed = isOn();
        const end = sealed ? SEALED : '';
        const written = [`${base}.json${end}`];
        for (const [key, value] of Object.entries(item)) {
          if (value instanceof Blob) {
            const name = `${base}${key === 'blob' ? '' : `-${key}`}${endingOf(shelf, item.name)}${end}`;
            if (read.get(value) !== name) await writeFile(at, name, sealed ? await seal(value) : value); // Otherwise it is there already.
            written.push(name);
            facts[key] = { $file: name, type: value.type };
          } else if (ArrayBuffer.isView(value)) facts[key] = [...value];
        }
        const text = JSON.stringify(facts);
        await writeFile(at, written[0], sealed ? await sealText(text) : text);
        // From before encryption was switched on or off. First what makes it an item.
        for (const name of written) await orNothing(at.removeEntry(otherName(name)));
      });
    },
    async remove(shelf, ids) {
      const at = await find(shelf);
      if (!at) return;
      const names = [];
      for await (const name of at.keys()) names.push(name);
      for (const id of ids) {
        // Of a document, the name starts with its meeting.
        const own = names.filter((name) => stemOf(shelf, name).split('.').at(-1) === safe(id));
        // First what makes it an item
        for (const name of own.sort((a, b) => isFacts(b) - isFacts(a))) await inTurn(`${shelf}/${stemOf(shelf, name)}`, () => orNothing(at.removeEntry(name)));
      }
    },
    // One of the encrypted files, to try a key on
    async sample() {
      const name = (await list('meetings')).find((file) => file.endsWith(SEALED));
      return name && (await (await folder('meetings')).getFileHandle(name)).getFile();
    },

    // The names of the items that are encrypted and shouldn't be, or the other way round
    unmatched: async (shelf) => (await list(shelf)).filter((name) => name.endsWith(SEALED) !== isOn()),

    // The key as stored by lockKeys(), or undefined if the folder is not encrypted
    async readKeys() {
      const key = await readKey(KEYS.key);
      return key && { key, recovery: await readKey(KEYS.recovery) };
    },
    async writeKeys(locked) {
      for (const [part, name] of Object.entries(KEYS)) if (locked[part]) await writeFile(root, name, locked[part]);
    },
    async removeKeys() {
      for (const name of Object.values(KEYS)) await orNothing(root.removeEntry(name));
    },

    // The number of bytes on every shelf: { recordings, documents, texts, meetings }
    async sizes() {
      const result = {};
      for (const shelf of SHELVES) {
        result[shelf] = 0;
        const at = await find(shelf);
        if (at) for await (const { handle } of files(at)) result[shelf] += (await orNothing(handle.getFile()))?.size ?? 0;
      }
      return result;
    },

    async readSettings() {
      const file = await orNothing(root.getFileHandle('settings.json'));
      try {
        return file && JSON.parse(await (await file.getFile()).text());
      } catch (error) {
        if (error instanceof SyntaxError) return undefined;
        throw error;
      }
    },
    writeSettings: (settings) => inTurn('settings', () => writeFile(root, 'settings.json', JSON.stringify(settings, null, 1))),

    writeNote: (text) => writeFile(root, 'Read-me.txt', text),

    // The same functions as the browser's cache has, as far as Thoth uses them
    models: {
      async match(url) {
        const path = modelPath(url);
        const at = path && (await orNothing(modelFolder(path)));
        const file = at && (await orNothing(at.getFileHandle(path.at(-1)).then((handle) => handle.getFile())));
        return file?.size && new Response(file, { headers: { 'content-length': String(file.size) } });
      },
      async put(url, response) {
        const path = modelPath(url);
        if (!path) throw new TypeError(url);
        const at = await modelFolder(path, true);
        const stream = await (await at.getFileHandle(path.at(-1), { create: true })).createWritable();
        try {
          // Never in memory as a whole: a file can be 2 GB.
          await response.body.pipeTo(stream);
        } catch (error) {
          await at.removeEntry(path.at(-1)).catch(() => {});
          throw error;
        }
      },
      // [{ url, bytes }]
      async list() {
        const at = await find('models');
        const found = [];
        if (at) for await (const { path, handle } of files(at)) if (path.length > 3) found.push({ url: modelUrl(path), bytes: (await handle.getFile()).size });
        return found.filter(({ bytes }) => bytes); // An empty one is a download that was cut off.
      },
      async delete(url) {
        const path = modelPath(url);
        const at = path && (await orNothing(modelFolder(path)));
        if (at) await orNothing(at.removeEntry(path.at(-1)));
      },
    },
  };
}

// Files that the user chose together with their folder, as a folder that can only be read. For browsers that give no other.
export function folderOf(list) {
  const missing = (name) => Promise.reject(new DOMException(name, 'NotFoundError'));
  const make = () => {
    const children = new Map();
    return {
      kind: 'directory',
      children,
      getDirectoryHandle: (name) => (children.get(name)?.kind === 'directory' ? Promise.resolve(children.get(name)) : missing(name)),
      getFileHandle: (name) => (children.get(name)?.kind === 'file' ? Promise.resolve(children.get(name)) : missing(name)),
      async* keys() { yield* children.keys(); },
      async* entries() { yield* children.entries(); },
    };
  };
  const top = make();
  for (const file of list) {
    const path = file.webkitRelativePath.split('/');
    let at = top;
    for (const name of path.slice(0, -1)) {
      if (!at.children.has(name)) at.children.set(name, make());
      at = at.children.get(name);
    }
    at.children.set(path.at(-1), { kind: 'file', getFile: async () => file });
  }
  return top;
}

// Opens Thoth's own folder in the one the user picked. That can also be Thoth's own folder itself.
export const isHomeName = (name) => name === HOME || name === OLD_HOME;
export async function enter(picked, create = false) {
  if (isHomeName(picked.name)) return openShelves(picked);
  for (const name of [HOME, OLD_HOME]) {
    try {
      return openShelves(await picked.getDirectoryHandle(name));
    } catch (error) {
      if (error.name !== 'NotFoundError') throw error;
    }
  }
  return openShelves(await picked.getDirectoryHandle(HOME, { create }));
}

// The shelves that are in use instead of the browser's own storage, if any
let own;
export const home = () => own;
export const useHome = (shelves) => (own = shelves);
