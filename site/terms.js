// The notice that the user has to agree to before anything else, with the choice of language. Also shown from Settings > About.
import { $ } from './dom.js';
import { INTERFACES, LOCALE, t } from './i18n.js';
import { loadChoice, saveChoice } from './recordings.js';
import { loadSettings, saveSettings } from './store.js';

const VERSION = 1; // One higher asks everybody again. Do that when the text changes in what it means.
const dialog = $('termsDialog');
const agreement = () => loadChoice('agreed').catch(() => undefined);

$('termsLanguage').append(...Object.entries(INTERFACES).map(([code, name]) => new Option(name, code)));
$('termsLanguage').value = document.documentElement.lang.split('-')[0];
$('termsLanguage').addEventListener('change', () => {
  saveSettings({ ...loadSettings(), interface: $('termsLanguage').value });
  location.reload();
});

function show(isQuestion) {
  for (const id of ['termsLanguageRow', 'termsCheck', 'termsYes']) $(id).hidden = !isQuestion;
  $('termsClose').hidden = $('termsWhen').hidden = isQuestion;
  dialog.showModal();
  dialog.scrollTop = 0;
}

// Resolves once the user has agreed. If this browser stores nothing, it asks every time.
export async function askAgreement() {
  if ((await agreement())?.version >= VERSION) return;
  $('termsAgree').checked = false;
  $('termsYes').disabled = true;
  $('termsAgree').onchange = () => ($('termsYes').disabled = !$('termsAgree').checked);
  await new Promise((resolve) => {
    let agreed = false;
    dialog.oncancel = (event) => event.preventDefault();
    dialog.onclose = () => agreed || dialog.showModal(); // A browser can close it at the second Escape.
    $('termsForm').onsubmit = (event) => {
      event.preventDefault();
      if (!$('termsAgree').checked) return;
      agreed = true;
      dialog.close();
      resolve();
    };
    show(true);
  });
  dialog.oncancel = dialog.onclose = $('termsForm').onsubmit = null;
  await saveChoice('agreed', { version: VERSION, at: Date.now() }).catch(() => {});
}

$('termsOpen').addEventListener('click', async () => {
  const { at } = (await agreement()) ?? {};
  $('termsWhen').textContent = at ? t`You agreed on ${new Date(at).toLocaleDateString(LOCALE, { dateStyle: 'long' })}.` : '';
  show(false);
});
