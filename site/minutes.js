// The minutes of a meeting, to send around and sign: as a Word or OpenDocument file, or as PDF
// through the browser's print window.
import { t } from './i18n.js';
import { $, download, element } from './dom.js';
import { listSpeakers, mainLanguage, shortTime, speakerName } from './format.js';
import { markdownElements, parseMarkdown } from './markdown.js';
import { photosOf, photoType } from './photos.js';
import { toOdt } from './opendocument.js';
import { toDocx } from './word.js';

export const WORDS = {
  en: { code: 'en-GB', date: 'Date', people: 'Attendees', summary: 'Summary', photos: 'Photos', transcript: 'Appendix: transcript', signed: 'Approved', labels: ['Name', 'Date', 'Signature'], page: 'Page', text: 'Transcript', speakers: 'Speakers', speaker: 'Speaker', start: 'Start', end: 'End' },
  nl: { code: 'nl-NL', date: 'Datum', people: 'Aanwezig', summary: 'Samenvatting', photos: 'Foto’s', transcript: 'Bijlage: transcript', signed: 'Vastgesteld', labels: ['Naam', 'Datum', 'Handtekening'], page: 'Pagina', text: 'Transcript', speakers: 'Sprekers', speaker: 'Spreker', start: 'Begin', end: 'Einde' },
};

