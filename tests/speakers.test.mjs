import test from 'node:test';
import assert from 'node:assert/strict';
import { summaryRequest } from '../site/summary.js';
import { KINDS, LEVELS } from '../site/summary-kinds.js';
import { buildCues, listSpeakers, mainLanguage, toMarkdown, toSrt, toText, toVtt } from '../site/format.js';
import { assignSpeaker, cleanName, speakerFor, speakersIn } from '../site/speakers.js';

const turn = (text, start, speaker, language = 'nl') => {
  const words = text.split(' ').map((word, i) => ({ text: word, start: start + i, end: start + i + 1 }));
  return { start, end: start + words.length, text, words, language, speaker };
};
const short = (segments) => segments.map((s) => [s.speaker, s.text, s.start, s.end]);
const talk = () => [turn('Hoi Anna. Ja', 0, 0), turn('dat is goed.', 3, 1), turn('Mooi.', 6, 0)];

test('a whole turn changes speaker without joining its neighbours', () => {
  const before = talk();
  assert.deepEqual(short(assignSpeaker(before, [{ index: 1 }], 0)), [[0, 'Hoi Anna. Ja', 0, 3], [0, 'dat is goed.', 3, 6], [0, 'Mooi.', 6, 7]]);
  assert.deepEqual(before, talk());
});

test('words at an edge join the neighbouring turn', () => {
  const result = assignSpeaker(talk(), [{ index: 0, from: 10, to: 12 }], 1);
  assert.deepEqual(short(result), [[0, 'Hoi Anna.', 0, 2], [1, 'Ja dat is goed.', 2, 6], [0, 'Mooi.', 6, 7]]);
  assert.equal(result[1].words.length, 4);
});

test('words in the middle split a turn, and half a word counts as a word', () => {
  assert.deepEqual(short(assignSpeaker(talk(), [{ index: 1, from: 5, to: 6 }], 2)).slice(1, 4), [[1, 'dat', 3, 4], [2, 'is', 4, 5], [1, 'goed.', 5, 6]]);
});

test('a selection over several turns', () => {
  const result = assignSpeaker(talk(), [{ index: 0, from: 4, to: 12 }, { index: 1, from: 0, to: 6 }], 2);
  assert.deepEqual(short(result), [[0, 'Hoi', 0, 1], [2, 'Anna. Ja dat is', 1, 5], [1, 'goed.', 5, 6], [0, 'Mooi.', 6, 7]]);
});

test('giving words to the speaker who has them changes nothing', () => {
  assert.deepEqual(assignSpeaker(talk(), [{ index: 1, from: 4, to: 6 }], 1), talk());
});

test('turns in another language or without word times', () => {
  const mixed = [turn('Yes', 0, 0, 'en'), turn('Ja hoor', 1, 1)];
  assert.equal(assignSpeaker(mixed, [{ index: 1, from: 0, to: 2 }], 0).length, 3);
  assert.deepEqual(short(assignSpeaker([{ start: 0, end: 2, text: 'Ja hoor', words: [] }], [{ index: 0, from: 0, to: 2 }], 0)), [[0, 'Ja hoor', 0, 2]]);
});

test('choosing a speaker by name', () => {
  assert.equal(speakerFor('anna', talk(), { 1: 'Anna' }), 1);
  assert.equal(speakerFor('Piet', talk(), { 1: 'Anna' }), 2);
  assert.equal(speakerFor('', talk(), {}), 2);
  assert.equal(speakerFor('Speaker 1', talk(), {}), 0);
  assert.equal(speakerFor('Piet', [{ text: 'a' }], {}), 0);
  assert.equal(cleanName('  Anna \n de  Wit '), 'Anna de Wit');
  assert.deepEqual(speakersIn(talk()), [0, 1]);
});

test('names in every export', () => {
  const names = { 0: 'Anna', 1: 'B & <C>' };
  const segments = talk();
  assert.match(toText(segments, names), /^Anna: Hoi/);
  assert.match(toSrt(buildCues(segments), names), /\nB & <C>: dat is goed\./);
  assert.match(toVtt(buildCues(segments), names), /<v B &amp; &lt;C&gt;>dat/);
  assert.deepEqual(listSpeakers(segments, { 0: 'Anna', 1: 'Anna' }), ['Anna']);
  const file = toMarkdown({ source: 'a', date: 'b', segments, names });
  assert.match(file, /Speakers: Anna, B & <C>\n[^]*\*\*Anna:\*\* Mooi\./);
  assert.equal(mainLanguage([turn('Yes', 0, 0, 'en'), turn('Ja hoor', 1, 1)]), 'nl');
  assert.match(summaryRequest({ source: 'a', date: 'b', segments: [{ start: 0, text: 'x' }] }, { kind: KINDS.notes, level: LEVELS.normal }), /language most of the meeting/);
});
