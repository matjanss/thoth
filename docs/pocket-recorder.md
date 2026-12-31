# Walk-through: the pocket recorder

[Contents](README.md) · See also: [On a phone](phone.md)

Open Thoth on your phone, and it is a pocket recorder: one big button, a camera and nothing to download. It works on iPhone and Android. Your computer then writes the transcript and the summary.

![The phone puts a recording or photos in one file, and you bring that to your computer](diagrams/phone.svg)

There are two ways to work together:

| | The phone | The computer |
| --- | --- | --- |
| **[A. The phone records](#a-the-phone-records)** | Records the meeting, with photos and marks | Writes the transcript afterwards |
| **[B. The computer records](#b-the-computer-records-and-the-phone-takes-the-photos)** | Only takes the photos and marks moments | Records the meeting, such as a Teams call |

In both, you [bring one file from the phone to the computer](#bring-the-file-to-your-computer) yourself. There is no link between the two, and nothing goes through a server.

## Set up the phone, once

1. Open **[matjanss.github.io/thoth](https://matjanss.github.io/thoth/)** in Safari on an iPhone, or in Chrome on Android.
2. Put it on your Home Screen, so that it is one tap away. In Safari: **Share**, and then **Add to Home Screen**. In Chrome: the menu **⋮**, and then **Add to Home screen**. On an iPhone, this also prevents that Safari deletes your recordings after a week without a visit.
3. Open Thoth from the Home Screen. Read the notice, agree, and make a short test recording. The phone asks whether Thoth may use the microphone. Allow it.

On the computer, download the speech model once: see [Getting started](getting-started.md).

## A. The phone records

### 1. Record

Tell the people in the meeting that you record, and press **Record**. Put the phone in the middle of the table, with the screen on and Thoth in front.

<img src="images/phone.webp" width="250" alt="The first screen on a phone, with the button Record"> <img src="images/phone-recording.webp" width="250" alt="Recording on a phone, with one mark and one photo">

### 2. Take a photo of the whiteboard

Press **Take a photo** while the recording runs. The camera opens, and the recording should go on. On some phones, the camera stops the microphone for a moment. Thoth then says how much is missing.

- The photo gets the time at which you took it, and later shows at that place in the transcript.
- **Add a photo** adds one that you already have.
- **Mark** puts a star at an important moment. **Pause** hears nothing until you go on.

### 3. Stop, and look at what you have

Press **Stop recording**. You can listen to it, write a note behind a star, and add more photos.

<img src="images/phone-stopped.webp" width="250" alt="The recording after stopping, with a star and a photo"> <img src="images/phone-send.webp" width="250" alt="The window Send to computer">

### 4. Send it

Press **Send to computer**. Thoth puts the audio, the photos and the marks in one ZIP file. When it says *Ready*, press the button once more:

- **On an iPhone** the share menu opens.
- **On Android** the file goes to the folder **Downloads**.

Did you make several recordings? **Send … recordings to computer**, under the list, puts everything that you haven't sent yet in one file.

Now [bring the file to your computer](#bring-the-file-to-your-computer).

### 5. Import it on the computer

Open Thoth on the computer, and drop the file on the window. Or press **Recordings**, and then **Add from file**. Thoth shows what is in it:

<img src="images/phone-import.webp" width="560" alt="Adding a recording from a phone on the computer">

Press **Add**. The switch *I recognise this key* is optional, and only about [signatures](privacy.md#signatures).

Thoth then writes the transcript by itself. The photo and the star are at the moment when you made them:

![The transcript on the computer, with the photo from the phone in its place](images/phone-imported.webp)

From here everything is as for any other meeting: [name the speakers](transcript.md#naming-the-speakers), and have a [summary](summaries.md) or [minutes](files.md#minutes-in-word-or-pdf) made. The photos can go along in the minutes.

## B. The computer records, and the phone takes the photos

This is for a call, or a meeting where your laptop is on the table anyway.

1. On the computer, press **Record**, as [always](recording.md).
2. On the phone, press **Take photos** instead of *Record*. The phone doesn't record any sound now.
3. Press **Take a photo** or **Mark this moment** as often as you like. You can type a note behind a star.

   <img src="images/batch.webp" width="250" alt="Photos and a mark on a phone">

4. After the meeting, stop the recording on the computer.
5. On the phone, press **Send to computer**, and [bring the file over](#bring-the-file-to-your-computer).
6. Drop the file on Thoth on the computer. It finds the meeting by the time at which you took the photos. Check that it is the right one, and press **Add to this meeting**.

   <img src="images/match.webp" width="560" alt="Thoth found the meeting that the photos belong to">

7. The photos are now in the transcript, each at its own time:

   ![A photo from the phone in the transcript of the computer](images/matched.webp)

Phone and computer need the same time. They have that if both set their clock automatically. **Keep apart** saves the photos without a meeting, and you can add them to one later.

## Bring the file to your computer

| From | To | How |
| --- | --- | --- |
| iPhone | Mac | **AirDrop.** Choose your Mac in the share menu. The file arrives in *Downloads* |
| iPhone | Windows | **Link to Windows.** Install [this app](https://apps.apple.com/us/app/link-to-windows/id6443686328) and connect it with *Phone Link* on the computer. Then choose it in the share menu. **Or a USB stick** that fits the iPhone: choose **Save to Files** in the share menu, and pick the stick |
| Android | Windows | **[Quick Share](https://support.google.com/android/answer/13801258).** Install it on the computer. On the phone, open the file in the app *Files*, and share it. **Or a cable:** choose *File transfer* on the phone, and copy the file from its folder *Download* |
| Android | Mac | **A USB stick**, or a program for the Mac that can read Android phones over a cable |

- **An iPhone with only a cable doesn't work on Windows.** Windows then sees the photos of the phone, but not this file.
- **We don't know which way *Link to Windows* sends a file.** Microsoft doesn't say whether it always goes directly. If that matters, set a password, or use a USB stick.
- **By e-mail or through a cloud service** also works, but then the file leaves your own devices. Open **Password** in the window *Send to computer*, and set one first. The file is then encrypted, and ends in `.thoth`. On the computer, Thoth asks for the password. An iPhone saves such a file in *Downloads* in the app *Files*, and you share it from there.

## Afterwards

- **On the phone**, the list shows what you sent. The phone keeps the last 20 recordings, and older ones that you haven't sent. Check that a recording has arrived before you delete it.
- **On the computer**, you no longer need the file in *Downloads*. In Edge and Chrome, Thoth [offers to delete it](files.md#deleting-a-file-after-adding-it).
- **Your photos in the phone's own photos too:** see [On a phone](phone.md#photos-in-the-phones-own-photos-too).

## If something goes wrong

| What you see | What to do |
| --- | --- |
| The recording has a gap | The phone locked, or you took a call. Thoth says how much is missing. Keep Thoth in front |
| The page closed during the recording | Open Thoth again. It [puts the recording together](recording.md#after-the-recording), up to about the last 5 seconds |
| No transcript starts on the computer | It waits while you type, play sound or record. Otherwise open the recording, and press **Transcribe** |
| *Add from file* doesn't show the file | Look in *Downloads*, or in its folder *Quick Share*. The name starts with *Thoth* and the date |
| The photos are at the end of the transcript | They were taken before or after the recording, or the clocks differ. Change the time below a photo |

This way of working was tested with an imitated iPhone in Chromium, and the real files in between. It was **not tested with real phones**, their cameras, AirDrop, Link to Windows or Quick Share. So try it once with a short recording before a meeting that matters.
