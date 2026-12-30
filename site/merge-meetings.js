// The window that merges meetings, for one that was stopped by accident and then went on in a new recording.
import { label, options } from './archive.js';
import { decode, SAMPLE_RATE } from './audio.js';
import { $, element } from './dom.js';
import { timestamp } from './format.js';
import { t } from './i18n.js';
import * as meetings from './meetings.js';
import { gapsOf, joinMeetings, joinPeaks, joinSpeakers, LONGEST_GAP, overlap, readFrames } from './merge.js';
import { lengthText } from './moments.js';
import { mp3Writer } from './mp3.js';
import { checkSound } from './package.js';
import { getRecording, putRecording } from './recordings.js';
import { makeSeal } from './seal.js';

const PEAKS = 2000; // As in app.js
const BLOCK = 30; // Seconds of sound to encode at a time

// Prepared meetings come first, because they have no sound, and what is recorded belongs to them.
const inOrder = (ids) => ids.map(meetings.get).filter(Boolean).sort((a, b) => Boolean(a.duration) - Boolean(b.duration) || meetings.timeOf(a) - meetings.timeOf(b));

// Why these can't be merged, if so
function reasonAgainst(parts) {
  const spoken = parts.filter(({ duration }) => duration);
  if (parts.some(({ batch }) => batch)) return t('Photos and marks from a phone go to a meeting in another way: add the file from the phone again, and choose the meeting.');
  if (overlap(spoken)) return t('These meetings were recorded at the same time, so they can’t follow each other.');
  if (spoken.some(({ recording }) => recording) && !spoken.every(({ recording }) => recording)) return t('One of these meetings has no audio any more. The merged meeting would have audio for only a part of the text. To merge them anyway, first remove the audio of the others.');
  return undefined;
}

// Asks, and merges. `ids` are the meetings with a tick. Gives { id, again }: the merged meeting, and whether it still has to
// be transcribed as a whole. Undefined if nothing was merged.
export async function mergeMeetings(ids, { title, isInUse, showError, note, canTranscribe }) {
  const parts = inOrder(ids);
  if (parts.length < 2 || isInUse(ids)) return undefined;
  const reason = reasonAgainst(parts);
  if (reason) {
    showError(reason);
    return undefined;
  }
  const loaded = await Promise.all(parts.map(({ id }) => meetings.load(id)));
  const spoken = parts.filter(({ duration }) => duration);
  const written = spoken.filter(({ words }) => words);
  const again = written.length > 0 && written.length < spoken.length && canTranscribe();
  const gaps = gapsOf(parts);
  $('mergeTitle').textContent = t`Merge ${parts.length} meetings?`;
  $('mergeList').replaceChildren(...parts.flatMap((part, i) => {
    const item = element('li', '');
    item.append(element('strong', meetings.titleOf(part)), element('span', title(part), { className: 'muted' }));
    const gap = gaps[i];
    if (!gap || !part.duration) return [item];
    const between = gap.seconds === undefined ? t('Unknown time between them, so the next part follows directly')
      : gap.seconds < 1 ? t('The next part follows directly')
      : gap.seconds > LONGEST_GAP ? t`${lengthText(gap.seconds)} not recorded. That is too long for silence, so the next part follows directly`
      : t`${lengthText(gap.seconds)} not recorded, which becomes silence`;
    return [item, element('li', between, { className: 'gap muted' })];
  }));
  const { maps } = joinSpeakers(loaded);
  const apart = written.length > 1 && !again && new Set(maps.flatMap((map) => [...map.values()])).size > Math.max(...maps.map((map) => map.size));
  const lost = spoken.length > 1 && loaded.some(({ summary, answers, fun }) => summary || answers?.length || fun);
  $('mergeNotes').replaceChildren(...[
    again && t('Not every part has a transcript yet, so Thoth transcribes the merged meeting again. Corrections to the text are then lost.'),
    apart && t('Speakers with the same name become one person. The others stay apart, until you give them the same name.'),
    lost && t('The summaries, answers and extras each cover one part, so they don’t go along. You can write a new summary afterwards.'),
  ].filter(Boolean).map((text) => element('li', text)));
  $('mergeNotes').hidden = !$('mergeNotes').children.length;
  $('mergeKeep').checked = false;
  const answer = await new Promise((resolve) => {
    $('mergeDialog').onclose = () => resolve($('mergeDialog').returnValue);
    $('mergeDialog').returnValue = '';
    $('mergeDialog').showModal();
  });
  if (answer !== 'yes' || isInUse(ids)) return undefined;
  const keepParts = $('mergeKeep').checked;
  note(t('Merging the meetings…'));
  const id = crypto.randomUUID();
  let recording;
  try {
    const versions = new Map(parts.map((part) => [part.id, meetings.get(part.id)?.changed]));
    const items = await Promise.all(parts.map((part) => meetings.load(part.id))); // It can have changed while the window was open.
    const sound = spoken.some((part) => part.recording) ? await joinSound(items) : undefined;
    const { starts, ends } = sound ?? times(items, items.map(({ duration = 0 }) => duration));
    const { item, extra } = joinMeetings(items, starts, ends);
    let facts = spoken.length ? { soundRemoved: Math.max(...spoken.map(({ soundRemoved = 0 }) => soundRemoved)) || undefined } : {};
    if (sound) {
      recording = crypto.randomUUID();
      await putRecording({ id: recording, blob: sound.blob, peaks: sound.peaks, seconds: item.duration });
      facts = { bytes: sound.blob.size, seal: sound.only ? sound.only.seal : await sealMerged(id, item, items, sound).catch(() => undefined), origin: sound.only?.origin };
    }
    await meetings.save({ id, ...item, recording: recording ?? null }, { ...extra, ...facts });
    for (const [i, part] of items.entries()) {
      for (const file of await meetings.documentsOf(part.id)) {
        await meetings.putDocument({ ...file, id: crypto.randomUUID(), meeting: id, ...(file.at !== undefined && { at: file.at + starts[i] }) });
      }
    }
    if (options.labels && meetings.get(id).words && !extra.anonymised) await label(id);
    if (!keepParts) {
      if (parts.some((part) => meetings.get(part.id)?.changed !== versions.get(part.id)) || isInUse(ids)) showError(t('The meetings are merged. The separate ones are still here too, because one of them changed in the meantime.'));
      else {
        await pointTo(id, ids);
        await meetings.remove(ids);
      }
    }
    return { id, again };
  } catch (error) {
    await meetings.remove([id]).catch(() => {});
    if (recording) await meetings.dropRecordings([recording]).catch(() => {});
    showError(error?.name === 'QuotaExceededError' ? t('There is no room in this browser to merge these meetings. Nothing was changed.') : t`The meetings could not be merged: ${error.message}. Nothing was changed.`);
    return undefined;
  } finally {
    note('');
  }
}

