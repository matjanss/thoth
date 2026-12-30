import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readText } from '../site/documents.js';
import { toMarkdown } from '../site/format.js';
import { dateText, minutesBlocks } from '../site/minutes.js';
import { cleanMeeting } from '../site/package.js';
import { isPicture, placeInMeeting, readTime, takenAt } from '../site/photos.js';
import { toDocx } from '../site/word.js';

// The start of a JPEG file with the time in its Exif data, in the order of bytes that `little` tells.
function camera(time, zone, little) {
  const view = new DataView(new ArrayBuffer(200));
  const text = (at, value) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt()));
  const entry = (at, tag, type, count, value) => {
    view.setUint16(at, tag, little);
    view.setUint16(at + 2, type, little);
    view.setUint32(at + 4, count, little);
    view.setUint32(at + 8, value, little);
  };
  view.setUint16(0, 0xffd8);
  view.setUint16(2, 0xffe0); // Another part comes first.
  view.setUint16(4, 4);
  view.setUint16(8, 0xffe1);
  view.setUint16(10, 180);
  text(12, 'Exif');
  text(18, little ? 'II' : 'MM');
  view.setUint16(20, 42, little);
  view.setUint32(22, 8, little);
  view.setUint16(26, 1, little);
  entry(28, 0x8769, 4, 1, 30);
  view.setUint16(48, zone ? 2 : 1, little);
  entry(50, 0x9003, 2, 20, 70);
  if (zone) entry(62, 0x9011, 2, 7, 100);
  text(88, time);
  text(118, zone ?? '');
  return view.buffer;
}

test('reads when a photo was taken, and places it in the recording', () => {
  assert.equal(takenAt(camera('2026:12:30 10:05:00', '+01:00', true)), Date.parse('2026-12-30T09:05:00Z'));
  assert.equal(takenAt(camera('2026:12:30 10:05:00', undefined, false)), new Date(2026, 11, 30, 10, 5).getTime());
  assert.equal(takenAt(camera('0000:00:00 00:00:00', undefined, true)), undefined);
  assert.equal(takenAt(new ArrayBuffer(0)), undefined);
  assert.equal(takenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 0]).buffer), undefined);
  const meeting = { at: 1000000, duration: 60 };
  assert.equal(placeInMeeting(1030000, meeting), 30);
  assert.equal(placeInMeeting(1061000, meeting), undefined);
  assert.equal(placeInMeeting(undefined, meeting), undefined);
  assert.equal(placeInMeeting(5, {}), undefined);
});

test('knows pictures, and reads times', () => {
  assert.deepEqual([{ name: 'a.HEIC' }, { name: 'x', type: 'image/webp' }, { name: 'a.svg', type: 'image/svg+xml' }, { name: 'a.pdf' }].map(isPicture), [true, true, false, false]);
  assert.deepEqual(['12:34', '1:02:03', '5', '', '1:75', 'x'].map(readTime), [754, 3723, 300, undefined, undefined, undefined]);
});

test('puts photos in the transcript, and takes them over from a file', () => {
  const segments = [{ start: 0, end: 5, text: 'One.' }, { start: 10, end: 12, text: 'Two.' }];
  const text = toMarkdown({ title: 'A', date: 'today', segments, names: {}, marks: [{ at: 11 }], photos: [{ at: 6, caption: 'The [plan]', file: 'photos/my plan (1).jpg' }, { caption: 'Later' }] });
  assert.match(text, /One\.\n\n\[00:00:06\] !\[The \\\[plan\\\]\]\(photos\/my%20plan%20\\\(1\\\)\.jpg\)\n\n\[00:00:10\] Two\.\n\n\[00:00:11\] \*Marked\*\n\n\*Photo: Later\*/);
  const { documents } = cleanMeeting({ format: 'thoth-meeting', version: 1, id: 'a', segments: [], documents: [
    { name: 'a.jpg', kind: 'photo', file: 'photos/a.jpg', added: 5, at: 3, caption: 'B' }, { name: 'a.html', kind: 'photo', file: 'photos/a.html', added: 5, at: 'x' },
  ] });
  assert.deepEqual(documents, [
    { name: 'a.jpg', kind: 'photo', use: false, file: 'photos/a.jpg', added: 5, at: 3, caption: 'B' }, { name: 'a.html', kind: 'document', use: false, file: 'photos/a.html', added: 5 },
  ]);
});

test('writes the date in the language of the minutes', () => {
  const start = new Date(2026, 11, 30, 10, 0).getTime();
  assert.equal(dateText(start, 5400, 'nl'), 'woensdag 30 december 2026, 10:00–11:30');
  assert.match(dateText(start, 0, 'en'), /^Wednesday,? 30 December 2026, 10:00$/);
});

test('makes a Word document that is well formed, with everything in it', async () => {
  const blocks = minutesBlocks({
    title: 'Budget <2027> & more\u0001', language: 'nl', date: 'maandag', people: 'Anna, Bram',
    summary: 'Kort.\n\n## Besluiten\n\n1. Eén\n   - binnen\n2. **Twee**\n\n| Actie | Wie |\n| --- | --- |\n| Bellen | Anna |',
    photos: [{ blob: new Blob(['x'], { type: 'image/png' }), at: 65, caption: 'Het "bord"', width: 4000, height: 3000 }],
    transcript: { segments: [{ start: 3, speaker: 0, text: 'Dag \ud800 allemaal' }], names: { 0: 'Anna' } },
  });
  assert.equal(blocks.filter(({ type }) => type === 'heading')[0].text[0].text, 'Samenvatting', 'a summary without a heading gets one');
  const docx = await toDocx(blocks, { title: 'Budget <2027>', language: 'nl-NL', page: 'Pagina' });
  const text = await readText(docx, 'a.docx');
  for (const part of ['Budget <2027> & more', 'Aanwezig', 'Besluiten', 'Twee', 'Bellen', '01:05 Het "bord"', 'Handtekening', 'Bijlage: transcript', 'Anna: Dag']) assert.ok(text.includes(part), `${part} in ${text}`);
  const path = join(mkdtempSync(join(tmpdir(), 'thoth-')), 'test.docx');
  writeFileSync(path, Buffer.from(await docx.arrayBuffer()));
  const script = `import sys, zipfile
from xml.dom import minidom
z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
for name in names:
    if name.endswith(('.xml', '.rels')): minidom.parseString(z.read(name))
for link in minidom.parseString(z.read('word/_rels/document.xml.rels')).getElementsByTagName('Relationship'): assert 'word/' + link.getAttribute('Target') in names
print('ok')`;
  assert.equal(execFileSync('python3', ['-c', script, path], { encoding: 'utf8' }).trim(), 'ok');
});
