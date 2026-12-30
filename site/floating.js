// A small recorder in a window of its own that stays on top of other programs. Edge, Chrome and recent versions of
// Firefox can do this, Safari can't.
import { t } from './i18n.js';
import { icon } from './dom.js';

export const canFloat = () => 'documentPictureInPicture' in window;

// Opens the window, and returns { show, close }. `actions` holds what the buttons do.
export async function openFloating({ mark, off, stop, keydown }) {
  const pip = await documentPictureInPicture.requestWindow({ width: 340, height: 150 });
  const { document: page } = pip;
  page.documentElement.lang = document.documentElement.lang;
  page.documentElement.translate = false;
  page.title = 'Thoth';
  const style = page.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('style.css', location.href).href;
  page.head.append(style);
  page.body.className = 'floating';
  const button = (name, action, id) => {
    const node = page.createElement('button');
    node.type = 'button';
    node.id = id;
    const label = page.createElement('span');
    node.append(page.adoptNode(icon(name)), label);
    node.onclick = action;
    return { node, label };
  };
  const time = page.createElement('p');
  time.id = 'floatingTime';
  time.className = 'time';
  const note = page.createElement('p');
  note.id = 'floatingNote';
  const buttons = page.createElement('div');
  buttons.className = 'row';
  const marking = button('star', mark, 'floatingMark');
  const hiding = button('ear', off, 'floatingOff');
  const stopping = button('stop', stop, 'recordStop');
  marking.label.textContent = t('Mark');
  stopping.label.textContent = t('Stop');
  buttons.append(marking.node, hiding.node, stopping.node);
  // The icons are drawn from symbols, which have to be in the same document.
  page.body.append(document.querySelector('body > svg').cloneNode(true), time, note, buttons);
  page.addEventListener('keydown', keydown);
  return {
    show({ clock, isOff, text }) {
      if (time.textContent !== clock) time.textContent = clock;
      if (note.textContent !== text) note.textContent = text;
      page.body.classList.toggle('off', isOff);
      hiding.label.textContent = isOff ? t('Back on') : t('Off the record');
      marking.node.disabled = isOff;
    },
    close: () => pip.close(),
    onClose: (action) => pip.addEventListener('pagehide', action, { once: true }),
  };
}
