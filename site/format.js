const pad = (n, width = 2) => String(n).padStart(width, '0');

export function timestamp(seconds) {
  const s = Math.floor(seconds);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

export function shortTime(seconds) {
  const text = timestamp(seconds);
  return text.startsWith('00:') ? text.slice(3) : text;
}

function subtitleTime(seconds, separator) {
  const ms = Math.round(seconds * 1000);
  return `${timestamp(ms / 1000)}${separator}${pad(ms % 1000, 3)}`;
}

const MAX_CHARS = 84;
const MAX_SECONDS = 6;
const PAUSE_SECONDS = 0.7;
const NO_SPACES = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]$/u;

// Groups timed words into subtitles. A segment without word times becomes one subtitle.
export function buildCues(segments) {
  const cues = [];
  for (const segment of segments) {
    if (!segment.words?.length) {
      cues.push({ start: segment.start, end: segment.end, text: segment.text });
      continue;
    }
    let cue;
    for (const { text, start, end } of segment.words) {
      const full =
        !cue ||
        /[.!?。!?]["'”’)]?$/.test(cue.text) ||
        start - cue.end > PAUSE_SECONDS ||
        end - cue.start > MAX_SECONDS ||
        cue.text.length + text.length + 1 > MAX_CHARS;
      if (full) {
        cue = { start, end, text };
        cues.push(cue);
      } else {
        cue.text += (NO_SPACES.test(cue.text) ? '' : ' ') + text;
        cue.end = end;
      }
    }
  }
  return cues;
}

// The last subtitle that has started, or -1.
export function cueIndexAt(cues, seconds) {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (cues[middle].start <= seconds) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

export const toText = (segments) => segments.map((s) => s.text).join('\n\n');

export const countWords = (segments) => toText(segments).match(/\S+/g)?.length ?? 0;

export const toSrt = (cues) =>
  cues
    .map((c, i) => `${i + 1}\n${subtitleTime(c.start, ',')} --> ${subtitleTime(c.end, ',')}\n${c.text}\n`)
    .join('\n');

const escapeVtt = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const toVtt = (cues) =>
  `WEBVTT\n\n${cues
    .map((c) => `${subtitleTime(c.start, '.')} --> ${subtitleTime(c.end, '.')}\n${escapeVtt(c.text)}\n`)
    .join('\n')}`;

// The file that gets uploaded to Mistral by hand.
export function toMarkdown({ source, date, segments }) {
  return [
    '# Meeting transcript',
    '',
    `- Source: ${source}`,
    `- Transcribed: ${date}`,
    '- Speakers: not labelled yet',
    '',
    ...segments.map((s) => `[${timestamp(s.start)}] ${s.text}\n`),
  ].join('\n');
}
