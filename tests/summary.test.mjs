import test from 'node:test';
import assert from 'node:assert/strict';
import { briefly, summaryRequest } from '../site/summary.js';
import { KINDS, LEVELS, listOf, withItem, withoutItem, withOriginals } from '../site/summary-kinds.js';

const transcript = {
  source: 'Anna de Vries.m4a',
  date: 'today',
  names: { 0: 'Anna', 1: 'Bram', 2: 'Anna' },
  segments: [
    { start: 0, text: 'Hoi Bram, zullen we beginnen?', speaker: 0, language: 'nl' },
    { start: 5, text: 'Ja.', speaker: 1, language: 'nl' },
    { start: 9, text: 'Mooi.', speaker: 2, language: 'nl' },
  ],
};
const fresh = { kinds: [], levels: [], builtIn: {} };
const kindOf = (id, all = fresh) => listOf('kinds', all).find((kind) => kind.id === id);
const levelOf = (id, all = fresh) => listOf('levels', all).find((level) => level.id === id);
const options = { kind: kindOf('notes'), level: levelOf('normal'), language: '', times: true, hideNames: false, own: '' };

test('every kind and level of detail gives its own complete request', () => {
  const requests = new Set();
  for (const kind of Object.keys(KINDS)) {
    for (const level of Object.keys(LEVELS)) {
      const request = summaryRequest(transcript, { ...options, kind: kindOf(kind), level: levelOf(level) });
      assert.doesNotMatch(request, /undefined/);
      assert.match(request, /Write in Dutch/);
      assert.match(request, /\[00:00:05\] \*\*Bram:\*\* Ja\./);
      requests.add(request);
    }
  }
  assert.equal(requests.size, 33);
});

test('language, times and own instructions', () => {
  const request = summaryRequest(transcript, { ...options, language: 'en', times: false, own: ' Budget first. ' });
  assert.match(request, /Write everything in British English/);
  assert.match(request, /Leave out the times/);
  assert.ok(request.indexOf('\nBudget first.\n') < request.indexOf('# Transcript'));
  assert.doesNotMatch(summaryRequest(transcript, options), /The user also asks/);
  assert.match(summaryRequest(transcript, { ...options, kind: kindOf('email') }), /Leave out the times/);
});

test('hidden names are gone everywhere, also from what was said', () => {
  const request = summaryRequest(transcript, { ...options, hideNames: true });
  assert.doesNotMatch(request, /Anna|Vries|\*\*Bram/);
  assert.match(request, /Hoi Speaker 2/);
  const all = summaryRequest(transcript, { ...options, hideNames: true, others: ['Karel Visser'], own: 'Vraag ANNA', documents: [{ kind: 'agenda', name: 'Bram', text: 'Annas plan, met visser' }], notes: 'bram belt', kind: kindOf('filled') });
  assert.doesNotMatch(all, /anna|bram|vries|karel/i);
  assert.match(all, /Speaker 1’s plan/);
  assert.match(request, /Speakers: Speaker 1, Speaker 2\n/);
  assert.match(request, /\*\*Speaker 1:\*\* Mooi/);
  assert.equal(transcript.segments[2].speaker, 2);
});

test('the request for a model on this computer is short', () => {
  const request = summaryRequest(transcript, { ...options, brief: true });
  assert.match(request, /\[00:00\] Anna: Hoi Bram, zullen we beginnen\?\n\[00:05\] Bram: Ja\./);
  assert.match(request, /such as \[12:34\]/);
  assert.ok(request.length < summaryRequest(transcript, options).length);
  assert.match(summaryRequest(transcript, { ...options, brief: true, times: false }), /\n\nAnna: Hoi Bram/);
});

test('turns of one speaker are joined for up to a minute', () => {
  const segments = [0, 35, 70].map((start) => ({ start, end: start + 20, text: `t${start}`, speaker: 0 }));
  assert.match(briefly({ segments, names: {} }, true), /\[00:00\] Speaker 1: t0 t35\n\[01:10\] Speaker 1: t70/);
  assert.match(briefly({ segments, names: {} }, false), /\nSpeaker 1: t0 t35 t70\n/);
});

const saved = (what, item, all = fresh) => ({ ...all, ...withItem(what, all, item) });

