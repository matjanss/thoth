// Moves everything Thoth has between the browser's storage and the folder for everything. Each item is copied, and only
// removed from where it was once the copy is complete. So it can stop at any moment, and go on later.
import { home, modelPath, SHELVES } from './home.js';
import { openCache, sizeOf } from './model-files.js';
import { dropWaiting, getWaiting, ownCopy, putWaiting, unmatchedIds, waitingIds } from './recordings.js';
import { SEALED, SealError } from './vault.js';

const bytesOf = (item) => (item?.blob?.size ?? 0) + (item?.original?.size ?? 0);

// Whether the version of a meeting in the browser is older than the one in the folder.
const isOlder = (here, there) => (here?.changed ?? Infinity) < (there?.changed ?? 0);

const modelsWaiting = async (cache) => ((await cache?.keys()) ?? []).filter(({ url }) => modelPath(url));

export async function countWaiting() {
  let count = 0;
  for (const shelf of SHELVES) count += (await waitingIds(shelf)).length;
  return count + (await modelsWaiting(await openCache(false))).length;
}

// `onProgress` gets how many bytes and items are done. Resolves to what could not be moved: [error]. These stay in the
// browser, and Thoth finds them there.
export async function moveIn(onProgress = () => {}) {
  const errors = [];
  let bytes = 0;
  const done = (more = 0) => onProgress((bytes += more));
  const older = new Set();
  for (const id of await waitingIds('meetings')) if (isOlder(await getWaiting('meetings', id), await home().get('meetings', id))) older.add(id);
  for (const shelf of SHELVES) {
    for (const id of await waitingIds(shelf)) {
      try {
        if (!(['meetings', 'texts'].includes(shelf) && older.has(id))) {
          const item = await getWaiting(shelf, id);
          if (!item) continue;
          await home().put(shelf, item);
          done(bytesOf(item));
        }
        await dropWaiting(shelf, [id]);
      } catch (error) {
        errors.push(error);
      }
    }
  }
  const cache = await openCache(false);
  for (const request of await modelsWaiting(cache)) {
    try {
      const response = await cache.match(request, { ignoreVary: true });
      const size = sizeOf(response);
      await home().models.put(request.url, response);
      const copied = await home().models.match(request.url);
      if (size && sizeOf(copied) !== size) throw new Error(request.url);
      await cache.delete(request, { ignoreVary: true });
      done(size);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

// Copies what is on these shelves to the browser, and leaves the files where they are. Where both have a meeting, the
// newest stays. Resolves to the number of meetings.
export async function copyOut(shelves, { models = false, onProgress = () => {} } = {}) {
  let bytes = 0;
  let count = 0;
  const done = (more) => onProgress((bytes += more));
  const skipped = new Set();
  for (const meeting of await shelves.all('meetings')) {
    const here = await getWaiting('meetings', meeting.id);
    if (here && here.changed >= meeting.changed) skipped.add(meeting.id);
    else count++;
  }
  const meetingOf = { documents: ({ meeting }) => meeting, texts: ({ id }) => id, meetings: ({ id }) => id };
  for (const shelf of SHELVES) {
    const has = new Set(await waitingIds(shelf));
    for (const name of await shelves.list(shelf)) {
      const item = await shelves.read(shelf, name);
      if (!item || skipped.has(meetingOf[shelf]?.(item)) || (['recordings', 'documents'].includes(shelf) && has.has(item.id))) continue;
      const own = { ...item };
      // Otherwise the browser would only store a reference to the file.
      for (const [key, value] of Object.entries(item)) if (value instanceof Blob) own[key] = await ownCopy(value);
      await putWaiting(shelf, own);
      done(bytesOf(own));
    }
  }
  if (models) {
    const cache = await openCache();
    for (const { url, bytes: size } of await shelves.models.list()) {
      if (!(await cache.match(url, { ignoreVary: true }))) await cache.put(url, await shelves.models.match(url));
      done(size);
    }
  }
  return count;
}

export async function countUnmatchedFiles() {
  let count = 0;
  for (const shelf of SHELVES) count += (await home()?.unmatched(shelf))?.length ?? 0;
  return count;
}

// Encrypts everything that isn't yet, or the other way round, here and in the folder for everything. Each item is complete in its
// new form before the old one goes. Resolves to what went wrong: [error]. Thoth can still read those items.

export async function matchVault(onProgress = () => {}) {
  const errors = [];
  let bytes = 0;
  const attempt = async (read, write, name) => {
    try {
      const item = await read();
      if (!item && name?.endsWith(SEALED)) throw new SealError(name);
      if (!item) return; // Deleted, or damaged before it was ever encrypted
      await write(item);
      onProgress((bytes += bytesOf(item)));
    } catch (error) {
      errors.push(error);
    }
  };
  for (const shelf of SHELVES) {
    for (const id of await unmatchedIds(shelf)) await attempt(() => getWaiting(shelf, id), (item) => putWaiting(shelf, item));
    for (const name of (await home()?.unmatched(shelf)) ?? []) await attempt(() => home().read(shelf, name), (item) => home().put(shelf, item), name);
  }
  return errors;
}
