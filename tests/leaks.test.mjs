import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hideEverywhere, passagesOf } from '../site/ask-all.js';
import { fileBase, quietBase } from '../site/format.js';
import { cleanOptions, cleanSettings, splitPlan } from '../site/home-settings.js';
import { CATEGORIES } from '../site/labels.js';
import { SPEECH } from '../site/models.js';
import { meetingFiles, readPackage, toShare } from '../site/package.js';
import { nameHider, namesLeft, withoutPeople } from '../site/privacy.js';
import { cleanItem } from '../site/shelf-items.js';
import { withItem, withoutItem } from '../site/summary-kinds.js';
import { makeZip } from '../site/zip.js';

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
  const files = await meetingFiles(meeting, { documents, signer: '' });
  assert.deepEqual(namesOf(files), ['documents/document.docx', 'documents/document (2).docx', 'documents/Plan.pdf', 'documents/document']);
  const facts = JSON.parse(await files.find(({ name }) => name === 'meeting.json').blob.text());
  assert.deepEqual(facts.documents.map(({ name }) => name), documents.map(({ name }) => name));
  // Outside a ZIP, every name has an ending that the browser says nothing about.
  const loose = await meetingFiles(meeting, { documents, signer: '', loose: true });
  for (const { name } of loose) assert.match(name, /\.(mp3|txt|md|json|pdf)$/);
  assert.deepEqual(namesOf(loose), ['documents/document.docx.txt', 'documents/document.docx (2).txt', 'documents/Plan.pdf', 'documents/document.txt']);
  // An encrypted copy has no names of documents at all.
  assert.doesNotMatch(namesOf(await meetingFiles(meeting, { documents, signer: '', loose: true, hidden: true })).join(), /Plan|Offer|Jan/);
});

test('passages of several meetings can go without names, and a person stays the same one', () => {
  const list = [
    { title: 'Talk with Annas team', names: { 0: 'Anna Visser' }, segments: [{ start: 0, end: 3, speaker: 0, text: 'We start on Monday then.' }], summary: { text: 'Anna starts the work on Monday.' } },
    { title: 'Next', names: { 0: 'Bo Li', 1: 'Anna Visser' }, segments: [{ start: 0, end: 3, speaker: 1, text: 'Mrs Visser asked Bo.' }] },
  ];
  assert.match(JSON.stringify(passagesOf(list[0])), /Anna/);
  const { hide, meeting } = hideEverywhere(list);
  const out = list.map((one) => [meeting(one).title, passagesOf(meeting(one))]);
  assert.doesNotMatch(JSON.stringify(out), /Anna|Visser|Bo\b|Li\b/);
  assert.equal(hide('What did Anna ask Bo?'), 'What did Person A ask Person B?');
  assert.match(JSON.stringify(out[1]), /Person A: Mrs Person A asked Person B/);
});

test('names are found however they are written', () => {
  const hide = nameHider([['Jan de Boer', 'Speaker 1'], ['Zoë', 'Speaker 2'], ['Bo Li', 'Speaker 3'], ['Will Mark', 'Speaker 4']], ['Anna']);
  for (const [text, shown] of [
    ['Jans voorstel, Jan’s plan, JAN, jan', 'Speaker 1’s voorstel, Speaker 1’s plan, Speaker 1, Speaker 1'],
    ['Zoe\u0308 en Zoe en ZOË', 'Speaker 2 en Speaker 2 en Speaker 2'],
    ['Bo zei het, De Boer ook, Jan  de\nBoer niet', 'Speaker 3 zei het, De Speaker 1 ook, Speaker 1 niet'],
    ['Jan-Willem en Anne-Jan', 'Speaker 1 en Speaker 1'],
    ['Annas plan', 'Person A’s plan'],
  ]) assert.equal(hide(text), shown);
  const plain = 'You will mark the boring january bottles: also lies, Lisa, Bosch, Janneke. De man at the bar.';
  assert.equal(hide(plain), plain);
  assert.deepEqual(namesLeft(['Dag Speaker 1, bel Karel Bos.', 'En Person A.', 'Person B: We gaan. Speaker 2: Good.']), ['Karel Bos']);
});

test('timed words lose the same names as the text', () => {
  const words = ['Zoe\u0308s', 'plan', 'van', 'Bo', 'Li.'].map((text, i) => ({ text, start: i, end: i + 1, speaker: 0 }));
  const [segment] = withoutPeople({ names: { 0: 'Zoë', 1: 'Bo Li' }, segments: [{ speaker: 0, start: 0, end: 5, text: 'Zoe\u0308s plan van Bo Li.', words }, { speaker: 1, start: 5, end: 6, text: 'Ja.' }] }).segments;
  assert.equal(segment.words.map(({ text }) => text).join(' '), segment.text);
  assert.equal(segment.text, 'Speaker 1’s plan van Speaker 2.');
});

test('the name of an opened file stays out of what someone else gets', () => {
  const meeting = { id: 'a', source: 'Dismissal Jan.m4a', seal: { list: '# File: Dismissal Jan.m4a\n', signature: 's', key: 'k' } };
  assert.deepEqual(toShare(meeting), { id: 'a', source: 'Meeting' });
  assert.equal(toShare({ source: 'Recording 30-12-2026 14.05' }).source, 'Recording 30-12-2026 14.05');
});