// When each part begins and ends in the whole. `lengths` are the real lengths of the sound.
function times(items, lengths) {
  const gaps = gapsOf(items);
  const starts = [];
  const ends = [];
  items.forEach((item, i) => {
    const before = gaps[i - 1];
    starts.push(i ? ends[i - 1] + (item.duration && items[i - 1].duration ? before.silence ?? 0 : 0) : 0);
    ends.push(starts[i] + lengths[i]);
  });
  return { starts, ends };
}

// Puts the MP3s one after the other, with silence in between. The sound itself stays as it was. Only if the parts are of
// different kinds, such as with another microphone, everything is made again, in the quality that the speech model gets.
async function joinSound(items) {
  const sounds = [];
  for (const { recording } of items) {
    const found = recording && (await getRecording(recording));
    if (recording && !found) throw new Error(t('the audio of one part is missing'));
    sounds.push(found);
  }
  // A prepared meeting has no sound, so then the recording and its signature stay as they are.
  const only = sounds.filter(Boolean).length === 1 && sounds.findIndex(Boolean);
  if (only !== false) {
    const { blob, peaks, seconds } = sounds[only];
    return { blob, peaks, only: items[only], ...times(items, items.map((_, i) => (i === only ? seconds : 0))) };
  }
  const frames = [];
  for (const sound of sounds) frames.push(sound && readFrames(new Uint8Array(await sound.blob.arrayBuffer())));
  const present = frames.filter((_, i) => sounds[i]);
  const fits = present.every((one) => one && one.kind === present[0].kind);
  const lengths = [];
  const blobs = [];
  let blob;
  let place;
  if (fits) {
    for (const [i, one] of frames.entries()) lengths.push(one ? one.seconds : 0);
    const planned = times(items, lengths);
    // Silence is made of whole frames, so its real length decides where the next part begins.
    const starts = [];
    const ends = [];
    for (const [i, one] of frames.entries()) {
      let start = ends[i - 1] ?? 0;
      const wanted = i ? planned.starts[i] - planned.ends[i - 1] : 0;
      if (wanted > 0) {
        const quiet = await silence(wanted, present[0]);
        if (quiet) {
          blobs.push(quiet.blob);
          start += quiet.seconds;
        }
      }
      starts.push(start);
      ends.push(start + lengths[i]);
      if (one) blobs.push(sounds[i].blob.slice(one.start, one.end));
    }
    blob = new Blob(blobs, { type: 'audio/mpeg' });
    place = { starts, ends };
  } else {
    const writer = mp3Writer(SAMPLE_RATE);
    try {
      const starts = [];
      const ends = [];
      const gaps = times(items, items.map(() => 0));
      for (const [i, sound] of sounds.entries()) {
        const wait = i ? gaps.starts[i] - gaps.ends[i - 1] : 0;
        if (wait > 0) await encode(writer, wait * SAMPLE_RATE);
        starts.push(writer.seconds);
        if (sound) {
          const samples = await decode(sound.blob);
          await encode(writer, samples.length, samples);
        }
        ends.push(writer.seconds);
      }
      blob = await writer.finish();
      place = { starts, ends };
    } catch (error) {
      writer.cancel();
      throw error;
    }
  }
  const { starts, ends } = place;
  return { blob, starts, ends, sounds, peaks: joinPeaks(sounds.map((sound, i) => ({ peaks: sound?.peaks, start: starts[i], end: ends[i] })), PEAKS) };
}

