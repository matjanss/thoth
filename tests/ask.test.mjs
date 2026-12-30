import test from 'node:test';
import assert from 'node:assert/strict';
import { askElsewhere, askRequest, findTimes, languageOf } from '../site/ask.js';

const meeting = { source: 'Anna.mp3', date: 'today', names: { 0: 'Anna' }, segments: [{ start: 65, end: 70, text: 'The launch is in May.', speaker: 0, language: 'en' }] };

test('the part about the meeting stays the same for every question', () => {
  const first = askRequest(meeting, ' When? ');
  const second = askRequest(meeting, 'Who?');
  assert.equal(first.about, second.about);
  assert.ok(first.request.startsWith(first.about));
  assert.ok(first.request.endsWith(first.follow));
  assert.match(first.request, /in May/);
  assert.match(first.follow, /# Question\n\nWhen\?\n/);
});

test('for an external service, names can be left out', () => {
  assert.match(askElsewhere(meeting, 'When?', false), /\*\*Anna:\*\* The launch/);
  assert.doesNotMatch(askElsewhere(meeting, 'When?', true), /Anna/);
});

test('times in an answer', () => {
  assert.deepEqual(findTimes('In May [01:05], see 1:02:03.'), [
    { text: 'In May [' }, { text: '01:05', at: 65 }, { text: '], see ' }, { text: '1:02:03', at: 3723 }, { text: '.' },
  ]);
  assert.deepEqual(findTimes('A ratio of 3:75, or 1:2:3:44'), [{ text: 'A ratio of 3:75, or 1:2:3:44' }]);
  assert.equal(findTimes('[105:10]')[1].at, 6310);
});

test('the language of a question', () => {
  assert.equal(languageOf('Wat gebeurt er met de oude nieuwsberichten?'), 'Dutch');
  assert.equal(languageOf('Wie doet the search?'), 'the language of this question');
  assert.equal(languageOf('What did we decide about the budget?'), 'British English');
  assert.equal(languageOf('Budget?'), 'the language of this question');
});