// The day and time of the meeting, with its end if Thoth recorded it.
export function dateText(start, seconds, language) {
  const { code } = WORDS[language];
  const day = new Intl.DateTimeFormat(code, { dateStyle: 'full' }).format(start);
  const clock = new Intl.DateTimeFormat(code, { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${clock.format(start)}${seconds >= 60 ? `–${clock.format(start + 1000 * seconds)}` : ''}`;
}

// What is in the minutes, as blocks for the page and the files; see word.js.
export function minutesBlocks({ title, date, people, summary, photos = [], transcript, language }) {
  const words = WORDS[language];
  const plain = (text) => [{ text, bold: false }];
  const heading = (text, level = 2) => ({ type: 'heading', level, text: plain(text) });
  const written = parseMarkdown(summary ?? '');
  const rows = [[words.date, date], [words.people, people]].filter(([, value]) => value);
  return [
    { type: 'title', text: title },
    ...(rows.length ? [{ type: 'facts', rows }] : []),
    // Most summaries come with their own headings.
    ...(written.length && written[0].type !== 'heading' ? [heading(words.summary)] : []),
    ...written,
    heading(words.signed),
    { type: 'signature', labels: words.labels },
    ...(photos.length ? [heading(words.photos), ...photos.map((photo) => ({ type: 'photo', ...photo, caption: [photo.at !== undefined && shortTime(photo.at), photo.caption].filter(Boolean).join('  ') }))] : []),
    ...(transcript ? [{ type: 'break' }, heading(words.transcript), ...transcript.segments.map(({ start, speaker, text }) => ({
      type: 'paragraph',
      text: [...plain(`${shortTime(start)}  `), ...(speaker === undefined ? [] : [{ text: `${speakerName(speaker, transcript.names)}: `, bold: true }]), ...plain(text)],
    }))] : []),
  ];
}

// Photos with their size, as the files need them. A damaged one stays out.
export async function measured(photos) {
  const pictures = [];
  for (const { name, blob, at, caption } of photos) {
    const typed = new Blob([blob], { type: photoType(name) });
    const size = await createImageBitmap(typed).catch(() => undefined);
    if (size) pictures.push({ blob: typed, at, caption, width: size.width, height: size.height });
    size?.close();
  }
  return pictures;
}

// The same blocks as elements, for printing.
function toElements(blocks) {
  const own = {
    title: ({ text }) => element('h1', text, { dir: 'auto' }),
    facts({ rows }) {
      const list = element('dl', '');
      list.append(...rows.flatMap(([name, value]) => [element('dt', name), element('dd', value, { dir: 'auto' })]));
      return list;
    },
    photo({ blob, caption }) {
      const figure = element('figure', '');
      figure.append(element('img', '', { src: URL.createObjectURL(blob), alt: caption }), element('figcaption', caption));
      return figure;
    },
    signature({ labels }) {
      const row = element('div', '', { className: 'signature' });
      row.append(...labels.map((label) => element('span', label)));
      return row;
    },
    break: () => element('div', '', { className: 'break' }),
  };
  return blocks.flatMap((block) => (own[block.type] ? [own[block.type](block)] : markdownElements([block])));
}

function clearPaper() {
  for (const image of $('paper').querySelectorAll('img')) URL.revokeObjectURL(image.src);
  $('paper').replaceChildren();
  document.body.classList.remove('printing');
}

// Opens the window for the minutes of `item`, a meeting with its text. `start` is when it was, if Thoth knows, and `fixed`
// tells that it recorded this itself. `nameFor` makes the name of a file from a title and a time. `taken` hears what the user took out.
export function openMinutes(item, { title, start, fixed, files, language: chosen, nameFor, taken, showError }) {
  const photos = photosOf(files);
  const written = item.summary?.text;
  $('minutesTitle').value = title;
  $('minutesLanguage').value = (chosen || mainLanguage(item.segments)) === 'nl' ? 'nl' : 'en';
  $('minutesPeople').value = listSpeakers(item.segments, item.names).join(', ');
  $('minutesWhen').value = start ? new Date(start - new Date(start).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  $('minutesWhen').parentElement.hidden = fixed;
  $('minutesDate').hidden = !fixed;
  $('minutesText').value = '';
  $('minutesText').parentElement.hidden = Boolean(written);
  $('minutesCheck').hidden = !written;
  $('minutesPhotos').checked = photos.length > 0;
  $('minutesPhotos').parentElement.hidden = !photos.length;
  $('minutesTranscript').checked = false;
  $('minutesStatus').textContent = '';

  const when = () => (fixed ? start : $('minutesWhen').value ? new Date($('minutesWhen').value).getTime() : undefined);
  const date = () => (when() ? dateText(when(), fixed ? item.duration : 0, $('minutesLanguage').value) : '');
  const showDate = () => ($('minutesDate').lastElementChild.textContent = date());
  $('minutesLanguage').onchange = showDate;
  showDate();

  const build = async () => {
    const pictures = await measured($('minutesPhotos').checked ? photos : []);
    const heading = $('minutesTitle').value.trim() || title;
    const language = $('minutesLanguage').value;
    return {
      heading,
      language,
      name: nameFor(heading, when() ?? Date.now()),
      missing: $('minutesPhotos').checked ? photos.length - pictures.length : 0,
      blocks: minutesBlocks({
        title: heading, language, date: date(), people: $('minutesPeople').value.trim(), photos: pictures,
        summary: written ?? $('minutesText').value, transcript: $('minutesTranscript').checked ? item : undefined,
      }),
    };
  };
  // Runs one of them, and tells what went wrong.
  const act = (button, make) => async () => {
    button.disabled = true;
    $('minutesStatus').textContent = '';
    try {
      const minutes = await build();
      await make(minutes);
      if (minutes.missing) $('minutesStatus').textContent = minutes.missing === 1 ? t('1 photo is left out, because this browser can’t read it.') : t`${minutes.missing} photos are left out, because this browser can’t read them.`;
    } catch (error) {
      showError(t`The minutes could not be made: ${error.message}`);
      $('minutesDialog').close();
    }
    button.disabled = false;
  };
  $('minutesWord').onclick = act($('minutesWord'), async ({ blocks, heading, language, name }) => {
    download(await toDocx(blocks, { title: heading, language: WORDS[language].code, page: WORDS[language].page }), `${name}.docx`);
    taken(t('Saved the minutes as a Word file'));
  });
  $('minutesOdt').onclick = act($('minutesOdt'), async ({ blocks, heading, language, name }) => {
    download(await toOdt(blocks, { title: heading, language: WORDS[language].code, page: WORDS[language].page }), `${name}.odt`);
    taken(t('Saved the minutes as an OpenDocument file'));
  });
  $('minutesPrint').onclick = act($('minutesPrint'), async ({ blocks, language, name }) => {
    clearPaper();
    $('paper').lang = WORDS[language].code;
    $('paper').append(...toElements(blocks));
    await Promise.all([...$('paper').querySelectorAll('img')].map((image) => image.decode()));
    document.body.classList.add('printing');
    const before = document.title;
    document.title = name; // The browser proposes it as the name of the PDF file.
    addEventListener('afterprint', () => (document.title = before), { once: true });
    window.print();
    taken(t('Opened the print window for the minutes'));
  });
  $('minutesDialog').onclose = clearPaper; // Not right after printing, because Safari still needs it then.
  $('minutesDialog').showModal();
}
