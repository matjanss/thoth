import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, playBingo, priceOf, readPhrases } from '../site/extras.js';

const said = (text, start = 0) => ({ start, text, words: text.split(' ').map((word, i) => ({ text: word, start: start + i, end: start + i + 0.5 })) });

test('a card is the same every time for one meeting', () => {
  const phrases = readPhrases(PHRASES);
  const names = (seed) => playBingo([], phrases, seed).squares.map(({ name }) => name).join();
  assert.equal(names('a'), names('a'));
  assert.notEqual(names('a'), names('b'));
  assert.equal(playBingo([], phrases, 'a').squares.length, 16);
  assert.equal(playBingo([], readPhrases('one\ntwo'), 'a'), undefined);
});

test('squares are ticked at the first time one of the forms is said, also over words', () => {
  const phrases = readPhrases("you're on mute / je staat op mute\nAI\n1\n2\n3\n4\n5\n6\n7");
  const { size, squares, bingo } = playBingo([said('He said again: You’re on mute!', 10), said('Je staat op mute', 40)], phrases, 'x');
  assert.equal(size, 3);
  assert.equal(squares.find(({ name }) => name.startsWith("you're")).at, 13);
  assert.equal(squares.find(({ name }) => name === 'AI').at, undefined, '“said” and “again” hold “ai”');
  assert.equal(bingo, undefined);
});

test('bingo falls when the first line is full', () => {
  const { bingo } = playBingo([said('1 2 3 4 5 6 7 8 9')], readPhrases('1\n2\n3\n4\n5\n6\n7\n8\n9'), 'x');
  assert.ok(bingo >= 2 && bingo <= 8);
});

test('the price', () => {
  assert.equal(priceOf(3600, { people: 4, rate: 75, unit: 'coffee' }), '€300, or 100 cups of coffee');
  assert.equal(priceOf(36, { people: 4, rate: 75, unit: 'coffee' }), '€3.00, or 1 cup of coffee');
  assert.equal(priceOf(3600, { people: 1, rate: 9, unit: 'money' }), '€9.00');
});
