// Makes the pictures in docs/images, with a made-up meeting and stand-ins for the models. So no model is downloaded.
// The site here is the dev version, and the manual describes the stable one. So give the picture of something that is only in
// dev a name that starts with "new-", and don't make the others again until dev is promoted.
// Usage: scripts/get-libraries.sh, then node docs/screenshots.mjs [names of pictures]
// Needs Playwright with Chromium, and Python with Pillow to make the files small.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2);
const site = fileURLToPath(new URL('../site/', import.meta.url));
const images = fileURLToPath(new URL('images/', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'thoth-pictures-'));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

// Stand-ins for the two workers with the models

const speechWorker = `
let live, count = 0;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const LINES = ${JSON.stringify([
    ['mic', 'Good morning everyone. Shall we start with where we are with the relaunch?'],
    ['call', 'Yes. The new design is approved, and the first five pages are built.'],
    ['call', 'The search still needs work. It is too slow on a phone.'],
    ['mic', 'How much time does that take, do you think?'],
    ['call', 'About a week, if the test server is ready on Thursday.'],
    ['mic', 'Then we keep the launch on the first of February.'],
  ])};
const part = async ([track, text], i) => {
  const words = text.split(' ').map((word, n) => ({ text: word, start: i * 5 + n * 0.3, end: i * 5 + n * 0.3 + 0.28 }));
  postMessage({ type: 'segment', start: i * 5, end: i * 5 + 4.8, text, words, language: 'en', speaker: live ? undefined : track === 'mic' ? 0 : 1, ...(live?.isCall && { track }) });
};
self.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    if (data.download) {
      postMessage({ type: 'loading', loaded: 187e6, total: 446e6 });
      await wait(3000);
    }
    postMessage({ type: 'ready', gpu: 'apple metal-3', dtype: 'q4f16', speakers: true });
  } else if (data.type === 'transcribe') {
    postMessage({ type: 'speakers', done: 1 });
    for (let i = 0; i < 4; i++) {
      postMessage({ type: 'part', index: i, count: 5 });
      await wait(400);
      if (i < 3) part(LINES[i], i);
    }
  } else if (data.type === 'liveStart') {
    live = data;
    for (const [i, line] of LINES.entries()) {
      await wait(5000);
      part(line, i);
    }
  }
};`;

const summaryWorker = `
self.onmessage = async ({ data }) => {
  if (data.type !== 'write') return;
  postMessage({ type: 'reading', done: 1 });
  if (/search the transcripts for/.test(data.request)) {
    postMessage({ type: 'text', text: 'launch, February, date' });
    postMessage({ type: 'done' });
    return;
  }
  if (/about several meetings/.test(data.request)) {
    const [, number] = data.request.match(/# Meeting (\\d+): Website relaunch: weekly/);
    postMessage({ type: 'text', text: '- The launch stays on 1 February. [' + number + ', 00:51]\\n- Daan makes the search faster before that. [' + number + ', 00:35]' });
    postMessage({ type: 'done' });
    return;
  }
  postMessage({ type: 'text', text: ${JSON.stringify('## Summary\n\nThe relaunch of the website is on track for 1 February. The design is approved and five pages are built. The search is still too slow on phones.\n\n## Decisions\n\n- The launch stays on 1 February. [03:12]\n- The old news')} });
};`;

const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html');
  const send = (body) => response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain' }).end(body);
  if (path === '/worker.js') send(speechWorker);
  else if (path === '/writer.js') send(summaryWorker);
  else if (path === '/sw.js') response.writeHead(404).end();
  else {
    try {
      send(readFileSync(join(site, path)));
    } catch {
      response.writeHead(404).end();
    }
  }
});
await new Promise((resolve) => server.listen(0, resolve));
const home = `http://localhost:${server.address().port}/`;

// The made-up meetings. Runs in the page, and uses Thoth's own code to store them.

const meetings = {
  main: {
    title: 'Website relaunch: weekly meeting', days: 0, minutes: 105, source: 'Call', names: { 0: 'Sanne', 1: 'Daan', 2: 'Priya' }, call: true,
    category: 'Project', tags: ['website', '*search', '*launch'], notes: 'Send the notes to Priya before Friday.',
    lines: [
      [0, 'Good morning. Three things today: where we are with the new pages, the search, and the date of the launch. Daan, can you start?'],
      [1, 'Sure. The design is approved, and the first five pages are built. Home, products, news, contact and the page for vacancies. The texts for the products are still the old ones.'],
      [2, 'I am writing those now. You will have the first half on Wednesday, and the rest early next week.'],
      [0, 'Good. And the search?'],
      [1, 'That is my worry. It works, but on a phone it takes four seconds before you see anything. I think we load the whole list of products at once, and we should not.'],
      [2, 'Do people use the search on a phone at all?'],
      [1, 'They do. More than half of the searches come from a phone, so it has to be fast before the launch.'],
      [0, 'How long do you need for that?'],
      [1, 'About a week, if the test server is ready on Thursday.'],
      [0, 'I will ask Thomas to make sure it is. Then we keep the launch on the first of February. Does everyone agree?'],
      [2, 'Agreed. Then I will also tell the customers in the newsletter of January.'],
      [1, 'Fine by me. One more thing: de oude nieuwsberichten, nemen we die mee of niet?', 'nl'],
      [0, 'Alleen die van de laatste twee jaar. De rest gaat naar het archief.', 'nl'],
      [1, 'Clear. That saves me a day.'],
    ],
    summary: `## Summary

The relaunch of the website is on track for 1 February. The design is approved and five pages are built. The search is still too slow on phones and has to be fixed before the launch.

## Decisions

- The launch stays on 1 February. [01:26]
- Only the news of the last two years moves to the new website. The rest goes to the archive. [01:52]

## Action items

| Action | Owner | Deadline | Time |
| --- | --- | --- | --- |
| Make the search faster on phones | Daan | Before the launch | [01:17] |
| Have the test server ready | Sanne | Thursday | [01:26] |
| Write the texts for the products | Priya | First half on Wednesday | [00:27] |
| Announce the launch in the newsletter | Priya | January | [01:34] |

## Open questions

- None.`,
    documents: [['Agenda website relaunch.docx', 'agenda'], ['Notes template.docx', 'template'], ['Design pages.pdf', 'document']],
  },
  others: [
    { title: 'Team meeting December', days: 1, minutes: 47, names: { 0: 'Sanne', 1: 'Bram', 2: 'Fatima', 3: 'Joost', 4: 'Priya' }, category: 'Team', tags: ['*rooster', '*vakantie'], summary: '## Samenvatting\n\nHet rooster voor de feestdagen is rond.', lines: [[0, 'We beginnen met het rooster voor de feestdagen. Wie is er tussen kerst en oud en nieuw?', 'nl'], [1, 'Ik ben er de hele week.', 'nl'], [2, 'Ik heb vakantie tot en met de vierde.', 'nl']] },
    { title: 'Interview: test server', days: 4, minutes: 31, names: { 0: 'Sanne', 1: 'Lars' }, category: 'Technical', tags: ['*server', 'website'], lines: [[0, 'Which servers do we have at the moment?'], [1, 'Two. The search runs on the older one, and that is why it is slow at busy times.'], [0, 'Can we move it before the launch?'], [1, 'Yes, that is one evening of work.']] },
    { source: 'Recording 10/12/2026, 16:02:11', days: 5, minutes: 22, lines: [] },
    { title: 'Budget 2027', days: 13, minutes: 64, names: { 0: 'Sanne', 1: 'Helena' }, category: 'Finance', tags: ['budget'], keep: true, summary: '## Summary\n\nThe budget for 2027 is agreed.', lines: [[0, 'The budget for next year. The website takes the largest part of the costs.'], [1, 'Most of that is for the relaunch, and it does not come back the year after.']] },
    { title: 'Customer panel, second round', days: 27, minutes: 88, silent: true, category: 'Customer', tags: ['*panel', 'website'], anonymised: true, lines: [[0, 'What did you look for when you came to the website?'], [1, 'The opening hours. I could not find them on my phone, so I used the search.']] },
    { title: 'Website relaunch: kick-off', days: 41, minutes: 56, names: { 0: 'Sanne', 1: 'Daan', 2: 'Priya' }, category: 'Project', tags: ['website', '*design'], summary: '## Summary\n\nThe project starts, with a launch in February.', lines: [[0, 'Welcome to the kick-off. We want a new website in February.'], [1, 'Then the design has to be ready in December.']] },
  ],
  planned: { source: 'Planned meeting', title: 'Website relaunch: go or no-go', days: -6, minutes: 0, planned: true, category: 'Project', tags: ['website'], documents: [['Agenda go or no-go.docx', 'agenda'], ['Notes template.docx', 'template']], lines: [] },
};

