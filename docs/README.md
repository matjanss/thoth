# Thoth documentation

Thoth turns a meeting into a transcript that says who said what, and into a summary if you want one. It runs in your browser, there is nothing to install, and the audio stays on your computer.

**Open Thoth: [matjanss.github.io/thoth](https://matjanss.github.io/thoth/)**

![Thoth with an open transcript. The numbers are explained below.](images/window.webp)

| | | |
| --- | --- | --- |
| **1** | Record | Starts and stops a recording |
| **2** | Recording settings | What to record, language, text style and time limit |
| **3** | Recordings | The archive: all your meetings, with search, tags and documents |
| **4** | Recent | The last six meetings |
| **5** | Speech model | Which model is in use, and whether it is loaded |
| **6** | Settings | Saving, clean-up, models and more |
| **7** | Text, Subtitles, Summary | Three views of the same meeting |
| **8** | Transcript | Click a name to correct it, or a time to listen from there |
| **9** | Speakers | Fill in who is who |
| **10** | Download | The transcript, the audio, or everything in one file |
| **11** | Player | Listen back |
| **12** | Documentation | Opens these pages |

## Contents

**Using Thoth**

1. [Getting started](getting-started.md): browsers, the first download, your first transcript
2. [Recording](recording.md): a meeting in the room, a call in Teams or Webex, or a file you already have
3. [The transcript](transcript.md): naming speakers, correcting, listening back, downloading
4. [Summaries](summaries.md): on your own computer, or with another AI service
5. [Recordings](recordings.md): searching, tagging, preparing a meeting, documents
6. [Files and copies](files.md): saving automatically, the archive folder, passwords, from phone to computer
7. [Privacy and proof](privacy.md): automatic clean-up, taking out names, signatures
8. [All settings](settings.md)
9. [Problems and limits](problems.md)

**Being tried out**

- [New in dev](new-in-dev.md): correcting words, marking moments, off the record, asking questions, photos, a mind map, minutes in Word, and more

**How it works**

10. [Architecture](architecture.md): how the parts work together, what is stored where, and **exactly what does and doesn't go over the internet**
11. [Development](development.md): running it yourself, publishing, and the software it uses

## In short

- Audio, transcripts, names, summaries and documents are not sent anywhere. Thoth contacts two places: GitHub, which hosts the page, and Hugging Face, for the models, after you agree.
- It works without a connection after the first use.
- It understands 14 languages and can switch between them within a meeting, for example between Dutch and English.
- It needs a browser with WebGPU: Edge or Chrome, or Firefox or Safari on a Mac.
- Thoth is a demo. The models make mistakes, so check names, numbers and decisions against the audio.

The meetings and people in the pictures are made up.
