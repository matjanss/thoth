// The windows for encryption: the password when Thoth opens, and switching it on and off. What it does is in vault.js.
import { keysIn } from './copies.js';
import { $, download, element } from './dom.js';
import { home } from './home.js';
import { t } from './i18n.js';
import { SHORTEST } from './lock.js';
import { matchVault } from './moving.js';
import { isOpenElsewhere, keepOldVersionsOut, loadChoice, saveChoice, unmatchedIds } from './recordings.js';
import * as vault from './vault.js';
import { closeWindow, showWindow, working } from './windows.js';

const FIELDS = { recovery: 'vaultRecovery', now: 'vaultNow', password: 'vaultPassword', again: 'vaultAgain', end: 'vaultEnd' };
const CHECKED = 6; // Characters of the recovery key that the user types, to show that it is kept somewhere

const cancelled = Symbol('cancelled');
const other = Symbol('other');

// One step in the window. `act` gets what was filled in. Give it a text to show what is wrong, or anything else to go on.
function step({ title, text, small = '', fields, key, yes, more, no, act }) {
  const dialog = $('vaultDialog');
  $('vaultTitle').textContent = title;
  $('vaultText').textContent = text;
  $('vaultSmall').textContent = small;
  $('vaultSmall').hidden = !small;
  const show = (error = '') => {
    $('vaultError').textContent = error;
    $('vaultError').hidden = !error;
  };
  show();
  for (const [name, id] of Object.entries(FIELDS)) {
    $(id).closest('label').hidden = !fields.includes(name);
    $(id).value = '';
  }
  $('vaultPasswordName').textContent = fields.includes('again') ? t('New password') : t('Password');
  $('vaultKeyRow').hidden = !key;
  $('vaultKey').textContent = key?.recovery ?? '';
  return new Promise((resolve) => {
    let done = false;
    const buttons = {};
    const finish = (result) => {
      done = true;
      $('vaultForm').onsubmit = dialog.oncancel = dialog.onclose = $('vaultCopy').onclick = $('vaultSave').onclick = null;
      for (const id of Object.values(FIELDS)) $(id).value = '';
      $('vaultKey').textContent = '';
      if (dialog.open) dialog.close();
      resolve(result);
    };
    const button = (name, properties) => element('button', name, { type: 'button', ...properties });
    buttons.yes = button(yes, { type: 'submit', className: 'primary' });
    if (more) buttons.more = button(more, { onclick: () => finish(other) });
    if (no) buttons.no = button(no, { onclick: () => finish(cancelled) });
    $('vaultButtons').replaceChildren(...Object.values(buttons));
    $('vaultForm').onsubmit = async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(fields.map((name) => [name, $(FIELDS[name]).value]));
      show();
      for (const item of Object.values(buttons)) item.disabled = true;
      buttons.yes.textContent = t('One moment…');
      await new Promise((ready) => setTimeout(ready, 50)); // Making a key of a password keeps the page busy for a second.
      const result = await act(values).catch((error) => t`That did not work: ${error.message}`);
      if (done) return;
      if (typeof result !== 'string') {
        finish(result);
        return;
      }
      show(result);
      for (const item of Object.values(buttons)) item.disabled = false;
      buttons.yes.textContent = yes;
      $(FIELDS[fields[0]]).focus();
    };
    dialog.oncancel = (event) => {
      event.preventDefault();
      if (no && !buttons.no.disabled) finish(cancelled);
    };
    dialog.onclose = () => done || dialog.showModal(); // A browser can close it at the second Escape.
    $('vaultCopy').onclick = () => navigator.clipboard.writeText(key.recovery).then(() => ($('vaultCopied').textContent = t('Copied.')), () => ($('vaultCopied').textContent = t('Copying did not work. Save it as a file.')));
    $('vaultSave').onclick = () => {
      download(vault.recoveryFile(key), 'Thoth recovery key.txt');
      $('vaultCopied').textContent = t('Saved in Downloads. Move it to a safe place.');
    };
    $('vaultCopied').textContent = '';
    if (!dialog.open) dialog.showModal();
    $(FIELDS[fields[0]]).focus();
  });
}