test('an own kind of summary says what the user wrote', () => {
  const all = saved('kinds', { id: '1', name: 'Board report', task: 'Write a report for the board.', text: 'Risks: what can go wrong\n\nMoney: every amount', headings: true, times: false, levels: { full: 'Everything: all of it' } });
  const request = summaryRequest(transcript, { ...options, kind: kindOf('1', all) });
  assert.match(request, /secretary of this meeting\. Write a report for the board, using/);
  assert.match(request, /in this order:\n\n1\. Risks: what can go wrong\n2\. Money: every amount\n\nLevel of detail[^\n]*: Give the main points/);
  assert.match(request, /Leave out the times/);
  assert.doesNotMatch(request, /undefined/);
  const full = summaryRequest(transcript, { ...options, kind: kindOf('1', all), level: levelOf('full') });
  assert.match(full, /1\. Everything: all of it\n/);
  assert.doesNotMatch(full, /Risks/);
});

test('an own kind from before there was a task still works', () => {
  const kind = kindOf('1', { kinds: [{ id: '1', name: 'Board report', text: 'Risks: what can go wrong' }] });
  assert.equal(kind.value, 'own:1');
  assert.match(summaryRequest(transcript, { ...options, kind }), /Write a “Board report” of this meeting, using[^]*\n1\. Risks: what can go wrong\n/);
});

test('a kind without headings is one instruction, also in several lines', () => {
  const kind = { id: '1', name: 'Tweet', task: '', text: 'Be short.', headings: false };
  assert.match(summaryRequest(transcript, { ...options, kind }), /any headings\. Be short\.\n/);
  const request = summaryRequest(transcript, { ...options, kind: { ...kind, text: 'Be short.\nBe kind.' } });
  assert.match(request, /has to be in it:\n\nBe short\.\nBe kind\.\n/);
  assert.doesNotMatch(request, /heading of its own/);
});

test('a template replaces the text of a built-in kind, but not what the user wrote', () => {
  const documents = [{ kind: 'template', name: 'T', text: 'Progress' }];
  assert.doesNotMatch(summaryRequest(transcript, { ...options, documents }), /Open questions: /);
  const all = saved('kinds', { ...kindOf('notes'), text: 'Risks: all' });
  assert.match(summaryRequest(transcript, { ...options, documents, kind: kindOf('notes', all) }), /template has a place for it:\n\nRisks: all\n/);
});

test('an own level goes along with every kind', () => {
  const all = saved('levels', { id: '2', name: 'Numbers', text: 'Give only the numbers.' });
  for (const id of Object.keys(KINDS)) assert.match(summaryRequest(transcript, { ...options, kind: kindOf(id, all), level: levelOf('2', all) }), /Level of detail[^\n]*: Give only the numbers\./);
});

test('of a changed built-in kind, only the difference is kept', () => {
  const kind = kindOf('notes');
  assert.deepEqual(withItem('kinds', fresh, kind), { builtIn: { kinds: {} } });
  const all = saved('kinds', { ...kind, name: 'Minutes' });
  assert.deepEqual(all.builtIn, { kinds: { notes: { name: 'Minutes' } } });
  assert.equal(kindOf('notes', all).changed, true);
  assert.equal(kindOf('notes', all).text, KINDS.notes.text);
  assert.deepEqual(saved('kinds', { ...kindOf('notes', all), name: KINDS.notes.name }, all).builtIn, { kinds: {} });
  assert.equal(kindOf('email', saved('kinds', { ...kindOf('email'), times: true })).times, true);
  assert.equal(kindOf('notes', saved('kinds', { ...kind, levels: {} })).levels.short, undefined);
});

test('removing, and putting back the original ones', () => {
  let all = saved('levels', { id: '2', name: 'Numbers', text: 'x' });
  all = { ...all, ...withoutItem('levels', all, 'short') };
  assert.deepEqual(listOf('levels', all).map(({ id }) => id), ['normal', 'full', '2']);
  all = { ...all, ...withOriginals('levels', all) };
  assert.deepEqual(listOf('levels', all).map(({ id }) => id), ['short', 'normal', 'full', '2']);
  all = { ...all, ...withoutItem('levels', all, '2') };
  assert.deepEqual(all.levels, []);
});

test('the parked part has a heading that Thoth can find again', () => {
  assert.match(summaryRequest(transcript, options), /heading “Geparkeerd”/);
  assert.match(summaryRequest(transcript, { ...options, language: 'fr' }), /Keep the English word “Parked”/);
  assert.doesNotMatch(summaryRequest(transcript, { ...options, language: 'en' }), /Geparkeerd|Keep the English/);
  assert.doesNotMatch(summaryRequest(transcript, { ...options, kind: kindOf('lecture') }), /arked|eparkeerd/);
});
