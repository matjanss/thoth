// What was put off in a meeting, and comes back in the next one with the same title. The points are read from the
// "Parked" part of the summary, and stay with the meeting where they were parked: { text, done, by }, where `done` is
// when the user ticked it off, and `by` the id of the meeting where that happened.
import { plain, seriesOf } from './labels.js';
import { outline } from './outline.js';

const HEADING = /(^|[^\p{L}])(parked|geparkeerde?)(?!\p{L})/iu;
const MOST = 50;

// The part itself is there without points if nothing was parked. Undefined if the summary has no such part.
export function parkedIn(markdown) {
  const find = (points) => {
    for (const point of points) {
      if ((point.heading || point.children.length) && point.text.length <= 40 && HEADING.test(point.text)) return point;
      const inner = find(point.children);
      if (inner) return inner;
    }
    return undefined;
  };
  const part = find(outline(markdown));
  return part?.children.slice(0, MOST).map(({ text, children }) => ({ text: [text, ...children.map((child) => child.text)].join(' · ').slice(0, 500) }));
}

// A new summary of the same meeting keeps the ticks of the points that it words the same.
export const keepTicks = (points, before = []) => points.map((point) => before.find(({ text }) => plain(text) === plain(point.text)) ?? point);

const isSameSeries = (a, b) => {
  if (!a.title || !b.title) return false;
  const series = seriesOf(a.title);
  return plain(a.title).trim() === plain(b.title).trim() || (series.length > 3 && series === seriesOf(b.title));
};

// The meetings before this one in its series, the last one first. They have the same title, or the user said which meeting
// this one follows, and then the series of that one counts too.
export function earlierOf(meeting, others, timeOf, seen = new Set()) {
  const before = others.filter((other) => other.id !== meeting.id && !seen.has(other.id) && timeOf(other) < timeOf(meeting) && (other.id === meeting.follows || isSameSeries(other, meeting)));
  for (const { id } of before) seen.add(id);
  const from = before.find(({ id }) => id === meeting.follows);
  return [...before, ...(from ? earlierOf(from, others, timeOf, seen) : [])].sort((a, b) => timeOf(b) - timeOf(a));
}

// What is still open for a meeting, the last meeting first: [{ from, index, point }]. A point that was ticked off in this
// meeting stays in its list, so that the tick can be taken back.
export function openPoints(meeting, others, timeOf) {
  const seen = new Set();
  return earlierOf(meeting, others, timeOf).flatMap((from) => (from.parked ?? []).map((point, index) => ({ from, index, point }))).filter(({ point }) => {
    const key = plain(point.text);
    if (seen.has(key)) return false;
    seen.add(key);
    return !point.done || point.by === meeting.id;
  });
}