const wrongNew = ({ password, again }) => {
  if ([...password].length < SHORTEST) return t('Use a password of at least 10 characters. A few random words are easy to type.');
  return password === again ? undefined : t('The two passwords are not the same.');
};

// Asks for the password of stored keys, or for the recovery key and a new password. Resolves to { keys, locked }, where `locked`
// is another one than what came in if the password is new. Undefined if the user stops, which is only possible with `canStop`.
export async function askKey(locked, { title = t('Your meetings are encrypted'), text = t('Type your password to open them.'), canStop = false } = {}) {
  for (;;) {
    const answer = await step({
      title,
      text,
      fields: ['password'],
      yes: t('Open'),
      more: locked.recovery && t('I forgot the password'),
      no: canStop && t('Cancel'),
      act: async ({ password }) => {
        const keys = await vault.openKey(locked.key, password);
        return keys ? { keys, locked } : t('That is not the password.');
      },
    });
    if (answer !== other) return answer === cancelled ? undefined : answer;
    const reset = await step({
      title: t('Open with the recovery key'),
      text: t('You got this key when you switched on encryption. It starts with AGE-SECRET-KEY-PQ-1. Then choose a new password.'),
      fields: ['recovery', 'password', 'again'],
      yes: t('Open'),
      no: t('Back'),
      act: async (values) => {
        const identity = await vault.readRecovery(values.recovery);
        if (!identity) return t('That is not a recovery key, or there is a mistake in it.');
        const keys = await vault.openWithRecovery(locked.recovery, identity);
        if (!keys) return t('This recovery key belongs to something else.');
        return wrongNew(values) ?? { keys, locked: await vault.lockKeys(keys, values.password) };
      },
    });
    if (reset !== cancelled) return reset;
  }
}

// For a file that is encrypted with a key that is not here. Resolves to the recovery key, or undefined.
export async function askRecovery(blob, name) {
  const answer = await step({
    title: t('This file is encrypted'),
    text: t`Thoth has no key here that opens “${name}”. Fill in the recovery key from the time it was made.`,
    fields: ['recovery'],
    yes: t('Open'),
    no: t('Cancel'),
    act: async ({ recovery }) => {
      const identity = await vault.readRecovery(recovery);
      if (!identity) return t('That is not a recovery key, or there is a mistake in it.');
      return (await vault.opens(blob, [identity])) ? { identity } : t('This recovery key belongs to something else.');
    },
  });
  return answer === cancelled ? undefined : answer.identity;
}

// Keys in the browser, next to those in the folder for everything: `vault` as from lockKeys(), and `otherKeys`, which holds earlier
// ones that something can still be encrypted with, itself encrypted for the own key.

export const storedKeys = () => loadChoice('vault');

async function keepOthers() {
  const others = vault.otherIdentities();
  if (others.length) await saveChoice('otherKeys', await vault.sealText(others.join('\n')));
}
async function loadOthers() {
  const stored = await loadChoice('otherKeys');
  const text = stored && (await vault.unsealText(stored).catch(() => ''));
  for (const identity of text?.split('\n').filter(Boolean) ?? []) vault.addIdentity(identity);
}

// From now on, these keys are the user's own. What was encrypted with others can still be opened.
export async function takeKeys({ keys, locked }) {
  await keepOldVersionsOut();
  vault.useKeys(keys);
  await keepOthers();
  await saveChoice('vault', { ...locked, mark: keys.mark });
}

