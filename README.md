# Thoth

Meeting transcripts made in the browser. Audio is processed on the computer and is not uploaded.

It needs a browser with WebGPU: Edge or Chrome, or Firefox or Safari on a Mac.

- Record from the microphone, or drop an audio or video file on the window. An “Open a file” button can be switched on in the settings
- Recording settings in a card that folds, under the record button. Everything else is in the settings window
- Record a call in Edge or Chrome: the microphone plus a browser tab or all computer sound, as separate tracks. Firefox and Safari can't share sound
- Optional time limit that stops the recording by itself, and can be changed while recording
- Optional live transcript: the text appears during the recording, some seconds behind, and speakers are labelled after it stops
- Choose the speech model: Cohere Transcribe 2 Nano, or the full model, which is more accurate, slower and a download of about 1.7 to 2.4 GB
- Shows which models are loaded and which are stored, and removes them one by one
- 14 languages, detected per part of up to 35 seconds, clean or verbatim
- Up to 8 speakers told apart by voice and numbered in order of appearance
- Name the speakers and correct who said what, per paragraph or for selected words. While a clip plays, a Stop button stays in view
- Text appears while it is written, with a player, a waveform and timed subtitles
- Export as Markdown, text, SRT or VTT
- Optional summary by a language model: pick the style, detail, language and your own instructions. On a computer that can run it, a model writes the summary there: Gemma 4 E2B, Qwen 3.5 4B or Gemma 4 E4B, a download of 2.8 to 4.9 GB. Edge and Chrome must report 16 GB of memory. For an external AI service, Thoth warns that information may leak, and copies the text or makes one file for you to take there yourself. It doesn't contact the service, and holds no account or API key
- Recordings manager, on computers: every meeting stays in this browser, with its recording as mono MP3 at 128 kbit/s (about 58 MB per hour). Search in everything that was said, filter, tag, categorise, open, transcribe again, summarise and delete, one by one or many at once. A phone keeps the last 20 and can send them to a computer
- Prepare a meeting with its agenda, a template for the notes and other documents. A summary can use the text of Word, PowerPoint, OpenDocument and text files
- Chooses a category and tags from the words that were said, from your earlier choices and from meetings with the same title, without a language model. If a model on this computer writes the summary, it also suggests a title, a category and tags
- One ZIP file per meeting: `transcript.md`, `summary.md`, `recording.mp3`, `documents/`, `meeting.json` and `signature/`. Any Thoth can add it to its recordings, so that is also how meetings go from a phone to a computer. With a password, the file is encrypted (AES-256-GCM) and only Thoth opens it
- Signs every recording when it ends, and every ZIP file (ECDSA P-256, with a key that can't leave the browser). The signatures can be checked in Thoth, or with `openssl` and `sha256sum`. They show that nothing changed since, not that the clock of the computer was right
- Optional clean-up after a number of days: remove the audio, take out names, or remove everything. It works while Thoth is open. Finding names is partly a guess, so the result is pseudonymous rather than certainly anonymous
- Optional automatic saving of every meeting as a ZIP file, on computers: to Downloads, or in Edge and Chrome to a folder you choose. A file in that folder follows the changes made in Thoth, and Thoth can rebuild its archive from the folder. In other browsers, Recordings shows which meetings have no copy outside the browser, and saves them as one file
- Asks before it contacts any other site: Hugging Face, for the models and the sample. The page serves its own libraries
- Works offline after the first use

## Run locally

    scripts/get-libraries.sh
    python3 -m http.server --directory site 8080

## Publish

There are two versions on one site:

- Stable, at `/thoth/`: the commit named in the file `STABLE`
- Dev, at `/thoth/dev/`: the latest commit on `main`

A push to `main` deploys both with GitHub Actions, through `scripts/build.sh`. So new work only changes dev.
To promote dev, put the full hash of the tested commit in `STABLE` and push that to `main`. To go back, put the previous hash there.

The browser lets both versions reach the same storage. `site/edition.js` gives dev its own names, so it can't change the
stable version's transcripts, settings, models or offline copy. Anything new that is stored must use it too.

In the repository,
**Settings → Pages → Source** must be set to **GitHub Actions**.

## Uses

- [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0)
- [Cohere Transcribe 2 Nano, ONNX](https://huggingface.co/onnx-community/cohere-transcribe-2.0-nano-ONNX) (Apache 2.0)
- [Cohere Transcribe 2, ONNX](https://huggingface.co/onnx-community/cohere-transcribe-2.0-ONNX) (Apache 2.0)
- [Gemma 4 E2B](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX) and [E4B](https://huggingface.co/onnx-community/gemma-4-E4B-it-ONNX), ONNX (Apache 2.0)
- [Qwen 3.5 4B, ONNX](https://huggingface.co/onnx-community/Qwen3.5-4B-ONNX-OPT) (Apache 2.0)
- [Nemotron 3 Diarization, ONNX](https://huggingface.co/onnx-community/Nemotron-3-Diarization-ONNX) (OpenMDW 1.1).
  `site/diarize.js` follows the Apache 2.0 reference code in Hugging Face Transformers.
- [LAME](https://lame.sourceforge.io) (LGPL), for the MP3 files, as built by
  [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) (MIT)
- [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), the typeface, in `site/fonts` (SIL Open Font License 1.1)
