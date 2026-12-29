import test from 'node:test';
import assert from 'node:assert/strict';
import { dropEcho, joinTurns, mix, placeOf, planParts, splitPauses } from '../site/calls.js';
import { buildCues } from '../site/format.js';

const say = (text, start, step = 0.4) => text.split(' ').map((word, i) => ({ text: word, start: start + i * step, end: start + (i + 1) * step }));
const text = (words) => words.map((w) => w.text).join(' ');

test('the call is transcribed up to the end of a microphone part first', () => {
  const parts = [
    { track: 'mic', start: 0, end: 30 }, { track: 'mic', start: 30, end: 50 },
    { track: 'call', start: 0, end: 20 }, { track: 'call', start: 20, end: 50 }, { track: 'call', start: 50, end: 60 },
  ];
  const order = planParts(parts);
  for (const mic of order.filter((p) => p.track === 'mic')) {
    const later = order.slice(order.indexOf(mic) + 1).filter((p) => p.track === 'call');
    assert.ok(later.every((call) => call.start >= mic.end));
  }
});

test('an echo of the call disappears, own words and short answers stay', () => {
  const call = [...say('We leveren het rapport volgende week vrijdag op.', 10), ...say('Ja.', 20)];
  const mic = [...say('we leveren het raport volgende week vrijdag op.', 10.2), ...say('Dat is prima wat mij betreft.', 13.5), ...say('Ja.', 20.1)];
  assert.equal(text(dropEcho(mic, call)), 'Dat is prima wat mij betreft. Ja.');
});

test('the same sentence said later is not an echo', () => {
  const words = say('volgende week vrijdag dan', 30);
  assert.deepEqual(dropEcho(words, say('volgende week vrijdag dan', 27)), words);
});

test('an answer lands in the pause, and pauses without one are closed again', () => {
  const part = (track, speaker, words) => ({ track, speaker, language: 'nl', start: 0, end: 35, text: text(words), words });
  const mine = splitPauses(part('mic', 0, [...say('Kan dat vrijdag?', 0), ...say('Mooi zo.', 5), ...say('Dan verder.', 7)]));
  const theirs = splitPauses(part('call', 1, say('Ja hoor.', 2)));
  const list = [];
  for (const s of [...mine, ...theirs]) list.splice(placeOf(s, list), 0, s);
  assert.deepEqual(joinTurns(list).map((s) => s.text), ['Kan dat vrijdag?', 'Ja hoor.', 'Mooi zo. Dan verder.']);
});

test('subtitles of people who talk at once are in order', () => {
  const cues = buildCues([
    { start: 0, end: 12, speaker: 0, text: '', words: say('een twee drie vier vijf zes zeven acht negen tien', 0, 1) },
    { start: 2, end: 3, speaker: 1, text: '', words: say('ja', 2) },
  ]);
  assert.deepEqual(cues.map((c) => c.start), cues.map((c) => c.start).sort((a, b) => a - b));
});

test('mixing keeps the longer side whole', () => {
  assert.deepEqual([...mix(Float32Array.of(0.5), Float32Array.of(0.25, 0.25))], [0.75, 0.25]);
});
