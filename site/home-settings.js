// The settings always stay in the browser too, because the page needs them before it can reach a folder. The folder for
// everything holds a copy, so that another browser, or this one after it was wiped, can take them over. The newest counts.
import { home } from './home.js';
import { loadChoice, saveChoice, watchChoices } from './recordings.js';
import { loadSettings, saveSettings, watchSettings } from './store.js';

const COPIED = ['options', 'log']; // Of the choices. The others belong to this browser.
const PAUSE = 500; // Milliseconds after a change
const LOG = 200; // Lines, as in meetings.js

const collect = async () => ({ settings: loadSettings(), ...Object.fromEntries(await Promise.all(COPIED.map(async (name) => [name, await loadChoice(name)]))) });
const isSame = (a, b) => ['settings', ...COPIED].every((name) => JSON.stringify(a[name]) === JSON.stringify(b[name]));

export async function writeSettings() {
  const at = Date.now();
  await home().writeSettings({ at, ...(await collect()) });
  await saveChoice('homeAt', at);
}

// Takes over what `shelves` has. Resolves to whether the language of the interface changed.
export async function takeSettings(found) {
  const before = await collect();
  // Only things of the right form, because anyone can have changed the file.
  const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
  if (isObject(found.settings)) saveSettings(found.settings);
  if (isObject(found.options)) await saveChoice('options', found.options);
  const lines = new Map([...(Array.isArray(found.log) ? found.log : []), ...(before.log ?? [])].filter((line) => Number.isFinite(line?.at) && typeof line.text === 'string').map((line) => [`${line.at} ${line.text}`, line]));
  if (lines.size) await saveChoice('log', [...lines.values()].sort((a, b) => b.at - a.at).slice(0, LOG));
  await saveChoice('homeAt', found.at);
  return (found.settings?.interface ?? '') !== (before.settings.interface ?? '');
}

// Makes the settings here and in the folder the same. Resolves to whether the language changed.
export async function matchSettings() {
  const found = await home().readSettings();
  if (Number.isFinite(found?.at) && found.at > ((await loadChoice('homeAt')) ?? 0)) return takeSettings(found);
  if (!found || !isSame(await collect(), found)) await writeSettings();
  return false;
}

// From now on, the folder follows every change.
export function followSettings(onError) {
  let timer;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => writeSettings().catch(onError), PAUSE);
  };
  watchSettings(later);
  watchChoices((name) => COPIED.includes(name) && later());
}
