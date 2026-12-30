import test from 'node:test';
import assert from 'node:assert/strict';
import { addToList, correctSegments, correctText, lessonFrom, readList, reword } from '../site/words.js';

const segment = (text) => ({ start: 0, end: 10, text, speaker: 1, words: text.split(' ').map((word, i) => ({ text: word, start: i, end: i + 0.8 })) });

test('words that stay keep their time, and new words share the time of those they replace', () => {
  const before = segment('We ask Thomas for the server');
  const after = reword(before, 'We ask Tomasz de Wit for the  server');
  assert.equal(after.text, 'We ask Tomasz de Wit for the server');
  assert.equal(after.speaker, 1);
  assert.deepEqual(after.words.map(({ text }) => text), after.text.split(' '));
  assert.equal(after.words.at(-1).start, 5);
  assert.equal(after.words[2].start, 2);
  assert.ok(Math.abs(after.words[4].end - 2.8) < 1e-9);
  assert.ok(after.words.every(({ start, end }, i, all) => end >= start && (!i || start >= all[i - 1].end - 1e-9)));
  assert.equal(before.words[2].text, 'Thomas');
  assert.equal(reword(before, before.text), before);
});

test('adding and removing words, also at the ends and in a turn without word times', () => {
  assert.deepEqual(reword(segment('b c'), 'a b c d').words.map(({ text }) => text), ['a', 'b', 'c', 'd']);
  assert.deepEqual(reword(segment('a b c'), 'b').words.map(({ text, start }) => [text, start]), [['b', 1]]);
  assert.deepEqual(reword(segment('a b'), ' ').words, []);
  assert.equal(reword({ start: 0, end: 2, text: 'a' }, 'b').text, 'b');
});

test('the word list corrects mistakes, capitals and words that were cut in two', () => {
  const list = readList('SharePoint\nKees Janssen = \nTomasz\nThom as, Thomas = Tomasz\nzoë = Zoë');
  assert.equal(correctText('Put it on share point, thomas.', list), 'Put it on SharePoint, Tomasz.');
  assert.equal(correctText("Thomas' and Thomas's laptop, zoe!", list), "Tomasz' and Tomasz's laptop, Zoë!");
  assert.equal(correctText('A thomasson is no Thomas', list), 'A thomasson is no Tomasz');
  assert.equal(correctText('We share. Point taken', list), 'We share. Point taken');
  assert.equal(correctText('Anything', readList('')), 'Anything');
});

test('turns without a correction stay the same', () => {
  const segments = [segment('hello Thomas'), segment('hello')];
  const result = correctSegments(segments, readList('Thomas = Tomasz'));
  assert.equal(result[0].text, 'hello Tomasz');
  assert.equal(result[1], segments[1]);
});

test('a correction of one name can be learnt, and a rewritten sentence can not', () => {
  assert.deepEqual(lessonFrom('I ask Thomas, then', 'I ask Tomasz, then'), { wrong: 'Thomas', right: 'Tomasz' });
  assert.deepEqual(lessonFrom('on share point now', 'on SharePoint now'), { wrong: 'share point', right: 'SharePoint' });
  assert.equal(lessonFrom('I ask Thomas now', 'You ask Tomasz now'), undefined);
  assert.equal(lessonFrom('I ask you', 'I ask you now'), undefined);
  assert.equal(lessonFrom('a b c d e', 'v w x y e'), undefined);
});

test('lessons are added to the line of the same word', () => {
  assert.equal(addToList('', { wrong: 'Thomas', right: 'Tomasz' }), 'Thomas = Tomasz');
  assert.equal(addToList('Thomas = Tomasz', { wrong: 'Tomas', right: 'Tomasz' }), 'Tomas, Thomas = Tomasz');
  assert.equal(addToList('A', { wrong: 'share point', right: 'SharePoint' }), 'A\nSharePoint');
});
