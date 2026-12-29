# Summaries

[Contents](README.md) · Previous: [The transcript](transcript.md) · Next: [Recordings](recordings.md)

A summary is optional. Open the **Summary** tab of a transcript and choose who writes it.

| Written by | Where the transcript goes |
| --- | --- |
| **This computer** | Nowhere. A language model on your own computer writes the summary |
| **External AI Service** | Wherever you paste or upload it yourself. Thoth sends nothing |
| **Nobody, I only want the transcript** | Nowhere |

*This computer* is only there if your computer can do it: a computer (not a phone) with a suitable graphics chip and, in Edge and Chrome, 16 GB of memory. With less memory you can still try it: set **Settings > General > Summaries on this computer** to *On*. Safari and Firefox don't tell how much memory there is, so there Thoth offers it anyway.

## Choosing what you get

![The choices for a summary](images/summary-options.webp)

| Kind of summary | What it is |
| --- | --- |
| **Meeting notes** | Summary, topics, decisions, action items and open questions, under headings |
| **Action item list** | One table: what, who, by when |
| **Decisions list** | One numbered list |
| **Short summary** | Plain paragraphs |
| **Follow-up email** | An email to the people who were there. Thoth doesn't send it |

| Detail | |
| --- | --- |
| **Outcomes only** | The shortest |
| **Main points and reasons** | |
| **Who said what** | Also who proposed something, and who agreed or objected |

- **Language:** that of the meeting, Dutch or English.
- **Add the time of each passage:** lets you check a point against the audio.
- **Your own instructions:** for example “put the budget first”. Where they differ from the format, your instructions win.
- **Use these documents too:** appears if the meeting has [documents](recordings.md#documents) with text that Thoth can read. A template decides the headings, and the summary follows the order of an agenda.

## On this computer

Press **Write the summary**. The first time, Thoth asks before it downloads the model, about 3 GB. A download that stops goes on from there next time.

![A summary is being written](images/writing-summary.webp)

You can read along. **Stop** keeps what is there. Afterwards the model also suggests a title, a category and tags for the meeting.

![A finished summary](images/summary.webp)

Choose the model with **Change model**:

| Model | Download | Good to know |
| --- | --- | --- |
| **Gemma 4 E2B** | 3.1 GB | The fastest. Its Dutch is a bit clumsy |
| **Qwen 3.5 4B** | 2.8 GB | Finds the most action items, but also lists things that are no task, and sometimes makes up a deadline |
| **Gemma 4 E4B** | 4.9 GB | Careful and well written. The slowest, and it can miss small tasks |

These are small models. **Check decisions, names and dates.** A very long meeting may not fit, and then Thoth says so.

## With an external AI service

![The warning for an external AI service](images/external-service.webp)

Thoth has no link with any service, and never asks for an account. It prepares the text, and you take it there:

1. Check that you may share this meeting. The other company may store the text, read it or use it.
2. Switch on **Replace the names I gave** if the service doesn't need to know who is who. Names that people say aloud stay in the text.
3. Press **Copy instructions and transcript** and paste it, or press **Download as a file** and upload that. With a file, also type: “Follow the instructions in this file.”

This also works with an AI service that your own organisation runs. The answer doesn't come back to Thoth by itself. You can keep it with the meeting as a [document](recordings.md#documents).
