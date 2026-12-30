// The drawer that stays closed during board meetings: bingo that plays itself, and the price of a meeting.
import { decimals, LOCALE, t } from './i18n.js';
import { plain } from './labels.js';

// One square per line. Any of the forms between slashes will do.
export const PHRASES = `low-hanging fruit / laaghangend fruit
synergy / synergie
circle back / op terugkomen
take this offline / even offline
touch base / even afstemmen
on my radar / op de radar
deep dive / de diepte in
quick win / quick wins
win-win
think outside the box / out of the box
move the needle / het verschil maken
at the end of the day / onder aan de streep
game changer
paradigm shift / nieuwe realiteit
best practice / best practices
bandwidth / geen capaciteit
going forward / naar de toekomst toe
align / alignment / op één lijn
stakeholder / stakeholders
key takeaway / belangrijkste punt
you're on mute / je staat op mute
can you see my screen / zien jullie mijn scherm
can you hear me / horen jullie mij
quick question / korte vraag
let's park that / parkeren
helicopter view / helikopterview
kort door de bocht
de neuzen dezelfde kant op / on the same page
een stukje
draagvlak / buy-in
handvatten
borgen
uitrollen / roll out
pilot
agile
sprint
AI
roadmap / stip op de horizon
next steps / vervolgstappen
hard stop / ik moet door`;

const clean = (text) => plain(text).replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const readPhrases = (text) =>
  [...new Set((text ?? '').split('\n').map((line) => line.trim()).filter((line) => clean(line)))]
    .map((name) => ({ name, forms: name.split('/').map(clean).filter(Boolean) }));

// The same meeting always gets the same card.
function shuffled(list, seed) {
  let state = [...seed].reduce((sum, letter) => (Math.imul(sum, 31) + letter.codePointAt(0)) | 0, 7);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// When one of the forms is said for the first time, in seconds.
function firstHeard(forms, turns) {
  for (const { text, starts, times, start } of turns) {
    const places = forms.map((form) => text.indexOf(` ${form} `)).filter((place) => place >= 0);
    if (!places.length) continue;
    const word = starts.findLastIndex((from) => from <= Math.min(...places));
    return times[word] ?? start;
  }
  return undefined;
}

// Returns { size, squares: [{ name, at }], bingo }, where `at` is when it was said and `bingo` when the first row,
// column or diagonal was full. Undefined with too few phrases for a card.
export function playBingo(segments, phrases, seed) {
  const size = phrases.length >= 16 ? 4 : 3;
  if (phrases.length < size * size) return undefined;
  const turns = segments.map(({ text, words, start }) => {
    let all = '';
    const starts = [];
    const times = [];
    for (const word of words?.length ? words : [{ text, start }]) {
      const said = clean(word.text);
      if (!said) continue;
      starts.push(all.length);
      times.push(word.start);
      all += ` ${said}`;
    }
    return { text: `${all} `, starts, times, start };
  });
  const squares = shuffled(phrases, seed).slice(0, size * size).map(({ name, forms }) => ({ name, at: firstHeard(forms, turns) }));
  const line = Array.from({ length: size }, (_, i) => i);
  const lines = [
    ...line.map((row) => line.map((i) => row * size + i)),
    ...line.map((column) => line.map((i) => i * size + column)),
    line.map((i) => i * (size + 1)),
    line.map((i) => (i + 1) * (size - 1)),
  ];
  const full = lines.map((places) => places.map((place) => squares[place].at)).filter((times) => times.every((at) => at !== undefined));
  return { size, squares, bingo: full.length ? Math.min(...full.map((times) => Math.max(...times))) : undefined };
}

// The price

export const UNITS = {
  coffee: { name: t('Cups of coffee'), price: 3, one: t('cup of coffee'), more: t('cups of coffee') },
  bitterballen: { name: t('Bitterballen'), price: 1.25, one: t('bitterbal'), more: t('bitterballen') },
  money: { name: t('Only euros') },
};

// `prices` holds newer prices per unit.
export function priceOf(seconds, { people, rate, unit, prices = {} }) {
  const euros = (seconds / 3600) * people * rate;
  const digits = euros < 100 ? 2 : 0;
  const money = euros.toLocaleString(LOCALE, { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits });
  const { one, more } = UNITS[unit];
  const price = prices[unit] ?? UNITS[unit].price;
  if (!price) return money;
  const count = Math.floor(euros / price);
  return t`${money}, or ${count.toLocaleString(LOCALE)} ${count === 1 ? one : more}`;
}
