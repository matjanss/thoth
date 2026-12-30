// Reads a summary as a tree of points: headings, with what is below them. The mind map and the parked points use it.
import { parseMarkdown } from './markdown.js';

const TIMES = /\s*[[(]\d{1,2}:\d{2}(:\d{2})?(\s*[-–]\s*\d{1,2}:\d{2}(:\d{2})?)?[\])]/g;
const plainText = (pieces) => pieces.map(({ text }) => text).join('').replace(TIMES, '').replace(/\s+/g, ' ').trim();
const withoutColon = (text) => text.replace(/\s*:$/, '');
const headingText = (pieces) => withoutColon(plainText(pieces)).replace(/^\d{1,2}[.)]\s+/, ''); // Numbers mean nothing in a map.
const sentences = (text) => text.split(/(?<=[.!?…]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\p{N}])/u).filter(Boolean);

// How language models say that there is nothing to report, in English and Dutch.
const NOTHING = [
  /^(none|nothing|n\/?a|no|geen|niets|nee|nvt|n\.v\.t|-+|–|—)$/i,
  /^(there (was|were|is|are) )?(none|nothing|no (items?|points?|topics?|matters?|decisions?|action items?|open questions?|questions?))( (was|were|is|are|has been|have been))?( \p{L}+){0,3}$/iu,
  /^(er (is|zijn|werd|werden) )?(niets|geen( \p{L}+)?)( (is|zijn|werd|werden))?( expliciet)? (geparkeerd|besproken|genoemd|gemeld|vermeld|gemaakt|genomen|uitgesteld|afgesproken)$/iu,
];
export const isNothing = (text) => NOTHING.some((pattern) => pattern.test(text.replace(/[\s.!]+$/, '').trim()));

// A new line that starts with a small letter only goes on with the sentence.
const linesOf = (pieces) => pieces.map(({ text }) => text).join('').split(/\n(?!\s*\p{Ll})/u).map((line) => plainText([{ text: line }]));

// Small models often write a heading as a line in bold, or with a colon, instead of with a #.
const isHeading = ({ type, text }) => {
  if (type !== 'paragraph') return false;
  const line = plainText(text);
  return line.length > 0 && line.length <= 60 && !text.some((piece) => piece.text.includes('\n')) && (text.every(({ text: part, bold }) => bold || !part.replace(/[\s:]/g, '')) || line.endsWith(':'));
};

// The heading can also be on the line right above its text.
function splitHeading(block) {
  const end = block.type === 'paragraph' ? block.text.findIndex(({ text }) => text === '\n') : -1;
  const first = { type: 'paragraph', text: block.text?.slice(0, end) };
  return end > 0 && first.text.every(({ bold }) => bold) && isHeading(first) ? [first, { type: 'paragraph', text: block.text.slice(end + 1) }] : [block];
}

// A row gives its first real cell, with the others below it as one line.
function rowPoint(row, head) {
  const cells = row.map((cell, i) => ({ text: plainText(cell), head: head[i] ?? '' })).filter(({ text }) => text && !isNothing(text) && !/^[\d:.\s]+$/.test(text));
  const [first, ...rest] = cells;
  if (!first) return undefined;
  const more = rest.map(({ text, head: name }) => (name ? `${name}: ${text}` : text)).join(' · ');
  return { text: first.text, children: more ? [{ text: more, children: [] }] : [] };
}

// Gives [{ text, children, heading }]. Points that say nothing, such as "None.", are left out, and a heading can be empty.
export function outline(markdown) {
  const root = { text: '', children: [], level: 0 };
  const open = [root]; // The headings that the next point is under
  const add = (point) => point && open.at(-1).children.push(point);
  for (const block of parseMarkdown(markdown).flatMap(splitHeading)) {
    if (block.type === 'heading' || isHeading(block)) {
      const level = block.level ?? 7;
      const point = { text: headingText(block.text), children: [], level };
      while (open.at(-1).level >= level) open.pop();
      add(point);
      open.push(point);
    } else if (block.type === 'table') {
      const [head, ...rows] = block.rows;
      const names = head.map(plainText);
      for (const row of rows) add(rowPoint(row, names));
    } else if (block.items) {
      let last;
      for (const { depth, text } of block.items) {
        const point = { text: withoutColon(plainText(text)), children: [] };
        if (depth && last) last.children.push(point);
        else add((last = point));
      }
    } else for (const text of linesOf(block.text).flatMap(sentences)) add({ text, children: [] });
  }
  const tidy = (points) => points.filter(({ text }) => text && !isNothing(text)).map(({ text, children, level }) => ({ text, children: tidy(children), ...(level && { heading: true }) }));
  return tidy(root.children);
}
