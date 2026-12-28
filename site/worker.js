import {
  pipeline,
  TextStreamer,
  InterruptableStoppingCriteria,
} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';

const MODEL = 'onnx-community/cohere-transcribe-2.0-nano-ONNX';
const stopping = new InterruptableStoppingCriteria();
let loading;

async function create(dtype) {
  const files = new Map();
  const transcriber = await pipeline('automatic-speech-recognition', MODEL, {
    device: 'webgpu',
    dtype,
    progress_callback: (p) => {
      if (p.status !== 'progress') return;
      files.set(p.file, p);
      let loaded = 0;
      let total = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      postMessage({ type: 'loading', loaded, total });
    },
  });
  return { transcriber, dtype };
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
  return result.transcriber;
}

function ensureLoaded() {
  loading ??= load().catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

async function transcribe({ audio, language, mode }) {
  const { processor, model, tokenizer } = await ensureLoaded();
  const { sampling_rate, hop_length } = processor.feature_extractor.config;
  const chunks = processor.feature_extractor.split_audio(audio);
  let offset = 0;
  for (const [index, chunk] of chunks.entries()) {
    if (stopping.interrupted) break;
    postMessage({ type: 'part', index, count: chunks.length });
    const duration = chunk.length / sampling_rate;
    if (chunk.length >= hop_length) {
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
      if (text) {
        const languageToken = processor.decode([ids[promptLength - 1]], { skip_special_tokens: false });
        const detected = languageToken.match(/^<\|([a-z]{2})\|>$/)?.[1] ?? null;
        const words = processor
          .align_word_timestamps(text, alignment_logits, detected)
          .chunks.map((w) => ({ text: w.text, start: offset + w.timestamp[0], end: offset + w.timestamp[1] }));
        postMessage({ type: 'segment', start: offset, end: offset + duration, text, words, language: detected });
      }
    }
    offset += duration;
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
    if (data.type === 'load') await ensureLoaded();
    if (data.type === 'transcribe') await transcribe(data);
  } catch (error) {
    postMessage({ type: 'error', text: error?.message ?? String(error) });
  }
};
