// The user's own rough notes, typed before or during a meeting. Afterwards a language model completes them with what was
// said, and the user's words stay as they are: the model only sees and writes the number of a line, and Thoth puts the
// line itself back. The notes are in `notes` of the meeting, and `noted` says when each line was typed: [{ text, at }].
import { shortTime } from './format.js';
import { plain } from './labels.js';

const MOST = 60; // Lines

export const linesOf = (notes) => (notes ?? '').split('\n').map((line) => line.replace(/^\s*(?:[-*•–#]+|\d{1,2}[.)])\s+/, '').trim()).filter(Boolean).slice(0, MOST);

// Gives every line the time at which it was begun. A line that is changed keeps its time, and one that was prepared
// before the meeting has none until then.
export function timeLines(before, notes, now) {
  const lines = linesOf(notes);
  const known = new Map(before.map((line) => [line.text, line]));
  const kept = new Set(lines);
  return lines.map((text, i) => {
    if (known.has(text)) return known.get(text);
    const old = before[i];
    return { text, at: old && !kept.has(old.text) && old.at !== undefined ? old.at : now };
  });
}

// The notes for the model. Without `numbered`, for an external service, the model has to repeat the lines itself.
export function notesText(notes, noted = [], numbered = true) {
  const times = new Map(noted.map(({ text, at }) => [text, at]));
  const lines = linesOf(notes).map((text, i) => {
    const at = times.get(text);
    return `${numbered ? `${i + 1}.` : '-'} ${at === undefined ? '' : `[${shortTime(at)}] `}${text}`;
  });
  return ['# Rough notes', '', ...lines, '', '# End of rough notes', ''].join('\n');
}

const HEADING = /^\s*(?:#{1,6}\s*)?(?:\*\*)?\s*(?:note\s*|notitie\s*)?(\d{1,2})(?:[.):]|\b)(.*)$/i;

// Puts the user's own lines where the model wrote their numbers. With `complete`, lines that the model left out come at
// the end, so that nothing the user wrote gets lost.
export function fillIn(text, lines, { complete, language } = {}) {
  const used = new Set();
  const result = text.split('\n').map((line) => {
    const [, number, rest] = line.match(HEADING) ?? [];
    const own = lines[number - 1];
    // Only headings count, and not a list inside the text of a note.
    if (!own || used.has(number) || !(/^\s*(#|\*\*)/.test(line) || !rest.replace(/[.):*\s]/g, ''))) return line;
    used.add(number);
    return `## ${own}`;
  });
  const left = lines.filter((line, i) => !used.has(String(i + 1)) && !plain(text).includes(plain(line)));
  if (complete && left.length) result.push('', `## ${language === 'nl' ? 'Niet aangevuld' : 'Not filled in'}`, '', ...left.map((line) => `- ${line}`));
  return result.join('\n');
}
