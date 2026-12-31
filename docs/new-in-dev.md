# New in dev

[Contents](README.md)

This is in the [dev version](https://matjanss.github.io/thoth/dev/) and not yet in the stable one. The other pages describe stable.

## The first time you open Thoth

Thoth starts with a **security and privacy notice**. It says what Thoth does with your data, what it doesn't promise, and what you shouldn't use it for. You go on after you tick that you agree. At the top you can choose the language of Thoth, if that of your browser isn't the one you want.

<img src="images/new-notice.webp" width="560" alt="The security and privacy notice, with a choice of language and a box to tick">

If you already used Thoth, you see the notice once too. You can read it again under **Settings > About**.

## Where your meetings are

The settings under *Saving* and *Storage* are now one page, **Settings > Storage**. After the notice, Thoth asks once in Edge or Chrome on a computer where to keep your meetings.

<img src="images/new-where.webp" width="480" alt="Where should Thoth keep your meetings? Choose a folder, or not now">

- **Choose a folder…** lets you select a folder on your computer. Thoth creates a sub-folder there, called *Thoth-data* (in the dev version: *Thoth-data-dev*), and stores everything in it: the meetings, their audio and documents, the models and the settings. It stays when the browser's data is cleared.
- **Not now** keeps everything in the browser. The side panel then says *Kept in this browser only*, and a click on that lets you choose a folder after all.
- **Firefox and Safari** can't use a folder. Thoth tells you so once, and keeps everything in the browser.

**Settings > Storage** shows the folders in use, such as *Documents › Thoth-data*. A browser only tells a web page the name of a folder that you choose, not its full path, so Thoth can't show that. **Show where this is…** opens the browser's own window at the folder, and there you can see the path. Cancel that window afterwards.

## A copy of every meeting

**Also save a copy in another folder** gives every meeting a second place, such as another disk. Thoth keeps its own. In Firefox and Safari, the copy goes to Downloads.

<img src="images/new-storage.webp" width="640" alt="Settings, Storage: where the meetings are, copies and encryption">

- **Each meeting is a normal folder**, named with the date and time. It holds the transcript, the summary, the audio, the documents and the signature. You can open them without Thoth. Earlier versions made a ZIP file, and Thoth replaces that by a folder when the meeting changes.
- **A copy follows your changes.** If you delete the meeting in Thoth, its copy goes too. Files that you put there yourself stay.
- **In Downloads** it is still one ZIP file, because a web page can't make folders there. It doesn't follow your changes.
- **Move meetings there** takes a meeting out of Thoth once its copy is complete. It is then only in that folder. **Read this folder back in** brings the meetings back.
- **File and folder names** have no spaces, such as `Thoth-2026-12-15-10.00`. A folder *Thoth data* from before stays in use under that name.
- **File names** never have the title of the meeting in them, because [browsers can send those to their maker](storage.md#what-your-browser-tells-its-maker-about-files). The setting for that is gone.

To pass a meeting on, **Download > Everything** still makes one ZIP file.

## Encryption

Under **Settings > Storage**, **Encrypt my meetings with a password** encrypts what Thoth keeps of your meetings. It is off unless you switch it on, and it is there on computers, not on phones.

<img src="images/new-encrypt.webp" width="480" alt="Choosing a password">

| Encrypted | Not encrypted |
| --- | --- |
| Transcripts, summaries, notes, titles and names of speakers | The models |
| Audio, documents and photos | Your settings, such as the word list, the categories and the names that are always taken out |
| All this in the browser, in the folder of Thoth and in the copies | How many meetings there are, how large they are and when they changed. The folder of a copy also has its date and time in its name |
| The parts of a running recording | Files that you download yourself, unless you give them a password |

- **Thoth asks for the password** each time you open or reload it.
- **You get a recovery key.** If you forget the password, only that key opens your meetings. Thoth shows it once and doesn't keep it, so print it or put it in a password manager. Encrypting starts after you typed its last 6 characters.
- **Without the password and the recovery key, your meetings are lost.** Nobody can open them, not even the makers of Thoth.
- **What was already there** is encrypted too. If you close Thoth halfway, it goes on the next time. Copies from before, such as in a backup or in the earlier versions of a synchronised folder, stay readable.
- **Changing the password** doesn't change the recovery key. Somebody with an old copy of your folder can still open that copy with the old password.
- **Switching it off** decrypts everything.
- **It protects what is on the disk.** While Thoth is open, your meetings are open as well.
- **The keys are post-quantum.** Both your key and the recovery key combine ML-KEM-768 with X25519, so that files copied today can't be opened later with a quantum computer.

<img src="images/new-recovery-key.webp" width="480" alt="The recovery key, which Thoth shows once">

### Open the files without Thoth

The files are in the open format [age](https://age-encryption.org), and end in `.age.txt`. With the program `age`, version 1.3 or later, a file with the recovery key opens each of them:

```
age -d -i Thoth-recovery-key.txt -o recording.mp3 recording.mp3.age.txt
```

With the password it takes two steps. The first makes a file that opens everything, so delete that afterwards. In a folder with copies, `key.age.txt` is called `Thoth-key-….age.txt`.

```
age -d -o key.txt key.age.txt
age -d -i key.txt -o recording.mp3 recording.mp3.age.txt
```

### Going back to an older version

A version of Thoth from before this one can't read encrypted meetings. It says that it can't reach its archive, and leaves everything as it is.

## Settings, Models

This page no longer says whether a model is loaded, because Thoth loads each one by itself when it needs it. **Download**, on the start screen, now starts the first download directly. You don't have to go to the settings for it.
