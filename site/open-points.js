// The brief: what came out of earlier meetings of the same series, with a box to tick off what is settled.
import { briefOf } from './brief.js';
import { LOCALE, t } from './i18n.js';
import { element } from './dom.js';
import * as meetings from './meetings.js';
import { earlierOf, openPoints } from './parked.js';

const MOST = 8; // Earlier meetings of which the summary is read
const day = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
const dayOf = (meeting) => day.format(meetings.timeOf(meeting));

export const pointsFor = (meeting) => (meeting ? openPoints(meeting, meetings.all(), meetings.timeOf) : []);
export const lastTime = (meeting) => (meeting ? earlierOf(meeting, meetings.all(), meetings.timeOf)[0] : undefined);

// Reads the point again first, because it can have changed since it was drawn.
async function tickPoint({ from, index, point }, meeting, done) {
  const parked = meetings.get(from.id)?.parked;
  if (parked?.[index]?.text !== point.text) return;
  await meetings.update(from.id, { parked: parked.map((other, i) => (i !== index ? other : done ? { text: point.text, done: Date.now(), by: meeting.id } : { text: point.text })) });
}

async function tickAction({ from, text }, meeting, done) {
  const ticked = (meetings.get(from.id)?.ticked ?? []).filter((tick) => tick.text !== text);
  await meetings.update(from.id, { ticked: done ? [...ticked, { text, done: Date.now(), by: meeting.id }] : ticked });
}

export async function readBrief(meeting) {
  const earlier = [];
  for (const { id, summarised } of earlierOf(meeting, meetings.all(), meetings.timeOf).slice(0, MOST)) {
    const item = summarised && (await meetings.load(id).catch(() => undefined));
    if (item) earlier.push(item);
  }
  return { ...briefOf(meeting, earlier), points: pointsFor(meeting) };
}

// Fills `box`, and gives how much is open.
export function showBrief(box, meeting, { last, decisions, questions, actions, points }, open) {
  const focus = box.contains(document.activeElement) ? document.activeElement.value : undefined;
  const line = (value, text, from, done, tick) => {
    const item = element('li', '');
    const label = element('label', '', { className: 'check' });
    const mark = element('input', '', { type: 'checkbox', checked: Boolean(done), value });
    mark.onchange = () => tick(mark.checked);
    const words = element('span', text);
    words.append(' ', element('span', dayOf(from), { className: 'muted' }));
    label.append(mark, words);
    item.append(label);
    return item;
  };
  const list = (title, items, className) => {
    if (!items.length) return [];
    const node = element('ul', '', { className });
    node.append(...items);
    return [element('h3', title), node];
  };
  const plainLines = (texts) => texts.map((text) => element('li', text));
  box.replaceChildren(
    ...list(t('Actions'), actions.map((action) => line(`${action.from.id} ${action.text}`, action.text, action.from, action.tick, (done) => tickAction(action, meeting, done))), 'points'),
    ...list(t('Parked'), points.map((item) => line(`${item.from.id} ${item.index}`, item.point.text, item.from, item.point.done, (done) => tickPoint(item, meeting, done))), 'points'),
    ...(actions.length || points.length ? [element('p', t("Tick what is settled. It then doesn't come back in the next meeting."), { className: 'muted' })] : []),
    ...list(t('Decided last time'), plainLines(decisions)),
    ...list(t('Left open last time'), plainLines(questions)),
    ...(last ? [element('button', t`Open the meeting of ${dayOf(last)}`, { type: 'button', onclick: () => open(last.id) })] : []),
  );
  if (focus) [...box.querySelectorAll('input')].find(({ value }) => value === focus)?.focus();
  return { actions: actions.filter(({ tick }) => !tick).length, points: points.filter(({ point }) => !point.done).length };
}
