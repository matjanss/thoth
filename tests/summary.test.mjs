import test from 'node:test';
import assert from 'node:assert/strict';
import { briefly, DETAILS, STYLES, summaryRequest, wordsOf } from '../site/summary.js';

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
  assert.equal(requests.size, 33);
});

test('language, times and own instructions', () => {
  const request = summaryRequest(transcript, { ...options, language: 'en', times: false, own: ' Budget first. ' });
  assert.match(request, /Write everything in British English/);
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

test('the request for a model on this computer is short', () => {
  const request = summaryRequest(transcript, { ...options, brief: true });
  assert.match(request, /\[00:00\] Anna: Hoi Bram, zullen we beginnen\?\n\[00:05\] Bram: Ja\./);
  assert.match(request, /such as \[12:34\]/);
  assert.ok(request.length < summaryRequest(transcript, options).length);
  assert.match(summaryRequest(transcript, { ...options, brief: true, times: false }), /\n\nAnna: Hoi Bram/);
});

test('turns of one speaker are joined for up to a minute', () => {
  const segments = [0, 35, 70].map((start) => ({ start, end: start + 20, text: `t${start}`, speaker: 0 }));
  assert.match(briefly({ segments, names: {} }, true), /\[00:00\] Speaker 1: t0 t35\n\[01:10\] Speaker 1: t70/);
  assert.match(briefly({ segments, names: {} }, false), /\nSpeaker 1: t0 t35 t70\n/);
});

test('an own kind of summary says what the user wrote', () => {
  const request = summaryRequest(transcript, { ...options, style: 'own:1', kind: { id: '1', name: 'Board report', text: 'Risks: what can go wrong' } });
  assert.match(request, /calls this “Board report”[^\n]*\n\nRisks: what can go wrong\n/);
  assert.match(request, /Write in Dutch/);
  assert.doesNotMatch(request, /undefined|Use these sections/);
  assert.match(wordsOf('notes', 'normal'), /^Summary: .*\nTopics: /);
  assert.match(wordsOf('email', 'short'), /decisions/);
});

test('the parked part has a heading that Thoth can find again', () => {
  assert.match(summaryRequest(transcript, options), /heading “Geparkeerd”/);
  assert.match(summaryRequest(transcript, { ...options, language: 'fr' }), /Keep the English word “Parked”/);
  assert.doesNotMatch(summaryRequest(transcript, { ...options, language: 'en' }), /Geparkeerd|Keep the English/);
  assert.doesNotMatch(summaryRequest(transcript, { ...options, style: 'lecture' }), /arked|eparkeerd/);
});
