// Documents that belong to a meeting. They stay in this browser like everything else.
import { t } from './i18n.js';
import { isPhotoName } from './photos.js';
import { readZip } from './zip.js';

export const KINDS = { agenda: t('Agenda'), template: t('Template for the notes'), document: t('Document'), photo: t('Photo') };
// Only a picture that Thoth can show can be a photo.
export const kindsFor = (name) => Object.entries(KINDS).filter(([kind]) => kind !== 'photo' || isPhotoName(name));
const LONGEST = 200000; // Characters
export const LARGEST = 200 * 1024 * 1024; // Bytes

// Only these open in the browser. Any other kind, such as HTML, could run as a part of Thoth, so it is downloaded.
const OPENS = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain;charset=utf-8', md: 'text/plain;charset=utf-8', csv: 'text/plain;charset=utf-8' };
const endingOf = (name) => /\.([^.]+)$/.exec(name)?.[1].toLowerCase() ?? '';
export const opensAs = (name) => (Object.hasOwn(OPENS, endingOf(name)) ? OPENS[endingOf(name)] : undefined);

export function guessKind(name) {
  if (/template|sjabloon|format|verslagmodel/i.test(name)) return 'template';
  if (/agenda/i.test(name)) return 'agenda';
  return 'document';
}

const ENTITIES = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const readable = (xml, ends) =>
  xml.replace(ends, '\n').replace(/<(w:tab|w:br|a:br|text:tab|text:line-break|text:s)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, number, name) => {
      if (name) return ENTITIES[name] ?? all;
      const code = hex ? parseInt(hex, 16) : Number(number);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// OpenDocument has styles before the text, and descriptions of pictures in it.
const withoutExtras = (xml) => xml.replace(/^[\s\S]*?<office:body>/, '').replace(/<svg:(desc|title)>[^<]*<\/svg:\1>/g, '');

// The text of a document, or undefined if Thoth can't read it: a PDF or an old Word file, for example.
export async function readText(blob, name) {
  try {
    const ending = endingOf(name);
    let text;
    if (['txt', 'md', 'csv'].includes(ending)) text = await blob.text();
    else if (['docx', 'pptx', 'odt', 'ods', 'odp'].includes(ending)) {
      const files = await readZip(blob);
      const inside = { docx: /^word\/document\.xml$/, pptx: /^ppt\/slides\/slide\d+\.xml$/, odt: /^content\.xml$/, ods: /^content\.xml$/, odp: /^content\.xml$/ }[ending];
      const names = [...files.keys()].filter((file) => inside.test(file)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      const parts = [];
      for (const file of names) parts.push(readable(withoutExtras(await (await files.get(file)()).text()), /<\/(w:p|a:p|text:p|text:h)>/g));
      text = parts.join('\n\n');
    }
    return text?.trim().slice(0, LONGEST) || undefined;
  } catch {
    return undefined;
  }
}
