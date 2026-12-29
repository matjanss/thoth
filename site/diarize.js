// Works out who speaks when, with Nemotron 3 Diarization. The model hears about 30 seconds at a time. To recognise
// people from earlier in the recording, it also gets the clearest moments of every speaker so far (the "cache") and
// the most recent moments (the "queue"). The steps and constants follow the model's Apache 2.0 reference code:
// https://github.com/huggingface/transformers/tree/main/src/transformers/models/nemotron3_diarization
// This file does not touch the page or the graphics chip, so it can be tested on its own.

export const SPEAKERS = 8;
export const FRAMES_PER_SECOND = 100;

const HOP = 160; // Samples per frame, at 16 kHz
const WINDOW = 400;
const FFT = 512;
const MELS = 128;
const PREEMPHASIS = 0.97;

const STACK = 8; // Frames per block. The model reads and remembers blocks of 80 ms.
const WIDTH = 512; // Numbers per remembered block
const CHUNK = 340; // All further sizes are in blocks
const LOOKAHEAD = 40;
const QUEUE = 40;
const QUEUE_TO_CACHE = 300;
const CACHE = 264;

const BUDGET = CACHE / SPEAKERS - 1; // Cache places per speaker, next to one place for silence
const MIN_CLEAR = Math.floor(BUDGET * 0.5);
const STRONG_BOOST = Math.floor(BUDGET * 0.75);
const WEAK_BOOST = Math.floor(BUDGET * 1.5);
const NEW_BOOST = 0.05;
const MIN_PROBABILITY = 0.25;

// Sound to log-mel frames

function melFilters() {
  // Slaney's scale: linear up to 1000 Hz, logarithmic above.
  const step = Math.log(6.4) / 27;
  const top = 15 + Math.log(8) / step; // 8000 Hz
  const toHertz = (mel) => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp(step * (mel - 15)));
  const edges = Array.from({ length: MELS + 2 }, (_, i) => toHertz((top * i) / (MELS + 1)));
  return Array.from({ length: MELS }, (_, m) => {
    const [low, middle, high] = edges.slice(m, m + 3);
    const weights = [];
    for (let bin = 0; bin <= FFT / 2; bin++) {
      const hertz = (bin * 16000) / FFT;
      const weight = Math.min((hertz - low) / (middle - low), (high - hertz) / (high - middle));
      if (weight > 0) weights.push([bin, (weight * 2) / (high - low)]);
    }
    return weights;
  });
}

const FILTERS = melFilters();
const HANN = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)));
const COS = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT));
const SIN = Float64Array.from({ length: FFT / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / FFT));

// In place, radix 2.
function fourier(re, im) {
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= FFT; size *= 2) {
    const half = size / 2;
    const stride = FFT / size;
    for (let start = 0; start < FFT; start += size) {
      for (let k = 0; k < half; k++) {
        const a = start + k;
        const b = a + half;
        const x = re[b] * COS[k * stride] - im[b] * SIN[k * stride];
        const y = re[b] * SIN[k * stride] + im[b] * COS[k * stride];
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

// Frames `from` up to `to` of the whole recording, one after the other.
export function melFrames(samples, from, to) {
  const result = new Float32Array((to - from) * MELS);
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let frame = from; frame < to; frame++) {
    re.fill(0);
    im.fill(0);
    const first = frame * HOP - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) {
      const at = first + i;
      if (at >= 0 && at < samples.length) re[i] = HANN[i] * (samples[at] - PREEMPHASIS * (samples[at - 1] ?? 0));
    }
    fourier(re, im);
    FILTERS.forEach((weights, mel) => {
      let sum = 0;
      for (const [bin, weight] of weights) sum += weight * (re[bin] ** 2 + im[bin] ** 2);
      result[(frame - from) * MELS + mel] = Math.log(sum + 2 ** -24);
    });
  }
  return result;
}

// Memory of the speakers. A block is { embedding, activity }, with one activity per speaker.

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

function blockActivity(logits, block) {
  const activity = new Float32Array(SPEAKERS);
  for (let i = 0; i < STACK * SPEAKERS; i++) {
    activity[i % SPEAKERS] += sigmoid(logits[block * STACK * SPEAKERS + i]) / STACK;
  }
  return activity;
}

function boost(scores, count, amount) {
  const order = [...scores.keys()].sort((a, b) => scores[b] - scores[a]);
  for (const i of order.slice(0, count)) scores[i] += amount;
}

// Keeps the blocks in which each speaker is heard most clearly, grouped by speaker.
export function compress(blocks, silence) {
  const log = (p) => Math.log(Math.max(p, MIN_PROBABILITY));
  const others = blocks.map(({ activity }) => activity.reduce((sum, p) => sum + log(1 - p), 0));
  const candidates = [];
  for (let speaker = 0; speaker < SPEAKERS; speaker++) {
    let scores = blocks.map(({ activity }, i) => {
      const p = activity[speaker];
      return p > 0.5 ? log(p) - log(1 - p) + others[i] + Math.LN2 : -Infinity;
    });
    // Only with too few clear blocks does overlapping speech count too.
    if (scores.filter((s) => s > 0).length >= MIN_CLEAR) scores = scores.map((s) => (s > 0 ? s : -Infinity));
    for (let i = CACHE; i < scores.length; i++) scores[i] += NEW_BOOST;
    boost(scores, STRONG_BOOST, 2 * Math.LN2);
    boost(scores, WEAK_BOOST, Math.LN2);
    scores.forEach((score, i) => score > -Infinity && candidates.push({ score, speaker, i }));
    candidates.push({ score: Infinity, speaker, i: blocks.length });
  }
  const quiet = { embedding: silence, activity: new Float32Array(SPEAKERS) };
  const kept = candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, CACHE)
    .sort((a, b) => a.speaker - b.speaker || a.i - b.i)
    .map(({ i }) => blocks[i] ?? quiet);
  while (kept.length < CACHE) kept.push(quiet);
  return kept;
}