async function fillArchive({ main, others, planned }, texts) {
  const { save, update, putDocument } = await import('./meetings.js');
  const archive = await import('./archive.js');
  const { putRecording } = await import('./recordings.js');
  const { toMp3 } = await import('./mp3.js');
  const { peaks } = await import('./audio.js');
  const { readText } = await import('./documents.js');
  await archive.setOptions({ signer: 'Sanne’s laptop' });
  // Sound with the rhythm of speech, for the waveform
  const soundOf = (seconds, seed) => {
    const samples = new Float32Array(seconds * 16000);
    let random = seed;
    const next = () => ((random = (random * 16807) % 2147483647) / 2147483647);
    for (let at = 0; at < samples.length;) {
      const length = Math.round((0.12 + next() * 0.35) * 16000);
      const level = next() < 0.22 ? 0.01 : 0.12 + next() * 0.5;
      for (let i = 0; i < length && at + i < samples.length; i++) samples[at + i] = level * Math.sin((Math.PI * i) / length) * Math.sin(i * (0.05 + level * 0.05));
      at += length;
    }
    return samples;
  };
  const add = async (item, index) => {
    const id = crypto.randomUUID();
    const start = new Date();
    start.setDate(start.getDate() - item.days);
    start.setHours(item.days ? 9 + (index * 2) % 7 : 10, item.days ? (index % 2) * 30 : 0, 0, 0);
    const at = start.getTime();
    let time = 1.5;
    const segments = item.lines.map(([speaker, text, language = 'en']) => {
      const words = text.split(' ').map((word) => {
        const from = time;
        time += 0.12 + word.length * 0.045;
        return { text: word, start: from, end: time - 0.03, speaker };
      });
      time += 0.9;
      return { start: words[0].start, end: words.at(-1).end, text, words, language, speaker, ...(item.call && { track: speaker === 0 ? 'mic' : 'call' }) };
    });
    const duration = item === main ? Math.ceil(time) : item.minutes * 60;
    const source = item.source ? (item.source === 'Call' ? `Call ${new Date(at).toLocaleString()}` : item.source) : `Recording ${new Date(at).toLocaleString()}`;
    const recording = item.planned || item.silent ? undefined : crypto.randomUUID();
    const facts = {};
    if (recording) {
      const samples = soundOf(item === main ? duration : 20, 7 + index);
      const blob = await toMp3(samples, 16000);
      await putRecording({ id: recording, blob, peaks: peaks(samples, 2000), seconds: duration });
      facts.seal = await archive.sealRecording({ name: source, at, duration, mp3: blob }, id);
      facts.bytes = duration * 16000; // As large as a real one
    }
    await save({
      id, source, date: new Date(at).toLocaleString(), duration, segments, names: item.names ?? {}, model: 'nano', recording,
      elapsed: item === main ? duration / 9.4 : duration / 9, ...(item.planned ? {} : { at }),
      ...(item.summary && { summary: { text: item.summary, by: 'Gemma 4 E2B', date: new Date(at + 7.5e6).toLocaleString(), seconds: 94 } }),
    }, {
      ...facts, title: item.title, category: item.category, categoryBy: item === main ? undefined : 'user', keep: item.keep, notes: item.notes,
      tags: (item.tags ?? []).map((name) => (name.startsWith('*') ? { name: name.slice(1), auto: true } : { name })),
      ...(item.planned && { when: at }), ...(item.anonymised && { anonymised: at }),
    });
    for (const [name, kind] of item.documents ?? []) {
      const blob = new Blob([Uint8Array.from(texts[name] ?? [37, 80, 68, 70])]);
      await putDocument({ id: crypto.randomUUID(), meeting: id, name, kind, use: kind !== 'document', added: at, text: await readText(blob, name), blob });
    }
    if (item.days > 10) await update(id, { copied: Date.now() + 1000 });
    return id;
  };
  const ids = [];
  for (const [i, item] of [main, ...others, planned].entries()) ids.push(await add(item, i));
  return ids;
}

