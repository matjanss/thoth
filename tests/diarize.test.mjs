import test from 'node:test';
import assert from 'node:assert/strict';
import { compress, diarize, melFrames, speakerFinder, SPEAKERS } from '../site/diarize.js';

const word = (start, end) => ({ text: 'x', start, end });

// One [speaker, probability, ...] list per second.
function activity(...seconds) {
  const result = new Float32Array(seconds.length * 100 * SPEAKERS);
  seconds.forEach((pairs, s) => {
    for (let i = 0; i < pairs.length; i += 2) {
      for (let f = 0; f < 100; f++) result[(s * 100 + f) * SPEAKERS + pairs[i]] = pairs[i + 1];
    }
  });
  return result;
}

test('a tone lands in the right mel band', () => {
  const tone = Float32Array.from({ length: 16000 }, (_, i) => Math.sin((2 * Math.PI * 1000 * i) / 16000));
  const frame = melFrames(tone, 50, 51);
  assert.equal(frame.length, 128);
  // 1000 Hz is 15 mel of about 45.2, spread over 129 steps.
  assert.ok(Math.abs(frame.indexOf(Math.max(...frame)) - 42) <= 1);
});

test('speakers are numbered by first word', () => {
  const find = speakerFinder(activity([3, 0.9], [1, 0.9], [3, 0.9]));
  assert.deepEqual(find([word(0, 1), word(1, 2)]).map((w) => w.speaker), [0, 1]);
  assert.deepEqual(find([word(2, 3)]).map((w) => w.speaker), [0]);
});

test('the current speaker keeps the word during overlap and silence', () => {
  const find = speakerFinder(activity([0, 0.9], [0, 0.85, 1, 0.95], [], [1, 0.9]));
  assert.deepEqual(find([word(0, 1), word(1, 2), word(2, 3), word(3, 4), word(9, 9.5)]).map((w) => w.speaker), [0, 0, 0, 1, 1]);
});

test('without any voice there are no speakers', () => {
  assert.equal(speakerFinder(activity([]))([word(0, 1)])[0].speaker, undefined);
});

test('a full memory keeps every speaker', () => {
  const block = (speaker, id) => {
    const probabilities = new Float32Array(SPEAKERS);
    probabilities[speaker] = 0.99;
    return { embedding: Float32Array.of(id), activity: probabilities };
  };
  const blocks = Array.from({ length: 600 }, (_, i) => block(i < 590 ? 0 : 1, i));
  const kept = compress(blocks, Float32Array.of(-1));
  assert.equal(kept.length, 264);
  assert.equal(kept.filter((b) => b.activity[1] > 0.5).length, 10);
});

test('long audio is read in overlapping pieces, with a bounded memory', async () => {
  const sizes = [];
  const run = async ({ frames, cachedBlocks, blocks }) => {
    sizes.push([frames, cachedBlocks]);
    const logits = new Float32Array(blocks * 8 * SPEAKERS).fill(-9);
    for (let i = 0; i < logits.length; i += SPEAKERS) logits[i] = 9;
    return { logits, embeddings: new Float32Array((blocks - cachedBlocks) * 512), silence: new Float32Array(512) };
  };
  const result = await diarize(new Float32Array(16000 * 100), run);
  assert.equal(result.length, 10000 * SPEAKERS);
  assert.ok(result.every((p, i) => (i % SPEAKERS === 0 ? p > 0.99 : p < 0.01)));
  assert.deepEqual(sizes, [[3040, 0], [3040, 304], [3040, 304], [1840, 304]]);
  assert.equal(await diarize(new Float32Array(16000), run, () => false), undefined);
});
