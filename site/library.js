// The recordings manager: a list of all meetings, with facts about the chosen one next to it. For computers only.
// Also the details of the meeting that is open, where everything about it can be changed.
import { decimals, english, LOCALE, t } from './i18n.js';
import * as archive from './archive.js';
import { options } from './archive.js';
import { guessKind, kindsFor, LARGEST, opensAs, readText } from './documents.js';
import { $, download, element, icon, megabytes } from './dom.js';
import { personShown, quietBase, shortTime } from './format.js';
import { home } from './home.js';
import * as meetings from './meetings.js';
import { countText } from './batches.js';
import { IPHONE } from './device.js';
import { chooseFor, filesOfInput, offerDelete } from './originals.js';
import { placeBatch } from './place-batch.js';
import { mergeMeetings } from './merge-meetings.js';
import { agendaOf } from './agenda.js';
import { lastTime, pointsFor } from './open-points.js';
import { isPicture, placeInBatch, placeInMeeting, readPhoto } from './photos.js';
import { PLANS } from './privacy.js';
import { noteTaken } from './receipt.js';
import { loadChoice, saveChoice } from './recordings.js';
import { isPackageName } from './package.js';
import { ownPem, codeOf, readSeal } from './seal.js';
import { askRecovery } from './vault-door.js';

let app; // What this needs of the rest of Thoth; see the call in app.js
let chosen; // The id of the meeting that is chosen in the list
let detailed; // The id of the meeting that is open, with its details
const marked = new Set(); // The ids with a tick
let found; // What the search gave: a Map from id to a passage. Undefined without a search
let searching = 0;
let shown = []; // The meetings in the list, in order

const day = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const clock = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
const month = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
export const moment = (time) => `${day.format(time)}, ${clock.format(time)}`;
const several = (count) => (count === 1 ? t('1 meeting') : t`${count} meetings`);
const colourOf = (category) => {
  const place = options.categories.findIndex(({ name }) => name === category);
  return place < 0 ? '' : String(place % 8);
};

// “47 min” says more than “47:00” where there is nothing to look up.
export const lengthOf = (seconds) => (seconds < 60 ? `${Math.round(seconds)} s` : seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`);

function categoryLabel(meeting) {
  const label = element('span', t(meeting.category), { className: 'category' });
  label.dataset.colour = colourOf(meeting.category);
  return label;
}
const tagLabel = ({ name, auto }) => element('span', name, { className: auto ? 'tag auto' : 'tag', title: auto ? t('Tagged by Thoth') : '' });

export const labelsOf = (meeting) => [...(meeting.category ? [categoryLabel(meeting)] : []), ...(meeting.tags ?? []).map(tagLabel)];

// The list

const FILTERS = {
  '': () => true,
  todo: (meeting) => meetings.kindOf(meeting) === 'recording',
  planned: (meeting) => meetings.kindOf(meeting) === 'planned',
  unsummarised: (meeting) => meeting.words && !meeting.summarised,
  sound: (meeting) => meeting.recording,
  keep: (meeting) => meeting.keep,
  names: (meeting) => meeting.words && !meeting.anonymised,
  unlabelled: (meeting) => !meeting.category,
};
const ORDERS = {
  newest: (a, b) => meetings.timeOf(b) - meetings.timeOf(a),
  oldest: (a, b) => meetings.timeOf(a) - meetings.timeOf(b),
  title: (a, b) => meetings.titleOf(a).localeCompare(meetings.titleOf(b), undefined, { numeric: true }),
  longest: (a, b) => (b.duration ?? 0) - (a.duration ?? 0),
  largest: (a, b) => (b.bytes ?? 0) - (a.bytes ?? 0),
};

// Keeps the choice if it is still there.
function fillSelect(select, first, names, show = (name) => name) {
  const { value } = select;
  select.replaceChildren(new Option(first, ''), ...names.map((name) => new Option(show(name), name)));
  select.value = names.includes(value) ? value : '';
}

export function showLibrary() {
  if ($('library').hidden) return;
  const all = meetings.all();
  for (const id of [...marked]) if (!meetings.get(id)) marked.delete(id);
  if (!meetings.get(chosen)) chosen = undefined;
  const categories = [...new Set([...options.categories.map(({ name }) => name), ...all.map(({ category }) => category).filter(Boolean)])];
  fillSelect($('byCategory'), t('All categories'), categories, t);
  const tags = [...new Set(all.flatMap((meeting) => (meeting.tags ?? []).map(({ name }) => name)))].sort((a, b) => a.localeCompare(b));
  fillSelect($('byTag'), t('All tags'), tags);
  $('byTag').hidden = tags.length === 0;
  $('knownTags').replaceChildren(...tags.map((name) => new Option(name)));
  fillSelect($('markedCategory'), t('Set category'), categories, t);

  const inCategory = $('byCategory').value;
  const withTag = $('byTag').value;
  shown = all
    .filter((meeting) => (!inCategory || meeting.category === inCategory) && (!withTag || meeting.tags?.some(({ name }) => name === withTag)))
    .filter((meeting) => FILTERS[$('byState').value](meeting) && (!found || found.has(meeting.id)))
    .sort(ORDERS[$('order').value]);
  const seconds = all.reduce((sum, meeting) => sum + (meeting.duration ?? 0), 0);
  const bytes = all.reduce((sum, meeting) => sum + (meeting.bytes ?? 0), 0);
  $('libraryFacts').textContent = all.length
    ? [several(all.length), t`${decimals(seconds / 3600, 1)} hours`, t`${megabytes(bytes)} of audio`].join(' · ')
    : home() ? t('Everything here is kept in your folder only.') : t('Everything here is kept in this browser only.');
  const alone = archive.withoutCopy();
  $('copyNote').hidden = alone.length === 0;
  $('copyNoteText').textContent = alone.length === 1
    ? t('1 meeting has no copy outside this browser yet, or changed since. Clearing the browser’s data would delete it.')
    : t`${alone.length} meetings have no copy outside this browser yet, or changed since. Clearing the browser’s data would delete them.`;
  const byDate = ['newest', 'oldest'].includes($('order').value);
  let last;
  $('meetings').replaceChildren(...shown.flatMap((meeting) => {
    const heading = byDate && month.format(meetings.timeOf(meeting));
    const isNew = heading && heading !== last;
    last = heading;
    return [...(isNew ? [element('li', heading, { className: 'month' })] : []), rowOf(meeting)];
  }));
  $('noMeetings').hidden = shown.length > 0;
  $('noMeetings').textContent = all.length ? t('No meeting fits these filters.') : t('No meetings yet. Record one, prepare one with its agenda, or add the file you saved on your phone. Did you have a folder with meetings? Choose it again in Settings, under Storage.');
  showMarked();
  app.listChanged();
}
export const listedMeetings = () => shown;

const peopleOf = ({ people = [] }, most) => people.slice(0, most).map(personShown).join(', ') + (people.length > most ? '…' : '');

function rowOf(meeting) {
  const { id } = meeting;
  const row = element('li', '');
  const tick = element('input', '', { type: 'checkbox', checked: marked.has(id), ariaLabel: t`Select ${meetings.titleOf(meeting)}` });
  tick.onchange = () => {
    if (tick.checked) marked.add(id);
    else marked.delete(id);
    showMarked();
  };
  const open = element('button', '', { type: 'button', className: 'meeting' });
  if (id === chosen) open.setAttribute('aria-current', 'true');
  const kind = meetings.kindOf(meeting);
  const next = archive.nextCleanup(meeting);
  const facts = [moment(meetings.timeOf(meeting)), kind === 'photos' ? countText(meeting.photos?.length, meeting.marks?.length) : kind !== 'planned' && lengthOf(meeting.duration ?? 0), peopleOf(meeting, 4)];
  const states = [
    kind === 'planned' && t('Planned'),
    kind === 'photos' && t('Not with a meeting yet'),
    kind === 'recording' && t('Not transcribed'),
    kind === 'transcript' && !meeting.recording && t('No audio'),
    meeting.keep && t('Kept'),
    next && next.at - Date.now() < 7 * 86400000 && { sound: t('Audio goes soon'), names: t('Names go soon'), all: t('Removed soon') }[next.what],
  ].filter(Boolean);
  open.append(element('strong', meetings.titleOf(meeting)), element('span', facts.filter(Boolean).join(' · '), { className: 'muted' }));
  const passage = found?.get(id);
  if (passage) open.append(element('span', `${shortTime(passage.start)} ${passage.text}`, { className: 'passage' }));
  const side = element('span', '', { className: 'side' });
  side.append(...(meeting.category ? [categoryLabel(meeting)] : []), ...(states.length ? [element('span', states.join(' · '), { className: 'muted' })] : []));
  open.append(side);
  open.onclick = () => choose(id);
  open.ondblclick = () => app.open(id);
  row.append(tick, open);
  return row;
}

function choose(id) {
  chosen = id;
  for (const [i, button] of [...$('meetings').querySelectorAll('.meeting')].entries()) {
    if (shown[i]?.id === id) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  showInfo();
}

function showMarked() {
  $('marked').hidden = marked.size === 0;
  $('order').hidden = marked.size > 0;
  $('markedCount').textContent = marked.size ? t`${marked.size} selected` : t('Select all');
  $('markedMerge').hidden = marked.size < 2;
  $('markAll').checked = shown.length > 0 && shown.every(({ id }) => marked.has(id));
  $('markAll').disabled = shown.length === 0;
}

async function search() {
  const query = $('search').value;
  const turn = ++searching;
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (turn !== searching) return;
  const result = query.trim() ? await meetings.search(query, () => turn !== searching) : undefined;
  if (turn !== searching) return;
  found = result;
  showLibrary();
}

// The details

const button = (text, onclick, name, props = {}) => {
  const node = element('button', '', { type: 'button', onclick, ...props });
  if (name) node.append(icon(name));
  node.append(text);
  return node;
};
const field = (text, input) => {
  const label = element('label', `${text} `, { className: 'field' });
  label.append(input);
  return label;
};
const local = (time) => new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const facts = (list) => {
  const box = element('dl', '');
  box.append(...list.filter(([, value]) => value).flatMap(([name, value]) => [element('dt', name), element('dd', value)]));
  return box;
};

// What happens to a meeting by itself.
function planOf(meeting) {
  const next = archive.nextCleanup(meeting);
  if (next) {
    const what = { sound: t('the audio'), names: t('the names, audio, documents and photos'), all: t('this meeting') }[next.what];
    return next.at <= Date.now() ? t`Removed once this meeting is closed: ${what}.` : t`Removed on ${day.format(next.at)}: ${what}.`;
  }
  return options.plan === 'off' ? t('Automatic clean-up is off. You can turn it on in Settings, under Privacy.') : t('Nothing is planned to be removed.');
}

// The text under the first heading of a summary, without marks and times.
function startOf(text) {
  const lines = text.split('\n').map((line) => line.trim());
  const from = lines.findIndex((line) => line && !line.startsWith('#'));
  const rest = lines.slice(Math.max(0, from));
  const to = rest.findIndex((line) => line.startsWith('#'));
  const plain = rest.slice(0, to < 0 ? undefined : to).filter((line) => line && !line.startsWith('|')).join(' ').replace(/[*_`]|\s?\[[\d:, ]+\]/g, '').trim();
  return plain.length > 280 ? `${plain.slice(0, plain.lastIndexOf(' ', 280))}…` : plain;
}