// A small Word file: a ZIP with one part, without checksums because Thoth's reader and this script are its only readers.
function word(paragraphs) {
  const name = Buffer.from('word/document.xml');
  const plain = Buffer.from(`<w:document><w:body>${paragraphs.map((text) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  const data = deflateRawSync(plain);
  const numbers = (list) => Buffer.concat(list.map(([value, size]) => {
    const buffer = Buffer.alloc(size);
    buffer.writeUIntLE(value, 0, size);
    return buffer;
  }));
  const common = [[20, 2], [0, 2], [8, 2], [0, 2], [0, 2], [0, 4], [data.length, 4], [plain.length, 4], [name.length, 2], [0, 2]];
  const local = Buffer.concat([numbers([[0x04034b50, 4], ...common]), name, data]);
  const central = Buffer.concat([numbers([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [0, 4]]), name]);
  return [...local, ...central, ...numbers([[0x06054b50, 4], [0, 2], [0, 2], [1, 2], [1, 2], [central.length, 4], [local.length, 4], [0, 2]])];
}
const agenda = word(['1. New pages', '2. Search', '3. Date of the launch']);
const texts = {
  'Agenda website relaunch.docx': agenda,
  'Agenda go or no-go.docx': agenda,
  'Notes template.docx': word(['Progress', 'Decisions', 'Action items']),
};

// Sound with the rhythm of speech, for the microphone
function speech(seconds) {
  const samples = new Int16Array(seconds * 48000);
  let random = 11;
  const next = () => ((random = (random * 16807) % 2147483647) / 2147483647);
  for (let from = 0; from < samples.length;) {
    const length = Math.round((0.12 + next() * 0.35) * 48000);
    const level = next() < 0.22 ? 0.01 : 0.1 + next() * 0.4;
    for (let i = 0; i < length && from + i < samples.length; i++) samples[from + i] = 32767 * level * Math.sin((Math.PI * i) / length) * Math.sin(i * 0.02);
    from += length;
  }
  const head = Buffer.alloc(44);
  head.write('RIFF');
  head.writeUInt32LE(36 + samples.byteLength, 4);
  head.write('WAVEfmt ', 8);
  [[16, 4], [1, 2], [1, 2], [48000, 4], [96000, 4], [2, 2], [16, 2]].reduce((place, [value, size]) => head.writeUIntLE(value, place, size), 16);
  head.write('data', 36);
  head.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([head, Buffer.from(samples.buffer)]);
}
const microphone = join(temp, 'microphone.wav');
writeFileSync(microphone, speech(100));

// The browser

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${microphone}`, '--auto-select-desktop-capture-source=Entire screen'],
});

// What a laptop has and this computer may not: a graphics chip, 16 GB of memory, a folder to pick, and office hours.
function pretend({ now, gpu }) {
  const RealDate = Date;
  const shift = now - RealDate.now();
  globalThis.Date = class extends RealDate {
    constructor(...rest) {
      if (rest.length) super(...rest);
      else super(RealDate.now() + shift);
    }
    static now() {
      return RealDate.now() + shift;
    }
  };
  const size = 4 * 2 ** 30;
  const adapter = { features: new Set(['shader-f16']), limits: { maxBufferSize: size, maxStorageBufferBindingSize: size }, info: {} };
  Object.defineProperty(navigator, 'gpu', { value: gpu ? { requestAdapter: async () => adapter } : undefined });
  Object.defineProperty(navigator, 'deviceMemory', { value: 16 });
  globalThis.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Thoth meetings', { create: true });
}

async function storeModels(sizes) {
  const cache = await caches.open('transformers-cache');
  for (const [url, bytes] of sizes) await cache.put(url, new Response('x', { headers: { 'content-length': String(bytes) } }));
}
const { MODELS, partsOf } = await import('../site/models.js');
const at = (key, file) => `https://huggingface.co/${MODELS[key].repo}/resolve/main/onnx/${file}`;
const stored = [
  [at('nano', 'encoder_model_q4f16.onnx_data'), 290239210], [at('nano', 'decoder_model_merged_q4f16.onnx_data'), 80740352],
  [at('speakers', 'model_q4f16.onnx_data'), 73076608],
  ...partsOf(MODELS.gemmaSmall).map(({ url, start, end }) => [url, end - start]),
];

const contexts = [];
async function open({ agreed = true, asked = true, models = true, filled = true, ready = true, settings = {}, dark = false, width = 1360, height = 850, gpu = true, phone = false, bypassCSP = false, now = '2026-12-15T11:48:00+01:00' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, locale: 'en-GB', timezoneId: 'Europe/Amsterdam', colorScheme: dark ? 'dark' : 'light',
    permissions: ['microphone', 'clipboard-read', 'clipboard-write'], acceptDownloads: true, bypassCSP,
    ...(phone && { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1', isMobile: true, hasTouch: true }),
  });
  contexts.push(context);
  await context.addInitScript(pretend, { now: Date.parse(now), gpu });
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('In the page:', error.message));
  await page.goto(home);
  await page.evaluate((all) => localStorage.setItem('thoth-settings', JSON.stringify(all)), settings);
  // Or Thoth starts with its notice, and asks where to keep the meetings.
  await page.evaluate(async (names) => {
    const { saveChoice } = await import('./recordings.js');
    for (const name of names) await saveChoice(name, name === 'agreed' ? { version: 2, at: Date.now() } : true);
  }, [agreed && 'agreed', asked && 'placeAsked'].filter(Boolean));
  if (models) await page.evaluate(storeModels, stored);
  let ids = [];
  if (filled) ids = await page.evaluate(`(${fillArchive})(${JSON.stringify(meetings)}, ${JSON.stringify(texts)})`);
  await page.reload();
  if (!agreed) return { page, ids };
  await page.waitForFunction(() => !['unknown', undefined].includes(document.getElementById('speech').dataset.state));
  if (models && ready && gpu) {
    await page.evaluate(() => document.getElementById('setupOpen').click());
    await page.waitForSelector('[data-state=ready]', { state: 'attached' });
  }
  await page.waitForTimeout(300);
  return { page, ids };
}

