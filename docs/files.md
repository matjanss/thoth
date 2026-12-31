# Files and copies

[Contents](README.md) · Previous: [Recordings](recordings.md) · Next: [Where your data is](storage.md)

## Saving a meeting as a file

Open a meeting, and press **Download > Everything**.

<img src="images/save-as-file.webp" width="520" alt="Saving a meeting as a file">

You get one ZIP file, which opens on any computer, without Thoth:

```
Thoth 2026-12-15 10.00.zip
├── transcript.md
├── transcript-first-version.md   only if you corrected words
├── summary.md
├── recording.mp3
├── photos/
├── documents/
│   ├── document.docx
│   └── …
├── meeting.json          everything Thoth knows about the meeting
└── signature/            to check that nothing was changed
```

With several meetings in one file, each has its own folder. One file can hold 4 GB.

### For yourself or for someone else

Thoth asks for whom the file is:

- **For me: everything.** That is also your agenda, notes, marks, questions with their answers, tags, and earlier versions of the text.
- **For someone else: without my own notes.** This holds the transcript as it is now, the summary, and the audio, documents and photos if you want them. The audio still has everything that was said. The name of the audio file that you once opened is left out.

### File names

The files are called *Thoth* with the date and time, without the title, because [your browser can send the name of a file to its maker](storage.md#what-your-browser-tells-its-maker-about-files). That can go for names inside a ZIP too, so documents such as Word files get a plain name there, like `document.docx`. PDF files, texts and pictures keep theirs. Thoth still knows the title and the real names when you add the file again.

**Put the title of the meeting in file names**, in **Settings > Saving**, puts the title and those names back.

### With a password

Fill in a password of at least 10 characters, and the file is encrypted. It then ends in `.thoth`, and only Thoth can open it. **Nobody can recover it if you forget the password.** Use one for anything that goes by e-mail or through a cloud service.

## Saving automatically

Choose in **Settings > Saving > Save automatically**. This is for computers.

<img src="images/settings-saving.webp" width="560" alt="The settings for saving automatically">

| Choice | What happens when a transcript is done |
| --- | --- |
| **Off** | Nothing. You save what you want to keep |
| **To Downloads** | The browser downloads the ZIP file. Later changes are not in it |
| **To an archive folder you choose** | The ZIP file goes to your folder, and follows the changes you make in Thoth. [Only in Edge and Chrome](browsers.md#saving-to-a-folder) |

If that folder is synchronised, for example with OneDrive or iCloud, the files leave your computer. Choose a folder that isn't, if you don't want that.

The browser sometimes asks for permission for the folder again. Thoth then shows a message in the side panel with an **Allow** button, and saves what was waiting.

Files from before 31 December 2026 have the title in their name. Each gets its new name the next time that meeting changes.

With **Also keep saved meetings in Thoth** off, a meeting leaves Thoth once it is in the folder and you open another one.

### Rebuilding from the folder

The folder is also your safety net. If the browser's data is cleared, or you get a new laptop:

1. Choose the folder again under **Save automatically**.
2. Thoth reports the meetings it finds. Press **Look at them**, and add them.

**Rebuild from this folder** reads everything in it again, also what you deleted in Thoth before.

To have Thoth itself work from a folder, with the models and settings in it too, see [Keep everything in a folder](storage.md#keep-everything-in-a-folder).

## Adding a file to Thoth

Press **Add from file** under Recordings, or drop the file on the window. Thoth shows what is in it, and whether it was changed since it was signed:

<img src="images/add-from-file.webp" width="560" alt="Adding a meeting from a file">

A meeting that you already have is skipped, unless the one in the file is newer. Then you choose:

- **Add as a separate copy:** your own meeting stays as it is. Thoth suggests this, unless this browser signed the file itself.
- **Replace with the one in the file:** what the file doesn't hold, such as your audio, notes and documents, stays.

For the switch *I recognise this key*, see [Signatures](privacy.md#signatures).

A recording from a phone is transcribed by itself. See [On a phone](phone.md).

## Deleting a file after adding it

When a file is in Thoth, you may not need it in your Downloads folder any more. In Edge and Chrome, Thoth then offers **Delete the file from this computer**. That goes for meetings and photos from your phone, documents and audio files, whether you drop or choose them.

- Thoth only offers it when everything in the file has arrived, and checks that again just before deleting. If the file changed in the meantime, it stays.
- Your browser asks first whether Thoth may change the file. In Chrome, the button for yes says **Save changes**.
- Deleting is for good: the file doesn't go to the bin.
- Of a photo, Thoth keeps a copy of at most 2400 pixels a side, without camera data. Of an audio or video file, it keeps an MP3 of lower quality. Press **Keep** if you want the original.
- Thoth never offers it for files in your archive folder, or for a meeting file that it can't vouch for, such as one without a signature.

Safari and Firefox don't let a page delete a file. After adding a file with meetings, Thoth reminds you there that you can remove it yourself.

Until 30 December 2026, Thoth had a mistake: sound and photos that came from a ZIP file could be lost if you moved, changed or deleted that ZIP. Thoth now keeps its own copy, and also makes one of what you added before. If it is too late for a meeting, Thoth says so.

## Minutes in Word or PDF

**Download > Minutes** shows minutes with the title, date, attendees, summary, a signature line and the photos. The transcript can go along as an appendix. **Save as Word** makes a `.docx` file, and **Save as ODT** an [OpenDocument](#open-formats) one. **Print or save as PDF** opens the print window of your browser, where you can choose PDF. The headings are in Dutch or English.

## Open formats

Nobody needs a paid program for what comes out of Thoth. Next to Markdown, plain text and subtitles, **Download** has:

| File | What is in it | Opens in |
| --- | --- | --- |
| Transcript `.odt` | The text, with speakers, marked moments and photos | LibreOffice, and other programs for OpenDocument |
| Transcript `.ods` | A row for each turn, with start, end and speaker. Filter on one speaker, or calculate with the times | The same |
| Summary `.odt` | The summary with its headings, lists and tables | The same |
| Summary, tables `.ods` | Each table of the summary on its own sheet, such as the action items. Only there if the summary has a table | The same |
| Minutes `.odt` | The same as the Word file | The same |
| Mind map `.mm` | The map, to change it further | Freeplane |
| Mind map `.opml` | The same as an outline | Outliners and mind map programs that read OPML |

OpenDocument is an international standard, ISO/IEC 26300. The headings are in Dutch if the meeting was, and otherwise in English.

It also works the other way: a summary can use the text of `.odt`, `.ods` and `.odp` files that you add to a meeting.
