import test from 'node:test';
import assert from 'node:assert/strict';
import { around, lengthText, momentsOf, turnsBefore } from '../site/moments.js';
import { toMarkdown } from '../site/format.js';
import { summaryRequest, withoutNames } from '../site/summary.js';
import { KINDS, LEVELS } from '../site/summary-kinds.js';
import { withoutPeople } from '../site/privacy.js';

const meeting = {
  title: 'Weekly', source: 'Recording', date: 'today', names: { 0: 'Anna' },
  segments: [
    { start: 0, end: 4, text: 'We start.', speaker: 0, language: 'en' },
    { start: 10, end: 14, text: 'The launch is in May.', speaker: 0, language: 'en' },
    { start: 60, end: 64, text: 'Goodbye.', speaker: 0, language: 'en' },
  ],
  marks: [{ at: 16, note: 'Tell Anna' }],
  offRecord: [{ start: 20, end: 55 }],
};

test('moments are in order, with their length and place', () => {
  assert.deepEqual(momentsOf(meeting).map(({ at }) => at), [16, 20]);
  assert.equal(turnsBefore(meeting.segments, 16), 2);
  assert.equal(turnsBefore(meeting.segments, 99), 3);
  assert.deepEqual([0.2, 59, 60, 130].map(lengthText), ['1 s', '59 s', '1 min', '2 min 10']);
  assert.equal(around(meeting.segments, 16), 'We start. The launch is in May.');
});

test('the transcript shows them between the turns', () => {
  const text = toMarkdown(meeting);
  const places = ['in May', '[00:00:16] *Marked: Tell Anna*', '[00:00:20] *Off the record, 35 s*', 'Goodbye'].map((part) => text.indexOf(part));
  assert.ok(places.every((place, i) => place > (places[i - 1] ?? 0)), places.join());
});

test('a summary covers what was marked, and hidden names hide the notes', () => {
  const options = { kind: KINDS.notes, level: LEVELS.normal, language: '', times: true, own: '' };
  const request = summaryRequest(meeting, options);
  assert.match(request, /# Marked moments\n\n- \[00:16\] Tell Anna: “.*in May\.”/);
  assert.doesNotMatch(summaryRequest({ ...meeting, marks: [] }, options), /[Mm]arked/);
  assert.doesNotMatch(summaryRequest(meeting, { ...options, hideNames: true }), /Anna/);
  assert.deepEqual(withoutNames(meeting).marks, [{ at: 16 }]);
});

test('removing names also cleans the notes, and drops the first version and the answers', () => {
  const clean = withoutPeople({ ...meeting, original: meeting.segments, answers: [{ question: 'Anna?', text: 'Yes' }] });
  assert.doesNotMatch(JSON.stringify(clean), /Anna/);
  assert.equal(clean.original, undefined);
  assert.equal(clean.answers, undefined);
});
