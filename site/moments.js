// What the user did during a meeting besides talking: marking a moment, and going off the record.
// `marks` is [{ at, note }] and `offRecord` is [{ start, end, quiet, paused }], in seconds from the start of the recording. With `quiet`, Thoth paused by itself.
// With `paused`, the user did so on a phone, where the button says that. With `gap`, nothing was recorded between two parts
// of a merged meeting, for `away` seconds if that is known, which can be longer than the silence in the recording.
import { t } from './i18n.js';

const BEFORE = 20; // People press the button after something was said.
const AFTER = 4;

export const lengthText = (seconds) => {
  const whole = Math.max(1, Math.round(seconds));
  return whole < 60 ? `${whole} s` : `${Math.floor(whole / 60)} min${whole % 60 ? ` ${whole % 60}` : ''}`;
};

// Both kinds in one list, by time.
export const momentsOf = ({ marks = [], offRecord = [] }) =>
  [...marks.map((mark) => ({ at: mark.at, mark })), ...offRecord.map((off) => ({ at: off.start, off }))].sort((a, b) => a.at - b.at);

const gapText = ({ away }) => (away === undefined ? t('Not recorded') : `${t('Not recorded')}, ${lengthText(away)}`);
export const momentText = ({ mark, off }) => (off?.gap ? gapText(off) : off ? `${off.quiet ? t('Paused, because nobody talked') : off.paused ? t('Paused') : t('Off the record')}, ${lengthText(off.end - off.start)}` : [t('Marked'), mark.note].filter(Boolean).join(': '));

// The number of turns that come before a moment.
export const turnsBefore = (segments, at) => {
  const index = segments.findIndex(({ start }) => start > at);
  return index < 0 ? segments.length : index;
};

// What was said around a mark.
export function around(segments, at) {
  const words = segments.flatMap((segment) => segment.words?.length ? segment.words : [segment]);
  return words.filter(({ start, end }) => end > at - BEFORE && start < at + AFTER).map(({ text }) => text).join(' ');
}
