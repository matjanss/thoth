// The kinds of summary and the levels of detail in the settings: the two lists, and the window to write one in. They are
// kept with the options of the archive, in this browser. What they hold is in summary-kinds.js.
import { t } from './i18n.js';
import { options, setOptions } from './archive.js';
import { $, element, icon } from './dom.js';
import { instructions } from './summary.js';
import { listOf, original, withItem, withoutItem, withOriginals } from './summary-kinds.js';

let app; // { ask, showError, onChange }

// The list of choices on the Summary tab, and what is chosen if that is gone
const SELECTS = { kinds: { id: 'style', fallback: 'notes' }, levels: { id: 'detail', fallback: 'normal' } };
const chosen = (what) => listOf(what, options).find(({ value }) => value === $(SELECTS[what].id).value) ?? listOf(what, options)[0];
export const chosenKind = () => chosen('kinds');
export const chosenLevel = () => chosen('levels');

export function showChoices(what, value = $(SELECTS[what].id).value) {
  const select = $(SELECTS[what].id);
  const items = listOf(what, options);
  const own = element('optgroup', '', { label: t('Your own') });
  own.append(...items.filter((item) => item.own).map((item) => new Option(item.name, item.value)));
  select.replaceChildren(...items.filter((item) => !item.own).map((item) => new Option(item.name, item.value)), ...(own.children.length ? [own] : []));
  select.value = value;
  if (select.selectedIndex < 0) select.value = SELECTS[what].fallback;
  if (select.selectedIndex < 0) select.value = usable(items)[0].value;
}

// The kind that fills in rough notes is not there for every meeting, so it can't be the only one.
const usable = (items) => items.filter(({ id }) => id !== 'filled');

async function save(what, changes) {
  const select = $(SELECTS[what].id);
  const before = select.value;
  try {
    await setOptions(changes);
  } catch {
    app.showError(t('This browser could not save this change. It works until you close the page.'));
  }
  showChoices(what);
  showItems(what);
  app.onChange();
  if (select.value !== before) select.dispatchEvent(new Event('change'));
}

// The lists in the settings

const LISTS = { kinds: 'kindList', levels: 'levelList' };

function rowButton(name, label, onclick, props) {
  const node = element('button', '', { type: 'button', className: 'quiet', title: label, ariaLabel: label, onclick, ...props });
  node.append(icon(name));
  return node;
}

function showItems(what) {
  const items = listOf(what, options);
  $(LISTS[what]).replaceChildren(...items.map((item) => {
    const row = element('li', '');
    const last = item.id !== 'filled' && usable(items).length === 1;
    const about = item.own ? t('your own') : item.changed ? t('changed') : '';
    const name = element('span', item.name);
    if (about) name.append(' ', element('span', about, { className: 'muted' }));
    row.append(
      name,
      rowButton('pen', t`Change “${item.name}”`, () => edit(what, item)),
      // A copy of the kind that fills in notes would not get the notes.
      rowButton('copy', t`Copy “${item.name}”`, () => edit(what, { ...item, id: undefined, name: t`${item.name} (copy)` }), { disabled: item.id === 'filled' }),
      rowButton('bin', t`Remove “${item.name}”`, () => remove(what, item), { disabled: last }),
    );
    return row;
  }));
  $(`${what}Reset`).hidden = !Object.keys(options.builtIn?.[what] ?? {}).length;
}

export function showSummarySettings() {
  showItems('kinds');
  showItems('levels');
}

async function remove(what, item) {
  // One that Thoth came with can be put back, but not what the user wrote.
  if ((item.own || item.changed) && !(await app.ask({ title: t`Remove “${item.name}”?`, text: t('The text you wrote for it is gone then. Summaries that are already there stay as they are.'), yes: t('Remove') }))) return;
  await save(what, withoutItem(what, options, item.id));
}

async function putBack(what) {
  const changed = Object.values(options.builtIn[what]).some(Boolean);
  if (changed && !(await app.ask({ title: t('Put back what Thoth came with?'), text: t('Your changes to these texts are gone then. The ones you made yourself stay.'), yes: t('Put back') }))) return;
  await save(what, withOriginals(what, options));
}

// The window to write one in. An item without an id is new.

let open; // { what, id }

