// The page is translated before the app starts, because the app uses texts from the page and has many of its own.
import { t, translatePage } from './i18n.js';

await translatePage();
// Another site that shows Thoth inside a page of its own could trick somebody into clicking. sw.js forbids it too, but only
// after the first visit.
if (globalThis.top !== globalThis.self) {
  document.body.replaceChildren(t('Thoth doesn’t work inside another page. Open it in a tab of its own.'));
  await new Promise(() => {});
}
document.documentElement.translate = false; // Only now, because Thoth itself skips what has this.
// Video calls between browsers can reach any address, and Thoth never makes them. Not every browser knows the rule in index.html.
for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) delete globalThis[name];
await (await import('./terms.js')).askAgreement();
// Before the app starts, because everything it shows can be in that folder.
await (await import('./home-door.js')).openHome();
await import('./app.js');
