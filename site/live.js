// Prepares sound for transcription while it is still being recorded: brings it to 16 kHz and cuts it at pauses.
const RATE = 16000;

const FRAME = 320; // Samples per loudness measurement, 20 ms
const perSecond = RATE / FRAME;
// From this many seconds on, a pause of this length is good enough to cut. Longer parts are recognised better,
// shorter ones appear sooner.
const PAUSES = [[14, 0.25], [7, 0.6]];
const HURRIED = [3, 0.25]; // The same when the microphone is waiting for the call
const EDGE = 0.1; // Seconds of that pause that go to the next part
const LONGEST = 25; // Without any pause, a part is cut at its quietest moment.
const SEARCH = 10; // Seconds in which to look for that moment
const GAP = 0.2;
const SILENCE = 0.002; // Always quiet, whatever came before
const RELATIVE = 0.1; // Quiet compared to the loudest recent sound
const FADE = 0.999; // How fast that sound is forgotten: half of it in 14 seconds

const divisor = (a, b) => (b ? divisor(b, a % b) : a);

// Returns a function that converts one block after the other, without a seam between them.
export function resampler(from) {
  if (from === RATE) return (samples) => samples;
  const common = divisor(from, RATE);
  const step = from / common;
  const phases = RATE / common;
  const cutoff = (0.92 * Math.min(from, RATE)) / from; // Leaves out what 16 kHz can't hold.
  const half = Math.ceil(16 / cutoff);
  const filters = Array.from({ length: phases }, (_, phase) => {
    const filter = Float32Array.from({ length: 2 * half }, (_, i) => {
      const x = i - half + 1 - phase / phases;
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * cutoff * x) / (Math.PI * cutoff * x);
      return sinc * (0.5 + 0.5 * Math.cos((Math.PI * x) / half));
    });
    const sum = filter.reduce((a, b) => a + b);
    return filter.map((weight) => weight / sum);
  });
  let rest = new Float32Array(half - 1); // Silence before the first sample
  let position = 0; // Of the next result within `rest`, in steps of 1 / phases
  return (samples) => {
    const input = new Float32Array(rest.length + samples.length);
    input.set(rest);
    input.set(samples, rest.length);
    const result = [];
    for (;;) {
      const first = Math.floor(position / phases);
      if (first + 2 * half > input.length) {
        const used = Math.min(first, input.length);
        rest = input.slice(used);
        position -= used * phases;
        return Float32Array.from(result);
      }
      const filter = filters[position % phases];
      let sum = 0;
      for (let i = 0; i < filter.length; i++) sum += filter[i] * input[first + i];
      result.push(sum);
      position += step;
    }
  };
}

// Calls `onPart({ chunk, start, end })` for every part, with times in seconds. No sound is left out, also not silence.
export function cutter(onPart) {
  const buffer = new Float32Array((LONGEST + 1) * RATE);
  let filled = 0;
  let levels = []; // Of every whole frame in the buffer
  let begin = 0; // Samples before the buffer
  let loudest = 0;
  let quiet = 0; // Frames of the pause that is going on
  let wanted = 0; // Moment, in seconds, up to which somebody waits for the parts

  function cut(samples) {
    if (!samples) return;
    onPart({ chunk: buffer.slice(0, samples), start: begin / RATE, end: (begin + samples) / RATE });
    buffer.copyWithin(0, samples, filled);
    filled -= samples;
    begin += samples;
    levels = levels.slice(samples / FRAME);
  }

  function quietest() {
    const width = GAP * perSecond;
    let best = levels.length;
    let lowest = Infinity;
    for (let i = levels.length - SEARCH * perSecond; i + width <= levels.length; i++) {
      const level = levels.slice(i, i + width).reduce((a, b) => a + b);
      if (level < lowest) [lowest, best] = [level, i + width / 2];
    }
    return best;
  }

  function measure() {
    const from = levels.length * FRAME;
    let sum = 0;
    for (let i = from; i < from + FRAME; i++) sum += buffer[i] ** 2;
    const level = Math.sqrt(sum / FRAME);
    levels.push(level);
    loudest = Math.max(level, loudest * FADE);
    quiet = level < Math.max(SILENCE, loudest * RELATIVE) ? quiet + 1 : 0;
    const seconds = levels.length / perSecond;
    const [, pause] = PAUSES.find(([length]) => seconds >= length) ?? [];
    const edge = levels.length - EDGE * perSecond;
    const waitedFor = begin / RATE < wanted && begin / RATE + edge / perSecond >= wanted;
    const enough = seconds >= HURRIED[0] || levels.every((other) => other < SILENCE);
    if (waitedFor && enough && quiet >= HURRIED[1] * perSecond) {
      cut(edge * FRAME);
      return;
    }
    // Half of the pause goes to each part, so that no word is clipped.
    if (quiet >= pause * perSecond) cut((levels.length - Math.floor((pause * perSecond) / 2)) * FRAME);
    else if (seconds >= LONGEST) cut(quietest() * FRAME);
  }

  return {
    push(samples) {
      for (let done = 0; done < samples.length; ) {
        const piece = samples.subarray(done, done + FRAME - (filled % FRAME));
        buffer.set(piece, filled);
        filled += piece.length;
        done += piece.length;
        if (filled % FRAME === 0) measure();
      }
    },
    hurry: (moment) => (wanted = moment),
    end: () => cut(filled),
  };
}

// Takes the sound of all tracks, by name, and calls `onPart({ track, chunk, start, end })`. A part of the microphone
// waits until the call has been passed on up to the same moment, because recognising an echo takes the call's words.
// To keep that short, the call is then cut at its next small pause.
export function liveFeed(names, rate, onPart) {
  const waiting = [];
  let callEnd = names.includes('call') ? 0 : Infinity;
  const release = () => {
    while (waiting.length && waiting[0].end <= callEnd) onPart(waiting.shift());
  };
  const tracks = names.map((track) => {
    const convert = resampler(rate);
    const kept = [];
    const parts = cutter((part) => {
      if (track === 'call') {
        onPart({ track, ...part });
        callEnd = part.end;
      } else {
        waiting.push({ track, ...part });
        tracks.find((other) => other.track === 'call')?.parts.hurry(part.end);
      }
      release();
    });
    const push = (block) => {
      const samples = convert(block);
      kept.push(samples);
      parts.push(samples);
    };
    return { track, kept, parts, push };
  });
  return {
    push: (blocks) => blocks.forEach((block, i) => tracks[i].push(block)),
    // Passes on what is left and returns the whole recording: { all } or { mic, call }.
    end() {
      for (const { parts } of tracks) parts.end();
      callEnd = Infinity;
      release();
      return Object.fromEntries(tracks.map(({ track, kept }) => {
        const samples = new Float32Array(kept.reduce((sum, block) => sum + block.length, 0));
        let at = 0;
        for (const block of kept) {
          samples.set(block, at);
          at += block.length;
        }
        return [track, samples];
      }));
    },
  };
}
