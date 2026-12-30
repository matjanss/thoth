import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessKind, opensAs, readText } from '../site/documents.js';
import { CATEGORIES, labelRequest, readLabels, suggestLabels, termsOf } from '../site/labels.js';
import { guessNames, plannedCleanup, withoutPeople } from '../site/privacy.js';
import { cleanMeeting } from '../site/package.js';
import { makeZip } from '../site/zip.js';

const say = (language, ...texts) => texts.map((text, i) => ({ start: i * 5, end: i * 5 + 4, text, speaker: i % 2, language }));

const budget = say('nl',
  'Goedemorgen allemaal, laten we beginnen met de begroting voor volgend jaar.',
  'De kosten van het magazijn zijn hoger dan de begroting. Ik heb het Pieter gevraagd.',
  'Dan moeten we de investering in het magazijn uitstellen.',
  'De omzet valt mee, dus de marge blijft gelijk. Pieter kijkt naar de facturen.',
  'Het magazijn heeft ook een nieuwe heftruck nodig, zegt Pieter.');
const technical = say('en',
  'The database migration failed last night because the firewall blocked the server.',
  'We should repeat the migration on the test server first.',
  'The API is slow as well. I think the API needs a cache.',
  'Fine, the release waits until the database is stable. The API comes after that.');

test('puts Dutch and English meetings in a category', () => {
  assert.equal(suggestLabels({ segments: budget }).category, 'Finance');
  assert.equal(suggestLabels({ segments: technical }).category, 'Technical');
});

test('gives no category when nothing points to one', () => {
  const { category } = suggestLabels({ segments: say('en', 'Hello, can you hear me?', 'Yes, I can hear you fine.') });
  assert.equal(category, undefined);
});

test('tags are subjects, not names of people', () => {
  const { tags } = suggestLabels({ segments: budget, names: { 0: 'Anna' } });
  assert.ok(tags.includes('magazijn'), tags.join());
  assert.ok(!tags.some((tag) => /pieter|anna/i.test(tag)), tags.join());
  assert.ok(termsOf({ segments: technical }).some(([word]) => word === 'API'));
});

test('learns from what the user chose, and knows a series by its title', () => {
  const own = [...CATEGORIES, { name: 'Tuinclub', words: '' }];
  const club = say('nl', 'De rozen en de tulpen moeten gesnoeid.', 'De tulpen staan bij de vijver.', 'En de rozen bij de vijver ook.', 'Rozen snoeien doen we zaterdag.');
  const before = { title: 'Tuin 12 maart', category: 'Tuinclub', categoryBy: 'user', terms: termsOf({ segments: club }), tags: [{ name: 'rozen' }] };
  const again = say('nl', 'Hebben de rozen luis?', 'De tulpen wel, bij de vijver.', 'De rozen en de vijver zien er goed uit.');
  const found = suggestLabels({ segments: again }, [before, { terms: termsOf({ segments: budget }) }], own);
  assert.equal(found.category, 'Tuinclub');
  assert.ok(found.tags.includes('rozen'));
  assert.equal(suggestLabels({ segments: say('nl', 'Ja.'), title: 'Tuin 9 april' }, [before], own).category, 'Tuinclub');
});

test('reads the labels of a language model, also with text around them', () => {
  const labels = readLabels('Here you go:\n```json\n{"title": "Budget 2027", "category": "finance", "tags": ["magazijn", 3]}\n```', CATEGORIES);
  assert.deepEqual(labels, { title: 'Budget 2027', category: 'Finance', tags: ['magazijn'] });
  assert.equal(readLabels('I cannot do that', CATEGORIES), undefined);
  assert.match(labelRequest('x', CATEGORIES), /Project, Team/);
});

test('a name does not go on in the next line', () => {
  assert.deepEqual(guessNames(['## Summary\n\nThe launch stays.', 'I will ask Thomas\nDaan agrees.']).map(({ name }) => name), ['Thomas']);
});

test('guesses names, but not days, languages or the start of a sentence', () => {
  const names = guessNames(['Morgen belt Jan de Boer met Marieke. Dat gaat in het Engels, op Maandag.', 'Ik sprak Marieke gisteren.']).map(({ name }) => name);
  assert.deepEqual(names.sort(), ['Jan de Boer', 'Marieke']);
});

