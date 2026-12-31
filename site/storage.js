// The Storage settings: where Thoth keeps its data, what takes up space, removing it, and bringing back a whole folder.
import * as archive from './archive.js';
import { $, element, megabytes } from './dom.js';
import { canPick, showWhere } from './folder.js';
import { chooseHome, door, leaveHome, offerHome } from './home-door.js';
import { HOME } from './edition.js';
import { folderOf, home, openShelves } from './home.js';
import { takeSettings } from './home-settings.js';
import { t } from './i18n.js';
import * as meetings from './meetings.js';
import { MODELS } from './models.js';
import { copyOut } from './moving.js';
import { listCopies, keysIn } from './copies.js';
import { holdsMeetings } from './package.js';
import { databaseBytes, isOpenElsewhere, loadChoice, saveChoice, unreadable } from './recordings.js';
import * as store from './store.js';
import { openWith, setUpVault, showVault } from './vault-door.js';
import { HANDHELD, MOBILE } from './device.js';

let app; // What this needs from the rest: ask, showError, isRunning, isOpen, removeModel, removeAudio, readFiles

const count = (number) => (number === 1 ? t('1 meeting') : t`${number} meetings`);
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

// What is stored: { recordings, documents, texts, models, page }, in bytes, and with a folder, what is still in the browser
async function measure() {
  const inBrowser = await databaseBytes();
  const inFolder = await home()?.sizes();
  const of = (shelf) => (inFolder?.[shelf] ?? 0) + inBrowser[shelf];
  const models = await store.modelsInStorage();
  return { recordings: of('recordings'), documents: of('documents'), texts: of('texts') + of('meetings'), models, page: await store.appBytes() };
}
const total = ({ recordings, documents, texts, models }) => recordings + documents + texts + sum(Object.values(models).map(({ bytes }) => bytes));

// Meetings of which the audio can go: with a transcript, not marked Keep, and not on screen
const withAudio = () => meetings.all().filter((meeting) => meeting.recording && meeting.words && !meeting.keep && !app.isOpen(meeting.id));
const withFiles = () => meetings.all().filter((meeting) => meetings.hasFiles(meeting) && !meeting.keep && !app.isOpen(meeting.id));
const inArchive = (list) => (list.some(({ saved }) => saved) ? t(' Copies in your folder follow, so it is removed there as well.') : '');
const lost = (list) => {
  const alone = list.filter((meeting) => !meetings.hasCopy(meeting)).length;
  return alone ? t` No copy outside Thoth was saved of ${count(alone)}.` : '';
};

async function removeDocuments() {
  const list = withFiles();
  if (!(await app.ask({
    title: t`Remove the documents and photos of ${count(list.length)}?`,
    text: t('The transcripts and summaries stay. This can’t be undone.') + lost(list) + inArchive(list),
    small: t('Meetings marked “Keep”, and the one that is open, are left alone.'),
    yes: t('Remove'),
  }))) return;
  for (const { id } of list) {
    for (const file of await meetings.documentsOf(id)) await meetings.removeDocument(file.id);
    await meetings.countDocuments(id);
  }
  await meetings.log(t`Documents and photos removed by hand from ${count(list.length)}`);
}

async function removeSound() {
  const list = withAudio();
  if (!(await app.ask({
    title: t`Remove the audio of ${count(list.length)}?`,
    text: t('The transcripts stay. You can’t listen to these meetings or transcribe them again after this, and it can’t be undone.') + lost(list) + inArchive(list),
    small: t('Recordings without a transcript, meetings marked “Keep”, and the one that is open, are left alone.'),
    yes: t('Remove audio'),
  }))) return;
  for (const { id } of list) await meetings.removeSound(id);
  await meetings.log(t`Audio removed by hand from ${count(list.length)}`);
}

async function removeAll() {
  if (await isOpenElsewhere()) throw new Error(t('Thoth is also open in another tab or window. Close that one first.'));
  if (!(await app.ask({
    title: t('Remove everything from this browser?'),
    text: t`All of Thoth goes: ${count(meetings.all().length)}, the models, your settings and word list, and the key for signing. This can’t be undone.` + lost(meetings.all().filter((meeting) => meetings.kindOf(meeting) !== 'planned')),
    small: t('Files that you saved outside Thoth stay where they are.'),
    yes: t('Remove everything'),
  }))) return;
  await store.wipe();
  location.reload();
}

