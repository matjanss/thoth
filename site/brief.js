// What a meeting has to know about the ones before it: the decisions, the actions and the open questions, read from their
// summaries. No model is needed for that. Which actions are done is kept with the meeting they come from, in `ticked`:
// [{ text, done, by }], where `by` is the id of the meeting in which the user ticked it.
import { plain } from './labels.js';
import { outline } from './outline.js';

const word = (forms) => new RegExp(`(?<!\\p{L})(?:${forms})`, 'iu');
const PARTS = {
  decisions: word('decisions?|besluit|beslissing|entscheidung|beschl[uü]ss|décision|decisio|decisión'),
  actions: word('actions?|action items|actie|agreements|afspraken|to do|what we will change|wat we (?:gaan|zullen)|aufgabe|maßnahme|accion|acción|azion'),
  questions: word('open (?:questions|vragen|punten|fragen)|questions ouvertes|preguntas abiertas|domande aperte'),
};
const MOST = 30;

const lineOf = ({ text, children }) => [text, ...children.map((child) => child.text)].join(' · ').slice(0, 500);

// Gives { decisions, actions, questions }, each a list of texts. `style` is the kind of summary, because a list of only
// decisions or actions has no heading that says so.
export function partsOf({ text, style } = {}) {
  const found = { decisions: [], actions: [], questions: [] };
  const visit = (points) => {
    for (const point of points) {
      const part = point.heading && point.text.length <= 60 && Object.keys(PARTS).find((name) => PARTS[name].test(point.text));
      if (part) found[part].push(...point.children.map(lineOf));
      else if (point.heading) visit(point.children);
    }
  };
  const points = outline(text ?? '');
  visit(points);
  if (['decisions', 'actions'].includes(style) && !found[style].length) found[style] = points.flatMap((point) => (point.heading ? point.children : [point])).map(lineOf);
  for (const name of Object.keys(found)) found[name] = [...new Set(found[name])].slice(0, MOST);
  return found;
}

const same = (a, b) => plain(a) === plain(b);

// `earlier` are the meetings before this one with their summary, the last one first. Decisions and questions are those of
// the last meeting with a summary, and actions come back until they are ticked: [{ from, text, tick }].
export function briefOf(meeting, earlier) {
  const all = earlier.map((from) => ({ from, ...partsOf(from.summary) }));
  const last = all.find(({ from }) => from.summary?.text);
  const seen = new Set();
  const actions = all.flatMap(({ from, actions: list }) => list.map((text) => ({ from, text, tick: from.ticked?.find((tick) => same(tick.text, text)) }))).filter(({ text, tick }) => {
    if (seen.has(plain(text))) return false;
    seen.add(plain(text));
    return !tick || tick.by === meeting.id;
  });
  return { last: last?.from, decisions: last?.decisions ?? [], questions: last?.questions ?? [], actions };
}
