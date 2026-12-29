# All settings

[Contents](README.md) · Previous: [Privacy and proof](privacy.md) · Next: [Problems and limits](problems.md)

What to record, the language, the text style and the time limit are under the Record button. See [Recording](recording.md#before-you-start). Everything else is under **Settings**, at the top of the side panel.

Some settings can't be changed while Thoth records or transcribes.

## General

<img src="images/settings-general.webp" width="560" alt="General settings">

| Setting | At first | |
| --- | --- | --- |
| **Show the “Open a file” button** | Off | Dropping a file always works |
| **Save automatically** | Off | See [Files and copies](files.md#saving-automatically). Not on a phone |
| **Also keep saved meetings in Thoth** | On | Only with an archive folder |
| **Change folder** | | Choose another archive folder |
| **Save the meetings that aren't there yet** | | Puts older meetings in the folder too |
| **Rebuild from this folder** | | Reads all meetings in the folder |
| **Summaries on this computer** | Automatic | *Automatic* offers it if your computer has enough memory. *On* offers it with less as well. *Off* hides it |

## Recordings

This tab is only there on a computer.

| Setting | At first | |
| --- | --- | --- |
| **Remove personal data** | Off | See [Automatic clean-up](privacy.md#automatic-clean-up) |
| **Names that are always taken out** | Empty | Used by the clean-up and by *Remove names* |
| **Also take out other words that look like a name** | On | Only for the automatic clean-up |
| **When everything goes, also remove the file in your folder** | Off | Only in Edge and Chrome |
| **Choose a category and tags for new meetings** | On | See [Categories and tags](recordings.md#categories-and-tags) |
| **Categories and their words** | Nine categories | Rename, remove or add categories |
| **Your name or that of this computer** | Empty | Is part of every signature you make from then on |
| **Ask the browser to keep them** | | Asks the browser not to delete the recordings by itself when the disk is full |
| **What was removed** | | The last 200 lines |

## Models

<img src="images/settings-models.webp" width="560" alt="Choosing models"> <img src="images/settings-storage.webp" width="560" alt="Models in use and stored">

**Speech model**

| | Nano | Full |
| --- | --- | --- |
| Download, with the small model for speakers | 450 to 630 MB | 1.7 to 2.4 GB |
| Speed | The fastest | Takes two to three times as long |
| Wrong words per 100, in Dutch | 4.8 | 3.5 |
| Wrong words per 100, another language mixed with English | 15 | 7 |

The mistakes are from the tests of Cohere, the maker. Nano is a good start. Try the full model if Dutch and English are mixed, or if people sit far from the microphone, on a laptop with plenty of memory.

**Summary model:** see [Summaries](summaries.md#on-this-computer).

**Stored in this browser** lists the models you have downloaded. **Remove** frees the space. Thoth asks again before it downloads a model a second time.

## Advanced

<img src="images/settings-advanced.webp" width="560" alt="Text while recording">

**Show the text while recording** is off at first. See [Text while you record](recording.md#text-while-you-record).

## About

Which models Thoth uses, with links, licences and short explanations.
