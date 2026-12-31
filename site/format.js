import { t } from './i18n.js';
import { momentsOf, momentText, turnsBefore } from './moments.js';

const pad = (n, width = 2) => String(n).padStart(width, '0');

export function timestamp(seconds) {
  const s = Math.floor(seconds);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

export function shortTime(seconds) {
  const text = timestamp(seconds);
  return text.startsWith('00:') ? text.slice(3) : text;
}

function subtitleTime(seconds, separator) {
  const ms = Math.round(seconds * 1000);
  return `${timestamp(ms / 1000)}${separator}${pad(ms % 1000, 3)}`;
}

const MAX_CHARS = 84;
const MAX_SECONDS = 6;
const PAUSE_SECONDS = 0.7;
const NO_SPACES = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]$/u;

export const joinWords = (text, next) => text + (NO_SPACES.test(text) ? '' : ' ') + next;

// Splits a part of the transcript where the speaker changes.
export function splitTurns(part) {
  const { words, language, track } = part;
  if (!words.length) return [part];
  const turns = [];
  for (const word of words) {
    const turn = turns.at(-1);
    if (turn && turn.speaker === word.speaker) {
      turn.text = joinWords(turn.text, word.text);
      turn.end = word.end;
      turn.words.push(word);
    } else {
      turns.push({ start: word.start, end: word.end, text: word.text, words: [word], language, speaker: word.speaker, ...(track && { track }) });
    }
  }
  if (turns.length === 1) return [{ ...part, speaker: turns[0].speaker }];
  return turns;
}

export const speakerName = (speaker, names = {}, say = t) => (speaker === undefined ? '' : names[speaker] || say`Speaker ${speaker + 1}`);
// For a name that was stored in English.
export const personShown = (name) => (/^Speaker \d+$/.test(name) ? speakerName(name.split(' ')[1] - 1) : name);

