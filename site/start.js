// The page is translated before the app starts, because the app uses texts from the page and has many of its own.
import { translatePage } from './i18n.js';

await translatePage();
await import('./app.js');
