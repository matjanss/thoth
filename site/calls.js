// Puts the two sides of a recorded call, the microphone and the call's own sound, into one transcript.
// Both are transcribed separately, so people who talk at the same time don't garble each other.
import { joinWords } from './format.js';

const PAUSE = 1; // Seconds of silence after which the other side can come in between
const SENTENCE_PAUSE = 0.7;
const ECHO_SHIFT = 0.6; // How far the times of a word and its echo can lie apart
const ECHO_SHARE = 0.6;
const ECHO_WORDS = 3; // People do say "yes" at the same time, so shorter phrases stay.
const JOIN_PAUSE = 3;
const JOIN_LENGTH = 40;

// The order in which to transcribe: a part of the microphone comes after everything the call said up to its end,
// because recognising an echo takes the call's words.
export function planParts(parts) {
  const key = ({ track, start, end }) => (track === 'mic' ? end : start);
  return [...parts].sort((a, b) => key(a) - key(b) || (a.track === 'call' ? -1 : 1));
}

function group(words, startsNew) {
  const groups = [];
  words.forEach((word, i) => {
    if (i === 0 || startsNew(words[i - 1], word)) groups.push([word]);
    else groups.at(-1).push(word);
  });
  return groups;
}

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Without headphones the microphone also hears the call. Leaves out the phrases that the call said at the same time.
export function dropEcho(micWords, callWords) {
  const heard = new Map();
  for (const { text, start } of callWords) {
    const key = plain(text);
    if (!heard.has(key)) heard.set(key, []);
    heard.get(key).push(start);
  }
  const isEcho = ({ text, start }) => heard.get(plain(text))?.some((time) => Math.abs(time - start) <= ECHO_SHIFT);
  return group(micWords, (a, b) => b.start - a.end > SENTENCE_PAUSE || /[.!?。!?]$/.test(a.text))
    .filter((phrase) => phrase.length < ECHO_WORDS || phrase.filter(isEcho).length < phrase.length * ECHO_SHARE)
    .flat();
}

// Cuts a part at its pauses, so that an answer from the other side ends up between question and reaction.
export const splitPauses = (part) =>
  group(part.words, (a, b) => b.start - a.end > PAUSE).map((words) => ({
    ...part,
    start: words[0].start,
    end: words.at(-1).end,
    text: words.map((word) => word.text).reduce(joinWords),
    words,
  }));

// Where a turn belongs in a list that is sorted by time.
export function placeOf(segment, segments) {
  let index = segments.length;
  while (index > 0 && segments[index - 1].start > segment.start) index--;
  return index;
}

// Undoes the cuts at pauses in which nobody else said anything.
export function joinTurns(segments) {
  const result = [];
  for (const next of segments) {
    const last = result.at(-1);
    const joins =
      last && last.speaker === next.speaker && last.track === next.track && last.language === next.language &&
      last.words?.length && next.words?.length && next.start - last.end < JOIN_PAUSE && next.end - last.start < JOIN_LENGTH;
    if (joins) {
      result[result.length - 1] = { ...last, end: next.end, text: joinWords(last.text, next.text), words: [...last.words, ...next.words] };
    } else {
      result.push(next);
    }
  }
  return result;
}

// Adds the two sides up, for the player.
export function mix(a, b) {
  const [long, short] = a.length >= b.length ? [a, b] : [b, a];
  const result = long.slice();
  for (let i = 0; i < short.length; i++) result[i] += short[i];
  return result;
}
