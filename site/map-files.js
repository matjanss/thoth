// Writes a mind map as a file that other programs can change: .mm for Freeplane, and .opml for outliners and
// other mind map programs. `points` are those of mapPoints() in mindmap.js.
import { COLOURS } from './mindmap.js';
import { escapeXml } from './xml.js';

// Older programs guess how letters are stored, so everything outside plain English is written as a number.
const attribute = (text) => escapeXml(text).replace(/[^ -~]/gu, (letter) => `&#x${letter.codePointAt(0).toString(16)};`);

export function toMm(title, points) {
  const node = ({ text, children }, more = '', inside = '') => `<node${more}${children.length ? ' FOLDED="false"' : ''} TEXT="${attribute(text)}">${inside}${children.map((child) => node(child)).join('')}</node>\n`;
  const right = Math.ceil(points.length / 2);
  const branches = points.map((point, i) => node(point, ` POSITION="${i < right ? 'right' : 'left'}"`, `<edge COLOR="${COLOURS[i % COLOURS.length]}"/><font NAME="SansSerif" SIZE="12" BOLD="true"/>`));
  // Freeplane warns about files without its own version. FreeMind reads the same elements.
  return `<map version="freeplane 1.9.13">\n<node TEXT="${attribute(title)}">\n${branches.join('')}</node>\n</map>\n`;
}

export function toOpml(title, points) {
  const outline = ({ text, children }, depth) => {
    const start = `${'  '.repeat(depth)}<outline text="${attribute(text)}"`;
    return children.length ? `${start}>\n${children.map((child) => outline(child, depth + 1)).join('')}${'  '.repeat(depth)}</outline>\n` : `${start}/>\n`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>${escapeXml(title)}</title>\n  </head>\n  <body>\n${outline({ text: title, children: points }, 2)}  </body>\n</opml>\n`;
}
