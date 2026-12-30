import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHaiku, cookies, readSaid, saidRequest, saidTable, syllables } from '../site/fun.js';
import { priceOf } from '../site/extras.js';
import { readPrice } from '../scripts/get-price.mjs';

const meeting = {
  date: 'today', names: { 0: 'Anna de Vries', 1: 'Bram' },
  segments: [
    { start: 0, end: 10, speaker: 0, language: 'en', text: 'That is an interesting idea, Bram. Nobody ever reads the manual.' },
    { start: 20, end: 25, speaker: 1, language: 'en', text: 'Let us look at 3 options. I will ask Anna about it tomorrow.' },
  ],
};

test('only quotes that were said are kept, and names are not', () => {
  const rows = readSaid('| Said | Meant | Time |\n| --- | --- | --- |\n| “interesting idea, Bram” | Anna says no | 00:00 |\n| Let us look at 3 options | Never | 00:20 |\n| We love this | We hate it | 00:03 |', meeting);
  assert.deepEqual(rows.map(({ said, meant, at }) => [said, meant, at]), [['interesting idea, someone', 'someone says no', 0], ['Let us look at 3 options', 'Never', 20]]);
  assert.match(saidTable(rows), /\| “Let us look at 3 options” \| Never \| \[00:20\] \|/);
});

test('the request holds no names that the user gave', () => {
  assert.doesNotMatch(saidRequest(meeting, 'rotterdam').request, /Anna de Vries|\*\*Bram/);
});

test('a fortune cookie is a sentence without names or numbers', () => {
  assert.deepEqual(cookies(meeting).map(({ text }) => text), ['Nobody ever reads the manual.']);
});

test('syllables', () => {
  assert.deepEqual(['An old silent pond', 'A frog jumps into the pond', 'Splash! Silence again'].map((line) => syllables(line, 'en')), [5, 7, 5]);
  assert.deepEqual(['De koffie wordt koud', 'het blijft een goed idee', 'zeeën van vergaderen'].map((line) => syllables(line, 'nl')), [5, 6, 7]);
  assert.equal(syllables('table houses ideas', 'en') > 5, true);
  assert.equal(cleanHaiku('**Haiku**\n'.slice(10) + '*One*\n\n"Two"\nThree\nFour'), 'One\nTwo\nThree');
});

test('the price of bitterballen', () => {
  assert.deepEqual(readPrice('period,median_eur,venues\n2017,0.87,13\n2026,1.25,237\n2026-12,1.25,258\n'), { price: 1.25, period: '2026-12', venues: 258 });
  assert.throws(() => readPrice('<html>'));
  assert.throws(() => readPrice('2026-12,125,258'));
  assert.equal(priceOf(3600, { people: 1, rate: 10, unit: 'bitterballen', prices: { bitterballen: 2.5 } }), '€10.00, or 4 bitterballen');
});
