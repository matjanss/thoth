// Photos that belong to a meeting, such as of a whiteboard or a slide. They are documents of the kind 'photo', with the
// moment they belong to in `at`, in seconds from the start of the recording, and a `caption`.
import { t } from './i18n.js';

const LONGEST = 2400; // Pixels
const LARGEST_PNG = 3e6; // Bytes. A photo saved as PNG gets smaller as JPEG, and a screenshot doesn't.

const ENDING = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i;
export const isPicture = ({ name, type = '' }) => (/^image\//.test(type) && !type.includes('svg')) || ENDING.test(name);
// The two kinds that Thoth makes, and that Word can show.
export const isPhotoName = (name) => /\.(jpe?g|png)$/i.test(name);
export const photoType = (name) => (/\.png$/i.test(name) ? 'image/png' : 'image/jpeg');
export const photosOf = (files) => files.filter(({ kind }) => kind === 'photo').sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.added - b.added);

// When a camera took the photo, in milliseconds, from the Exif data of a JPEG file. Undefined if it doesn't say.
export function takenAt(buffer) {
  const view = new DataView(buffer);
  const text = (at, length) => String.fromCharCode(...new Uint8Array(buffer, at, length));
  try {
    if (view.getUint16(0) !== 0xffd8) return undefined;
    let at = 2;
    while (view.getUint16(at) !== 0xffe1 || text(at + 4, 4) !== 'Exif') {
      if (view.getUint8(at) !== 0xff || view.getUint16(at) === 0xffda) return undefined; // The picture itself starts here.
      at += 2 + view.getUint16(at + 2);
    }
    const start = at + 10;
    const little = text(start, 2) === 'II';
    const find = (list, tag) => {
      for (let i = 0; i < view.getUint16(list, little); i++) {
        const entry = list + 2 + 12 * i;
        if (view.getUint16(entry, little) === tag) return start + view.getUint32(entry + 8, little);
      }
      return undefined;
    };
    const details = find(start + view.getUint32(start + 4, little), 0x8769);
    const time = details && find(details, 0x9003);
    const [, date, clock] = /^(\d{4}:\d\d:\d\d) (\d\d:\d\d:\d\d)$/.exec(time ? text(time, 19) : '') ?? [];
    if (!date) return undefined;
    const zone = find(details, 0x9011);
    const offset = zone && /^[+-]\d\d:\d\d$/.test(text(zone, 6)) ? text(zone, 6) : ''; // Without one, the time is that of this place.
    const taken = Date.parse(`${date.replaceAll(':', '-')}T${clock}${offset}`);
    return Number.isNaN(taken) ? undefined : taken;
  } catch {
    return undefined; // Damaged, or no such data
  }
}

// The place in the recording, if the photo was taken during it.
export function placeInMeeting(taken, { at, duration = 0 } = {}) {
  const seconds = (taken - at) / 1000;
  return seconds >= 0 && seconds <= duration ? seconds : undefined;
}

// The time of a photo in a batch from a phone, in seconds from when that began; see batches.js. `now` is given for a photo
// that was just made. The camera knows the time best, unless its clock is clearly another one.
export function placeInBatch(taken, { at }, now) {
  const time = now !== undefined && !(Math.abs(now - taken) < 600000) ? now : taken;
  return time === undefined ? undefined : (time - at) / 1000;
}

// Draws the photo again, which makes it smaller and leaves out what a camera adds, such as the place where it was taken.
// Gives { name, blob, width, height, taken }, or undefined if this browser can't show it.
export async function readPhoto(file) {
  const taken = takenAt(await file.slice(0, 256 * 1024).arrayBuffer());
  const picture = await createImageBitmap(file).catch(() => undefined);
  if (!picture) return undefined;
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  const width = (canvas.width = Math.max(1, Math.round(picture.width * scale)));
  const height = (canvas.height = Math.max(1, Math.round(picture.height * scale)));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // JPEG has no transparency.
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, width, height);
  picture.close();
  const save = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
  let blob = /png/.test(file.type) ? await save('image/png') : undefined;
  if (!blob || blob.size > LARGEST_PNG) blob = await save('image/jpeg');
  if (!blob) return undefined;
  const ending = blob.type === 'image/png' ? 'png' : 'jpg';
  return { name: `${file.name.replace(ENDING, '') || t('Photo')}.${ending}`, blob, width, height, taken };
}

// Reads '1:02:03', '12:34' or '12' (minutes). Undefined if it is no time.
export function readTime(text) {
  if (!/^\d+(:[0-5]?\d){0,2}$/.test(text.trim())) return undefined;
  const parts = text.trim().split(':').map(Number);
  if (parts.length === 1) parts.push(0);
  return parts.reduce((sum, part) => sum * 60 + part, 0);
}