// Groups timed words into subtitles. A segment without word times becomes one subtitle.
export function buildCues(segments) {
  const cues = [];
  for (const segment of segments) {
    if (!segment.words?.length) {
      cues.push({ start: segment.start, end: segment.end, text: segment.text, speaker: segment.speaker });
      continue;
    }
    let cue;
    for (const { text, start, end } of segment.words) {
      const full =
        !cue ||
        /[.!?。!?]["'”’)]?$/.test(cue.text) ||
        start - cue.end > PAUSE_SECONDS ||
        end - cue.start > MAX_SECONDS ||
        cue.text.length + text.length + 1 > MAX_CHARS;
      if (full) {
        cue = { start, end, text, speaker: segment.speaker };
        cues.push(cue);
      } else {
        cue.text = joinWords(cue.text, text);
        cue.end = end;
      }
    }
  }
  return cues.sort((a, b) => a.start - b.start); // In a call, turns can overlap.
}

// The last subtitle that has started, or -1.
export function cueIndexAt(cues, seconds) {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (cues[middle].start <= seconds) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

const withSpeaker = ({ speaker, text }, names) => (speaker === undefined ? text : `${speakerName(speaker, names)}: ${text}`);

export const toText = (segments, names) => segments.map((s) => withSpeaker(s, names)).join('\n\n');

export const countWords = (segments) => segments.reduce((sum, { text }) => sum + (text.match(/\S+/g)?.length ?? 0), 0);

// Speakers with the same name are one person, whom the speaker model took for two.
export const listSpeakers = (segments, names, say) => [...new Set(segments.map((s) => speakerName(s.speaker, names, say)).filter(Boolean))];

export const toSrt = (cues, names) =>
  cues
    .map((c, i) => `${i + 1}\n${subtitleTime(c.start, ',')} --> ${subtitleTime(c.end, ',')}\n${withSpeaker(c, names)}\n`)
    .join('\n');

const escapeVtt = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const toVtt = (cues, names) =>
  `WEBVTT\n\n${cues
    .map((c) => {
      const voice = c.speaker === undefined ? '' : `<v ${escapeVtt(speakerName(c.speaker, names))}>`;
      return `${subtitleTime(c.start, '.')} --> ${subtitleTime(c.end, '.')}\n${voice}${escapeVtt(c.text)}\n`;
    })
    .join('\n')}`;

// The language most words were spoken in, if it was detected.
export function mainLanguage(segments) {
  const words = {};
  for (const s of segments) if (s.language) words[s.language] = (words[s.language] ?? 0) + countWords([s]);
  return Object.keys(words).sort((a, b) => words[b] - words[a])[0];
}

const two = (number) => String(number).padStart(2, '0');

// The name for the file of a meeting, without the ending. It starts with the date, so that a folder sorts by time.
// Leaves out what Windows doesn't allow.
export const fileBase = (title, at) => noSpaces(`${stamp(at)} ${safeName(title, t('Meeting'))}`);
// The same without the title, because a browser can send the name of a saved file to its maker to have it checked.
// With `seconds` for photos, of which there can be more in a minute.
export const quietBase = (at, seconds = false) => `Thoth-${stamp(at, seconds)}`;
// No name that Thoth gives to a file or folder has a space in it.
export const noSpaces = (name) => name.replace(/-*\s[\s-]*/gu, '-');
function stamp(at, seconds) {
  const time = new Date(at);
  const day = [time.getFullYear(), two(time.getMonth() + 1), two(time.getDate())].join('-');
  return `${day}-${two(time.getHours())}.${two(time.getMinutes())}${seconds ? `.${two(time.getSeconds())}` : ''}`;
}

export const safeName = (name, fallback) => name.replace(/[\p{Cc}<>:"/\\|?*]+/gu, '-').slice(0, 80).replace(/^[-. ]+|[-. ]+$/g, '') || fallback;

// `photos` are { at, caption, file }, where `file` is the place of a photo that goes along. With `english` for `say`, a
// language model can read it with English instructions.
export function toMarkdown({ title, source, date, segments, names, marks, offRecord, photos = [] }, say = t) {
  const lines = segments.map((s) => `[${timestamp(s.start)}] ${s.speaker === undefined ? '' : `**${speakerName(s.speaker, names)}:** `}${s.text}\n`);
  const photo = ({ at, caption = '', file }) => {
    const text = caption.replace(/[\[\]\\]/g, '\\$&');
    return `${at === undefined ? '' : `[${timestamp(at)}] `}${file ? `![${text || say('Photo')}](${encodeURI(file).replace(/[()]/g, '\\$&')})` : `*${say('Photo')}${text && `: ${text}`}*`}\n`;
  };
  // Photos without a time come at the end.
  const loose = photos.filter(({ at }) => at === undefined);
  const between = [
    ...momentsOf({ marks, offRecord }).map((moment) => ({ at: moment.at, line: `[${timestamp(moment.at)}] *${momentText(moment)}*\n` })),
    ...photos.filter(({ at }) => at !== undefined).map((item) => ({ at: item.at, line: photo(item) })),
  ];
  // The last one first, so that the places of the others stay right.
  for (const { at, line } of between.sort((a, b) => b.at - a.at)) lines.splice(turnsBefore(segments, at), 0, line);
  const speakers = listSpeakers(segments, names);
  return [
    `# ${title || say('Meeting')}`,
    '',
    ...(source ? [say`- Source: ${source}`] : []),
    say`- Transcribed: ${date}`,
    say`- Speakers: ${speakers.length ? speakers.join(', ') : say('not labelled')}`,
    '',
    say('# Transcript'),
    '',
    ...lines,
    ...loose.map(photo),
  ].join('\n');
}

// Reads back what toLocaleString() wrote in this browser. Undefined if that isn't certain.
export function readDate(text, locale) {
  const order = new Intl.DateTimeFormat(locale, { dateStyle: 'short' }).formatToParts().map(({ type }) => type).filter((type) => type !== 'literal');
  const [a, b, c, hour, minute, second = 0] = (String(text).match(/\d+/g) ?? []).map(Number);
  if (minute === undefined) return undefined;
  const { day, month, year } = Object.fromEntries(order.map((type, i) => [type, [a, b, c][i]]));
  for (const later of [0, 12]) {
    const time = new Date(year, month - 1, day, (hour % (later ? 12 : 24)) + later, minute, second);
    if (!Number.isNaN(time.getTime()) && time.toLocaleString(locale) === text) return time.getTime();
  }
  // At midnight, a clock of 12 hours says 12.
  const midnight = new Date(year, month - 1, day, hour % 12, minute, second);
  return !Number.isNaN(midnight.getTime()) && midnight.toLocaleString(locale) === text ? midnight.getTime() : undefined;
}
