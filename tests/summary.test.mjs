import test from 'node:test';
import assert from 'node:assert/strict';
import { DETAILS, STYLES, summaryRequest } from '../site/summary.js';

const transcript = {
  source: 'Anna de Vries.m4a',
  date: 'today',
  names: { 0: 'Anna', 1: 'Bram', 2: 'Anna' },
  segments: [
    { start: 0, text: 'Hoi Bram, zullen we beginnen?', speaker: 0, language: 'nl' },
    { start: 5, text: 'Ja.', speaker: 1, language: 'nl' },
    { start: 9, text: 'Mooi.', speaker: 2, language: 'nl' },
  ],
};
const options = { style: 'notes', detail: 'normal', language: '', times: true, hideNames: false, own: '' };

test('every style and level of detail gives its own complete request', () => {
  const requests = new Set();
  for (const style of Object.keys(STYLES)) {
    for (const detail of Object.keys(DETAILS)) {
      const request = summaryRequest(transcript, { ...options, style, detail });
      assert.doesNotMatch(request, /undefined/);
      assert.match(request, /Write in Dutch/);
      assert.match(request, /\[00:00:05\] \*\*Bram:\*\* Ja\./);
      requests.add(request);
    }
  }
  assert.equal(requests.size, 15);
});

test('language, times and own instructions', () => {
  const request = summaryRequest(transcript, { ...options, language: 'en', times: false, own: ' Budget first. ' });
  assert.match(request, /Write everything in English/);
  assert.match(request, /Leave out the times/);
  assert.ok(request.indexOf('\nBudget first.\n') < request.indexOf('# Transcript'));
  assert.doesNotMatch(summaryRequest(transcript, options), /The user also asks/);
  assert.match(summaryRequest(transcript, { ...options, style: 'email' }), /Leave out the times/);
});

test('hidden names leave only what was said aloud', () => {
  const request = summaryRequest(transcript, { ...options, hideNames: true });
  assert.doesNotMatch(request, /Anna|Vries|\*\*Bram/);
  assert.match(request, /Hoi Bram/);
  assert.match(request, /Speakers: Speaker 1, Speaker 2\n/);
  assert.match(request, /\*\*Speaker 1:\*\* Mooi/);
  assert.equal(transcript.segments[2].speaker, 2);
});
