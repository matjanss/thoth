// The archive: every meeting that is kept in this browser. The facts about all meetings are in memory, and their texts are
// read from the database when needed. A meeting is one of three things: planned (only a title, a date and documents), a
// recording without a transcript, or a transcript, with or without its recording.
import { english, t } from './i18n.js';
import { MEETINGS } from './edition.js';
import { HANDHELD, TABLET } from './device.js';
import { countWords, listSpeakers, mainLanguage, readDate } from './format.js';
import { plain } from './labels.js';
import { deleteRecordings, documentsIn, get as fetch, getAll, loadChoice, ownCopy, put, remove as drop, run, saveChoice, tidyRecordings } from './recordings.js';
import { home } from './home.js';
import { dropOldHistory, oldHistory } from './store.js';

const ON_PHONE = 20; // Meetings that a phone keeps, because it has little room. What was never sent stays as well.
const LOG = 200; // Lines
// What a transcript on screen says about its meeting. Everything else is only changed by update().
const OWN = ['source', 'date', 'duration', 'names', 'elapsed', 'model', 'recording', 'at', 'live', 'marks', 'offRecord', 'batch', 'heads', 'joined'];

const cache = new Map();
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(MEETINGS) : undefined;
let onChange = () => {};
let failed; // Why the archive can't be used, if so

const changed = (ids) => {
  channel?.postMessage(ids);
  onChange(ids);
};

// When Thoth recorded it, which nobody can change. Otherwise what the user filled in.
export const timeOf = (meeting) => meeting.at ?? meeting.when ?? meeting.created;
// Thoth's own names for a meeting are kept in English, so that they follow the language of the interface.
const sourceShown = (source) => source.replace(/^(?:(?:Meeting|Planned meeting|Sample)$|(?:Recording|Call|Photos)(?= \d+\D+\d+\D+\d+))/, (name) => t(name));
export const titleOf = (meeting) => meeting.title || sourceShown(meeting.source || 'Meeting');
export const kindOf = ({ words, recording, batch }) => (batch ? 'photos' : words ? 'transcript' : recording ? 'recording' : 'planned');
// Whether there is a copy outside this browser that holds the latest changes.
export const hasCopy = ({ saved, copied, changed }) => Math.max(saved?.at ?? 0, copied ?? 0) >= changed;
export const all = () => [...cache.values()].sort((a, b) => timeOf(b) - timeOf(a));
export const get = (id) => cache.get(id);
export const problem = () => failed;

// `listener` gets the ids of what changed, in this tab or another one.
export async function openMeetings(listener) {
  onChange = listener;
  try {
    for (const meeting of await getAll('meetings')) cache.set(meeting.id, meeting);
    const old = oldHistory().filter((item) => item?.id && Array.isArray(item.segments));
    for (const [i, item] of old.entries()) if (!cache.has(item.id)) await save(item, { created: Date.now() - i, when: readDate(item.date) });
    dropOldHistory();
  } catch (error) {
    failed = error;
    return;
  }
  channel?.addEventListener('message', async ({ data }) => {
    for (const id of data) {
      const meeting = await fetch('meetings', id);
      if (meeting) cache.set(id, meeting);
      else cache.delete(id);
    }
    onChange(data);
  });
  tidyRecordings(all().map((meeting) => meeting.recording)).catch(() => {});
}

// After meetings were put in the database in another way.
export async function readAgain() {
  const found = await getAll('meetings');
  for (const meeting of found) cache.set(meeting.id, meeting);
  changed(found.map(({ id }) => id));
}

async function store(meeting) {
  cache.set(meeting.id, meeting);
  await put('meetings', meeting);
}

const factsOf = ({ segments = [], names }) => ({
  words: countWords(segments),
  people: listSpeakers(segments, names, english), // Shown with personShown()
  language: mainLanguage(segments),
});

// Saves a transcript, with its text, as a new meeting or in the one with its id.
export async function save(item, extra) {
  const facts = Object.fromEntries(OWN.filter((key) => item[key] !== undefined).map((key) => [key, item[key]]));
  const { id, segments = [], summary, previous, original, answers, fun } = item;
  const meeting = { created: Date.now(), ...cache.get(id), id, ...facts, ...factsOf(item), summarised: Boolean(summary), changed: Date.now(), ...extra };
  await put('texts', { id, segments, summary, previous, original, answers, fun });
  await store(meeting);
  changed([id]);
  if (HANDHELD && !TABLET && cache.size > ON_PHONE) await remove(all().filter((other) => other.id !== id && !other.keep).slice(ON_PHONE - 1).filter(hasCopy).map((other) => other.id));
}

// Changes facts about a meeting. One that was deleted stays deleted.
export async function update(id, changes) {
  const meeting = cache.get(id);
  if (!meeting) return;
  await store({ ...meeting, changed: Date.now(), ...changes });
  changed([id]);
}