// Next to the list: only what there is to know. Everything there is to do is in the meeting itself.
async function showInfo() {
  const box = $('info');
  const id = chosen;
  const meeting = meetings.get(id);
  $('library').classList.toggle('chosen', Boolean(meeting));
  if (!meeting) {
    box.replaceChildren(element('p', t('Select a meeting to see what is in it.'), { className: 'muted' }));
    return;
  }
  const { summary } = (meeting.summarised && (await meetings.load(id).catch(() => undefined))) || {};
  if (id !== chosen || !meetings.get(id)) return;
  const kind = meetings.kindOf(meeting);
  const head = element('div', '');
  head.append(element('h3', meetings.titleOf(meeting)), element('p', moment(meetings.timeOf(meeting)), { className: 'muted' }));
  const labels = element('p', '', { className: 'line' });
  labels.append(...labelsOf(meeting));
  const start = summary?.text && startOf(summary.text);
  const parked = pointsFor(meeting).filter(({ point }) => !point.done).length;
  box.replaceChildren(
    head, ...(labels.children.length ? [labels] : []),
    button(['planned', 'photos'].includes(kind) ? t('Open meeting') : t('Open recording'), () => app.open(id), undefined, { className: 'primary' }),
    ...(start ? [element('p', start, { className: 'excerpt' })] : []),
    facts([
      [t('Length'), !['planned', 'photos'].includes(kind) && lengthOf(meeting.duration ?? 0)],
      [t('People'), peopleOf(meeting, 12)],
      [t('Transcript'), { planned: '', photos: '', recording: t('Not yet'), transcript: meeting.anonymised ? t('Yes, without names') : t('Yes') }[kind]],
      [t('Summary'), kind === 'transcript' && (meeting.summarised ? t('Yes') : t('Not yet'))],
      [t('Audio'), !['planned', 'photos'].includes(kind) && (meeting.recording ? megabytes(meeting.bytes ?? 0) : t('Removed'))],
      [t('Documents'), meeting.documents?.join(', ')],
      [t('Photos'), meeting.photos?.length ? String(meeting.photos.length) : ''],
      [t('Parked before'), parked ? (parked === 1 ? t('1 open point') : t`${parked} open points`) : ''],
      [t('Copy outside Thoth'), kind !== 'planned' && (archive.hasCopy(meeting) ? t('Yes') : t('Not of the latest version'))],
      [t('Clean-up'), meeting.keep ? t('Never: this meeting is kept') : archive.nextCleanup(meeting) && planOf(meeting)],
      [t('Notes'), meeting.notes],
    ]),
  );
}

