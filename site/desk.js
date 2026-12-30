// What is next to the meeting while it is recorded: the agenda, the user's own notes, and nudges about the time.
import { lengthOfAll, progress, readAgenda, shares } from './agenda.js';
import { $, element } from './dom.js';
import { t } from './i18n.js';
import { timeLines } from './notes.js';
import { talkMeter } from './quiet.js';

let desk; // { points, index, since, total, noted, talk, now }
let changed = () => {};

const minutes = (seconds) => Math.max(1, Math.round(Math.abs(seconds) / 60));

// `agenda` is the text with a point on each line, `total` the length of the meeting in seconds if it is known, and `keep`
// gets the notes with every change.
export function openDesk({ agenda, total, notes = '', noted = [], keep }) {
  const points = readAgenda(agenda);
  desk = { points, index: 0, since: 0, total: total || lengthOfAll(points), noted: noted.length ? noted : timeLines([], notes, undefined), talk: talkMeter(), now: 0 };
  $('notepad').value = notes;
  changed = () => {
    desk.noted = timeLines(desk.noted, $('notepad').value, desk.now);
    keep({ notes: $('notepad').value.trim() || undefined, noted: desk.noted });
  };
  $('agendaPanel').hidden = points.length === 0;
  $('nudge').hidden = true;
  $('nudge').textContent = '';
  showAgenda();
}

export function closeDesk() {
  desk = undefined;
  changed = () => {};
}
$('notepad').addEventListener('input', () => changed());

function goTo(index) {
  if (!desk || index === desk.index || !desk.points[index]) return;
  Object.assign(desk, { index, since: desk.now });
  showAgenda();
}
$('agendaNext').addEventListener('click', () => goTo(desk ? desk.index + 1 : 0));

function showAgenda() {
  const { points, index, total } = desk;
  const share = shares(points, total);
  $('agendaList').replaceChildren(...points.map(({ text }, i) => {
    const item = element('li', '');
    const button = element('button', '', { type: 'button', className: i < index ? 'past' : '', onclick: () => goTo(i) });
    if (i === index) button.setAttribute('aria-current', 'step');
    button.append(element('span', text), element('span', share[i] ? t`${minutes(share[i])} min` : '', { className: 'muted' }));
    item.append(button);
    return item;
  }));
  $('agendaNext').hidden = index >= points.length - 1;
  $('agendaList').children[index]?.scrollIntoView({ block: 'nearest' });
  desk.shown = undefined;
  showTime();
}

// Gives the agenda in one line, for the small recorder.
function showTime() {
  const { points, index, now, total } = desk;
  if (!points.length) return '';
  const { left, end } = progress(desk, now, total);
  const node = $('agendaList').children[index]?.querySelector('.muted');
  const time = left === undefined ? '' : left < 0 ? t`${minutes(left)} min over` : t`${minutes(left)} min left`;
  const clock = end === undefined ? '' : end < 0 ? t`${minutes(end)} min over time` : t`${minutes(end)} min left`;
  if (node && node.textContent !== time) node.textContent = time;
  if ($('agendaClock').textContent !== clock) $('agendaClock').textContent = clock;
  return [`${index + 1}/${points.length} ${points[index].text}`, time].filter(Boolean).join(' · ');
}

const pointsLeft = (count) => (count === 0 ? t('This is the last point.') : count === 1 ? t('1 point is left after this.') : t`${count} points are left after this.`);

function agendaNudge() {
  const { points, index, now, total } = desk;
  if (!points.length) return '';
  const { end, late, to } = progress(desk, now, total);
  if (late === 'over') return t('The planned time of this meeting is over.');
  if (late === 'point') return t`The time for “${points[index].text}” is over. ${pointsLeft(to)}`;
  if (late === 'end') return t`Less than 10 minutes left, at point ${index + 1} of ${points.length}. ${pointsLeft(to)}`;
  return '';
}

// Called for every level of the sound. `limit` is after how many seconds of talking the user wants to know. Gives the
// nudge, and the agenda in one line.
export function followMeeting(levels, now, limit) {
  if (!desk) return {};
  desk.now = now;
  const talked = limit && levels.call !== undefined ? desk.talk(levels, now) : 0;
  const nudge = limit && talked >= limit ? t`Your side has been talking for ${Math.floor(talked / 60)} minutes.` : agendaNudge();
  if ($('nudge').textContent !== nudge) { // A screen reader reads every change.
    $('nudge').textContent = nudge;
    $('nudge').hidden = !nudge;
  }
  return { nudge, line: showTime() };
}

// Off the record, silence is what the user asked for.
export const pauseDesk = () => desk?.talk.reset();
