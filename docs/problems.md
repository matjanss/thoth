# Problems and limits

[Contents](README.md) · Previous: [All settings](settings.md) · Next: [Architecture](architecture.md)

## When something goes wrong

| What you see | What to do |
| --- | --- |
| *Thoth needs WebGPU* | Use a [browser that has it](browsers.md#transcribing-needs-the-graphics-chip), and switch on hardware acceleration in its settings |
| *The microphone could not be used* | Allow the microphone for this page, with the icon next to the address. On a Mac, also in System Settings > Privacy & Security > Microphone |
| *Nothing was shared* | Try again and choose a tab or screen. If the browser gave no choice, your organisation may have blocked sharing |
| *The call was shared without its sound* | Try again, and switch on sharing the audio where you choose the tab or screen |
| *No sound from the call yet* | Fine if nobody talks. Otherwise you share the wrong tab or screen |
| Only the microphone can be chosen | This browser [can't record a call](browsers.md#recording-a-call). Use Edge or Chrome |
| *No speech was found* | Listen to the recording. If it is silent, the wrong microphone was used. Choose another one in the browser or the system, and record again |
| *This browser could not read the audio* | Convert the file to MP3 or WAV with another program |
| One person appears as two speakers | Give both the same name |
| Two people appear as one | Click the name above a paragraph and [choose who said it](transcript.md#correcting-who-said-something) |
| Many wrong words | Choose the language instead of *Automatic*, or try the full [speech model](settings.md#models), and press **More > Transcribe again**. For names and terms, use a [word list](transcript.md#your-own-word-list) |
| *Transcription failed*, or the page reloads | Probably too little memory. Close other programs and tabs, and use Nano |
| *Summaries on this computer are now off* | The browser ran out of memory during a summary. Try a smaller model, with other programs closed |
| *The browser wants your permission* for a folder | Press **Allow** |
| One meeting became two recordings | [Merge them](recordings.md#merging-the-parts-of-a-meeting) |
| Meetings are gone | Just after an update: reload the page. Otherwise the browser's data was cleared, or you use another browser or profile. With a [folder for everything](storage.md#keep-everything-in-a-folder), choose it again. If not, [read your folder with copies back in](files.md#reading-the-folder-back-in), or add a file you saved |
| You forgot the password of your [encrypted meetings](storage.md#encryption) | Open them with the recovery key, and choose a new password. Without either, nobody can open them |
| *Thoth is open in another tab with an older version* | Close that tab, and reload this one |
| The page looks wrong or empty after an update | Reload it. The browser can mix old and new files if you used Thoth less than 10 minutes before. Your meetings are still there |

## Limits

- **Early beta:** parts may change or stop working. Keep what you really need, such as reports and minutes, outside Thoth.
- **Firefox and Safari can do less** than Edge and Chrome: no sound of a call, and no folder for your meetings. See [Browsers](browsers.md).
- **The models make mistakes**, mostly with names, numbers, people who talk at the same time, and people far from the microphone.
- **Speakers:** at most eight, or eight on each side of a call. Thoth keeps no voice profiles.
- **PDF:** kept with a meeting, but not read for a summary.
- **Saved files:** at most 4 GB in one ZIP.
- **Storage belongs to one browser on one computer**, unless you [keep everything in a folder](storage.md#keep-everything-in-a-folder). Another browser, another profile and a private window each have their own.
- **Safari** can delete everything after about a week in which you don't open Thoth. Use it from the Dock (*File > Add to Dock*), and save copies.

### On a phone

- The phone can stop the microphone when it locks or when you take a call. For a meeting that matters, use a laptop.
- **Transcribe here** can fail when memory runs out, above all on an older iPhone. The recording stays.
- The last 20 meetings are kept, and older ones that you haven't sent yet. There is no archive with search, no automatic saving, and no summary on the device. A tablet can have [the full version](phone.md).
- Only the microphone can be recorded.

## What has and hasn't been tested

Thoth is an early beta version. Its functions were tested in Chromium, the basis of Edge and Chrome, for a large part with short and made-up recordings.

Newer parts, on a computer without a graphics chip:

- Recording with the real speech model: the part off the record is silent in the MP3, and isn't in the text.
- Questions with Gemma 4 E2B, on a short made-up meeting in English and Dutch.
- Haiku and what was really said with Gemma 4 E2B, on a few made-up Dutch and English sentences.
- The Word and OpenDocument files in LibreOffice, and the OpenDocument files with the ODF Validator.
- The mind map in Freeplane 1.13. The `.opml` file was only checked for its structure.
- The new kinds of summary with Gemma 4 E2B, on two short made-up meetings.
- Filling in notes, changing a summary and asking all meetings with Gemma 4 E2B, on a few short made-up meetings. It sometimes left out the action items or the times.
- The receipt, next to a list of all requests that the browser made.
- The phone version and the full version on a tablet with the screen sizes of an iPhone and an iPad, not on real ones.
- Photos from a phone in Chromium, with made-up photos, not with a real phone, AirDrop or its camera.
- Deleting files after adding them with real files and the real question of the browser, in Chromium on Linux.
- A recording that is cut off by reloading the page.
- Every screen in the six languages, for leftover English and texts that don't fit. The translations were written by a language model, and no native speaker has checked them yet.
- Merging, with short made-up recordings: the sound, the silence in between, the times, the names and the signature.
- Updating from the version of 29 December 2026 with 31 meetings, their audio, documents, signatures and settings.
- Updating from the version of 29 to that of 30 December 2026 with 31 meetings, their audio, documents, signatures, settings, folder with copies and an own kind of summary, and going back.
- Updating from the version of 30 December 2026 to that of 31 December, with everything in the browser and with a folder, and going back.
- Encryption with a password, copies as folders and moving meetings, in Chromium and partly in Firefox on Linux, with short made-up meetings: closing Thoth halfway, the recovery key, another password, switching it off, and opening the files with the program age 1.4.0.
- Everything in a folder, in Chromium on Linux: the real window for choosing a folder and the real permission question, moving 400 made-up meetings there and back, a cleared browser, a folder that is gone, files that can't be written, a second tab, recording, a recording that was cut off, and the real speech model from that folder.
- The names that Chromium sends to Google, and the rules against other sites, with hostile code put in a library on purpose.
- Firefox 162 on Linux: recording, listening back, minutes, ZIP files, signatures and use offline, [with a stand-in for the speech model](browsers.md#how-this-was-checked).

Not tested systematically: Edge on Windows, Safari, Firefox with the real models, a real iPhone, iPad or Android phone, Microsoft Word itself, the print window, recording real Teams and Webex calls, recording all computer sound, meetings of an hour or more, archives of many gigabytes, and a folder for everything, copies or encryption on Windows, on a Mac, on a network drive, in OneDrive, or with summary models in it. So try it with a short meeting on your own laptop before you rely on it.