// The details of the meeting that is open.
export async function showDetails(open = detailed) {
  const box = $('details');
  const id = open;
  detailed = open;
  const meeting = meetings.get(id);
  if (!meeting) {
    box.replaceChildren();
    return;
  }
  const files = await meetings.documentsOf(id).catch(() => []);
  if (id !== detailed || !meetings.get(id)) return;
  const kind = meetings.kindOf(meeting);
  const change = (changes) => meetings.update(id, changes);

  // Thoth knows when it made a recording itself, so only the date of a plan or of an opened file can be filled in.
  let when;
  if (meeting.at) {
    when = element('div', `${t('Recorded')} `, { className: 'field' });
    when.append(element('span', moment(meeting.at), { className: 'fixed' }));
  } else {
    const input = element('input', '', { type: 'datetime-local', value: local(meetings.timeOf(meeting)) });
    input.onchange = () => input.value && change({ when: new Date(input.value).getTime() });
    when = field(kind === 'planned' ? t('When is the meeting?') : t('When was this recorded?'), input);
  }
  const category = element('select', '');
  const names = [...new Set([...options.categories.map(({ name }) => name), meeting.category].filter(Boolean))];
  category.append(new Option(t('None'), ''), ...names.map((name) => new Option(t(name), name)));
  category.value = meeting.category ?? '';
  category.onchange = () => change({ category: category.value || undefined, categoryBy: 'user' });
  const pair = element('div', '', { className: 'pair' });
  pair.append(when, field(meeting.category && meeting.categoryBy !== 'user' ? t('Category, chosen by Thoth') : t('Category'), category));
  const tags = element('div', t('Tags'), { className: 'field' });
  tags.append(tagsOf(meeting));

  // The agenda, for the meeting that is planned. Afterwards only if there was one.
  const agenda = element('textarea', '', { rows: 5, value: agendaOf(meeting, files) ?? '', maxLength: 5000, placeholder: t('One point per line, with the minutes if you like: Budget 10 min'), ariaLabel: t('Agenda') });
  agenda.onchange = () => change({ agenda: agenda.value.trim() });
  const planned = element('input', '', { type: 'number', min: 1, max: 1440, step: 1, value: meeting.planned ?? '' });
  planned.onchange = () => change({ planned: Math.min(1440, Math.max(0, Math.round(Number(planned.value)))) || undefined });
  const follows = element('select', '');
  const before = meetings.all().filter((other) => other.id !== id && meetings.kindOf(other) !== 'planned' && meetings.timeOf(other) < meetings.timeOf(meeting));
  const last = lastTime({ ...meeting, follows: undefined });
  follows.append(new Option(last ? t`Same title: ${moment(meetings.timeOf(last))}` : t('None with this title'), ''), ...before.slice(0, 100).map((other) => new Option(`${meetings.titleOf(other)}, ${moment(meetings.timeOf(other))}`, other.id)));
  follows.value = before.some((other) => other.id === meeting.follows) ? meeting.follows : '';
  follows.onchange = () => change({ follows: follows.value || undefined });

  const notes = element('textarea', '', { rows: 4, value: meeting.notes ?? '', maxLength: 20000 });
  notes.onchange = () => change({ notes: notes.value.trim() || undefined });

  const keep = element('label', '', { className: 'check' });
  const keepBox = element('input', '', { type: 'checkbox', className: 'switch', checked: Boolean(meeting.keep) });
  keepBox.onchange = () => change({ keep: keepBox.checked || undefined }).then(() => showDetails());
  keep.append(keepBox, t('Keep: never clean this meeting up automatically'));
  const receipt = app.receipt(id);

  const main = element('div', '');
  const plan = element('div', '', { className: 'pair' });
  plan.append(field(t('Length of the meeting in minutes'), planned), field(t('Follows on from'), follows));
  const isNoting = app.isRecording(id); // Then the agenda and the notes are next to it.
  main.append(
    pair, ...(kind === 'planned' ? [plan] : []), tags,
    ...(!isNoting && (kind === 'planned' || meeting.agenda) ? [part(t('Agenda'), [agenda, ...(kind === 'planned' ? [element('p', t('While you record, Thoth shows where you are and when the time for a point is over. An agenda among the documents is filled in here.'), { className: 'muted' })] : [])])] : []),
    part(t('Documents and photos'), documentList(meeting, files)), ...(isNoting ? [] : [part(t('Notes'), [notes])]),
  );
  notes.ariaLabel = t('Notes');
  const more = element('div', '');
  const made = [...app.transcriptFacts(), [t('Audio'), meeting.recording && megabytes(meeting.bytes ?? 0)]];
  if (made.some(([, value]) => value)) more.append(part(t('Recording'), [facts(made)]));
  if (meeting.recording || meeting.origin) more.append(part(t('Authenticity'), authenticity(meeting)));
  more.append(part(t('Privacy'), [
    ...(receipt ? [button(receipt.text, receipt.open, 'lock', { title: t('Show the receipt: what Thoth contacted, and what you took out') })] : []),
    ...(app.mobile ? [] : [keep, element('p', planOf(meeting), { className: 'muted' })]),
  ]));
  if (app.mobile && !receipt) more.lastElementChild.remove();
  box.replaceChildren(main, more);
}

function part(title, content) {
  const section = element('section', '');
  section.append(element('h3', title), ...content);
  return section;
}

function tagsOf(meeting) {
  const { id } = meeting;
  const box = element('div', '', { className: 'tags' });
  const tags = meeting.tags ?? [];
  const set = async (list) => {
    await meetings.update(id, { tags: list });
    await showDetails();
  };
  for (const tag of tags) {
    const label = tagLabel(tag);
    label.append(button('', () => set(tags.filter((other) => other !== tag)), 'close', { ariaLabel: t`Remove the tag ${tag.name}` }));
    box.append(label);
  }
  const input = element('input', '', { placeholder: t('Add a tag'), maxLength: 40, ariaLabel: t('Add a tag'), autocomplete: 'off' });
  input.setAttribute('list', 'knownTags');
  input.onchange = async () => {
    const names = input.value.split(',').map((name) => name.trim()).filter(Boolean);
    if (!names.length) return;
    await set([...tags.filter(({ name }) => !names.includes(name)), ...names.map((name) => ({ name }))]);
    $('details').querySelector('.tags input')?.focus();
  };
  box.append(input);
  if (meeting.words) box.append(button(t('Suggest again'), () => archive.label(id).then(() => showDetails()), undefined, { className: 'quiet', title: t('Choose the category and the tags again. What you filled in yourself stays.') }));
  return box;
}

