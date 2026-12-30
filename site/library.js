// The recordings manager: a list of all meetings, with everything about the chosen one next to it. For computers only.
import * as archive from './archive.js';
import { options } from './archive.js';
import { guessKind, kindsFor, LARGEST, opensAs, readText } from './documents.js';
import { $, download, element, icon, megabytes } from './dom.js';
import { shortTime } from './format.js';
import * as meetings from './meetings.js';
import { pointsFor, showPoints } from './open-points.js';
import { isPicture, placeInMeeting, readPhoto } from './photos.js';
import { PLANS } from './privacy.js';
import { noteTaken } from './receipt.js';
import { ownPem, codeOf } from './seal.js';

let app; // What this needs of the rest of Thoth; see the call in app.js
let chosen; // The id of the meeting in the details
const marked = new Set(); // The ids with a tick
let found; // What the search gave: a Map from id to a passage. Undefined without a search
let searching = 0;
let shown = []; // The meetings in the list, in order

const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const moment = (time) => `${day.format(time)}, ${clock.format(time)}`;
const several = (count, one, more = `${one}s`) => (count === 1 ? `1 ${one}` : `${count} ${more}`);
const colourOf = (category) => {
  const place = options.categories.findIndex(({ name }) => name === category);
  return place < 0 ? '' : String(place % 8);
};

function categoryLabel(meeting) {
  const label = element('span', meeting.category, { className: 'category' });
  label.dataset.colour = colourOf(meeting.category);
  return label;
}
const tagLabel = ({ name, auto }) => element('span', name, { className: auto ? 'tag auto' : 'tag', title: auto ? 'Tagged by Thoth' : '' });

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
function fillSelect(select, first, names) {
  const { value } = select;
  select.replaceChildren(new Option(first, ''), ...names.map((name) => new Option(name, name)));
  select.value = names.includes(value) ? value : '';
}

export function showLibrary() {
  if ($('library').hidden) return;
  const all = meetings.all();
  for (const id of [...marked]) if (!meetings.get(id)) marked.delete(id);
  if (!meetings.get(chosen)) chosen = undefined;
  const categories = [...new Set([...options.categories.map(({ name }) => name), ...all.map(({ category }) => category).filter(Boolean)])];
  fillSelect($('byCategory'), 'All categories', categories);
  const tags = [...new Set(all.flatMap((meeting) => (meeting.tags ?? []).map(({ name }) => name)))].sort((a, b) => a.localeCompare(b));
  fillSelect($('byTag'), 'All tags', tags);
  $('knownTags').replaceChildren(...tags.map((name) => new Option(name)));
  fillSelect($('markedCategory'), 'Set category', categories);

  const inCategory = $('byCategory').value;
  const withTag = $('byTag').value;
  shown = all
    .filter((meeting) => (!inCategory || meeting.category === inCategory) && (!withTag || meeting.tags?.some(({ name }) => name === withTag)))
    .filter((meeting) => FILTERS[$('byState').value](meeting) && (!found || found.has(meeting.id)))
    .sort(ORDERS[$('order').value]);
  const seconds = all.reduce((sum, meeting) => sum + (meeting.duration ?? 0), 0);
  const bytes = all.reduce((sum, meeting) => sum + (meeting.bytes ?? 0), 0);
  $('libraryFacts').textContent = all.length
    ? [several(all.length, 'meeting'), `${(seconds / 3600).toFixed(1)} hours`, `${megabytes(bytes)} of audio`, 'only in this browser'].join(' · ')
    : 'Everything here is kept in this browser only.';
  const alone = archive.withoutCopy();
  $('copyNote').hidden = alone.length === 0;
  $('copyNoteText').textContent = `${alone.length === 1 ? '1 meeting exists' : `${alone.length} meetings exist`} only in this browser, or changed since the last copy. Clearing the browser’s data would delete ${alone.length === 1 ? 'it' : 'them'}.`;
  const byDate = ['newest', 'oldest'].includes($('order').value);
  let last;
  $('meetings').replaceChildren(...shown.flatMap((meeting) => {
    const heading = byDate && month.format(meetings.timeOf(meeting));
    const isNew = heading && heading !== last;
    last = heading;
    return [...(isNew ? [element('li', heading, { className: 'month' })] : []), rowOf(meeting)];
  }));
  $('noMeetings').hidden = shown.length > 0;
  $('noMeetings').textContent = all.length ? 'No meeting fits these filters.' : 'No meetings yet. Record one, prepare one with its agenda, or add the file you saved on your phone. Did you have an archive folder? Choose it again in Settings, under “Save automatically”.';
  showMarked();
}

