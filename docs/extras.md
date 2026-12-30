# Extras

[Contents](README.md) · Previous: [On a phone](phone.md) · Next: [All settings](settings.md)

All of these are off until you switch them on in **Settings > Extras**. Then they are on a tab called **Fun**.

![A bingo card that ticks itself](images/bingo.webp)

**Bingo** makes a card for each meeting from a list of phrases that you can change. The squares tick themselves when a phrase is said. Click one to hear it. With [text while you record](recording.md#text-while-you-record) you see it happen.

**The price** shows what the meeting costs, also in coffee or bitterballen. While you record, it uses the number of people and the hourly rate from the settings. Afterwards it counts the people it heard, and you can change that number. Somebody who said nothing isn't counted.

The price of a bitterbal is the typical one in Den Haag, from [Horecapi](https://www.horecapi.nl/en/prices/bitterballen/den-haag) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): the median of the menus they read. GitHub fetches it every week and publishes it with Thoth. Your computer doesn't contact Horecapi.

![Haiku, what was really said, and a fortune cookie](images/fun.webp)

The other three:

- **Haiku:** the meeting in three lines. Thoth counts the syllables, because the model often can't.
- **What was really said:** “interesting idea” becomes “gaat niet werken”, in three grades from British to Rotterdam. It is a joke by a language model, not what anyone meant. Thoth only shows words that are really in the transcript, and replaces the names you gave.
- **Fortune cookie:** one real sentence from the meeting, as wisdom.

The first two need the [summary model](summaries.md#on-this-computer) on your computer.
