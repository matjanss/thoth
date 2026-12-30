// The page is translated before the app starts, because the app uses texts from the page and has many of its own.
import { translatePage } from './i18n.js';

await translatePage();
// Before the app starts, because everything it shows can be in that folder.
await (await import('./home-door.js')).openHome();
await import('./app.js');
