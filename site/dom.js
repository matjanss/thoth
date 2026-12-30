// Small helpers for the page.
import { decimals, t } from './i18n.js';

export const $ = (id) => document.getElementById(id);
export const element = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
export const megabytes = (bytes) => (bytes < 1e9 ? t`${Math.round(bytes / 1e6)} MB` : t`${decimals(bytes / 1e9, 1)} GB`);

export function download(content, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: 'text/plain' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
