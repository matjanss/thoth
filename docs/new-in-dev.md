# New in dev

[Contents](README.md)

These features are only in [the dev version](https://matjanss.github.io/thoth/dev/), to be tried first. The rest of this manual describes the stable version. Dev has its own storage, so it doesn't see your meetings in stable, and it downloads the models once more.

- [A tidier interface](#a-tidier-interface)
- [A phone as a pocket recorder](#a-phone-as-a-pocket-recorder)
- [Your own language](#your-own-language)
- [Correcting the words](#correcting-the-words)
- [Your own word list](#your-own-word-list)
- [Marking a moment](#marking-a-moment)
- [Off the record](#off-the-record)
- [The small recorder](#the-small-recorder)
- [Asking the meeting](#asking-the-meeting)
- [Photos](#photos)
- [When nobody talks](#when-nobody-talks)
- [Mind map](#mind-map)
- [More kinds of summary](#more-kinds-of-summary)
- [Parked points](#parked-points)
- [Minutes in Word or PDF](#minutes-in-word-or-pdf)
- [Open formats](#open-formats)
- [The receipt](#the-receipt)
- [Extras](#extras): bingo, the price, haiku, what was really said, fortune cookie
- [What is stored](#what-is-stored)

![A transcript with a marked moment and a part off the record](images/new-transcript.webp)

## A tidier interface

Everything now has one place. The other pages of this manual still describe the stable version.

![A meeting with its summary](images/new-summary.webp)

**One meeting** has everything there is to do with it:

- **Recordings**, at the top left, goes back to the list. The pen next to the title renames the meeting.
- **Download** has every file: transcript, subtitles, summary, mind map, minutes, audio, and everything in one ZIP.
- **More** has **Transcribe again**, **Remove names**, **Remove audio** and **Delete meeting**.
- Next to the tabs is what you can do with the tab you see, such as **Copy** or **Undo correction**.
- **Summary** shows only the summary. **New summary** brings back the choices, and what few people need is under **More options**. Click a time in the summary to listen.
- **Details** has the date, category, tags, documents, photos and notes, how the transcript was made, the signature and the clean-up. **Check this recording** and **Check a saved copy** are both here.

![The details of a meeting](images/new-details.webp)

**Recordings** is for finding meetings. The panel on the right only tells what is in a meeting. **Open recording** or a double click opens it. Tick meetings to do something with several at once.

![The list of recordings](images/new-recordings.webp)

**Settings** and **Documentation** are at the bottom of the side panel. The speech models are in **Settings > Models**, with their download. The settings are sorted anew:

| Tab | What is there |
| --- | --- |
| **Recording** | Text while recording, silence, the “Open a file” button |
| **Models** | The speech model, summaries on this computer, and what is stored |
| **Word list** | Names and terms |
| **Categories** | Choosing categories and tags automatically, and the words for each category |
| **Saving** | The archive folder and Downloads, and storage in the browser |
| **Privacy** | Clean-up, signing, and what was removed |
| **Extras** | Bingo, the price, and the rest for fun |

## A phone as a pocket recorder

<img src="images/new-phone.webp" width="250" alt="The first screen on a phone"> <img src="images/new-phone-recording.webp" width="250" alt="Recording on a phone"> <img src="images/new-phone-stopped.webp" width="250" alt="A recording on a phone, after stopping">

A phone or tablet now records, and the computer is where you work.

- **Record** works at once, without downloading a model. While it runs you have **Mark this moment**, **Pause**, **Photo** and **Stop recording**.
- **After stopping**, nothing happens by itself. **Send to computer** puts the recording, marks and photos in one file, which you share with AirDrop or a cable. On the computer, press **Recordings > Add from file**, and then **Transcribe**.
- **Transcribe here** is still possible, but slow, and it can fail on an iPhone. The recording is kept first, so it stays if that happens.
- **On a recording** you can play it, rename it, add photos and notes at the marks, and read the transcript if there is one.

Summaries, the mind map, questions, categories, clean-up, signatures, the word list and the text while recording are left to the computer.

**Keep Thoth in front while you record.** Thoth keeps the screen on, because a phone can stop the microphone when it locks, or when you take a call. If that happens, Thoth tells you how much is missing and goes on when it can.

**A recording is saved while it runs**, every 5 seconds, on phones, tablets and computers. If the browser closes or reloads the page, open Thoth again: it puts the recording together, tells you how much it saved, and shows it in the list. At most about the last 5 seconds are missing. A call that was cut off has both sides in one track. The [signature](privacy.md#signatures) says that the recording was cut off.

**On a tablet** you can have everything that Thoth does on a computer: switch on **Settings > Recording > Use the full version on this tablet**. It needs a powerful tablet, such as a recent iPad. A tablet doesn't record the sound of a call, only the microphone, and it keeps all recordings.

A phone keeps the last 20 recordings. Older ones that you haven't sent yet stay too. The list shows what was sent, and Safari can delete all of it after a week without a visit.

## Your own language

![Thoth in Dutch](images/new-languages.webp)

Thoth itself now speaks Dutch, English, French, German, Italian and Spanish. It follows the language of your browser, and English if that is another one. To choose, go to **Settings > Language**. Thoth then opens again in that language. Dates, numbers and prices follow it too.

It changes the interface only. Your transcripts and summaries stay in their own language, and so do the names you gave. The headings in minutes and OpenDocument files, the bingo phrases, the words that point to a category, and this manual are not translated.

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

## Photos

Add a photo of the whiteboard with **Add files** on the **Details** tab or **Photo** while recording, by pasting a screenshot, or by dropping it on a paragraph. It shows at its time in the transcript, with a caption. You can change both. A photo that your phone took during the recording finds its own place.

Thoth makes large photos smaller, and leaves out what the camera stored with them, such as the location. The models can't see photos, so a summary doesn't use them. They go along in the ZIP file, and disappear when you remove the names. Photos can't be added while you are off the record.

## When nobody talks

After 5 minutes of silence Thoth warns you, also in the title of the tab. After 10 minutes it pauses, and hears nothing until you press **Continue recording**. So a forgotten recording doesn't pick up the next conversation. The transcript shows the pause.

The clock runs on during a pause, and the recording holds silence there. Switch this off in **Settings > Recording > Notice when nobody talks**.

## Mind map

![A summary as a mind map](images/new-map.webp)

**Mind map** above a summary draws the summary as a map. No model is needed for that. **Download > Mind map** saves it as a picture, or as a [file that you can change](#open-formats). The summary needs at least two headings or points.

## More kinds of summary

New are **Interview**, **One-to-one**, **Stand-up**, **Retrospective** and **Lecture**. **Make your own kind of summary**, under **More options**, starts from the kind you chose and your own instructions, and keeps the result under a name. **Change this kind** edits or deletes it. Your own kinds stay in this browser.

## Parked points

Meeting notes and stand-ups now have a part **Parked**, for what the meeting put off. The next meeting with the same title shows what is still open on its **Details** tab, until you tick it. Dates and numbers in the title don't count. For a meeting you prepared, you see the list before and during the recording if you start it with **Record this meeting**.

This works for summaries that Thoth wrote itself, not for those from an external service.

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

## The receipt

<img src="images/new-receipt.webp" width="520" alt="The receipt of a meeting">

**0 bytes of this meeting sent**, on the **Details** tab, opens a receipt. It shows which sites Thoth contacted while it worked on this meeting, for which files, whether any request carried content, and what you copied or downloaded yourself.

Thoth measures this in the page and in its workers. It is Thoth's own statement, not proof by somebody else: [check it yourself](architecture.md#checking-it-yourself) with the network panel of your browser, or by going offline. Not on the receipt:

- the page itself, if you opened it before the recording
- the download servers of Hugging Face, `*.hf.co`, by name: the browser only reports the first address
- the refreshing of Thoth's own files for offline use, which the browser does in the background
- the call, your browser and its extensions, and a folder that is synchronised

If the browser can't report requests, there is no receipt.

## Extras

All of these are off until you switch them on in **Settings > Extras**. Then they are on a tab called **Fun**.

![A bingo card that ticks itself](images/new-bingo.webp)

**Bingo** makes a card for each meeting from a list of phrases that you can change. The squares tick themselves when a phrase is said. Click one to hear it. With [text while you record](recording.md#text-while-you-record) you see it happen.

**The price** shows what the meeting costs, also in coffee or bitterballen. While you record, it uses the number of people and the hourly rate from the settings. Afterwards it counts the people it heard, and you can change that number. Somebody who said nothing isn't counted.

The price of a bitterbal is the typical one in Den Haag, from [Horecapi](https://www.horecapi.nl/en/prices/bitterballen/den-haag) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): the median of the menus they read. GitHub fetches it every week and publishes it with Thoth. Your computer doesn't contact Horecapi.

![Haiku, what was really said, and a fortune cookie](images/new-fun.webp)

The other three:

- **Haiku:** the meeting in three lines. Thoth counts the syllables, because the model often can't.
- **What was really said:** “interesting idea” becomes “gaat niet werken”, in three grades from British to Rotterdam. It is a joke by a language model, not what anyone meant. Thoth only shows words that are really in the transcript, and replaces the names you gave.
- **Fortune cookie:** one real sentence from the meeting, as wisdom.

The first two need the [summary model](summaries.md#on-this-computer) on your computer.

## What is stored

Photos, parked points, the number of people, haiku and translations, marks, off the record times, the first version of the text, answers and the receipt are stored with the meeting in the same database as [the rest](architecture.md#what-is-stored-where), and go when the meeting goes. The word list and the bingo phrases are in local storage with the other settings.

The ZIP file and the archive folder hold all of it except the receipt. **Remove names** also cleans the notes with the marks, and removes the photos, the first version, the answers, the haiku and the translations. The word list is yours and stays, so take names out of it yourself.

## Tested so far

On a computer without a graphics chip, so slowly, and only in Chromium:

- Recording with the real speech model: the part off the record is silent in the MP3, and isn't in the text.
- Questions with Gemma 4 E2B, on a short made-up meeting in English and Dutch.
- Haiku and what was really said with Gemma 4 E2B, on a few made-up Dutch and English sentences.
- The Word and OpenDocument files in LibreOffice, and the OpenDocument files with the ODF Validator.
- The mind map in Freeplane 1.13. The `.opml` file was only checked for its structure.
- The new kinds of summary with Gemma 4 E2B, on two short made-up meetings.
- The receipt, next to a list of all requests that the browser made.
- The phone version and the full version on a tablet with the screen sizes of an iPhone and an iPad, not on real ones.
- A recording that is cut off by reloading the page.
- Every screen in the six languages, for leftover English and texts that don't fit. The translations were written by a language model, and no native speaker has checked them yet.

Not yet tested: Microsoft Word itself, the print window, silence in a real room, Edge, Firefox, Safari, a real graphics chip, and long meetings.
