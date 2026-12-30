// Photos and marks that were made on a phone while a computer recorded the meeting. Such a batch is kept like a meeting, with
// `batch: true`. Its `at` is when it began, and its photos and marks have their time in seconds from then. A photo of
// which nobody knows the time has none. On the computer they go to the meeting that was recorded at that time.
import { t } from './i18n.js';

// When everything in a batch was made, in milliseconds. Undefined if nobody knows.
export const timesOf = ({ meeting, documents }) =>
  [...(meeting.marks ?? []), ...documents].map(({ at }) => (at === undefined ? undefined : meeting.at + 1000 * at));

// The time in a recording, in seconds. Undefined if it was before or after it.
export function placeIn(time, { at, duration = 0 }) {
  const seconds = (time - at) / 1000;
  return seconds >= 0 && seconds <= duration ? seconds : undefined;
}

// The meeting during which most of it was made, and the newest one if there are several.
export function bestMeeting(times, list) {
  let best;
  let most = 0;
  for (const meeting of list) {
    const count = times.filter((time) => placeIn(time, meeting) !== undefined).length;
    if (count > most || (count && count === most && meeting.at > best.at)) [best, most] = [meeting, count];
  }
  return best;
}

// What a meeting gets from a batch: { marks, documents, inside }. What it already has stays out, so sending a batch again
// only adds what is new. What was made outside the recording goes to the end.
export function fit({ meeting: batch, documents }, target, present = []) {
  const place = (at) => (at === undefined ? undefined : placeIn(batch.at + 1000 * at, target));
  const known = new Set(present.map(({ name, added }) => `${added} ${name}`));
  const had = target.marks ?? [];
  let inside = 0;
  const placed = (item) => {
    const at = place(item.at);
    if (at !== undefined) inside++;
    return { ...item, at };
  };
  const marks = (batch.marks ?? []).map((mark) => ({ mark, at: place(mark.at) ?? target.duration }))
    .filter(({ mark, at }) => !had.some((other) => Math.abs(other.at - at) < 0.01 && (other.note === mark.note || mark.note === undefined)))
    .map(({ mark, at }) => {
      if (place(mark.at) !== undefined) inside++;
      return { ...mark, at };
    });
  return { marks, documents: documents.filter(({ name, added }) => !known.has(`${added} ${name}`)).map(placed), inside };
}

export const countText = (photos, marks) => [
  photos && (photos === 1 ? t('1 photo') : t`${photos} photos`),
  marks && (marks === 1 ? t('1 mark') : t`${marks} marks`),
].filter(Boolean).join(' · ');

export const isEmpty = ({ marks, photos, documents }) => !marks?.length && !photos?.length && !documents?.length;
