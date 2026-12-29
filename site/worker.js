import { allowDownloads, NoPermission } from './net.js'; // First, so that nothing below can use the network without it.
import {
  env,
  InterruptableStoppingCriteria,
  pipeline,
  PreTrainedModel,
  Tensor,
  TextStreamer,
} from './lib/transformers-4.4.0/transformers.min.js';
import { diarize, isQuiet, speakerFinder } from './diarize.js';
import { dropEcho, planParts, splitPauses } from './calls.js';
import { splitTurns } from './format.js';

const SPEECH_MODEL = 'onnx-community/cohere-transcribe-2.0-nano-ONNX';
const SPEAKER_MODEL = 'onnx-community/Nemotron-3-Diarization-ONNX';
// Without these paths Transformers.js gets the runtime from jsDelivr. The service worker stores it, so no second copy.
const RUNTIME = new URL('./lib/onnxruntime-web-1.31.1/ort-wasm-simd-threaded.asyncify', import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: `${RUNTIME}.mjs`, wasm: `${RUNTIME}.wasm` };
env.useWasmCache = false;

const stopping = new InterruptableStoppingCriteria();
let loading;

async function create(dtype) {
  const files = new Map();
  const progress_callback = (p) => {
    if (p.status !== 'progress') return;
    files.set(`${p.name}/${p.file}`, p);
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    postMessage({ type: 'loading', loaded, total });
  };
  const options = { device: 'webgpu', dtype, progress_callback };
  const [transcriber, speakerModel] = await Promise.all([
    pipeline('automatic-speech-recognition', SPEECH_MODEL, options),
    // Transformers.js doesn't know this model, but can load and run it when it is described as a custom one.
    PreTrainedModel.from_pretrained(SPEAKER_MODEL, {
      ...options,
      config: { model_type: 'custom', 'transformers.js_config': { use_external_data_format: true } },
    }).catch((error) => {
      console.warn('No speaker labels:', error);
    }),
  ]);
  return { transcriber, speakerModel, dtype };
}

async function load() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error('WebGPU is not available in this browser.');
  let result;
  if (adapter.features.has('shader-f16')) {
    result = await create('q4f16').catch((error) => console.warn('Half precision failed, using q4:', error));
  }
  result ??= await create('q4');
  const { vendor, architecture } = adapter.info ?? {};
  postMessage({ type: 'ready', gpu: [vendor, architecture].filter(Boolean).join(' '), dtype: result.dtype });
  return result;
}

// With `download`, the user has allowed getting the models from Hugging Face, for this load only.
function ensureLoaded(download = false) {
  if (!loading) {
    allowDownloads(download);
    loading = load()
      .catch((error) => {
        loading = undefined;
        throw error;
      })
      .finally(() => allowDownloads(false));
  }
  return loading;
}

async function runSpeakerModel(model, { features, frames, cached, cachedBlocks, blocks }) {
  const output = await model({
    input_features: new Tensor('float32', features, [1, frames, 128]),
    cached_embeds: new Tensor('float32', cached, [1, cachedBlocks, 512]),
    attention_mask: new Tensor('int64', new BigInt64Array(blocks).fill(1n), [1, blocks]),
  });
  return { logits: output.logits.data, embeddings: output.chunk_embeds.data, silence: output.silence_embeds.data };
}

// Returns who is heard when. Without a working speaker model this is undefined, and the transcript goes on without it.
async function findSpeakers(model, audio, progress) {
  try {
    if (!model) throw new Error('the speaker model did not load');
    return await diarize(audio, (input) => runSpeakerModel(model, input), (done) => {
      postMessage({ type: 'speakers', done: progress(done) });
      return !stopping.interrupted;
    });
  } catch (error) {
    postMessage({ type: 'unlabelled', text: error?.message ?? String(error) });
  }
  return undefined;
}

