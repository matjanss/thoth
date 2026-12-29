# Files and copies

[Contents](README.md) · Previous: [Recordings](recordings.md) · Next: [Privacy and proof](privacy.md)

## Saving a meeting as a file

Press **Save as file** in the details of a meeting, or **Download > Everything** in a transcript.

<img src="images/save-as-file.webp" width="520" alt="Saving a meeting as a file">

You get one ZIP file, which opens on any computer, without Thoth:

```
2026-12-15 10.00 Website relaunch- weekly meeting.zip
├── transcript.md
├── summary.md
├── recording.mp3
├── documents/
│   ├── Agenda website relaunch.docx
│   └── …
├── meeting.json          everything Thoth knows about the meeting
└── signature/            to check that nothing was changed
```

With several meetings in one file, each has its own folder. One file can hold 4 GB.

### With a password

Fill in a password of at least 10 characters, and the file is encrypted. It then ends in `.thoth`, and only Thoth can open it. **Nobody can recover it if you forget the password.** Use one for anything that goes by e-mail or through a cloud service.

## Saving automatically

Choose in **Settings > General > Save automatically**. This is for computers.

<img src="images/settings-general.webp" width="560" alt="The settings for saving automatically">

| Choice | What happens when a transcript is done |
| --- | --- |
| **Off** | Nothing. You save what you want to keep |
| **To Downloads** | The browser downloads the ZIP file. Later changes are not in it |
| **To an archive folder you choose** | The ZIP file goes to your folder, and follows the changes you make in Thoth. Only in Edge and Chrome |

If that folder is synchronised, for example with OneDrive or iCloud, the files leave your computer. Choose a folder that isn't, if you don't want that.

The browser sometimes asks for permission for the folder again. Thoth then shows a message in the side panel with an **Allow** button, and saves what was waiting.

With **Also keep saved meetings in Thoth** off, a meeting leaves Thoth once it is in the folder and you open another one.

### Rebuilding from the folder

The folder is also your safety net. If the browser's data is cleared, or you get a new laptop:

1. Choose the folder again under **Save automatically**.
2. Thoth reports the meetings it finds. Press **Look at them**, and add them.

**Rebuild from this folder** reads everything in it again, also what you deleted in Thoth before.

## Adding a file to Thoth

Press **Add from file** under Recordings, or drop the file on the window. Thoth shows what is in it, and whether it was changed since it was signed:

<img src="images/add-from-file.webp" width="560" alt="Adding a meeting from a file">

A meeting that you already have is skipped, unless the one in the file is newer. For the switch *I recognise this key*, see [Signatures](privacy.md#signatures).

## From a phone to a computer

<img src="images/phone.webp" width="260" alt="Thoth on a phone"> <img src="images/phone-send.webp" width="260" alt="Sending meetings to a computer">

1. On the phone, press **Send to a computer**, **Make the file**, and **Share the file** or **Save the file**.
2. Bring the file over: with AirDrop to a Mac, or with a cable to Windows. By e-mail or cloud, set a password first.
3. On the computer, open **Recordings** and press **Add from file**.
