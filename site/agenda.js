// The agenda of a meeting: one point per line, each with a number of minutes if the user wants. While recording, Thoth
// counts along. That is simple counting: the user says when the next point begins.

const MOST = 30; // Points
const MINUTES = /[\s,;:(–-]*(\d{1,3})\s*(?:min(?:utes?|uten|uut|s)?\b\.?|m\b|['’′])\s*\)?\s*$/i;
const NUMBER = /^\s*(?:\d{1,2}(?:\.\d{1,2})?[.):]?|[-*•–]|[a-z][.)])\s+/i;

// Gives [{ text, minutes }].
export const readAgenda = (text) => (text ?? '').split('\n').map((line) => {
  const point = line.replace(NUMBER, '').trim();
  const minutes = Number(point.match(MINUTES)?.[1]) || undefined;
  return { text: (minutes ? point.replace(MINUTES, '') : point).trim() || point, minutes };
}).filter((point) => point.text).slice(0, MOST);

// The points in a document. Without numbers or bullets, Thoth takes the lines of a short list and leaves the title out.
export function agendaLines(text) {
  const lines = (text ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const listed = lines.filter((line) => NUMBER.test(line) && line.length <= 160);
  if (listed.length > 1) return listed.join('\n');
  const short = lines.filter((line) => line.length <= 80 && !/^agenda\b/i.test(line));
  return lines.length <= 15 && short.length > 1 ? short.join('\n') : '';
}

// What the user typed, or else the first agenda among the documents.
export const agendaOf = (meeting, files) => meeting?.agenda ?? agendaLines(files.find(({ kind, text }) => kind === 'agenda' && text)?.text);

// Gives every point its share: [seconds]. Points without a time of their own share what is left of the meeting. Without
// a length for the meeting there is nothing to share, so then these stay undefined.
export function shares(points, total) {
  const given = points.reduce((sum, { minutes = 0 }) => sum + minutes * 60, 0);
  const open = points.filter(({ minutes }) => !minutes).length;
  const rest = total && open && total > given ? (total - given) / open : undefined;
  return points.map(({ minutes }) => (minutes ? minutes * 60 : rest));
}

export const lengthOfAll = (points) => (points.length && points.every(({ minutes }) => minutes) ? points.reduce((sum, { minutes }) => sum + minutes * 60, 0) : undefined);

const SOON = 10 * 60; // Seconds before the end of the meeting

// Where the meeting is: { left, over, end, late }. `left` are the seconds for this point, `end` those for the meeting, and
// `late` is why it is worth a nudge: 'point', 'end' or 'over'.
export function progress({ points, index, since }, now, total) {
  const share = shares(points, total)[index];
  const left = share === undefined ? undefined : share - (now - since);
  const end = total ? total - now : undefined;
  const last = index === points.length - 1;
  const late = end < 0 ? 'over' : left < 0 && !(last && end > 0) ? 'point' : end <= SOON && total > 2 * SOON ? 'end' : undefined;
  return { left, end, late, to: points.length - 1 - index };
}
