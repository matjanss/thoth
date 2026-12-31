# Writing your own summaries

[Contents](README.md) · See also: [Summaries](summaries.md)

Behind every summary is a text that tells the language model what to write. You can read and change these texts, and add your own, under **Settings > Summary**.

- [What the model is told](#what-the-model-is-told)
- [The two lists](#the-two-lists)
- [Making a kind of summary](#making-a-kind-of-summary)
- [Making a detail level](#making-a-detail-level)
- [Changing what Thoth comes with](#changing-what-thoth-comes-with)
- [How to write a text that works](#how-to-write-a-text-that-works)
- [Examples to copy](#examples-to-copy)
- [When the result is not what you want](#when-the-result-is-not-what-you-want)
- [Good to know](#good-to-know)

## What the model is told

![The kind, the detail level, your own instructions and the fixed rules go to the model, with the meeting](diagrams/instructions.svg)

Thoth puts the instructions together from these pieces, in this order:

| Piece | Says | Where you change it |
| --- | --- | --- |
| **Task** | What to write, in one sentence | The kind of summary |
| **Language** | The language to write in | **Language** on the Summary tab |
| **What has to be in it** | The parts, or the form | The kind of summary |
| **Detail level** | How much | The detail level |
| **Your own instructions** | A wish for this meeting only | **More options** on the Summary tab |
| **Rules** | Use only what was said, don't guess names, mark doubtful passages, and so on | Fixed |

After that come the documents you use, the moments you marked, and the transcript.

If two pieces disagree, your own instructions win from the kind, and the kind wins from the detail level.

The same instructions go to the model on your computer and into the text for an external AI service. For the model on your computer, Thoth adds one rule: be brief.

## The two lists

Open **Settings > Summary**, or press **Change the kinds and detail levels** under **More options** on the Summary tab.

<img src="images/settings-summary.webp" width="620" alt="The kinds of summary and the detail levels in the settings">

| | |
| --- | --- |
| **1** | Change this one |
| **2** | Copy it. The copy opens at once, so you can give it a name and change it |
| **3** | Remove it. Thoth asks first if you wrote the text yourself |
| **4** | Add an empty kind of summary |
| **5** | Put back the kinds that Thoth came with. It appears once you changed or removed one of them |
| **6** | Add a detail level |

*Changed* and *your own* show which texts are no longer Thoth's.

Every change counts from the next summary. What is already written stays as it is.

## Making a kind of summary

This example is a report for a board that was not in the meeting.

<img src="images/kind.webp" width="620" alt="The window for a new kind of summary, filled in">

1. **Name.** What you choose on the Summary tab. The model doesn't see it, unless you leave the task empty.
2. **The task, in one sentence.** Start with a verb and say for whom it is: “Write a report of this meeting for the board, who were not there”. Leave out the full stop. If it is empty, the task is: Write a “Board report” of this meeting.
3. **What has to be in it.** The most important part. See the next two points for the form.
4. **Every line is a part with its own heading.** *On:* write one part per line, as the heading, a colon, and what belongs there. Thoth numbers the lines and asks the model to keep that order. *Off:* the whole text is one instruction. Use that for a table, a list, an email or plain paragraphs.
5. **Never add the times of the passages.** For a text that goes to people who don't have the recording. The switch for times on the Summary tab disappears for this kind.
6. **Another text for one detail level.** See below.
7. **Read everything the model is told.** See below.

Press **Save**, and choose the new kind on the Summary tab:

![The Summary tab with an own kind and an own detail level](images/summary-choices.webp)

### What came out

Gemma 4 E2B, the smallest model that Thoth offers, made this from the made-up meeting in the pictures, with *Main points and reasons*, in English and without times:

> **In short**
>
> The new page design is approved, and the first five pages are built, but product texts are still outdated. The search functionality needs improvement for mobile speed before the launch date. The launch date is tentatively set for the first of February.
>
> **Money**
>
> No financial amounts were mentioned in the transcript.
>
> **Risks**
>
> The search function is slow on a phone, which is a significant concern as more than half of searches come from mobile devices. Thomas needs to ensure the test server is ready by Thursday for the search testing to be completed within a week.
>
> **To decide**
>
> - Confirm the launch date of the first of February.
> - Decide whether to include the news items from the last two years.

That is mostly right, but the last part isn't. The meeting had already settled both points, and nobody asked the board for anything. The text asks for “what the board has to decide”, so the model looks for something to put there. With this line instead:

```text
To decide: only what someone wants the board to decide, and not what this meeting decided itself. Write “Nothing” if there is nothing.
```

the same model writes:

> **To decide**
>
> Nothing

So try a new kind on a meeting you know well, and make the text sharper where the result is off.

### Another text for one detail level

A detail level says how much to write, in general. Sometimes a kind needs something else at one level: fewer parts, or other columns in a table. Write that under **Another text for one detail level**.

<img src="images/kind-levels.webp" width="620" alt="A separate text for Outcomes only, with the other levels empty">

- A text here **replaces** “What has to be in it” when that level is chosen. So write all the parts you want, not only the difference.
- Empty means that the text above counts.
- The switches for headings and times count for these texts too.

The kinds that Thoth comes with use this: *Outcomes only* and *Who said what* have a text of their own, and *Main points and reasons* uses the text above. **So if you add a part to Meeting notes and want it at every level, add it to all three texts.**

### Read everything the model is told

Open this to see the complete instructions, with what you typed so far. Choose another detail level to compare.

<img src="images/kind-whole.webp" width="620" alt="The complete instructions, with the four parts, the detail level and the fixed rules">

This is the quickest way to find out why a summary looks the way it does. Read it as if you were the secretary: is it clear what to do, and is nothing said twice?

## Making a detail level

A detail level has a name and one or two sentences. They go along with **every** kind of summary.

<img src="images/level.webp" width="620" alt="The window for a new detail level">

So write only about *how much*, and not about *what*: no headings, tables or columns. “Give the numbers with each point” fits every kind. “Make a table of the risks” doesn't, and belongs in a kind.

These are the texts of the built-in levels:

| Detail level | Text |
| --- | --- |
| **Outcomes only** | Give only what came out of the meeting, and leave out how. |
| **Main points and reasons** | Give the main points and the reasons for them. |
| **Who said what** | Say with each point who made it and who agreed or objected. |

The model is told to follow the level *as far as the kind leaves it open*. If a kind asks for “at most three sentences”, it stays at three sentences at every level.

## Changing what Thoth comes with

Press the pen behind a built-in kind or level. Here, the task of the email is changed from “businesslike and friendly” to “informal”:

<img src="images/kind-original.webp" width="620" alt="Changing the follow-up email">

- **Fill in the original text**, at the bottom of the window, brings back Thoth's own text for this one. Press **Save** to keep it.
- **Put back the original kinds**, under the list, brings back all of them, also those you removed. What you made yourself stays.
- Do you want to keep the original next to your version? Then copy it, and change the copy.
- **My rough notes, filled in** completes the notes you typed during a meeting. It has extra instructions for that, which you see under *Read everything the model is told*. It can't be copied.
- **Parked** in Meeting notes and Stand-up is special. Thoth looks for a heading with the word “Parked” or “Geparkeerd”, and shows those points at the next meeting. Start a line with `Parked:` to use that in your own kind as well. With another word, the summary is fine, but nothing comes back at the next meeting. See [Parked points](summaries.md#parked-points).

One kind and one detail level always have to stay, so the last one can't be removed.

## How to write a text that works

The models on your computer are small. They follow short and concrete instructions well, and long or vague ones badly.

**Say what you want to see, not what quality it should have.**

| Vague | Concrete |
| --- | --- |
| Make a good, clear summary | In short: what came out of the meeting, in at most three sentences. |
| Pay attention to the money | Money: every amount that was named, and what it is for. |
| Mention the important risks | Risks: what can go wrong, and what someone suggested to do about it. |

**Give a limit you can count.** “At most five sentences” or “at most seven points” works better than “brief”.

**Name the columns of a table.** “A table with the columns risk, cause and owner” gives the same table every time.

**Say what doesn't count.** This helps most where a model is too eager. Thoth's own texts do it too: “only what was actually agreed, not what was merely proposed”.

**Say what to do if something is missing.** “Leave an unknown owner empty.” Otherwise a small model tends to fill in something that sounds right.

**Ask only for what people say aloud.** The model has just the transcript. It can't know the mood, who was late, or what was on a slide.

**Don't ask for a judgement on people.** “Who was the least prepared” gives an answer, but not one with any ground. For interviews and one-to-ones, Thoth's own texts forbid it.

**Keep it to about six parts.** With more, small models start to repeat themselves, and it takes longer.

**Don't repeat the rules.** Not making things up, the language and the times are already in the fixed rules.

**You can write in any language.** The texts that Thoth comes with are in English. The summary comes in the language you choose for it, also if your text is in another one. Headings are translated along.

## Examples to copy

Paste these into the fields, and change what you like. The three kinds were tried with Gemma 4 E2B on a short made-up meeting, and gave the form that they ask for.

### Risk table

- **Task:** List the risks that were named in this meeting, and nothing else
- **What has to be in it:**

  ```text
  Make one table with the columns risk, cause, what we do about it and owner, with only risks that someone named. Leave an unknown owner empty.
  ```

- **Every line is a part with its own heading:** off

### Project update for the client

- **Task:** Write an update for the client, who was not in this meeting. Leave out internal matters, such as costs, hours and doubts about people
- **What has to be in it:**

  ```text
  Done: what is finished since the last time.
  Next: what will happen now, with the date if one was named.
  We need from you: a list of what the client has to do or decide. Leave this part out if there is nothing.
  ```

- **Every line is a part with its own heading:** on
- **Never add the times of the passages:** on

Read this one well before you send it: a model can overlook something internal.

### Klantgesprek (in Dutch)

- **Task:** Schrijf een verslag van dit gesprek met een klant, voor collega's die er niet bij waren
- **What has to be in it:**

  ```text
  Wie en waarom: met wie het gesprek was en wat de aanleiding was, in hooguit twee zinnen.
  Wat de klant wil: een lijst met wensen, met de reden als die is genoemd.
  Bezwaren: waar de klant over twijfelt, in de woorden van de klant.
  Afspraken: een tabel met de kolommen actie, wie en wanneer. Laat leeg wat niet is genoemd.
  ```

- **Every line is a part with its own heading:** on

### Detail levels

| Name | Text |
| --- | --- |
| **Numbers** | Give the numbers, amounts and dates with each point, exactly as they were said. |
| **For who was there** | Leave out everything that the people in the meeting already know, such as the background. Give only what changed and what is new. |
| **For newcomers** | Explain each abbreviation and project name the first time, but only if the explanation is in the transcript. |

## When the result is not what you want

Change one thing at a time, and try it on the same meeting.

| What you see | What to try |
| --- | --- |
| A part is missing | Nothing may have been said about it. Otherwise, move it up, or make its description more concrete |
| Too long | Put a number in the text: sentences or points. Or choose *Outcomes only* |
| The detail level makes no difference | The kind settles it already, or has its own text for that level |
| My change makes no difference | Is your change in the text of the level you chose? See [Another text for one detail level](#another-text-for-one-detail-level). Is a template switched on under **More options**? Then its headings count |
| Things that nobody said | Say what doesn't count, and what to leave empty. Or choose Gemma 4 E4B under **Settings > Models** |
| Headings in a kind that should have none | Switch off **Every line is a part with its own heading**, and write “without headings” in the task |
| It worked for one meeting, but not for a long one | Ask for fewer parts, or use a larger model |

For a wish that is only for one meeting, you don't need a new kind. Use **Your own instructions** under **More options**, or [change the summary by asking](summaries.md#changing-a-summary-by-asking).

## Good to know

- **Where the texts are kept.** In this browser, on this computer, like your other settings, or in your [folder for everything](storage.md#keep-everything-in-a-folder). They don't go to another browser or colleague by themselves: copy the text and paste it there. Clearing the data of the site removes them.
- **What leaves your computer.** Nothing, with a summary on this computer. With an external AI service, your text is part of what you copy or download. So don't put names in it that the service shouldn't see: **Replace the names I gave** doesn't change what you wrote here.
- **With a template.** If a meeting has a [document](recordings.md#documents) that is a template, its headings and order count. The model still gets what you wrote yourself, for as far as the template has a place for it. It doesn't get the text of a built-in kind that you didn't change.
- **After an update of Thoth.** Of a built-in kind that you changed, Thoth keeps the fields you changed. The other fields follow the new version.
- **On a phone.** The phone version doesn't write summaries, so it doesn't have this.
- **Limits.** 60 characters for a name, 600 for the task and 6,000 for each text.
