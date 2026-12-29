# Problems and limits

[Contents](README.md) · Previous: [All settings](settings.md) · Next: [Architecture](architecture.md)

## When something goes wrong

| What you see | What to do |
| --- | --- |
| *Thoth needs WebGPU* | Use a [browser that has it](getting-started.md#what-you-need), and switch on hardware acceleration in its settings |
| *The microphone could not be used* | Allow the microphone for this page, with the icon next to the address. On a Mac, also in System Settings > Privacy & Security > Microphone |
| *Nothing was shared* | Try again and choose a tab or screen. If the browser gave no choice, your organisation may have blocked sharing |
| *The call was shared without its sound* | Try again, and switch on sharing the audio where you choose the tab or screen |
| *No sound from the call yet* | Fine if nobody talks. Otherwise you share the wrong tab or screen |
| Only the microphone can be chosen | This browser can't record a call. Use Edge or Chrome |
| *No speech was found* | Listen to the recording. If it is silent, the wrong microphone was used. Choose another one in the browser or the system, and record again |
| *This browser could not read the audio* | Convert the file to MP3 or WAV with another program |
| One person appears as two speakers | Give both the same name |
| Two people appear as one | Click the name above a paragraph and [choose who said it](transcript.md#correcting-who-said-something) |
| Many wrong words | Choose the language instead of *Automatic*, or try the full [speech model](settings.md#models), and press **Transcribe again** |
| *Transcription failed*, or the page reloads | Probably too little memory. Close other programs and tabs, and use Nano |
| *Summaries on this computer are now off* | The browser ran out of memory during a summary. Try a smaller model, with other programs closed |
| *The browser wants your permission* for a folder | Press **Allow** |
| Meetings are gone | The browser's data was cleared, or you use another browser or profile. [Rebuild from your archive folder](files.md#rebuilding-from-the-folder), or add a file you saved |
| *Thoth is open in another tab with an older version* | Close that tab, and reload this one |
| The page looks wrong after an update | Reload it |

## Limits

- **The models make mistakes**, mostly with names, numbers, people who talk at the same time, and people far from the microphone.
- **Speakers:** at most eight, or eight on each side of a call. Thoth keeps no voice profiles.
- **Words in the transcript can't be edited** in Thoth.
- **PDF:** kept with a meeting, but not read for a summary.
- **Saved files:** at most 4 GB in one ZIP.
- **Storage belongs to one browser on one computer.** Another browser, another profile and a private window each have their own.
- **Safari** can delete everything after about a week in which you don't open Thoth. Use it from the Dock (*File > Add to Dock*), and save copies.

### On a phone

- The browser can end the page when memory runs out, above all on an older iPhone with a long recording. Until you stop, a recording is only in memory. For a meeting that matters, use a laptop.
- The last 20 meetings are kept. There is no archive with search, no automatic saving, and no summary on the device.
- Only the microphone can be recorded.

## What has and hasn't been tested

Thoth is a demo. Its functions were tested in Chromium, the basis of Edge and Chrome, for a large part with short and made-up recordings.

Not tested systematically: Edge on Windows, Firefox and Safari, recording real Teams and Webex calls, recording all computer sound, meetings of an hour or more, and archives of many gigabytes. So try it with a short meeting on your own laptop before you rely on it.
