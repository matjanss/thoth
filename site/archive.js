// What Thoth does with the meetings in the archive: labels, cleaning up, and files that hold whole meetings.
import { t } from './i18n.js';
import { fileBase, quietBase, timestamp } from './format.js';
import { readText } from './documents.js';
import { home } from './home.js';
import { checksums } from './hash.js';
import { CATEGORIES, suggestLabels } from './labels.js';
import { isLocked, lock, unlock } from './lock.js';
import * as meetings from './meetings.js';
import { checkFiles, checkSound, makeZip, meetingFiles, readPackage, toShare } from './package.js';
import { allTexts, guessNames, plannedCleanup, withoutPeople } from './privacy.js';
import { getRecording, loadChoice, ownCopy, putRecording, saveChoice } from './recordings.js';
import { isOn, isSealed, SealError, unseal } from './vault.js';
import { codeOf, makeSeal, ownPem, readSeal } from './seal.js';

// Settings of the archive
export const options = {
  plan: 'off', sound: '', names: '', all: '', // Days; see PLANS
  others: '', // Names that are always taken out, separated by commas
  guess: true, // Also take out what only looks like a name, when nobody is there to check
  files: false, // Remove the files in the folder together with a meeting
  labels: true,
  signer: '',
  keepSaved: true, // Keep a meeting in the archive after it was saved in the folder
  categories: CATEGORIES,
  kinds: [], levels: [], builtIn: {}, // Kinds of summary and levels of detail; see summary-kinds.js
  trusted: {}, // Keys of other Thoths that the user recognised: { code: name }
};
export async function loadOptions() {
  Object.assign(options, await loadChoice('options').catch(() => undefined));
}
export async function setOptions(changes) {
  Object.assign(options, changes);
  await saveChoice('options', { ...options });
}

export const splitNames = (text) => text.split(/[,;\n]/).map((name) => name.trim()).filter((name) => name.length > 1);

// Labels

export async function label(id) {
  const meeting = await meetings.load(id);
  if (!meeting?.words) return;
  const files = await meetings.documentsOf(id);
  const about = files.filter(({ kind }) => kind !== 'photo').map(({ name, kind, text }) => `${name}\n${kind === 'agenda' ? text ?? '' : ''}`).join('\n');
  const { category, tags, terms } = suggestLabels({ ...meeting, about }, meetings.all().filter((other) => other.id !== id), options.categories);
  await applyLabels(id, { category, tags }, { terms });
}

// Never changes what the user has filled in.
export async function applyLabels(id, { title, category, tags = [] }, extra = {}, by = undefined) {
  const meeting = meetings.get(id);
  if (!meeting) return;
  const own = (meeting.tags ?? []).filter(({ auto }) => !auto);
  const names = new Set(own.map(({ name }) => name.toLowerCase()));
  await meetings.update(id, {
    ...extra,
    ...(title && (!meeting.title || meeting.titleBy) && { title, titleBy: by }),
    ...(meeting.categoryBy !== 'user' && (category || !by) && { category, categoryBy: by }),
    ...((tags.length || !by) && { tags: [...own, ...tags.filter((name) => !names.has(name.toLowerCase())).map((name) => ({ name, auto: true }))] }),
  });
}

// Seals

// Made as soon as the recording is complete, so that it shows any later change.
export const sealRecording = ({ name, at, duration, mp3, cutOff }, id) =>
  makeSeal({
    What: cutOff ? 'a recording that was cut off, put together and signed by Thoth when it opened again' : at ? 'a recording, signed by Thoth when it ended' : 'an audio file that was opened in Thoth, which did not record it itself',
    Meeting: id,
    ...(at ? { Recorded: new Date(at).toISOString() } : { File: name }),
    Length: timestamp(duration),
    'Signed by': options.signer,
  }, [{ name: 'recording.mp3', blob: mp3 }]);