test('takes people out of the text, the subtitles, the summary and the title', () => {
  const words = 'Dag Anna de Vries, bel Jan op 06-1234 5678.'.split(' ').map((text, i) => ({ text, start: i, end: i + 1, speaker: 1 }));
  const meeting = {
    title: 'Gesprek met Anna', names: { 0: 'Anna de Vries', 1: 'Bram', 2: 'Anna de Vries' }, tags: [{ name: 'anna' }, { name: 'budget' }],
    summary: { text: 'Bram belt Jan (jan@bedrijf.nl) voor Anna’s plan.' },
    parked: [{ text: 'Jan vraagt Anna', done: 3, by: 'b' }],
    ticked: [{ text: 'Bram belt Jan', done: 4, by: 'b' }], agenda: 'Plan van Anna 5 min', noted: [{ text: 'Jan?', at: 3 }],
    segments: [
      { text: 'Dag Anna de Vries, bel Jan op 06-1234 5678.', words, speaker: 1, start: 0, end: 9 },
      { text: 'Doe ik, Bram. IBAN is NL91 ABNA 0417 1643 00.', speaker: 0, start: 9, end: 12 },
      { text: 'Op 29-12-2026 om 14.30.', speaker: 2, start: 12, end: 14 },
    ],
  };
  const clean = withoutPeople(meeting, ['Jan']);
  assert.equal(clean.segments[0].text, 'Dag Speaker 1, bel Person A op [number].');
  assert.equal(clean.segments[0].words.map(({ text }) => text).join(' '), 'Dag Speaker 1, bel Person A op [number].');
  assert.deepEqual([clean.segments[0].words[1].start, clean.segments[0].words[1].end], [1, 4]);
  assert.equal(clean.segments[1].text, 'Doe ik, Speaker 2. IBAN is [account number].');
  assert.equal(clean.segments[2].text, 'Op 29-12-2026 om 14.30.');
  assert.equal(clean.segments[2].speaker, 0, 'speakers with one name stay one person');
  assert.equal(clean.summary.text, 'Speaker 2 belt Person A ([e-mail address]) voor Speaker 1’s plan.');
  assert.equal(clean.title, 'Gesprek met Speaker 1');
  assert.deepEqual(clean.parked, [{ text: 'Person A vraagt Speaker 1', done: 3, by: 'b' }]);
  assert.deepEqual([clean.ticked, clean.agenda, clean.noted], [[{ text: 'Speaker 2 belt Person A', done: 4, by: 'b' }], 'Plan van Speaker 1 5 min', undefined]);
  assert.deepEqual(clean.tags, [{ name: 'budget' }]);
  assert.doesNotMatch(JSON.stringify(clean), /Anna|Bram|Jan|Vries/i);
});

test('cleaning up follows the rules, and leaves alone what is kept', () => {
  const day = 24 * 60 * 60 * 1000;
  const rules = { sound: '0', names: '30', all: '90' };
  const steps = plannedCleanup({ words: 5, recording: 'r' }, rules, 0);
  assert.deepEqual(steps, [{ what: 'sound', at: 0 }, { what: 'names', at: 30 * day }, { what: 'all', at: 90 * day }]);
  assert.deepEqual(plannedCleanup({ words: 5, recording: 'r', keep: true }, rules, 0), []);
  assert.deepEqual(plannedCleanup({ words: 0, recording: 'r' }, rules, 0).map(({ what }) => what), ['all'], 'a recording without a transcript stays');
  assert.deepEqual(plannedCleanup({ words: 5 }, { sound: '', names: '', all: '' }, 0), []);
});

test('reads Word documents, and lets no web page open inside Thoth', async () => {
  const xml = '<w:document><w:p><w:r><w:t>1. Begroting &amp; planning</w:t></w:r></w:p><w:p><w:t>2. Rondvraag</w:t></w:p></w:document>';
  const docx = await makeZip([{ name: 'word/document.xml', blob: new Blob([xml]) }]);
  assert.equal(await readText(docx, 'Agenda.docx'), '1. Begroting & planning\n2. Rondvraag');
  assert.equal(await readText(new Blob(['%PDF']), 'a.pdf'), undefined);
  assert.equal(await readText(new Blob(['nonsense']), 'a.docx'), undefined);
  assert.equal(guessKind('Agenda MT.docx'), 'agenda');
  assert.equal(opensAs('a.PDF'), 'application/pdf');
  for (const name of ['a.html', 'a.svg', 'a.constructor', 'a']) assert.equal(opensAs(name), undefined);
});

test('takes over only what belongs in a meeting from a file', () => {
  const raw = { format: 'thoth-meeting', version: 1, id: 'a', segments: [{ start: '1', text: 5, speaker: 'x', words: [{ text: 'hoi', start: 1, end: 2 }] }], names: { 0: 'Anna', x: 'y' }, tags: [null, { name: 'a' }].slice(1), saved: { name: 'x' }, when: 1e99 };
  const meeting = cleanMeeting(raw);
  assert.deepEqual(meeting.segments, [{ start: 0, end: 0, text: '5', words: [{ start: 1, end: 2, text: 'hoi' }] }]);
  assert.deepEqual(meeting.names, { 0: 'Anna' });
  assert.equal(meeting.saved, undefined);
  assert.equal(meeting.when, undefined);
  assert.throws(() => cleanMeeting({ id: 'a', segments: [] }), /damaged/);
  assert.throws(() => cleanMeeting({ ...raw, version: 2 }), /newer/);
});
