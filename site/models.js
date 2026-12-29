// The models that Thoth can use, all from Hugging Face. `size` includes the speaker model and depends on the
// weights that fit the graphics chip. `files` are the parts that have to be stored for the model to work.
export const SPEECH = {
  nano: {
    name: 'Cohere Transcribe 2 Nano',
    label: 'Nano: smaller and faster',
    hint: 'A good choice for most laptops.',
    repo: 'onnx-community/cohere-transcribe-2.0-nano-ONNX',
    size: '450 to 630 MB',
    files: [/\/encoder_model_\w+\.onnx_data$/, /\/decoder_model_\w+\.onnx_data$/],
  },
  full: {
    name: 'Cohere Transcribe 2',
    label: 'Full: more accurate, slower',
    hint: 'Makes fewer mistakes, above all when Dutch and English are mixed or people sit far from the microphone. It is a download of about 1.7 to 2.4 GB, needs a laptop with plenty of memory, and takes about two to three times as long as Nano.',
    repo: 'onnx-community/cohere-transcribe-2.0-ONNX',
    size: '1.7 to 2.4 GB',
    files: [/\/encoder_model_\w+\.onnx_data$/, /\/encoder_model_\w+\.onnx_data_1$/, /\/decoder_model_\w+\.onnx_data$/],
  },
};
export const SPEAKERS = {
  name: 'Nemotron 3 Diarization',
  repo: 'onnx-community/Nemotron-3-Diarization-ONNX',
  files: [/\/model_\w+\.onnx_data$/],
};
// Writes the summary. This version is fixed, so that the sizes are known and a download can go on where it stopped.
// `memory` is in GB, and `buffer` is the largest piece that the graphics chip has to hold.
export const SUMMARY = {
  name: 'Gemma 4 E4B',
  repo: 'onnx-community/gemma-4-E4B-it-ONNX',
  revision: '2b6d2e26a962f70a33da8f7cd81e1afdd8d9cfb2',
  dtype: 'q4f16',
  size: '4.9 GB',
  memory: 16,
  buffer: 1409286144,
  longest: 32000, // Tokens of a transcript with instructions: a meeting of somewhat over an hour
  ends: [1, 106, 50], // Tokens after which the answer is finished
  memories: ({ num_hidden_layers, num_kv_shared_layers }) =>
    Array.from({ length: num_hidden_layers - num_kv_shared_layers }, (_, i) => [`present.${i}.key`, `present.${i}.value`]).flat(),
  files: [
    { name: 'config.json', size: 5741 },
    { name: 'tokenizer.json', size: 19439251 },
    { name: 'tokenizer_config.json', size: 18590 },
    { name: 'chat_template.jinja', size: 16317 },
    { name: 'onnx/embed_tokens_q4f16.onnx', size: 5619 },
    { name: 'onnx/embed_tokens_q4f16.onnx_data', size: 2017460224 },
    { name: 'onnx/decoder_model_merged_q4f16.onnx', size: 850610 },
    { name: 'onnx/decoder_model_merged_q4f16.onnx_data', size: 2074847232 },
    { name: 'onnx/decoder_model_merged_q4f16.onnx_data_1', size: 812318720 },
  ],
};
export const MODELS = { ...SPEECH, speakers: SPEAKERS, summary: SUMMARY };

const PART = 2 ** 26; // 64 MB

// The parts in which a file of the summary model is downloaded and stored. `url` is the name in storage.
export function partsOf({ name, size }) {
  const address = `https://huggingface.co/${SUMMARY.repo}/resolve/${SUMMARY.revision}/${name}`;
  return Array.from({ length: Math.ceil(size / PART) }, (_, i) => ({
    address,
    url: `${address}?part=${i}`,
    start: i * PART,
    end: Math.min(size, (i + 1) * PART),
  }));
}

// Whether this device can write summaries: 'yes', 'maybe' if it may have too little memory, or 'no'.
// Only Edge and Chrome tell how much memory there is, and they round it.
export function summaryFits({ mobile, adapter, memory }) {
  if (mobile || !adapter?.features.has('shader-f16')) return 'no';
  const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits;
  if (Math.min(maxBufferSize, maxStorageBufferBindingSize) < SUMMARY.buffer) return 'no';
  return memory === undefined || memory >= SUMMARY.memory ? 'yes' : 'maybe';
}

// Given the addresses of stored files with their sizes, says per model how much is stored and whether it is complete.
export function storedModels(files) {
  return Object.fromEntries(
    Object.entries(MODELS).map(([key, model]) => {
      const own = files.filter(({ url }) => url.includes(`/${model.repo}/`));
      return [key, {
        bytes: own.reduce((sum, { bytes }) => sum + bytes, 0),
        complete: model === SUMMARY
          ? SUMMARY.files.flatMap(partsOf).every((part) => own.some(({ url }) => url === part.url))
          : model.files.every((name) => own.some(({ url }) => name.test(url))),
      }];
    }),
  );
}