// Whether the recording is as it was when it ended.
export async function checkRecording(id) {
  const { seal, recording } = meetings.get(id) ?? {};
  const sound = recording && (await getRecording(recording));
  return seal && sound ? { ...(await checkSound(seal, sound.blob)), who: await whoIs(seal.key) } : undefined;
}

// 'you', a name that the user recognised, or undefined.
export async function whoIs(key) {
  if (key === (await ownPem().catch(() => undefined))) return t('this browser');
  return options.trusted[await codeOf(key)];
}

export function proofText(meeting) {
  const { facts, files } = readSeal(meeting.seal);
  return [
    `Recording: ${meetings.titleOf(meeting)}`,
    ...(facts.Recorded ? [`Recorded: ${facts.Recorded}`] : []),
    `Length: ${facts.Length}`,
    `SHA-256 of recording.mp3: ${files.get('recording.mp3')}`,
  ].join('\n');
}

// Taking out names

export async function namesIn(id) {
  const meeting = await meetings.load(id);
  const given = [...new Set(Object.values(meeting.names ?? {}))].filter(Boolean);
  const always = splitNames(options.others);
  return { given, always, guessed: guessNames(allTexts(meeting), [...given, ...always]) };
}

// Can't be undone. A voice also tells who someone is, and documents and photos can show names, so these go too.
export async function removeNames(id, others) {
  const meeting = await meetings.load(id);
  const { previous, seal, recording, ...clean } = withoutPeople(meeting, others);
  for (const file of await meetings.documentsOf(id)) await meetings.removeDocument(file.id);
  const { terms } = suggestLabels({ ...clean, names: {} });
  const { title, notes, agenda, noted, tags, parked, ticked } = clean;
  // The name of an opened file can hold a person. Its own title stays, without the names.
  await meetings.save({ ...clean, source: 'Meeting', recording: null }, {
    title, notes, agenda, noted, tags, parked, ticked, terms, anonymised: Date.now(), seal: undefined, origin: undefined, documents: [], photos: undefined, bytes: undefined,
  });
  await meetings.dropRecordings([recording]);
}

// Cleaning up

const cleanupOf = (meeting) => plannedCleanup(meeting, options, meetings.timeOf(meeting));
export const nextCleanup = (meeting) => cleanupOf(meeting)[0];
const due = (now = Date.now()) => meetings.all().flatMap((meeting) => {
  const steps = cleanupOf(meeting).filter(({ at }) => at <= now).map(({ what }) => what);
  return steps.length ? [{ meeting, what: steps.includes('all') ? 'all' : steps.includes('names') ? 'names' : 'sound' }] : [];
});

const several = (count) => (count === 1 ? t('1 meeting') : t`${count} meetings`);
export function describeCleanup(list) {
  const count = (kind) => list.filter(({ what }) => what === kind).length;
  return [
    count('all') && t`${several(count('all'))} removed entirely`,
    count('names') && t`names and audio removed from ${several(count('names'))}`,
    count('sound') && t`audio removed from ${several(count('sound'))}`,
  ].filter(Boolean).join(', ');
}
export const cleanupNow = () => describeCleanup(due());

// `isOpen` tells whether a meeting is in use. That one waits. `beforeRemoval` gets each meeting that is about to go, and
// `isCopied` tells whether one is really in the folder for copies, before it leaves Thoth.
let cleaning = false;
export async function cleanUp(isOpen, beforeRemoval = async () => {}, isCopied = async () => false) {
  if (cleaning) return '';
  cleaning = true;
  try {
    const done = [];
    for (const step of due()) {
      const { meeting: { id, words }, what } = step;
      if (isOpen(id) || !meetings.get(id)) continue;
      if (what === 'all') {
        await beforeRemoval(meetings.get(id));
        await meetings.remove([id]);
      } else if (what === 'names' && words) {
        const { always, guessed } = await namesIn(id);
        await removeNames(id, [...always, ...(options.guess ? guessed.map(({ name }) => name) : [])]);
      } else await meetings.removeSound(id);
      done.push(step);
    }
    // What the user wants to keep only as a file goes once that file is up to date.
    if (!options.keepSaved) {
      for (const meeting of meetings.all()) {
        const { id, saved, changed } = meeting;
        if (saved && saved.at >= changed && !isOpen(id) && (await isCopied(meeting)) && meetings.get(id)?.changed === changed) await meetings.remove([id]);
      }
    }
    const text = describeCleanup(done);
    if (text) await meetings.log(t`Clean-up: ${text}`);
    return text;
  } finally {
    cleaning = false;
  }
}

