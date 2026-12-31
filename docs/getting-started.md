# Getting started

[Contents](README.md) · Next: [Browsers](browsers.md)

## What you need

| Computer | Browser |
| --- | --- |
| Windows | Edge or Chrome. Firefox works too, with limits |
| Mac | Edge or Chrome. Firefox (Apple silicon) and Safari (macOS 26 or later) work too, with limits |
| Phone or tablet | Safari or Chrome, as a [pocket recorder](pocket-recorder.md) |

Thoth uses the graphics chip of your computer through WebGPU, a feature of current browsers. Without it, transcribing would be far too slow, so Thoth then says that it can't work:

![The message in a browser without WebGPU](images/no-webgpu.webp)

If you see this in a current browser, check that hardware acceleration is switched on in the browser's settings. On a managed laptop your organisation may have switched it off.

**Only Edge and Chrome can record the sound of a call, and keep your meetings in a folder you choose.** [What works in which browser](browsers.md) has the whole list, with the reasons.

## The first time

1. Open [matjanss.github.io/thoth](https://matjanss.github.io/thoth/).
2. Read the **security and privacy notice**. It says that Thoth is an early beta version, what it does with your data, what it doesn't promise, and what you shouldn't use it for. You go on after you tick that you agree. At the top you can choose the language of Thoth. If the notice changes, Thoth shows it again. You can read it any time under **Settings > About**.

   <img src="images/notice.webp" width="560" alt="The security and privacy notice, with a choice of language and a box to tick">

3. Choose where Thoth keeps your meetings. In Edge and Chrome, that can be a folder on your computer. Thoth creates a sub-folder there, called *Thoth-data*. **Not now** keeps everything in the browser. You can change this later. See [Where your data is](storage.md).

   <img src="images/where.webp" width="480" alt="Where should Thoth keep your meetings? Choose a folder, or not now">

4. Press **Download**, on the start screen:

   ![The start screen](images/start.webp)

   Thoth first says what it wants to download, from where, and what the other side gets to see:

   <img src="images/ask-download.webp" width="520" alt="The question before a download">

5. Press **Download** once more. It is about 450 to 630 MB, depending on your graphics chip. This is needed once.

   <img src="images/downloading.webp" width="320" alt="The progress of the download">

If you skip the download, Thoth asks as soon as you press Record.

## Your first transcript

- **With a sample:** press **Try a sample**. It is a minute and a half of a real meeting in English, and comes with Thoth.
- **With your own voice:** press **Record**, allow the microphone, say something, and press **Stop recording**.
- **With a recording you have:** drop the audio or video file on the window.

While Thoth writes, you see how far it is. Every part appears as soon as it is done:

![Thoth is writing a transcript](images/transcribing.webp)

## Keep the result somewhere else

![Record, let Thoth write the transcript, check it, get a summary, and keep the report outside Thoth](diagrams/overview.svg)

Thoth is an early beta version. It helps you to write minutes and reports, and it wasn't designed to store them. So when a report is done, save it with **Download**, and put it where you keep your other documents. See [Minutes in Word or PDF](files.md#minutes-in-word-or-pdf).

## Every next time

The models are loaded from your computer when they are needed. That takes a moment, without a download. Thoth also opens without an internet connection.

To have Thoth in a window of its own, use *Install* or *Apps* in the menu of Edge or Chrome, or *File > Add to Dock* in Safari. In Safari, the app in the Dock starts with an empty archive, so [save your meetings to a file](files.md) first.

Thoth follows the light or dark appearance of your computer:

![Thoth in dark mode](images/dark.webp)

## Your own language

![Thoth in Dutch](images/languages.webp)

Thoth itself speaks Dutch, English, French, German, Italian and Spanish. It follows the language of your browser, and English if that is another one. To choose, go to **Settings > Language**. Thoth then opens again in that language. Dates, numbers and prices follow it too.

It changes the interface only. Your transcripts and summaries stay in their own language, and so do the names you gave. The headings in minutes and OpenDocument files, the bingo phrases, the words that point to a category, and this manual are not translated.
