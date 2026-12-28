import test from 'node:test';
import assert from 'node:assert/strict';
import { timestamp, toMarkdown } from '../site/format.js';

test('timestamp', () => {
  assert.equal(timestamp(0), '00:00:00');
  assert.equal(timestamp(3725.9), '01:02:05');
});

test('markdown export', () => {
  const out = toMarkdown([{ start: 35, text: 'Hallo.' }], { source: 'a.m4a', date: 'today' });
  assert.match(out, /- Source: a\.m4a/);
  assert.match(out, /\[00:00:35\] Hallo\./);
});
