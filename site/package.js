// A meeting as one ZIP file, that opens without Thoth and can be added to another Thoth, such as from a phone to a
// computer. With several meetings in one ZIP, each has its own folder. In it are:
// - transcript.md, transcript-first-version.md if words were corrected, summary.md, recording.mp3, documents/ and photos/, for people
// - meeting.json: everything Thoth knows about the meeting
// - signature/: the seals; see seal.js
import { t } from './i18n.js';
import { noSpaces, toMarkdown } from './format.js';
import { checksums } from './hash.js';
import { isPhotoName } from './photos.js';
import { QUIET } from './home.js';
import { codeOf, isGenuine, makeSeal, readSeal, signatureFile, signatureText } from './seal.js';
import { makeZip, readZip } from './zip.js';

const FORMAT = 'thoth-meeting';
const SIGNATURE = 'signature/';
const GUIDE = 'how-to-check.txt';
// What can be there besides the files that were signed. Files from before 2027 have a guide that wasn't.
const sealNames = (name) => [`${name}.txt`, `${name}.sig`, `${name}-key.pem`];
const UNSIGNED = new Set([GUIDE, ...['recording', 'contents'].flatMap(sealNames).flatMap((name) => [name, `${name}.txt`])].map((name) => SIGNATURE + name));
// What is not a document or photo
const FIXED = new Set(['transcript.md', 'transcript-first-version.md', 'summary.md', 'recording.mp3', 'meeting.json', ...UNSIGNED]);
// Whether Thoth itself made a file of a meeting, by what is in its meeting.json
export function ownFiles({ documents } = {}) {
  const named = new Set((Array.isArray(documents) ? documents : []).map((file) => file?.file));
  return (name) => FIXED.has(name) || named.has(name);
}
// Whether a file with this name can hold meetings: a ZIP, one with a password, or one that Thoth encrypted; see vault.js
export const isPackageName = (name) => /\.(zip|thoth|zip\.age(\.txt)?)$/i.test(name);
const HOW = `How to check these signatures

In Thoth: open Recordings, choose "Check a file" and pick the ZIP file.

Without Thoth, on a computer with sha256sum and OpenSSL, in the folder that holds "signature":

  openssl dgst -sha256 -verify signature/contents-key.pem -signature signature/contents.sig signature/contents.txt
  sha256sum -c signature/contents.txt

The first says whether the list is as it was signed, and the second whether the files are as in the list.
"recording" instead of "contents" checks the signature that Thoth made as soon as the recording ended.

What it proves: the files have not changed since they were signed, by the browser that holds the key.
What it doesn't prove: the name of the signer and the time come from that computer, and nobody else confirmed them.
Compare the code of the key with the signer. To be able to prove the date, send the code of the recording to the
people in the meeting on the same day.
`;

const json = (value) => new Blob([JSON.stringify(value)], { type: 'application/json' });

// What someone else gets of a meeting: what was said and what came out of it. The user's notes, marks, questions and tags
// stay out, and so do earlier versions of the text. A list of what goes along, so that anything new stays out by itself.
const SHARED = ['id', 'title', 'titleBy', 'source', 'date', 'duration', 'elapsed', 'model', 'live', 'batch', 'joined', 'at', 'when', 'created', 'changed', 'names', 'segments', 'summary', 'offRecord', 'anonymised', 'seal'];
// The name of a file that was opened can say more than its title, and is also in the seal of its sound. So these stay out too.
const OWN_SOURCE = /^(?:Meeting|Planned meeting|Sample|(?:Recording|Call|Photos) \d.*)$/;
export function toShare(meeting) {
  const shared = Object.fromEntries(SHARED.filter((key) => meeting[key] !== undefined).map((key) => [key, meeting[key]]));
  if (shared.source !== undefined && !OWN_SOURCE.test(shared.source)) shared.source = 'Meeting';
  if (shared.seal && readSeal(shared.seal).facts.File) delete shared.seal;
  return shared;
}

