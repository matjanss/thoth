// The window in which Thoth asks and shows what happens to its data as a whole, before and next to the rest of the app.
import { $, element, megabytes } from './dom.js';
import { t } from './i18n.js';

// The window. Resolves to the key of the button that was pressed. Without buttons it stays until closeWindow().
export function showWindow({ title, text, hint = '', buttons = {}, progress = false }) {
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
export const closeWindow = () => $('homeDialog').close();
$('homeDialog').addEventListener('cancel', (event) => event.preventDefault()); // Only a button closes it.

// While data moves, closing the page is safe but leaves the rest for the next time.
const stay = (event) => event.preventDefault();
export async function working(title, job) {
  addEventListener('beforeunload', stay);
  showWindow({ title, text: t('Leave this window open.'), progress: true });
  try {
    return await job((bytes) => ($('homeText').textContent = t`${megabytes(bytes)} done. Leave this window open.`));
  } finally {
    removeEventListener('beforeunload', stay);
  }
}
