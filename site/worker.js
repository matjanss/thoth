import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';

const MODEL = 'onnx-community/cohere-transcribe-2.0-nano-ONNX';
let loading;

async function load() {
  const adapter = await navigator.gpu?.requestAdapter();
  const device = adapter ? 'webgpu' : 'wasm';
  const dtype = adapter?.features.has('shader-f16') ? 'q4f16' : 'q4';
  const files = new Map();
  return pipeline('automatic-speech-recognition', MODEL, {
    device,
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
      postMessage({ type: 'status', text: `Loading the speech model (${device})…`, progress: loaded / total });
    },
  });
}

self.onmessage = async ({ data: { audio, language, mode } }) => {
  try {
    postMessage({ type: 'status', text: 'Preparing the speech model…' });
    loading ??= load();
    const { processor, model } = await loading;
    const { sampling_rate, hop_length } = processor.feature_extractor.config;
    const chunks = processor.feature_extractor.split_audio(audio);
    let offset = 0;
    for (const [i, chunk] of chunks.entries()) {
      postMessage({ type: 'status', text: `Transcribing part ${i + 1} of ${chunks.length}…`, progress: i / chunks.length });
      if (chunk.length >= hop_length) {
        const inputs = await processor(chunk, { language: language || null, transcript_mode: mode });
        const output = await model.generate({ ...inputs, max_new_tokens: 448, return_dict_in_generate: true });
        await output.past_key_values?.dispose();
        const text = processor.decode(output.sequences[0].tolist(), { skip_special_tokens: true }).trim();
        if (text) postMessage({ type: 'segment', start: offset, text });
      }
      offset += chunk.length / sampling_rate;
    }
    postMessage({ type: 'done' });
  } catch (error) {
    loading = undefined;
    postMessage({ type: 'error', text: error?.message ?? String(error) });
  }
};
