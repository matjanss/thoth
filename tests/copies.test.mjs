import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWhole, listCopies, matchCopies, readCopy, removeCopy, writeCopy } from '../site/copies.js';
import { meetingFiles, readPackage } from '../site/package.js';
import * as vault from '../site/vault.js';
import { makeFolder, names } from './memory-folder.mjs';

const meeting = { id: 'a', title: 'Budget', segments: [{ start: 0, end: 1, text: 'Hello', speaker: 0 }], names: { 0: 'Anna' }, summary: { text: 'All fine' } };
const documents = [{ name: 'Plan.pdf', kind: 'document', blob: new Blob(['plan']) }];
const files = (changes = {}) => meetingFiles({ ...meeting, ...changes }, { documents: changes.documents ?? documents, signer: '', loose: true });
const NAME = 'Thoth-2027-01-02-10.00';
const at = (folder) => folder.children.get(NAME);

test('a copy is a folder of plain files that can be read back', async () => {
  const folder = makeFolder();
  await writeCopy(folder, NAME, await files());
  assert.ok(['transcript.md', 'summary.md', 'meeting.json', 'documents/Plan.pdf'].every((name) => names(folder).includes(`${NAME}/${name}`)));
  assert.equal((await listCopies(folder)).length, 1);
  assert.match(JSON.stringify(await readPackage(await (await readCopy(folder, NAME)).open())), /Budget/);
  assert.equal(await isWhole(folder, { saved: { name: NAME }, documents }), true);
  assert.equal(await isWhole(folder, { saved: { name: NAME }, documents, recording: 'r' }), false, 'the sound is not there');
});

test('a changed meeting takes its old files along, and never those of the user', async () => {
  const folder = makeFolder();
  await writeCopy(folder, NAME, await files());
  (await at(folder).getFileHandle('my own.txt', { create: true })).set('mine');
  await writeCopy(folder, NAME, await files({ documents: [], summary: undefined }));
  assert.ok(!names(folder).some((name) => /Plan|summary/.test(name)));
  assert.ok(names(folder).includes(`${NAME}/my own.txt`));
});

test('copies are encrypted, and decrypted again', async () => {
  const folder = makeFolder();
  await writeCopy(folder, NAME, await files());
  const before = names(folder);
  vault.useKeys(await vault.makeKeys());
  try {
    await matchCopies(folder);
    assert.deepEqual(names(folder), before.map((name) => `${name}.age.txt`));
    assert.equal(await matchCopies(folder), 0, 'nothing is left to do');
    assert.match(JSON.stringify(await readPackage(await (await readCopy(folder, NAME)).open())), /Budget/);
  } finally {
    vault.stopSealing();
  }
  await matchCopies(folder);
  assert.deepEqual(names(folder), before);
  await removeCopy(folder, NAME);
  assert.deepEqual(names(folder), []);
});
