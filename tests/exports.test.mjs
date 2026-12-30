import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readText } from '../site/documents.js';
import { summaryBlocks, summarySheets, transcriptBlocks, transcriptSheets } from '../site/exports.js';
import { toMm, toOpml } from '../site/map-files.js';
import { mapPoints } from '../site/mindmap.js';
import { minutesBlocks } from '../site/minutes.js';
import { toOds, toOdt } from '../site/opendocument.js';

// To check the files with other programs, give a folder in KEEP.
const folder = process.env.KEEP ?? mkdtempSync(join(tmpdir(), 'thoth-'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const photo = (more) => ({ blob: new Blob([PNG], { type: 'image/png' }), width: 4000, height: 3000, ...more });

// Reads an OpenDocument file with Python: the first file, whether all XML is well formed, and whether the list of contents fits.
async function inspect(blob, name) {
  const path = join(folder, name);
  writeFileSync(path, Buffer.from(await blob.arrayBuffer()));
  const script = `import sys, zipfile
from xml.dom import minidom
z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
assert names[0] == 'mimetype' and z.infolist()[0].compress_type == 0 and not z.infolist()[0].extra
for name in names:
    if name.endswith('.xml'): minidom.parseString(z.read(name))
listed = [e.getAttribute('manifest:full-path') for e in minidom.parseString(z.read('META-INF/manifest.xml')).getElementsByTagName('manifest:file-entry')]
assert sorted(listed) == sorted(['/'] + [n for n in names if n not in ('mimetype', 'META-INF/manifest.xml')]), listed
print(z.read('mimetype').decode())
print(z.read('content.xml').decode())`;
  const [type, ...content] = execFileSync('python3', ['-c', script, path], { encoding: 'utf8' }).split('\n');
  assert.equal(type, blob.type);
  return content.join('\n');
}

const summary = `Kort.

## Besluiten

3. Drie
   - binnen
4. **Vier**

- Punt

## Actiepunten

| Actie | Wie |
| --- | --- |
| =Bellen()  | Anna & <Bram> |
| Mailen |

**Vandaag:**

| Wie | Wat |
| --- | --- |
| Anna | Rust |`;
const meeting = {
  segments: [{ start: 3, end: 7.9, speaker: 0, text: 'Dag \ud800 allemaal\u0001 <b>' }, { start: 3700, end: 3702, speaker: 1, text: '=1+1' }],
  names: { 0: 'Anna' }, marks: [{ at: 5, note: 'Let op' }], offRecord: [{ start: 100, end: 160 }],
};

test('minutes become an OpenDocument text', async () => {
  const blocks = minutesBlocks({ title: 'Budget <2027> & "more"', language: 'nl', date: 'maandag', people: 'Anna, Bram', summary, photos: [photo({ at: 65, caption: 'Het "bord"' }), photo({ caption: '' })], transcript: meeting });
  const file = await toOdt(blocks, { title: 'Budget <2027>', language: 'nl-NL', page: 'Pagina' });
  const xml = await inspect(file, 'minutes.odt');
  assert.match(xml, /<text:list-item text:start-value="3">.*?Drie.*?<text:list>.*?binnen/);
  assert.match(xml, /text:style-name="NewPage1"[^>]*>Bijlage: transcript/);
  assert.match(xml, /01:05 <text:s text:c="1"\/>Het/);
  const text = await readText(file, 'a.odt');
  for (const part of ['Budget <2027> & "more"', 'Aanwezig', 'Vier', 'Anna & <Bram>', 'Handtekening', 'Anna: Dag']) assert.ok(text.includes(part), `${part} in ${text}`);
});

test('a transcript as text has the moments and photos at their time', async () => {
  const blocks = transcriptBlocks(meeting, { title: 'A', date: 'maandag', language: 'nl', photos: [photo({ caption: 'Later' }), photo({ at: 6, caption: 'Bord' })] });
  const file = await toOdt(blocks, { title: 'A', language: 'nl-NL', page: 'Pagina' });
  await inspect(file, 'transcript.odt');
  assert.match(await readText(file, 'a.odt'), /Sprekers\nAnna, Speaker 2\nTranscript\n00:03 Anna: Dag.*\n00:05 Marked: Let op\n+00:06 Bord\n01:40 Off the record, 1 min\n01:01:40 Speaker 2: =1\+1\n+Later/s);
});

test('a transcript as a spreadsheet has times to calculate with, and no formulas', async () => {
  const file = await toOds(transcriptSheets(meeting, { language: 'en' }), { title: 'A' });
  const xml = await inspect(file, 'transcript.ods');
  assert.match(xml, /office:time-value="PT01H01M40S"><text:p>01:01:40/);
  assert.match(xml, /office:value-type="string"><text:p>=1\+1</);
  assert.doesNotMatch(xml, /table:formula/);
  assert.match(xml, /\.D5"/, 'the filter covers all four rows');
  const [{ rows }] = transcriptSheets({ segments: [{ start: 0, end: 1, text: 'x' }] }, { language: 'nl' });
  assert.deepEqual(rows[0], ['Begin', 'Einde', 'Transcript'], 'no column for speakers without speakers');
});

test('the tables of a summary each become a sheet', async () => {
  const sheets = summarySheets(summary);
  assert.deepEqual(sheets.map(({ name }) => name), ['Actiepunten', 'Vandaag']);
  assert.deepEqual(sheets[0].rows, [['Actie', 'Wie'], ['=Bellen()', 'Anna & <Bram>'], ['Mailen', '']]);
  const odd = { ...sheets[0], name: "'Who/what: [now]? it's a very long name for a sheet" };
  const xml = await inspect(await toOds([...sheets, odd, odd, { ...odd, name: '' }], { title: 'A', language: 'nl-NL' }), 'tables.ods');
  const names = [...xml.matchAll(/<table:table table:name="([^"]*)"/g)].map(([, name]) => name);
  assert.equal(new Set(names).size, 5);
  assert.ok(names.every((name) => name && name.length <= 31 && !/[[\]*?:/\\]/.test(name)), names.join(' | '));
  assert.deepEqual(summarySheets('## A\n\n- x'), []);
  await inspect(await toOdt(summaryBlocks(summary, { title: 'S', date: '', language: 'en' }), { title: 'S' }), 'summary.odt');
});

test('a mind map goes to Freeplane and to outliners', () => {
  const points = mapPoints('## Één\n\n- "a" & <b>\n  - 😀\n\n## Two\n\n- c');
  const read = (name, text, tag, field) => {
    const path = join(folder, name);
    writeFileSync(path, text);
    const script = `import sys, json
from xml.dom import minidom
def tree(node): return [node.getAttribute('${field}'), [tree(c) for c in node.childNodes if c.nodeName == '${tag}']]
print(json.dumps([tree(n) for n in minidom.parse(sys.argv[1]).getElementsByTagName('${tag}')[:1]][0]))`;
    return JSON.parse(execFileSync('python3', ['-c', script, path], { encoding: 'utf8' }));
  };
  const expected = ['T "x"\n', [['Één', [['"a" & <b>', [['😀', []]]]]], ['Two', [['c', []]]]]];
  assert.deepEqual(read('map.mm', toMm(expected[0], points), 'node', 'TEXT'), expected);
  assert.deepEqual(read('map.opml', toOpml(expected[0], points), 'outline', 'text'), expected);
});

test('reads OpenDocument presentations and spreadsheets that are added to a meeting', async () => {
  const file = await toOds([{ name: 'A', widths: [3, 3], rows: [['Naam', 'Prijs'], ['Appel', '2']] }], { title: 'A' });
  assert.equal(await readText(file, 'a.ods'), 'Naam\nPrijs\nAppel\n2');
});