const pictures = [];
async function picture(page, name, { part, clip, marks = [], pad = 0 } = {}) {
  if (only.length && !only.includes(name)) return;
  await page.evaluate((list) => {
    for (const [selector, number, side = 'left', shift = 0] of list) {
      const box = document.querySelector(selector).getBoundingClientRect();
      const mark = document.createElement('div');
      mark.className = 'docs-mark';
      mark.textContent = number;
      const x = { left: box.left - 9, right: box.right - 15, middle: box.left + box.width / 2 - 12 }[side];
      Object.assign(mark.style, { position: 'fixed', zIndex: 99, left: `${Math.max(3, x + shift)}px`, top: `${Math.max(3, box.top - 9)}px`, width: '24px', height: '24px', borderRadius: '50%', background: '#f5b942', color: '#2b1d00', font: '700 13px/24px sans-serif', textAlign: 'center', boxShadow: '0 0 0 2px #fff, 0 2px 6px #0006' });
      (document.querySelector(selector).closest('dialog') ?? document.body).append(mark); // An open dialog covers the rest.
    }
  }, marks);
  const file = join(temp, `${name}.png`);
  let area = clip;
  if (part) {
    const box = await page.locator(part).first().boundingBox();
    const { width, height } = page.viewportSize();
    const x = Math.max(0, box.x - pad);
    const y = Math.max(0, box.y - pad);
    area = { x, y, width: Math.min(width, box.x + box.width + pad) - x, height: Math.min(height, box.y + box.height + pad) - y };
  }
  await page.screenshot({ path: file, ...(area && { clip: area }) });
  await page.evaluate(() => document.querySelectorAll('.docs-mark').forEach((mark) => mark.remove()));
  pictures.push(name);
  console.log(name);
}
const settle = (page, ms = 300) => page.waitForTimeout(ms);
const wants = (...names) => !only.length || names.some((name) => only.includes(name));

// Start and download
if (wants('start', 'ask-download', 'downloading')) {
  const { page } = await open({ models: false, filled: false });
  await picture(page, 'start');
  await page.click('#setupOpen');
  await settle(page);
  await picture(page, 'ask-download', { part: '#ask', pad: 24 });
  await page.click('#askYes');
  await settle(page, 600);
  await picture(page, 'downloading', { part: '#downloading', pad: 12 });
}

if (wants('no-webgpu')) {
  const { page } = await open({ models: false, filled: false, gpu: false });
  await picture(page, 'no-webgpu', { clip: { x: 0, y: 0, width: 1360, height: 260 } });
}

// Recording
if (wants('recording-settings', 'recording', 'time-limit')) {
  const { page } = await open({ filled: false, height: 1050, settings: { source: 'tab', limit: '60' } });
  await page.click('#recordSettings summary');
  await settle(page);
  await picture(page, 'recording-settings', { part: '#capture', pad: 14 });
  await page.setViewportSize({ width: 1360, height: 850 });
  await page.selectOption('#source', 'mic');
  await page.selectOption('#limit', 'custom');
  await page.fill('#limitMinutes', '2');
  await page.click('#recordSettings summary');
  await page.click('#record');
  await settle(page, 12000);
  await picture(page, 'recording');
  if (wants('time-limit')) {
    await page.waitForFunction(() => !document.getElementById('limitNote').hidden, undefined, { timeout: 90000 });
    await settle(page);
    await picture(page, 'time-limit', { part: '#capture', pad: 14 });
  }
}

if (wants('transcribing')) {
  const { page } = await open({ filled: false });
  await page.click('#record');
  await settle(page, 16000);
  await page.click('#recordStop');
  await settle(page, 1700);
  await picture(page, 'transcribing');
}

if (wants('live-text')) {
  const { page } = await open({ filled: false, settings: { live: true, limit: '60' } });
  await page.click('#record');
  await settle(page, 28000);
  await picture(page, 'live-text');
}