// Runs what a button does, and shows the result.
const act = (job) => async () => {
  app.showError();
  $('storageNote').hidden = true;
  try {
    await job();
  } catch (error) {
    $('storageNote').textContent = t`That did not work: ${error.message}`;
    $('storageNote').hidden = false;
  }
  await showStorage();
};

let turn = 0;
export async function showStorage() {
  const mine = ++turn;
  const isHome = Boolean(home());
  const picked = door.picked?.name;
  $('homePlace').textContent = isHome ? [...new Set([picked, home().name])].join(' › ') : door.away ? picked : t('The storage of this browser, on this computer');
  $('homeWhere').hidden = !isHome && !door.away;
  $('homeState').textContent = isHome
    ? t('Everything is in that folder: meetings, audio, documents, models and settings. This browser keeps only the page itself, a copy of the settings, the key for signing, and which folder you chose.')
    : door.away
      ? t('This folder is not open now. Load this page again to open it.')
      : t('Everything is in this browser only. It is gone when the browser’s data is cleared, and it can grow to gigabytes.')
        + (canPick() ? '' : t(' Only Edge and Chrome can keep it in a folder you choose.'));
  showVault(app.isRunning());
  $('homeHow').textContent = t`You choose a folder. Thoth creates a sub-folder there, called “${HOME}”, and moves its data into it: the meetings, their audio and documents, the models and the settings. They stay when the browser’s data is cleared. The browser can ask your permission again when you open Thoth.`;
  $('homeUse').hidden = $('homeHow').hidden = isHome || door.away || !canPick() || HANDHELD;
  $('homeLeave').hidden = !isHome;
  $('restoreSetting').hidden = canPick();
  $('browserSetting').hidden = isHome;
  $('wipe').hidden = isHome || door.away;
  const facts = await measure();
  if (mine !== turn) return;
  const row = (text, bytes, job, about) => {
    const line = element('li', '', { className: 'row' });
    line.append(element('span', text, { className: 'grow' }), element('span', bytes > 0 && bytes < 5e5 ? t('under 1 MB') : megabytes(bytes), { className: 'size' }));
    if (job) line.append(element('button', t('Remove'), { type: 'button', onclick: act(job), ariaLabel: about ?? t`Remove: ${text}`, disabled: app.isRunning() }));
    return line;
  };
  const all = meetings.all();
  const audio = all.filter(({ recording }) => recording).length;
  $('storageList').replaceChildren(...[
    facts.recordings && row(t`Audio of ${count(audio)}`, facts.recordings, !MOBILE && withAudio().length && removeSound),
    facts.documents && row(t('Documents and photos'), facts.documents, !MOBILE && withFiles().length && removeDocuments),
    all.length && row(t`Transcripts, summaries and notes of ${count(all.length)}`, facts.texts),
    ...Object.entries(facts.models).filter(([, { bytes }]) => bytes).map(([key, { bytes, complete }]) =>
      row(`${MODELS[key].name}${complete ? '' : t(', incomplete')}`, bytes, () => app.removeModel(key), t`Remove ${MODELS[key].name}`)),
    row(t('The page itself, for use without a connection'), facts.page),
    row(t('Total'), total(facts) + facts.page),
  ].filter(Boolean));
  for (const id of ['homeUse', 'homeLeave', 'wipe', 'restoreOpen']) $(id).disabled = app.isRunning();
}

// While everything is only in the browser, the side panel says so.
export function showPlace() {
  const isAlone = !home() && !door.away && !HANDHELD;
  $('browserOnly').hidden = !isAlone;
  $('browserOnly').textContent = canPick() ? t('Kept in this browser only. Choose a folder…') : t('Kept in this browser only');
}

