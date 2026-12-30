import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestMeeting, fit, timesOf } from '../site/batches.js';
import { cleanMeeting } from '../site/package.js';
import { placeInBatch } from '../site/photos.js';

const start = Date.parse('2026-12-30T14:00:00Z');
const minute = 60000;
const batch = {
  meeting: { id: 'b', batch: true, at: start + 10 * minute, marks: [{ at: 60, note: 'Budget' }] },
  documents: [{ name: 'a.jpg', added: 1, at: 0 }, { name: 'b.jpg', added: 2, at: 3000 }, { name: 'c.jpg', added: 3 }],
};
const long = { id: 'long', at: start, duration: 1800 };

test('the meeting during which most was made is found', () => {
  const others = [{ id: 'before', at: start - 60 * minute, duration: 1800 }, { id: 'after', at: start + 59 * minute, duration: 600 }];
  assert.equal(bestMeeting(timesOf(batch), [...others, long]).id, 'long');
  assert.equal(bestMeeting(timesOf(batch), [others[0]]), undefined);
  assert.equal(bestMeeting([undefined], [long]), undefined);
});

test('everything goes to its moment, and the rest to the end', () => {
  const { marks, documents, inside } = fit(batch, long);
  assert.deepEqual(marks, [{ at: 660, note: 'Budget' }]);
  assert.deepEqual(documents.map(({ at }) => at), [600, undefined, undefined]);
  assert.equal(inside, 2);
});

test('sending it again adds only what is new', () => {
  const first = fit(batch, long);
  const again = fit(batch, { ...long, marks: first.marks }, first.documents.slice(0, 2));
  assert.deepEqual([again.marks.length, again.documents.map(({ name }) => name)], [0, ['c.jpg']]);
});

test('the camera tells the time of a photo, unless its clock is wrong', () => {
  assert.equal(placeInBatch(start + 5000, { at: start }, start + 9000), 5);
  assert.equal(placeInBatch(start - 90 * minute, { at: start }, start + 9000), 9);
  assert.equal(placeInBatch(undefined, { at: start }, start + 9000), 9);
  assert.equal(placeInBatch(undefined, { at: start }), undefined);
  assert.equal(placeInBatch(start - 5000, { at: start }), -5);
});

test('a batch survives the file', () => {
  const { batch: is, at, marks } = cleanMeeting({ format: 'thoth-meeting', version: 1, id: 'b', segments: [], at: start, batch: true, marks: [{ at: -3 }] });
  assert.deepEqual([is, at, marks], [true, start, [{ at: -3 }]]);
});
