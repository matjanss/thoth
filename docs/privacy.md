# Privacy and proof

[Contents](README.md) · Previous: [Where your data is](storage.md) · Next: [On a phone](phone.md)

Nothing about your meetings leaves your computer unless you take it out yourself. To protect them on the computer itself, you can [encrypt them with a password](storage.md#encryption). [Architecture](architecture.md#what-goes-over-the-internet) explains exactly what does and doesn't go over the internet.

## Automatic clean-up

Privacy rules such as the GDPR want personal data kept no longer than needed. Thoth can remove it by itself. Choose in **Settings > Privacy > Remove personal data**. It is off until you do.

<img src="images/settings-clean-up.webp" width="560" alt="The settings for clean-up">

| Choice | Audio | Names | Everything |
| --- | --- | --- | --- |
| **Off** | Stays | Stays | Stays |
| **Careful** | 30 days | 90 days | A year |
| **Strict** | At once | At once | 90 days |
| **My own number of days** | You choose | You choose | You choose |

![Careful: after 30 days the audio goes, after 90 days the names, after a year everything](diagrams/clean-up.svg)

- The days count from the date of the meeting.
- Thoth cleans up while it is open, so otherwise the next time you open it. A meeting that is on screen waits until you close it.
- When the names go, the audio, the documents and the photos go too.
- A recording without a transcript keeps its audio, until everything goes.
- **Keep**, on the **Details** tab of a meeting, leaves that meeting alone.
- Files that you saved elsewhere stay. For the [copies in a folder you chose](files.md#a-copy-of-every-meeting), a switch lets them go together with the meeting.

If a choice would remove something right away, Thoth asks first:

<img src="images/clean-up-now.webp" width="520" alt="The question before a clean-up">

*What was removed*, at the bottom of the same settings, lists what was removed and when, without saying from which meeting.

## Taking out names

**More > Remove names** does it by hand:

<img src="images/remove-names.webp" width="520" alt="Choosing which names to remove">

Speakers become Speaker 1, Speaker 2 and so on, and other people Person A, Person B. E-mail addresses, phone numbers and account numbers are replaced as well. The audio, the documents, the photos and the signature of the recording are removed, and so are the first version of the text, the answers to your questions, and the haiku and translations. The agenda, the notes and the notes with your marks are cleaned too. Your word list stays, so take names out of it yourself.

![The same transcript without names](images/without-names.webp)

The copy in your folder is updated too. If Thoth can't reach it, it says so, and tries again when it can. Other copies that you saved stay as they are.

This can't be undone. Finding names is a guess: untick what isn't a person, and add who is missing. What someone says can still show who they are, so the result is *pseudonymous*, not certainly anonymous.

### When you copy text for an AI service

**Replace the names I gave** does the same for text that you [take to another AI service](summaries.md), also for questions about several meetings. It includes the names under **Names that are always taken out** in **Settings > Privacy**. Other ways to write a name are found too: *Jan's* and *Jans*, *JAN*, *Zoë* and *Zoe*.

If words in the text still look like names, Thoth lists them before it copies, and you choose **Go on** or **Not now**. This is a guess, and a name that nobody filled in can be missed. Read the text before you pass it on.

## Signatures

Thoth signs every recording as soon as it ends, and every file it saves. So you can see later whether anything was changed.

**Check a saved copy**, on the **Details** tab of any meeting, says it for a ZIP, a `.thoth` file or an MP3:

<img src="images/check-same.webp" width="480" alt="A file that was not changed"> <img src="images/check-changed.webp" width="480" alt="A file in which one word was changed">

On the same tab, **Check this recording** does the same for the audio in Thoth.

**What a signature proves:** the files are the same as when they were signed, by the browser that has this key. A file that was added to the ZIP later counts as a change. Thoth refuses a ZIP that holds a file twice.

**What it doesn't prove:** the time and the name. They come from the computer itself, and nobody else confirms them.

- **For the time:** press **Copy proof** on the day of the meeting, and send that text to the people who were there. It holds the title, date and length, and a unique code of the recording, and nothing that was said. They can confirm later that this recording existed then.
- **For the name:** every Thoth has its own key, with a short code under **Settings > Privacy > Signing**. When you add a file from someone else, compare the code with theirs, and switch on *I recognise this key*. From then on Thoth names them. If files come from several people, each key has its own switch.

The ZIP file also holds instructions to check it without Thoth, in `signature/how-to-check.txt`.

## The receipt

<img src="images/receipt.webp" width="520" alt="The receipt of a meeting">

**0 bytes of this meeting sent**, on the **Details** tab, opens a receipt. It shows which sites Thoth contacted while it worked on this meeting, for which files, whether any request carried content, and what you copied or downloaded yourself.

Thoth measures this in the page and in its workers. It is Thoth's own statement, not proof by somebody else: [check it yourself](architecture.md#checking-it-yourself) with the network panel of your browser, or by going offline. Not on the receipt:

- the page itself, if you opened it before the recording
- the download servers of Hugging Face, `*.hf.co`, by name: the browser only reports the first address
- the refreshing of Thoth's own files for offline use, which the browser does in the background
- the call, your browser and its extensions, and a folder that is synchronised
- the question whether a saved file is safe, [which your browser can ask its maker](storage.md#what-your-browser-tells-its-maker-about-files)

If the browser can't report requests, there is no receipt.
