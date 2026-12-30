# Recording

[Contents](README.md) · Previous: [Browsers](browsers.md) · Next: [The transcript](transcript.md)

Tell the people in the meeting that you record. In many countries and organisations you need their permission.

## Before you start

Open **Recording settings** under the red button. Thoth remembers your choices.

<img src="images/recording-settings.webp" width="330" alt="The recording settings">

| Setting | What it does |
| --- | --- |
| **Record from** | See [below](#what-to-record) |
| **Language** | *Automatic* detects the language again for every part of up to 35 seconds, so a meeting can switch languages. If the whole meeting is in one language, choose it, and short remarks can't be taken for another one |
| **Text style** | *Clean* leaves out fillers such as “um”. *Verbatim* keeps them |
| **Time limit** | Stops the recording by itself after 30, 60 or 90 minutes, or a time of your own, up to 600 minutes |

The languages are English, Dutch, Arabic, Chinese (Mandarin), French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.

### What to record

| Choice | For | What to do after you press Record |
| --- | --- | --- |
| **Microphone** | A meeting in the room | Allow the microphone |
| **Microphone and a browser tab** | Teams or Webex in the browser | Pick the tab of the meeting, and make sure that sharing its audio is on |
| **Microphone and all computer sound** | The Teams or Webex app | Pick your entire screen, and switch on sharing the system audio. Other sounds of the computer are recorded too |

The last two are only offered in browsers that can share sound: Edge and Chrome, [not Firefox and Safari](browsers.md#recording-a-call). Your browser asks what to share, because it only gives sound together with a picture. Thoth stops the picture at once and keeps none of it.

With a call, your microphone and the call are two separate tracks. So Thoth knows which side said what, also when people talk at the same time. Headphones help: without them, the microphone also hears the call. Thoth leaves out most of that echo.

If Thoth hears nothing from the call for ten seconds, it says so. Then stop, and check what you share.

## During the recording

Press **Record**. The time and the sound are at the bottom, next to **Stop recording**.

![A running recording](images/recording.webp)

- Keep the tab open. You can use other tabs and programs.
- Thoth keeps the screen on, because a sleeping laptop stops the recording.
- **Photo** adds a picture, such as of the whiteboard. See [Photos](transcript.md#photos).
- The rest of the settings can't be changed now, but the time limit can.

A minute before the time limit, Thoth warns you and opens the settings. Choose a longer time to go on:

<img src="images/time-limit.webp" width="330" alt="The warning before the time limit">

### Text while you record

Switch on **Settings > Recording > Show the text while recording** to read along. The text follows about 10 to 30 seconds behind, and the names of the speakers come when you stop.

![The text appears during the recording](images/live-text.webp)

It is off by default, because the graphics chip then works during the whole meeting: the battery drains faster, and other programs can slow down. The text can also hold slightly more mistakes. **Transcribe again** writes it once more, in longer parts.

### Marking a moment

Press **Mark**, or the **M** key, when something matters. In the transcript a star appears at that time, where you can add a note. Click its time to listen from five seconds before.

You can also mark moments while you listen back. A summary covers what you marked.

### Off the record

![Off the record during a recording](images/off-record.webp)

Click **Off the record**, or press the **O** key, and Thoth hears nothing until you press it again. Hold the button or the key, and it lasts as long as you hold it.

Thoth doesn't cut anything out afterwards: the microphone and the call are switched to silence before the recorder, so what is said is never recorded. The transcript shows only that it happened and for how long. The call itself goes on, so the people in it still hear you.

Sound from up to a tenth of a second around the switch can fall on either side. If you leave the window while holding the key, Thoth stays off the record, until you go back yourself.

### Your own notes

![The agenda and your own notes while recording](images/desk.webp)

While you record there is a notepad on the right. Type a few words per line. Afterwards, the kind of summary **My rough notes, filled in** follows your lines in your order, and completes them from the transcript. Your own words stay as you typed them. What you didn't write down comes under "Also discussed", and lines that the model skipped come under "Not filled in".

The notes are stored with the meeting, on the **Details** tab. Thoth also keeps when you began each line, so that the model knows where to look.

### The agenda and the time

Type an agenda on the **Details** tab of a meeting you prepare, one point per line, with minutes if you like: `Budget 10 min`. An agenda among the documents is filled in by itself. Give the length of the meeting too, and the points without minutes share the time that is left.

While you record, press **Next point** when the next one begins. Thoth doesn't guess that. It tells you when the time for a point is over, when less than 10 minutes are left, and how many points are still to come. The [small recorder](#the-small-recorder) shows it too.

For calls there is also **Settings > Recording > Say so when my side of a call talks without a break**, which is off at first. It counts seconds and keeps nothing. It works only for a call, because Thoth then hears your microphone and the others apart.

### The small recorder

**Float**, next to the other buttons, opens a small window that stays on top of other programs, with the time, **Mark**, **Off the record** and **Stop**. The M and O keys work there after you click in it.

The button is only there if your browser can do this. Edge, Chrome and Firefox can, and Safari can't.

### When nobody talks

After 5 minutes of silence Thoth warns you, also in the title of the tab. After 10 minutes it pauses, and hears nothing until you press **Continue recording**. So a forgotten recording doesn't pick up the next conversation. The transcript shows the pause.

The clock runs on during a pause, and the recording holds silence there. Switch this off in **Settings > Recording > Notice when nobody talks**.

## After the recording

Press **Stop recording**. Thoth keeps the audio, signs it, and writes the transcript. If something goes wrong with the transcript, the recording stays, and you can try again from [Recordings](recordings.md).

**A recording is saved while it runs**, every 5 seconds. If the browser closes or reloads the page, open Thoth again: it puts the recording together, tells you how much it saved, and shows it in the list. At most about the last 5 seconds are missing. A call that was cut off has both sides in one track. The [signature](privacy.md#signatures) says that the recording was cut off.

Did you stop too early, and record the rest as a new meeting? You can [merge them](recordings.md#merging-the-parts-of-a-meeting).

## A file you already have

Drop an audio or video file anywhere on the window. If you do this often, switch on **Settings > Recording > Show the “Open a file” button**.

Which kinds of files work depends on your browser. MP3, M4A and WAV work nearly everywhere.