// The transcript, its summary, the recordings and the settings
if (wants('window', 'transcript', 'download-menu', 'who-said-this', 'select-words', 'player', 'subtitles', 'summary-options', 'summary', 'external-service', 'recordings', 'details', 'searching', 'planned', 'several', 'save-as-file', 'check-same', 'check-changed', 'remove-names', 'settings-recording', 'clean-up-now', 'settings-clean-up', 'settings-categories', 'settings-models', 'add-from-file')) {
  const { page } = await open();
  await page.click('#history .open >> nth=0');
  await settle(page, 700);
  await picture(page, 'window', { marks: [['#record', 1], ['#recordSettings', 2], ['#libraryOpen', 3], ['#historyPanel', 4, 'right'], ['#settingsOpen', 5], ['#docsLink', 6], ['#back', 7], ['#textTab', 8, 'left', -16], ['#transcript > p', 9, 'left', -10], ['#speakers', 10], ['#downloads', 11], ['#more', 12], ['#play', 13]] });
  await picture(page, 'transcript', { part: 'main' });
  await page.click('#downloads summary');
  await settle(page);
  await picture(page, 'download-menu', { clip: { x: 700, y: 0, width: 660, height: 590 } });
  await page.keyboard.press('Escape');
  await page.click('#downloads summary');
  await page.click('#downloads summary');
  await page.click('#transcript .who >> nth=2');
  await settle(page);
  await picture(page, 'who-said-this', { part: '#who', pad: 24 });
  await page.click('#whoCancel');
  await page.evaluate(() => {
    const text = document.querySelectorAll('#transcript .said')[1].firstChild;
    const from = text.data.indexOf('The texts');
    getSelection().setBaseAndExtent(text, from, text, text.data.length);
  });
  await settle(page);
  await picture(page, 'select-words', { part: '#textView' });
  await page.evaluate(() => getSelection().removeAllRanges());
  await picture(page, 'player', { part: '#dock' });

  await page.click('#cueTab');
  await page.click('#cues li:nth-child(6) button');
  await settle(page);
  await picture(page, 'subtitles', { part: 'main' });

  // Summaries
  await page.click('#summaryTab');
  await settle(page);
  await picture(page, 'summary', { part: 'main' });
  await page.click('#summaryNew');
  await page.click('#summaryMore summary');
  await settle(page);
  await picture(page, 'summary-options', { part: 'main' });
  await page.selectOption('#writer', 'external');
  await page.evaluate(() => ((document.getElementById('summaryView').scrollTop = 0), (document.getElementById('summaryMore').open = false)));
  await settle(page);
  await picture(page, 'external-service', { part: 'main' });
  await page.selectOption('#writer', 'device');

  // Recordings
  await page.click('#libraryOpen');
  await settle(page);
  await page.locator('.meeting', { hasText: 'weekly meeting' }).click();
  await settle(page, 500);
  await picture(page, 'recordings');
  await page.click('#info .primary');
  await page.click('#detailsTab');
  await page.click('text=Check this recording');
  await settle(page, 700);
  await picture(page, 'details', { part: 'main' });
  await page.click('#back');
  await page.fill('#search', 'search phone');
  await settle(page, 900);
  await picture(page, 'searching', { part: 'main' });
  await page.fill('#search', '');
  await settle(page, 700);
  await page.locator('.meeting', { hasText: 'go or no-go' }).click();
  await settle(page, 500);
  await page.click('#info .primary');
  await settle(page, 500);
  await picture(page, 'planned', { part: 'main' });
  await page.click('#back');
  for (const title of ['weekly meeting', 'test server']) await page.locator('#meetings li', { hasText: title }).locator('input').check();
  await settle(page);
  await page.evaluate(() => (document.querySelector('.shelf .list').scrollTop = 0));
  await picture(page, 'several', { part: 'main' });
  await page.click('#markedNone');

  // Files
  await page.locator('.meeting', { hasText: 'weekly meeting' }).dblclick();
  await settle(page, 700);
  await page.click('#downloads summary');
  await page.click('#savePackage');
  await settle(page);
  await picture(page, 'save-as-file', { part: '#exportDialog', pad: 24 });
  const [saved] = await Promise.all([page.waitForEvent('download'), page.click('#exportStart')]);
  const zip = join(temp, saved.suggestedFilename());
  await saved.saveAs(zip);
  await page.setInputFiles('#checkFile', zip);
  await page.waitForSelector('#checkDialog[open]');
  await settle(page);
  await picture(page, 'check-same', { part: '#checkDialog', pad: 24 });
  await page.click('#checkDialog button');
  // Changes one word in the transcript of that ZIP
  const changed = join(temp, 'changed.zip');
  execFileSync('python3', ['-I', '-c', `
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as old, zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_STORED) as new:
    for item in old.infolist():
        data = old.read(item)
        if item.filename == 'transcript.md': data = data.replace(b'first of February', b'first of March')
        new.writestr(item.filename, data)
`, zip, changed]);
  await page.setInputFiles('#checkFile', changed);
  await page.waitForSelector('#checkDialog[open]');
  await settle(page);
  await picture(page, 'check-changed', { part: '#checkDialog', pad: 24 });
  await page.click('#checkDialog button');

  // Names
  await page.click('#more summary');
  await page.click('#removeNames');
  await settle(page, 500);
  await picture(page, 'remove-names', { part: '#namesDialog', pad: 24 });
  await page.keyboard.press('Escape');

  // Settings
  await page.click('#settingsOpen');
  await settle(page);
  await picture(page, 'settings-recording', { part: '#settingsDialog', pad: 16 });
  await page.click('[data-pane=privacy]');
  await page.selectOption('#plan', 'short');
  await page.waitForSelector('#ask[open]');
  await settle(page);
  await picture(page, 'clean-up-now', { part: '#ask', pad: 24 });
  await page.click('#askYes');
  await settle(page);
  await picture(page, 'settings-clean-up', { part: '#settingsDialog', pad: 16 });
  await page.click('[data-pane=categories]');
  await settle(page);
  await picture(page, 'settings-categories', { part: '#settingsDialog', pad: 16 });
  await page.click('[data-pane=models]');
  await settle(page);
  await picture(page, 'settings-models', { part: '#settingsDialog', pad: 16 });

  // The same file in another Thoth
  if (wants('add-from-file')) {
    const { page: other } = await open({ filled: false });
    await other.click('#libraryOpen');
    await other.setInputFiles('#importFile', zip);
    await other.waitForSelector('#importDialog[open]');
    await settle(other);
    await picture(other, 'add-from-file', { part: '#importDialog', pad: 24 });
  }
}

// Two panes of the settings, and the minutes
if (wants('settings-words', 'settings-extras')) {
  const { page } = await open({ settings: { words: 'SharePoint\nThomas, Tomas = Tomasz\nNorth wind = Northwind', bingo: true } });
  await page.click('#settingsOpen');
  for (const pane of ['words', 'extras']) {
    await page.click(`[data-pane=${pane}]`);
    await page.evaluate(() => document.activeElement.blur());
    await settle(page);
    await picture(page, `settings-${pane}`, { part: '#settingsDialog', pad: 16 });
  }
}
if (wants('minutes')) {
  const { page } = await open({ height: 1100 });
  await page.click('#history .open >> nth=0');
  await settle(page, 700);
  await page.click('#downloads summary');
  await page.click('#minutesOpen');
  await page.evaluate(() => document.activeElement.blur());
  await settle(page, 700);
  await picture(page, 'minutes', { part: '#minutesDialog', pad: 24 });
}

// The first question, copies and encryption
if (wants('notice')) {
  const { page } = await open({ agreed: false, models: false, filled: false, height: 1120 });
  await page.waitForSelector('#termsDialog[open]');
  await settle(page);
  await picture(page, 'notice', { part: '#termsDialog', pad: 24 });
}
if (wants('where')) {
  const { page } = await open({ asked: false, models: false, filled: false });
  await page.waitForSelector('#homeDialog[open]');
  await settle(page);
  await picture(page, 'where', { part: '#homeDialog', pad: 24 });
}
if (wants('settings-storage', 'encrypt', 'recovery-key', 'password')) {
  const { page } = await open({ height: 1420, models: false });
  await page.click('#settingsOpen');
  await page.click('[data-pane=storage]');
  await page.click('#copyOn');
  await page.evaluate(() => (document.getElementById('panes').style.height = '73rem')); // All of it in one picture
  await settle(page, 700);
  await picture(page, 'settings-storage', { part: '#settingsDialog', pad: 16 });
  await page.click('#encrypt');
  await settle(page);
  await picture(page, 'encrypt', { part: '#vaultDialog', pad: 24 });
  await page.fill('#vaultPassword', 'a few random words');
  await page.fill('#vaultAgain', 'a few random words');
  await page.press('#vaultAgain', 'Enter');
  await page.waitForSelector('#vaultKeyRow:not([hidden])');
  await settle(page);
  await picture(page, 'recovery-key', { part: '#vaultDialog', pad: 24 });
  await page.fill('#vaultEnd', (await page.textContent('#vaultKey')).slice(-6));
  await page.press('#vaultEnd', 'Enter');
  await page.waitForFunction(() => !document.getElementById('vaultDialog').open && !document.getElementById('homeDialog').open);
  await settle(page, 1500);
  await page.reload();
  await page.waitForSelector('#vaultDialog[open]');
  await settle(page);
  await picture(page, 'password', { part: '#vaultDialog', pad: 24 });
}

