// The user's own kinds of summary: the window to write one in, and the list with them. They are kept with the options of
// the archive, in this browser.
import { t } from './i18n.js';
import { options, setOptions } from './archive.js';
import { $, element } from './dom.js';
import { OWN, wordsOf } from './summary.js';

export const chosenKind = () => options.kinds.find(({ id }) => $('style').value === OWN + id);

// Puts the own kinds below the built-in ones, and keeps the choice if it is still there.
export function listKinds(chosen = $('style').value) {
  const select = $('style');
  select.querySelector('optgroup')?.remove();
  if (options.kinds.length) {
    const group = element('optgroup', '', { label: t('Your own') });
    group.append(...options.kinds.map(({ id, name }) => new Option(name, OWN + id)));
    select.append(group);
  }
  select.value = chosen;
  if (select.selectedIndex < 0) select.value = 'notes';
}

// Without `kind` it makes a new one, which starts from the kind and the instructions that are filled in.
function edit(kind, { showError }) {
  const dialog = $('kindDialog');
  const from = chosenKind();
  const own = $('own').value.trim();
  $('kindTitle').textContent = kind ? t('Change this kind of summary') : t('Your own kind of summary');
  $('kindName').value = kind?.name ?? '';
  $('kindText').value = kind?.text ?? [from ? from.text : wordsOf($('style').value, $('detail').value), own].filter(Boolean).join('\n');
  $('kindDelete').hidden = !kind;
  dialog.returnValue = '';
  dialog.onclose = async () => {
    const { returnValue } = dialog;
    if (!['save', 'delete'].includes(returnValue)) return;
    const id = kind?.id ?? crypto.randomUUID();
    const changed = { id, name: $('kindName').value.trim(), text: $('kindText').value.trim() };
    const others = options.kinds.filter((other) => other.id !== id);
    const place = kind ? options.kinds.findIndex((other) => other.id === id) : others.length;
    try {
      await setOptions({ kinds: returnValue === 'delete' ? others : others.toSpliced(place, 0, changed) });
    } catch {
      showError(t('This browser could not save your kind of summary. It works until you close the page.'));
    }
    if (!kind && own) $('own').value = ''; // It is part of the new kind now.
    listKinds(returnValue === 'delete' ? 'notes' : OWN + id);
    $('style').dispatchEvent(new Event('change'));
  };
  dialog.showModal();
}

export function setUpKinds(app) {
  $('kindNew').addEventListener('click', () => edit(undefined, app));
  $('kindChange').addEventListener('click', () => edit(chosenKind(), app));
  // Spaces alone are not a name.
  for (const id of ['kindName', 'kindText']) {
    $(id).addEventListener('input', () => $(id).setCustomValidity(''));
  }
  $('kindSave').addEventListener('click', () => {
    for (const id of ['kindName', 'kindText']) $(id).setCustomValidity($(id).value.trim() ? '' : t('Please fill this in.'));
  });
}
