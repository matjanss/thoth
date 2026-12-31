# Architecture

[Contents](README.md) · Previous: [Problems and limits](problems.md)

This page explains how Thoth works, for anyone who has to judge whether it is safe to use, or who wants to change it. The names of files are those in [`site/`](../site).

- [In one minute](#in-one-minute)
- [What goes over the internet](#what-goes-over-the-internet)
- [What stops everything else](#what-stops-everything-else)
- [What you have to trust](#what-you-have-to-trust)
- [The parts](#the-parts)
- [From sound to transcript](#from-sound-to-transcript)
- [A call: two tracks](#a-call-two-tracks)
- [Summaries](#how-a-summary-is-made)
- [What is stored where](#what-is-stored-where)
- [Signatures and encryption](#signatures-and-encryption)
- [The stable and the dev version](#the-stable-and-the-dev-version)
- [Checking it yourself](#checking-it-yourself)

## In one minute

Thoth is a set of static files: HTML, CSS and JavaScript. **There is no server that belongs to Thoth**, no account, no database elsewhere, no statistics and no cookies. GitHub Pages hands out the files, and from then on everything runs in the browser on your computer. The models are ordinary files too: the browser downloads them once, stores them, and runs them on your own graphics chip.

## What goes over the internet

![Page files come in at every visit and models once. Everything about your meetings has no route out.](diagrams/internet.svg)

### This does

| When | With whom | What comes in | What they get to see | Asked first? |
| --- | --- | --- | --- | --- |
| You open the page | GitHub Pages, `matjanss.github.io` | About 95 small files, 0.6 MB together, and a second copy for offline use. Next time the browser asks for each file whether it has changed | Your internet address, browser type, language and the time, as with any website | No, this is opening the page |
| A model is loaded for the first time | GitHub Pages | The libraries that run models, up to 30 MB, stored afterwards | The same | No |
| You record or save | GitHub Pages | A few program files, such as the MP3 maker, if they are needed for the first time or may have changed | The same. The name of a file such as `tap.js` shows that this function was started | No |
| You download a speech model | Hugging Face, `huggingface.co`, and its download servers, `*.hf.co` | 450 to 630 MB, or 1.7 to 2.4 GB for the full model, including the model for speakers | Your internet address, browser type, and which model | **Yes, every time** |
| You download a summary model | The same | 2.8 to 4.9 GB, in parts of 64 MB | The same | **Yes, every time** |
| You choose *Try a sample* | GitHub Pages | One recording of 0.5 MB | As when opening the page | No, this is your click |
| You click a link, such as *Documentation* | The site of that link, such as `github.com` | A web page, in a new tab or instead of Thoth | What any website sees. Not that you came from Thoth | Your click |

All of these are requests to *get* a file. They hold the address of that file and nothing about your meetings. To Hugging Face no cookies are sent. The browser can add the address of the site, `https://matjanss.github.io`, but nothing about the page or the meeting.

### This does not

| | Where it is instead |
| --- | --- |
| Audio, from the microphone, a call or a file | In memory while recording, then in the browser's database, or in the folder you chose |
| The picture of a shared screen or tab | Nowhere. It is stopped at once |
| Transcripts, titles, notes, tags, search words | Database, or only in memory for search words |
| Names of speakers | Database |
| Voice profiles | Nowhere. Thoth makes none |
| Summaries, and the text a model on this computer reads | Database, and memory |
| Documents that you add | Database |
| Passwords of files | Memory, until the file is made or opened |
| The private key for signatures | Database. The browser never gives it out, not even to Thoth |
| Password and recovery key of [encryption](storage.md#encryption) | The password and recovery key: nowhere. Your own key is stored encrypted, and is in memory while Thoth is open |
| Settings | Local storage |
| Errors, use, statistics | Nowhere. Thoth doesn't collect them |

### This only does if you do it

Thoth can't control what happens with something once you take it out:

- **Files you save** are ordinary files. In a folder that OneDrive, iCloud or something similar synchronises, they go to that service.
- **Text you copy** is on the clipboard. Windows and macOS can share the clipboard with your other devices, if you switched that on.
- **The name of a saved file** can go to the maker of your browser, to check whether the file is safe. So Thoth [leaves the title out of it](storage.md#what-your-browser-tells-its-maker-about-files).
- **An external AI service** gets what you paste or upload there. Thoth doesn't open the service and doesn't see the answer.

### Around Thoth

Some things are outside its reach. In a Teams or Webex call, the call itself goes through those services as always. The browser, its extensions and the operating system have connections of their own, and an extension that may read every page can also read Thoth. Thoth switches off the spelling check, text prediction and translation of the browser, because some of these send the text to its maker. The network of your organisation can see *that* you visit `matjanss.github.io` and `huggingface.co`.

### Measured

These claims come from the code, and were checked on the public site on 29 December 2026 in Chromium, with the version of that day, by recording every request of the page, its workers and its service worker:

| Step | Requests to GitHub Pages | Requests to Hugging Face | Requests elsewhere |
| --- | --- | --- | --- |
| Opening the page | Yes, files of Thoth | None | None |
| Downloading the sample and Nano, after two times yes | Yes, files of Thoth | Yes, the sample (now served by Thoth itself) and model files | None |
| Transcribing the sample | None | None | None |
| A next visit, loading the stored models | Yes, files of Thoth | None | None |
| Recording | Yes, files of Thoth | None | None |
| Searching, and saving a ZIP file | None | None | None |

Every request was a `GET` without content, and without cookies. After that the connection was switched off: Thoth still opened, loaded its models, recorded, and saved a ZIP file. The summary models were not part of this measurement.

## What stops everything else

It isn't only a promise in the code. There are four layers:

![A download needs your yes, and then the guard opens for that download only. All other addresses are refused.](diagrams/guards.svg)

1. **The question.** Every download from another site goes through one function, `askFirst()` in [`app.js`](../site/app.js). The answer is not remembered.
2. **The guard in the workers.** [`net.js`](../site/net.js) replaces the browser's own `fetch` before anything else in the workers with models is loaded, so also before the libraries. It throws an error for every other site, and the other ways to open a connection are removed there. Only while an allowed download lasts does it let requests to `huggingface.co` through, and only for files of the models in [`models.js`](../site/models.js), in one fixed version and with nothing sent along. If a stored model turns out to be incomplete, Thoth therefore asks again instead of quietly downloading it.
3. **The rule in the page.** A Content Security Policy at the top of [`index.html`](../site/index.html) makes the browser itself refuse connections, scripts, forms and embedded pages from anywhere else than Thoth's own site. The page itself can't contact Hugging Face either. It also refuses to turn text into code (Trusted Types), in browsers that know that rule.
4. **The rule in the workers.** A worker doesn't follow the rule of the page, so [`sw.js`](../site/sw.js) gives it one of its own: only Thoth's own site, and for the workers with models also the folder of the models on `huggingface.co`, and `*.hf.co`. No worker starts before this rule is there, except in a browser that doesn't allow it, for example in a private window. It also forbids other sites to show Thoth inside a page of theirs, and [`start.js`](../site/start.js) refuses that too.

Two ways out remain for hostile code *in the page itself*. It could open another address, with text in it. And it could use WebRTC, the technique for video calls: Thoth removes that, but such code can get it back. Browsers have no rule to forbid either. We found no way to get such code into the page.

Links are ordinary links: they open when you click them.

## What you have to trust

- **The code that is served.** The page comes from GitHub at every visit with a connection. Whoever can change this repository can change what Thoth does. The code is public and is served as it is here. Publishing only fills in a version name.
- **The addresses that are allowed.** The policy lets the workers with models reach Thoth's own site and the models on Hugging Face. That Thoth sends nothing about you there is a matter of the code, not of the policy.
- **The libraries.** Transformers.js, ONNX Runtime, LAME and age-encryption are served by Thoth's own site, in fixed versions with a fixed checksum. See [`get-libraries.sh`](../scripts/get-libraries.sh).
- **The models.** They are data, and can't use the network by themselves. Each has a fixed version. Thoth doesn't check their content after the download.
- **The computer.** Thoth only encrypts its storage if you [switch that on](storage.md#encryption). Otherwise anyone who can use your account on this computer can open Thoth and read your meetings. Encryption doesn't help against a program that watches while Thoth is open. Disk encryption and locking your screen protect you too.

An organisation that wants more certainty can put the files on a web server of its own. Then only the models still come from Hugging Face.

## The parts

![The page works with three workers, an audio thread and a service worker, all in the browser.](diagrams/components.svg)

| Part | Files | What it does |
| --- | --- | --- |
| The page | `index.html`, `style.css`, `app.js`, `library.js` | Everything you see. Starts the rest |
| Archive | `meetings.js`, `archive.js`, `recordings.js`, `labels.js`, `documents.js`, `privacy.js`, `merge.js`, `merge-meetings.js` | Storing, searching, tagging, cleaning up and merging |
| Storage | `storage.js`, `home.js`, `home-door.js`, `home-settings.js`, `shelf-items.js`, `model-files.js`, `moving.js`, `vault.js`, `vault-door.js`, `windows.js` | What takes up space, keeping everything in a folder, and encryption |
| Recording | `audio.js`, `tap.js`, `live.js`, `quiet.js`, `desk.js`, `agenda.js`, `notes.js`, `floating.js` | Microphone and call, the text while recording, silence, and the agenda and notes next to it |
| Text and summary | `words.js`, `moments.js`, `photos.js`, `kinds.js`, `summary-kinds.js`, `mindmap.js`, `parked.js`, `brief.js`, `ask.js`, `ask-all.js` | Corrections, marks, photos, kinds of summary, and questions |
| Languages | `i18n.js`, `lang/` | The interface in six languages |
| Speech worker | `worker.js`, `diarize.js`, `calls.js`, `format.js` | From sound to text with speakers |
| Summary worker | `writer.js`, with `summary.js` for the instructions | From transcript to summary |
| MP3 worker | `mp3.js`, `mp3-worker.js` | Makes the MP3 |
| Files | `package.js`, `zip.js`, `lock.js`, `seal.js`, `hash.js`, `folder.js`, `copies.js`, `minutes.js`, `word.js`, `opendocument.js`, `map-files.js` | ZIP files, passwords, signatures, the copies in a folder, minutes and open formats |
| Start | `start.js`, `terms.js` | Opens Thoth: first the security and privacy notice, then the folder and the password |
| Receipt | `witness.js`, `receipt.js` | Counts what Thoth contacts |
| Network | `net.js`, `shut.js`, `trusted.js`, `engine.js`, `sw.js` | The guard, the start of the workers, the stored models and the offline copy |

A worker runs next to the page, so the page stays usable during heavy work. There are two workers for models, because ending one is the only sure way to get its memory back. The speech models leave memory before a summary model loads, and the other way round.

The program is plain JavaScript without a framework. The models run in [ONNX Runtime](https://onnxruntime.ai) through [Transformers.js](https://github.com/huggingface/transformers.js), on the graphics chip with WebGPU. Their numbers are rounded to 4 bits, which makes them small enough for a laptop. Chips that can calculate in half precision get a smaller version of the speech models.

## From sound to transcript

![A recording becomes an MP3 for listening back, and sound at 16 kHz for the two models.](diagrams/recording.svg)

1. **Two versions of the sound.** The MP3 is made *while* you record, at the full quality of the microphone. For the models, the sound becomes mono at 16,000 samples per second.
2. **Who speaks when.** Nemotron 3 Diarization reads about 30 seconds at a time, and remembers the clearest moments of every voice so far, to recognise it later in the same recording. For each hundredth of a second it gives the chance that each of eight voices is heard. Voices are numbered in the order in which they first say something. This memory is gone when the transcript is done.
3. **What is said.** Cohere Transcribe gets the sound in parts of at most 35 seconds, cut at quiet moments. Each part gives text, the language, and the start and end of every word.
4. **Joining.** Every word gets the speaker who is heard at that time. Where the speaker changes, a new paragraph starts. If two people talk at once, the current speaker goes on, unless the other is clearly the main one.
5. **Saving.** Each part is saved as soon as it is written. The recording is saved and signed when it ends.

If the model for speakers doesn't work, the transcript is still made, without speakers.

**Text while recording** uses the same models. `tap.js` passes the sound on, and `live.js` cuts it at pauses, in parts of up to 25 seconds. After you stop, only the last parts and the speakers have to be done.

An opened file follows the same path. Its MP3 is made from the 16 kHz sound, and the file itself is not changed.

## A call: two tracks

![The microphone and the call are transcribed apart and merged by time.](diagrams/call.svg)

Your microphone and the call are recorded at the same time by the same clock, and transcribed apart. So people who talk at once don't garble each other, and nobody on your side is taken for someone on the other.

Without headphones, the microphone also hears the call. A phrase of three words or more is left out if most of its words were said in the call at the same moment. Short answers such as “yes” stay, because people do say those at the same time.

A recording is also stored in pieces while it runs, so that little is lost if the browser stops. The stored recording holds both sides in one track. That saves space, but an older call can't be split again.

## How a summary is made

![On this computer a model writes the summary. For an external service you carry the text there yourself.](diagrams/summary.svg)

`summary.js` puts together one text: the instructions for the kind of summary you chose, rules such as “use only what is in the transcript”, the agenda, template and other documents you switched on, and the transcript.

- **On this computer** the transcript goes in a shorter form, because reading takes a small model long. The model reads 512 tokens (pieces of words) at a time, so that a long meeting fits in memory. The limit is 32,000 tokens for instructions, documents and transcript together. The model always takes the most likely next word, so there is no chance involved. Then it reads its own summary to suggest a title, a category and tags.
- **For an external service** the same kind of text goes to the clipboard or into a file. That is where Thoth's part ends.

Without a language model, the category and tags come from word lists, from how often words occur, and from your earlier choices (`labels.js`).

## What is stored where

All of this is on your own disk, in the profile of your browser, unless you chose a folder. Only pages from `matjanss.github.io` can reach it. That goes for every page at that address, so also for other projects that the owner of this repository might publish there.

| Storage | What is in it | Until when |
| --- | --- | --- |
| Database (IndexedDB) `thoth-recordings` | **Meetings:** title, date, names, tags, the agenda and notes with their times, marks, off the record times, ticked actions, parked points, the receipt and so on | You delete the meeting, or the clean-up does. A phone keeps the last 20, and what was never sent |
| | **Texts:** transcript with the time of every word, the summary, the first version of the text, answers, haiku and translations. After *Transcribe again*, also the version before, until the names or the meeting are removed. There is no button to show it yet | As above |
| | **Recordings:** the MP3, about 58 MB per hour, and the waveform | As above, or *Remove audio* |
| | **Documents** and photos | As above |
| | **Parts of a running recording**, every 5 seconds | The recording is saved |
| | **Choices:** the key for signing, the folder for copies, which files in it were seen, the settings of the archive, what was removed | You clear the browser's data |
| Cache storage | The page and libraries, for use offline | The next version, or you clear the browser's data |
| | The models | You remove them in the settings |
| Local storage | The other settings, including your own instructions for summaries, the word list and the bingo phrases | You clear the browser's data |
| Session storage | A random name for the tab, and whether a summary is being written | You close the tab |
| Your folder for everything, *Thoth-data* | Only if [you chose one](storage.md#keep-everything-in-a-folder): the meetings, texts, recordings, documents, models and a copy of the settings, instead of in the browser. The key for signing stays in the browser | You delete it |
| Your folder with copies | A folder per meeting, only if you chose one | You delete the meeting or the copy, or the clean-up does if you allowed that |

Browsers may delete stored data when the disk is full, and Safari also after about a week without a visit. Thoth asks the browser not to, and shows in the settings whether it agreed.

## Signatures and encryption

![A list of SHA-256 codes is signed with a key that stays in the browser.](diagrams/signing.svg)

**Signatures.** The browser makes a pair of keys (ECDSA, P-256) and marks the private one as not extractable: Thoth can sign with it, but can't read it. For every recording and every ZIP, Thoth makes a list with the SHA-256 code of each file, the date and the name of the signer, and signs that list. The ZIP holds the list, the signature and the public key, so anyone can check them:

```sh
openssl dgst -sha256 -verify signature/contents-key.pem -signature signature/contents.sig signature/contents.txt
sha256sum -c signature/contents.txt
```

The code of a key, such as `8E0D 0850 9961 1017`, is the start of the SHA-256 of the public key. After the browser's data is cleared, Thoth makes a new key. [What a signature proves](privacy.md#signatures), and what it doesn't, is in the part about privacy.

**Passwords.** A file with a password is encrypted with AES-256-GCM. The key comes from the password through PBKDF2 with SHA-256, 600,000 rounds and a random salt. The file is encrypted in pieces of 4 MB, and each piece holds its number and whether it is the last. So pieces can't be moved, left out or added without Thoth noticing.

![The password opens your key, and that opens your meetings. The recovery key opens them without the password.](diagrams/encryption.svg)

**Encrypted storage.** With [encryption](storage.md#encryption) on, each file is in the open format [age](https://age-encryption.org), for two keys: your own and the recovery key. Both combine ML-KEM-768 with X25519, and are the hybrid keys of age 1.3 and later. Your own key is stored encrypted: once with your password, through scrypt, and once for the recovery key. The recovery key itself isn't stored. A file is encrypted with ChaCha20-Poly1305 and grows by about 3 KB. The signatures are not post-quantum.

**Files from others.** Thoth takes over only fields it knows, in the form it expects. Documents of a kind that could run as a program in the page, such as HTML, are never opened in the browser, only downloaded.

## The stable and the dev version

![A commit on main is tested and approved. Then dev gets it, and stable the commit named in STABLE](diagrams/versions.svg)

There are two versions on one site: [stable](https://matjanss.github.io/thoth/) and [dev](https://matjanss.github.io/thoth/dev/), where new things are tried first. They look alike, but dev has an orange label. Each has its own storage and its own models, so what you do in one doesn't change the other.

A push to `main` runs the tests, and after the owner approves it, GitHub Actions publishes both. The file [`STABLE`](../STABLE) names the commit that is the stable version. See [Development](development.md#publish).

## Checking it yourself

1. **Watch the traffic.** Open the developer tools of the browser (F12), choose *Network*, and use Thoth. In the column *Domain* you only see `matjanss.github.io`, and `huggingface.co` with `*.hf.co` during a download you allowed.
2. **Pull the plug.** Once the models are stored, switch off the network, reload Thoth, and record something. It works, so it doesn't need anyone.
3. **Read the code.** Search [`site/`](../site) for `fetch(`. Outside the libraries there are few places: the sample and the weekly price of bitterballen in `app.js`, the parts of the summary models in `writer.js`, the offline copy in `sw.js`, and the guard in `net.js`.
4. **Read the storage.** In the developer tools, *Application* (Edge and Chrome) or *Storage* (Firefox and Safari) shows everything Thoth keeps.

The pictures in this documentation are made by [`screenshots.mjs`](screenshots.mjs), with the real page, made-up meetings, and stand-ins for the models.