function rowOf(meeting) {
  const { id } = meeting;
  const row = element('li', '');
  const tick = element('input', '', { type: 'checkbox', checked: marked.has(id), ariaLabel: `Select ${meetings.titleOf(meeting)}` });
  tick.onchange = () => {
    if (tick.checked) marked.add(id);
    else marked.delete(id);
    showMarked();
  };
  const open = element('button', '', { type: 'button', className: 'meeting' });
  if (id === chosen) open.setAttribute('aria-current', 'true');
  const kind = meetings.kindOf(meeting);
  const next = archive.nextCleanup(meeting);
  const facts = [
    moment(meetings.timeOf(meeting)),
    kind !== 'planned' && shortTime(meeting.duration ?? 0),
    meeting.people?.length && meeting.people.slice(0, 4).join(', ') + (meeting.people.length > 4 ? '…' : ''),
    meeting.documents?.length && several(meeting.documents.length, 'document'),
    meeting.photos?.length && several(meeting.photos.length, 'photo'),
  ];
  const states = [
    kind === 'planned' && 'Planned',
    kind === 'recording' && 'Not transcribed',
    kind === 'transcript' && !meeting.recording && 'No audio',
    meeting.summarised && 'Summary',
    meeting.anonymised && 'Without names',
    meeting.keep && 'Kept',
    next && next.at - Date.now() < 7 * 86400000 && { sound: 'Audio goes soon', names: 'Names go soon', all: 'Removed soon' }[next.what],
  ].filter(Boolean);
  const title = element('span', '', { className: 'line' });
  title.append(element('strong', meetings.titleOf(meeting)), ...(meeting.category ? [categoryLabel(meeting)] : []));
  open.append(title, element('span', facts.filter(Boolean).join(' · '), { className: 'muted' }));
  const passage = found?.get(id);
  if (passage) open.append(element('span', `${shortTime(passage.start)} ${passage.text}`, { className: 'passage' }));
  const labels = element('span', '', { className: 'line labels' });
  labels.append(...states.map((text) => element('span', text, { className: 'state' })), ...(meeting.tags ?? []).map(tagLabel));
  if (labels.children.length) open.append(labels);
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
  showDetails();
}

