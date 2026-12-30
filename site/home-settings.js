// The settings always stay in the browser too, because the page needs them before it can reach a folder. The folder for
// everything holds a copy, so that another browser, or this one after it was wiped, can take them over. The newest counts.
import { home } from './home.js';
import { PLANS } from './privacy.js';
import { loadChoice, saveChoice, watchChoices } from './recordings.js';
import { loadSettings, saveSettings, watchSettings } from './store.js';

const COPIED = ['options', 'log']; // Of the choices. The others belong to this browser.
const PAUSE = 500; // Milliseconds after a change
const LOG = 200; // Lines, as in meetings.js

// Which signers the user recognised stays in this browser. Otherwise a folder could make a stranger look known.
const withoutTrusted = ({ trusted: _, ...options }) => options;
const collect = async () => {
  const [options, log] = await Promise.all(COPIED.map(loadChoice));
  return { settings: loadSettings(), options: options && withoutTrusted(options), log };
};

// Only things of the right form, because anyone can have changed the file.
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const pick = (object, forms) => Object.fromEntries(Object.entries(forms).filter(([key, fits]) => Object.hasOwn(object, key) && fits(object[key])).map(([key]) => [key, object[key]]));
const text = (value) => typeof value === 'string';
const flag = (value) => typeof value === 'boolean';
const texts = (value) => isObject(value) && Object.values(value).every(text);
const ITEM = { id: text, name: text, task: text, text, headings: flag, times: flag, levels: texts };
const isItem = (value) => isObject(value) && text(value.id) && text(value.name) && Object.keys(pick(value, ITEM)).length === Object.keys(value).length;
const isChange = (value) => value === null || (isObject(value) && Object.keys(pick(value, ITEM)).length === Object.keys(value).length);
const listOf = (fits) => (value) => Array.isArray(value) && value.every(fits);
const days = (value) => typeof value === 'string' && /^\d{0,4}$/.test(value);
const OPTIONS = {
  plan: (value) => value === 'custom' || Object.hasOwn(PLANS, value), sound: days, names: days, all: days, others: text, signer: text,
  guess: flag, files: flag, labels: flag, keepSaved: flag, titles: flag,
  categories: listOf((value) => isObject(value) && text(value.name) && text(value.words)),
  kinds: listOf(isItem), levels: listOf(isItem),
  builtIn: (value) => isObject(value) && Object.values(value).every((part) => isObject(part) && Object.values(part).every(isChange)),
};
export function cleanOptions(found) {
  const { sound, names, all, ...options } = pick(found, OPTIONS);
  if (!options.plan) return options;
  // What a plan does has to be what its name says.
  const rules = options.plan === 'custom' ? { sound: sound ?? '', names: names ?? '', all: all ?? '' } : PLANS[options.plan];
  return { ...options, sound: rules.sound, names: rules.names, all: rules.all };
}
// What can remove meetings, with what counts for somebody who chose nothing. Anyone who can write in the folder can change these,
// so they only count once the user agrees; see offerFolderPlan() in library.js.
const REMOVING = { plan: 'off', sound: '', names: '', all: '', files: false, keepSaved: true };
export function splitPlan(found, own = {}) {
  const here = { ...REMOVING, ...pick(own, Object.fromEntries(Object.keys(REMOVING).map((key) => [key, () => true]))) };
  const there = Object.fromEntries(Object.keys(REMOVING).filter((key) => key in found).map((key) => [key, found[key]]));
  const differs = Object.entries(there).some(([key, value]) => value !== here[key]);
  return { options: { ...found, ...here }, plan: differs ? there : undefined };
}
export const cleanSettings = (found) => Object.fromEntries(Object.entries(found).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value)));
const isSame = (a, b) => ['settings', ...COPIED].every((name) => JSON.stringify(a[name]) === JSON.stringify(b[name]));

export async function writeSettings() {
  const at = Date.now();
  await home().writeSettings({ at, ...(await collect()) });
  await saveChoice('homeAt', at);
}

// Takes over what `shelves` has. Resolves to whether the language of the interface changed.
export async function takeSettings(found) {
  const before = await collect();
  if (isObject(found.settings)) saveSettings(cleanSettings(found.settings));
  if (isObject(found.options)) {
    const own = (await loadChoice('options')) ?? {};
    const { options, plan } = splitPlan(cleanOptions(found.options), own);
    await saveChoice('planThere', plan);
    await saveChoice('options', { ...options, trusted: own.trusted ?? {} });
  }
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
