// Haiku, "what was really said" and fortune cookies.
import { t } from './i18n.js';
import { askRequest } from './ask.js';
import { mainLanguage, shortTime } from './format.js';
import { withoutNames } from './summary.js';

// The examples do more than the instruction: without them, a small model answers "no" to everything.
export const DIRECTNESS = {
  british: {
    name: t('British'),
    ask: 'Meant is polite and understated, as the British would put it: only a gentle hint.',
    en: ['“Interesting idea” → I would not hold my breath', '“I will have a look at it” → It may take a year or two', '“Could we do this offline?” → You have been talking for a while'],
    nl: ['“Interessant idee” → Ik zou er niet op gaan zitten wachten', '“Ik kijk er even naar” → Dat kan een jaartje duren', '“Zullen we dat offline doen?” → Je bent al een poosje aan het woord'],
  },
  hague: {
    name: t('The Hague'),
    ask: 'Meant is clear and dry, as a civil servant would put it after work.',
    en: ['“Interesting idea” → This goes into a drawer', '“I will have a look at it” → Ask me again in March', '“Could we do this offline?” → Nobody else cares about this'],
    nl: ['“Interessant idee” → Dit gaat de la in', '“Ik kijk er even naar” → Vraag het in maart nog eens', '“Zullen we dat offline doen?” → De rest boeit dit niet'],
  },
  rotterdam: {
    name: t('Rotterdam'),
    ask: 'Meant is blunt, as in Rotterdam: at most five words, no politeness, but no insults and no swearing.',
    en: ['“Interesting idea” → Won\'t work', '“I will have a look at it” → Forgotten already', '“Could we do this offline?” → Stop talking'],
    nl: ['“Interessant idee” → Gaat niet werken', '“Ik kijk er even naar” → Nu al vergeten', '“Zullen we dat offline doen?” → Klaar, aan het werk'],
  },
};

const languageName = (segments) => (mainLanguage(segments) === 'nl' ? 'Dutch' : 'British English');

// The transcript is the same text as for questions, so a model that has read it doesn't need to read it again.
const task = (transcript, text) => {
  const { about } = askRequest(transcript, '');
  const follow = `# Another task\n\nThis is not a question, so the rules about times and short answers don't apply now.\n\n${text}\n`;
  return { about, request: `${about}\n${follow}`, follow };
};

export const haikuRequest = (transcript, before) =>
  task(transcript, [
    `Write one haiku about this meeting in ${languageName(transcript.segments)}: three lines of 5, 7 and 5 syllables.`,
    'Use an image or a detail from this meeting. Name no people. Give only the three lines, without a title.',
    ...(before ? [`Make it entirely different from this one:\n${before}`] : []),
  ].join('\n'));

