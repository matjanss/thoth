// Makes the MP3 of a recording: mono, 128 kbit/s. The work happens in mp3-worker.js.
import { t } from './i18n.js';
import { mix } from './calls.js';
import { noteContact } from './receipt.js';

const PIECE = 60; // Seconds of finished sound to hand over at a time

export function mp3Writer(rate) {
  const worker = new Worker('./mp3-worker.js');
  let count = 0;
  let onAdded;
  let ended = false;
  const done = new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.type === 'contact') noteContact(data);
      else if (data.type === 'added') onAdded?.();
      else if (data.type === 'done') resolve(data.blob);
      else reject(new Error(data.text));
    };
    worker.onerror = (event) => reject(new Error(event.message || t('the MP3 encoder did not start')));
  });
  const cancel = () => {
    ended = true;
    worker.terminate();
  };
  done.catch(() => {}).finally(cancel); // Whoever asks for the result hears about an error.
  worker.postMessage({ type: 'start', rate });
  return {
    get seconds() {
      return count / rate;
    },
    // `blocks` holds one list of samples for each side, which are added up.
    add(blocks) {
      if (ended) return;
      const samples = blocks.reduce(mix);
      count += samples.length;
      worker.postMessage({ type: 'add', samples });
    },
    // Resolves when the worker has dealt with a block, so that a long file isn't copied to it all at once.
    added: () => Promise.race([new Promise((resolve) => (onAdded = resolve)), done]),
    finish() {
      if (!ended) worker.postMessage({ type: 'end' });
      ended = true;
      return done;
    },
    cancel,
  };
}

export async function toMp3(samples, rate) {
  const writer = mp3Writer(rate);
  for (let i = 0; i < samples.length; i += PIECE * rate) {
    const added = writer.added();
    writer.add([samples.slice(i, i + PIECE * rate)]);
    await added;
  }
  return writer.finish();
}