// Numbers the speakers of both sides of a call in one row. Without a speaker model, each side is one speaker.
function speakersPerSide() {
  const numbers = new Map();
  return (track, addSpeakers) => (words) =>
    (addSpeakers?.(words) ?? words).map((word) => {
      const key = `${track} ${word.speaker ?? 0}`;
      if (!numbers.has(key)) numbers.set(key, numbers.size);
      return { ...word, speaker: numbers.get(key) };
    });
}

// `tracks` is { all } for a single recording, or { mic, call } for the two sides of a call.
async function transcribe({ tracks, language, mode }) {
  const { transcriber, speakerModel } = await ensureLoaded();
  const { processor, model, tokenizer } = transcriber;
  const { sampling_rate, hop_length } = processor.feature_extractor.config;
  const isCall = Boolean(tracks.call);
  const names = Object.keys(tracks);
  const label = speakersPerSide();
  const addSpeakers = {};
  const callWords = [];
  let parts = [];
  for (const [i, track] of names.entries()) {
    const audio = tracks[track];
    const activity = await findSpeakers(speakerModel, audio, (done) => (i + done) / names.length);
    const finder = activity && speakerFinder(activity);
    addSpeakers[track] = isCall ? label(track, finder) : (finder ?? ((words) => words));
    let start = 0;
    for (const chunk of processor.feature_extractor.split_audio(audio)) {
      const end = start + chunk.length / sampling_rate;
      // One side of a call is often silent for long, and the model can make up words in silence.
      const skip = chunk.length < hop_length || (isCall && isQuiet(activity, chunk, start, end));
      if (!skip) parts.push({ track, chunk, start, end });
      start = end;
    }
  }
  if (isCall) parts = planParts(parts);

  for (const [index, { track, chunk, start, end }] of parts.entries()) {
    if (stopping.interrupted) break;
    postMessage({ type: 'part', index, count: parts.length });
    const inputs = await processor(chunk, { language: language || null, transcript_mode: mode });
    // The prompt ends with the language. Without it, the model writes the language it hears first.
    const promptLength = inputs.decoder_input_ids.dims[1];
    if (!language) inputs.decoder_input_ids = inputs.decoder_input_ids.slice(null, [0, -1]);
    const { sequences, past_key_values, alignment_logits } = await model.generate({
      ...inputs,
      max_new_tokens: 448,
      return_dict_in_generate: true,
      return_alignment_logits: true,
      stopping_criteria: stopping,
      streamer: new TextStreamer(tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => postMessage({ type: 'partial', text }),
      }),
    });
    await past_key_values?.dispose();
    const ids = sequences[0].tolist();
    const text = processor.decode(ids, { skip_special_tokens: true }).trim();
    if (!text) continue;
    const languageToken = processor.decode([ids[promptLength - 1]], { skip_special_tokens: false });
    const detected = languageToken.match(/^<\|([a-z]{2})\|>$/)?.[1] ?? null;
    let words = processor
      .align_word_timestamps(text, alignment_logits, detected)
      .chunks.map((w) => ({ text: w.text, start: start + w.timestamp[0], end: start + w.timestamp[1] }));
    const hadWords = words.length > 0;
    if (track === 'call') callWords.push(...words);
    if (track === 'mic') words = dropEcho(words, callWords);
    const part = { start, end, text, words: addSpeakers[track](words), language: detected };
    if (isCall) part.track = track;
    for (const piece of isCall && hadWords ? splitPauses(part) : [part]) {
      for (const turn of splitTurns(piece)) postMessage({ type: 'segment', ...turn });
    }
  }
  postMessage({ type: 'done', stopped: stopping.interrupted });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'stop') {
    stopping.interrupt();
    return;
  }
  stopping.reset();
  try {
    if (data.type === 'load') await ensureLoaded(data.download);
    if (data.type === 'transcribe') await transcribe(data);
  } catch (error) {
    if (error instanceof NoPermission) postMessage({ type: 'missing' });
    else postMessage({ type: 'error', text: error?.message ?? String(error) });
  }
};