// Where the data is
if (wants('storage-folder')) {
  const { page } = await open({ height: 1240, models: false });
  await page.click('#settingsOpen');
  await page.click('[data-pane=storage]');
  await settle(page);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Storage.overrideQuotaForOrigin', { origin: new URL(home).origin, quotaSize: 1e11 });
  await page.click('#homeUse');
  await Promise.all([page.waitForEvent('load'), page.click('#askYes')]);
  await settle(page, 700);
  // The real size, without the real contents
  await page.evaluate(async (sizes) => {
    const { openModels } = await import('./model-files.js');
    const { modelPath } = await import('./home.js');
    const models = await openModels();
    let top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Thoth meetings');
    for await (const [name, handle] of top.entries()) if (name.startsWith('Thoth-data')) top = handle;
    for (const [url, bytes] of sizes) {
      await models.put(url, new Response('x', { headers: { 'content-length': '1' } }));
      const path = modelPath(url);
      let at = await top.getDirectoryHandle('models');
      for (const part of path.slice(0, -1)) at = await at.getDirectoryHandle(part);
      const writer = await (await at.getFileHandle(path.at(-1))).createWritable({ keepExistingData: true });
      await writer.truncate(bytes);
      await writer.close();
    }
  }, stored);
  await page.reload();
  await settle(page, 700);
  await page.click('#settingsOpen');
  await page.click('[data-pane=storage]');
  await page.evaluate(() => (document.getElementById('panes').style.height = '61rem')); // All of it in one picture
  await page.mouse.move(5, 5);
  await settle(page, 700);
  await picture(page, 'storage-folder', { part: '#settingsDialog', pad: 16 });
}

// The texts behind a summary
if (wants('settings-summary', 'kind', 'kind-levels', 'kind-whole', 'kind-original', 'level', 'summary-choices')) {
  const { page } = await open({ height: 1000 });
  const add = async (button, values) => {
    await page.click(button);
    for (const [id, value] of Object.entries(values)) await page.fill(`#${id}`, value);
  };
  await page.click('#history .open >> nth=0');
  await page.click('#settingsOpen');
  await page.click('[data-pane=summary]');
  await settle(page);

  await add('#kindAdd', {
    kindName: 'Board report', kindTask: 'Write a report of this meeting for the board, who were not there',
    kindText: 'In short: what the board has to know, in at most three sentences.\nMoney: every amount that was named, and what it is for.\nRisks: what can go wrong, with who keeps an eye on it if that was said.\nTo decide: a list of what the board has to decide, with the date by which it is needed.',
  });
  await settle(page);
  await page.evaluate(() => document.activeElement.blur());
  await picture(page, 'kind', { part: '#kindDialog', pad: 16, marks: [['#kindName', 1], ['#kindTask', 2], ['#kindText', 3], ['#kindHeadings', 4], ['#kindNoTimes', 5], ['#kindSome summary', 6], ['#kindWhole summary', 7]] });
  await page.click('#kindWhole summary');
  await settle(page);
  await page.evaluate(() => (document.getElementById('kindDialog').scrollTop = 9999));
  await settle(page);
  await picture(page, 'kind-whole', { part: '#kindDialog', pad: 16 });
  await page.click('#kindWhole summary');
  await page.click('#kindSome summary');
  await page.locator('#kindLevels textarea').first().fill('In short: what the board has to know, in one sentence.\nTo decide: a list of what the board has to decide.');
  await page.evaluate(() => (document.activeElement.blur(), (document.getElementById('kindDialog').scrollTop = 420)));
  await settle(page);
  await picture(page, 'kind-levels', { part: '#kindDialog', pad: 16 });
  await page.click('#kindSave');
  await settle(page);

  await add('#levelAdd', { kindName: 'For who was there', kindText: 'Leave out everything that the people in the meeting already know, such as the background. Give only what changed and what is new.' });
  await page.evaluate(() => document.activeElement.blur());
  await settle(page);
  await picture(page, 'level', { part: '#kindDialog', pad: 16 });
  await page.click('#kindSave');
  await settle(page);

  await page.click('#kindList li:nth-child(6) button');
  await page.fill('#kindTask', (await page.inputValue('#kindTask')).replace('businesslike and friendly', 'informal'));
  await page.evaluate(() => document.activeElement.blur());
  await settle(page);
  await picture(page, 'kind-original', { part: '#kindDialog', pad: 16 });
  await page.click('#kindSave');
  await settle(page);
  await page.evaluate(() => (Object.assign(document.getElementById('panes').style, { height: '60rem' }), (document.getElementById('panes').scrollTop = 0))); // Both lists in one picture
  await page.setViewportSize({ width: 1360, height: 1200 });
  await settle(page);
  await picture(page, 'settings-summary', { part: '#settingsDialog', pad: 16, marks: [['#kindList li:nth-child(1) button:nth-of-type(1)', 1, 'middle'], ['#kindList li:nth-child(1) button:nth-of-type(2)', 2, 'middle'], ['#kindList li:nth-child(1) button:nth-of-type(3)', 3, 'middle'], ['#kindAdd', 4], ['#kindsReset', 5], ['#levelAdd', 6]] });
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  await page.setViewportSize({ width: 1360, height: 850 });
  await page.click('#summaryTab');
  await page.click('#summaryNew');
  await page.selectOption('#style', { label: 'Board report' });
  await page.selectOption('#detail', { label: 'For who was there' });
  await page.click('#summaryMore summary');
  await settle(page);
  await picture(page, 'summary-choices', { part: 'main' });
}

if (wants('merge')) {
  const { page, ids } = await open();
  // A second part that began three minutes after the first was stopped
  await page.evaluate(async ([first, second]) => {
    const { get, update } = await import('./meetings.js');
    const { at, duration } = get(first);
    await update(second, { at: at + 1000 * (duration + 180), title: undefined, source: `Recording ${new Date(at + 1000 * (duration + 180)).toLocaleString()}` });
  }, [ids[0], ids[2]]);
  await page.click('#libraryOpen');
  for (const title of ['weekly meeting', 'Recording 15']) await page.locator('#meetings li', { hasText: title }).first().locator('input').check();
  await page.click('#markedMerge');
  await page.waitForSelector('#mergeDialog[open]');
  await settle(page);
  await picture(page, 'merge', { part: '#mergeDialog', pad: 24 });
}

