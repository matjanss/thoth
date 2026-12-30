import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDev } from '../site/edition.js';

test('only the dev folder is the dev version', () => {
  assert.equal(isDev('https://matjanss.github.io/thoth/dev/edition.js'), true);
  assert.equal(isDev('https://matjanss.github.io/thoth/edition.js'), false);
  assert.equal(isDev('http://localhost:8080/edition.js'), false);
});

test('storage is only reached through the files that keep dev and stable apart', () => {
  const site = new URL('../site/', import.meta.url);
  const users = readdirSync(site)
    .filter((file) => file.endsWith('.js'))
    .filter((file) => /\b(localStorage|sessionStorage|indexedDB|caches|getDirectory|cookie)\b/.test(readFileSync(new URL(file, site), 'utf8')));
  assert.deepEqual(users.sort(), ['i18n.js', 'model-files.js', 'recordings.js', 'store.js', 'sw.js']);
});