async function textOf(id) {
  const text = await fetch('texts', id);
  // Without this, an empty transcript would show, and replace the real one at the next change.
  if (!text && cache.get(id)?.words) throw new Error(t('the text of this meeting can’t be found'));
  return text;
}

// A meeting with its text.
export async function load(id) {
  const text = await textOf(id);
  const meeting = cache.get(id);
  return meeting && { segments: [], ...text, ...meeting };
}

export async function remove(ids) {
  const gone = ids.map((id) => cache.get(id)).filter(Boolean);
  if (!gone.length) return;
  for (const { id } of gone) cache.delete(id);
  await drop('meetings', ids);
  await drop('texts', ids);
  for (const id of ids) for (const { id: file } of await documentsOf(id)) await removeDocument(file);
  await dropRecordings(gone.map(({ recording }) => recording));
  changed(ids);
}

// Deletes recordings, except those that a meeting still has.
export async function dropRecordings(recordings) {
  const used = new Set(all().map(({ recording }) => recording));
  const ids = recordings.filter((id) => id && !used.has(id));
  if (ids.length) await deleteRecordings(ids);
}

export async function removeSound(id) {
  const { recording } = cache.get(id) ?? {};
  if (!recording) return;
  const { recording: _, bytes, ...rest } = cache.get(id);
  await store({ ...rest, soundRemoved: Date.now(), changed: Date.now() });
  await dropRecordings([recording]);
  changed([id]);
}

// Documents

export const documentsOf = documentsIn;
// `original` is a photo as the camera made it, until it is in the phone's own photos.
export async function copyDocument(file) {
  // A folder for everything gets a file of its own anyway.
  const copy = home() ? file : { ...file, blob: await ownCopy(file.blob), ...(file.original && { original: await ownCopy(file.original) }) };
  await put('documents', copy);
}
export const dropOriginal = (id) => run('readwrite', (table) => {
  const found = table.get(id);
  found.onsuccess = () => {
    if (!found.result) return;
    const { original, ...file } = found.result;
    table.put(file);
  };
}, 'documents');
export async function putDocument(file) {
  await copyDocument(file);
  await countDocuments(file.meeting);
}
// Counts files that were added before their meeting was in the archive, such as photos during the recording.
export const countWaiting = async (meeting) => {
  if (!hasFiles(cache.get(meeting)) && (await documentsOf(meeting)).length) await countDocuments(meeting);
};
// Whether a meeting has these files, { name, blob }.
export const holds = async (id, files) => {
  const here = cache.has(id) ? await documentsOf(id) : [];
  return files.every(({ name, blob }) => here.some((file) => file.name === name && file.blob.size === blob.size));
};
export const hasFiles = ({ documents, photos } = {}) => Boolean(documents?.length || photos?.length);
export const removeDocument = (id) => drop('documents', [id]);
export const countDocuments = async (meeting) => {
  const files = await documentsOf(meeting);
  const isPhoto = ({ kind }) => kind === 'photo';
  await update(meeting, {
    documents: files.filter((file) => !isPhoto(file)).map(({ name }) => name),
    photos: files.filter(isPhoto).map(({ caption = '' }) => caption),
  });
};

// Searching

const factsText = (meeting) =>
  plain([titleOf(meeting), meeting.source, meeting.category, ...(meeting.tags ?? []).map(({ name }) => name), ...(meeting.people ?? []), ...(meeting.documents ?? []), ...(meeting.photos ?? []), meeting.agenda, meeting.notes].filter(Boolean).join('\n'));

// The meetings in which all `words` occur, as a Map from id to a passage with the first of them that is in the text.
export async function search(query, isStale = () => false) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = new Map();
  for (const meeting of all()) {
    const facts = factsText(meeting);
    const left = words.filter((word) => !facts.includes(word));
    if (!left.length) {
      found.set(meeting.id, undefined);
      continue;
    }
    if (!meeting.words) continue;
    const { segments, summary } = await textOf(meeting.id).catch(() => ({ segments: [] }));
    if (isStale()) return undefined;
    const text = segments.map((segment) => plain(segment.text));
    const more = plain(summary?.text ?? '');
    if (!left.every((word) => more.includes(word) || text.some((part) => part.includes(word)))) continue;
    const place = segments[text.findIndex((part) => part.includes(left[0]))];
    found.set(meeting.id, place && { start: place.start, text: excerpt(place.text, left[0]) });
  }
  return found;
}

function excerpt(text, word) {
  const at = plain(text).indexOf(word);
  const from = at > 40 ? text.indexOf(' ', at - 40) + 1 : 0;
  return `${from ? '…' : ''}${text.slice(from, from + 110)}${text.length > from + 110 ? '…' : ''}`;
}

// The log says what was removed and when, without saying which meeting it was.

export const readLog = async () => (await loadChoice('log').catch(() => undefined)) ?? [];
export async function log(text) {
  await saveChoice('log', [{ at: Date.now(), text }, ...(await readLog())].slice(0, LOG));
}