// Documents

// `at` is the moment in the recording that photos belong to. Without it, a photo that was taken during the recording gets
// the time from the camera.
// `now` is when a photo was made, for the camera of a phone.
const wantsOriginals = () => app.mobile && $('photosToo').checked;

// `now` is given for a photo that was made just now without a recording, and `fresh` tells that the camera was opened here.
export async function attach(id, list, at, now, fresh) {
  const added = [];
  for (const file of list) {
    if (file.size > LARGEST) {
      app.showError(t`“${file.name}” is too large to add. The limit is ${megabytes(LARGEST)}.`);
      continue;
    }
    const photo = isPicture(file) && (await readPhoto(file));
    if (photo) {
      const { name, blob, taken } = photo;
      await meetings.putDocument({ id: crypto.randomUUID(), meeting: id, name, kind: 'photo', use: false, added: Date.now(), blob, ...(fresh && IPHONE && wantsOriginals() && { original: file }), at: at ?? (meetings.get(id).batch ? placeInBatch(taken, meetings.get(id), now) : placeInMeeting(taken, meetings.get(id))) });
      if (fresh && !IPHONE && wantsOriginals()) download(file, `Thoth ${new Date().toLocaleString('sv').replaceAll(':', '.')}.jpg`);
      added.push([file, 'photo', { name, blob }]);
      continue;
    }
    if (isPicture(file)) app.showError(t`This browser can’t show “${file.name}”, so it is added as a document. As JPEG or PNG it would be shown in the transcript.`);
    const kind = guessKind(file.name);
    // Copied, because a file that is moved or changed afterwards could no longer be read.
    const blob = new Blob([await file.arrayBuffer()], { type: opensAs(file.name) ?? 'application/octet-stream' });
    const text = await readText(blob, file.name);
    await meetings.putDocument({ id: crypto.randomUUID(), meeting: id, name: file.name, kind, use: kind !== 'document', added: Date.now(), text, blob });
    added.push([file, 'document', { name: file.name, blob }]);
  }
  await app.documentsChanged(id);
  await showDetails();
  for (const [file, kind, copy] of added) await offerDelete(file, kind, () => meetings.holds(id, [copy]));
}

