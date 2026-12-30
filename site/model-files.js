// Where the files of the models are: in the browser's cache, or in the folder for everything. Used by the page and by the
// workers, which open that folder themselves.
import { MODEL_CACHE } from './edition.js';
import { isAllowed } from './folder.js';
import { enter, home, modelPath } from './home.js';
import { loadChoice } from './recordings.js';

let folder;
const findFolder = async () => {
  if (globalThis.document) return home();
  folder ??= (async () => {
    const picked = await loadChoice('home').catch(() => undefined);
    return picked && (await isAllowed(picked)) ? enter(picked) : undefined;
  })().catch(() => undefined);
  return folder;
};

// The browser's own part. Without `create`, nothing is made if there is none.
export const openCache = async (create = true) => (create || (await globalThis.caches?.has(MODEL_CACHE)) ? caches.open(MODEL_CACHE) : undefined);
export const sizeOf = (response) => Number(response?.headers.get('content-length')) || 0;

export async function openModels() {
  const models = (await findFolder())?.models;
  return {
    match: async (url) => (await models?.match(url)) ?? (await openCache(false))?.match(url, { ignoreVary: true }),
    put: async (url, response) => (models && modelPath(url) ? models.put(url, response) : (await openCache()).put(url, response)),
    // [{ url, bytes }]
    async list() {
      const cache = await openCache(false);
      const own = await Promise.all(((await cache?.keys()) ?? []).map(async (request) => ({ url: request.url, bytes: sizeOf(await cache.match(request, { ignoreVary: true })) })));
      const inFolder = (await models?.list()) ?? [];
      return [...inFolder, ...own.filter(({ url }) => !inFolder.some((other) => other.url === url))];
    },
    async delete(url) {
      await models?.delete(url);
      await (await openCache(false))?.delete(url, { ignoreVary: true });
    },
  };
}