function showMarked() {
  $('marked').hidden = marked.size === 0;
  $('markedCount').textContent = `${marked.size} selected`;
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

export async function showDetails() {
  const box = $('details');
  const id = chosen;
  const meeting = meetings.get(id);
  $('library').classList.toggle('chosen', Boolean(meeting));
  if (!meeting) {
    box.replaceChildren(element('p', 'Choose a meeting to see its details.', { className: 'muted' }));
    return;
  }
  const files = await meetings.documentsOf(id).catch(() => []);
  if (id !== chosen || !meetings.get(id)) return;
  const { scrollTop } = box;
  const kind = meetings.kindOf(meeting);
  const change = (changes) => meetings.update(id, changes);

  const title = element('input', '', { value: meeting.title ?? '', placeholder: meetings.titleOf(meeting), maxLength: 200, autocomplete: 'off' });
  title.onchange = () => change({ title: title.value.trim() || undefined, titleBy: undefined });
  // Thoth knows when it made a recording itself, so only the date of a plan or of an opened file can be filled in.
  let when;
  if (meeting.at) {
    when = element('div', 'Recorded ', { className: 'field' });
    when.append(element('span', moment(meeting.at), { className: 'fixed' }));
  } else {
    const input = element('input', '', { type: 'datetime-local', value: local(meetings.timeOf(meeting)) });
    input.onchange = () => input.value && change({ when: new Date(input.value).getTime() });
    when = field(kind === 'planned' ? 'When is the meeting?' : 'When was this recorded?', input);
  }
  const category = element('select', '');
  const names = [...new Set([...options.categories.map(({ name }) => name), meeting.category].filter(Boolean))];
  category.append(new Option('None', ''), ...names.map((name) => new Option(name, name)));
  category.value = meeting.category ?? '';
  category.onchange = () => change({ category: category.value || undefined, categoryBy: 'user' });
  const pair = element('div', '', { className: 'pair' });
  pair.append(when, field(meeting.category && meeting.categoryBy !== 'user' ? 'Category (chosen by Thoth)' : 'Category', category));

  const main = element('div', '', { className: 'row' });
  if (kind === 'planned') main.append(button('Record this meeting', () => app.record(id), 'mic', { className: 'primary' }));
  else main.append(button('Open', () => app.open(id), 'play', { className: 'primary' }));
  if (kind === 'transcript') main.append(button('Summarise', () => app.open(id, 'summary')));
  if (meeting.recording) main.append(button(kind === 'transcript' ? 'Transcribe again' : 'Transcribe', () => app.transcribe(id)));
  if (kind !== 'planned') main.append(button('Save as file', () => exportMeetings([id]), 'down'));

  const notes = element('textarea', '', { rows: 3, value: meeting.notes ?? '', maxLength: 20000 });
  notes.onchange = () => change({ notes: notes.value.trim() || undefined });

  const keep = element('label', '', { className: 'check' });
  const keepBox = element('input', '', { type: 'checkbox', className: 'switch', checked: Boolean(meeting.keep) });
  keepBox.onchange = () => change({ keep: keepBox.checked || undefined }).then(showDetails);
  keep.append(keepBox, 'Keep: never clean this meeting up automatically');
  const next = archive.nextCleanup(meeting);
  const plan = next
    ? `${{ sound: 'The audio is removed', names: 'The names, audio, documents and photos are removed', all: 'This meeting is removed' }[next.what]} ${next.at <= Date.now() ? 'once this meeting is closed' : `on ${day.format(next.at)}`}.`
    : options.plan === 'off' ? 'Automatic clean-up is off. You can turn it on in the settings.' : 'Nothing is planned to be removed.';

  const danger = element('div', '', { className: 'row' });
  if (kind === 'transcript' && !meeting.anonymised) danger.append(button('Remove names', () => askNames(id)));
  if (kind === 'transcript' && meeting.recording) danger.append(button('Remove audio', () => removeSound([id])));
  danger.append(button('Delete', () => removeMeetings([id]), 'bin'));

  const open = pointsFor(meeting);
  const points = element('ul', '', { className: 'points' });
  showPoints(points, meeting, open);

  box.replaceChildren(
    field('Title', title), pair, main, tagsOf(meeting),
    ...(open.length ? [part('Parked in earlier meetings', [points])] : []),
    part('Documents and photos', documentList(meeting, files)),
    field('Notes', notes),
    ...(meeting.recording || meeting.origin ? [part('Authenticity', authenticity(meeting))] : []),
    part('Privacy', [keep, element('p', plan, { className: 'muted' }), danger]),
  );
  box.scrollTop = scrollTop;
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
    label.append(button('', () => set(tags.filter((other) => other !== tag)), 'close', { ariaLabel: `Remove the tag ${tag.name}` }));
    box.append(label);
  }
  const input = element('input', '', { placeholder: 'Add a tag', maxLength: 40, ariaLabel: 'Add a tag', autocomplete: 'off' });
  input.setAttribute('list', 'knownTags');
  input.onchange = async () => {
    const names = input.value.split(',').map((name) => name.trim()).filter(Boolean);
    if (!names.length) return;
    await set([...tags.filter(({ name }) => !names.includes(name)), ...names.map((name) => ({ name }))]);
    $('details').querySelector('.tags input')?.focus();
  };
  box.append(input);
  if (meeting.words) box.append(button('Suggest again', () => archive.label(id).then(showDetails), undefined, { className: 'quiet', title: 'Choose the category and the tags again. What you filled in yourself stays.' }));
  return box;
}

