import { loadSettings } from './store.js';

// An iPad says that it is a Mac, but no Mac has a touch screen.
export const HANDHELD = /iPhone|iPad|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const SMALLEST = 600; // The short side of a tablet's screen, in CSS pixels. An iPhone can also say that it is a Mac.
export const TABLET = HANDHELD && !/iPhone/.test(navigator.userAgent) && Math.min(globalThis.screen?.width ?? 0, globalThis.screen?.height ?? 0) >= SMALLEST;
export const IPHONE = HANDHELD && !/Android/.test(navigator.userAgent); // Or an iPad
// Whether Thoth is a pocket recorder here. On a tablet, the user can choose the full version, as on a computer.
export const MOBILE = HANDHELD && !(TABLET && loadSettings().fullVersion === true);
// Everything that is different on a phone follows this class. See "The pocket recorder" in style.css.
globalThis.document?.body.classList.toggle('phone', MOBILE);
// Safari, but not another browser that also names it. It can delete what a site stored after a week without a visit.
export const SAFARI = /Safari/.test(navigator.userAgent) && !/Chrom|Edg|Firefox|Android/.test(navigator.userAgent);
