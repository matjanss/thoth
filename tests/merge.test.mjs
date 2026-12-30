import test from 'node:test';
import assert from 'node:assert/strict';
import { gapsOf, joinMeetings, joinPeaks, joinReceipts, joinSpeakers, overlap, readFrames } from '../site/merge.js';
import { momentsOf, momentText } from '../site/moments.js';
import { cleanMeeting } from '../site/package.js';

const at = Date.parse('2026-12-30T10:00:00Z');
const said = (start, text, speaker) => ({ start, end: start + 2, text, speaker, words: [{ start, end: start + 2, text, speaker }] });
const first = {
  id: 'a', at, created: at, duration: 600, source: 'Recording 1', title: 'Weekly', names: { 0: 'Anna', 1: 'Bram' }, model: 'nano', elapsed: 60,
  segments: [said(1, 'Hello.', 0), said(5, 'Hi.', 1)], marks: [{ at: 5 }], notes: 'Call Joost', noted: [{ text: 'Call Joost', at: 7 }],
  tags: [{ name: 'web', auto: true }], summary: { text: 'One' },
};
const second = {
  id: 'b', at: at + 720000, created: at + 1, duration: 300, source: 'Recording 2', names: { 0: 'bram ', 2: 'Cem' }, model: 'nano', elapsed: 30, follows: 'a',
  segments: [said(2, 'We go on.', 0), said(9, 'Fine.', 1), said(12, 'Bye.', 2)], offRecord: [{ start: 3, end: 4 }], tags: [{ name: 'Web' }], notes: 'Buy cake',
};

test('the time between two parts is silence, unless it is long or unknown', () => {
  assert.deepEqual(gapsOf([first, second]), [{ after: 0, seconds: 120, silence: 120 }]);
  assert.deepEqual(gapsOf([first, { ...second, at: at + 7200000 }]), [{ after: 0, seconds: 6600, silence: 0 }]);
  assert.deepEqual(gapsOf([first, { ...second, at: undefined }]), [{ after: 0, seconds: undefined, silence: 0 }]);
  assert.equal(overlap([first, second]), false);
  assert.equal(overlap([first, { ...second, at: at + 60000 }]), true);
});

test('people with the same name become one, and the others stay apart', () => {
  const { names, maps } = joinSpeakers([first, second]);
  assert.deepEqual(names, { 0: 'Anna', 1: 'Bram', 3: 'Cem' });
  assert.deepEqual([...maps[1]], [[0, 1], [1, 2], [2, 3]]);
});

test('everything in the later part moves along', () => {
  const { item, extra } = joinMeetings([first, second], [0, 720], [600, 1020]);
  assert.deepEqual(item.segments.map(({ start, speaker }) => [start, speaker]), [[1, 0], [5, 1], [722, 1], [729, 2], [732, 3]]);
  assert.deepEqual(item.segments[2].words[0], { start: 722, end: 724, text: 'We go on.', speaker: 1 });
  assert.deepEqual(item.offRecord, [{ start: 600, end: 720, gap: true, away: 120 }, { start: 723, end: 724 }]);
  assert.equal(momentText(momentsOf(item)[1]), 'Not recorded, 2 min');
  assert.deepEqual([item.at, item.duration, item.elapsed, item.model, item.joined, item.summary], [at, 1020, 90, 'nano', true, undefined]);
  assert.deepEqual([extra.title, extra.notes, extra.follows], ['Weekly', 'Call Joost\n\nBuy cake', undefined]);
  assert.deepEqual(extra.tags, [{ name: 'Web' }]);
  assert.equal(first.segments[0].start, 1);
});

test('a prepared meeting gives its agenda, and the recording keeps its summary', () => {
  const plan = { id: 'p', created: 1, when: at - 9e6, duration: 0, source: 'Planned meeting', title: 'Go or no-go', agenda: 'Budget', segments: [], date: '' };
  const { item, extra } = joinMeetings([plan, first], [0, 0], [0, 600]);
  assert.deepEqual([item.source, item.at, item.summary.text, item.offRecord, item.joined], ['Recording 1', at, 'One', undefined, undefined]);
  assert.deepEqual([extra.title, extra.agenda, extra.when], ['Go or no-go', 'Budget', undefined]);
});

test('only a meeting that Thoth recorded completely has a time that nobody can change', () => {
  const { item, extra } = joinMeetings([first, { ...second, at: undefined }], [0, 600], [600, 900]);
  assert.deepEqual([item.at, extra.when], [undefined, at]);
  assert.equal(momentText(momentsOf(item)[1]), 'Not recorded');
});

test('receipts are added up, but only if every part has one', () => {
  const one = { from: 5, to: 9, sites: { x: { count: 1, files: ['a'] } }, content: 0, taken: [{ at: 8, what: 'b' }] };
  const two = { from: 1, to: 3, sites: { x: { count: 2, files: ['a', 'c'] } }, content: 1 };
  assert.deepEqual(joinReceipts([one, two]), { from: 1, to: 9, sites: { x: { count: 3, files: ['a', 'c'] } }, content: 1, taken: [{ at: 8, what: 'b' }] });
  assert.equal(joinReceipts([one, undefined]), undefined);
});

test('a gap survives a ZIP file', () => {
  const { offRecord, joined } = cleanMeeting({ format: 'thoth-meeting', id: 'a', segments: [], joined: true, offRecord: [{ start: 1, end: 1, gap: true, away: 9000 }] });
  assert.deepEqual([offRecord, joined], [[{ start: 1, end: 1, gap: true, away: 9000 }], true]);
});

// MPEG 1, layer 3, 128 kbit/s, 48 kHz, mono: 384 bytes and 24 ms a frame
const frame = (fourth = 0xc0, text = '') => {
  const bytes = new Uint8Array(384);
  bytes.set([0xff, 0xfb, 0x94, fourth]);
  bytes.set(new TextEncoder().encode(text), 21);
  return bytes;
};
const file = (...frames) => Uint8Array.from(frames.flatMap((one) => [...one]));

test('the frames of an MP3 are counted, without a header or half a frame', () => {
  const found = readFrames(file(frame(0xc0, 'Info'), frame(), frame(), frame().subarray(0, 100)));
  assert.deepEqual([found.rate, found.start, found.end], [48000, 384, 1152]);
  assert.ok(Math.abs(found.seconds - 0.048) < 1e-9);
  assert.equal(readFrames(file(frame(), frame(0x00))), undefined); // The second is stereo.
  assert.equal(readFrames(new Uint8Array(900)), undefined);
});

test('the waveform keeps its place, with nothing in the gap', () => {
  const levels = joinPeaks([{ peaks: [1, 0.5], start: 0, end: 20 }, { peaks: [0.25, 0.75], start: 30, end: 40 }], 4);
  assert.deepEqual([...levels], [1, 0.5, 0, 0.75]);
});