// Documents

// `at` is the moment in the recording that photos belong to. Without it, a photo that was taken during the recording gets
// the time from the camera.
export async function attach(id, list, at) {
  for (const file of list) {
    if (file.size > LARGEST) {
      app.showError(`“${file.name}” is too large to add. The limit is ${megabytes(LARGEST)}.`);
      continue;
    }
    const photo = isPicture(file) && (await readPhoto(file));
    if (photo) {
      const { name, blob, taken } = photo;
      await meetings.putDocument({ id: crypto.randomUUID(), meeting: id, name, kind: 'photo', use: false, added: Date.now(), blob, at: at ?? placeInMeeting(taken, meetings.get(id)) });
      continue;
    }
    if (isPicture(file)) app.showError(`This browser can’t show “${file.name}”, so it is added as a document. As JPEG or PNG it would be shown in the transcript.`);
    const kind = guessKind(file.name);
    // Copied, because a file that is moved or changed afterwards could no longer be read.
    const blob = new Blob([await file.arrayBuffer()], { type: opensAs(file.name) ?? 'application/octet-stream' });
    const text = await readText(blob, file.name);
    await meetings.putDocument({ id: crypto.randomUUID(), meeting: id, name: file.name, kind, use: kind !== 'document', added: Date.now(), text, blob });
  }
  await app.documentsChanged(id);
  await showDetails();
}

function documentList(meeting, files) {
  const list = element('ul', '', { className: 'documents' });
  for (const file of files) {
    const item = element('li', '');
    const type = opensAs(file.name);
    const open = element('button', file.name, { type: 'button', className: 'quiet', title: type ? 'Open in a new tab' : 'Save a copy to open it in another program' });
    open.onclick = () => {
      if (!type) {
        download(file.blob, file.name);
        return;
      }
      const url = URL.createObjectURL(new Blob([file.blob], { type }));
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 600000);
    };
    const kind = element('select', '', { ariaLabel: `What ${file.name} is` });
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
    }, 'bin', { className: 'quiet', ariaLabel: `Remove ${file.name}` });
    item.append(open, kind, remove);
    if (file.kind === 'photo') item.append(element('span', 'Shown in the transcript and the minutes. Summary models can’t see it.', { className: 'muted' }));
    else if (!file.text) item.append(element('span', 'Kept with the meeting. Thoth can’t read its text for a summary.', { className: 'muted' }));
    list.append(item);
  }
  const input = element('input', '', { type: 'file', multiple: true, hidden: true });
  input.onchange = () => attach(meeting.id, [...input.files]);
  const hint = files.length ? [] : [element('p', 'Add the agenda, a template for the notes, or what is discussed. You can also drop files here. A summary can use the text of Word, PowerPoint, OpenDocument and text files. Photos are shown in the transcript.', { className: 'muted' })];
  return [...(files.length ? [list] : []), ...hint, button('Add files', () => input.click(), 'file'), input];
}

// Authenticity

const STATES = {
  same: ({ who, by, at, code }) => `Unchanged since it was signed${at ? ` on ${moment(at)}` : ''}, ${who ? `by ${who}` : `by a Thoth you have not confirmed${by ? `, which calls itself “${by}”` : ''}`}. Key ${code}.`,
  changed: ({ files }) => `Changed after it was signed: ${files.join(', ')}. Don’t rely on it as evidence.`,
  unsigned: () => 'Not signed, so Thoth can’t tell whether it was changed.',
};
const describe = (check) => STATES[check.state](check);