// Files with whole meetings

// Without the title, because a browser can send the name of a file to its maker.
export const packageName = (meeting) => quietBase(meetings.timeOf(meeting));

// The files of one meeting, for a folder of their own; see copies.js
export async function looseFiles(id) {
  const meeting = await meetings.load(id);
  const files = await meetingFiles(meeting, { sound: meeting.recording ? await getRecording(meeting.recording) : undefined, documents: await meetings.documentsOf(id), signer: options.signer, loose: true, hidden: isOn() });
  for (const file of files) file.sha256 ??= (await checksums(file.blob)).sha256;
  return files;
}

// Puts meetings in one ZIP. With a password, the result can only be opened by Thoth. With `share`, what is only for the
// user stays out; see toShare().
export async function pack(ids, { sound = true, documents = true, share = false, password } = {}) {
  const files = [];
  const folders = new Set();
  let name;
  for (const id of ids) {
    const meeting = await meetings.load(id);
    if (!meeting) continue;
    const recording = sound && meeting.recording ? await getRecording(meeting.recording) : undefined;
    const own = await meetingFiles(share ? toShare(meeting) : meeting, { sound: recording, documents: documents ? await meetings.documentsOf(id) : [], signer: options.signer });
    name = packageName(meeting);
    let folder = name;
    for (let i = 2; folders.has(folder.toLowerCase()); i++) folder = `${name} (${i})`;
    folders.add(folder.toLowerCase());
    files.push(...own.map((file) => (ids.length > 1 ? { ...file, name: `${folder}/${file.name}` } : file)));
  }
  const zip = await makeZip(files);
  if (ids.length > 1) name = fileBase(several(ids.length), Date.now());
  return password ? { blob: await lock(zip, password), name: `${name}.thoth` } : { blob: zip, name: `${name}.zip` };
}

// `blob` can also be a folder from copies.js. `askPassword` gets whether an earlier try was wrong, and gives undefined to stop.
// `askRecovery` gives the recovery key for a file that nothing here opens, or undefined to stop.
export async function readFile(blob, askPassword, askRecovery) {
  let content = blob;
  if (blob.open) content = await blob.open();
  else if (await isSealed(blob)) {
    try {
      content = await unseal(blob);
    } catch (error) {
      if (!(error instanceof SealError)) throw error;
      const identity = await askRecovery();
      if (!identity) return undefined;
      content = await unseal(blob, '', [identity]);
    }
  } else if (await isLocked(blob)) {
    for (let wrong = false; ; wrong = true) {
      const password = await askPassword(wrong);
      if (!password) return undefined;
      content = await unlock(blob, password);
      if (content) break;
    }
  }
  const found = await readPackage(content);
  for (const item of found) {
    const here = meetings.get(item.meeting.id);
    item.action = !here ? 'new' : item.meeting.changed > here.changed ? 'newer' : 'same';
    if (item.check.key) item.check.who = await whoIs(item.check.key);
  }
  return found;
}

// Copies outside this browser

export const { hasCopy } = meetings;
// A folder for everything is outside the browser already.
export const withoutCopy = () => (home() ? [] : meetings.all().filter((meeting) => meetings.kindOf(meeting) !== 'planned' && !hasCopy(meeting)));
export async function markCopied(list) {
  for (const { id, changed } of list) {
    const now = meetings.get(id);
    if (now) await meetings.update(id, { copied: changed, changed: now.changed });
  }
}

