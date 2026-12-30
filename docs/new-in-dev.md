# New in dev

[Contents](README.md)

These features are only in [the dev version](https://matjanss.github.io/thoth/dev/), to be tried first. The rest of this manual describes the stable version. Dev has its own storage, so it doesn't see your meetings in stable, and it downloads the models once more.

- [Correcting the words](#correcting-the-words)
- [Your own word list](#your-own-word-list)
- [Marking a moment](#marking-a-moment)
- [Off the record](#off-the-record)
- [The small recorder](#the-small-recorder)
- [Asking the meeting](#asking-the-meeting)
- [The receipt](#the-receipt)
- [Extras: bingo and the price](#extras-bingo-and-the-price)
- [What is stored](#what-is-stored)

![A transcript with a marked moment and a part off the record](images/new-transcript.webp)

## Correcting the words

Point at a paragraph and press the pen next to the time. **Enter** saves, **Escape** cancels, and an empty paragraph disappears. **Undo correction** takes it back.

The words you leave alone keep their time, so subtitles and listening back still fit. Words you add share the time of the words around them.

Thoth keeps the text as it first wrote it. Find it under **Download > First version**, and as `transcript-first-version.md` in the ZIP file. It goes when you remove the names.

## Your own word list

Speech recognition doesn't know your colleagues and projects. In **Settings > Words**, write one name or term per line:

```
SharePoint
Thomas, Tomas = Tomasz
```

The first line corrects capitals and words that were cut in two, such as “share point”. The second also replaces mistakes: what Thoth writes, then `=`, then how it should be.

- New transcripts are corrected by themselves. For an older one, press **Correct … with my word list** in the Speakers panel.
- After you correct a name by hand, Thoth offers to add it to the list.
- The list is used after the speech recognition, because the model can't be told about words beforehand. So it only helps with mistakes that you listed.

## Marking a moment

Press **Mark**, or the **M** key, when something matters. In the transcript a star appears at that time, where you can add a note. Click its time to listen from five seconds before.

You can also mark moments while you listen back. A summary covers what you marked.

## Off the record

![Off the record during a recording](images/new-off-record.webp)

Click **Off the record**, or press the **O** key, and Thoth hears nothing until you press it again. Hold the button or the key, and it lasts as long as you hold it.

Thoth doesn't cut anything out afterwards: the microphone and the call are switched to silence before the recorder, so what is said is never recorded. The transcript shows only that it happened and for how long. The call itself goes on, so the people in it still hear you.

Sound from up to a tenth of a second around the switch can fall on either side. If you leave the window while holding the key, Thoth stays off the record, until you go back yourself.

## The small recorder

**Float**, next to the other buttons, opens a small window that stays on top of other programs, with the time, **Mark**, **Off the record** and **Stop**. The M and O keys work there after you click in it.

The button is only there if your browser can do this. Edge and Chrome can, and Safari can't.

## Asking the meeting

![A question about a meeting, with the answer](images/new-ask.webp)

Ask a question on the **Ask** tab. The [summary model](summaries.md#on-this-computer) on your computer answers, with the times where it was said. Click a time to listen.

The first question takes about as long as a summary, because the model reads the transcript. The next ones are quicker: it remembers what it read, until you ask about another meeting, change something in the transcript, or transcribe.

Answers stay with the meeting until you delete them. **These are small models, so listen to the passage before you rely on an answer.**

If your computer can't run a summary model, Thoth copies your question and the transcript, and you paste them into a service of your choice. Then the transcript leaves your computer.

## The receipt

<img src="images/new-receipt.webp" width="520" alt="The receipt of a meeting">

**0 bytes of this meeting sent**, above the transcript, opens a receipt. It shows which sites Thoth contacted while it worked on this meeting, for which files, whether any request carried content, and what you copied or downloaded yourself.

Thoth measures this in the page and in its workers. It is Thoth's own statement, not proof by somebody else: [check it yourself](architecture.md#checking-it-yourself) with the network panel of your browser, or by going offline. Not on the receipt:

- the page itself, if you opened it before the recording
- the download servers of Hugging Face, `*.hf.co`, by name: the browser only reports the first address
- the refreshing of Thoth's own files for offline use, which the browser does in the background
- the call, your browser and its extensions, and a folder that is synchronised

If the browser can't report requests, there is no receipt.

## Extras: bingo and the price

Both are off until you switch them on in **Settings > Extras**.

![A bingo card that ticks itself](images/new-bingo.webp)

**Bingo** makes a card for each meeting from a list of phrases that you can change. The squares tick themselves when a phrase is said. Click one to hear it. With [text while you record](recording.md#text-while-you-record) you see it happen.

**The price** shows what the meeting has cost so far, from the number of people and an hourly rate that you fill in, also in coffee or bitterballen.

## What is stored

Marks, off the record times, the first version of the text, answers and the receipt are stored with the meeting in the same database as [the rest](architecture.md#what-is-stored-where), and go when the meeting goes. The word list and the bingo phrases are in local storage with the other settings.

The ZIP file and the archive folder hold all of it except the receipt. **Remove names** also cleans the notes with the marks, and removes the first version and the answers. The word list is yours and stays, so take names out of it yourself.

## Tested so far

On a computer without a graphics chip, so slowly, and only in Chromium:

- Recording with the real speech model: the part off the record is silent in the MP3, and isn't in the text.
- Questions with Gemma 4 E2B, on a short made-up meeting in English and Dutch.
- The receipt, next to a list of all requests that the browser made.

Not yet tested: Edge, Firefox, Safari, a real graphics chip, and long meetings.