function authenticity(meeting) {
  const result = element('p', '', { className: 'muted', role: 'status' });
  const { origin, seal } = meeting;
  if (origin) result.textContent = `Added from a file. That file: ${describe(origin)}`;
  else result.textContent = seal ? 'Signed as soon as the recording ended. You can check that it is still the same.' : 'This recording is not signed, because it was made with an earlier version, or this browser could not keep a key.';
  const row = element('div', '', { className: 'row' });
  if (seal && meeting.recording) {
    const check = button('Check the recording', async () => {
      check.disabled = true;
      result.textContent = 'Checking…';
      result.textContent = describe(await archive.checkRecording(meeting.id));
      check.disabled = false;
    });
    row.append(check);
  }
  if (seal) {
    const copy = button('Copy proof', async () => {
      try {
        await navigator.clipboard.writeText(archive.proofText(meeting));
        result.textContent = 'Copied: the date and the unique code of this recording, and nothing that was said. Send it to the people in the meeting today, and they can confirm later that this recording existed then.';
      } catch {
        app.showError('The browser did not allow copying.');
      }
    });
    row.append(copy);
  }
  return [result, ...(row.children.length ? [row] : [])];
}

// Removing

const isInUse = (ids) => {
  const used = ids.some((id) => app.isBusyWith(id));
  if (used) app.showError('Thoth is still working on one of these meetings. Wait until it is done, or stop it first.');
  return used;
};
const quoted = (ids) => (ids.length === 1 ? `“${meetings.titleOf(meetings.get(ids[0]))}”` : `${ids.length} meetings`);
const SAVED = 'Files that you saved outside Thoth stay where they are.';

async function removeMeetings(ids) {
  if (isInUse(ids)) return;
  if (!(await app.ask({ title: `Delete ${quoted(ids)}?`, text: 'The recording, the transcript, the summary, the notes, the documents and the photos are removed from this browser. This can’t be undone.', small: SAVED, yes: 'Delete' }))) return;
  await meetings.remove(ids);
  await meetings.log(`Deleted by hand: ${several(ids.length, 'meeting')}`);
}

async function removeSound(ids) {
  const some = ids.filter((id) => meetings.get(id).recording && meetings.get(id).words);
  if (!some.length || isInUse(some)) return;
  if (!(await app.ask({ title: `Remove the audio of ${quoted(some)}?`, text: 'The transcript stays. You can’t listen to the meeting or transcribe it again after this, and it can’t be undone.', small: SAVED, yes: 'Remove audio' }))) return;
  for (const id of some) await meetings.removeSound(id);
  await meetings.log(`Audio removed by hand from ${several(some.length, 'meeting')}`);
  showDetails();
}

async function askNames(id) {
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
    await meetings.log('Names removed by hand from 1 meeting');
    showDetails();
  };
}

// Files with whole meetings. This part is also there on a phone.

const ONE_FILE = 3.5e9; // Bytes of audio in one copy. A ZIP can hold 4 GB.

// Saves what has no copy yet, the oldest first, and no more than fits in one file.
function copyAll() {
  const list = archive.withoutCopy().reverse();
  let bytes = 0;
  const fits = list.filter((meeting, i) => (bytes += meeting.bytes ?? 0) <= ONE_FILE || i === 0);
  exportMeetings(fits.map(({ id }) => id));
  if (fits.length < list.length) $('exportText').textContent += ` This is the first part: one file can hold 4 GB. ${list.length - fits.length} more follow after it.`;
}

