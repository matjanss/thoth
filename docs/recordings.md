# Recordings

[Contents](README.md) · Previous: [Summaries](summaries.md) · Next: [Files and copies](files.md)

**Recordings**, in the side panel, is the archive of your meetings. It is there on computers. A phone shows a short list.

![The recordings, with the details of one meeting](images/recordings.webp)

On the left is the list, and on the right is what there is to know about the meeting you click. **Open recording** or a double click opens it.

## Finding a meeting

Search looks in titles, names, tags, notes, names of documents, summaries and everything that was said. With more words, only meetings with all of them are shown. The passage that was found is under the title:

![Searching for two words](images/searching.webp)

Next to the search box you can filter by category, tag and state, such as *Not transcribed*, *Without a summary* or *With names*, and choose the order.

## The details of a meeting

Open a meeting and choose the **Details** tab. The pen next to the title renames the meeting, also for the files you save.

![The details of a meeting](images/details.webp)

- **Date:** fixed for a recording that Thoth made itself, so that nobody can change it. For an opened file you can fill it in.
- **Notes:** for yourself. They are searched too, and go along in a ZIP file.
- **Recording:** the languages, the model, and the size of the audio.
- **Authenticity** and **Privacy:** see [Privacy and proof](privacy.md).

### Categories and tags

Thoth chooses a category and tags for a new meeting. It looks at the words that were said, at what you chose before, and at earlier meetings with the same title. Tags with only an outline are Thoth's, and filled ones are yours. What you fill in yourself is never changed. **Suggest again** lets Thoth choose once more.

You can change the categories and the words that point to them in **Settings > Categories**:

<img src="images/settings-categories.webp" width="560" alt="The categories in the settings">

### Documents

Add the agenda, a template for the notes, slides, [photos](transcript.md#photos) or anything else, with **Add files** or by dropping them on the meeting. Say for each what it is: an agenda, a template for the notes, or a document. One file can be up to 200 MB.

A [summary](summaries.md) can use the text of Word (`.docx`), PowerPoint (`.pptx`), OpenDocument text (`.odt`), `.txt`, `.md` and `.csv` files. Other kinds, such as PDF, are kept with the meeting, but Thoth can't read their text.

## Preparing a meeting

Press **Prepare a meeting**, and fill in the title, the date, the [agenda](recording.md#the-agenda-and-the-time) and the documents. When it starts, press **Record this meeting**, and the recording becomes part of it.

![A planned meeting with an agenda and a template](images/planned.webp)

### A brief before the meeting

![What came out of the last meeting, before the next one](images/brief.webp)

A meeting you prepare shows what came out of earlier meetings with the same title: the open actions, what was parked, and the decisions and open questions of the last one. Tick what is settled, and it doesn't come back. The list stays in sight while you record.

**More > Prepare the next meeting** makes the next one of a series. If the title is different, choose the earlier meeting under **Follows on from**. The brief is read from the summaries, without a model, so it needs a summary that Thoth wrote with headings such as "Decisions" and "Action items".

## Several meetings at once

Tick meetings to save them as one file, set a category, add a tag, [merge them](#merging-the-parts-of-a-meeting), remove the audio, or delete them.

![Two selected meetings](images/several.webp)

## Merging the parts of a meeting

Did you stop the recording by accident, and go on in a new one? Tick both under **Recordings**, and press **Merge**. It also works with more than two parts, and with a meeting that you prepared but recorded separately.

<img src="images/merge.webp" width="520" alt="Merging two parts of a meeting">

- **The order** is that of the date and time. For an opened audio file you can change these on its **Details** tab first.
- **The time in between** becomes silence, up to 30 minutes, so that the times stay right. A longer break isn't in the audio. In the transcript you see how long nothing was recorded.
- **Speakers** with the same name become one person. Each part was labelled apart, so the others stay apart: give them the same name, or use **More > Transcribe again** to have Thoth tell the voices apart over the whole meeting.
- **Marks, photos, notes, documents, the agenda and tags** of all parts go along.
- **Summaries, answers and extras** each cover one part, so they don't. Write a new summary afterwards.
- **A part without a transcript:** then Thoth transcribes the merged meeting again.
- **The signature:** Thoth signs the merged recording, and notes for each part when it was recorded and whether it was still unchanged.

The separate meetings are removed after merging, unless you switch on **Keep the separate meetings too**. This can't be undone. In your folder with copies, those of the parts stay.

If the parts were recorded with different sound settings, such as with another microphone, the merged audio is of lower quality, like a good phone line. Two recordings of the same moment can't be merged, and neither can a part with audio and one without.

## Asking all meetings

![A question about all meetings, with sources](images/ask-all.webp)

**Recordings > Ask all meetings** answers a question from everything in the list, such as "what did we agree about the budget?". Filter the list first to ask fewer meetings.

All your meetings together are far too long for a small model. So the model first thinks of words to search for, Thoth searches the transcripts and summaries for them, and the model reads only the passages that fit best. Each point has its source: click it to open that meeting at that moment.

**No answer doesn't mean that it was never said**, because the search can miss other words for the same thing. The answers disappear when you close Thoth. If your computer can't run a summary model, Thoth copies your question and the passages for a service of your choice. Then those passages leave your computer.

## Keeping them safe

Thoth is an early beta version, and it isn't meant as the place where your minutes and reports are stored. Keep what you really need outside Thoth.

Unless you [keep everything in a folder](storage.md#keep-everything-in-a-folder), the meetings are in this browser only. Clearing the browser's data deletes them. The bar at the top of the list says how many meetings have no copy, and **Save a copy** makes one. Better still, let Thoth [save a copy of every meeting](files.md#a-copy-of-every-meeting).