const GROUPS = { nl: /[aeiouyáéíóúèêàâôû]+|[ëïöü]/g, en: /[aeiouyáéíóú]+/g };
// A guess, as good as spelling allows.
export function syllables(line, language) {
  const words = line.toLowerCase().match(/[\p{L}'’]+/gu) ?? [];
  return words.reduce((sum, word) => {
    let count;
    if (language === 'nl') count = word.replace(/ij/g, 'y').match(GROUPS.nl)?.length;
    else {
      const short = word.replace(/['’]s$/, '').replace(/(?<=[^aeiouy]|[aeiouy][^aeiouy])(?<![td]|[^aeiouy]l)e(?:d)$/, '').replace(/(?<=[aeiouy][^aeiouy]+)(?<![^aeiouy]l)es?$/, (end) => (end === 'es' && /(?:[sxz]|[cs]h|[cg])es$/.test(word) ? end : ''));
      count = short.match(GROUPS.en)?.length;
    }
    return sum + (count || 1);
  }, 0);
}

export const cleanHaiku = (text) =>
  text.split('\n').map((line) => line.replace(/[*_#>`"“”]/g, '').trim()).filter(Boolean).slice(0, 3).join('\n');

// What was really said. A model that makes things up would put words in people's mouths, so every quote is checked.

export function saidRequest(transcript, directness) {
  const { ask, en, nl } = DIRECTNESS[directness];
  const examples = mainLanguage(transcript.segments) === 'nl' ? nl : en;
  return task(withoutNames(transcript), [
    'As a joke for the people of this meeting, translate polite or vague remarks into what was really meant.',
    `Choose at most eight short remarks from the transcript. ${ask}`,
    `Examples of the tone, which are not from this meeting:\n${examples.join('\n')}`,
    'Make every Meant different and funny, about what that remark is about.',
    'Be kind: nothing about anyone\'s person, looks, health, origin or beliefs. Name no people, and don\'t say who said it.',
    `Give one table with the columns Said and Meant. Under Said, copy the words exactly from the transcript. Write Meant in ${languageName(transcript.segments)}. Give nothing else.`,
  ].join('\n'));
}

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// [{ said, meant, at }], without quotes that nobody said, and without the names that the user gave.
export function readSaid(text, { segments, names = {} }) {
  const known = Object.values(names).flatMap((name) => [name, ...name.split(/\s+/)]).filter((name) => name.length > 2).sort((a, b) => b.length - a.length);
  const someone = mainLanguage(segments) === 'nl' ? 'iemand' : 'someone';
  const hide = (part) => known.reduce((result, name) => result.replace(new RegExp(`(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'giu'), someone), part);
  const rows = [];
  for (const line of text.split('\n')) {
    const [said, meant] = line.replace(/^\s*\||\|\s*$/g, '').split('|').map((cell) => cell.replace(/[*_`"“”]/g, '').trim());
    if (!said || !meant || !plain(said) || !plain(meant)) continue;
    const segment = segments.find((one) => ` ${plain(one.text)} `.includes(` ${plain(said)} `));
    if (!segment || rows.some((row) => plain(row.said) === plain(hide(said)))) continue;
    rows.push({ said: hide(said), meant: hide(meant), at: segment.start });
  }
  return rows.slice(0, 8);
}

export const saidTable = (rows) =>
  ['| Said | Meant | Time |', '| --- | --- | --- |', ...rows.map(({ said, meant, at }) => `| “${said}” | ${meant} | [${shortTime(at)}] |`)].join('\n');

// Fortune cookies: sentences from the meeting, word for word. No model is needed for that.
const WISE = /(?<!\p{L})(always|never|nothing|everything|everyone|nobody|sometimes|must|should|better|time|people|only|if|when|life|altijd|nooit|niets|niks|alles|iedereen|niemand|soms|moet|moeten|beter|tijd|mensen|alleen|als|wie|leven)(?!\p{L})/giu;
const DULL = /[\d€$?]|(?<!\p{L})(hello|hi|hallo|hoi|okay|oké|yeah|uh|um|uhm|eh)(?!\p{L})/iu;

// All good ones, the wisest first: [{ text, at }]
export function cookies({ segments, names = {} }) {
  const known = Object.values(names).flatMap((name) => name.toLowerCase().split(/\s+/)).filter((name) => name.length > 2);
  const found = [];
  for (const { text, start, end } of segments) {
    for (const match of text.matchAll(/[^.!?]+[.!]+/gu)) {
      const sentence = match[0].trim();
      const words = sentence.split(/\s+/);
      if (words.length < 4 || words.length > 16 || DULL.test(sentence)) continue;
      // A capital inside the sentence is mostly a name.
      if (words.slice(1).some((word) => /^\p{Lu}\p{L}+/u.test(word)) || words.some((word) => known.includes(plain(word)))) continue;
      const at = start + ((end ?? start) - start) * (match.index / text.length);
      found.push({ text: sentence, at, wisdom: (sentence.match(WISE)?.length ?? 0) / Math.sqrt(words.length) });
    }
  }
  return found.sort((a, b) => b.wisdom - a.wisdom || a.at - b.at).map(({ text, at }) => ({ text, at })).slice(0, 30);
}