export function exportMeetings(ids) {
  const some = ids.filter((id) => meetings.get(id) && meetings.kindOf(meetings.get(id)) !== 'planned');
  if (!some.length) return;
  const bytes = some.reduce((sum, id) => sum + (meetings.get(id).bytes ?? 0), 0);
  const share = app.mobile && navigator.canShare?.({ files: [new File(['x'], 'x.zip', { type: 'application/zip' })] });
  $('exportTitle').textContent = app.mobile ? 'Send meetings to a computer' : `Save ${quoted(some)} as a file`;
  $('exportText').textContent = app.mobile
    ? `Thoth puts ${quoted(some)} in one file. On the computer, open Recordings and choose “Add from file”.`
    : 'One ZIP file with the transcript, the summary, the audio, the documents and the photos, all signed. Any computer can open it, and any Thoth can add it to its recordings.';
  $('exportSound').parentElement.hidden = !bytes;
  $('exportSoundText').textContent = `With the audio (${megabytes(bytes)})`;
  $('exportWay').hidden = !app.mobile;
  $('exportPassword').value = $('exportAgain').value = '';
  $('exportStatus').textContent = '';
  $('exportStart').textContent = 'Make the file';
  $('exportStart').disabled = false;
  let ready;
  const reset = () => {
    ready = undefined;
    $('exportStart').textContent = 'Make the file';
  };
  for (const id of ['exportSound', 'exportDocuments', 'exportPassword', 'exportAgain']) $(id).onchange = reset;
  $('exportStart').onclick = async () => {
    if (ready) { // A phone only shares right after a tap, and making the file can take longer than that.
      if (share && !/\.thoth$/.test(ready.name)) await navigator.share({ files: [new File([ready.blob], ready.name, { type: 'application/zip' })] }).catch(() => {});
      else download(ready.blob, ready.name);
      return;
    }
    const password = $('exportPassword').value;
    if (password && password.length < 10) $('exportStatus').textContent = 'Use a password of at least 10 characters. A few random words are easy to type.';
    else if (password !== $('exportAgain').value) $('exportStatus').textContent = 'The two passwords are not the same.';
    else {
      $('exportStart').disabled = true;
      $('exportStatus').textContent = 'Making the file…';
      try {
        const before = some.map((id) => meetings.get(id)).filter(Boolean);
        const whole = $('exportSound').checked && $('exportDocuments').checked;
        const made = await archive.pack(some, { sound: $('exportSound').checked, documents: $('exportDocuments').checked, password });
        if (app.mobile) {
          ready = made;
          $('exportStart').textContent = share && !password ? 'Share the file' : 'Save the file';
          $('exportStatus').textContent = `Ready: ${megabytes(made.blob.size)}.`;
        } else {
          download(made.blob, made.name);
          $('exportDialog').close();
          for (const { id } of before) await noteTaken(id, 'Saved as a file');
          if (whole) await archive.markCopied(before);
        }
      } catch (error) {
        $('exportStatus').textContent = `The file could not be made: ${error.message}`;
      }
      $('exportStart').disabled = false;
    }
  };
  $('exportDialog').showModal();
}

const askPassword = (name) => (wrong) => {
  $('passwordText').textContent = wrong ? `That password doesn’t open “${name}”, or the file is damaged. Try again.` : `“${name}” is protected with a password.`;
  $('password').value = '';
  $('passwordDialog').returnValue = '';
  $('passwordDialog').showModal();
  $('password').focus();
  return new Promise((resolve) => {
    $('passwordDialog').onclose = () => resolve($('passwordDialog').returnValue === 'yes' ? $('password').value : undefined);
  });
};

