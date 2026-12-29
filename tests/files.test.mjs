import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { checksums } from '../site/hash.js';
import { isLocked, lock, unlock } from '../site/lock.js';
import { fromDer, toDer } from '../site/seal.js';
import { makeZip, readZip } from '../site/zip.js';

test('the SHA-256 is the same as that of Node, whatever the length', async () => {
  for (const size of [0, 1, 55, 56, 63, 64, 65, 119, 120, 4096, 4 * 1024 * 1024 + 77]) {
    const bytes = randomBytes(size);
    assert.equal((await checksums(new Blob([bytes]))).sha256, createHash('sha256').update(bytes).digest('hex'), `${size} bytes`);
  }
});

test('other programs can read the ZIP, and Thoth reads it back', async () => {
  const sound = randomBytes(5000);
  const zip = await makeZip([
    { name: 'Overleg é/transcript.md', blob: new Blob(['Hoi']) },
    { name: 'Overleg é/recording.mp3', blob: new Blob([sound]) },
  ]);
  const files = await readZip(zip);
  assert.deepEqual([...files.keys()], ['Overleg é/transcript.md', 'Overleg é/recording.mp3']);
  assert.deepEqual(Buffer.from(await (await files.get('Overleg é/recording.mp3')()).arrayBuffer()), sound);
  const path = join(mkdtempSync(join(tmpdir(), 'thoth-')), 'test.zip');
  writeFileSync(path, Buffer.from(await zip.arrayBuffer()));
  const script = 'import sys, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(z.read("Overleg é/transcript.md").decode())';
  assert.equal(execFileSync('python3', ['-c', script, path], { encoding: 'utf8' }).trim(), 'Hoi');
});

test('reads a ZIP that another program compressed, and refuses what is no ZIP', async () => {
  const text = 'agenda '.repeat(500);
  const packed = deflateRawSync(text);
  const zip = new Uint8Array(await (await makeZip([{ name: 'a.txt', blob: new Blob([packed]) }])).arrayBuffer());
  const view = new DataView(zip.buffer);
  const directory = 30 + 5 + packed.length;
  view.setUint16(directory + 10, 8, true);
  view.setUint32(directory + 24, text.length, true);
  assert.equal(await (await (await readZip(new Blob([zip]))).get('a.txt')()).text(), text);
  await assert.rejects(readZip(new Blob(['not a zip'])), /damaged/);
  view.setUint32(directory + 24, 10, true); // Says that it is smaller than it is.
  await assert.rejects(async () => (await readZip(new Blob([zip]))).get('a.txt')(), /damaged/);
});

test('a locked file opens only with its password and only unchanged', async () => {
  const content = randomBytes(9 * 1024 * 1024);
  const locked = await lock(new Blob([content]), 'een lang wachtwoord');
  assert.equal(await isLocked(locked), true);
  assert.equal(await isLocked(new Blob(['PK'])), false);
  assert.deepEqual(Buffer.from(await (await unlock(locked, 'een lang wachtwoord')).arrayBuffer()), content);
  assert.equal(await unlock(locked, 'een ander wachtwoord'), undefined);
  const piece = 4 * 1024 * 1024 + 16;
  assert.equal(await unlock(locked.slice(0, 33 + 2 * piece), 'een lang wachtwoord'), undefined, 'the end is missing');
  const bytes = new Uint8Array(await locked.arrayBuffer());
  bytes[piece + 100] ^= 1;
  assert.equal(await unlock(new Blob([bytes]), 'een lang wachtwoord'), undefined);
});

test('signatures survive the other notation', () => {
  for (let i = 0; i < 200; i++) {
    const raw = new Uint8Array(randomBytes(64));
    if (i % 3 === 0) raw[0] = raw[1] = 0;
    if (i % 5 === 0) raw[32] = 0;
    assert.deepEqual(fromDer(toDer(raw)), raw);
  }
});
