# The transcript

[Contents](README.md) · Previous: [Recording](recording.md) · Next: [Summaries](summaries.md)

![A transcript with three speakers](images/transcript.webp)

The languages, the number of words, the model and how fast it went are on the **Details** tab. “9.4 times real time” means that an hour of sound took a bit more than six minutes.

## Naming the speakers

Thoth tells up to eight voices apart and numbers them in the order in which they first speak. It doesn't know who they are, and it doesn't recognise people from an earlier meeting.

1. In the **Speakers** panel, press the play button. You hear the longest turn of that speaker.
2. Type the name. It changes everywhere in the transcript.

If one person was taken for two, give both the same name. In a call, the panel also says on which side a speaker was: *microphone* or *call*.

## Correcting who said something

**A whole paragraph:** click the name above it, and choose who said it, or add someone.

<img src="images/who-said-this.webp" width="520" alt="Choosing who said a paragraph">

**A part of a paragraph:** select the words, and press **Who said the selected words?**.

![Selected words in a paragraph](images/select-words.webp)

**Undo correction** appears next to the tabs after a correction, and takes back one correction at a time.

## Correcting the words

Point at a paragraph and press the pen next to the time. **Enter** saves, **Escape** cancels, and an empty paragraph disappears. **Undo correction** takes it back.

The words you leave alone keep their time, so subtitles and listening back still fit. Words you add share the time of the words around them.

Thoth keeps the text as it first wrote it. Find it under **Download > First version**, and as `transcript-first-version.md` in the ZIP file. It goes when you remove the names.

## Your own word list

Speech recognition doesn't know your colleagues and projects. In **Settings > Word list**, write one name or term per line:

```
SharePoint
Thomas, Tomas = Tomasz
```

<img src="images/settings-words.webp" width="560" alt="The word list in the settings">

The first line corrects capitals and words that were cut in two, such as “share point”. The second also replaces mistakes: what Thoth writes, then `=`, then how it should be.

- New transcripts are corrected by themselves. For an older one, press **Correct … with my word list** in the Speakers panel.
- After you correct a name by hand, Thoth offers to add it to the list.
- The list is used after the speech recognition, because the model can't be told about words beforehand. So it only helps with mistakes that you listed.

## Moments and photos in the text

![A transcript with a marked moment and a part off the record](images/moments.webp)

What you [marked](recording.md#marking-a-moment), and when it was [off the record](recording.md#off-the-record), shows between the paragraphs. Press **Mark** next to the player to mark a moment while you listen.

### Photos

Add a photo of the whiteboard with **Add files** on the **Details** tab or **Photo** while recording, by pasting a screenshot, or by dropping it on a paragraph. It shows at its time in the transcript, with a caption. You can change both. A photo that your phone took during the recording finds its own place.

Thoth makes large photos smaller, and leaves out what the camera stored with them, such as the location. The models can't see photos, so a summary doesn't use them. They go along in the ZIP file, and disappear when you remove the names. Photos can't be added while you are off the record.

## Listening back

![The player](images/player.webp)

- Click a time in the transcript to listen from there, or anywhere in the waveform.
- **−10** and **+10** jump ten seconds.
- *Speed* goes from 0.75 to 2.
- With the waveform selected, the arrow keys jump 5 seconds, Page Up and Page Down 30 seconds, and Home and End go to the start and the end.

## Subtitles

The **Subtitles** tab shows the same text in short lines with times. They run along with the player. Click a line to go there.

![The subtitles](images/subtitles.webp)

## Asking the meeting

![A question about a meeting, with the answer](images/ask.webp)

Ask a question on the **Ask** tab. The [summary model](summaries.md#on-this-computer) on your computer answers, with the times where it was said. Click a time to listen.

The first question takes about as long as a summary, because the model reads the transcript. The next ones are quicker: it remembers what it read, until you ask about another meeting, change something in the transcript, or transcribe.

Answers stay with the meeting until you delete them. **These are small models, so listen to the passage before you rely on an answer.**

If your computer can't run a summary model, Thoth copies your question and the transcript, and you paste them into a service of your choice. Then the transcript leaves your computer.

## Transcribing again

**More > Transcribe again** writes the text once more, and first asks which language was spoken, for this recording only. This helps after you choose another language, text style or [speech model](settings.md#models). The new text takes the place of the old one once it is complete. If you stop halfway, the old text stays.

For an older call, the two sides can't be told apart any more, because the stored recording holds both in one track. Then you also have to fill in the names again, just as after [merging](recordings.md#merging-the-parts-of-a-meeting).

## Copying and downloading

**Copy** puts the text with the names on the clipboard. **Download** has more:

<img src="images/download-menu.webp" width="400" alt="The download menu">

| Choice | What you get |
| --- | --- |
| **Markdown** `.md` | The transcript with title, source, speakers and times. The best choice for an AI service or a document |
| **Text** `.txt` | Only names and text |
| **Document** `.odt`, **Spreadsheet** `.ods` | See [Open formats](files.md#open-formats) |
| **Subtitles** `.srt` | For most video players and editors |
| **Web subtitles** `.vtt` | For video on a web page |
| **First version** `.md` | The text before you corrected words |
| **Summary**, **Mind map** | See [Summaries](summaries.md) |
| **Minutes** | For Word, LibreOffice or PDF. See [Minutes](files.md#minutes-in-word-or-pdf) |
| **Audio** `.mp3` | About 1 MB per minute |
| **Everything** `.zip` | All of it, with the summary and the documents, signed. See [Files and copies](files.md) |

**Recordings**, above the title, goes back to the list.
