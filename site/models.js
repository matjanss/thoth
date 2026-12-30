// The models that Thoth can use, all from Hugging Face. `size` includes the speaker model and depends on the
// weights that fit the graphics chip. `files` are the parts that have to be stored for the model to work. `revision` fixes the
// version, so that nobody can change what a user downloads later.
import { t } from './i18n.js';

export const SPEECH = {
  nano: {
    name: 'Cohere Transcribe 2 Nano',
    label: t('Nano: smaller and faster'),
    hint: t('A good choice for most laptops.'),
    repo: 'onnx-community/cohere-transcribe-2.0-nano-ONNX',
    revision: '772ddbc4c50b683b944afd58dc48e1bbc9040797',
    size: t('450 to 630 MB'),
    files: [/\/encoder_model_\w+\.onnx_data$/, /\/decoder_model_\w+\.onnx_data$/],
  },
  full: {
    name: 'Cohere Transcribe 2',
    label: t('Full: more accurate, slower'),
    hint: t('Makes fewer mistakes, above all when Dutch and English are mixed or people sit far from the microphone. It is a download of about 1.7 to 2.4 GB, needs a laptop with plenty of memory, and takes about two to three times as long as Nano.'),
    repo: 'onnx-community/cohere-transcribe-2.0-ONNX',
    revision: '03597dd031704c6ca168d70cfe7026176dd952b5',
    size: t('1.7 to 2.4 GB'),
    files: [/\/encoder_model_\w+\.onnx_data$/, /\/encoder_model_\w+\.onnx_data_1$/, /\/decoder_model_\w+\.onnx_data$/],
  },
};
export const SPEAKERS = {
  name: 'Nemotron 3 Diarization',
  repo: 'onnx-community/Nemotron-3-Diarization-ONNX',
  revision: '353b6f8ad2cac3580e982d7fbdf0a010786b0406',
  files: [/\/model_\w+\.onnx_data$/],
};
// Before the versions were fixed, the files were stored under the name of the newest one. These are still good.
export const olderAddress = (address) => address.replace(/\/resolve\/[0-9a-f]{40}\//, '/resolve/main/');

// These write the summary. The sizes are known, so a download can go on where it stopped.
// `memory` is in GB, `buffer` is the largest piece that the graphics chip has to hold, `ends` are the tokens after which
// the answer is finished, and `memories` names what the model remembers of the text, given its configuration.
const layers = (from, to, names) => Array.from({ length: to - from }, (_, i) => names(from + i)).flat();
const keyAndValue = (i) => [`present.${i}.key`, `present.${i}.value`];
const gemma = {
  kind: 'Gemma4ForCausalLM',
  ends: [1, 106, 50],
  memories: ({ num_hidden_layers, num_kv_shared_layers }) => layers(0, num_hidden_layers - num_kv_shared_layers, keyAndValue),
};
export const SUMMARIES = {
  gemmaSmall: {
    name: 'Gemma 4 E2B',
    label: t('fast'),
    hint: t('The quickest that still gets decisions and owners right most of the time. A download of about 3.1 GB. Its Dutch is a bit clumsy.'),
    repo: 'onnx-community/gemma-4-E2B-it-ONNX',
    revision: '6f21c99d7e18237f8d2ce92aadfdbfeba877f63a',
    size: t('3.1 GB'),
    memory: 16,
    buffer: 1174405120,
    ...gemma,
    files: {
      'config.json': 5549,
      'tokenizer.json': 19439251,
      'tokenizer_config.json': 18590,
      'chat_template.jinja': 16317,
      'onnx/decoder_model_merged_q4f16.onnx': 673231,
      'onnx/decoder_model_merged_q4f16.onnx_data': 1519700992,
      'onnx/embed_tokens_q4f16.onnx': 5621,
      'onnx/embed_tokens_q4f16.onnx_data': 1590689792,
    },
  },
  qwen: {
    name: 'Qwen 3.5 4B',
    label: t('most complete'),
    hint: t('Finds the most action items, but also lists things that are no task and sometimes makes up a deadline. Slower than Gemma 4 E2B, and it writes more. A download of about 2.8 GB.'),
    repo: 'onnx-community/Qwen3.5-4B-ONNX-OPT',
    revision: 'bb072268d0912bdc5cf4f41c8c6f53a03fd68624',
    size: t('2.8 GB'),
    memory: 16,
    buffer: 317849600,
    kind: 'Qwen3_5ForCausalLM',
    ends: [248046, 248044],
    memories: ({ layer_types }) =>
      layer_types.flatMap((type, i) => (type === 'full_attention' ? keyAndValue(i) : [`present_conv.${i}`, `present_recurrent.${i}`])),
    files: {
      'config.json': 3198,
      'tokenizer.json': 19226111,
      'tokenizer_config.json': 10070,
      'chat_template.jinja': 7756,
      'onnx/decoder_model_merged_q4f16.onnx': 933554,
      'onnx/decoder_model_merged_q4f16.onnx_data': 2065635328,
      'onnx/decoder_model_merged_q4f16.onnx_data_1': 367513600,
      'onnx/embed_tokens_q4f16.onnx': 1064,
      'onnx/embed_tokens_q4f16.onnx_data': 367513600,
    },
  },
  gemma: {
    name: 'Gemma 4 E4B',
    label: t('careful, slowest'),
    hint: t('Keeps to what was clearly agreed and can miss small tasks. A download of about 4.9 GB, and it takes the most memory.'),
    repo: 'onnx-community/gemma-4-E4B-it-ONNX',
    revision: '2b6d2e26a962f70a33da8f7cd81e1afdd8d9cfb2',
    size: t('4.9 GB'),
    memory: 16,
    buffer: 1409286144,
    ...gemma,
    files: {
      'config.json': 5741,
      'tokenizer.json': 19439251,
      'tokenizer_config.json': 18590,
      'chat_template.jinja': 16317,
      'onnx/decoder_model_merged_q4f16.onnx': 850610,
      'onnx/decoder_model_merged_q4f16.onnx_data': 2074847232,
      'onnx/decoder_model_merged_q4f16.onnx_data_1': 812318720,
      'onnx/embed_tokens_q4f16.onnx': 5619,
      'onnx/embed_tokens_q4f16.onnx_data': 2017460224,
    },
  },
};
export const LONGEST = 32000; // Tokens of a transcript with instructions that fit in memory
export const MODELS = { ...SPEECH, speakers: SPEAKERS, ...SUMMARIES };

const PART = 2 ** 26; // 64 MB

// The parts in which the files of a summary model are downloaded and stored. `url` is the name in storage.
export function partsOf({ repo, revision, files }) {
  return Object.entries(files).flatMap(([file, size]) => {
    const address = `https://huggingface.co/${repo}/resolve/${revision}/${file}`;
    return Array.from({ length: Math.ceil(size / PART) }, (_, i) => ({
      file,
      address,
      url: `${address}?part=${i}`,
      start: i * PART,
      end: Math.min(size, (i + 1) * PART),
    }));
  });
}

// Whether this device can write summaries with a model: 'yes', 'maybe' if it may have too little memory, or 'no'.
// Only Edge and Chrome tell how much memory there is, and they round it.
export function summaryFits(model, { mobile, adapter, memory }) {
  if (mobile || !adapter?.features.has('shader-f16')) return 'no';
  const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits;
  if (Math.min(maxBufferSize, maxStorageBufferBindingSize) < model.buffer) return 'no';
  return memory === undefined || memory >= model.memory ? 'yes' : 'maybe';
}

// Given the addresses of stored files with their sizes, says per model how much is stored and whether it is complete.
export function storedModels(files) {
  return Object.fromEntries(
    Object.entries(MODELS).map(([key, model]) => {
      const own = files.filter(({ url }) => url.includes(`/${model.repo}/`));
      return [key, {
        bytes: own.reduce((sum, { bytes }) => sum + bytes, 0),
        complete: !Array.isArray(model.files)
          ? partsOf(model).every((part) => own.some(({ url }) => url === part.url))
          : model.files.every((name) => own.some(({ url }) => name.test(url))),
      }];
    }),
  );
}
