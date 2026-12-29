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
export const MODELS = { ...SPEECH, speakers: SPEAKERS };

// Given the addresses of stored files with their sizes, says per model how much is stored and whether it is complete.
export function storedModels(files) {
  return Object.fromEntries(
    Object.entries(MODELS).map(([key, model]) => {
      const own = files.filter(({ url }) => url.includes(`/${model.repo}/`));
      return [key, {
        bytes: own.reduce((sum, { bytes }) => sum + bytes, 0),
        complete: model.files.every((name) => own.some(({ url }) => name.test(url))),
      }];
    }),
  );
}