// `onRead` gets the id of every meeting that is here afterwards, and what was read.
export async function importFiles(list, onRead = async () => {}) {
  const items = [];
  for (const [i, file] of list.entries()) {
    if (list.length > 1) app.note(`Reading file ${i + 1} of ${list.length}, and checking whether it was changed…`);
    try {
      const read = (await archive.readFile(file, askPassword(file.name))) ?? [];
      items.push(...read.map((item) => ({ ...item, file: file.name, alone: read.length === 1 && !/\.thoth$/i.test(file.name) })));
    } catch (error) {
      app.showError(`“${file.name}” could not be added: ${error.message}`);
    }
  }
  app.note('');
  if (!items.length) return;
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
  $('importTitle').textContent = wanted.length ? `Add ${several(wanted.length, 'meeting')}?` : 'Nothing new in this file';
  const unknown = new Map();
  $('importList').replaceChildren(...items.map(({ meeting, check, action, sound, documents }) => {
    if (check.state === 'same' && !check.who) unknown.set(check.code, check.by);
    const item = element('li', '');
    item.dataset.state = check.state;
    const facts = [moment(meetings.timeOf(meeting)), sound ? `${shortTime(meeting.duration)} of audio` : 'without audio', documents.length && several(documents.length, 'document or photo', 'documents and photos'), { new: '', newer: 'replaces the older version here', same: 'already here, skipped', double: 'also in another of these files, skipped' }[action]];
    item.append(element('strong', meetings.titleOf(meeting)), element('span', facts.filter(Boolean).join(' · '), { className: 'muted' }), element('span', describe(check), { className: 'check-result' }));
    return item;
  }));
  $('trustRow').hidden = unknown.size === 0;
  $('trust').checked = false;
  $('trustText').textContent = unknown.size === 1
    ? `I recognise this key: ${[...unknown.keys()][0]}. It is the same as under “Signing” in the settings of the Thoth that made the file.`
    : `I recognise these keys: ${[...unknown.keys()].join('; ')}.`;
  $('importYes').hidden = wanted.length === 0;
  $('importNo').textContent = wanted.length ? 'Cancel' : 'Close';
  $('importDialog').returnValue = '';
  $('importDialog').showModal();
  const yes = await new Promise((resolve) => ($('importDialog').onclose = () => resolve($('importDialog').returnValue === 'yes')));
  if ($('trust').checked) await archive.setOptions({ trusted: { ...options.trusted, ...Object.fromEntries([...unknown].map(([code, by]) => [code, by || 'a Thoth that you confirmed'])) } });
  if (!yes) return;
  let count = 0;
  try {
    for (const item of wanted) {
      if (app.isBusyWith(item.meeting.id)) continue;
      if (wanted.length > 1) app.note(`Adding meeting ${count + 1} of ${wanted.length}…`);
      await archive.add(item);
      await onRead(item.meeting.id, item);
      count++;
    }
  } catch (error) {
    app.showError(error?.name === 'QuotaExceededError' ? 'There is no room left in this browser for all of these meetings.' : `Not everything could be added: ${error.message}`);
  }
  app.note('');
  if (count) chosen = wanted[0].meeting.id;
  showLibrary();
  showDetails();
  app.cleanUp(); // Something old can already be due.
}

// Says for any file whether it is as Thoth signed it. Nothing is added.
async function checkFile(file) {
  const results = [];
  try {
    const items = /\.(zip|thoth)$/i.test(file.name) ? await archive.readFile(file, askPassword(file.name)) : undefined;
    if (/\.(zip|thoth)$/i.test(file.name) && !items) return;
    if (items) results.push(...items.map(({ meeting, check }) => [meetings.titleOf(meeting), check]));
    else {
      const match = await archive.findSound(file);
      results.push(match ? [`This is the recording of “${meetings.titleOf(match.meeting)}”`, match.check] : [file.name, undefined]);
    }
  } catch (error) {
    app.showError(`“${file.name}” could not be checked: ${error.message}`);
    return;
  }
  $('checkList').replaceChildren(...results.map(([title, check]) => {
    const item = element('li', '');
    item.dataset.state = check?.state ?? 'unsigned';
    item.append(element('strong', title), element('span', check ? describe(check) : 'This is not the same as any recording that was signed here. It can be changed, converted, or come from somewhere else.', { className: 'check-result' }));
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
  $('keyCode').textContent = await ownPem().then(codeOf).catch(() => 'not available in this window');
  showCategories();
  const kept = await navigator.storage?.persisted?.().catch(() => false);
  $('storageState').textContent = kept
    ? 'This browser has agreed not to delete the recordings by itself.'
    : `This browser can delete the recordings by itself when the disk is full${app.safari ? ', and Safari also does it after about a week in which you don’t open Thoth. In Safari, choose File > Add to Dock and use Thoth from there. It starts empty, so first save your meetings as a file here and add that file there' : ''}. Save a copy of what you can’t lose.`;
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
    const name = element('input', '', { value: category.name, maxLength: 60, ariaLabel: 'Name of the category' });
    name.onchange = async () => {
      const text = name.value.trim();
      if (!text || list.some((other) => other !== category && other.name.toLowerCase() === text.toLowerCase())) {
        name.value = category.name;
        return;
      }
      for (const meeting of meetings.all()) if (meeting.category === category.name) await meetings.update(meeting.id, { category: text });
      set(list.with(i, { ...category, name: text }));
    };
    const words = element('input', '', { value: category.words, maxLength: 1000, placeholder: 'Words that point to it, with commas', ariaLabel: `Words that point to ${category.name}` });
    words.onchange = () => set(list.with(i, { ...category, words: words.value }));
    row.append(name, words, button('', () => set(list.toSpliced(i, 1)), 'bin', { className: 'quiet', ariaLabel: `Remove the category ${category.name}` }));
    return row;
  }));
}

