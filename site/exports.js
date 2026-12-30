// What goes into the transcript and the summary as OpenDocument files; opendocument.js writes them. The headings in a file
// follow the language of the meeting, like those of the minutes.
import { listSpeakers, shortTime, speakerName } from './format.js';
import { parseMarkdown } from './markdown.js';
import { WORDS } from './minutes.js';
import { momentsOf, momentText, turnsBefore } from './moments.js';

const plain = (text) => [{ text, bold: false }];
const plainText = (pieces) => pieces.map(({ text }) => text).join('');
const captionOf = ({ at, caption }) => [at !== undefined && shortTime(at), caption].filter(Boolean).join('  ');

// Everything in a transcript by time: { segment }, { moment } or { photo }. Photos without a time come at the end.
function inOrder({ segments, marks, offRecord }, photos) {
  const list = segments.map((segment) => ({ segment }));
  const between = [...momentsOf({ marks, offRecord }).map((moment) => ({ at: moment.at, moment })), ...photos.filter(({ at }) => at !== undefined).map((photo) => ({ at: photo.at, photo }))];
  // The last one first, so that the places of the others stay right.
  for (const item of between.sort((a, b) => b.at - a.at)) list.splice(turnsBefore(segments, item.at), 0, item);
  return [...list, ...photos.filter(({ at }) => at === undefined).map((photo) => ({ photo }))];
}

const about = (rows) => {
  const filled = rows.filter(([, value]) => value);
  return filled.length ? [{ type: 'facts', rows: filled }] : [];
};

// `item` is a meeting with its text, `date` a text, and `photos` come with their width and height.
export function transcriptBlocks(item, { title, date, photos = [], language }) {
  const words = WORDS[language];
  return [
    { type: 'title', text: title },
    ...about([[words.date, date], [words.speakers, listSpeakers(item.segments, item.names).join(', ')]]),
    { type: 'heading', level: 2, text: plain(words.text) },
    ...inOrder(item, photos).map(({ segment, moment, photo }) => {
      if (photo) return { type: 'photo', ...photo, caption: captionOf(photo) };
      if (moment) return { type: 'paragraph', text: [...plain(`${shortTime(moment.at)}  `), { text: momentText(moment), bold: true }] };
      const { start, speaker, text } = segment;
      return { type: 'paragraph', text: [...plain(`${shortTime(start)}  `), ...(speaker === undefined ? [] : [{ text: `${speakerName(speaker, item.names)}: `, bold: true }]), ...plain(text)] };
    }),
  ];
}

export function transcriptSheets(item, { language }) {
  const words = WORDS[language];
  const named = listSpeakers(item.segments, item.names).length > 0;
  const row = (start, end, speaker, text) => [{ seconds: start }, end === undefined ? '' : { seconds: end }, ...(named ? [speaker] : []), text];
  return [{
    name: words.text,
    widths: [2.2, 2.2, ...(named ? [4] : []), 18],
    rows: [[words.start, words.end, ...(named ? [words.speaker] : []), words.text], ...inOrder(item, []).map(({ segment, moment }) =>
      (moment ? row(moment.at, moment.off?.end, '', momentText(moment)) : row(segment.start, segment.end, speakerName(segment.speaker, item.names), segment.text)))],
  }];
}

export function summaryBlocks(summary, { title, date, language }) {
  return [{ type: 'title', text: title }, ...about([[WORDS[language].date, date]]), ...parseMarkdown(summary)];
}

// The tables in a summary, such as the action items, each with the heading above it as its name.
export function summarySheets(summary) {
  const sheets = [];
  let name = '';
  for (const { type, text, rows } of parseMarkdown(summary)) {
    if (type === 'heading' || type === 'paragraph') {
      const line = plainText(text).trim().replace(/\s*:$/, '');
      if (type === 'heading' || line.length <= 60) name = line; // Small models write a heading as a line of text.
    } else if (type === 'table' && rows.length > 1) {
      const count = Math.max(...rows.map((row) => row.length));
      const cells = rows.map((row) => Array.from({ length: count }, (_, i) => (row[i] ? plainText(row[i]).trim() : '')));
      const longest = Array.from({ length: count }, (_, i) => Math.max(...cells.map((row) => row[i].length)));
      sheets.push({ name, rows: cells, widths: longest.map((size) => Math.min(10, Math.max(2.5, Math.ceil(size * 0.22 + 1)))) });
    }
  }
  return sheets;
}
