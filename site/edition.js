// The dev version lives in /dev/ on the same site as the stable one, so the browser would let both use the same storage.
// Everything Thoth stores goes through these names, so that dev never touches what the stable version keeps.
export const isDev = (address) => new URL('.', address).pathname.endsWith('/dev/');
export const DEV = isDev(import.meta.url);

export const HISTORY = DEV ? 'dev-thoth-history' : 'thoth-history';
export const SETTINGS = DEV ? 'dev-thoth-settings' : 'thoth-settings';
export const WRITING = DEV ? 'dev-thoth-writing' : 'thoth-writing';
export const RECORDINGS = DEV ? 'dev-thoth-recordings' : 'thoth-recordings';
export const MEETINGS = DEV ? 'dev-thoth-meetings' : 'thoth-meetings';
export const TAB = DEV ? 'dev-thoth-tab' : 'thoth-tab';
export const MODEL_CACHE = DEV ? 'dev-transformers-cache' : 'transformers-cache';
export const HOME = DEV ? 'Thoth-data-dev' : 'Thoth-data'; // The folder that Thoth makes in the one the user picks. No spaces in names of files and folders.
export const OLD_HOME = DEV ? 'Thoth data (dev)' : 'Thoth data'; // What it was called until 2027. Thoth goes on using one that is there, because a page can't rename a folder.
export const isOwnCache = (name) => name.startsWith('dev-') === DEV;