// `run` calls the model with { features, frames, cached, cachedBlocks, blocks } and returns { logits, embeddings, silence }.
// Returns the probability that each speaker talks, per frame, or undefined if `progress` returned false.
export async function diarize(samples, run, progress = () => true) {
  const frames = Math.floor(samples.length / HOP);
  const total = Math.ceil(frames / STACK);
  const result = new Float32Array(frames * SPEAKERS);
  let cache = [];
  let queue = [];
  let compressed = false;

  for (let start = 0; start < total; start += CHUNK) {
    if (progress(start / total) === false) return undefined;
    const end = Math.min(start + CHUNK, total);
    const from = start * STACK;
    const to = Math.min((end + LOOKAHEAD) * STACK, frames);
    const memory = [...cache, ...queue];
    const cached = new Float32Array(memory.length * WIDTH);
    memory.forEach(({ embedding }, i) => cached.set(embedding, i * WIDTH));
    const { logits, embeddings, silence } = await run({
      features: melFrames(samples, from, to),
      frames: to - from,
      cached,
      cachedBlocks: memory.length,
      blocks: memory.length + Math.ceil((to - from) / STACK),
    });

    const offset = memory.length * STACK * SPEAKERS;
    const length = (Math.min(end * STACK, frames) - from) * SPEAKERS;
    for (let i = 0; i < length; i++) result[from * SPEAKERS + i] = sigmoid(logits[offset + i]);

    // The model has just judged the remembered blocks again. After compression they are out of order,
    // which makes the older judgement the better one.
    if (!compressed) cache = cache.map((block, i) => ({ ...block, activity: blockActivity(logits, i) }));
    queue = queue.map((block, i) => ({ ...block, activity: blockActivity(logits, cache.length + i) }));
    for (let i = 0; i < end - start; i++) {
      queue.push({
        embedding: embeddings.slice(i * WIDTH, (i + 1) * WIDTH),
        activity: blockActivity(logits, memory.length + i),
      });
    }
    if (queue.length > QUEUE) {
      cache.push(...queue.splice(0, Math.max(QUEUE_TO_CACHE, queue.length - QUEUE)));
      if (cache.length > CACHE) {
        cache = compress(cache, silence.slice());
        compressed = true;
      }
    }
  }
  return result;
}

// Speakers and words

const HEARD = 0.5; // Below this, nobody is considered to be talking.
const MARGIN = 0.2; // When people talk at once, the current speaker goes on unless another is this much clearer.

function averages(activity, start, end) {
  const last = activity.length / SPEAKERS;
  const from = Math.max(0, Math.min(last - 1, Math.floor(start * FRAMES_PER_SECOND)));
  const to = Math.max(from + 1, Math.min(last, Math.ceil(end * FRAMES_PER_SECOND)));
  const sums = new Array(SPEAKERS).fill(0);
  for (let i = from * SPEAKERS; i < to * SPEAKERS; i++) sums[i % SPEAKERS] += activity[i] / (to - from);
  return sums;
}

// Whether nobody talks in this part. Goes by loudness if it isn't known who is heard when.
export function isQuiet(activity, samples, start, end, threshold = HEARD) {
  if (!activity) return samples.every((sample) => Math.abs(sample) < 0.01);
  const from = Math.floor(start * FRAMES_PER_SECOND) * SPEAKERS;
  return activity.subarray(from, Math.ceil(end * FRAMES_PER_SECOND) * SPEAKERS).every((p) => p < threshold);
}

// Returns a function that gives each word in a list its speaker. Speakers are numbered from 0 in the order
// in which they first get a word, also over several calls.
export function speakerFinder(activity) {
  const numbers = new Map();
  let current;
  return (words) => {
    const found = words.map(({ start, end }) => {
      const scores = averages(activity, start, end);
      const best = scores.indexOf(Math.max(...scores));
      if (scores[best] < HEARD) return undefined;
      if (current === undefined || scores[current] < HEARD || scores[best] > scores[current] + MARGIN) current = best;
      return current;
    });
    // A word in which nobody was heard goes with the word before it, or else with the next one.
    let previous;
    return words.map((word, i) => {
      previous = found[i] ?? previous ?? found.find((speaker) => speaker !== undefined) ?? current;
      if (previous === undefined) return word;
      if (!numbers.has(previous)) numbers.set(previous, numbers.size);
      return { ...word, speaker: numbers.get(previous) };
    });
  };
}
