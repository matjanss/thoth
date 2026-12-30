// The folder for everything: opening it before the rest of Thoth starts, choosing it, and leaving it again.
import { $, element, megabytes } from './dom.js';
import { HOME } from './edition.js';
import { askAccess, isAllowed, pickFolder } from './folder.js';
import { enter, home, useHome } from './home.js';
import { followSettings, matchSettings } from './home-settings.js';
import { t } from './i18n.js';
import { copyOut, countWaiting, moveIn } from './moving.js';
import { isOpenElsewhere, loadChoice, onTrouble, saveChoice } from './recordings.js';

const SOON = 400; // Milliseconds after which a move gets a window
export const door = { picked: undefined, away: false }; // The folder the user chose, and whether Thoth goes on without it now

// The window. Resolves to the key of the button that was pressed. Without buttons it stays until closeWindow().
function showWindow({ title, text, hint = '', buttons = {}, progress = false }) {
  const dialog = $('homeDialog');
  $('homeTitle').textContent = title;
  $('homeText').textContent = text;
  $('homeHint').textContent = hint;
  $('homeHint').hidden = !hint;
  $('homeProgress').hidden = !progress;
  $('homeProgress').removeAttribute('value');
  return new Promise((resolve) => {
    $('homeButtons').replaceChildren(...Object.entries(buttons).map(([key, name], i) => element('button', name, { type: 'button', className: i ? '' : 'primary', onclick: () => resolve(key) })));
    if (!dialog.open) dialog.showModal();
  });
}
const closeWindow = () => $('homeDialog').close();
$('homeDialog').addEventListener('cancel', (event) => event.preventDefault()); // Only a button closes it.

// While data moves, closing the page is safe but leaves the rest for the next time.
const stay = (event) => event.preventDefault();
async function working(title, job) {
  addEventListener('beforeunload', stay);
  showWindow({ title, text: t('Leave this window open.'), progress: true });
  try {
    return await job((bytes) => ($('homeText').textContent = t`${megabytes(bytes)} done. Leave this window open.`));
  } finally {
    removeEventListener('beforeunload', stay);
  }
}

const reload = () => {
  location.reload();
  return new Promise(() => {}); // Nothing else may start in the meantime.
};

const problem = (error) => {
  $('homeNoteText').textContent = t`Thoth can’t use the folder “${door.picked.name}” now (${error.message}). What you do is kept in this browser, and goes to the folder once that works again.`;
  $('homeNote').hidden = false;
};

// Opens the folder, once there is permission.
async function open(picked) {
  const shelves = await enter(picked);
  await shelves.list('meetings');
  useHome(shelves);
  onTrouble(problem);
  if (await matchSettings().catch((error) => problem(error))) await reload(); // The page is in the wrong language.
  followSettings(problem);
  // What could not be written there before. Another tab may be using it.
  if ((await isOpenElsewhere()) || !(await countWaiting())) return;
  const slow = setTimeout(() => showWindow({ title: t`Moving everything to “${picked.name}”…`, text: '', progress: true }), SOON);
  const errors = await moveIn((bytes) => ($('homeText').textContent = t`${megabytes(bytes)} done. Leave this window open.`));
  clearTimeout(slow);
  if ($('homeDialog').open) closeWindow();
  if (errors.length) problem(errors[0]);
}

// Call this before the rest of Thoth starts.
export async function openHome() {
  let picked = await loadChoice('home').catch(() => undefined); // Then the rest of Thoth says what is wrong.
  if (!picked) return;
  door.picked = picked;
  let allowed = await isAllowed(picked).catch(() => false);
  for (let trouble; ;) {
    if (allowed) {
      try {
        await open(picked);
        return;
      } catch (error) {
        useHome(undefined);
        trouble = error;
      }
    }
    const isGone = trouble?.name === 'NotFoundError';
    const answer = await showWindow({
      title: t`Open Thoth’s folder “${picked.name}”`,
      text: isGone
        ? t`Thoth’s data is not in “${picked.name}” any more. Was the folder moved, renamed or deleted, or is its disk not connected?`
        : trouble ? t`The folder can’t be used: ${trouble.message}` : t('Your meetings and settings are in that folder. The browser wants your permission before Thoth can open it.'),
      hint: trouble ? '' : t('If the browser offers to allow it on every visit, it won’t ask again.'),
      buttons: { open: trouble ? t('Try again') : t('Open the folder'), ...(trouble && { pick: t('Choose the folder again') }), away: t('Go on without it') },
    });
    if (answer === 'away') {
      closeWindow();
      door.away = true;
      $('homeNoteText').textContent = t`Thoth works without the folder “${picked.name}” now, so you don’t see the meetings in it. What you do goes there when you open it.`;
      $('homeNote').hidden = false;
      return;
    }
    trouble = undefined;
    try {
      const chosen = answer === 'pick' ? await pickFolder() : picked;
      if (!chosen) continue;
      allowed = await askAccess(chosen);
      if (allowed && chosen !== picked) {
        await enter(chosen); // Fails if there is nothing of Thoth in it.
        await saveChoice('home', chosen);
        door.picked = picked = chosen;
      }
    } catch (error) {
      trouble = error;
      allowed = false;
      if (answer === 'pick') {
        await showWindow({ title: t('This is another folder'), text: t`There is no data of Thoth in the folder you chose. Choose the one that has “${HOME}” in it.`, buttons: { ok: t('Close') } });
        allowed = await isAllowed(picked).catch(() => false);
      }
    }
    closeWindow();
  }
}