// The files of one meeting. `sound` is its recording as { blob, peaks, seconds, sha256 }, if it goes along. A browser can
// also send the names of files inside a ZIP to its maker (measured in Chromium 159). So those files get a name that says
// nothing; their own names are in meeting.json. With `loose`, the files don't go in a ZIP, and then every name has an ending that
// the browser says nothing about. With `hidden`, no document keeps its name.
const plainName = (name, kind) => `${kind === 'photo' ? 'photo' : 'document'}${/\.[a-z\d]{1,5}$/i.exec(name)?.[0].toLowerCase() ?? ''}`;
export async function meetingFiles(meeting, { sound, documents = [], signer, loose = false, hidden = false }) {
  const { id, title, source, date, segments, names, summary, seal } = meeting;
  const files = [];
  const used = new Set();
  const free = (name, folder) => {
    const safe = noSpaces(name.trim()).replace(/[\p{Cc}<>:"/\\|?*]+/gu, '-').replace(/^\.+/, '') || 'document';
    let result = safe;
    for (let i = 2; used.has(result.toLowerCase()); i++) result = safe.replace(/(\.[^.]*)?$/, `-${i}$1`);
    used.add(result.toLowerCase());
    return `${folder}/${result}`;
  };
  const quiet = (name) => (loose && !QUIET.test(name) ? `${name}.txt` : name);
  const quietName = ({ name, kind }) => quiet(QUIET.test(name) && !hidden ? name : plainName(name, kind));
  const sealFiles = (name, { list, key, ...signed }) => {
    const [text, signature, pem] = sealNames(name).map((file) => SIGNATURE + quiet(file));
    return [{ name: text, blob: new Blob([list]) }, { name: signature, blob: signatureFile(signed) }, { name: pem, blob: new Blob([key]) }];
  };
  const about = documents.map(({ id: _, meeting: __, blob: ___, text: ____, original: _____, ...facts }) => ({ ...facts, file: free(quietName(facts), facts.kind === 'photo' ? 'photos' : 'documents') }));
  const photos = about.filter(({ kind }) => kind === 'photo');
  if (segments.length) files.push({ name: 'transcript.md', blob: new Blob([toMarkdown({ title, source, date, segments, names, marks: meeting.marks, offRecord: meeting.offRecord, photos })]) });
  if (meeting.original) files.push({ name: 'transcript-first-version.md', blob: new Blob([toMarkdown({ title, source, date, segments: meeting.original, names })]) });
  if (summary) files.push({ name: 'summary.md', blob: new Blob([`${summary.text}\n`]) });
  if (sound) files.push({ name: 'recording.mp3', blob: sound.blob });
  files.push(...about.map(({ file }, i) => ({ name: file, blob: documents[i].blob })));
  const { recording, terms, unsaved, saved, copied, origin, bytes, soundRemoved, receipt, words, people, language, photos: captions, ...facts } = meeting;
  files.push({ name: 'meeting.json', blob: json({ format: FORMAT, version: 1, ...facts, documents: about, ...(sound && { sound: { peaks: [...sound.peaks], seconds: sound.seconds } }) }) });
  files.push({ name: `${SIGNATURE}${GUIDE}`, blob: new Blob([loose ? HOW.replace(/\.(sig|pem)\b/g, '.$1.txt') : HOW]) });
  for (const file of files) Object.assign(file, await checksums(file.blob));
  if (seal && sound) files.push(...sealFiles('recording', seal));
  try {
    const contents = await makeSeal({ What: 'the contents of a meeting', Meeting: id, 'Signed by': signer }, files);
    files.push(...sealFiles('contents', contents));
  } catch {
    // This browser can't keep a key, for example in a private window. The files go without a signature.
  }
  return files;
}

export { makeZip };

const isMeeting = (name) => /(^|\/)meeting\.json$/.test(name) && !name.includes('/documents/') && !name.startsWith('documents/');

// Reads only the list of files in the ZIP, so it is quick for a large one too.
export const holdsMeetings = async (blob) => {
  try {
    return [...(await readZip(blob)).keys()].some(isMeeting);
  } catch {
    return false;
  }
};

// Reads all meetings in a ZIP, or in a Map from the name of each file to what reads it. Each is { meeting, sound, documents, check, recordingCheck, seal }.
export async function readPackage(source) {
  const files = source instanceof Map ? source : await readZip(source);
  const found = [];
  const bases = [];
  for (const name of files.keys()) {
    if (!isMeeting(name)) continue;
    const base = name.slice(0, -'meeting.json'.length);
    bases.push(base);
    const get = async (file) => (files.has(base + file) ? files.get(base + file)() : undefined);
    const own = [...files.keys()].filter((file) => file.startsWith(base)).map((file) => file.slice(base.length));
    found.push(await readMeeting(get, own));
  }
  if (!found.length) throw new Error(t('This ZIP file holds no meetings from Thoth.'));
  // Something next to the folders of the meetings belongs to none of them, so no signature covers it.
  const loose = [...files.keys()].filter((name) => !bases.some((base) => name.startsWith(base)));
  if (loose.length) for (const { check } of found) if (check.state !== 'unsigned') Object.assign(check, { state: 'changed', files: [...check.files, ...loose] });
  return found;
}

async function readMeeting(get, own) {
  let raw;
  try {
    raw = JSON.parse(await (await get('meeting.json')).text());
  } catch {
    throw new Error(t('A meeting in this file is damaged.'));
  }
  const { documents, sound, ...meeting } = cleanMeeting(raw);
  const mp3 = await get('recording.mp3');
  const files = [];
  for (const { file, ...facts } of documents) {
    const content = await get(file);
    if (content) files.push({ ...facts, blob: content });
  }
  const seal = await readSealFiles(get, 'recording');
  const contents = await readSealFiles(get, 'contents');
  return {
    meeting,
    sound: mp3 && { blob: new Blob([mp3], { type: 'audio/mpeg' }), peaks: sound.peaks, seconds: sound.seconds || meeting.duration },
    documents: files,
    whole: files.length === documents.length,
    seal,
    check: contents ? await checkFiles(contents, get, own) : { state: 'unsigned' },
  };
}

async function readSealFiles(get, name) {
  const [list, signature, key] = await Promise.all(sealNames(name).map(async (file) => (await get(SIGNATURE + file)) ?? get(`${SIGNATURE}${file}.txt`)));
  return list && signature && key ? { list: await list.text(), signature: await signatureText(signature), key: await key.text() } : undefined;
}

// Whether the files are as they were signed: { state: 'same' | 'changed', files, by, at, code, key }
export async function checkFiles(seal, get, own) {
  const { facts, files } = readSeal(seal);
  const about = { by: facts['Signed by'], at: Date.parse(facts.Signed), key: seal.key };
  if (!(await isGenuine(seal))) return { ...about, state: 'changed', files: [t('the list of files')] };
  const wrong = [];
  for (const [name, sum] of files) {
    const file = await get(name);
    if (!file || (await checksums(file)).sha256 !== sum) wrong.push(name);
  }
  // Something that was added is a change too.
  for (const name of own) if (!files.has(name) && !UNSIGNED.has(name)) wrong.push(name);
  return { ...about, code: await codeOf(seal.key), state: wrong.length ? 'changed' : 'same', files: wrong };
}

export const checkSound = (seal, blob) => checkFiles(seal, async (name) => (name === 'recording.mp3' ? blob : undefined), []);

// A file can come from anywhere, so only what has the right form is taken over.
export function cleanMeeting(raw) {
  if (raw?.format !== FORMAT || typeof raw.id !== 'string' || !raw.id || !Array.isArray(raw.segments)) throw new Error(t('A meeting in this file is damaged.'));
  if (raw.version > 1) throw new Error(t('This file was made by a newer version of Thoth. Reload this page to update it.'));
  const text = (value, length = 200) => (typeof value === 'string' && value ? value.slice(0, length) : undefined);
  const number = (value) => (Number.isFinite(value) ? value : undefined);
  const flag = (value) => (value === true ? true : undefined);
  const speaker = (value) => (Number.isInteger(value) && value >= 0 && value < 100 ? value : undefined);
  const moment = (value) => (Number.isFinite(value) && Math.abs(value) < 8.64e15 ? value : undefined);
  const tidy = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
  const timed = (item) => ({ start: number(item?.start) ?? 0, end: number(item?.end) ?? 0, text: String(item?.text ?? ''), speaker: speaker(item?.speaker) });
  const segmentsOf = (list) => list.map((item) => tidy({
    ...timed(item),
    ...(Array.isArray(item?.words) && { words: item.words.map((word) => tidy(timed(word))) }),
    language: /^[a-z]{2}$/.test(item?.language) ? item.language : undefined,
    track: ['mic', 'call', 'all'].includes(item?.track) ? item.track : undefined,
  }));
  const namesOf = (names) => Object.fromEntries(Object.entries(names ?? {}).filter(([key, name]) => /^\d{1,2}$/.test(key) && typeof name === 'string').map(([key, name]) => [key, name.slice(0, 60)]));
  const summaryOf = (summary) => (typeof summary?.text === 'string' ? tidy({ text: summary.text, by: text(summary.by) ?? t('a language model'), date: text(summary.date) ?? '', cut: flag(summary.cut), seconds: number(summary.seconds), style: text(summary.style, 20) }) : undefined);
  const funOf = (fun) => {
    const entries = ['haiku', 'said'].filter((key) => typeof fun?.[key]?.text === 'string').map((key) => [key, { text: fun[key].text.slice(0, 5000), by: text(fun[key].by) ?? t('a language model'), date: text(fun[key].date) ?? '' }]);
    return entries.length ? Object.fromEntries(entries) : undefined;
  };
  const list = (value, most) => (Array.isArray(value) && value.length ? value.slice(0, most) : undefined);
  return tidy({
    marks: list(raw.marks, 500)?.map((mark) => tidy({ at: number(mark?.at) ?? 0, note: text(mark?.note) })),
    offRecord: list(raw.offRecord, 500)?.map((off) => tidy({ start: number(off?.start) ?? 0, end: number(off?.end) ?? 0, quiet: flag(off?.quiet), paused: flag(off?.paused), gap: flag(off?.gap), away: number(off?.away) })),
    original: Array.isArray(raw.original) ? segmentsOf(raw.original) : undefined,
    answers: list(raw.answers, 200)?.map((item) => tidy({ question: text(item?.question, 500) ?? '', text: text(item?.text, 20000) ?? '', by: text(item?.by) ?? t('a language model'), date: text(item?.date) ?? '', cut: flag(item?.cut) })),
    fun: funOf(raw.fun),
    heads: number(raw.heads),
    batch: flag(raw.batch),
    joined: flag(raw.joined),
    id: raw.id.slice(0, 100),
    title: text(raw.title), titleBy: raw.titleBy === 'model' ? 'model' : undefined, source: text(raw.source, 300) ?? 'Meeting', date: text(raw.date) ?? '',
    duration: number(raw.duration) ?? 0, elapsed: number(raw.elapsed), model: text(raw.model, 20), live: flag(raw.live),
    at: moment(raw.at), when: moment(raw.when), created: moment(raw.created) ?? Date.now(), changed: moment(raw.changed) ?? 0,
    names: namesOf(raw.names), segments: segmentsOf(raw.segments), summary: summaryOf(raw.summary),
    previous: Array.isArray(raw.previous?.segments) ? tidy({ segments: segmentsOf(raw.previous.segments), names: namesOf(raw.previous.names), model: text(raw.previous.model, 20) }) : undefined,
    category: text(raw.category, 60), categoryBy: ['user', 'model'].includes(raw.categoryBy) ? raw.categoryBy : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.slice(0, 30).map(({ name, auto } = {}) => tidy({ name: text(name, 40), auto: flag(auto) })).filter(({ name }) => name) : undefined,
    parked: list(raw.parked, 50)?.map((point) => tidy({ text: text(point?.text, 500), done: moment(point?.done), by: text(point?.by, 100) })).filter((point) => point.text),
    ticked: list(raw.ticked, 500)?.map((tick) => tidy({ text: text(tick?.text, 500), done: moment(tick?.done), by: text(tick?.by, 100) })).filter((tick) => tick.text),
    agenda: text(raw.agenda, 5000), planned: number(raw.planned), follows: text(raw.follows, 100),
    noted: list(raw.noted, 100)?.map((line) => tidy({ text: text(line?.text, 1000), at: number(line?.at) })).filter((line) => line.text),
    notes: text(raw.notes, 20000), keep: flag(raw.keep), anonymised: moment(raw.anonymised),
    documents: (Array.isArray(raw.documents) ? raw.documents : []).slice(0, 500).filter((file) => typeof file?.name === 'string' && typeof file.file === 'string')
      .map(({ name, kind, use, file, added, at, caption }) => tidy({
        name: name.slice(0, 200), kind: ['agenda', 'template'].includes(kind) || (kind === 'photo' && isPhotoName(name)) ? kind : 'document', use: use === true, file, added: moment(added) ?? Date.now(),
        at: number(at), caption: text(caption),
      })),
    sound: { peaks: Array.isArray(raw.sound?.peaks) ? raw.sound.peaks.slice(0, 5000).map((peak) => number(peak) ?? 0) : [], seconds: number(raw.sound?.seconds) },
  });
}