if (wants('writing-summary')) {
  const { page } = await open();
  await page.click('#history .open >> nth=2');
  await page.click('#summaryTab');
  await page.click('#summarise');
  await settle(page, 1200);
  await picture(page, 'writing-summary', { part: 'main' });
}

if (wants('without-names')) {
  const { page } = await open();
  await page.click('#libraryOpen');
  await page.locator('.meeting', { hasText: 'weekly meeting' }).dblclick();
  await settle(page, 700);
  await page.click('#more summary');
  await page.click('#removeNames');
  await page.click('#namesDialog button[value=yes]');
  await settle(page, 1200);
  await picture(page, 'without-names', { part: 'main' });
}

if (wants('dark')) {
  const { page } = await open({ dark: true });
  await page.click('#history .open >> nth=0');
  await settle(page, 700);
  await picture(page, 'dark');
}

if (wants('ask-all')) {
  const { page } = await open();
  await page.click('#libraryOpen');
  await page.click('#askAllOpen');
  await page.fill('#askAllQuestion', 'When is the launch, and what has to be done first?');
  await page.click('#askAllGo');
  await page.waitForSelector('#allAnswers .sources');
  await settle(page, 500);
  await picture(page, 'ask-all', { part: '#askAll', pad: 12 });
}
if (wants('brief', 'desk')) {
  const { page, ids } = await open({ height: 1000 });
  await page.evaluate(async ([last, next]) => {
    const { update } = await import('./meetings.js');
    await update(next, { follows: last, planned: 30, agenda: 'New pages 5 min\nSearch 10 min\nDate of the launch' });
  }, [ids[0], ids.at(-1)]);
  await page.click('#libraryOpen');
  await page.locator('.meeting', { hasText: 'go or no-go' }).dblclick();
  await settle(page, 700);
  await picture(page, 'brief', { part: 'main' });
  await page.setViewportSize({ width: 1360, height: 850 });
  await page.click('#noTextGo');
  await page.waitForSelector('#desk', { state: 'visible' });
  await settle(page, 2000);
  await page.fill('#notepad', 'pages ok?\ntest server thursday');
  await page.click('#agendaNext');
  await settle(page, 4000);
  await picture(page, 'desk');
}
if (wants('moments', 'ask', 'bingo', 'receipt')) {
  const { page, ids } = await open({ settings: { bingo: true, price: true, phrases: 'launch\nnewsletter\nthe search\nserver\nphone\nweek\nsynergy\ncustomers\nbudget' } });
  await page.evaluate(async (id) => {
    const { load, save, get } = await import('./meetings.js');
    const at = Date.now() - 6e5;
    await save({
      ...(await load(id)), marks: [{ at: 56.5, note: 'Ask about the test server' }], offRecord: [{ start: 61, end: 64 }],
      answers: [{ question: 'Who makes the search faster, and how long does that take?', text: '- Daan makes it faster. It takes about a week. [00:53]\n- The test server has to be ready on Thursday. Sanne asks Thomas to see to that. [00:58]', by: 'Gemma 4 E2B', date: new Date(at).toLocaleString() }],
    }, { receipt: { from: at, to: at + 4e5, sites: { [location.host]: { count: 2, files: ['worker.js', 'mp3.js'] } }, content: 0, taken: [{ at: at + 5e5, what: 'Copied the transcript' }] }, changed: get(id).changed });
  }, ids[0]);
  await page.click('#history .open >> nth=0');
  await settle(page, 700);
  await page.evaluate(() => document.querySelector('.moment').scrollIntoView({ block: 'center' }));
  await page.locator('#transcript > p').nth(9).hover();
  await picture(page, 'moments', { part: 'main' });
  await page.click('#detailsTab');
  await page.locator('#details button', { hasText: 'sent' }).click();
  await settle(page);
  await page.evaluate((host) => {
    const text = document.getElementById('receipt');
    text.textContent = text.textContent.replace(host, 'matjanss.github.io');
  }, new URL(home).host);
  await picture(page, 'receipt', { part: '#receiptDialog', pad: 24 });
  await page.keyboard.press('Escape');
  await page.click('#askTab');
  await settle(page);
  await picture(page, 'ask', { part: 'main' });
  await page.click('#funTab');
  await settle(page);
  await picture(page, 'bingo', { part: '#funView' });
}
if (wants('map')) {
  const { page } = await open({ height: 1300 });
  await page.click('#history .open >> nth=0');
  await page.click('#summaryTab');
  await page.click('#mapToggle');
  await settle(page);
  await picture(page, 'map', { part: '#summaryMap', pad: 12 });
}
if (wants('fun')) {
  const { page, ids } = await open({ settings: { haiku: true, said: true, fortune: true, directness: 'rotterdam' } });
  await page.evaluate(async (id) => {
    const { load, save } = await import('./meetings.js');
    const by = { by: 'Gemma 4 E2B', date: new Date().toLocaleString() };
    await save({ ...(await load(id)), fun: {
      haiku: { ...by, text: 'Four seconds of search\nThe phone waits for an answer\nThe launch waits for spring' },
      said: { ...by, text: '| Said | Meant | Time |\n| --- | --- | --- |\n| “That is my worry.” | It is broken. | [00:29] |\n| “Fine by me.” | Can we go? | [01:10] |' },
    } });
  }, ids[0]);
  await page.click('#history .open >> nth=0');
  await page.click('#funTab');
  await page.click('#cookieGo');
  await settle(page, 700);
  await page.evaluate(() => (document.getElementById('funView').scrollTop = 0));
  await picture(page, 'fun', { part: 'main' });
}
if (wants('languages')) {
  const { page } = await open({ settings: { interface: 'nl' } });
  await page.click('#history .open >> nth=0');
  await settle(page, 700);
  await picture(page, 'languages');
}

