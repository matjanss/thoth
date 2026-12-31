# Where your data is

[Contents](README.md) · Previous: [Files and copies](files.md) · Next: [Privacy and proof](privacy.md)

Everything Thoth knows is on your own computer: in the storage of your browser, or in a folder that you choose. **Settings > Storage** shows which, and is also the place for [copies](files.md#a-copy-of-every-meeting) and [encryption](#encryption).

![Thoth works from the storage of the browser or from a folder. A copy can go to a second place.](diagrams/storage.svg)

<img src="images/settings-storage.webp" width="640" alt="Settings, Storage: where the meetings are, copies and encryption">

- **What takes up space** has a **Remove** button for the audio, for the documents and photos, and for each model. Thoth asks again before it downloads a model a second time.
- **Ask the browser to keep them** asks the browser not to delete your recordings by itself when the disk is full.
- **Remove everything from this browser** clears all of Thoth at once: the meetings, the models, the settings and the key for signing.

## Keep everything in a folder

Only in Edge and Chrome, on a computer. Thoth asks about it the first time you open it. Later, press **Keep everything in a folder…** Select a folder, and Thoth creates a sub-folder there, called *Thoth-data*, and moves everything to it: the meetings, their audio and documents, the models and the settings. From then on it works from that folder. Without it, the side panel says *Kept in this browser only*.

<img src="images/storage-folder.webp" width="640" alt="The same settings, with everything in a folder">

- **Where it is:** Thoth shows, for example, *Documents › Thoth-data*. A browser only tells a web page the name of a folder that you choose, not its full path. **Show where this is…** opens the browser's own window at the folder, and there you can see the path. Cancel that window afterwards.
- **If the browser's data is cleared**, or on another computer: press the same button and choose the same folder. Everything is there again, with your settings, and without downloading the models.
- **If the folder has other settings for [automatic clean-up](privacy.md#automatic-clean-up) than you have**, Thoth shows them, says what they would remove right away, and asks. Until you agree, your own stay.
- **The browser can ask permission** when you open Thoth. Choose to allow it on every visit, if it offers that. With **Go on without it** you can record straight away. That recording goes to the folder the next time you open it.
- **If the folder can't be reached**, for example because its disk was taken out, what you do is kept in the browser and goes to the folder later. Thoth says so in the side panel.
- **Moving the folder:** close Thoth, move the folder that has *Thoth-data* in it, open Thoth, and press **Choose the folder again**.
- **A folder *Thoth data* from before**, with a space, stays in use under that name.
- **Back to the browser:** **Keep everything in this browser again…** copies everything back. The files stay in the folder until you delete them.

What stays in the browser: the page itself, a copy of the settings, the key for signing, which folder you chose, and the parts of a running recording until it is done.

**It is not a backup**, and Thoth is an early beta version, so keep what you really need outside Thoth too. What you delete in Thoth is deleted in the folder. And without [encryption](#encryption), everyone who can open the folder can read the files. In a synchronised folder, such as OneDrive or iCloud, they leave your computer. Use the folder in one browser at a time.

For a second place, such as another disk, let Thoth [save a copy of every meeting](files.md#a-copy-of-every-meeting). The audio is then stored twice.

## Encryption

Under **Settings > Storage**, **Encrypt my meetings with a password** encrypts what Thoth keeps of your meetings. It is off unless you switch it on, and it is there on computers, not on phones.

<img src="images/encrypt.webp" width="480" alt="Choosing a password">

![The password opens your key, and that opens your meetings. The recovery key opens them without the password.](diagrams/encryption.svg)

| Encrypted | Not encrypted |
| --- | --- |
| Transcripts, summaries, notes, titles and names of speakers | The models |
| Audio, documents and photos | Your settings, such as the word list, the categories and the names that are always taken out |
| All this in the browser, in the folder of Thoth and in the copies | How many meetings there are, how large they are and when they changed. The folder of a copy also has its date and time in its name |
| The parts of a running recording | Files that you download yourself, unless you give them a password |

- **Thoth asks for the password** each time you open or reload it:

  <img src="images/password.webp" width="480" alt="The question for the password when Thoth opens">

- **You get a recovery key.** If you forget the password, only that key opens your meetings. Thoth shows it once and doesn't keep it, so print it or put it in a password manager. Encrypting starts after you typed its last 6 characters.
- **Without the password and the recovery key, your meetings are lost.** Nobody can open them, not even the maker of Thoth.
- **What was already there** is encrypted too. If you close Thoth halfway, it goes on the next time. Copies from before, such as in a backup or in the earlier versions of a synchronised folder, stay readable.
- **Changing the password** doesn't change the recovery key. Somebody with an old copy of your folder can still open that copy with the old password.
- **Switching it off** decrypts everything.
- **It protects what is on the disk.** While Thoth is open, your meetings are open as well.
- **The keys are post-quantum.** Both your key and the recovery key combine ML-KEM-768 with X25519, so that files copied today can't be opened later with a quantum computer.

<img src="images/recovery-key.webp" width="480" alt="The recovery key, which Thoth shows once">

### If you forget the password

Press **I forgot the password** where Thoth asks for it, fill in the recovery key, and choose a new password. The recovery key stays the same.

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

Versions of Thoth from before 31 December 2026 can't read encrypted meetings. They say that they can't reach the archive, and leave everything as it is.

## Bring back a whole folder

**Choose a folder…** reads all files with meetings in a folder at once, also in folders below it, instead of adding them one by one. It is there in Firefox and Safari, which can't keep a folder. It also reads a folder that Edge or Chrome made with *Keep everything in a folder*. The browser may call this uploading, but nothing leaves your computer.

If Thoth is still empty, it takes over the settings in that folder too, but only what has the right form. Which signers you recognise stays in the browser where you confirmed them.

## What your browser tells its maker about files

Browsers can check whether a file that a web page saves is safe. **They ask their maker, and send the name of the file along.** The browser does this and not Thoth, so it is not on the [receipt](privacy.md#the-receipt).

**Chrome** asks Google. We measured this in Chromium 159 with its normal settings. It sends the name, the size, the SHA-256 code and the address of the page, not the content. Of a ZIP file, it also sends the names of some files inside it. It depends on how a name ends:

| | Asks Google | We saw no question |
| --- | --- | --- |
| Downloads | `.zip`, `.thoth`, `.docx`, `.odt`, `.ods`, `.mm`, `.opml`, `.srt` | `.md`, `.txt`, `.mp3` |
| The folder for everything, and the one with copies | | All of it, because Thoth only uses endings that Chrome doesn't ask about. That is why a Word file is called `….docx.txt` there |
| Files inside a ZIP | Word, Excel and PowerPoint files, and the signature | `.md`, `.txt`, `.json`, `.pdf`, `.jpg`, `.mp3` |

**Edge** has a check of its own: Microsoft says that it gets the name and address of a download. We haven't measured that.

So Thoth gives saved files [a name that says nothing](files.md#file-names). To prevent the question altogether, switch off *Safe Browsing* in the settings of Chrome.
