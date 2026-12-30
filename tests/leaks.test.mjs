import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { nameless, passagesOf } from '../site/ask-all.js';
import { fileBase, quietBase } from '../site/format.js';
import { cleanOptions, cleanSettings } from '../site/home-settings.js';
import { CATEGORIES } from '../site/labels.js';
import { meetingFiles, toShare } from '../site/package.js';
import { withItem, withoutItem } from '../site/summary-kinds.js';

const at = new Date(2026, 11, 30, 14, 5).getTime();

test('a quiet file name says only when it was', () => {
  assert.equal(quietBase(at), 'Thoth 2026-12-30 14.05');
  assert.equal(fileBase('Budget: Anna', at), '2026-12-30 14.05 Budget- Anna');
});

test('what someone else gets has nothing of the user’s own', () => {
  const own = { notes: 'x', noted: [], marks: [], answers: [], original: [], previous: {}, parked: [], ticked: [], agenda: 'x', tags: [], category: 'x', follows: 'x', fun: {}, keep: true, somethingNew: 'x' };
  const shared = toShare({ id: 'a', title: 'T', segments: [], names: {}, summary: { text: 's' }, ...own });
  assert.deepEqual(shared, { id: 'a', title: 'T', segments: [], names: {}, summary: { text: 's' } });
});

test('documents in a ZIP get a plain name, and keep their own in the facts', async () => {
  const meeting = { id: 'a', title: 'T', segments: [], names: {} };
  const documents = ['Dismissal Jan.docx', 'Offer Anna.DOCX', 'Plan.pdf', 'Merger'].map((name) => ({ name, kind: 'other', blob: new Blob([name]) }));
  const namesOf = (files) => files.map(({ name }) => name).filter((name) => name.startsWith('documents/'));
  const files = await meetingFiles(meeting, { documents, signer: '', plain: true });
  assert.deepEqual(namesOf(files), ['documents/document.docx', 'documents/document (2).docx', 'documents/Plan.pdf', 'documents/document']);
  const facts = JSON.parse(await files.find(({ name }) => name === 'meeting.json').blob.text());
  assert.deepEqual(facts.documents.map(({ name }) => name), documents.map(({ name }) => name));
  assert.deepEqual(namesOf(await meetingFiles(meeting, { documents, signer: '' })), documents.map(({ name }) => `documents/${name}`));
});

test('passages of a meeting can go without the names of its speakers', () => {
  const meeting = { names: { 0: 'Anna Visser' }, segments: [{ start: 0, end: 3, speaker: 0, text: 'We start on Monday then.' }], summary: { text: 'Anna starts the work on Monday.' } };
  assert.match(JSON.stringify(passagesOf(meeting)), /Anna/);
  assert.doesNotMatch(JSON.stringify(passagesOf(nameless(meeting))), /Anna|Visser/);
  assert.match(JSON.stringify(passagesOf(nameless(meeting))), /Speaker 1/);
});

test('settings from a folder: only what has the right form, and no signers', () => {
  assert.deepEqual(cleanOptions({ trusted: { AAAA: 'Boss' }, plan: 3, categories: ['x'], kinds: [{ id: 'a' }], builtIn: { kinds: { notes: { text: {} } } }, other: 1, files: false }), { files: false });
  assert.deepEqual(cleanSettings({ speech: 'nano', live: true, own: { a: 1 }, words: null }), { speech: 'nano', live: true });
  const item = { id: 'mine', name: 'Mine', task: 'Do it', text: 'All', headings: false, times: false, levels: { short: 'Less' } };
  let good = { plan: 'off', categories: CATEGORIES, titles: true, ...withItem('kinds', { kinds: [] }, item) };
  good = { ...good, ...withItem('kinds', good, { id: 'notes', name: 'Other name' }) };
  good = { ...good, ...withoutItem('kinds', good, 'actions') };
  assert.deepEqual(cleanOptions(good), good);
});

test('the page and the workers have a rule for the network', () => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  const [, rule] = /Content-Security-Policy" content="([^"]+)"/.exec(read('index.html'));
  assert.doesNotMatch(rule, /https?:/); // Only the workers download models.
  assert.match(read('sw.js'), /worker\|writer\|mp3-worker/);
  const workers = ['app.js', 'mp3.js'].flatMap((name) => [...read(name).matchAll(/new Worker\('\.\/([\w-]+)\.js'/g)].map((match) => match[1]));
  assert.deepEqual(workers.sort(), ['mp3-worker', 'worker', 'writer']); // A new worker needs a rule in sw.js too.
});
