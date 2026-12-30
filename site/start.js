// The page is translated before the app starts, because the app uses texts from the page and has many of its own.
import { translatePage } from './i18n.js';

await translatePage();
document.documentElement.translate = false; // Only now, because Thoth itself skips what has this.
// Video calls between browsers can reach any address, and Thoth never makes them. Not every browser knows the rule in index.html.
for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) delete globalThis[name];
// Before the app starts, because everything it shows can be in that folder.
await (await import('./home-door.js')).openHome();
await import('./app.js');