test('a signature covers everything that a program can show', async () => {
  const files = await meetingFiles({ id: 'a', title: 'T', segments: [{ start: 0, end: 1, text: 'No.' }], names: {} }, { signer: '' });
  const extra = { name: 'transcript.md', blob: new Blob(['Yes.']) };
  const checkOf = async (list) => (await readPackage(await makeZip(list))).map(({ check }) => [check.state, check.files]);
  // Without a browser there is no place for a key, and then nothing is signed.
  if (!files.some(({ name }) => name.endsWith('contents.sig'))) return;
  assert.deepEqual(await checkOf(files), [['same', []]]);
  assert.deepEqual(await checkOf([...files, { ...extra, name: 'signature/other.md' }]), [['changed', ['signature/other.md']]]);
});

test('a ZIP file that holds a name twice is refused', async () => {
  const file = (name) => ({ name, blob: new Blob([name]) });
  await assert.rejects(async () => readPackage(await makeZip([file('meeting.json'), file('a.txt'), file('A.txt')])), /twice/);
});

test('clean-up settings of a folder wait for the user, and a plan does what its name says', () => {
  const found = cleanOptions({ plan: 'custom', sound: '0', names: '0', all: '1', files: true, keepSaved: false, labels: false });
  const { options, plan } = splitPlan(found, { signer: 'Me' });
  assert.deepEqual(options, { plan: 'off', sound: '', names: '', all: '', files: false, keepSaved: true, labels: false });
  assert.deepEqual(plan, { plan: 'custom', sound: '0', names: '0', all: '1', files: true, keepSaved: false });
  assert.equal(splitPlan(found, plan).plan, undefined);
  assert.equal(splitPlan(cleanOptions({ plan: 'off', all: '1' })).plan, undefined);
  assert.deepEqual(cleanOptions({ plan: 'custom', all: '0.0001' }), { plan: 'custom', sound: '', names: '', all: '' });
});

test('what has the wrong form in a folder does no harm, and the rest stays', () => {
  assert.deepEqual(cleanItem('meetings', { id: 'a', title: { x: 1 }, names: null, tags: 'x', people: 7, created: 3, recording: null, somethingNew: [1] }), { id: 'a', source: 'Meeting', created: 3, changed: 0, recording: null, somethingNew: [1] });
  const text = { id: 'a', segments: [{ start: 0, end: 1, text: 'Hi', speaker: 0, language: 'en', words: [{ text: 'Hi', start: 0, end: 1 }] }], summary: { text: 's', by: 'm' }, answers: [{ question: 'q', text: 'a' }] };
  assert.deepEqual(cleanItem('texts', text), text);
  assert.deepEqual(cleanItem('texts', { id: 'a', segments: [null, { text: 'Hi' }] }).segments, [{ text: 'Hi', start: 0, end: 0 }]);
});

test('settings from a folder: only what has the right form, and no signers', () => {
  assert.deepEqual(cleanOptions({ trusted: { AAAA: 'Boss' }, plan: 3, categories: ['x'], kinds: [{ id: 'a' }], builtIn: { kinds: { notes: { text: {} } } }, other: 1, files: false }), { files: false });
  assert.deepEqual(cleanSettings({ speech: 'nano', live: true, own: { a: 1 }, words: null }), { speech: 'nano', live: true });
  const item = { id: 'mine', name: 'Mine', task: 'Do it', text: 'All', headings: false, times: false, levels: { short: 'Less' } };
  let good = { plan: 'off', categories: CATEGORIES, ...withItem('kinds', { kinds: [] }, item) };
  good = { ...good, ...withItem('kinds', good, { id: 'notes', name: 'Other name' }) };
  good = { ...good, ...withoutItem('kinds', good, 'actions') };
  assert.deepEqual(cleanOptions(good), { ...good, sound: '', names: '', all: '' });
});

test('the page and the workers have a rule for the network', () => {
  const read = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
  const [, rule] = /Content-Security-Policy" content="([^"]+)"/.exec(read('index.html'));
  assert.doesNotMatch(rule, /https?:/); // Only the workers download models.
  assert.match(read('sw.js'), /worker\|writer\|mp3-worker/);
  const workers = ['app.js', 'mp3.js'].flatMap((name) => [...read(name).matchAll(/startWorker\('\.\/([\w-]+)\.js'/g)].map((match) => match[1]));
  assert.deepEqual(workers.sort(), ['mp3-worker', 'worker', 'writer']); // A new worker needs a rule in sw.js too.
});

test('only model files that Thoth knows can be asked for, and nothing goes along', async () => {
  const sent = [];
  Object.assign(globalThis, { self: globalThis, location: new URL('https://thoth.test/'), postMessage: () => {} });
  globalThis.fetch = async (address, options) => sent.push([address, options]);
  const { allowDownloads, NoPermission } = await import('../site/net.js');
  const good = `https://huggingface.co/${SPEECH.nano.repo}/resolve/${SPEECH.nano.revision}/onnx/model.onnx_data`;
  await assert.rejects(fetch(good), NoPermission);
  allowDownloads(true);
  await fetch(good, { headers: { Range: 'bytes=0-9', Authorization: 'x' } });
  assert.deepEqual([sent[0][0], sent[0][1].headers, sent[0][1].credentials], [good, { Range: 'bytes=0-9' }, 'omit']);
  for (const [address, options] of [[good, { method: 'POST', body: 'x' }], [`${good}?x=secret`], ['https://huggingface.co/api/x'], [good.replace(SPEECH.nano.revision, 'main')], ['https://evil.test/'], [`${good}/../../../../../x`]]) await assert.rejects(fetch(address, options), NoPermission);
  assert.equal(sent.length, 1);
});