// Offers a folder, once. Not again after an answer, because the side panel and the settings also have it.
export async function offerPlace() {
  if (home() || door.away || HANDHELD || (await loadChoice('placeAsked').catch(() => true))) return;
  const wants = await offerHome(canPick());
  if (wants) {
    const facts = await measure();
    await act(() => useFolder(facts, !meetings.all().length))();
    if (!$('storageNote').hidden) app.openStorage(); // Something went wrong, and it says what.
  }
  await saveChoice('placeAsked', true);
}
const useFolder = (facts, isFirst) =>
  chooseHome(app.ask, total(facts) ? t`Thoth moves ${count(meetings.all().length)}, the documents, the models and the settings there, ${megabytes(total(facts))} together, and removes them from this browser.` : t('From now on, Thoth keeps your meetings, their audio and documents, the models and the settings there.'), isFirst);

// Whole folders

// Folders below this one that Thoth made to keep everything in.
async function* dataIn(folder) {
  if (folder.children.has('settings.json') && folder.children.has('meetings')) yield openShelves(folder);
  else for (const child of folder.children.values()) if (child.kind === 'directory') yield* dataIn(child);
}
// Files with meetings, and folders of a meeting that Thoth made as a copy: [{ folder, list }]
async function copiesIn(folder) {
  const list = await listCopies(folder);
  const names = new Set(list.map(({ name }) => name));
  const found = list.length ? [{ folder, list }] : [];
  for (const [name, child] of folder.children) if (child.kind === 'directory' && !names.has(name)) found.push(...(await copiesIn(child)));
  return found;
}

async function restore(files) {
  const top = folderOf(files);
  const isEmpty = meetings.all().length === 0;
  const found = [];
  for await (const shelves of dataIn(top)) found.push(shelves);
  const loose = [];
  const keys = [];
  for (const { folder, list } of await copiesIn(top)) {
    keys.push(...(await keysIn(folder)));
    for (const file of list) if (file.open || !/\.zip$/i.test(file.name) || (await holdsMeetings(file))) loose.push(file);
  }
  if (!found.length && !loose.length) throw new Error(t('there are no meetings from Thoth in that folder'));
  let settings;
  for (const shelves of found) {
    const some = (await shelves.list('meetings')).length;
    if (!(await app.ask({
      title: t`Add ${count(some)} from this folder?`,
      text: isEmpty ? t('They are copied to this browser, together with your settings.') : t('They are copied to this browser. Of a meeting that is already here, the newest version stays.'),
      small: t('The files in the folder don’t change.'),
      yes: t('Add'),
    }))) continue;
    if (!(await openWith(await shelves.sample(), [await shelves.readKeys()].filter(Boolean), HOME))) continue;
    await copyOut(shelves);
    if (isEmpty) settings ??= await shelves.readSettings();
  }
  await meetings.readAgain();
  for (const file of loose) if (!(await openWith(file.facts ?? file, keys, file.name))) return;
  if (loose.length) {
    $('settingsDialog').close();
    await app.readFiles(loose, async (id, { meeting: { changed: at } }) => {
      const { changed } = meetings.get(id);
      await meetings.update(id, { copied: at, changed });
    });
  }
  if (settings) {
    await takeSettings(settings);
    location.reload();
  }
}

export function setUpStorage(needs) {
  app = needs;
  setUpVault(needs, act);
  $('browserOnly').addEventListener('click', needs.openStorage);
  $('homeUse').addEventListener('click', act(async () => useFolder(await measure())));
  $('homeWhere').addEventListener('click', act(() => showWhere(door.picked)));
  $('homeLeave').addEventListener('click', act(async () => leaveHome(app.ask, total(await measure()))));
  $('wipe').addEventListener('click', act(removeAll));
  $('restoreOpen').addEventListener('click', () => $('restoreFolder').click());
  $('restoreFolder').addEventListener('change', () => {
    const files = [...$('restoreFolder').files];
    $('restoreFolder').value = '';
    if (files.length) act(() => restore(files))();
  });
}

// Files in the folder for everything that Thoth can't read. They stay there.
export function tellDamaged() {
  const { damaged = [] } = home() ?? {};
  if (unreadable.size) app.showError(t`Thoth can’t open ${unreadable.size} encrypted items in this browser, and leaves them as they are. They are damaged, or belong to another password.`);
  if (damaged.length) app.showError(t`Thoth can’t read these files in “${door.picked.name}”, and leaves them as they are: ${damaged.slice(0, 5).join(', ')}${damaged.length > 5 ? '…' : ''}. A program that synchronises the folder may have made a second copy, or not finished yet.`);
}
