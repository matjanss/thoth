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
import { MODEL_CACHE } from './edition.js';
import { dropEcho, joinTurns, planParts, splitPauses } from './calls.js';
import { splitTurns } from './format.js';
import { SPEAKERS, SPEECH } from './models.js';

// Without these paths Transformers.js gets the runtime from jsDelivr. The service worker stores it, so no second copy.
// Safari, and every browser on an iPhone, needs hundreds of MB more for the usual build, which can be too much for a
// phone: https://github.com/huggingface/transformers.js/issues/1835. Older versions of Safari can't run the other one.
const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);
const BUILD = isWebKit && 'Suspending' in WebAssembly && 'promising' in WebAssembly ? 'jspi' : 'asyncify';
const RUNTIME = new URL(`./lib/onnxruntime-web-1.31.1/ort-wasm-simd-threaded.${BUILD}`, import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: `${RUNTIME}.mjs`, wasm: `${RUNTIME}.wasm` };
env.useWasmCache = false;

// The browser's own storage, as Transformers.js uses it by default. It also remembers the weights that are read from it,
// because the graphics chip gets a copy, and browsers can be slow to clean up the original.
let weights = [];
env.useCustomCache = true;
env.customCache = {
  async match(address) {
    const response = await (await caches.open(MODEL_CACHE)).match(address);
    if (response && /\.onnx_data/.test(address)) {
      response.arrayBuffer = async () => {
        const buffer = await Response.prototype.arrayBuffer.call(response);
        weights.push(buffer);
        return buffer;
      };
    }
    return response;
  },
  put: async (address, response) => (await caches.open(MODEL_CACHE)).put(address, response),
};

// Only for models that have finished loading. Detaching a buffer frees its memory at once.
function freeWeights() {
  for (const buffer of weights) buffer.transfer?.(0);
  weights = [];
}

const stopping = new InterruptableStoppingCriteria();
let loading;

async function create(speech, dtype, download) {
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
  // Without a callback, stored weights are read in one go, and `customCache` can keep track of them.
  const options = { device: 'webgpu', dtype, ...(download && { progress_callback }) };
  const loadSpeech = () => pipeline('automatic-speech-recognition', SPEECH[speech].repo, options);
  // Transformers.js doesn't know this model, but can load and run it when it is described as a custom one.
  const loadSpeakers = () =>
    PreTrainedModel.from_pretrained(SPEAKERS.repo, {
      ...options,
      config: { model_type: 'custom', 'transformers.js_config': { use_external_data_format: true } },
    }).catch((error) => {
      console.warn('No speaker labels:', error);
    });
  if (download) {
    const [transcriber, speakerModel] = await Promise.all([loadSpeech(), loadSpeakers()]);
    return { transcriber, speakerModel, dtype };
  }
  // One after the other, so that the weights of both are never in memory together.
  try {
    const transcriber = await loadSpeech();
    freeWeights();
    const speakerModel = await loadSpeakers();
    return { transcriber, speakerModel, dtype };
  } finally {
    freeWeights();
  }
}

async function load(speech, download) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error('WebGPU is not available in this browser.');
  let result;
  if (adapter.features.has('shader-f16')) {
    result = await create(speech, 'q4f16', download).catch((error) => {
      // The other weights of the full model are another 2.4 GB, and more to fit in memory.
      if (speech === 'full' && !(error instanceof NoPermission)) throw error;
      console.warn('Half precision failed, using q4:', error);
    });
  }
  result ??= await create(speech, 'q4', download);
  const { vendor, architecture } = adapter.info ?? {};
  postMessage({ type: 'ready', gpu: [vendor, architecture].filter(Boolean).join(' '), dtype: result.dtype, speakers: Boolean(result.speakerModel) });
  return result;
}

// With `download`, the user has allowed getting the models from Hugging Face, for this load only.
// The page loads the models before any other task, and starts a new worker for another speech model.
function ensureLoaded(speech, download = false) {
  if (!loading) {
    allowDownloads(download);
    loading = load(speech, download)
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

// Writes down one part. Returns undefined if nothing was said, or else { text, words, language } with timed words.
async function recognise({ track, chunk, start }, { language, mode }) {
  const { transcriber } = await ensureLoaded();
  const { processor, model, tokenizer } = transcriber;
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
      // What the microphone hears of a call can turn out to be an echo, which should not show up while recording.
      callback_function: (text) => (live && track === 'mic') || postMessage({ type: 'partial', text }),
    }),
  });
  await past_key_values?.dispose();
  const ids = sequences[0].tolist();
  const text = processor.decode(ids, { skip_special_tokens: true }).trim();
  if (!text) return undefined;
  const languageToken = processor.decode([ids[promptLength - 1]], { skip_special_tokens: false });
  const detected = languageToken.match(/^<\|([a-z]{2})\|>$/)?.[1] ?? null;
  const words = processor
    .align_word_timestamps(text, alignment_logits, detected)
    .chunks.map((w) => ({ text: w.text, start: start + w.timestamp[0], end: start + w.timestamp[1] }));
  return { text, words, language: detected };
}