// A change that removes something right away is asked first.
async function changePlan(changes) {
  const before = { ...options };
  Object.assign(options, changes);
  const now = options.plan === 'off' ? '' : archive.cleanupNow();
  const agreed = !now || (await app.ask({ title: 'Clean up now?', text: `With these settings, this happens right away: ${now}. It can’t be undone.`, small: 'To keep some of these meetings, choose “Keep” in their details first.', yes: 'Clean up' }));
  Object.assign(options, before);
  if (agreed) await archive.setOptions(changes);
  if (agreed) await app.cleanUp();
  await showOptions();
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
  $('markedSound').addEventListener('click', () => removeSound([...marked]));
  $('markedDelete').addEventListener('click', () => removeMeetings([...marked]));
  $('markedCategory').addEventListener('change', async () => {
    const category = $('markedCategory').value;
    for (const id of [...marked]) await meetings.update(id, { category, categoryBy: 'user' });
    $('markedCategory').value = '';
    showDetails();
  });
  $('markedTag').addEventListener('change', async () => {
    const name = $('markedTag').value.trim();
    $('markedTag').value = '';
    if (!name) return;
    for (const id of [...marked]) await meetings.update(id, { tags: [...(meetings.get(id).tags ?? []).filter((tag) => tag.name !== name), { name }] });
    showDetails();
  });
  $('markedNone').addEventListener('click', () => {
    marked.clear();
    showLibrary();
  });
  $('copyAll').addEventListener('click', () => app.copy(copyAll));
  $('prepare').addEventListener('click', async () => {
    const id = crypto.randomUUID();
    await meetings.save({ id, source: 'Planned meeting', date: '', duration: 0, segments: [] }, { when: Date.now() });
    showLibrary();
    await choose(id);
    await showDetails();
    $('details').querySelector('input')?.focus();
  });
  const pick = (buttonId, inputId, act) => {
    $(buttonId).addEventListener('click', () => $(inputId).click());
    $(inputId).addEventListener('change', () => {
      act([...$(inputId).files]);
      $(inputId).value = '';
    });
  };
  pick('importOpen', 'importFile', importFiles);
  pick('checkOpen', 'checkFile', ([file]) => file && checkFile(file));

  $('plan').append(...Object.entries(PLANS).map(([key, { name }]) => new Option(name, key)), new Option('My own number of days', 'custom'));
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
    let name = 'New category';
    for (let i = 2; names.has(name); i++) name = `New category ${i}`;
    archive.setOptions({ categories: [...options.categories, { name, words: '' }] }).then(() => {
      showCategories();
      $('categories').lastElementChild.querySelector('input').select();
    });
  });
  $('askKeep').addEventListener('click', async () => {
    const kept = await navigator.storage.persist().catch(() => false);
    await showOptions();
    if (!kept) $('storageState').textContent += ' It refused just now. It often agrees after you have used Thoth more, or installed it as an app.';
  });
}

export function openLibrary(id) {
  if (id) chosen = id;
  showLibrary();
  showDetails();
}

// After a change that this page did not make itself in the details. Doesn't take away what the user is typing.
export function refreshLibrary(ids) {
  showLibrary();
  if (!$('library').hidden && ids.includes(chosen) && !$('details').contains(document.activeElement)) showDetails();
  else if (!chosen) showDetails();
}

export const chosenMeeting = () => chosen;
