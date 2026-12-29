// Corrections to who said what. Nothing here changes its input, so undoing means going back to the old list.
import { joinWords, speakerName } from './format.js';

export const cleanName = (name) => name.replace(/\s+/g, ' ').trim().slice(0, 60);

export const speakersIn = (segments) =>
  [...new Set(segments.map((s) => s.speaker).filter((speaker) => speaker !== undefined))].sort((a, b) => a - b);

// The speaker who already has this name, or a new number.
export function speakerFor(name, segments, names) {
  const speakers = speakersIn(segments);
  const known = name && speakers.find((s) => speakerName(s, names).toLowerCase() === name.toLowerCase());
  return known === '' || known === undefined ? (speakers.at(-1) ?? -1) + 1 : known;
}

// Where each word sits in the text, or undefined if the words and the text don't match.
function wordPositions({ text, words }) {
  let position = 0;
  const found = [];
  for (const word of words ?? []) {
    const from = text.indexOf(word.text, position);
    if (from < 0) return undefined;
    position = from + word.text.length;
    found.push({ from, to: position });
  }
  return found.length ? found : undefined;
}

// Cuts the words between two text positions out of a turn and gives them to a speaker.
function cut(segment, { from = 0, to = Infinity }, speaker) {
  const positions = wordPositions(segment);
  if (!positions) return [{ ...segment, speaker }];
  const first = positions.findIndex((p) => p.to > from);
  const last = positions.findLastIndex((p) => p.from < to);
  if (first < 0 || last < first) return [segment];
  const { text, words } = segment;
  const piece = (a, b, who) => ({
    ...segment,
    start: a === 0 ? segment.start : words[a].start,
    end: b === words.length ? segment.end : words[b - 1].end,
    text: text.slice(a === 0 ? 0 : positions[a].from, positions[b]?.from).trim(),
    words: words.slice(a, b),
    speaker: who,
  });
  const pieces = [piece(first, last + 1, speaker)];
  if (first > 0) pieces.unshift(piece(0, first, segment.speaker));
  if (last + 1 < words.length) pieces.push(piece(last + 1, words.length, segment.speaker));
  return pieces;
}

const join = (a, b) => ({ ...a, end: b.end, text: joinWords(a.text, b.text), words: [...a.words, ...b.words] });

// Gives turns, or parts of them, to a speaker. A range is { index, from, to }, with positions in the turn's text;
// without positions it is the whole turn. A part cut from a turn joins the turn next to it if that has the same speaker.
export function assignSpeaker(segments, ranges, speaker) {
  const byIndex = new Map(ranges.map((range) => [range.index, range]));
  const result = [];
  let previous;
  segments.forEach((segment, index) => {
    const range = byIndex.get(index);
    const pieces = range ? cut(segment, range, speaker) : [segment];
    for (const piece of pieces) {
      const loose = pieces.length > 1;
      const last = result.at(-1);
      const joins =
        last && (loose || previous.loose) && last.speaker === piece.speaker && last.language === piece.language &&
        last.words?.length && piece.words?.length;
      if (joins) result[result.length - 1] = join(last, piece);
      else result.push(piece);
      previous = { loose };
    }
  });
  return result;
}