function documentList(meeting, files) {
  const list = element('ul', '', { className: 'documents' });
  for (const file of files.toSorted((a, b) => a.name.localeCompare(b.name))) {
    const item = element('li', '');
    const type = opensAs(file.name);
    const open = element('button', file.name, { type: 'button', className: 'quiet', title: type ? t('Open in a new tab') : t('Save a copy to open it in another program') });
    open.onclick = () => {
      if (!type) {
        download(file.blob, `${quietBase(file.added)}${/\.[^. ]{1,5}$/.exec(file.name)?.[0] ?? ''}`);
        return;
      }
      const url = URL.createObjectURL(new Blob([file.blob], { type }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 600000);
    };
    const kind = element('select', '', { ariaLabel: t`What ${file.name} is` });
    kind.append(...kindsFor(file.name).map(([value, name]) => new Option(name, value)));
    kind.value = file.kind;
    kind.onchange = async () => {
      await meetings.putDocument({ ...file, kind: kind.value, use: kind.value !== 'document' });
      app.documentsChanged(meeting.id);
      showDetails();
    };
    const remove = button('', async () => {
      await meetings.removeDocument(file.id);
      await meetings.countDocuments(meeting.id);
      app.documentsChanged(meeting.id);
      showDetails();
    }, 'bin', { className: 'quiet', ariaLabel: t`Remove ${file.name}` });
    item.append(open, kind, remove);
    if (file.kind === 'photo') item.append(element('span', t('Shown in the transcript and the minutes. Summary models can’t see it.'), { className: 'muted' }));
    else if (!file.text) item.append(element('span', t('Kept with the meeting. Thoth can’t read its text for a summary.'), { className: 'muted' }));
    list.append(item);
  }
  const input = element('input', '', { type: 'file', multiple: true, hidden: true });
  input.onchange = () => attach(meeting.id, filesOfInput(input));
  const hint = files.length ? [] : [element('p', t('Add the agenda, a template for the notes, slides or photos, or drop them here. A summary can use the text of Word, PowerPoint, OpenDocument and text files.'), { className: 'muted' })];
  return [...(files.length ? [list] : []), ...hint, button(t('Add files'), () => chooseFor(input), 'file'), input];
}

// Authenticity

const STATES = {
  same: ({ who, by, at, code }) => t`Unchanged since it was signed${at ? t` on ${moment(at)}` : ''}, ${who ? t`by ${who}` : t`by a Thoth you have not confirmed${by ? t`, which calls itself “${by}”` : ''}`}. Key ${code}.`,
  changed: ({ files }) => t`Changed after it was signed: ${files.join(', ')}. Don’t rely on it as evidence.`,
  unsigned: () => t('Not signed, so Thoth can’t tell whether it was changed.'),
};
const describe = (check) => STATES[check.state](check);

function authenticity(meeting) {
  const result = element('p', '', { className: 'muted', role: 'status' });
  const { origin, seal } = meeting;
  if (origin) result.textContent = t`Added from a file. That file: ${describe(origin)}`;
  else if (seal && readSeal(seal).facts.Parts) result.textContent = t('Merged from separate recordings, and signed at that moment. The signature also says whether each part was still unchanged then.');
  else result.textContent = seal ? t('Signed as soon as the recording ended. You can check that it is still the same.') : t('This recording is not signed, because it was made with an earlier version, or this browser could not keep a key.');
  const row = element('div', '', { className: 'row' });
  if (seal && meeting.recording) {
    const check = button(t('Check this recording'), async () => {
      check.disabled = true;
      result.textContent = t('Checking…');
      result.textContent = describe(await archive.checkRecording(meeting.id));
      check.disabled = false;
    });
    row.append(check);
  }
  if (seal) {
    const copy = button(t('Copy proof'), async () => {
      try {
        await navigator.clipboard.writeText(archive.proofText(meeting));
        result.textContent = t('Copied: the date and the unique code of this recording, and nothing that was said. Send it to the people in the meeting today, and they can confirm later that this recording existed then.');
      } catch {
        app.showError(t('The browser did not allow copying.'));
      }
    });
    row.append(copy);
  }
  row.append(button(t('Check a saved copy'), () => $('checkFile').click(), undefined, { title: t('See whether a ZIP or MP3 file is still as Thoth signed it') }));
  return [result, row];
}

// Removing

const isInUse = (ids) => {
  const used = ids.some((id) => app.isBusyWith(id));
  if (used) app.showError(t('Thoth is still working on one of these meetings. Wait until it is done, or stop it first.'));
  return used;
};
const quoted = (ids) => (ids.length === 1 ? t`“${meetings.titleOf(meetings.get(ids[0]))}”` : several(ids.length));
const SAVED = t('Files that you saved outside Thoth stay where they are.');

export async function removeMeetings(ids) {
  if (isInUse(ids)) return false;
  if (!(await app.ask({ title: t`Delete ${quoted(ids)}?`, text: t('The recording, the transcript, the summary, the notes, the documents and the photos are removed from Thoth. This can’t be undone.'), small: SAVED, yes: t('Delete') }))) return false;
  await meetings.remove(ids);
  await meetings.log(t`Deleted by hand: ${several(ids.length)}`);
  return true;
}

export async function removeSound(ids) {
  const some = ids.filter((id) => meetings.get(id).recording && meetings.get(id).words);
  if (!some.length || isInUse(some)) return;
  if (!(await app.ask({ title: t`Remove the audio of ${quoted(some)}?`, text: t('The transcript stays. You can’t listen to the meeting or transcribe it again after this, and it can’t be undone.'), small: SAVED, yes: t('Remove audio') }))) return;
  for (const id of some) await meetings.removeSound(id);
  await meetings.log(t`Audio removed by hand from ${several(some.length)}`);
}

export async function askNames(id) {
  if (isInUse([id])) return;
  const { given, always, guessed } = await archive.namesIn(id);
  const line = (name, count, checked, fixed) => {
    const label = element('label', '', { className: 'check' });
    label.append(element('input', '', { type: 'checkbox', checked, disabled: fixed, value: name }), `${name}${count ? ` (${count}×)` : ''}`);
    return label;
  };
  $('namesList').replaceChildren(...[...given, ...always].map((name) => line(name, 0, true, true)), ...guessed.map(({ name, count }) => line(name, count, true, false)));
  $('namesMore').value = '';
  $('namesDialog').returnValue = '';
  $('namesDialog').showModal();
  $('namesDialog').onclose = async () => {
    if ($('namesDialog').returnValue !== 'yes') return;
    const picked = [...$('namesList').querySelectorAll('input:checked')].map(({ value }) => value).filter((name) => !given.includes(name));
    await archive.removeNames(id, [...picked, ...archive.splitNames($('namesMore').value)]);
    await meetings.log(t('Names removed by hand from 1 meeting'));
  };
}

// The parts of a meeting that was stopped by accident

let merging = false;
async function merge(ids) {
  if (merging) return;
  merging = true;
  try {
    const done = await mergeMeetings(ids, {
      isInUse,
      showError: app.showError,
      note: app.note,
      canTranscribe: app.canTranscribe,
      title: (meeting) => [moment(meetings.timeOf(meeting)), meeting.duration ? lengthOf(meeting.duration) : t('Planned')].join(' · '),
    });
    if (!done) return;
    marked.clear();
    chosen = done.id;
    openLibrary();
    await app.merged(done.id, done.again);
  } finally {
    merging = false;
  }
}

// Files with whole meetings. This part is also there on a phone.

const ONE_FILE = 3.5e9; // Bytes of audio in one copy. A ZIP can hold 4 GB.

// Saves what has no copy yet, the oldest first, and no more than fits in one file.
function copyAll() {
  const list = archive.withoutCopy().reverse();
  let bytes = 0;
  const fits = list.filter((meeting, i) => (bytes += meeting.bytes ?? 0) <= ONE_FILE || i === 0);
  exportMeetings(fits.map(({ id }) => id));
  if (fits.length < list.length) $('exportText').textContent += t` This is the first part: one file can hold 4 GB. ${list.length - fits.length} more follow after it.`;
}

export function exportMeetings(ids) {
  const some = ids.filter((id) => meetings.get(id) && meetings.kindOf(meetings.get(id)) !== 'planned');
  if (!some.length) return;
  const bytes = some.reduce((sum, id) => sum + (meetings.get(id).bytes ?? 0), 0);
  const isPhone = app.mobile;
  // Chrome on Android shares no ZIP files, so there it becomes a download.
  if (isPhone && !IPHONE) $('exportWay').textContent = t('The file goes to the Downloads folder of this phone. To Windows, use Quick Share or a cable. A Mac needs a program that can receive files from Android. If the file has to go through e-mail or a cloud service, set a password first, because it then leaves your own devices.');
  const share = isPhone && navigator.canShare?.({ files: [new File(['x'], 'x.zip', { type: 'application/zip' })] });
  $('exportTitle').textContent = isPhone ? t('Send to computer') : t`Save ${quoted(some)} as a file`;
  $('exportText').textContent = app.mobile
    ? t`Thoth puts ${quoted(some)} in one file. On the computer, open Recordings and choose “Add from file”.`
    : t('One ZIP file with the transcript, the summary, the audio, the documents and the photos, all signed. Any computer can open it, and any Thoth can add it to its recordings.');
  $('exportSound').parentElement.hidden = !bytes;
  $('exportSoundText').textContent = t`With the audio (${megabytes(bytes)})`;
  $('exportWay').hidden = !isPhone;
  $('exportForSetting').hidden = isPhone;
  $('exportFor').value = '';
  $('exportLock').open = !isPhone;
  $('exportPassword').value = $('exportAgain').value = '';
  $('exportStatus').textContent = '';
  $('exportStart').textContent = t('Make the file');
  $('exportStart').disabled = false;
  let ready;
  let choice = 0; // Goes up when the user changes what goes into the file.
  const reset = () => {
    ready = undefined;
    choice++;
    $('exportStatus').textContent = '';
    $('exportStart').textContent = t('Make the file');
    $('exportForHint').textContent = $('exportFor').value
      ? t('The transcript as it is now, the summary, and what you choose below. Your agenda, notes, marks, questions and tags stay out, and so do earlier versions of the text. The audio still has everything that was said.')
      : t('Also your agenda, notes, marks, questions with their answers, tags, and earlier versions of the text. Choose the other one for a file that you give to someone else.');
  };
  reset();
  for (const id of ['exportFor', 'exportSound', 'exportDocuments', 'exportPassword', 'exportAgain']) $(id).onchange = reset;
  $('exportStart').onclick = async () => {
    if (ready) { // A phone only shares right after a tap, and making the file can take longer than that.
      const { blob, name, before, whole } = ready;
      if (share && !/\.thoth$/.test(name)) {
        try {
          await navigator.share({ files: [new File([blob], name, { type: 'application/zip' })] });
        } catch (error) {
          if (error.name !== 'AbortError') $('exportStatus').textContent = t`The file could not be shared: ${error.message}`;
          return; // The user changed their mind, so it counts as not sent.
        }
      } else download(blob, name);
      $('exportDialog').close();
      for (const { id } of before) await noteTaken(id, t('Sent to a computer'));
      if (whole) await archive.markCopied(before);
      return;
    }
    const password = $('exportPassword').value;
    if (password && password.length < 10) $('exportStatus').textContent = t('Use a password of at least 10 characters. A few random words are easy to type.');
    else if (password !== $('exportAgain').value) $('exportStatus').textContent = t('The two passwords are not the same.');
    else {
      $('exportStart').disabled = true;
      $('exportStatus').textContent = t('Making the file…');
      const chosenNow = choice;
      try {
        const before = some.map((id) => meetings.get(id)).filter(Boolean);
        const share = $('exportFor').value === 'share';
        const whole = $('exportSound').checked && $('exportDocuments').checked && !share;
        const made = await archive.pack(some, { sound: $('exportSound').checked, documents: $('exportDocuments').checked, share, password });
        if (isPhone && chosenNow !== choice) $('exportStatus').textContent = '';
        else if (isPhone) {
          ready = { ...made, before, whole };
          $('exportStart').textContent = share && !password ? t('Share the file') : t('Save the file');
          $('exportStatus').textContent = t`Ready: ${megabytes(made.blob.size)}.`;
        } else {
          download(made.blob, made.name);
          $('exportDialog').close();
          for (const { id } of before) await noteTaken(id, t('Saved as a file'));
          if (whole) await archive.markCopied(before);
        }
      } catch (error) {
        $('exportStatus').textContent = t`The file could not be made: ${error.message}`;
      }
      $('exportStart').disabled = false;
    }
  };
  $('exportDialog').showModal();
  if (isPhone) $('exportStart').onclick(); // So that one tap is left.
}

const askPassword = (name) => (wrong) => {
  $('passwordText').textContent = wrong ? t`That password doesn’t open “${name}”, or the file is damaged. Try again.` : t`“${name}” is protected with a password.`;
  $('password').value = '';
  $('passwordDialog').returnValue = '';
  $('passwordDialog').showModal();
  $('password').focus();
  return new Promise((resolve) => {
    $('passwordDialog').onclose = () => resolve($('passwordDialog').returnValue === 'yes' ? $('password').value : undefined);
  });
};

// `onRead` gets the id of every meeting that is here afterwards, and what was read. It is only given for the archive
// folder. What the user adds without a transcript, such as from a phone, gets one.
export async function importFiles(list, onRead) {
  const items = [];
  const read = new Map(); // What was in each file
  for (const [i, file] of list.entries()) {
    if (list.length > 1) app.note(t`Reading file ${i + 1} of ${list.length}, and checking whether it was changed…`);
    try {
      const found = (await archive.readFile(file, askPassword(file.name), () => askRecovery(file, file.name))) ?? [];
      read.set(file, found.map((item) => ({ ...item, file: file.name, alone: found.length === 1 && !/\.thoth$/i.test(file.name) })));
      items.push(...read.get(file));
    } catch (error) {
      app.showError(t`“${file.name}” could not be added: ${error.message}`);
    }
  }
  app.note('');
  const batches = items.filter(({ meeting }) => meeting.batch);
  if (batches.length < items.length) await importMeetings(items.filter(({ meeting }) => !meeting.batch), onRead ?? (async () => {}));
  for (const batch of batches) await importBatch(batch, onRead);
  // One without a time was a file somewhere else, and not recorded by Thoth.
  if (!onRead) app.transcribe(items.filter(({ placed, sound, meeting }) => placed && sound && meeting.at && !meeting.batch && !meeting.segments.length).map(({ placed }) => placed));
  // Only if everything in a file was taken over. A meeting that was already here can have less than the file.
  for (const [file, parts] of read) {
    if (parts.length && parts.every(({ whole, check, placed }) => whole && check.state === 'same' && placed)) {
      await offerDelete(file, 'meetings', async () => (await Promise.all(parts.map(({ placed, sound, documents }) => archive.holds(placed, { sound, documents })))).every(Boolean));
    }
  }
}

// Photos and marks from a phone go to the meeting that was recorded at that time.
export async function importBatch(item, onRead = async () => {}) {
  try {
    const done = await placeBatch(item, {
      isBusyWith: app.isBusyWith,
      title: (meeting) => `${meetings.titleOf(meeting)} · ${moment(meetings.timeOf(meeting))}`,
      about: item.check && item.check.state !== 'unsigned' ? describe(item.check) : '',
    });
    item.placed = done?.apart ? item.meeting.id : done?.id;
    if (done?.apart) {
      await onRead(item.meeting.id, item);
      chosen = item.meeting.id;
      openLibrary();
    } else if (done && !app.isRunning()) await app.open(done.id);
    if (done?.id) app.note(t`Added to “${meetings.titleOf(meetings.get(done.id))}”.`);
    return item.placed;
  } catch (error) {
    app.showError(t`The photos and marks could not be added: ${error.message}`);
  }
}

async function importMeetings(items, onRead) {
  // Of a meeting that is in several files, only the newest counts.
  const newest = new Map();
  for (const item of items) {
    const other = newest.get(item.meeting.id);
    // If they are the same, one in a file of its own, because that file can follow later changes.
    const newer = item.meeting.changed - (other?.meeting.changed ?? 0);
    if (other && (newer < 0 || (newer === 0 && (other.alone || !item.alone)))) item.action = 'double';
    else {
      if (other) other.action = 'double';
      newest.set(item.meeting.id, item);
    }
  }
  for (const item of items) if (item.action === 'same') await onRead(item.meeting.id, item);
  const wanted = items.filter(({ action }) => ['new', 'newer'].includes(action));
  $('importTitle').textContent = wanted.length ? t`Add ${several(wanted.length)}?` : t('Nothing new in this file');
  const unknown = new Map();
  $('importList').replaceChildren(...items.map(({ meeting, check, action, sound, documents }) => {
    if (check.state === 'same' && !check.who) unknown.set(check.code, check.by);
    const item = element('li', '');
    item.dataset.state = check.state;
    const facts = [moment(meetings.timeOf(meeting)), sound ? t`${shortTime(meeting.duration)} of audio` : t('without audio'), documents.length && (documents.length === 1 ? t('1 document or photo') : t`${documents.length} documents and photos`), { new: '', newer: t('you already have this meeting, and the one in the file is newer'), same: t('already here, skipped'), double: t('also in another of these files, skipped') }[action]];
    item.append(element('strong', meetings.titleOf(meeting)), element('span', facts.filter(Boolean).join(' · '), { className: 'muted' }), element('span', describe(check), { className: 'check-result' }));
    return item;
  }));
  $('trustRow').hidden = unknown.size === 0;
  $('trustList').replaceChildren(...[...unknown].map(([code, by]) => {
    const label = element('label', '', { className: 'check' });
    label.append(element('input', '', { type: 'checkbox', className: 'switch', value: code }), element('span', by ? t`I recognise this key: ${code}. It calls itself “${by}”.` : t`I recognise this key: ${code}.`));
    return label;
  }));
  const known = wanted.filter(({ action }) => action === 'newer');
  const isOwn = ({ check }) => check.state === 'same' && check.who === t('this browser');
  $('importHaveRow').hidden = known.length === 0;
  $('importHave').value = known.every(isOwn) ? 'replace' : 'copy';
  const cleaned = known.some(({ meeting }) => meeting.anonymised && !meetings.get(meeting.id)?.anonymised);
  $('importHave').onchange = () => ($('importHaveHint').textContent = $('importHave').value === 'copy'
    ? t('Your own meeting stays as it is.')
    : t('The text, the names and the summary then come from the file, and your own corrections to them are gone. What the file doesn’t have stays, such as your notes, the audio and your documents.')
      + (cleaned ? t(' But where the names were taken out in the file, these go as well, because they can hold names.') : ''));
  $('importHave').onchange();
  $('importYes').hidden = wanted.length === 0;
  $('importNo').textContent = wanted.length ? t('Cancel') : t('Close');
  $('importDialog').returnValue = '';
  $('importDialog').showModal();
  const yes = await new Promise((resolve) => ($('importDialog').onclose = () => resolve($('importDialog').returnValue === 'yes')));
  const confirmed = new Set([...$('trustList').querySelectorAll('input:checked')].map(({ value }) => value));
  if (confirmed.size) await archive.setOptions({ trusted: { ...options.trusted, ...Object.fromEntries([...unknown].filter(([code]) => confirmed.has(code)).map(([code, by]) => [code, by || t('a Thoth that you confirmed')])) } });
  if (!yes) return;
  const apart = $('importHave').value === 'copy';
  let count = 0;
  try {
    for (const item of wanted) {
      if (apart && item.action === 'newer') item.meeting = { ...item.meeting, id: crypto.randomUUID(), title: t`${meetings.titleOf(item.meeting)} (copy)` };
      if (app.isBusyWith(item.meeting.id)) continue;
      if (wanted.length > 1) app.note(t`Adding meeting ${count + 1} of ${wanted.length}…`);
      await archive.add(item);
      await onRead(item.meeting.id, item);
      item.placed = item.meeting.id;
      count++;
    }
  } catch (error) {
    app.showError(error?.name === 'QuotaExceededError' ? t('There is no room left in this browser for all of these meetings.') : t`Not everything could be added: ${error.message}`);
  }
  app.note('');
  if (count) chosen = wanted[0].meeting.id;
  openLibrary();
  app.cleanUp(); // Something old can already be due.
}

// Says for any file whether it is as Thoth signed it. Nothing is added.
async function checkFile(file) {
  const results = [];
  try {
    const items = isPackageName(file.name) ? await archive.readFile(file, askPassword(file.name), () => askRecovery(file, file.name)) : undefined;
    if (isPackageName(file.name) && !items) return;
    if (items) results.push(...items.map(({ meeting, check }) => [meetings.titleOf(meeting), check]));
    else {
      const match = await archive.findSound(file);
      results.push(match ? [t`This is the recording of “${meetings.titleOf(match.meeting)}”`, match.check] : [file.name, undefined]);
    }
  } catch (error) {
    app.showError(t`“${file.name}” could not be checked: ${error.message}`);
    return;
  }
  $('checkList').replaceChildren(...results.map(([title, check]) => {
    const item = element('li', '');
    item.dataset.state = check?.state ?? 'unsigned';
    item.append(element('strong', title), element('span', check ? describe(check) : t('This is not the same as any recording that was signed here. It can be changed, converted, or come from somewhere else.'), { className: 'check-result' }));
    return item;
  }));
  $('checkDialog').showModal();
}

// Settings

export async function showOptions() {
  const days = (value) => (value === '' ? '' : Number(value));
  $('plan').value = options.plan;
  $('planCustom').hidden = options.plan === 'off';
  for (const [id, key] of [['planSound', 'sound'], ['planNames', 'names'], ['planAll', 'all']]) $(id).value = days(options[key]);
  $('planOthers').value = options.others;
  $('planGuess').checked = options.guess;
  $('planFiles').checked = options.files;
  $('planFiles').parentElement.hidden = !app.canPick;
  $('autoLabels').checked = options.labels;
  $('signer').value = options.signer;
  $('keyCode').textContent = await ownPem().then(codeOf).catch(() => t('not available in this window'));
  showCategories();
  const kept = await navigator.storage?.persisted?.().catch(() => false);
  $('storageState').textContent = kept
    ? t('This browser has agreed not to delete the recordings by itself.')
    : t`This browser can delete the recordings by itself when the disk is full${app.safari ? t(', and Safari also does it after about a week in which you don’t open Thoth. In Safari, choose File > Add to Dock and use Thoth from there. It starts empty, so first save your meetings as a file here and add that file there') : ''}. Save a copy of what you can’t lose.`;
  $('askKeep').hidden = Boolean(kept) || !navigator.storage?.persist;
  const lines = await meetings.readLog();
  $('log').replaceChildren(...lines.map(({ at, text }) => element('li', `${moment(at)}: ${text}`)));
  $('logEmpty').hidden = lines.length > 0;
}

function showCategories() {
  const list = options.categories;
  const set = (categories) => archive.setOptions({ categories }).then(showCategories);
  $('categories').replaceChildren(...list.map((category, i) => {
    const row = element('li', '');
    const name = element('input', '', { value: t(category.name), maxLength: 60, ariaLabel: t('Name of the category') });
    name.onchange = async () => {
      const text = name.value.trim();
      if (!text || text === t(category.name) || list.some((other) => other !== category && [other.name, t(other.name)].some((known) => known.toLowerCase() === text.toLowerCase()))) {
        name.value = t(category.name);
        return;
      }
      for (const meeting of meetings.all()) if (meeting.category === category.name) await meetings.update(meeting.id, { category: text });
      set(list.with(i, { ...category, name: text }));
    };
    const words = element('input', '', { value: category.words, maxLength: 1000, placeholder: t('Words that point to it, with commas'), ariaLabel: t`Words that point to ${t(category.name)}` });
    words.onchange = () => set(list.with(i, { ...category, words: words.value }));
    row.append(name, words, button('', () => set(list.toSpliced(i, 1)), 'bin', { className: 'quiet', ariaLabel: t`Remove the category ${t(category.name)}` }));
    return row;
  }));
}

// A change that removes something right away is asked first.
async function changePlan(changes) {
  const before = { ...options };
  Object.assign(options, changes);
  const now = options.plan === 'off' ? '' : archive.cleanupNow();
  const agreed = !now || (await app.ask({ title: t('Clean up now?'), text: t`With these settings, this happens right away: ${now}. It can’t be undone.`, small: t('To keep some of these meetings, first switch on “Keep” on their Details tab.'), yes: t('Clean up') }));
  Object.assign(options, before);
  if (agreed) await archive.setOptions(changes);
  if (agreed) await app.cleanUp();
  await showOptions();
}

// The clean-up settings of a folder can remove meetings, and anyone who can write in it can have changed them. So they only
// count once the user has seen them. Resolves to whether they are in use now.
export async function offerFolderPlan() {
  const there = await loadChoice('planThere').catch(() => undefined);
  if (!there) return false;
  const now = { ...options, ...there };
  const days = (label, value) => `${label}: ${value === '' ? t('Never') : value}`;
  const what = [
    ...(now.plan === 'off' ? [PLANS.off.name] : [days(t('Audio, after days'), now.sound), days(t('Names, after days'), now.names), days(t('Everything, after days'), now.all)]),
    now.files && t('When everything goes, also remove its copy in your folder'),
    !now.keepSaved && t('Meetings leave Thoth once they are in your folder for copies'),
  ].filter(Boolean).join('. ');
  const before = { ...options };
  Object.assign(options, there);
  const due = now.plan === 'off' ? '' : archive.cleanupNow();
  Object.assign(options, before);
  const agreed = await app.ask({
    title: t('Use the clean-up settings of the folder?'),
    text: t`The folder has other settings for removing personal data than you have here. ${what}.`,
    small: due ? t`With these settings, this happens right away: ${due}. It can’t be undone.` : t('Until you agree, your own settings stay.'),
    yes: t('Use them'),
  });
  await saveChoice('planThere', undefined);
  await archive.setOptions(agreed ? there : {}); // Also without a change, so that the folder gets what counts now.
  if ($('settingsDialog').open) await showOptions();
  return agreed;
}

export function setUpLibrary(hooks) {
  app = hooks;
  for (const id of ['byCategory', 'byTag', 'byState', 'order']) $(id).addEventListener('change', showLibrary);
  $('search').addEventListener('input', search);
  $('markAll').addEventListener('change', () => {
    for (const { id } of shown) if ($('markAll').checked) marked.add(id); else marked.delete(id);
    showLibrary();
  });
  $('markedSave').addEventListener('click', () => exportMeetings([...marked]));
  $('markedMerge').addEventListener('click', () => merge([...marked]));
  $('markedSound').addEventListener('click', () => removeSound([...marked]));
  $('markedDelete').addEventListener('click', () => removeMeetings([...marked]));
  $('markedCategory').addEventListener('change', async () => {
    const category = $('markedCategory').value;
    for (const id of [...marked]) await meetings.update(id, { category, categoryBy: 'user' });
    $('markedCategory').value = '';
  });
  $('markedTag').addEventListener('change', async () => {
    const name = $('markedTag').value.trim();
    $('markedTag').value = '';
    if (!name) return;
    for (const id of [...marked]) await meetings.update(id, { tags: [...(meetings.get(id).tags ?? []).filter((tag) => tag.name !== name), { name }] });
  });
  $('markedNone').addEventListener('click', () => {
    marked.clear();
    showLibrary();
  });
  $('copyAll').addEventListener('click', () => app.copy(copyAll));
  $('prepare').addEventListener('click', () => prepareMeeting());
  $('importOpen').addEventListener('click', () => chooseFor($('importFile')));
  for (const [id, act] of [['importFile', importFiles], ['checkFile', ([file]) => file && checkFile(file)]]) {
    $(id).addEventListener('change', () => {
      act(filesOfInput($(id)));
      $(id).value = '';
    });
  }

  $('plan').append(...Object.entries(PLANS).map(([key, { name }]) => new Option(name, key)), new Option(t('My own number of days'), 'custom'));
  $('plan').addEventListener('change', () => {
    const plan = $('plan').value;
    const { name, ...days } = PLANS[plan] ?? {};
    changePlan({ plan, ...days });
  });
  for (const [id, key] of [['planSound', 'sound'], ['planNames', 'names'], ['planAll', 'all']]) {
    $(id).addEventListener('change', () => {
      const least = key === 'all' ? 1 : 0;
      const value = $(id).value === '' ? '' : String(Math.min(3650, Math.max(least, Math.round($(id).value) || least)));
      changePlan({ plan: 'custom', [key]: value });
    });
  }
  $('planOthers').addEventListener('change', () => archive.setOptions({ others: $('planOthers').value }));
  $('planGuess').addEventListener('change', () => archive.setOptions({ guess: $('planGuess').checked }));
  $('planFiles').addEventListener('change', () => archive.setOptions({ files: $('planFiles').checked }));
  $('autoLabels').addEventListener('change', () => archive.setOptions({ labels: $('autoLabels').checked }));
  $('signer').addEventListener('change', () => archive.setOptions({ signer: $('signer').value.trim() }));
  $('categoryAdd').addEventListener('click', () => {
    const names = new Set(options.categories.map(({ name }) => name));
    let name = t('New category');
    for (let i = 2; names.has(name); i++) name = t`New category ${i}`;
    archive.setOptions({ categories: [...options.categories, { name, words: '' }] }).then(() => {
      showCategories();
      $('categories').lastElementChild.querySelector('input').select();
    });
  });
  $('askKeep').addEventListener('click', async () => {
    const kept = await navigator.storage.persist().catch(() => false);
    await showOptions();
    if (!kept) $('storageState').textContent += t(' It refused just now. It often agrees after you have used Thoth more, or installed it as an app.');
  });
}

// With `last`, the next meeting of the same series.
export async function prepareMeeting(last) {
  if (app.isRunning()) {
    app.showError(t('Thoth is still working on another meeting. Wait until it is done, or stop it first.'));
    return;
  }
  const id = crypto.randomUUID();
  await meetings.save({ id, source: english('Planned meeting'), date: '', duration: 0, segments: [] }, {
    when: Date.now(),
    ...(last && { title: meetings.titleOf(last), follows: last.id, category: last.category, categoryBy: last.categoryBy, tags: last.tags?.filter(({ auto }) => !auto), planned: last.planned }),
  });
  if (await app.open(id)) app.rename();
}

export function openLibrary(id) {
  if (id) chosen = id;
  showLibrary();
  if (!$('library').hidden) showInfo();
}

export function refreshLibrary(ids) {
  showLibrary();
  if (!$('library').hidden && (!chosen || ids.includes(chosen))) showInfo();
}
