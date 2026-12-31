# Thoth documentation

Thoth turns a meeting into a transcript that says who said what, and into a summary if you want one. It runs in your browser, there is nothing to install, and the audio stays on your computer.

**Open Thoth: [matjanss.github.io/thoth](https://matjanss.github.io/thoth/)**

> **Thoth is an early beta version.** Parts of it may change or stop working. Meetings you have recorded will probably not be affected by future changes, but there is no guarantee. **For the time being, keep what you really need outside Thoth, such as your reports and minutes.** Thoth makes it easier to write them. It was never designed as a system to store them.

> **Which browser?** Edge or Chrome, if you can choose. Firefox and Safari can't record the sound of a Teams or Webex call, and can't save to a folder you choose. See [what works in which browser](browsers.md).

## How it goes

![Record, let Thoth write the transcript, check it, get a summary, and keep the report outside Thoth](diagrams/overview.svg)

Press [Record](recording.md), or drop a file. [Check the names and the words](transcript.md) in the transcript. Have a [summary](summaries.md) or [minutes](files.md#minutes-in-word-or-pdf) made, and save the result where you keep your other documents.

## The window

![Thoth with an open transcript. The numbers are explained below.](images/window.webp)

| | | |
| --- | --- | --- |
| **1** | Record | Starts a recording |
| **2** | Recording settings | What to record, language, text style and time limit |
| **3** | Recordings | The archive: all your meetings, with search, tags and documents |
| **4** | Recent | The last six meetings |
| **5** | Settings | Models, word list, storage, clean-up, language and more |
| **6** | Documentation | Opens these pages |
| **7** | Back | To the list of recordings. The pen next to the title renames the meeting |
| **8** | Tabs | The text, subtitles, summary, questions and details of the same meeting |
| **9** | Transcript | Click a name to correct it, or a time to listen from there |
| **10** | Speakers | Fill in who is who |
| **11** | Download | Every file: transcript, summary, minutes, mind map, audio, or everything in one |
| **12** | More | Prepare the next meeting, transcribe again, take out names, remove audio, delete |
| **13** | Player | Listen back |

## Contents

**Using Thoth**

1. [Getting started](getting-started.md): the first download, your first transcript, your language
2. [Browsers](browsers.md): **what works in Edge, Chrome, Firefox and Safari, what doesn't, and why**
3. [Recording](recording.md): a meeting in the room, a call in Teams or Webex, or a file you already have. Marking moments, off the record, notes and the agenda
4. [The transcript](transcript.md): naming speakers, correcting, photos, asking questions, downloading
5. [Summaries](summaries.md): on your own computer, or with another AI service. Also the mind map. And [writing your own](writing-summaries.md): the texts behind the kinds and detail levels, with examples
6. [Recordings](recordings.md): searching, tagging, preparing a meeting, merging parts, asking all meetings
7. [Files and copies](files.md): a copy of every meeting, passwords, minutes in Word or PDF, open formats
8. [Where your data is](storage.md): keeping everything in a folder, encryption with a recovery key, and what takes up space
9. [Privacy and proof](privacy.md): automatic clean-up, taking out names, signatures, the receipt
10. [On a phone](phone.md): the pocket recorder. Start with the **[walk-through](pocket-recorder.md)**: recording, taking photos, and bringing both to your computer, step by step
11. [Extras](extras.md): bingo, the price of a meeting, and other fun
12. [All settings](settings.md)
13. [Problems and limits](problems.md)

**How it works**

14. [Architecture](architecture.md): how the parts work together, what is stored where, and **exactly what does and doesn't go over the internet**
15. [Development](development.md): running it yourself, publishing, and the software it uses

## In short

- Audio, transcripts, names, summaries and documents are not sent anywhere. Thoth contacts two places: GitHub, which hosts the page, and Hugging Face, for the models, after you agree.
- It works without a connection after the first use.
- It understands 14 languages and can switch between them within a meeting, for example between Dutch and English.
- It needs a browser with WebGPU. Edge and Chrome can do everything. [Firefox and Safari can do less](browsers.md).
- Thoth is an early beta version. The models make mistakes, so check names, numbers and decisions against the audio.

The meetings and people in the pictures are made up.
