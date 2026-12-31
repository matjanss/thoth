import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as vault from '../site/vault.js';

const item = { id: 'r', tab: 't', blob: new Blob(['sound'], { type: 'audio/mpeg' }), peaks: Float32Array.of(0, 0.5), seconds: 3, name: 'Dismissal Jan' };

test('an item can be opened with the own key and with the recovery key, and with no other', async () => {
  assert.equal(await vault.sealItem(item), item, 'nothing happens while it is off');
  const keys = await vault.makeKeys();
  vault.useKeys(keys);
  const sealed = await vault.sealItem(item);
  assert.deepEqual(Object.keys(sealed).sort(), ['blob', 'id', 'sealed', 'tab']);
  assert.ok(await vault.isSealed(sealed.blob));
  for (const part of [sealed.blob, sealed.sealed]) assert.doesNotMatch(await part.text(), /sound|Dismissal|seconds/);
  const back = await vault.openItem(sealed);
  assert.equal(await back.blob.text(), 'sound');
  assert.equal(back.blob.type, 'audio/mpeg');
  assert.deepEqual({ ...back, blob: 0 }, { ...item, blob: 0, peaks: [0, 0.5] });
  assert.equal(await (await vault.unseal(sealed.blob, '', [keys.recovery])).text(), 'sound');
  const other = await vault.makeKeys();
  assert.equal(await vault.opens(sealed.blob, [other.identity, other.recovery]), false);
  await assert.rejects(vault.unseal(sealed.blob.slice(0, sealed.blob.size - 1)), vault.SealError);
});

test('the password and the recovery key both give the same keys back', async () => {
  const keys = await vault.makeKeys();
  const locked = await vault.lockKeys(keys, 'wachtwoord é');
  assert.ok(vault.isKeyFile(locked.key) && vault.isKeyFile(locked.recovery));
  assert.ok(!JSON.stringify(locked).includes(keys.recovery));
  const { recovery, ...own } = keys;
  assert.deepEqual(await vault.openKey(locked.key, 'wachtwoord e\u0301'), own, 'however the é is written');
  assert.equal(await vault.openKey(locked.key, 'wrong password'), undefined);
  const typed = await vault.readRecovery(vault.recoveryFile(keys));
  assert.equal(typed, recovery);
  assert.equal(await vault.readRecovery(` ${recovery.toLowerCase().replace(/(.{10})/g, '$1 ')}`), recovery);
  assert.equal(await vault.readRecovery(`${recovery.slice(0, -1)}${recovery.endsWith('Q') ? 'P' : 'Q'}`), undefined, 'a typing mistake');
  assert.deepEqual(await vault.openWithRecovery(locked.recovery, typed), own);
  assert.equal(await vault.openWithRecovery(locked.recovery, keys.identity), undefined);
});
