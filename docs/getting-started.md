# Getting started

[Contents](README.md) · Next: [Recording](recording.md)

## What you need

| Computer | Browser |
| --- | --- |
| Windows | Edge or Chrome |
| Mac | Edge, Chrome, Firefox or Safari |
| iPhone | Safari, with [limits](problems.md#on-a-phone) |

Thoth uses the graphics chip of your computer through WebGPU, a feature of current browsers. Without it, transcribing would be far too slow, so Thoth then says that it can't work:

![The message in a browser without WebGPU](images/no-webgpu.webp)

If you see this in a current browser, check that hardware acceleration is switched on in the browser's settings. On a managed laptop your organisation may have switched it off.

Only Edge and Chrome can record the sound of a call, and save to a folder you choose.

## The first time

1. Open [matjanss.github.io/thoth](https://matjanss.github.io/thoth/).

   ![The start screen](images/start.webp)

2. Press **Download models**, at the bottom left. Thoth first says what it wants to download, from where, and what the other side gets to see:

   <img src="images/ask-download.webp" width="520" alt="The question before a download">

3. Press **Download**. It is about 450 to 630 MB, depending on your graphics chip. This is needed once.

   <img src="images/downloading.webp" width="320" alt="The progress of the download">

When the dot next to the model turns green, Thoth is ready. If you skip this step, Thoth asks as soon as you press Record.

## Your first transcript

- **With a sample:** press **Try a sample**. It is a minute and a half of an English meeting with three people, about a remote control that listens to your voice.
- **With your own voice:** press **Record**, allow the microphone, say something, and press **Stop recording**.
- **With a recording you have:** drop the audio or video file on the window.

While Thoth writes, you see how far it is. Every part appears as soon as it is done:

![Thoth is writing a transcript](images/transcribing.webp)

## Every next time

The models are loaded from your computer when they are needed. That takes a moment, without a download. Thoth also opens without an internet connection.

To have Thoth in a window of its own, use *Install* or *Apps* in the menu of Edge or Chrome, or *File > Add to Dock* in Safari. In Safari, the app in the Dock starts with an empty archive, so [save your meetings to a file](files.md) first.

Thoth follows the light or dark appearance of your computer:

![Thoth in dark mode](images/dark.webp)