// The turns in a part that has been written down. `callWords` are the words that the microphone may have picked up.
function turnsIn({ track, start, end, text, words, language }, isCall, callWords, addSpeakers = (list) => list) {
  const own = track === 'mic' ? dropEcho(words, callWords) : words;
  const part = { start, end, text, words: addSpeakers(own), language, ...(isCall && { track }) };
  return (isCall && words.length ? splitPauses(part) : [part]).flatMap(splitTurns);
}

// `tracks` is { all } for a single recording, or { mic, call } for the two sides of a call.
async function transcribe({ tracks, language, mode }) {
  const { transcriber, speakerModel } = await ensureLoaded();
  const { feature_extractor } = transcriber.processor;
  const { sampling_rate, hop_length } = feature_extractor.config;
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
    for (const chunk of feature_extractor.split_audio(audio)) {
      const end = start + chunk.length / sampling_rate;
      // One side of a call is often silent for long, and the model can make up words in silence.
      const skip = chunk.length < hop_length || (isCall && isQuiet(activity, chunk, start, end));
      if (!skip) parts.push({ track, chunk, start, end });
      start = end;
    }
  }
  if (isCall) parts = planParts(parts);

  for (const [index, part] of parts.entries()) {
    if (stopping.interrupted) break;
    postMessage({ type: 'part', index, count: parts.length });
    const found = await recognise(part, { language, mode });
    if (!found) continue;
    if (part.track === 'call') callWords.push(...found.words);
    for (const turn of turnsIn({ ...part, ...found }, isCall, callWords, addSpeakers[part.track])) {
      postMessage({ type: 'segment', ...turn });
    }
  }
  postMessage({ type: 'done', stopped: stopping.interrupted });
}

// While recording

const FAINT = 0.003; // Samples below this are silence.
const UNSURE = 0.2; // With a single microphone, a part is only silent if nobody is even likely to be heard.

let live; // { language, mode, isCall, parts }, where a part without words has `silent` set

async function isSilent(model, { chunk, start, end }) {
  if (chunk.every((sample) => Math.abs(sample) < FAINT)) return true;
  const activity = model && (await diarize(chunk, (input) => runSpeakerModel(model, input)).catch(() => undefined));
  return isQuiet(activity, chunk, 0, end - start, live.isCall ? undefined : UNSURE);
}

const callWordsOf = (parts) => parts.flatMap(({ track, words }) => (track === 'call' && words) || []);

async function hear(part) {
  if (stopping.interrupted) return;
  const { speakerModel } = await ensureLoaded();
  const { track, start, end } = part;
  const silent = await isSilent(speakerModel, part);
  const found = silent ? undefined : await recognise(part, live);
  if (stopping.interrupted) return; // It is incomplete.
  const heard = { track, start, end, silent, ...found };
  live.parts.push(heard);
  if (found) {
    for (const turn of turnsIn(heard, live.isCall, callWordsOf(live.parts))) postMessage({ type: 'segment', ...turn });
  }
  postMessage({ type: 'heard', end });
}

// After the recording, everything is written down already. Only then it is known who speaks when, and that also shows
// whether a part that seemed silent was not.
async function finishLive({ tracks }) {
  const { speakerModel } = await ensureLoaded();
  const names = Object.keys(tracks);
  const label = speakersPerSide();
  const addSpeakers = {};
  const activities = {};
  for (const [i, track] of names.entries()) {
    if (stopping.interrupted) break;
    const activity = await findSpeakers(speakerModel, tracks[track], (done) => (i + done) / names.length);
    const finder = activity && speakerFinder(activity);
    activities[track] = activity;
    addSpeakers[track] = live.isCall ? label(track, finder) : (finder ?? ((words) => words));
  }
  for (const part of live.parts) {
    const { track, start, end, silent } = part;
    if (!silent || stopping.interrupted) continue;
    const chunk = tracks[track].slice(Math.round(start * 16000), Math.round(end * 16000));
    if (!isQuiet(activities[track], chunk, start, end)) Object.assign(part, await recognise({ track, chunk, start }, live));
  }
  if (!stopping.interrupted) {
    const callWords = callWordsOf(live.parts);
    const written = planParts(live.parts.filter((part) => part.text));
    const turns = written.flatMap((part) => turnsIn(part, live.isCall, callWords, addSpeakers[part.track]));
    postMessage({ type: 'labelled', segments: joinTurns(turns.sort((a, b) => a.start - b.start)) });
  }
  postMessage({ type: 'done', stopped: stopping.interrupted });
  live = undefined;
}

const tasks = {
  load: ({ speech, download }) => ensureLoaded(speech, download),
  transcribe(data) {
    stopping.reset();
    return transcribe(data);
  },
  liveStart(data) {
    stopping.reset();
    live = { ...data, parts: [] };
  },
  hear,
  finishLive, // Without a reset, because "stop" can come while parts are still waiting.
};

async function run(data) {
  try {
    await tasks[data.type](data);
  } catch (error) {
    if (error instanceof NoPermission) postMessage({ type: 'missing' });
    else postMessage({ type: 'error', text: error?.message ?? String(error) });
  }
}

// One task after the other, because the parts of a recording come in while the one before is being written down.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.type === 'stop') stopping.interrupt();
  else queue = queue.then(() => run(data));
};
