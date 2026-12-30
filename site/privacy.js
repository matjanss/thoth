// Takes names and other traces of people out of a meeting, and works out when a meeting has to be cleaned up.
import { t } from './i18n.js';
import { speakerName } from './format.js';
import { isCommon } from './labels.js';

const DAY = 24 * 60 * 60 * 1000;

// Capitals in the middle of a sentence that are no names of people.
const NO_NAMES = new Set(`I I'm I'll I've I'd Ik OK Oké Okay Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July
August September October November December Christmas Easter English Dutch German French Spanish Italian Belgian European American British Chinese
Nederlands Nederlandse Engels Engelse Duits Duitse Frans Franse Europees Europese Belgisch Belgische Nederland Netherlands Holland Germany Duitsland Belgium België
France Frankrijk England Engeland Europe Europa Kerst Pasen Pinksteren Internet Excel Word PowerPoint Outlook Teams Webex Zoom Windows Microsoft Google Apple Mac
Maandag Dinsdag Woensdag Donderdag Vrijdag Zaterdag Zondag Januari Februari Maart Mei Juni Juli Augustus Oktober`.split(/\s+/));
const BETWEEN = '(?:van der|van den|van de|van het|van ’t|van \'t|van|de|den|der|ten|ter|te|von|la|le|el|al)';
// Within one line: the last word of a heading and the first of the text below it are no name.
const NAME = new RegExp(`\\p{Lu}[\\p{Ll}\\p{M}]+(?:[-’']\\p{Lu}[\\p{Ll}\\p{M}]+)*(?:[ \\t]+(?:${BETWEEN}[ \\t]+)?\\p{Lu}[\\p{Ll}\\p{M}]+(?:-\\p{Lu}[\\p{Ll}\\p{M}]+)*)*`, 'gu');
const PATTERNS = [
  { kind: 'e-mail address', shown: t('[e-mail address]'), find: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu },
  { kind: 'account number', shown: t('[account number]'), find: /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,3})?(?![\p{L}\p{N}])/gu },
  // A phone or citizen number. Dates have fewer digits.
  { kind: 'number', shown: t('[number]'), find: /(?<![\p{L}\p{N}])\+?\(?\d(?:[ .()/-]{0,2}\d){8,14}(?![\p{L}\p{N}])/gu },
];

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Names, and descriptions of a speaker, that are also words, in English or Dutch. Without a capital they are left alone.
const WORDS = new Set(`will mark rose grace hope may june april bill rob jack frank pat sue dick faith joy dawn ivy lily daisy pearl ruby amber iris olive max art gene grant chase drew
wade miles rich penny summer autumn guy ray don dean earl baker cook smith white black brown green gray young long king price stone wood hill banks bell day rice park
wit witte zwart bruin groen jong groot klein lang kort bos berg dijk bakker visser smit mulder boer koning prins beer vos wolf haan mus bloem boom molen veld kok
kuiper dekker schipper jager post brink bol vink tak pen roos iris merel fleur jet mies bas wil teun pot linde heide klant customer client interviewer voorzitter chair chairman host guest gast manager directeur director leverancier supplier baas boss collega
colleague dokter doctor patient kandidaat candidate moderator notulist docent teacher student sales support team marketing finance speaker spreker`.split(/\s+/));
const PARTICLES = new Set('van von der den de het ten ter te the and en und y et la le les el al di da du do dos del della bin ibn mr mrs ms dr'.split(' '));

const withoutAccents = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
// The parts of a name that can stand for the whole.
const partsOfName = (name) => {
  const parts = name.split(/[\s,()/&]+/).filter((part) => /^\p{L}/u.test(part) && !/^\p{L}\.?$/u.test(part) && !PARTICLES.has(part.toLowerCase().replace(/\.$/, '')));
  // Somebody who types a name without capitals. A description, such as "someone from sales", is no name.
  if (/\p{Lu}/u.test(name)) return parts.filter((part) => /^\p{Lu}/u.test(part));
  return parts.length <= 2 ? parts.filter((part) => part.length >= 3 && !isCommon(part) && !WORDS.has(part.toLowerCase())) : [];
};

// The ways in which a name can be written: with or without capitals, accents and hyphen
function waysToWrite(name) {
  const tidy = name.normalize('NFC').trim().replace(/\s+/g, ' ');
  const lower = tidy.toLowerCase();
  const isWord = lower.split(' ').every((part) => isCommon(part) || WORDS.has(part));
  const ways = [tidy];
  if (/-\p{L}/u.test(tidy)) ways.push(tidy.replaceAll('-', ' '));
  if (tidy.length >= 3) {
    for (const way of [...ways]) {
      ways.push(way.toUpperCase());
      if (!isWord) ways.push(way.toLowerCase());
      if (!/\p{Lu}/u.test(way)) ways.push(way.replace(/(?<!\p{L})\p{L}/gu, (first) => first.toUpperCase()));
    }
  }
  return new Set([...ways, ...ways.map(withoutAccents)]);
}