// Without `samples`, silence
async function encode(writer, length, samples) {
  const size = BLOCK * SAMPLE_RATE;
  const total = Math.round(length);
  for (let from = 0; from < total; from += size) {
    const added = writer.added();
    writer.add([samples ? samples.slice(from, from + size) : new Float32Array(Math.min(size, total - from))]);
    await added;
  }
}

// Undefined if it would not fit between the parts.
async function silence(seconds, { rate, kind }) {
  const writer = mp3Writer(rate);
  const size = BLOCK * rate;
  const total = Math.round(seconds * rate);
  for (let from = 0; from < total; from += size) {
    const added = writer.added();
    writer.add([new Float32Array(Math.min(size, total - from))]);
    await added;
  }
  const blob = await writer.finish();
  const frames = readFrames(new Uint8Array(await blob.arrayBuffer()));
  return frames?.kind === kind ? { blob: blob.slice(frames.start, frames.end), seconds: frames.seconds } : undefined;
}

// The seals of the parts go with them, so the new one says what they were.
async function sealMerged(id, item, items, { blob, sounds }) {
  const parts = {};
  let number = 0;
  for (const [i, sound] of sounds.entries()) {
    if (!sound) continue;
    const { seal, at, source, duration } = items[i];
    const check = seal ? await checkSound(seal, sound.blob) : undefined;
    const state = !check ? 'not signed' : check.state === 'same' ? `unchanged since it was signed with key ${check.code}` : 'changed after it was signed';
    parts[`Part ${++number}`] = [at === undefined ? `file ${source}` : `recorded ${new Date(at).toISOString()}`, `length ${timestamp(duration)}`, state].join(', ');
  }
  return makeSeal({
    What: 'a recording that Thoth put together from the parts below, and signed at that moment',
    Meeting: id,
    ...(item.at !== undefined && { Recorded: new Date(item.at).toISOString() }),
    Length: timestamp(item.duration),
    Parts: number,
    ...parts,
    'Signed by': options.signer,
  }, [{ name: 'recording.mp3', blob }]);
}

// Other meetings can follow one of the parts, or have points that were ticked off in it.
async function pointTo(id, ids) {
  for (const { id: other, follows, parked, ticked } of meetings.all()) {
    if (ids.includes(other)) continue;
    const isPart = (value) => ids.includes(value);
    const renew = (list) => (list?.some(({ by }) => isPart(by)) ? list.map((point) => (isPart(point.by) ? { ...point, by: id } : point)) : undefined);
    const changes = { ...(isPart(follows) && other !== id && { follows: id }), ...(renew(parked) && { parked: renew(parked) }), ...(renew(ticked) && { ticked: renew(ticked) }) };
    if (Object.keys(changes).length) await meetings.update(other, changes);
  }
}
