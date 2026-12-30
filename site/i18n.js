// The language of the interface. The code holds the English texts, and each file in lang/ holds the translations of them:
// { 'English text': 'translation' }. What has no translation stays English. Usage: docs/development.md, "Languages".
import { SETTINGS } from './edition.js';

// Named in their own language. Each one but English has a file in lang/.
export const INTERFACES = { nl: 'Nederlands', en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano' };

let words = {};
export let LOCALE; // How dates and numbers are written. Undefined leaves it to the browser.

const lookUp = (table, text, values) => {
  const key = typeof text === 'string' ? text : text.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
  const shown = Object.hasOwn(table, key) ? table[key] : key;
  return values.length ? shown.replace(/\{(\d)\}/g, (all, i) => values[i]) : shown;
};
// Used as t('Stop') or as t`${count} meetings`, which is '{0} meetings' in lang/. Workers have no translations, so the
// page translates what they send.
export const t = (text, ...values) => lookUp(words, text, values);
// The same, but always in English, for what a language model reads and for what is stored.
export const english = (text, ...values) => lookUp({}, text, values);
// Marks a text that is stored in English and translated where it is shown.
export const later = (text) => text;

export const decimals = (number, digits) => number.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });

// The language that the user chose, or else the first one of the browser that Thoth knows.
export function pickLanguage(chosen, wanted) {
  if (Object.hasOwn(INTERFACES, chosen ?? '')) return chosen;
  return wanted.map((tag) => tag.toLowerCase().split('-')[0]).find((code) => Object.hasOwn(INTERFACES, code)) ?? 'en';
}

// The place where a text stands, such as Belgium for Dutch, only counts if the browser itself is in that language.
export const localeFor = (code, browser) => (browser.toLowerCase().split('-')[0] === code ? browser : code === 'en' ? 'en-GB' : code);

export function useWords(table, locale) {
  words = table;
  LOCALE = locale;
}

// The texts in the page

const isText = (text) => /\p{L}{2}/u.test(text) && !/^[.\d]/.test(text);
const NAMED = ['title', 'placeholder', 'aria-label'];
const INLINE = ['A', 'STRONG'];
const tidy = (text) => text.replace(/\s+/g, ' ');

// Finds what there is to translate below a node: [{ text, set }]. A sentence with links or bold words in it is one text,
// such as 'Built with <0>Transformers.js</0>.' Skips what has translate="no".
export function findTexts(node, found = []) {
  if (node.getAttribute('translate') === 'no' || ['SCRIPT', 'STYLE', 'svg'].includes(node.tagName)) return found;
  for (const name of NAMED) {
    const text = node.getAttribute(name);
    if (text && isText(text)) found.push({ text, set: (value) => node.setAttribute(name, value) });
  }
  const children = [...node.childNodes].filter(({ nodeType }) => nodeType === 1 || nodeType === 3);
  const elements = children.filter(({ nodeType }) => nodeType === 1);
  const loose = children.some((child) => child.nodeType === 3 && isText(child.data.trim()));
  if (loose && elements.length && elements.every(({ tagName }) => INLINE.includes(tagName))) {
    const text = tidy(children.map((child) => (child.nodeType === 3 ? child.data : `<${elements.indexOf(child)}>${child.textContent}</${elements.indexOf(child)}>`)).join('')).trim();
    found.push({ text, set: (value) => fill(node, elements, value) });
    return found;
  }
  for (const child of children) {
    if (child.nodeType === 1) findTexts(child, found);
    else if (isText(child.data.trim())) {
      const [, before, after] = /^(\s*)[^]*?(\s*)$/.exec(child.data);
      found.push({ text: tidy(child.data.trim()), set: (value) => (child.data = before + value + after) });
    }
  }
  return found;
}

// Puts a translated sentence in place, with the same links and bold words.
function fill(node, elements, text) {
  const pieces = text.split(/<(\d)>(.*?)<\/\1>/);
  const content = [];
  for (let i = 0; i < pieces.length; i += 3) {
    content.push(pieces[i]);
    if (i + 1 < pieces.length) {
      const element = elements[pieces[i + 1]];
      element.textContent = pieces[i + 2];
      content.push(element);
    }
  }
  node.replaceChildren(...content);
}

// Loads the language and translates the page. Without a connection and without a copy, the page stays English.
export async function translatePage() {
  let chosen;
  try {
    chosen = JSON.parse(localStorage.getItem(SETTINGS))?.interface;
  } catch {
    // Storage is blocked: then the browser's language decides.
  }
  let code = pickLanguage(chosen, navigator.languages ?? [navigator.language]);
  let table = {};
  if (code !== 'en') {
    try {
      table = (await import(`./lang/${code}.js`)).default;
    } catch {
      code = 'en';
    }
  }
  useWords(table, localeFor(code, navigator.language));
  document.documentElement.lang = code === 'en' ? 'en-GB' : code;
  if (code !== 'en') for (const { text, set } of findTexts(document.documentElement)) if (Object.hasOwn(table, text)) set(table[text]);
}
