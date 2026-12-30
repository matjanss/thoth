// The receipt of a meeting: which addresses Thoth contacted while it worked on it, whether anything was sent along, and
// what the user took out of Thoth. Kept with the meeting as { from, to, sites: { host: { count, files } }, content, taken }.
import { timestamp } from './format.js';
import * as meetings from './meetings.js';
import { watchNetwork } from './witness.js';

const FILES = 40; // Names per site
const TAKEN = 50;

const seen = []; // Since the page was opened
let blind = false;
export function noteContact({ address, at, content, blind: unseen }) {
  if (unseen) blind = true;
  else seen.push({ address, at, content });
}
export const startWatching = () => watchNetwork(noteContact);

// Adds the requests between two moments to a receipt.
export function addRequests(receipt, requests, from, to) {
  const { sites = {}, content = 0, taken = [] } = receipt ?? {};
  const result = { ...receipt, from: receipt?.from ?? from, to, sites: structuredClone(sites), content, taken };
  const start = Math.max(from, receipt?.to ?? 0); // Nothing counts twice.
  for (const { address, at, content: more } of requests) {
    if (at < start || at > to) continue;
    if (more) {
      result.content++;
      continue;
    }
    const { host, pathname } = new URL(address);
    const site = (result.sites[host] ??= { count: 0, files: [] });
    site.count++;
    const file = pathname.split('/').at(-1) || 'the page';
    if (!site.files.includes(file) && site.files.length < FILES) site.files.push(file);
  }
  return result;
}

// A receipt is no change to the meeting, so copies of it stay up to date.
const keep = (id, receipt) => meetings.update(id, { receipt, changed: meetings.get(id).changed });

export async function closeReceipt(id, from) {
  await new Promise((resolve) => setTimeout(resolve, 200)); // The browser reports requests a moment later.
  const meeting = meetings.get(id);
  if (!meeting || blind) return;
  await keep(id, addRequests(meeting.receipt, seen, from, Date.now()));
}

export async function noteTaken(id, what) {
  const meeting = meetings.get(id);
  if (!meeting) return;
  const taken = [...(meeting.receipt?.taken ?? []), { at: Date.now(), what }].slice(-TAKEN);
  await keep(id, { ...meeting.receipt, taken });
}

export const headline = ({ content }) => (content ? 'Something was sent: see the receipt' : '0 bytes of this meeting sent');

const moment = (at) => new Date(at).toLocaleString();

export function receiptText({ title, duration = 0 }, { from, to, sites, content, taken }, home) {
  const hosts = Object.entries(sites);
  const total = hosts.reduce((sum, [, { count }]) => sum + count, 0);
  const describe = (host) => (host === home ? 'files of Thoth itself' : /(^|\.)(huggingface\.co|hf\.co)$/.test(host) ? 'models, after your yes. It passes requests on to its download servers, *.hf.co' : 'not expected');
  return [
    'THOTH',
    'Receipt for one meeting',
    '',
    title,
    `Length  ${timestamp(duration)}`,
    `From    ${moment(from)}`,
    `To      ${moment(to)}`,
    '',
    `Audio sent             ${content ? 'see below' : '0 bytes'}`,
    `Text sent              ${content ? 'see below' : '0 bytes'}`,
    `Requests for files     ${total}`,
    `Requests with content  ${content}`,
    ...(content ? ['', 'Thoth doesn’t send content anywhere, so this should not happen.'] : []),
    ...hosts.flatMap(([host, { count, files }]) => ['', `${host}: ${count}, ${describe(host)}`, ...files.map((file) => `  ${file}`)]),
    '',
    'Taken out by you',
    ...(taken?.length ? taken.map(({ at, what }) => `  ${moment(at)}  ${what}`) : ['  Nothing']),
    '',
    'A request for a file tells a site your internet address, your browser type and which file.',
    'Thoth counts only its own requests. A call goes through its own service, and a synchronised folder through its cloud.',
    'Thoth wrote this receipt itself. To check it, open the network panel of your browser (F12), or go offline: Thoth keeps working.',
  ].join('\n');
}
