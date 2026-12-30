# New in dev

[Contents](README.md)

The rest of this manual describes the [stable version](https://matjanss.github.io/thoth/). This is what the [dev version](https://matjanss.github.io/thoth/dev/) has on top of that.

## Settings > Summary

- All kinds of summary and detail levels are in one place. You can change, copy, add and remove them, also the ones that Thoth comes with. **Put back the original kinds** brings those back.
- **Read everything the model is told** shows the complete instructions, while you write.
- A detail level now also has a text of its own, which goes along with every kind.
- **Make your own kind of summary** and **Change this kind** on the Summary tab are gone. **Change the kinds and detail levels**, in the same place, opens the settings. To start from an existing kind, copy it.
- Kinds that you made before are still there. Each line of their text is now a part with a heading, which you can switch off.
- *Detail* on the Summary tab is now called *Detail level*.

How it works and how to write a good text: [Writing your own summaries](writing-summaries.md).

## Settings > Storage

A new tab shows where Thoth keeps your data and what takes up space, with a **Remove** button for the audio, the documents and photos, and each model. **Remove everything from this browser** clears all of Thoth at once. The list of stored models and **Ask the browser to keep them** moved here from *Models* and *Saving*.

<img src="images/new-storage.webp" width="640" alt="Settings, Storage: where the data is, and what takes up space">

### Keep everything in a folder

Only in Edge and Chrome, on a computer. Press **Keep everything in a folder…** and choose a folder. Thoth makes its own folder in it, *Thoth data (dev)*, and moves everything there: the meetings, their audio and documents, the models and the settings. From then on it works from that folder.

<img src="images/new-storage-folder.webp" width="640" alt="The same settings, with everything in a folder">

- **If the browser's data is cleared**, or on another computer: press the same button and choose the same folder. Everything is there again, with your settings, and without downloading the models.
- **The browser can ask permission** when you open Thoth. Choose to allow it on every visit, if it offers that. With **Go on without it** you can record straight away. That recording goes to the folder the next time you open it.
- **If the folder can't be reached**, for example because its disk was taken out, what you do is kept in the browser and goes to the folder later. Thoth says so in the side panel.
- **Moving the folder:** close Thoth, move the folder that has *Thoth data (dev)* in it, open Thoth, and press **Choose the folder again**.
- **Back to the browser:** **Keep everything in this browser again…** copies everything back. The files stay in the folder until you delete them.

What stays in the browser: the page itself, a copy of the settings, the key for signing, which folder you chose, and the parts of a running recording until it is done.

**It is not a backup.** What you delete in Thoth is deleted in the folder. And these are ordinary files, not encrypted: everyone who can open the folder can read them. In a synchronised folder, such as OneDrive or iCloud, they leave your computer. Use the folder in one browser at a time.

The archive folder under *Saving* is something else: it gets a ZIP file per meeting for you to keep or pass on. You can use both, but then the audio is on your disk twice.

### Bring back a whole folder

In Firefox and Safari, which can't keep a folder. **Choose a folder…** reads all files with meetings in it at once, also in folders below it, instead of adding them one by one. It also reads a folder that Edge or Chrome made with *Keep everything in a folder*. The browser may call this uploading, but nothing leaves your computer.

### What Chrome tells Google about files

When a web page writes a file to your disk, Chrome can ask Google whether that file is safe. We measured this in Chromium 159 with its normal settings. For each file it sends the **name, the size, the SHA-256 code and the address of the page**, not the content. The browser does this and not Thoth, so it is not on the receipt.

It depends on how the name ends. In the folder for everything, Thoth only uses endings that Chrome doesn't ask about, such as `.json`, `.mp3` and `.txt`. That is why a Word file is called `….docx.txt` there. In our measurement nothing was sent.

**The archive folder does cause this question**, in the stable version too, because it gets ZIP files. In dev their names no longer hold the title of the meeting: see [File names](#file-names). To prevent the question altogether, switch off *Safe Browsing* in the settings of Chrome, or use the folder for everything instead.

**Downloads** cause it too, if the name ends in `.zip`, `.thoth`, `.docx`, `.odt`, `.ods`, `.mm`, `.opml` or `.srt`. We saw no question for `.md`, `.txt` and `.mp3`. Edge has a check of its own: Microsoft says that it gets the name and address of a download. We haven't measured that.

### What was tested

In Chromium on Linux: the real window for choosing a folder and the real permission question, opening again with permission for every visit, moving 400 made-up meetings there and back, a cleared browser, a folder that is gone, files that can't be written, a second tab, recording, a recording that was cut off, and the real speech model, downloaded into the folder and transcribing from it. Not tested: Edge itself, Windows, a Mac, a network drive, OneDrive, folders of many gigabytes, summary models in the folder, and choosing a whole folder in Firefox and Safari themselves.

## Settings > About

Starts with a banner, like the one on the front page on GitHub, in the language of Thoth itself.

## Less that can leak

### File names

Files that you save are now called *Thoth* with the date and time, such as `Thoth 2026-12-30 14.05.zip`, because a browser can send the name of a file to its maker. The title is still inside the file. A browser can also send the names of some files inside a ZIP, so folders in it, and documents such as Word files, get a plain name there too, such as `document.docx`. Thoth still knows their own names when you open the ZIP in it. PDF files, texts and pictures keep their names, because those were not sent. **Put the title of the meeting in file names**, in Settings > Saving, brings the old names back.

A file that is already in your archive folder gets its new name the next time that meeting changes.

### A file for someone else

**Download > Everything** now asks for whom the file is:

- **For me: everything**, as before. That is also your agenda, notes, marks, questions with their answers, tags, and earlier versions of the text.
- **For someone else: without my own notes** holds the transcript as it is now, the summary, and the audio, documents and photos if you want them. The audio still has everything that was said.

### Names

- After **Remove names**, the file in your archive folder gets a new name too, in case the old one said who the meeting was about. If Thoth can't reach that file, it says so, and tries again when it can.
- **Replace the names I gave**, on the Summary tab, now also counts when you copy a question about all meetings for an external AI service.

### The browser

- Spelling checks, text prediction and translation by the browser are off in Thoth, because some of them send the text to the maker of the browser. Extensions can still do what you allowed them to do.
- The page itself can't contact Hugging Face any more. Only the workers that download the models can, and only after your yes.
- The workers have a rule of their own that makes the browser refuse other sites, like the page already had. It works from the moment that Thoth's copy for offline use is there, which is a few seconds after the first visit.
- Other sites can't show Thoth inside a page of theirs, from that same moment.
- When Thoth takes over settings from a folder, it only takes what has the right form. Which signers you recognise stays in your browser, so you confirm them again on another computer.

This was tested in Chromium on Linux, with the real speech model for the download and the transcript. Not tested: Edge, Firefox and Safari.
