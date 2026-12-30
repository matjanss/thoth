// Writes and reads ZIP files. Written files are not compressed: a recording can't get smaller, and this way the parts of
// a large ZIP never have to be in memory together.
import { t } from './i18n.js';
import { checksums } from './hash.js';

const LIMIT = 2 ** 32 - 1; // More needs an extension of the format that not every program reads.
const LARGEST_TEXT = 64 * 1024 * 1024; // Of one compressed file, against a small ZIP that unpacks to something endless

function record(size, fields) {
  const view = new DataView(new ArrayBuffer(size));
  for (const [at, bytes, value] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
  }
  return new Uint8Array(view.buffer);
}

function dosTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return [
    (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  ];
}

// `files` is a list of { name, blob, crc }. The checksum is worked out if it isn't there.
export async function makeZip(files, date = new Date()) {
  const [time, day] = dosTime(date);
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const { name, blob, crc = undefined } of files) {
    const path = new TextEncoder().encode(name);
    const sum = crc ?? (await checksums(blob)).crc;
    // Version 2.0, names in UTF-8, stored as it is
    const about = [[0, 2, 20], [2, 2, 0x800], [4, 2, 0], [6, 2, time], [8, 2, day], [10, 4, sum], [14, 4, blob.size], [18, 4, blob.size], [22, 2, path.length]];
    const shifted = (by) => about.map(([at, bytes, value]) => [at + by, bytes, value]);
    parts.push(record(30, [[0, 4, 0x04034b50], ...shifted(4)]), path, blob);
    directory.push(record(46, [[0, 4, 0x02014b50], [4, 2, 20], ...shifted(6), [42, 4, offset]]), path);
    offset += 30 + path.length + blob.size;
    if (offset > LIMIT || files.length > 65000) throw new Error(t('One ZIP file can hold at most 4 GB. Choose fewer meetings.'));
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = record(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, size], [16, 4, offset]]);
  return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}

const bytesOf = async (blob, start, end) => new DataView(await blob.slice(start, end).arrayBuffer());

// Reads which files are in a ZIP. Resolves to a Map from name to a function that gets that file as a Blob.
export async function readZip(blob) {
  const damaged = () => new Error(t('This is not a ZIP file, or it is damaged.'));
  const from = Math.max(0, blob.size - 65557);
  const tail = await bytesOf(blob, from, blob.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw damaged();
  const start = tail.getUint32(end + 16, true);
  const directory = await bytesOf(blob, start, start + tail.getUint32(end + 12, true));
  const files = new Map();
  const names = new Set();
  try {
    for (let i = 0, at = 0; i < tail.getUint16(end + 10, true); i++) {
      if (directory.getUint32(at, true) !== 0x02014b50) throw damaged();
      const method = directory.getUint16(at + 10, true);
      const packed = directory.getUint32(at + 20, true);
      const size = directory.getUint32(at + 24, true);
      const nameLength = directory.getUint16(at + 28, true);
      const header = directory.getUint32(at + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(directory.buffer, at + 46, nameLength)).replaceAll('\\', '/');
      at += 46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
      if (name.endsWith('/')) continue;
      // Programs differ in which of the two they show, so nobody could say what is in the file.
      const same = name.normalize('NFC').toLowerCase();
      if (names.has(same)) throw new Error(t`This ZIP file holds “${name}” twice, so it can’t be trusted.`);
      names.add(same);
      files.set(name, async () => {
        const local = await bytesOf(blob, header, header + 30);
        // The name stands in two places. Some programs go by this one.
        const own = new TextDecoder().decode(await blob.slice(header + 30, header + 30 + local.getUint16(26, true)).arrayBuffer()).replaceAll('\\', '/');
        if (own !== name) throw damaged();
        const data = header + 30 + local.getUint16(26, true) + local.getUint16(28, true);
        const content = blob.slice(data, data + packed);
        if (content.size !== packed) throw damaged();
        if (method === 0) return content;
        if (method !== 8 || size > LARGEST_TEXT) throw new Error(t`“${name}” is packed in a way Thoth can’t read.`);
        return unpack(content, size);
      });
    }
  } catch (error) {
    throw error instanceof RangeError ? damaged() : error;
  }
  return files;
}

async function unpack(content, size) {
  const reader = content.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let total = 0;
  for (let step = await reader.read(); !step.done; step = await reader.read()) {
    total += step.value.length;
    if (total > size) break; // The ZIP says something else than it holds.
    parts.push(step.value);
  }
  reader.cancel().catch(() => {});
  if (total !== size) throw new Error(t('This ZIP file is damaged.'));
  return new Blob(parts);
}
