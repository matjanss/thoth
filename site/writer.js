// Writes a summary on this computer. A worker of its own, so that ending it frees the memory of its model.
import { allowDownloads, NoPermission } from './net.js'; // First, so that nothing below can use the network without it.
import { freeWeights, keepTrack, openModels, useStorage } from './engine.js';
import {
  AutoConfig,
  AutoTokenizer,
  Gemma4ForCausalLM,
  InterruptableStoppingCriteria,
  ones,
  PreTrainedModel,
  Qwen3_5ForCausalLM,
  TextStreamer,
} from './lib/transformers-4.4.0/transformers.min.js';
import { LONGEST, partsOf, SUMMARIES } from './models.js';

const DOWNLOADS = 3; // Parts at the same time
const TRIES = 4;
const PASS = 512; // Tokens read at once. Memory for the whole transcript in one go would be many GB.
const MAX_ANSWER = 3000; // Tokens
// Without this, some models get a long standard text about themselves, which has to be read too.
const SYSTEM = { role: 'system', content: 'You are a careful secretary.' };

const KINDS = { Gemma4ForCausalLM, Qwen3_5ForCausalLM };
let chosen; // The model of this worker. Another model gets another worker.

// Large files are stored in parts: a download can go on where it stopped, and never has to be in memory as a whole.
async function readFile(file) {
  const cache = await openModels();
  const bytes = new Uint8Array(chosen.files[file]);
  for (const { url, start } of partsOf(chosen).filter((part) => part.file === file)) {
    const part = await cache.match(url);
    if (!part) return undefined;
    bytes.set(new Uint8Array(await part.arrayBuffer()), start);
  }
  return bytes.buffer;
}

useStorage(
  async (address) => {
    const file = Object.keys(chosen.files).find((name) => address.endsWith(`/${name}`));
    if (!file) return undefined;
    const buffer = await readFile(file);
    if (!buffer) return undefined;
    if (address.includes('.onnx_data')) keepTrack(buffer);
    const response = new Response(null, { headers: { 'content-length': String(buffer.byteLength) } });
    response.arrayBuffer = async () => buffer;
    response.text = async () => new TextDecoder().decode(buffer);
    response.json = async () => JSON.parse(new TextDecoder().decode(buffer));
    return response;
  },
  async () => {}, // Everything is stored by download().
);

async function getPart({ url, address, start, end }) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(address, { headers: { Range: `bytes=${start}-${end - 1}` } });
      if (!response.ok) throw new Error(`the server answered ${response.status}`);
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== end - start) throw new Error('the server sent an incomplete file');
      await (await openModels()).put(url, new Response(bytes, { headers: { 'content-length': String(bytes.byteLength) } }));
      return;
    } catch (error) {
      if (error instanceof NoPermission || error.name === 'QuotaExceededError' || attempt === TRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

async function download() {
  const cache = await openModels();
  const all = partsOf(chosen);
  const have = new Set((await cache.keys()).map(({ url }) => url));
  const missing = all.filter(({ url }) => !have.has(url));
  const size = (parts) => parts.reduce((sum, { start, end }) => sum + end - start, 0);
  const total = size(all);
  let done = total - size(missing);
  const report = () => postMessage({ type: 'downloading', done, total });
  report();
  const next = async () => {
    for (let part = missing.shift(); part; part = missing.shift()) {
      await getPart(part);
      done += part.end - part.start;
      report();
    }
  };
  await Promise.all(Array.from({ length: DOWNLOADS }, next));
}

let loading;
async function load() {
  postMessage({ type: 'loading' });
  try {
    const tokenizer = await AutoTokenizer.from_pretrained(chosen.repo);
    tokenizer.chat_template = new TextDecoder().decode(await readFile('chat_template.jinja'));
    const config = await AutoConfig.from_pretrained(chosen.repo);
    // Transformers.js reads all weights into memory at once. Loading the two halves one after the other, each described
    // as a custom model, needs GBs less.
    const half = async (model_file_name, session_options = {}) => {
      const { sessions } = await PreTrainedModel.from_pretrained(chosen.repo, {
        config: { model_type: 'custom', 'transformers.js_config': config['transformers.js_config'] },
        model_file_name,
        device: 'webgpu',
        dtype: 'q4f16',
        session_options,
      });
      freeWeights();
      return sessions.model;
    };
    const embed_tokens = await half('embed_tokens');
    // What the model remembers of the text stays on the graphics chip between two tokens.
    const remembered = chosen.memories(config.text_config).map((name) => [name, 'gpu-buffer']);
    const decoder_model_merged = await half('decoder_model_merged', { preferredOutputLocation: Object.fromEntries(remembered) });
    return { tokenizer, model: new KINDS[chosen.kind](config, { embed_tokens, decoder_model_merged }, {}) };
  } finally {
    freeWeights();
  }
}

const stopping = new InterruptableStoppingCriteria();

async function write({ model: key, request, mayDownload }) {
  chosen = SUMMARIES[key];
  stopping.reset();
  if (!loading) {
    if (mayDownload) {
      allowDownloads(true);
      await download().finally(() => allowDownloads(false));
    }
    loading = load();
    loading.catch(() => (loading = undefined));
  }
  const { tokenizer, model } = await loading;
  const { input_ids } = tokenizer.apply_chat_template([SYSTEM, { role: 'user', content: request }], {
    add_generation_prompt: true,
    enable_thinking: false,
    return_dict: true,
  });
  const length = input_ids.dims[1];
  if (length > LONGEST) {
    postMessage({ type: 'tooLong' });
    return;
  }

  // Reads the transcript in passes. Each one also writes a token, which is thrown away.
  let past_key_values = null;
  for (let end = PASS; end < length && !stopping.interrupted; end += PASS) {
    postMessage({ type: 'reading', done: (end - PASS) / length });
    ({ past_key_values } = await model.generate({
      input_ids: input_ids.slice(null, [0, end]),
      attention_mask: ones([1, end]),
      past_key_values,
      max_new_tokens: 1,
      do_sample: false,
      eos_token_id: chosen.ends,
      return_dict_in_generate: true,
    }));
  }
  let tokens = 0;
  if (!stopping.interrupted) {
    postMessage({ type: 'reading', done: 1 });
    const result = await model.generate({
      input_ids,
      attention_mask: ones([1, length]),
      past_key_values,
      max_new_tokens: MAX_ANSWER,
      do_sample: false,
      eos_token_id: chosen.ends,
      return_dict_in_generate: true,
      stopping_criteria: stopping,
      streamer: new TextStreamer(tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => postMessage({ type: 'text', text }),
        token_callback_function: () => tokens++,
      }),
    });
    past_key_values = result.past_key_values;
  }
  await past_key_values?.dispose();
  postMessage({ type: 'done', stopped: stopping.interrupted, cut: tokens >= MAX_ANSWER });
}

self.onmessage = async ({ data }) => {
  if (data.type === 'stop') {
    stopping.interrupt();
    return;
  }
  try {
    await write(data);
  } catch (error) {
    if (error instanceof NoPermission) postMessage({ type: 'missing' });
    else postMessage({ type: 'error', text: error?.message ?? String(error) });
  }
};
