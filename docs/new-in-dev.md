# New in dev

[Contents](README.md)

The rest of this manual describes the [stable version](https://matjanss.github.io/thoth/). This is what the [dev version](https://matjanss.github.io/thoth/dev/) has on top of that. All of it follows from a second, deeper security review.

## Taking out names

- **Remove names** and **Replace the names I gave** now also find the other ways to write a name: *Jan's* and *Jans*, *JAN*, *Zoë* and *Zoe*, and short parts such as *Li*.
- **Replace the names I gave** covers everything that goes along: the transcript, your notes, the agenda, your own instructions, documents and questions. That includes the names under **Settings > Privacy > Names that are always taken out**, and questions about several meetings.
- **Thoth warns about what is left.** If words in the text still look like names, it lists them before you copy, and you choose **Go on** or **Not now**. This is a guess: a name that nobody filled in can be missed. Read the text before you pass it on.

## Adding a file with a meeting you already have

You choose what happens: **Add as a separate copy**, or replace yours. Thoth suggests the copy, unless this browser signed the file itself. If you replace yours, it keeps what the file doesn't hold, such as the audio, your notes and documents.

If a file holds meetings from several people, each key has a switch *I recognise this key* of its own.

## Using a folder that already has data

If the folder has other settings for automatic clean-up than you have, Thoth shows them, says what they would delete right away, and asks. Until you agree, your own settings stay.

## Files for others

- A meeting that you save to share no longer holds the name of the original audio file.
- The check of a signature is stricter. A file that was added to a signed ZIP, or is in it twice, now also counts as a change.

## Under the hood

- The workers with models can only fetch the files of the models that Thoth knows, and can't send anything along with that request.
- The speech and speaker models have a fixed version, like the summary models. What you downloaded before still works.
- The browser refuses to turn text into code anywhere in the page.
- Thoth doesn't start inside a page of another site.
- What is read from a folder is checked before it is shown.

**What this doesn't solve:** Thoth doesn't check the content of the models after the download. The models are data, but Hugging Face has to deliver the right files. And hostile code in the page itself could still send the browser to another address. We found no way to get such code into the page. The changes were tested in Chromium, not yet in Edge, Firefox and Safari.
