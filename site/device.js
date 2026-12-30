// An iPad says that it is a Mac, but no Mac has a touch screen.
export const MOBILE = /iPhone|iPad|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
// Everything that is different on a phone follows this class. See "The pocket recorder" in style.css.
globalThis.document?.body.classList.toggle('phone', MOBILE);
// Safari, but not another browser that also names it. It can delete what a site stored after a week without a visit.
export const SAFARI = /Safari/.test(navigator.userAgent) && !/Chrom|Edg|Firefox|Android/.test(navigator.userAgent);