const closeOthers = () => t('Thoth is also open in another tab or window. Close that one first.');

// Moves everything to a folder that the user picks. Call it right after a click. `ask` is askFirst() of app.js, and
// `about` describes what there is now. Only comes back if nothing happened.
export async function chooseHome(ask, about) {
  const picked = await pickFolder();
  if (!picked) return;
  if (await isOpenElsewhere()) throw new Error(closeOthers());
  const there = await enter(picked).then((shelves) => shelves.list('meetings')).catch((error) => {
    if (error.name === 'NotFoundError') return undefined;
    throw error;
  });
  const agreed = await ask({
    title: t`Keep everything in “${picked.name}”?`,
    text: [
      about,
      there && (there.length === 1 ? t('That folder already has data of Thoth, with 1 meeting. It is put together with what is here, and the settings in the folder are used. Thoth asks before it uses the ones for cleaning up.') : t`That folder already has data of Thoth, with ${there.length} meetings. It is put together with what is here, and the settings in the folder are used. Thoth asks before it uses the ones for cleaning up.`),
    ].filter(Boolean).join(' '),
    small: t('In the folder, these are ordinary files: everyone who can open the folder can read them. If it is synchronised, for example with OneDrive or iCloud, they leave this computer.'),
    yes: t('Move everything'),
  });
  if (!agreed) return;
  const shelves = await enter(picked, true);
  await shelves.writeNote(t('This folder belongs to Thoth. It holds your meetings, their audio and documents, the models and the settings. Don’t change or rename anything in it. You can move or copy the folder as a whole while Thoth is closed.'));
  await saveChoice('home', picked);
  await saveChoice('homeAt', 0); // So that settings in the folder count.
  door.picked = picked;
  useHome(shelves);
  const errors = await working(t`Moving everything to “${picked.name}”…`, async (onProgress) => {
    try {
      await matchSettings();
    } catch (error) {
      return [error];
    }
    return moveIn(onProgress);
  });
  if (errors.length) {
    await showWindow({
      title: t('Not everything was moved'),
      text: t`${errors.length} parts are still in this browser, and keep working there. Thoth tries again the next time you open it. The first problem: ${errors[0].message}`,
      buttons: { ok: t('Go on') },
    });
  }
  await reload();
}

// Copies everything back to the browser. The files in the folder stay.
export async function leaveHome(ask, bytes) {
  if (await isOpenElsewhere()) throw new Error(closeOthers());
  const { quota, usage } = (await navigator.storage?.estimate?.().catch(() => undefined)) ?? {};
  if (quota - usage < bytes) throw new Error(t`there is not enough room in this browser: it needs ${megabytes(bytes)}`);
  if (!(await ask({
    title: t('Keep everything in this browser again?'),
    text: t`Thoth copies ${megabytes(bytes)} from “${door.picked.name}” to this browser.`,
    small: t('The files stay in the folder. Delete them yourself if you no longer need them.'),
    yes: t('Copy everything back'),
  }))) return;
  try {
    await working(t('Copying everything to this browser…'), (onProgress) => copyOut(home(), { models: true, onProgress }));
  } catch (error) {
    // What was copied goes to the folder again at the next start, because the folder is still in use.
    await showWindow({ title: t('Not everything could be copied'), text: t`Thoth keeps using the folder. The problem: ${error.message}`, buttons: { ok: t('Go on') } });
    await reload();
  }
  await saveChoice('home', undefined);
  await reload();
}
$('homeRetry').addEventListener('click', () => location.reload());
