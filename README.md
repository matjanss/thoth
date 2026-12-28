# Thoth

Meeting transcripts made in the browser. Audio is processed on the computer and is not uploaded.

It records from the microphone or reads an audio file, transcribes it with
Cohere Transcribe 2 Nano and exports a Markdown file.
Not built yet: speaker labels and call audio capture.

## Run locally

    python3 -m http.server --directory site 8080

## Publish

A push to `main` deploys `site/` with GitHub Actions. In the repository,
**Settings → Pages → Source** must be set to **GitHub Actions**.

## Uses

- [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0)
- [Cohere Transcribe 2 Nano, ONNX](https://huggingface.co/onnx-community/cohere-transcribe-2.0-nano-ONNX)
