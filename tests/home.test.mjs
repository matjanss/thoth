import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enter, folderOf, modelPath, modelUrl, openShelves } from '../site/home.js';
import * as vault from '../site/vault.js';
import { makeFolder, missing, names } from './memory-folder.mjs';

test('an item comes back as it was stored', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  await shelves.put('recordings', { id: 'r1', blob: new Blob(['sound'], { type: 'audio/mpeg' }), peaks: Float32Array.of(0, 0.5, 1), seconds: 3 });
  const item = await shelves.get('recordings', 'r1');
  assert.equal(await item.blob.text(), 'sound');
  assert.equal(item.blob.type, 'audio/mpeg');
  assert.deepEqual(item.peaks, [0, 0.5, 1]);
  assert.deepEqual(names(root), ['recordings/r1.json', 'recordings/r1.mp3']);
  assert.equal(await shelves.get('recordings', 'r2'), undefined);
});

test('documents are found by their meeting and removed by their own id', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  for (const [id, meeting, name] of [['a', 'm1', 'plan.docx'], ['b', 'm1', 'photo.JPG'], ['c', 'm2', 'run.exe']]) {
    await shelves.put('documents', { id, meeting, name, blob: new Blob([id]), ...(id === 'b' && { original: new Blob(['large']) }) });
  }
  assert.deepEqual(names(root), ['m1.a.docx.txt', 'm1.a.json', 'm1.b-original.jpg', 'm1.b.jpg', 'm1.b.json', 'm2.c.json', 'm2.c.txt'].map((name) => `documents/${name}`));
  assert.deepEqual((await shelves.all('documents', 'm1')).map(({ id }) => id), ['a', 'b']);
  await shelves.remove('documents', ['b']);
  assert.deepEqual((await shelves.all('documents')).map(({ id }) => id), ['a', 'c']);
  assert.equal(names(root).length, 4);
});

test('only endings that Chrome does not report to Google are used', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  for (const [i, name] of ['a.docx', 'b.zip', 'c', 'd.odt', 'e.html', 'f.pdf', 'g.svg', 'h.md'].entries()) await shelves.put('documents', { id: `d${i}`, meeting: 'm', name, blob: new Blob(['x']) });
  for (const name of names(root)) assert.match(name, /\.(json|mp3|pdf|txt|md|csv|jpe?g|png|webp|gif)$/);
  for (const file of ['config.json', 'onnx/model.onnx', 'onnx/model.onnx_data', 'chat_template.jinja', 'tokenizer.json?part=0']) assert.match(modelPath(`https://huggingface.co/a/b/resolve/main/${file}`).at(-1), /\.(json|txt)$/);
});

test('a strange id can not leave its folder', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  await shelves.put('texts', { id: '../../x y', segments: [] });
  assert.deepEqual(names(root), ['texts/%2e%2e%2f%2e%2e%2fx%20y.json']);
  assert.equal((await shelves.get('texts', '../../x y')).id, '../../x y');
});

test('damaged files and second copies are named and skipped', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  for (const id of ['m1', 'm2', 'm3']) await shelves.put('meetings', { id });
  const at = root.children.get('meetings');
  at.children.get('m2.json').set('{"id": "m');
  (await at.getFileHandle('m1-LAPTOP.json', { create: true })).set('{"id": "m1"}');
  assert.deepEqual((await shelves.all('meetings')).map(({ id }) => id), ['m1', 'm3']);
  assert.deepEqual(shelves.damaged.sort(), ['meetings/m1-LAPTOP.json', 'meetings/m2.json']);
});

test('the last of several changes at once wins', async () => {
  const shelves = openShelves(makeFolder());
  await Promise.all([1, 2, 3, 4].map((changed) => shelves.put('meetings', { id: 'm', changed })));
  assert.equal((await shelves.get('meetings', 'm')).changed, 4);
});

test('a folder that is gone is not the same as a missing item', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  root.getDirectoryHandle = async (name) => missing(name);
  root.keys = () => missing('all of it');
  await assert.rejects(shelves.get('meetings', 'm'), { name: 'NotFoundError' });
  await assert.rejects(shelves.all('meetings'), { name: 'NotFoundError' });
});

test('the address of a model file can be read back from its path', () => {
  const base = 'https://huggingface.co/onnx-community/some.model-2.0/resolve';
  for (const url of [`${base}/main/config.json`, `${base}/main/config.json?__transformersjs_cache_version=1`, `${base}/0a1b/onnx/model_q4.onnx_data?part=12`, `${base}/main/vocab.txt`]) assert.equal(modelUrl(modelPath(url)), url);
  for (const url of ['https://huggingface.co/a/b/resolve/main/../../x', 'https://example.org/a/b/resolve/main/x', `${base}/main/`]) assert.equal(modelPath(url), undefined);
});

test('a chosen folder reads like one of the browser', async () => {
  const file = (webkitRelativePath, content) => Object.assign(new Blob([content]), { webkitRelativePath });
  const top = folderOf([file('Old/Thoth data/meetings/m1.json', '{"id":"m1"}'), file('Old/Thoth data/settings.json', '{"at":1}'), file('Old/other.txt', '')]);
  const shelves = openShelves(await (await top.getDirectoryHandle('Old')).getDirectoryHandle('Thoth data'));
  assert.deepEqual(await shelves.all('meetings'), [{ id: 'm1', source: 'Meeting', created: 0, changed: 0 }]);
  assert.deepEqual(await shelves.all('documents'), []);
  assert.deepEqual(await shelves.readSettings(), { at: 1 });
});

test('with encryption, a folder holds nothing readable, and what was there is matched', async () => {
  const root = makeFolder();
  const shelves = openShelves(root);
  const document = { id: 'a', meeting: 'm', name: 'Dismissal Jan.docx', kind: 'document', blob: new Blob(['secret text']) };
  await shelves.put('documents', document);
  vault.useKeys(await vault.makeKeys());
  try {
    assert.equal((await shelves.unmatched('documents')).length, 1);
    await shelves.put('documents', document);
    assert.deepEqual(await shelves.unmatched('documents'), []);
    for (const name of names(root)) assert.match(name, /\.age\.txt$/);
    for (const file of root.children.get('documents').children.values()) assert.doesNotMatch(await (await file.getFile()).text(), /secret|Dismissal/);
    const [back] = await shelves.all('documents', 'm');
    assert.deepEqual([back.name, await back.blob.text()], ['Dismissal Jan.docx', 'secret text']);
  } finally {
    vault.stopSealing();
  }
});

test('a folder from before 2027 stays in use, and a new one has no space in its name', async () => {
  const before = makeFolder();
  await before.getDirectoryHandle('Thoth data', { create: true });
  await (await enter(before, true)).put('meetings', { id: 'm' });
  assert.deepEqual(names(before), ['Thoth data/meetings/m.json']);
  const fresh = makeFolder();
  await assert.rejects(enter(fresh), { name: 'NotFoundError' });
  await (await enter(fresh, true)).put('meetings', { id: 'm' });
  assert.deepEqual(names(fresh), ['Thoth-data/meetings/m.json']);
});
