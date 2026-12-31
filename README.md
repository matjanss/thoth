<p align="center">
  <a href="https://matjanss.github.io/thoth/"><img src="docs/images/header.webp" width="100%" alt="Thoth. Your meeting, written down. All local, no cloud."></a>
</p>

<h3 align="center">
  <a href="https://matjanss.github.io/thoth/">Open Thoth</a> &nbsp;·&nbsp;
  <a href="docs/README.md">Read the manual</a> &nbsp;·&nbsp;
  <a href="docs/architecture.md">How it works</a>
</h3>

<p align="center">
  Thoth records your meeting, writes down who said what, and sums it up.<br>
  All of it on your own laptop, in the browser you already have.
</p>

> **Thoth is an early beta version.** Parts of it may change or stop working. Meetings you have recorded will probably not be affected by future changes, but there is no guarantee. **For the time being, keep what you really need outside Thoth, such as your reports and minutes.** Thoth makes it easier to write them. It was never designed as a system to store them.

![A transcript in Thoth, with a name and a colour for every speaker](docs/images/transcript.webp)

## Why you'll like it

| | |
| --- | --- |
| 🔒 **All local, no cloud** | Speech recognition runs on your own graphics chip. Audio and transcripts are not uploaded |
| 🚀 **Nothing to install** | Open the page and press Record. No account, no admin rights |
| 🗣️ **Knows who said what** | Tells up to eight voices apart. You fill in the names |
| 🌍 **Switches languages with you** | Dutch, English and 12 more, also within one meeting. Thoth itself speaks six |
| 🎧 **Records calls too** | Teams or Webex, with your side and theirs as separate tracks ([only in Edge and Chrome](docs/browsers.md)) |
| ✨ **Summaries on your laptop** | Notes, decisions, action items and a mind map, written by a model on your own computer, if it has enough memory |
| 💬 **Answers questions** | About one meeting or all of them, with the time where it was said |
| 🤫 **Off the record** | One key, and nothing is recorded until you press it again |
| 📱 **Pocket recorder on your phone** | iPhone or Android. Record a meeting or photograph the whiteboard, and let your computer do the rest. [See how](#a-pocket-recorder-on-your-phone) |
| 📄 **Minutes in your format** | Word, PDF or OpenDocument, with the photos of the whiteboard |
| 🔎 **Finds it again** | Search in everything that was said, with tags, categories and documents |
| 🔐 **Encrypted if you want** | With a password and a recovery key, in an open format |
| 🧹 **Forgets on time** | Removes audio, names or whole meetings after the number of days you choose |
| ✍️ **Shows if it was changed** | Every recording and file is signed, and anyone can check it |
| ✈️ **Works offline** | One download of the models, and you can do without a connection |

## From talk to action items

![Record, let Thoth write the transcript, check it, get a summary, and keep the report outside Thoth](docs/diagrams/overview.svg)

![A summary with decisions and action items, and the time of each passage](docs/images/summary.webp)

## A pocket recorder on your phone

No laptop on the table? Open the same page on your phone. It records at once, with nothing to download, and takes photos of the whiteboard along the way.

<p align="center">
  <img src="docs/images/phone.webp" width="230" alt="The first screen on a phone, with one big button to record"> &nbsp;
  <img src="docs/images/phone-recording.webp" width="230" alt="Recording on a phone, with a mark and a photo"> &nbsp;
  <img src="docs/images/phone-stopped.webp" width="230" alt="The recording, ready to send to a computer">
</p>

Send the file to your computer, for example with AirDrop or Quick Share, and drop it on Thoth. It writes the transcript, with every photo at the moment you took it:

![The phone puts a recording or photos in one file, and you bring that to your computer](docs/diagrams/phone.svg)

**[Walk-through: from phone to computer](docs/pocket-recorder.md)** shows every step.

## Every meeting in its place

![The recordings, with search, tags and the details of a meeting](docs/images/recordings.webp)

## And yes, it does dark

![Thoth in dark mode](docs/images/dark.webp)

## No cloud? Really?

Really. Thoth has no server of its own. The page comes from GitHub, and the models from Hugging Face, once, after you say yes. Your meetings have no route out:

![What goes over the internet, and what doesn't](docs/diagrams/internet.svg)

You don't have to take our word for it. [The architecture page](docs/architecture.md#what-goes-over-the-internet) lists every connection, what the other side gets to see, and how to check it yourself.

## Which browser?

| | Edge, Chrome | Firefox | Safari |
| --- | --- | --- | --- |
| Record a meeting in the room, and transcribe it | ✅ | ✅ Windows, or a Mac with Apple silicon | ✅ macOS 26 or later |
| Record the sound of a Teams or Webex call | ✅ | ❌ | ❌ |
| Keep your meetings in a folder you choose | ✅ | ❌ | ❌ |
| Keep your meetings if you don't open Thoth for a while | ✅ | ✅ | ⚠️ Can delete them after a week |

Thoth has mostly been tested in Chromium, the basis of Edge and Chrome. **[What works in which browser, and why](docs/browsers.md)** has the whole list, also for phones, Brave and Linux.

## Start in a minute

1. Open **[matjanss.github.io/thoth](https://matjanss.github.io/thoth/)** in Edge or Chrome. Firefox and Safari work too, [with limits](docs/browsers.md).
2. Read the security and privacy notice, choose where to keep your meetings, and press **Download**. It is 450 to 630 MB, once.
3. Press **Record**, and start talking.

The **[manual](docs/README.md)** has the rest: [browsers](docs/browsers.md), [recording a call](docs/recording.md), [correcting speakers](docs/transcript.md), [summaries](docs/summaries.md), [saving and moving meetings](docs/files.md), [using your phone as a pocket recorder](docs/pocket-recorder.md), [privacy](docs/privacy.md) and [what to do when something goes wrong](docs/problems.md).

> The models make mistakes, so check names, numbers and decisions against the audio. See [what has and hasn't been tested](docs/problems.md#what-has-and-hasnt-been-tested).

## Licence

Thoth's own code and documentation are open source, under the [Apache License 2.0](LICENSE). You may use, change and share them, also at work, as long as you keep the licence and the [notices](NOTICE).

Parts made by others keep their own licences: the typeface (SIL Open Font License 1.1), the LAME MP3 encoder (LGPL), the sample recording from the AMI Meeting Corpus (CC BY 4.0), and the libraries and models. [The full list](docs/development.md#uses) has them all.

<p align="center">
  <img src="site/icon.svg" width="48" alt=""><br>
  <sub>Named after the Egyptian god of writing. Made with open models and open software: see <a href="docs/development.md#uses">what it uses</a>.</sub>
</p>
