import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findTexts, INTERFACES, localeFor, pickLanguage, t, useWords } from '../site/i18n.js';

const site = new URL('../site/', import.meta.url);
const read = (name) => readFileSync(new URL(name, site), 'utf8');

// The end of a text in code, and that text as it stands in lang/. `from` is just after the opening quote.
function readText(code, from) {
  const quote = code[from - 1];
  let raw = '';
  let holes = 0;
  let i = from;
  for (; code[i] !== quote; i++) {
    if (code[i] === '\\') raw += code[i] + code[++i];
    else if (quote === '`' && code.startsWith('${', i)) {
      raw += `{${holes++}}`;
      let depth = 1;
      for (i += 2; ; i++) {
        if (`'"\``.includes(code[i])) i = readText(code, i + 1).end;
        else if (code[i] === '{') depth++;
        else if (code[i] === '}' && --depth === 0) break;
      }
    } else raw += code[i];
  }
  const unquoted = raw.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
  return { text: unquoted, end: i };
}

// Every text in the code: t('…'), t`…`, say`…` and later('…').
const inCode = (all) => {
  const code = all.replace(/^\s*\/\/.*$/gm, ''); // Comments can hold examples.
  return [...code.matchAll(/(?<![\w$.'"])(?:t|say|later|english)(?:\((?=['"`])|(?=`))./g)].map((match) => readText(code, match.index + match[0].length).text);
};

// Just enough of a page to look for texts in.
const decode = (text) => text.replaceAll('&#10;', '\n').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');
function readPage(html) {
  const make = (tagName, attributes = '') => ({
    nodeType: 1, tagName, childNodes: [],
    getAttribute: (name) => { const found = new RegExp(`\\s${name}="([^"]*)"`).exec(attributes); return found && decode(found[1]); },
    get textContent() { return this.childNodes.map((child) => child.data ?? child.textContent).join(''); },
  });
  const root = make('ROOT');
  const open = [root];
  for (const [, comment, close, name, attributes, text] of html.replace(/<!doctype[^>]*>/i, '').matchAll(/(<!--[^]*?-->)|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|[^>"])*)>|([^<]+)/gi)) {
    if (comment) continue;
    if (text) open.at(-1).childNodes.push({ nodeType: 3, data: decode(text) });
    else if (close) open.pop();
    else {
      const node = make(name === 'svg' ? name : name.toUpperCase(), attributes);
      open.at(-1).childNodes.push(node);
      if (!/^(meta|link|input|img|br)$/.test(name) && !attributes.endsWith('/')) open.push(node);
    }
  }
  assert.equal(open.length, 1, 'every element is closed');
  return root;
}

export const allTexts = () => new Set([
  ...readdirSync(site).filter((file) => file.endsWith('.js') && file !== 'i18n.js').flatMap((file) => inCode(read(file))),
  ...findTexts(readPage(read('index.html'))).map(({ text }) => text),
]);
if (process.env.LIST) console.log(JSON.stringify([...allTexts()]));

const count = (text, piece) => text.split(piece).length;
for (const code of Object.keys(INTERFACES).filter((code) => code !== 'en')) {
  const table = (await import(new URL(`lang/${code}.js`, site))).default;
  const all = allTexts();

  test(`${code}: every text is translated, and nothing else`, () => {
    // A new or changed text? Add or change it in every file in site/lang.
    assert.deepEqual([...all].filter((text) => !Object.hasOwn(table, text)), [], 'missing');
    assert.deepEqual(Object.keys(table).filter((text) => !all.has(text)), [], 'no longer used');
  });

  test(`${code}: a translation has the same parts as the English text`, () => {
    for (const [text, shown] of Object.entries(table)) {
      for (const piece of new Set(text.match(/\{\d\}|<\/?\d>/g))) assert.equal(count(shown, piece), count(text, piece), `${piece} in "${shown}"`);
      assert.deepEqual([shown.startsWith(' '), shown.endsWith(' ')], [text.startsWith(' '), text.endsWith(' ')], `spaces around "${shown}"`);
    }
  });

  test(`${code}: the offline copy has it`, () => assert.match(read('sw.js'), new RegExp(`'lang/${code}\\.js'`)));
}

test('the language comes from the choice, or else from the browser', () => {
  assert.equal(pickLanguage('fr', ['nl']), 'fr');
  assert.equal(pickLanguage('', ['pt-BR', 'de-AT', 'en']), 'de');
  assert.equal(pickLanguage(undefined, ['ja']), 'en');
  assert.equal(pickLanguage('klingon', ['es-MX']), 'es');
});

test('dates follow the browser only if it is in the same language', () => {
  assert.equal(localeFor('nl', 'nl-BE'), 'nl-BE');
  assert.equal(localeFor('en', 'nl-NL'), 'en-GB');
  assert.equal(localeFor('fr', 'en-US'), 'fr');
});

test('values go into the translated text, in any order', () => {
  useWords({ '{0} of {1}': '{1}: {0}' });
  assert.equal(t`${1} of ${2}`, '2: 1');
  assert.equal(t`${'{1}'} of ${2}`, '2: {1}');
  assert.equal(t('Not translated'), 'Not translated');
  useWords({});
});
