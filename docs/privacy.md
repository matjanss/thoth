# Privacy and proof

[Contents](README.md) · Previous: [Files and copies](files.md) · Next: [All settings](settings.md)

Nothing about your meetings leaves your computer unless you take it out yourself. [Architecture](architecture.md#what-goes-over-the-internet) explains exactly what does and doesn't go over the internet.

## Automatic clean-up

Privacy rules such as the GDPR want personal data kept no longer than needed. Thoth can remove it by itself. Choose in **Settings > Recordings > Remove personal data**. It is off until you do.

<img src="images/settings-clean-up.webp" width="560" alt="The settings for clean-up">

| Choice | Audio | Names | Everything |
| --- | --- | --- | --- |
| **Off** | Stays | Stays | Stays |
| **Careful** | 30 days | 90 days | A year |
| **Strict** | At once | At once | 90 days |
| **My own number of days** | You choose | You choose | You choose |

- The days count from the date of the meeting.
- Thoth cleans up while it is open, so otherwise the next time you open it. A meeting that is on screen waits until you close it.
- When the names go, the audio and the documents go too.
- A recording without a transcript keeps its audio, until everything goes.
- **Keep**, in the details of a meeting, leaves that meeting alone.
- Files that you saved elsewhere stay. For your archive folder, a switch lets the file go together with the meeting.

If a choice would remove something right away, Thoth asks first:

<img src="images/clean-up-now.webp" width="520" alt="The question before a clean-up">

*What was removed*, at the bottom of the same settings, lists what was removed and when, without saying from which meeting.

## Taking out names

**Remove names**, in the details of a meeting, does it by hand:

<img src="images/remove-names.webp" width="520" alt="Choosing which names to remove">

Speakers become Speaker 1, Speaker 2 and so on, and other people Person A, Person B. E-mail addresses, phone numbers and account numbers are replaced as well. The audio, the documents and the signature of the recording are removed.

![The same transcript without names](images/without-names.webp)

This can't be undone. Finding names is a guess: untick what isn't a person, and add who is missing. What someone says can still show who they are, so the result is *pseudonymous*, not certainly anonymous.

> **Check the list for ordinary words.** Thoth can take the last word of a heading in the summary and the first word below it for a name, such as “Summary The”. Untick it, or every “The” is replaced too. An automatic clean-up doesn't show this list. If you use it on meetings with a summary, switch off *Also take out other words that look like a name* for now. This is solved in the [dev version](https://matjanss.github.io/thoth/dev/), and not yet in the stable one.

## Signatures

Thoth signs every recording as soon as it ends, and every file it saves. So you can see later whether anything was changed.

**Check a file**, under Recordings, says it for a ZIP, a `.thoth` file or an MP3:

<img src="images/check-same.webp" width="480" alt="A file that was not changed"> <img src="images/check-changed.webp" width="480" alt="A file in which one word was changed">

In the details of a meeting, **Check the recording** does the same for the audio in Thoth.

**What a signature proves:** the files are the same as when they were signed, by the browser that has this key.

**What it doesn't prove:** the time and the name. They come from the computer itself, and nobody else confirms them.

- **For the time:** press **Copy proof** on the day of the meeting, and send that text to the people who were there. It holds the title, date and length, and a unique code of the recording, and nothing that was said. They can confirm later that this recording existed then.
- **For the name:** every Thoth has its own key, with a short code under **Settings > Recordings > Signing**. When you add a file from someone else, compare the code with theirs, and switch on *I recognise this key*. From then on Thoth names them.

The ZIP file also holds instructions to check it without Thoth, in `signature/how-to-check.txt`.