// Opens what is encrypted in a folder that the user reads from. `sample` is one of its files, and `list` the keys that are in it.
// Thoth then has a password too, if it had none. Resolves to whether the user went on.
export async function openWith(sample, list, name) {
  if (!sample || !(await vault.isSealed(sample)) || (await vault.opens(sample))) return true;
  for (const locked of list) {
    const answer = await askKey(locked, {
      title: t`“${name}” is encrypted`,
      text: vault.isOn() ? t('Type the password that belongs to that folder.') : t('Type the password that belongs to that folder. From then on, Thoth encrypts everything with it.'),
      canStop: true,
    });
    if (!answer) return false;
    vault.addIdentity(answer.keys.identity);
    if (!(await vault.opens(sample))) continue; // The folder has several keys, and this was another one.
    if (vault.isOn()) await keepOthers();
    else {
      await takeKeys(answer);
      await home()?.writeKeys(answer.locked);
      openedWith = answer.locked.key;
      const errors = await matchAll(t('Encrypting everything…'));
      if (errors.length) await report(t('Not everything is encrypted yet'), errors);
      closeWindow();
    }
    return true;
  }
  const identity = await askRecovery(sample, name);
  if (identity) vault.addIdentity(identity);
  if (identity && vault.isOn()) await keepOthers();
  return Boolean(identity);
}
// `list` as from listCopies()
export async function openCopies(folder, list) {
  const samples = list.map((file) => file.facts ?? file);
  for (const sample of samples) if (!(await openWith(sample, await keysIn(folder), folder.name))) return false;
  return true;
}

// Asks for the password if anything is encrypted. `shelves` is the folder for everything, if there is one: its key counts.
let openedWith;
export async function unlock(shelves) {
  const here = await loadChoice('vault').catch(() => undefined);
  const there = await shelves?.readKeys();
  const locked = there ?? here;
  if (!locked || (vault.isOn() && openedWith === locked.key)) return;
  const answer = await askKey(locked);
  // Something is waiting in this browser that belongs to another folder.
  let isKept = false;
  if (here && here.mark !== answer.keys.mark && !vault.isOn()) {
    const waiting = (await Promise.all(['recordings', 'documents', 'texts', 'meetings'].map(unmatchedIds))).flat();
    const before = waiting.length && (await askKey(here, {
      title: t('Another password'),
      text: t('This browser also holds meetings that were encrypted with another password. Type that one to open them too. If you cancel, Thoth asks again the next time.'),
      canStop: true,
    }));
    if (before) vault.addIdentity(before.keys.identity);
    else isKept = waiting.length > 0;
  }
  vault.useKeys(answer.keys);
  openedWith = answer.locked.key;
  await loadOthers();
  await keepOldVersionsOut();
  if (shelves && (!there || answer.locked !== locked)) await shelves.writeKeys(answer.locked);
  if (!isKept && here?.key !== answer.locked.key) await takeKeys(answer);
}

// The settings

let app; // What this needs from the rest: ask, onChange, copies: { match, writeKey }

const allClosed = async () => {
  if (await isOpenElsewhere()) throw new Error(t('Thoth is also open in another tab or window. Close that one first.'));
};

const report = (title, errors) => showWindow({
  title,
  text: t`${errors.length} parts could not be changed. They still work, and Thoth tries again the next time you open it. The first problem: ${errors[0].message}`,
  buttons: { ok: t('Go on') },
});

async function matchAll(title) {
  await saveChoice('unmatched', true);
  const errors = await working(title, matchVault);
  if (!errors.length) await saveChoice('unmatched', undefined);
  return errors;
}