// What is filled in now
function filledIn() {
  const item = { id: open.id ?? crypto.randomUUID(), name: $('kindName').value.trim(), text: $('kindText').value.trim() };
  if (open.what === 'levels') return item;
  const boxes = [...$('kindLevels').querySelectorAll('textarea')];
  return {
    ...item,
    task: $('kindTask').value.trim(),
    headings: $('kindHeadings').checked,
    times: !$('kindNoTimes').checked,
    // Texts for a level that was removed stay, in case it comes back.
    levels: Object.fromEntries([...Object.entries(open.levels), ...boxes.map((box) => [box.dataset.level, box.value.trim()])].filter(([, text]) => text)),
  };
}

function edit(what, item) {
  open = { what, id: item.id, levels: item.levels ?? {} };
  $('kindWhole').open = false; // Its list of levels or kinds is still that of the item before.
  fillIn(item);
  const isKind = what === 'kinds';
  $('kindTitle').textContent = isKind ? (item.id ? t('Change this kind of summary') : t('New kind of summary')) : item.id ? t('Change this detail level') : t('New detail level');
  document.querySelectorAll('.onlyKind').forEach((node) => (node.hidden = !isKind));
  $('kindTextLabel').textContent = isKind ? t('What has to be in it') : t('How much detail');
  $('kindText').rows = isKind ? 9 : 4;
  $('kindTextHint').hidden = isKind;
  $('kindOriginal').hidden = !item.id || item.own;
  $('kindSome').open = isKind && !item.own && Object.keys(open.levels).length > 0;
  $('kindTry').replaceChildren(...listOf(isKind ? 'levels' : 'kinds', options).map(({ name, value }) => new Option(name, value)));
  $('kindTry').value = isKind ? chosenLevel().value : chosenKind().value;
  $('kindTryLabel').textContent = isKind ? t('Detail level') : t('Kind of summary');
  $('kindDialog').returnValue = '';
  $('kindDialog').showModal();
  $('kindDialog').scrollTop = 0;
}

function fillIn({ name = '', task = '', text = '', headings, times, levels = {} }) {
  $('kindName').value = name;
  $('kindTask').value = task;
  $('kindText').value = text;
  $('kindHeadings').checked = Boolean(headings);
  $('kindNoTimes').checked = times === false;
  $('kindLevels').replaceChildren(...listOf('levels', options).map((level) => {
    const label = element('label', level.name, { className: 'field' });
    const box = element('textarea', '', { rows: 4, maxLength: 6000, value: levels[level.id] ?? '', placeholder: t('Empty: the text above') });
    box.dataset.level = level.id;
    label.append(box);
    return label;
  }));
  for (const id of ['kindName', 'kindText']) $(id).setCustomValidity('');
  showWhole();
}

// Everything the model gets to read before the transcript, with the texts as they are filled in
function showWhole() {
  if (!$('kindWhole').open) return;
  const item = filledIn();
  const other = listOf(open.what === 'kinds' ? 'levels' : 'kinds', options).find(({ value }) => value === $('kindTry').value);
  const [kind, level] = open.what === 'kinds' ? [item, other] : [other, item];
  $('kindRequest').textContent = instructions({ kind, level, times: true }).trim();
}

export function setUpKinds(given) {
  app = given;
  for (const what of ['kinds', 'levels']) {
    showChoices(what);
    $(`${what}Reset`).addEventListener('click', () => putBack(what));
  }
  $('kindAdd').addEventListener('click', () => edit('kinds', { headings: true }));
  $('levelAdd').addEventListener('click', () => edit('levels', {}));
  $('kindOriginal').addEventListener('click', () => {
    open.levels = {};
    fillIn(original(open.what, open.id));
  });
  $('kindDialog').addEventListener('input', () => {
    for (const id of ['kindName', 'kindText']) $(id).setCustomValidity('');
    showWhole();
  });
  $('kindWhole').addEventListener('toggle', showWhole);
  $('kindDialog').addEventListener('close', () => {
    if ($('kindDialog').returnValue === 'save') save(open.what, withItem(open.what, options, filledIn()));
  });
  $('kindSave').addEventListener('click', () => {
    const name = $('kindName').value.trim();
    const taken = listOf(open.what, options).some((other) => other.id !== open.id && other.name.toLowerCase() === name.toLowerCase());
    $('kindName').setCustomValidity(!name ? t('Please fill this in.') : taken ? t('This name is already there.') : '');
    $('kindText').setCustomValidity($('kindText').value.trim() ? '' : t('Please fill this in.')); // Spaces alone are not a text.
  });
}
