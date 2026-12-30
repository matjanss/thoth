// The window that puts a batch of photos and marks with its meeting; see batches.js.
import { add } from './archive.js';
import { bestMeeting, countText, fit, timesOf } from './batches.js';
import { $ } from './dom.js';
import { LOCALE, t } from './i18n.js';
import * as meetings from './meetings.js';

const CHOICES = 50; // Meetings to choose from

// Asks which meeting a batch belongs to, and adds it there. `item` is { meeting, documents, check }, and `isBusyWith` tells
// which meetings can't be changed now. Gives { id } of the meeting that got it, { apart: true } if the user keeps it as
// it is, or undefined.
export async function placeBatch(item, { isBusyWith, title, about = '' }) {
  const { meeting: batch, documents } = item;
  const list = meetings.all().filter((meeting) => meeting.at && meeting.duration && !meeting.batch && !meeting.anonymised && !isBusyWith(meeting.id));
  const times = timesOf(item);
  const best = bestMeeting(times, list);
  const choices = list.slice(0, CHOICES);
  if (best && !choices.includes(best)) choices.push(best);
  const known = times.filter((time) => time !== undefined).sort((a, b) => a - b);
  const range = known.length && new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' }).formatRange(known[0], known.at(-1));
  $('matchWhat').textContent = [countText(documents.length, batch.marks?.length), range].filter(Boolean).join(' · ');
  $('matchCheck').textContent = about;
  $('matchCheck').hidden = !about;
  $('matchMeeting').replaceChildren(...(best ? [] : [new Option(t('Choose a meeting'), '')]), ...choices.map((meeting) => new Option(title(meeting), meeting.id)));
  $('matchMeeting').value = best?.id ?? '';
  let gets;
  let showing = 0;
  const show = async () => {
    const own = ++showing;
    $('matchYes').disabled = true;
    gets = undefined;
    const target = meetings.get($('matchMeeting').value);
    if (!target) {
      $('matchNote').textContent = t('Thoth found no recording from that time.');
      return;
    }
    const found = fit(item, target, await meetings.documentsOf(target.id));
    if (own !== showing) return;
    gets = found;
    const total = gets.marks.length + gets.documents.length;
    $('matchYes').disabled = !total;
    $('matchNote').textContent = !total ? t('Everything is already in this meeting.')
      : gets.inside === total ? t('Everything was made during this meeting.')
      : gets.inside ? t`${gets.inside} of ${total} were made during this meeting. The rest goes at the end.`
      : t('Nothing was made during this meeting, so everything goes at the end.');
  };
  $('matchMeeting').onchange = show;
  await show();
  const answer = await new Promise((resolve) => {
    $('matchDialog').onclose = () => resolve($('matchDialog').returnValue);
    $('matchDialog').returnValue = '';
    $('matchDialog').showModal();
  });
  const stored = meetings.get(batch.id);
  if (answer === 'apart') {
    if (!stored || stored.changed < batch.changed) await add(item);
    return { apart: true };
  }
  const target = answer === 'yes' && meetings.get($('matchMeeting').value);
  if (!target || !gets) return undefined;
  for (const { id, text, ...file } of gets.documents) await meetings.putDocument({ ...file, ...(text !== undefined && { text }), id: crypto.randomUUID(), meeting: target.id });
  if (gets.marks.length) await meetings.update(target.id, { marks: [...(target.marks ?? []), ...gets.marks].sort((a, b) => a.at - b.at) });
  if (stored) await meetings.remove([batch.id]); // Only now, because everything is in the other meeting.
  return { id: target.id };
}