async function turnOn() {
  await allClosed();
  const password = await step({
    title: t('Encrypt your meetings'),
    text: t('Thoth encrypts the meetings, their audio, documents and photos, here and in your folders. Each time you open Thoth, it asks for your password.'),
    small: t('The models and your settings are not encrypted. Those include your word list, your categories and the names that are always taken out. Copies from before, such as in a backup or in the earlier versions of a synchronised folder, stay readable.'),
    fields: ['password', 'again'],
    yes: t('Next'),
    no: t('Cancel'),
    act: async (values) => wrongNew(values) ?? { chosen: values.password },
  });
  if (password === cancelled) return;
  const keys = await vault.makeKeys();
  const locked = await step({
    title: t('Your recovery key'),
    text: t('If you forget the password, only this key opens your meetings. Nobody can make a new one, and Thoth doesn’t show it again. Print it, or keep it in a password manager or on a USB stick, not next to the meetings.'),
    key: keys,
    fields: ['end'],
    yes: t('Encrypt everything'),
    no: t('Cancel'),
    act: async ({ end }) => {
      if (end.replace(/\s/g, '').toUpperCase() !== keys.recovery.slice(-CHECKED)) return t('Those are not the last 6 characters of the recovery key.');
      const made = await vault.lockKeys(keys, password.chosen);
      // Before anything depends on it
      const back = [await vault.openKey(made.key, password.chosen), await vault.openWithRecovery(made.recovery, keys.recovery)];
      if (back.some((one) => one?.identity !== keys.identity)) throw new Error(t('the file with the key is damaged'));
      return made;
    },
  });
  if (locked === cancelled) return;
  const { recovery: _, ...own } = keys;
  showWindow({ title: t('Encrypting everything…'), text: t('Leave this window open.'), progress: true }); // So that nothing can be done in between
  try {
    await keepOldVersionsOut();
    await home()?.writeKeys(locked);
    await saveChoice('vault', locked);
  } catch (error) {
    await home()?.removeKeys().catch(() => {});
    closeWindow();
    throw error;
  }
  vault.useKeys(own);
  openedWith = locked.key;
  const errors = await matchAll(t('Encrypting everything…'));
  await app.copies.match();
  if (errors.length) await report(t('Not everything is encrypted yet'), errors);
  closeWindow();
}

async function turnOff() {
  await allClosed();
  if (!(await app.ask({
    title: t('Switch off encryption?'),
    text: t('Thoth decrypts everything, here and in your folders. After that, everyone who can open them can read your meetings.'),
    small: '',
    yes: t('Decrypt everything'),
  }))) return;
  const back = vault.stopSealing();
  let errors;
  try {
    await app.copies.match(true);
    errors = await matchAll(t('Decrypting everything…'));
  } catch (error) {
    errors = [error];
  }
  if (errors.length) {
    // The key stays until nothing needs it.
    back();
    await saveChoice('unmatched', true);
    await showWindow({ title: t('Encryption is still on'), text: t`Not everything could be decrypted, so the password stays. The problem: ${errors[0].message}`, buttons: { ok: t('Go on') } });
    await matchAll(t('Encrypting everything…'));
    await app.copies.match();
  } else {
    await home()?.removeKeys();
    for (const name of ['vault', 'otherKeys']) await saveChoice(name, undefined);
    openedWith = undefined;
  }
  closeWindow();
}

async function changePassword() {
  const locked = await storedKeys();
  const changed = await step({
    title: t('Change the password'),
    text: t('The recovery key stays the same.'),
    small: t('Whoever has a copy of your folder from before can still open that copy with the old password.'),
    fields: ['now', 'password', 'again'],
    yes: t('Change'),
    no: t('Cancel'),
    act: async (values) => {
      const keys = await vault.openKey(locked.key, values.now);
      if (!keys) return t('That is not the password.');
      const wrong = wrongNew(values);
      if (wrong) return wrong;
      const made = await vault.lockKeys(keys, values.password);
      await home()?.writeKeys(made);
      await saveChoice('vault', made);
      return { made };
    },
  });
  if (changed === cancelled) return;
  openedWith = changed.made.key;
  await app.copies.match();
}

export function showVault(isBusy) {
  $('encrypt').checked = vault.isOn();
  $('encrypt').disabled = $('encryptPassword').disabled = isBusy;
  $('encryptPassword').hidden = !vault.isOn();
}

// `act` runs a job and shows what goes wrong.
export function setUpVault(needs, act) {
  app = needs;
  $('encrypt').addEventListener('change', act(() => ($('encrypt').checked ? turnOn() : turnOff())));
  $('encryptPassword').addEventListener('click', act(changePassword));
}
