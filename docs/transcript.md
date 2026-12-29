# The transcript

[Contents](README.md) · Previous: [Recording](recording.md) · Next: [Summaries](summaries.md)

![A transcript with three speakers](images/transcript.webp)

The line under the title shows the number of speakers and words, the languages, the model, and how fast it went. “9.4 times real time” means that an hour of sound took a bit more than six minutes.

## Naming the speakers

Thoth tells up to eight voices apart and numbers them in the order in which they first speak. It doesn't know who they are, and it doesn't recognise people from an earlier meeting.

1. In the **Speakers** panel, press **Listen**. You hear the longest turn of that speaker.
2. Type the name. It changes everywhere in the transcript.

If one person was taken for two, give both the same name. In a call, the panel also says on which side a speaker was: *microphone* or *call*.

## Correcting who said something

**A whole paragraph:** click the name above it, and choose who said it, or add someone.

<img src="images/who-said-this.webp" width="520" alt="Choosing who said a paragraph">

**A part of a paragraph:** select the words, and press **Choose who said the selected words**.

![Selected words in a paragraph](images/select-words.webp)

**Undo correction** appears at the top after a correction, and takes back one correction at a time.

You can correct who said something, but not the words themselves. To change words, download the transcript and edit the file.

## Listening back

![The player](images/player.webp)

- Click a time in the transcript to listen from there, or anywhere in the waveform.
- **−10** and **+10** jump ten seconds.
- *Speed* goes from 0.75 to 2.
- With the waveform selected, the arrow keys jump 5 seconds, Page Up and Page Down 30 seconds, and Home and End go to the start and the end.

## Subtitles

The **Subtitles** tab shows the same text in short lines with times. They run along with the player. Click a line to go there.

![The subtitles](images/subtitles.webp)

## Transcribing again

**Transcribe again**, at the bottom right, writes the text once more. This helps after you choose another language, text style or [speech model](settings.md#models). The new text takes the place of the old one once it is complete. If you stop halfway, the old text stays.

For an older call, the two sides can't be told apart any more, because the stored recording holds both in one track. Then you also have to fill in the names again.

## Copying and downloading

**Copy** puts the text with the names on the clipboard. **Download** has more:

<img src="images/download-menu.webp" width="400" alt="The download menu">

| Choice | What you get |
| --- | --- |
| **Markdown** `.md` | The transcript with title, source, speakers and times. The best choice for an AI service or a document |
| **Text** `.txt` | Only names and text |
| **Subtitles** `.srt` | For most video players and editors |
| **Web subtitles** `.vtt` | For video on a web page |
| **Recording** `.mp3` | The audio, about 1 MB per minute |
| **Everything** `.zip` | All of it, with the summary and the documents, signed. See [Files and copies](files.md) |

**Clear** only closes the transcript. The meeting stays under Recordings.
