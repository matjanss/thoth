// The list of what was parked in earlier meetings with the same title, with a box to tick off each point.
import { LOCALE, t } from './i18n.js';
import { element } from './dom.js';
import * as meetings from './meetings.js';
import { openPoints } from './parked.js';

const day = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

export const pointsFor = (meeting) => (meeting ? openPoints(meeting, meetings.all(), meetings.timeOf) : []);

// Reads the point again first, because it can have changed since it was drawn.
async function tick({ from, index, point }, meeting, done) {
  const parked = meetings.get(from.id)?.parked;
  if (parked?.[index]?.text !== point.text) return;
  await meetings.update(from.id, { parked: parked.map((other, i) => (i !== index ? other : done ? { text: point.text, done: Date.now(), by: meeting.id } : { text: point.text })) });
}

// Fills `box`, and gives how many points are still open.
export function showPoints(box, meeting, points = pointsFor(meeting)) {
  const focus = box.contains(document.activeElement) ? document.activeElement.value : undefined;
  box.replaceChildren(...points.map((item) => {
    const { from, index, point } = item;
    const line = element('li', '');
    const label = element('label', '', { className: 'check' });
    const mark = element('input', '', { type: 'checkbox', checked: Boolean(point.done), value: `${from.id} ${index}` });
    mark.onchange = () => tick(item, meeting, mark.checked);
    const text = element('span', point.text);
    text.append(' ', element('span', t`Parked on ${day.format(meetings.timeOf(from))}`, { className: 'muted' }));
    label.append(mark, text);
    line.append(label);
    return line;
  }));
  if (focus) [...box.querySelectorAll('input')].find(({ value }) => value === focus)?.focus();
  return points.filter(({ point }) => !point.done).length;
}