// What looks like the name of a person in the texts, for the user to check: [{ name, count }], most frequent first.
// Finding names without a language model is a guess, both ways.
export function guessNames(texts, given = []) {
  const text = texts.join('\n');
  const counts = new Map();
  const taken = new Set(given.flatMap((name) => [name, ...partsOfName(name)]));
  for (const { 0: name, index } of text.matchAll(NAME)) {
    const start = !/[\p{L}\p{N},;:)]["”’]?[ \t]+$/u.test(text.slice(Math.max(0, index - 4), index));
    const words = name.split(/\s+/);
    // The first word of a sentence always has a capital, so it only counts if there is a surname behind it.
    const kept = start && words.length === 1 ? undefined : words.every((word) => NO_NAMES.has(word)) ? undefined : name;
    if (!kept || taken.has(kept) || NO_NAMES.has(words[0])) continue;
    counts.set(kept, (counts.get(kept) ?? 0) + 1);
  }
  // Something that is also written without a capital is an ordinary word.
  const isWord = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(name.toLowerCase())}(?![\\p{L}\\p{N}])`, 'u').test(text);
  return [...counts]
    .filter(([name]) => !isWord(name))
    .map(([name]) => ({ name, count: [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'gu'))].length }))
    .sort((a, b) => b.count - a.count);
}

const letter = (i) => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

// Finds every name in a text. `speakers` is a list of [name, what is shown instead], and the names in `others` become Person A,
// B and so on. Gives { find, by } for replace(), or undefined without names. The same person gets the same replacement.
function nameRule(speakers, others, say = t) {
  const shown = new Map(); // Every way to write a name
  const add = (name, text) => {
    for (const form of [name, ...partsOfName(name)]) {
      if (form.trim().length > 1) for (const way of waysToWrite(form)) if (!shown.has(way)) shown.set(way, text);
    }
  };
  for (const [name, text] of [...speakers].sort((a, b) => b[0].length - a[0].length)) add(name, text);
  let count = 0;
  for (const name of [...others].sort((a, b) => b.length - a.length)) {
    if (shown.has(name.normalize('NFC'))) continue;
    const known = partsOfName(name).map((part) => shown.get(part.normalize('NFC'))).find(Boolean);
    add(name, known ?? say`Person ${letter(count++)}`);
  }
  if (!shown.size) return undefined;
  const forms = [...shown.keys()].sort((a, b) => b.length - a.length);
  const any = (list) => list.map((form) => escape(form).replaceAll(' ', '\\s+')).join('|') || '(?!)';
  // Of a double name, such as Jan-Willem, both halves go. Behind a name can be an s: Anna's, Annas. After two letters that
  // would be another word too often.
  const find = new RegExp(`(?<![\\p{L}\\p{N}])(?:\\p{Lu}[\\p{Ll}\\p{M}]+-)*(?:(?<long>${any(forms.filter((form) => form.length > 2))})(?:-\\p{Lu}[\\p{Ll}\\p{M}]+)*(?<s>[’'´]?[sS])?|(?<short>${any(forms.filter((form) => form.length === 2))})(?<apart>[’'´][sS])?)(?![\\p{L}\\p{N}])`, 'gu');
  const by = (...match) => {
    const { long, short, s, apart } = match.at(-1);
    return `${shown.get((long ?? short).replace(/\s+/g, ' '))}${s || apart ? '’s' : ''}`;
  };
  return { find, by };
}

// Makes the function that takes names out of a text that goes to somebody else. See nameRule().
export function nameHider(speakers, others, say) {
  const rule = nameRule(speakers.filter(([name]) => !/^(?:Speaker|Person) \w+$/.test(name)), others, say);
  return (text) => (rule ? text.normalize('NFC').replace(rule.find, rule.by) : text);
}

// What may still be a name after that: [name], the most frequent first.
export const namesLeft = (texts) => guessNames(texts.map((text) => text.replace(/(?<!\p{L})\p{Lu}\p{L}* (?:\d+|[A-Z]{1,2}): /gu, '. ').replace(/\b(?:Speaker \d+|Person [A-Z]{1,2})\b/g, 'x'))).map(({ name }) => name);

// Makes the function that replaces every name in a meeting.
function replacer(speakers, others) {
  const names = nameRule(speakers, others);
  const rules = [...PATTERNS.map(({ find, shown: text }) => [find, () => text]), ...(names ? [[names.find, names.by]] : [])];

  const inText = (text) => rules.reduce((result, [find, by]) => result.replace(find, by), (text ?? '').normalize('NFC'));
  // The timed words that make the subtitles. A name of two words becomes one word.
  const inWords = (words) => {
    let list = words.map((word) => ({ ...word, text: word.text.normalize('NFC') }));
    for (const [find, by] of rules) {
      const starts = [];
      let text = '';
      for (const word of list) {
        starts.push(text.length);
        text += `${word.text} `;
      }
      const result = [];
      let next = 0;
      for (const match of text.matchAll(find)) {
        const end = match.index + match[0].trimEnd().length;
        const first = starts.findLastIndex((start) => start <= match.index);
        const last = starts.findLastIndex((start) => start < end);
        if (first < next) { // A second name in the same word
          const word = result.at(-1);
          word.text = word.text.replace(find, by);
          continue;
        }
        result.push(...list.slice(next, first));
        const whole = text.slice(starts[first], starts[last] + list[last].text.length);
        result.push({ ...list[first], end: list[last].end, text: whole.replace(find, by) });
        next = last + 1;
      }
      list = [...result, ...list.slice(next)];
    }
    return list;
  };
  return { inText, inWords };
}

// Gives a meeting without names: those of the speakers, those in `others`, and what follows a pattern, such as phone
// numbers. Nothing is kept that leads back to the names.
export function withoutPeople(meeting, others = []) {
  const { segments, names = {} } = meeting;
  // Two speakers with one name are one person, which nobody could see any more without that name.
  const first = new Map();
  const speakerOf = (speaker) => {
    const name = speakerName(speaker, names);
    if (!first.has(name)) first.set(name, speaker);
    return first.get(name);
  };
  for (const { speaker } of segments) if (speaker !== undefined) speakerOf(speaker);
  const speakers = [...first].filter(([, speaker]) => names[speaker]).map(([name, speaker]) => [name, speakerName(speaker)]);
  const { inText, inWords } = replacer(speakers, others);
  return {
    ...meeting,
    names: {},
    segments: segments.map((segment) => ({
      ...segment,
      text: inText(segment.text),
      ...(segment.words && { words: inWords(segment.words).map((word) => (word.speaker === undefined ? word : { ...word, speaker: speakerOf(word.speaker) })) }),
      ...(segment.speaker !== undefined && { speaker: speakerOf(segment.speaker) }),
    })),
    ...(meeting.summary && { summary: { ...meeting.summary, text: inText(meeting.summary.text) } }),
    ...(meeting.title && { title: inText(meeting.title) }),
    ...(meeting.parked && { parked: meeting.parked.map((point) => ({ ...point, text: inText(point.text) })) }),
    // The first version and the answers to questions would lead back to the names.
    original: undefined,
    answers: undefined,
    fun: undefined,
    noted: undefined,
    ...(meeting.marks && { marks: meeting.marks.map((mark) => (mark.note ? { ...mark, note: inText(mark.note) } : mark)) }),
    ...(meeting.notes && { notes: inText(meeting.notes) }),
    ...(meeting.agenda && { agenda: inText(meeting.agenda) }),
    ...(meeting.ticked && { ticked: meeting.ticked.map((tick) => ({ ...tick, text: inText(tick.text) })) }),
    ...(meeting.tags && { tags: meeting.tags.filter(({ name }) => inText(name) === name.normalize('NFC') && ![...first.keys(), ...others].some((other) => other.toLowerCase().split(/\s+/).includes(name.toLowerCase()))) }),
  };
}

export const allTexts = ({ segments = [], summary, title, notes, agenda, marks = [], parked = [] }) => [...segments.map(({ text }) => text), summary?.text, title, notes, agenda, ...marks.map(({ note }) => note), ...parked.map((point) => point.text)].filter(Boolean);

// Cleaning up

// Days after the meeting. '' is never, and 0 is as soon as the transcript is there.
export const PLANS = {
  off: { name: t('Off: keep everything until I remove it'), sound: '', names: '', all: '' },
  short: { name: t('Careful: audio 30 days, names 90 days, everything a year'), sound: '30', names: '90', all: '365' },
  strict: { name: t('Strict: audio and names go at once, everything after 90 days'), sound: '0', names: '0', all: '90' },
};

// What has to happen to a meeting, and when: [{ what: 'sound' | 'names' | 'all', at }], the first one first.
export function plannedCleanup(meeting, rules, start) {
  if (meeting.keep) return [];
  const at = (days) => start + Number(days) * DAY;
  const has = (days) => days !== '' && days !== undefined && Number.isFinite(Number(days));
  const steps = [];
  // Without a transcript, the recording is all there is of the meeting.
  if (meeting.words && meeting.recording && has(rules.sound)) steps.push({ what: 'sound', at: at(rules.sound) });
  if (meeting.words && !meeting.anonymised && has(rules.names)) steps.push({ what: 'names', at: at(rules.names) });
  if (has(rules.all) && Number(rules.all) > 0) steps.push({ what: 'all', at: at(rules.all) });
  return steps.sort((a, b) => a.at - b.at);
}
