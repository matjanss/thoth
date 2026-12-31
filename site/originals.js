// Offers to delete a file from this computer once Thoth has taken it in. Only Edge and Chrome let a page do that, for a
// file that was dropped or chosen here, and they ask the user first. Files in the folder for copies are never offered.
import { $ } from './dom.js';
import { t } from './i18n.js';

const LOSSES = {
  photo: () => t('Thoth’s copy of a photo has at most 2400 pixels a side, and no camera data such as the place.'),
  sound: () => t('Thoth keeps only the sound, as an MP3 of lower quality.'),
  meetings: () => t('Keep it if it is your backup.'),
};
const TYPES = { 'audio/*,video/*': { 'audio/*': [], 'video/*': [] }, 'image/*': { 'image/*': [] }, '.zip,.thoth,.age,.txt': { 'application/zip': ['.zip'], 'application/octet-stream': ['.thoth', '.age'], 'text/plain': ['.txt'] } };

const handles = new WeakMap(); // Of each file that the user gave: a promise of its handle, or of nothing if the browser gives none
const picked = new WeakMap(); // Of an input: what was chosen for it with the browser's other window
let waiting = []; // { file, handle, kind, isHere }
let foldersNow = () => [];

// Call this while the drop is being handled, because the browser forgets the handles right after.
export function filesOfDrop({ files, items }) {
  const list = [...files];
  const entries = [...items].filter(({ kind }) => kind === 'file');
  for (const [i, file] of list.entries()) handles.set(file, (entries.length === list.length && entries[i].getAsFileSystemHandle?.().catch(() => undefined)) || undefined);
  return list;
}

export function filesOfInput(input) {
  const list = picked.get(input) ?? [...input.files];
  picked.delete(input);
  for (const file of list) if (!handles.has(file)) handles.set(file, undefined);
  return list;
}

// Lets the user choose files, in the way that gives handles if there is one.
export async function chooseFor(input) {
  if (!globalThis.showOpenFilePicker || !globalThis.FileSystemHandle?.prototype.remove) {
    input.click();
    return;
  }
  try {
    const accept = TYPES[input.accept];
    const chosen = await showOpenFilePicker({ id: 'thoth-open', startIn: 'downloads', multiple: input.multiple, ...(accept && { types: [{ accept }] }) });
    const files = await Promise.all(chosen.map((handle) => handle.getFile()));
    files.forEach((file, i) => handles.set(file, chosen[i]));
    picked.set(input, files);
    input.dispatchEvent(new Event('change'));
  } catch (error) {
    if (error.name !== 'AbortError') input.click();
  }
}

// Whether a file is in the folder for copies, or in the folder for everything. If the browser can't tell, it counts as in there.
async function isArchived(handle) {
  const inside = await Promise.all(foldersNow().map((folder) => folder.resolve(handle).then((path) => path !== null, () => true)));
  return inside.includes(true);
}

// Call this when all of a file is in Thoth. `isHere` tells whether that is so, and is asked again just before deleting.
export async function offerDelete(file, kind, isHere) {
  if (document.body.classList.contains('phone') || !handles.has(file)) return;
  const handle = await handles.get(file);
  if (handle ? handle.kind !== 'file' || !handle.remove || (await isArchived(handle)) : kind !== 'meetings') return;
  if (!(await isHere().catch(() => false))) return;
  if (waiting.some((other) => Boolean(other.handle) !== Boolean(handle))) waiting = [];
  waiting.push({ file, handle, kind, isHere });
  show();
}

const namesOf = (list) => list.map(({ file }) => `“${file.name}”`).join(', ');

function show(before) {
  const can = waiting.some(({ handle }) => handle);
  const one = waiting.length === 1;
  $('originalText').textContent = [
    before ?? (one ? t`“${waiting[0].file.name}” is in Thoth now.` : t`${waiting.length} files are in Thoth now.`),
    ...(before ? [] : Object.keys(LOSSES).filter((kind) => waiting.some((item) => item.kind === kind)).map((kind) => LOSSES[kind]())),
    waiting.length && (can
      ? t('Deleting is for good. Your browser first asks whether Thoth may change the file.')
      : t('This browser doesn’t let Thoth delete it, so remove it yourself if you no longer need it.')),
  ].filter(Boolean).join(' ');
  $('originalDelete').hidden = !can;
  $('originalDelete').textContent = one ? t('Delete the file from this computer') : t`Delete ${waiting.length} files from this computer`;
  $('originalKeep').textContent = can ? t('Keep') : t('Close');
  $('originalNote').hidden = false;
}

async function deleteOne({ file, handle, isHere }) {
  try {
    if (!(await isHere())) return 'unsafe';
    if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') return 'kept';
    const now = await handle.getFile();
    if (now.size !== file.size || now.lastModified !== file.lastModified || (await isArchived(handle)) || !(await isHere())) return 'unsafe';
    await handle.remove();
    return 'gone';
  } catch (error) {
    return error.name === 'NotFoundError' ? 'gone' : 'kept';
  }
}

export function setUpOriginals({ folders }) {
  foldersNow = folders;
  $('originalKeep').addEventListener('click', () => {
    waiting = [];
    $('originalNote').hidden = true;
  });
  $('originalDelete').addEventListener('click', async () => {
    const list = waiting;
    waiting = [];
    $('originalDelete').disabled = true;
    const results = await Promise.all(list.map(deleteOne)); // The browser asks for one after the other.
    $('originalDelete').disabled = false;
    const which = (result) => list.filter((_, i) => results[i] === result);
    const kept = which('kept');
    const unsafe = which('unsafe');
    waiting.unshift(...kept);
    show([
      which('gone').length && (which('gone').length === 1 ? t`Deleted from this computer: ${namesOf(which('gone'))}.` : t`Deleted ${which('gone').length} files from this computer.`),
      unsafe.length && t`Not deleted, because the file changed or Thoth no longer has all of it: ${namesOf(unsafe)}.`,
      kept.length && t`Still on this computer: ${namesOf(kept)}.`,
    ].filter(Boolean).join(' '));
  });
}
