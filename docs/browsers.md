# Browsers: what works where

[Contents](README.md) · Previous: [Getting started](getting-started.md) · Next: [Recording](recording.md)

**In short: use Edge or Chrome on a computer if you can.** Everything in Thoth works there. Firefox and Safari can record the microphone and do the rest of the work, but they **can't record the sound of a Teams or Webex call**, and **can't save to a folder you choose**. That is not a setting: those browsers don't offer it to any web page.

![Which browser to use. For calls or a folder: Edge or Chrome. Otherwise also Firefox or Safari. On a phone: any current browser, as a recorder.](diagrams/browser-choice.svg)

This page was checked on 30 December 2026, with Chrome and Edge 159, Firefox 162 and Safari 27.3 as the current versions. [How it was checked](#how-this-was-checked) is at the end.

## On a computer

✅ works · ⚠️ works, with a limit · ❌ doesn't work

| | Edge, Chrome | Firefox | Safari | Why |
| --- | --- | --- | --- | --- |
| **Transcribing**, on Windows | ✅ | ✅ from 141 | There is none | [Graphics chip](#transcribing-needs-the-graphics-chip) |
| **Transcribing**, on a Mac | ✅ | ⚠️ Apple silicon only, from 147 | ⚠️ macOS 26 (Tahoe) or later only | [Graphics chip](#transcribing-needs-the-graphics-chip) |
| Record the **microphone**, or open a file | ✅ | ✅ | ✅ | |
| Record a **call**: a browser tab | ✅ | ❌ | ❌ | [Sound of a call](#recording-a-call) |
| Record a **call**: all computer sound | ✅ On a Mac: macOS 14.2 and Chrome 141 or later | ❌ | ❌ | [Sound of a call](#recording-a-call) |
| Text while you record, speakers, search, tags, photos | ✅ | ✅ | ✅ | |
| **Summaries and questions** on this computer | ✅ with 16 GB of memory | ⚠️ on most graphics chips | ⚠️ | [Summaries](#summaries-on-this-computer) |
| Save by itself to **Downloads** | ✅ | ✅ | ✅ | |
| Save a **copy of every meeting in a folder**, and read it back in | ✅ | ❌ | ❌ | [Folder](#saving-to-a-folder) |
| **Keep everything in a folder**, with the models and settings | ✅ | ❌ Can read such a folder | ❌ Can read such a folder | [Folder](#saving-to-a-folder) |
| **Delete the original** of a file you added | ✅ | ❌ | ❌ | [Folder](#saving-to-a-folder) |
| The **small recorder** on top of other programs | ✅ | ✅ from 151 | ❌ | [Small recorder](#the-small-recorder) |
| **Keeps your meetings** | ✅ | ✅ | ⚠️ can delete them after a week without a visit | [Storage](#keeping-your-meetings) |
| Word, PDF, ZIP, signatures, passwords, use offline | ✅ | ✅ | ✅ | |
| A **window of its own** | ✅ *Install* or *Apps* in the menu | ⚠️ Windows only, from 143 | ✅ *File > Add to Dock* | |

The table says what the browsers offer. **Only Chromium has been used much with Thoth**, so the ticks for Safari in particular come from its documentation, not from a test.

### Other browsers

- **Brave, Opera, Vivaldi and Arc** are built on Chromium, like Chrome. Expect the same as in Chrome, with one exception: **Brave switches access to folders off**. Without it there is no folder for your meetings or copies, and no deleting of originals. You can switch it on at `brave://flags/#file-system-access-api`. Thoth hasn't been tested in these browsers.
- **Linux:** Chrome offers WebGPU there only for some graphics chips: Intel from the 12th generation, from version 144, and NVIDIA under Wayland, from version 147. Firefox doesn't offer it there yet.
- **Windows on ARM**, such as laptops with a Snapdragon chip: Chrome and Edge may keep WebGPU switched off there. Thoth then says so when you open it.

## On a phone or tablet

A phone records, and [your computer does the rest](phone.md).

| | iPhone, iPad: any browser | Android: Chrome | Android: Firefox | Why |
| --- | --- | --- | --- | --- |
| Record, mark, take photos | ✅ | ✅ | ✅ | |
| Record a call | ❌ | ❌ | ❌ | No phone browser passes on that sound |
| **Send to computer** | ✅ Shares it, for example with AirDrop | ✅ Goes to Downloads | ✅ Goes to Downloads | Browsers on Android don't share ZIP files |
| **Transcribe here** | ⚠️ from iOS 26, and it can run out of memory | ⚠️ from Android 12, on most phones | ❌ | [Graphics chip](#transcribing-needs-the-graphics-chip) |
| Photos also in the phone's own photos | ⚠️ After one tap | ✅ By itself, through Downloads | ✅ By itself, through Downloads | An iPhone doesn't let a page do it alone |
| Keeps recordings | ⚠️ Safari can delete them after a week without a visit | ✅ | ✅ | [Storage](#keeping-your-meetings) |

Chrome, Edge and Firefox on an iPhone are Safari inside, with another look. So another browser doesn't help there.

## Why

### Transcribing needs the graphics chip

The speech model makes so many calculations that an ordinary processor would be far too slow. Thoth therefore uses the graphics chip, and a web page reaches that through **WebGPU**. That is quite new, and each browser added it system by system:

| Browser | Windows | Mac | Linux | Phone |
| --- | --- | --- | --- | --- |
| Edge, Chrome | 113 | 113 | 144, some chips | Android 12, from 121 |
| Firefox | 141 | 145 on macOS 26, 147 on older versions; not with an Intel processor | Not yet | Not on Android yet |
| Safari | | 26, only on macOS 26 or later | | iOS 26 |

A new Safari on an older macOS is not enough: on macOS 15, Safari 26 still has no WebGPU. Without it you see this message, and Thoth can't transcribe:

![The message in a browser without WebGPU](images/no-webgpu.webp)

If your browser should have it, check that hardware acceleration is on. Your organisation can also have switched it off.

**Half precision.** Graphics chips that can calculate with smaller numbers (`shader-f16`) get a smaller speech model, of 450 instead of 630 MB. Which one you get depends on the browser and the chip.

**Speed.** Expect Firefox to be slower than Edge or Chrome on the same Windows laptop. We haven't measured how much.

### Recording a call

A web page can't listen to other tabs or programs by itself. It has to ask the browser to share a tab or the screen, and you choose what. Edge and Chrome then pass on the picture *and the sound*. Firefox and Safari pass on only the picture.

![In Edge and Chrome, the microphone and the call both reach Thoth. In Firefox and Safari, only the microphone does.](diagrams/browser-call.svg)

Thoth looks at what your browser can do, and offers only that. The picture on the right is from Firefox, and Safari gets the same choice:

| Edge and Chrome | Firefox and Safari |
| --- | --- |
| <img src="images/recording-settings.webp" width="300" alt="Record from: microphone and a browser tab"> | <img src="images/firefox-recording-settings.webp" width="300" alt="Record from: only the microphone, with an explanation"> |

**What you can do in Firefox or Safari:**

- Use Edge or Chrome just for the recording. Then save the meeting with **Download**, and add that file in the other browser if you like.
- Play the call through the loudspeakers, and record the microphone. Both sides then end up in one track, with a lower quality, and Thoth can tell the speakers apart less well. With headphones, only your own side is recorded.
- Record the call with another program, if you are allowed to, and drop the file on Thoth.

Mozilla has had [a request for sound sharing](https://bugzilla.mozilla.org/show_bug.cgi?id=1541425) since 2019. It is still open, without a date. If Firefox gets it, Thoth will need a small change and a test.

On a Mac, macOS can first ask whether Chrome may record the screen and the sound. That is in *System Settings > Privacy & Security*.

### Saving to a folder

Edge and Chrome can give a web page access to a folder that you choose. Thoth uses that to [keep everything in a folder](storage.md#keep-everything-in-a-folder), and for a [copy of every meeting](files.md#a-copy-of-every-meeting). Firefox and Safari don't have this, and have no plans for it that we know of. There, Thoth can only offer a file as a download, and doesn't see it again afterwards.

![With a folder, files follow your changes and can be read back. With Downloads, you get a copy of that moment.](diagrams/browser-saving.svg)

This is what **Settings > Storage** looks like in Firefox. A folder can't be chosen there, and the copy goes to Downloads:

<img src="images/firefox-settings-storage.webp" width="640" alt="Settings, Storage, in Firefox: everything in the browser, and a copy in Downloads">

So in Firefox and Safari:

- Switch on **Settings > Storage > Also save a copy in Downloads**.
- After you correct names or make a summary, download the meeting again. The first file doesn't change.
- To move to another computer or browser, use **Recordings > Add from file** with those ZIP files, or **Settings > Storage > Choose a folder…** for a whole folder at once.
- Remove files that you added from your Downloads folder yourself. Thoth can't do it there.

### Summaries on this computer

These models are larger, and need a graphics chip with half precision and enough memory.

- **Edge and Chrome** tell Thoth roughly how much memory the computer has. With less than 16 GB, summaries are off until you switch them on yourself.
- **Firefox and Safari** don't tell. So Thoth offers summaries there on every suitable graphics chip, also if there is too little memory. If the page then reloads during a summary, Thoth switches them off and says so.

If it doesn't work, there is still [the way through another AI service](summaries.md), in every browser.

### The small recorder

**Float** needs a window that stays on top of other programs. Edge and Chrome have had that since version 116, and Firefox since 151. Safari doesn't have it, so the button is missing there. Everything on it is also at the bottom of Thoth itself.

### Keeping your meetings

Your meetings are in the storage of your browser. All browsers may clear that when the disk is full. **Safari goes further: it deletes everything a site has stored after 7 days of using Safari without a visit to that site.** That includes your recordings and the models.

- Under **Settings > Storage**, press **Ask the browser to keep them**. Edge, Chrome and Safari decide by themselves, and Firefox asks you.
- In Safari, use Thoth from the Dock, or on an iPhone from the Home Screen. Apple excepts apps on the Home Screen from the 7 days. We found no such promise for the Dock, so save copies there too. The app starts empty, so [bring your meetings along as a file](files.md).
- In Edge and Chrome, you can [keep everything in a folder](storage.md#keep-everything-in-a-folder) instead. Then it stays when the browser's data is cleared.
- In every browser: save a copy of what you can't lose.

Each browser has its own storage. What you record in Edge is not in Firefox, unless you save it as a file and add it there.

## How this was checked

| | What was done |
| --- | --- |
| **Chromium**, the basis of Edge and Chrome | Most of Thoth, for a part with the real models. Not real Teams and Webex calls, or all computer sound. See [what has been tested](problems.md#what-has-and-hasnt-been-tested) |
| **Firefox 162**, on Linux | Recording a (generated) sound, off the record, the small recorder, listening back, reopening after a reload, minutes in Word and OpenDocument, saving a ZIP and adding it again with its signature, encryption with a password, and use offline. **With a stand-in for the speech model**, because Firefox has no WebGPU on Linux |
| **Safari** | Not tested. What is here comes from the documentation of Apple and WebKit |
| **Edge itself, Brave, Windows, Mac, real phones** | Not tested systematically |

So nobody has checked yet how fast and how well transcribing and summaries go in Firefox and Safari. Try it with the sample first.

Sources: the [compatibility data of MDN](https://github.com/mdn/browser-compat-data), the [WebGPU status page](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status), WebKit about [WebGPU on older versions of macOS](https://bugs.webkit.org/show_bug.cgi?id=299237) and [the 7 days](https://webkit.org/tracking-prevention/), Mozilla about [sharing sound](https://bugzilla.mozilla.org/show_bug.cgi?id=1541425) and [WebGPU on a Mac](https://bugzilla.mozilla.org/show_bug.cgi?id=1993341), Brave about [what it switches off](https://support.brave.app/hc/en-us/articles/36223805247245-What-does-brave-remove-from-the-Chromium-engine), and a test of [computer sound in Chrome on a Mac](https://blog.addpipe.com/getdisplaymedia-allows-capturing-the-screen-with-system-sounds-on-chrome-on-macos/).
