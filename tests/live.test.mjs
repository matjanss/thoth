import test from 'node:test';
import assert from 'node:assert/strict';
import { cutter, liveFeed, resampler } from '../site/live.js';

const tone = (rate, seconds, hertz, level = 0.5) =>
  Float32Array.from({ length: rate * seconds }, (_, i) => level * Math.sin((2 * Math.PI * hertz * i) / rate));
const blocks = (samples, size) => Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => samples.subarray(i * size, (i + 1) * size));
const join = (list) => Float32Array.from(list.flatMap((a) => [...a]));
// Speech and pauses, as [seconds, level] pairs.
const sound = (...pieces) => join(pieces.map(([seconds, level]) => tone(16000, seconds, 200, level)));
const cuts = (samples) => {
  const parts = [];
  const { push, end } = cutter((part) => parts.push(part));
  blocks(samples, 1365).forEach(push);
  end();
  return parts;
};

for (const rate of [48000, 44100, 96000, 8000]) {
  test(`${rate} Hz becomes 16 kHz without seams, delay or loss of level`, () => {
    const convert = resampler(rate);
    const result = join(blocks(tone(rate, 2, 440), 4096).map(convert));
    const wanted = tone(16000, 2, 440);
    assert.ok(Math.abs(result.length - wanted.length) < 40);
    for (let i = 100; i < result.length; i++) assert.ok(Math.abs(result[i] - wanted[i]) < 0.005, `sample ${i}`);
  });
}

test('sound above 8 kHz does not fold back', () => {
  const result = resampler(48000)(tone(48000, 1, 10000));
  assert.ok(result.slice(100).every((s) => Math.abs(s) < 0.005));
});

test('parts are cut in pauses and together are the whole recording', () => {
  const samples = sound([3, 0.3], [1, 0.001], [5, 0.3], [1, 0.001], [4, 0.3], [1, 0.001], [6, 0.3], [0.3, 0.001], [8, 0.3], [0.3, 0.001], [5, 0.3]);
  const parts = cuts(samples);
  assert.deepEqual(join(parts.map((p) => p.chunk)), samples);
  parts.slice(1).forEach((p, i) => assert.equal(p.start, parts[i].end));
  assert.ok(parts.length > 2);
  for (const { end } of parts.slice(0, -1)) assert.ok(Math.abs(samples[Math.round(end * 16000) + 20]) < 0.002, `cut at ${end}`);
});

test('speech without a pause is cut at its quietest moment', () => {
  const parts = cuts(sound([18, 0.3], [0.2, 0.1], [22, 0.3]));
  assert.ok(Math.abs(parts[0].end - 18.1) < 0.05, `cut at ${parts[0].end}`);
  assert.ok(parts.every((p) => p.end - p.start <= 25));
});

test('the microphone waits for the call', () => {
  const parts = [];
  const feed = liveFeed(['mic', 'call'], 16000, (part) => parts.push(part));
  const mic = sound([8, 0.3], [2, 0], [8, 0.3], [2, 0], [10, 0.3]);
  const call = sound([13, 0.3], [1, 0], [16, 0.3]);
  for (let i = 0; i < mic.length; i += 1365) feed.push([mic.subarray(i, i + 1365), call.subarray(i, i + 1365)]);
  const tracks = feed.end();
  assert.deepEqual(tracks, { mic, call });
  let heard = 0;
  for (const { track, end } of parts) {
    if (track === 'call') heard = end;
    else assert.ok(heard >= end);
  }
  assert.equal(parts.filter((p) => p.track === 'mic').at(-1).end, 30);
});

test('the microphone does not wait long while the call is silent or pauses briefly', () => {
  let now = 0;
  const waits = [];
  const feed = liveFeed(['mic', 'call'], 16000, ({ track, end }) => track === 'mic' && waits.push(now - end));
  const mic = sound([9, 0.3], [1, 0], [9, 0.3], [21, 0]);
  const call = sound([10.5, 0], [4, 0.3], [0.4, 0], [5, 0.3], [0.4, 0], [19.7, 0.3]);
  for (let i = 0; i < mic.length; i += 1600) {
    now = (i + 1600) / 16000;
    feed.push([mic.subarray(i, i + 1600), call.subarray(i, i + 1600)]);
  }
  assert.ok(waits.length >= 2);
  assert.ok(waits.slice(0, 2).every((wait) => wait < 2), `waited ${waits}`);
});
