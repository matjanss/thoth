# Development

[Contents](README.md) · [Architecture](architecture.md)

## Run locally

    scripts/get-libraries.sh
    python3 -m http.server --directory site 8080

## Test

    node --test tests/*.test.mjs

The pictures in this documentation come from `node docs/screenshots.mjs`, or with names for some of them, such as `node docs/screenshots.mjs window dark`. It needs Playwright with Chromium, and Python with Pillow.

## Languages

The code and `site/index.html` hold the English texts. Each file in `site/lang` holds the translations of all of them, with the English text as the key.

- **A text in the code:** write `t('Stop')`, or ``t`${count} meetings` ``, which is `'{0} meetings'` in `site/lang`. Texts in `index.html` are found by themselves. `translate="no"` leaves a part alone.
- **A new or changed text:** add or change it in every file in `site/lang`. The tests name each one that is missing, no longer used, or without the same `{0}` or `<0>` as the English.
- **One word with two meanings**, such as minutes, needs two English texts.
- **What is stored or read by a language model stays English**, through `english()`, and is translated when it is shown. So a meeting looks right in every language.
- **A new language:** a file in `site/lang`, its name in `INTERFACES` in `site/i18n.js`, and the file in `site/sw.js`. `LIST=1 node tests/languages.test.mjs` prints all the texts.

## Kinds of summary

`site/summary-kinds.js` holds the built-in kinds and detail levels, and what the user's changes do to them. `site/summary.js` makes the request for the model out of a kind, a level and the fixed rules. `site/kinds.js` is the part in the settings. Of a changed built-in kind, Thoth stores only the fields that differ, so the other fields follow later versions.

## Rules that keep data in

- **A new worker** starts with `startWorker()` from `site/trusted.js`, and its address goes in the list there. It loads `net.js` or `shut.js` first, and needs a rule in `site/sw.js`.
- **A new model** goes in `site/models.js` with a fixed revision. `net.js` refuses every address that isn't in it.
- **Text that leaves through the clipboard** goes through `nameHider()` in `site/privacy.js` and `mayGoOut()` in `site/app.js`.
- **A new field of a meeting** gets its form in `site/shelf-items.js`, so that a damaged or foreign file in a folder can't break the page. If others may see it, add it to `toShare()` in `site/package.js` too.

## Publish

There are two versions on one site:

- Stable, at `/thoth/`: the commit named in the file `STABLE`
- Dev, at `/thoth/dev/`: the latest commit on `main`

A push to `main` deploys both with GitHub Actions, through `scripts/build.sh`, after the owner approves it on GitHub. So new work only changes dev.
To promote dev, put the full hash of the tested commit in `STABLE` and push that to `main`. To go back, put the previous hash there.

The browser lets both versions reach the same storage. `site/edition.js` gives dev its own names, so it can't change the
stable version's transcripts, settings, models or offline copy. Anything new that is stored must use it too.

No file or folder that Thoth makes has a space in its name: use `quietBase()` or `noSpaces()` in `site/format.js`.

What is stored of a meeting must be encrypted when the user chose that. `site/recordings.js`, `site/home.js` and `site/copies.js` do that by themselves, with the keys in `site/vault.js`. So store anything new about a meeting through them, and not in the settings, which are never encrypted.

This manual describes stable. Describe what is only in dev on a new page `docs/new-in-dev.md`, and move it to the other pages at the promotion. `docs/screenshots.mjs` makes the pictures of the dev version.

![A commit on main is tested and approved. Then dev gets it, and stable the commit named in STABLE](diagrams/versions.svg)

In the repository,
**Settings → Pages → Source** must be set to **GitHub Actions**.

## Licence

Thoth's own code and documentation are under the [Apache License 2.0](../LICENSE). That licence does not cover the parts
below, which others made: each keeps the licence named with it. The [notices](../NOTICE) go with any copy of Thoth.

## Uses

- [Transformers.js](https://github.com/huggingface/transformers.js) (Apache 2.0)
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT), which runs the models
- [Cohere Transcribe 2 Nano, ONNX](https://huggingface.co/onnx-community/cohere-transcribe-2.0-nano-ONNX) (Apache 2.0)
- [Cohere Transcribe 2, ONNX](https://huggingface.co/onnx-community/cohere-transcribe-2.0-ONNX) (Apache 2.0)
- [Gemma 4 E2B](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX) and [E4B](https://huggingface.co/onnx-community/gemma-4-E4B-it-ONNX), ONNX (Apache 2.0)
- [Qwen 3.5 4B, ONNX](https://huggingface.co/onnx-community/Qwen3.5-4B-ONNX-OPT) (Apache 2.0)
- [Nemotron 3 Diarization, ONNX](https://huggingface.co/onnx-community/Nemotron-3-Diarization-ONNX) (OpenMDW 1.1).
  `site/diarize.js` follows the Apache 2.0 reference code in Hugging Face Transformers.
- [LAME](https://lame.sourceforge.io) (LGPL), for the MP3 files, as built by
  [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) (MIT)
- [age-encryption](https://github.com/FiloSottile/typage) (BSD 3-Clause), for encrypting in the format [age](https://age-encryption.org). It is built on the
  [noble](https://paulmillr.com/noble/) libraries and [scure-base](https://github.com/paulmillr/scure-base) (MIT). `scripts/get-libraries.sh` checks them and puts them in one file with [esbuild](https://esbuild.github.io) (MIT)
- [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), the typeface, in `site/fonts` (SIL Open Font License 1.1)
- The [price of bitterballen in Den Haag](https://www.horecapi.nl/en/prices/bitterballen/den-haag) by Horecapi, in `site/price.json` ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
  Changed: only the last median is used. The GitHub workflow fetches it every Monday and at every push, with `scripts/get-price.mjs`. If that fails, the price in the repository stays. GitHub stops such weekly runs after 60 days without activity in the repository.
- The sample, `site/sample.mp3`: 88 seconds of meeting IS1008b (from 16:31) of the [AMI Meeting Corpus](https://groups.inf.ed.ac.uk/ami/corpus/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: cut out, made evenly loud, and saved as MP3.
