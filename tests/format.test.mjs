import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fileBase,
  buildCues, countWords, cueIndexAt, shortTime, splitTurns, timestamp, readDate, toMarkdown, toSrt, toText, toVtt,
} from '../site/format.js';
import { peaks, toWav } from '../site/audio.js';

const word = (text, start, end) => ({ text, start, end });

test('times', () => {
  assert.equal(timestamp(3725.9), '01:02:05');
  assert.equal(shortTime(65), '01:05');
  assert.equal(shortTime(3600), '01:00:00');
});

test('subtitles break at sentences, pauses and length', () => {
  const segments = [
    { start: 0, end: 10, text: '', words: [word('Hallo.', 0, 1), word('Ik', 1.1, 1.3), word('ben', 1.3, 1.5), word('hier', 3, 3.5)] },
    { start: 10, end: 12, text: 'Zonder tijden' },
  ];
  assert.deepEqual(buildCues(segments).map((c) => c.text), ['Hallo.', 'Ik ben', 'hier', 'Zonder tijden']);
  const long = Array.from({ length: 60 }, (_, i) => word('woord', i * 0.1, i * 0.1 + 0.1));
  const cues = buildCues([{ start: 0, end: 6, words: long }]);
  assert.ok(cues.length > 1 && cues.every((c) => c.text.length <= 84));
});

test('Chinese is joined without spaces', () => {
  assert.equal(buildCues([{ words: [word('你', 0, 1), word('好', 1, 2)] }])[0].text, '你好');
});

test('active subtitle', () => {
  const cues = [{ start: 1 }, { start: 5 }];
  assert.deepEqual([0, 1, 4, 5, 99].map((t) => cueIndexAt(cues, t)), [-1, 0, 0, 1, 1]);
});

test('subtitle files', () => {
  const cues = [{ start: 1.9996, end: 3.25, text: 'a < b' }];
  assert.equal(toSrt(cues), '1\n00:00:02,000 --> 00:00:03,250\na < b\n');
  assert.equal(toVtt(cues), 'WEBVTT\n\n00:00:02.000 --> 00:00:03.250\na &lt; b\n');
});

test('Markdown and word count', () => {
  const segments = [{ start: 35, text: 'Hallo daar.' }];
  assert.match(toMarkdown({ source: 'a.m4a', date: 'today', segments }), /- Source: a\.m4a[^]*\[00:00:35\] Hallo daar\./);
  assert.equal(countWords(segments), 2);
});

test('turns split where the speaker changes', () => {
  const said = (text, start, speaker) => ({ ...word(text, start, start + 1), speaker });
  const part = { start: 0, end: 9, text: 'Hoi Anna. Dag!', words: [said('Hoi', 1, 0), said('Anna.', 2, 0), said('Dag!', 3, 1)], language: 'nl' };
  const turns = splitTurns(part);
  assert.deepEqual(turns.map((t) => [t.start, t.end, t.text, t.speaker]), [[1, 3, 'Hoi Anna.', 0], [3, 4, 'Dag!', 1]]);
  assert.equal(toText(turns), 'Speaker 1: Hoi Anna.\n\nSpeaker 2: Dag!');
  assert.equal(countWords(turns), 3);
  assert.match(toMarkdown({ source: 'a', date: 'b', segments: turns }), /Speakers: Speaker 1, Speaker 2\n[^]*\[00:00:03\] \*\*Speaker 2:\*\* Dag!/);
  assert.match(toVtt(buildCues(turns)), /<v Speaker 2>Dag!/);
  assert.match(toSrt(buildCues(turns)), /\nSpeaker 1: Hoi Anna\.\n/);
  assert.deepEqual(splitTurns({ start: 0, end: 9, text: 'Hoi', words: [] }), [{ start: 0, end: 9, text: 'Hoi', words: [] }]);
});

test('waveform and WAV', () => {
  assert.deepEqual([...peaks(Float32Array.of(0, 0.5, -1, 0), 2)], [0.5, 1]);
  assert.equal(toWav(new Float32Array(100)).size, 244);
});

test('names files after the date and the title, with nothing Windows refuses', () => {
  const at = new Date(2026, 0, 5, 9, 7).getTime();
  assert.equal(fileBase('Overleg: team A/B', at), '2026-01-05 09.07 Overleg- team A-B');
  assert.equal(fileBase('...', at), '2026-01-05 09.07 Meeting');
});

test('reads back a date in the form of the browser, or nothing', () => {
  for (const locale of ['en-GB', 'en-US', 'nl-NL', 'de-DE', 'sv-SE']) {
    for (const hour of [0, 5, 12, 21]) {
      const at = new Date(2026, 11, 3, hour, 4, 5);
      assert.equal(readDate(at.toLocaleString(locale), locale), at.getTime(), `${locale} ${hour}`);
    }
  }
  assert.equal(readDate('today', 'en-GB'), undefined);
  assert.equal(readDate('', 'en-GB'), undefined);
  assert.equal(readDate(new Date(2026, 11, 28).toLocaleString('en-US'), 'en-GB'), undefined);
});