// Earlier versions kept what came out of a ZIP as a reference to that ZIP; see ownCopy(). Makes real copies, once. Gives
// the meetings of which something can't be read any more.
export async function copyReferences() {
  if (await loadChoice('ownCopies')) return [];
  const broken = new Set();
  for (const meeting of meetings.all()) {
    const failed = (error) => {
      if (!['NotFoundError', 'NotReadableError'].includes(error?.name)) throw error; // Such as no room. Then it is tried again next time.
      broken.add(meeting);
    };
    try {
      const sound = meeting.origin && meeting.recording && (await getRecording(meeting.recording));
      if (sound) await putRecording({ ...sound, blob: await ownCopy(sound.blob) });
    } catch (error) {
      failed(error);
    }
    for (const file of meetings.hasFiles(meeting) ? await meetings.documentsOf(meeting.id) : []) await meetings.copyDocument(file).catch(failed);
  }
  await saveChoice('ownCopies', true);
  return [...broken];
}

// Whether the sound and files of a meeting that was read are all here.
export async function holds(id, { sound, documents }) {
  if (sound) {
    const { recording } = meetings.get(id) ?? {};
    if ((recording && (await getRecording(recording)))?.blob.size !== sound.blob.size) return false;
  }
  return Boolean(meetings.get(id)) && meetings.holds(id, documents);
}

// Over a meeting that is here already, the text, the names and the summary come from the file. What the file doesn't have stays
// as it is, such as the user's own notes or the sound. Unless the names were taken out in the file, because these can hold them.
export async function add({ meeting, sound, documents, seal, check }) {
  const { id, when, created, changed, title, titleBy, category, categoryBy, tags, notes, keep, anonymised, parked, ticked, agenda, planned, noted, follows, ...rest } = meeting;
  const before = meetings.get(id);
  const own = before && (before.anonymised || !meeting.anonymised) ? await meetings.load(id) : undefined;
  const kept = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value ?? own?.[key]]));
  const { previous, original, answers, fun, summary, marks } = rest;
  const had = own?.recording && (await getRecording(own.recording));
  // The same sound doesn't have to be stored again, and the one here has its own signature.
  const isNew = Boolean(sound) && had?.blob.size !== sound.blob.size;
  let recording = own?.recording ?? null;
  if (isNew) {
    recording = crypto.randomUUID();
    await putRecording({ id: recording, blob: await ownCopy(sound.blob), peaks: sound.peaks, seconds: sound.seconds });
  }
  for (const file of before ? await meetings.documentsOf(id) : []) if (!own || documents.some(({ name }) => name === file.name)) await meetings.removeDocument(file.id);
  await meetings.save({ id, ...rest, ...kept({ previous, original, answers, fun, summary }), ...(own && !rest.segments.length && { segments: own.segments, names: own.names }), recording }, {
    when, created, anonymised, ...kept({ title, titleBy, category, categoryBy, tags, notes, keep, parked, ticked, agenda, planned, noted, follows, marks }),
    seal: isNew || !had ? seal : own.seal, bytes: isNew ? sound.blob.size : had?.blob.size, documents: [], photos: undefined, origin: { state: check.state, by: check.by, code: check.code, at: check.at },
  });
  for (const file of documents) await meetings.putDocument({ ...file, text: await readText(file.blob, file.name), id: crypto.randomUUID(), meeting: id });
  if (own) await meetings.countDocuments(id);
  if (before?.recording) await meetings.dropRecordings([before.recording]);
  if (options.labels && !category && !anonymised) await label(id);
  await meetings.update(id, { changed }); // The time of the change itself, so that merging again sees no difference.
}



// Looks for a loose audio file among the recordings that Thoth signed.
export async function findSound(blob) {
  const { sha256 } = await checksums(blob);
  for (const meeting of meetings.all()) {
    if (meeting.seal && readSeal(meeting.seal).files.get('recording.mp3') === sha256) {
      const check = await checkFiles(meeting.seal, async () => blob, []);
      return { meeting, check: { ...check, who: await whoIs(meeting.seal.key) } };
    }
  }
  return undefined;
}

