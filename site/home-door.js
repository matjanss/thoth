// The folder for everything: opening it before the rest of Thoth starts, choosing it, and leaving it again.
import { $, megabytes } from './dom.js';
import { HOME } from './edition.js';
import { askAccess, isAllowed, pickFolder } from './folder.js';
import { enter, home, useHome } from './home.js';
import { followSettings, matchSettings } from './home-settings.js';
import { t } from './i18n.js';
import { copyOut, countUnmatchedFiles, countWaiting, matchVault, moveIn } from './moving.js';
import { isOpenElsewhere, loadChoice, onTrouble, saveChoice } from './recordings.js';
import { askKey, storedKeys, takeKeys, unlock } from './vault-door.js';
import { isOn, opens } from './vault.js';
import { closeWindow, showWindow, working } from './windows.js';

const SOON = 400; // Milliseconds after which a move gets a window
export const door = { picked: undefined, away: false }; // The folder the user chose, and whether Thoth goes on without it now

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
  await unlock(shelves);
  useHome(shelves);
  onTrouble(problem);
  if (await matchSettings().catch((error) => problem(error))) await reload(); // The page is in the wrong language.
  followSettings(problem);
  // What could not be written there before. Another tab may be using it.
  if (await isOpenElsewhere()) return;
  if (await countWaiting()) await moveWaiting(picked);
  await finishMatching(problem);
}

async function moveWaiting(picked) {
  const slow = setTimeout(() => showWindow({ title: t`Moving everything to “${picked.name}”…`, text: '', progress: true }), SOON);
  const errors = await moveIn((bytes) => ($('homeText').textContent = t`${megabytes(bytes)} done. Leave this window open.`));
  clearTimeout(slow);
  if ($('homeDialog').open) closeWindow();
  if (errors.length) problem(errors[0]);
}

// Without a folder
async function openBrowser() {
  await unlock();
  if (!(await isOpenElsewhere().catch(() => true))) await finishMatching(() => {});
}

// Encrypting everything, or the other way round, that was cut off
async function finishMatching(onError) {
  // Looking through the whole browser takes time, so only after it was cut off.
  if (!(await loadChoice('unmatched').catch(() => false)) && !(isOn() && (await countUnmatchedFiles()))) return;
  const errors = await working(isOn() ? t('Encrypting what isn’t encrypted yet…') : t('Decrypting…'), matchVault);
  closeWindow();
  if (errors.length) onError(errors[0]);
  else await saveChoice('unmatched', undefined);
}

// Call this before the rest of Thoth starts.
export async function openHome() {
  let picked = await loadChoice('home').catch(() => undefined); // Then the rest of Thoth says what is wrong.
  if (!picked) return openBrowser();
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
      return openBrowser();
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
export async function chooseHome(ask, about, isFirst = false) {
  const picked = await pickFolder();
  if (!picked) return;
  if (await isOpenElsewhere()) throw new Error(closeOthers());
  const found = await enter(picked).catch((error) => {
    if (error.name === 'NotFoundError') return undefined;
    throw error;
  });
  const there = await found?.list('meetings');
  const locked = await found?.readKeys();
  // The first time there is nothing to move, and the window before this one said the rest.
  const agreed = (isFirst && !there) || (await ask({
    title: t`Keep everything in “${picked.name}”?`,
    text: [
      about,
      there && (there.length === 1 ? t('That folder already has data of Thoth, with 1 meeting. It is put together with what is here, and the settings in the folder are used. Thoth asks before it uses the ones for cleaning up.') : t`That folder already has data of Thoth, with ${there.length} meetings. It is put together with what is here, and the settings in the folder are used. Thoth asks before it uses the ones for cleaning up.`),
    ].filter(Boolean).join(' '),
    small: locked || isOn()
      ? t('The meetings in the folder are encrypted. If it is synchronised, for example with OneDrive or iCloud, the encrypted files leave this computer.')
      : t('In the folder, these are ordinary files: everyone who can open the folder can read them. If it is synchronised, for example with OneDrive or iCloud, they leave this computer.'),
    yes: t('Move everything'),
  }));
  if (!agreed) return;
  const sample = locked && isOn() && (await found.sample());
  if (locked && !(sample && (await opens(sample)))) {
    const opened = await askKey(locked, { text: t('The meetings in that folder are encrypted. Type its password. From then on, Thoth encrypts everything with it.'), canStop: true });
    if (!opened) return;
    if (opened.locked !== locked) await found.writeKeys(opened.locked); // With a new password
    await takeKeys(opened);
  }
  const shelves = await enter(picked, true);
  if (!locked && isOn()) await shelves.writeKeys(await storedKeys());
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

// Asks the first time where Thoth should keep everything. Resolves to whether the user wants to choose a folder.
export async function offerHome(canChoose) {
  const answer = await showWindow(canChoose
    ? {
      title: t('Where should Thoth keep your meetings?'),
      text: t`Choose a folder on this computer. Thoth creates a sub-folder there, called “${HOME}”, and stores its data in it: the meetings, their audio and documents, the models and the settings. Everything is still there when the browser’s data is cleared, or when you use another browser.`,
      hint: t('Choose one that isn’t synchronised, for example with OneDrive or iCloud, if nothing may leave this computer. Without a folder, everything stays in this browser only, and is gone when its data is cleared. You can change this in Settings, under Storage.'),
      buttons: { yes: t('Choose a folder…'), no: t('Not now') },
    }
    : {
      title: t('Your meetings are kept in this browser'),
      text: t('This browser doesn’t let Thoth keep them in a folder. They are gone when the browser’s data is cleared.'),
      hint: t('In Settings, under Storage, Thoth can also save a copy of every meeting in Downloads. Edge and Chrome can keep everything in a folder you choose.'),
      buttons: { no: t('Go on') },
    });
  closeWindow();
  return answer === 'yes';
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