if (wants('phone', 'phone-recording', 'phone-stopped', 'phone-send', 'phone-import', 'phone-imported', 'batch', 'match', 'matched')) {
  // The way from a phone to a computer, with the real files in between
  const share = () => {
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => Object.assign(new EventTarget(), { release: async () => {} }) } });
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => (globalThis.shared = { name: files[0].name, bytes: [...new Uint8Array(await files[0].arrayBuffer())] });
  };
  const send = async (page, name) => {
    await page.click('#sendOne');
    await page.waitForFunction(() => /^(Share|Save) the file$/.test(document.getElementById('exportStart').textContent));
    await settle(page);
    if (name) await picture(page, name);
    await page.click('#exportStart');
    await page.waitForFunction(() => globalThis.shared);
    const { name: file, bytes } = await page.evaluate(() => globalThis.shared);
    return { name: file, mimeType: 'application/zip', buffer: Buffer.from(bytes) };
  };
  // A whiteboard, as if photographed
  const board = (page, lines) => page.evaluate(async (list) => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: 1200, height: 800 });
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#8b8f94';
    paint.fillRect(0, 0, 1200, 800);
    paint.fillStyle = '#f8f9f7';
    paint.fillRect(50, 50, 1100, 700);
    list.forEach((line, i) => {
      paint.fillStyle = ['#1f4e8c', '#b3372b', '#26734d'][i % 3];
      paint.font = `${i ? 60 : 84}px "Comic Neue", "Bradley Hand", cursive`;
      paint.fillText(line, 120, 190 + i * 130);
    });
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, lines).then((bytes) => ({ name: 'image.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) }));
  const LINES = ['Launch: 1 February', 'Search < 1 second', 'Test server Thursday', 'Five pages left'];

  if (wants('phone', 'phone-recording', 'phone-stopped', 'phone-send', 'phone-import', 'phone-imported')) {
    const { page } = await open({ phone: true, ready: false, width: 390, height: 780 });
    await page.evaluate(share);
    await page.evaluate(async () => (await import('./archive.js')).setOptions({ signer: 'Sanne’s phone' }));
    await picture(page, 'phone');
    await page.click('#record');
    await page.waitForTimeout(7000);
    await page.setInputFiles('#cameraFile', await board(page, LINES));
    await page.waitForTimeout(5000);
    await page.click('#mark');
    await page.waitForTimeout(12000);
    await picture(page, 'phone-recording');
    await page.click('#recordStop');
    await page.waitForSelector('#sendOne', { state: 'visible' });
    await page.waitForTimeout(500);
    await picture(page, 'phone-stopped');
    const file = await send(page, 'phone-send');
    if (wants('phone-import', 'phone-imported')) {
      const { page: computer } = await open({ filled: false, height: 1150 });
      await computer.click('#libraryOpen');
      await computer.setInputFiles('#importFile', file);
      await computer.waitForSelector('#importDialog[open]');
      await settle(computer);
      await picture(computer, 'phone-import', { part: '#importDialog', pad: 24 });
      await computer.click('#importYes');
      await computer.waitForTimeout(6000); // The stand-in stops at part 4
      await computer.evaluate(() => (document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close()), document.querySelectorAll('#originalNote button:last-child').forEach((button) => button.click())));
      await computer.evaluate(() => (document.querySelector('#transcript').parentElement.scrollTop = 0, document.querySelector('#transcript > p').scrollIntoView()));
      await settle(computer, 700);
      await picture(computer, 'phone-imported', { part: 'main' });
    }
  }
  if (wants('batch', 'match', 'matched')) {
    const { page } = await open({ phone: true, ready: false, filled: false, width: 390, height: 780, now: '2026-12-15T10:00:20+01:00' });
    await page.evaluate(share);
    await page.click('#takePhotos');
    await page.click('#markNow');
    await page.fill('.moment input', 'Budget for the test server');
    await page.locator('.moment input').blur();
    await page.setInputFiles('#cameraFile', await board(page, LINES));
    await page.waitForSelector('#transcript figure img');
    await page.evaluate(() => scrollTo(0, 0));
    await settle(page, 500);
    await picture(page, 'batch');
    const file = await send(page);
    const { page: computer } = await open();
    await computer.click('#libraryOpen');
    await computer.setInputFiles('#importFile', file);
    await computer.waitForSelector('#matchDialog[open]');
    await settle(computer, 500);
    await picture(computer, 'match', { part: '#matchDialog', pad: 24 });
    await computer.click('#matchYes');
    await computer.waitForSelector('#transcript figure img');
    await computer.waitForTimeout(700);
    await computer.evaluate(() => document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close()));
    await computer.evaluate(() => document.querySelector('#transcript figure').scrollIntoView({ block: 'center' }));
    await settle(computer, 700);
    await picture(computer, 'matched', { part: 'main' });
  }
}
if (wants('off-record')) {
  const { page } = await open({ filled: false, settings: { price: true } });
  await page.click('#record');
  await settle(page, 9000);
  await page.keyboard.press('m');
  await page.click('#off');
  await settle(page, 4000);
  await picture(page, 'off-record');
}

// The header of the front page on GitHub
if (wants('header')) {
  const { page } = await open({ models: false, filled: false, width: 1280, height: 440, bypassCSP: true });
  await page.evaluate(() => {
    const art = document.querySelector('.art').outerHTML;
    document.body.innerHTML = `<div id="header"><div><p class="name"><img src="icon.svg" width="84" height="84" alt="">Thoth</p><p class="line1">Your meeting,<br>written down.</p><p class="line2">All local. No cloud. Nothing to install.</p></div>${art}</div>`;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      body { display: block; }
      #header { color-scheme: dark; box-sizing: border-box; width: 1280px; height: 440px; padding: 0 72px; display: grid; grid-template-columns: 1fr 540px; gap: 40px; align-items: center; color: #fff; background: radial-gradient(circle at 78% 45%, #17645b, #0d3835 55%, #082826); }
      #header .name { display: flex; align-items: center; gap: 20px; font-size: 52px; font-weight: 800; letter-spacing: -0.02em; }
      #header .name img { border-radius: 20px; }
      #header .line1 { font-size: 60px; line-height: 1.04; font-weight: 800; letter-spacing: -0.03em; margin-top: 26px; }
      #header .line2 { font-size: 23px; margin-top: 22px; color: #a9d8d0; }
      #header .art { width: 540px; margin: 0; }
      #header .art .sound { fill: #74d3c4; } #header .art .line { fill: #ffffff40; }
      #header .art .a { fill: #5fcfbf; } #header .art .b { fill: #f3957d; } #header .art .c { fill: #9db4fa; }`);
    document.adoptedStyleSheets = [sheet];
  });
  await settle(page, 500);
  await picture(page, 'header');
}

for (const context of contexts) await context.close();
await browser.close();
server.close();

execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
for name in sys.argv[3:]:
    Image.open(f'{sys.argv[1]}/{name}.png').convert('RGB').save(f'{sys.argv[2]}/{name}.webp', quality=88, method=6)
`, temp, images, ...pictures]);
