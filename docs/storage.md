# Where your data is

[Contents](README.md) · Previous: [Files and copies](files.md) · Next: [Privacy and proof](privacy.md)

Everything Thoth knows is in the storage of your browser, on your own computer. **Settings > Storage** shows what that is, and lets you keep it in a folder instead.

<img src="images/settings-storage.webp" width="640" alt="Settings, Storage: where the data is, and what takes up space">

- **What takes up space** has a **Remove** button for the audio, for the documents and photos, and for each model. Thoth asks again before it downloads a model a second time.
- **Ask the browser to keep them** asks the browser not to delete your recordings by itself when the disk is full.
- **Remove everything from this browser** clears all of Thoth at once: the meetings, the models, the settings and the key for signing.

## Keep everything in a folder

Only in Edge and Chrome, on a computer. Press **Keep everything in a folder…** and choose a folder. Thoth makes its own folder in it, *Thoth data*, and moves everything there: the meetings, their audio and documents, the models and the settings. From then on it works from that folder.

<img src="images/storage-folder.webp" width="640" alt="The same settings, with everything in a folder">

- **If the browser's data is cleared**, or on another computer: press the same button and choose the same folder. Everything is there again, with your settings, and without downloading the models.
- **If the folder has other settings for [automatic clean-up](privacy.md#automatic-clean-up) than you have**, Thoth shows them, says what they would remove right away, and asks. Until you agree, your own stay.
- **The browser can ask permission** when you open Thoth. Choose to allow it on every visit, if it offers that. With **Go on without it** you can record straight away. That recording goes to the folder the next time you open it.
- **If the folder can't be reached**, for example because its disk was taken out, what you do is kept in the browser and goes to the folder later. Thoth says so in the side panel.
- **Moving the folder:** close Thoth, move the folder that has *Thoth data* in it, open Thoth, and press **Choose the folder again**.
- **Back to the browser:** **Keep everything in this browser again…** copies everything back. The files stay in the folder until you delete them.

What stays in the browser: the page itself, a copy of the settings, the key for signing, which folder you chose, and the parts of a running recording until it is done.

**It is not a backup.** What you delete in Thoth is deleted in the folder. And these are ordinary files, not encrypted: everyone who can open the folder can read them. In a synchronised folder, such as OneDrive or iCloud, they leave your computer. Use the folder in one browser at a time.

The [archive folder](files.md#saving-automatically) under *Saving* is something else: it gets a ZIP file per meeting for you to keep or pass on. You can use both, but then the audio is on your disk twice.

## Bring back a whole folder

**Choose a folder…** reads all files with meetings in a folder at once, also in folders below it, instead of adding them one by one. It is there in Firefox and Safari, which can't keep a folder. It also reads a folder that Edge or Chrome made with *Keep everything in a folder*. The browser may call this uploading, but nothing leaves your computer.

If Thoth is still empty, it takes over the settings in that folder too, but only what has the right form. Which signers you recognise stays in the browser where you confirmed them.

## What your browser tells its maker about files

Browsers can check whether a file that a web page saves is safe. **They ask their maker, and send the name of the file along.** The browser does this and not Thoth, so it is not on the [receipt](privacy.md#the-receipt).

**Chrome** asks Google. We measured this in Chromium 159 with its normal settings. It sends the name, the size, the SHA-256 code and the address of the page, not the content. Of a ZIP file, it also sends the names of some files inside it. It depends on how a name ends:

| | Asks Google | We saw no question |
| --- | --- | --- |
| Downloads | `.zip`, `.thoth`, `.docx`, `.odt`, `.ods`, `.mm`, `.opml`, `.srt` | `.md`, `.txt`, `.mp3` |
| The archive folder | `.zip` | |
| The folder for everything | | All of it, because Thoth only uses endings that Chrome doesn't ask about. That is why a Word file is called `….docx.txt` there |
| Files inside a ZIP | Word, Excel and PowerPoint files, and the signature | `.md`, `.txt`, `.json`, `.pdf`, `.jpg`, `.mp3` |

**Edge** has a check of its own: Microsoft says that it gets the name and address of a download. We haven't measured that.

So Thoth gives saved files [a name that says nothing](files.md#file-names). To prevent the question altogether, switch off *Safe Browsing* in the settings of Chrome.
