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

const joinWords = (text, next) => text + (NO_SPACES.test(text) ? '' : ' ') + next;

// Splits a part of the transcript where the speaker changes.
export function splitTurns(part) {
  const { words, language } = part;
  if (!words.length) return [part];
  const turns = [];
  for (const word of words) {
    const turn = turns.at(-1);
    if (turn && turn.speaker === word.speaker) {
      turn.text = joinWords(turn.text, word.text);
      turn.end = word.end;
      turn.words.push(word);
    } else {
      turns.push({ start: word.start, end: word.end, text: word.text, words: [word], language, speaker: word.speaker });
    }
  }
  if (turns.length === 1) return [{ ...part, speaker: turns[0].speaker }];
  return turns;
}

export const speakerName = (speaker) => (speaker === undefined ? '' : `Speaker ${speaker + 1}`);

// Groups timed words into subtitles. A segment without word times becomes one subtitle.
export function buildCues(segments) {
  const cues = [];
  for (const segment of segments) {
    if (!segment.words?.length) {
      cues.push({ start: segment.start, end: segment.end, text: segment.text, speaker: segment.speaker });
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
        cue = { start, end, text, speaker: segment.speaker };
        cues.push(cue);
      } else {
        cue.text = joinWords(cue.text, text);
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

const withSpeaker = ({ speaker, text }) => (speaker === undefined ? text : `${speakerName(speaker)}: ${text}`);

export const toText = (segments) => segments.map(withSpeaker).join('\n\n');

export const countWords = (segments) => segments.reduce((sum, { text }) => sum + (text.match(/\S+/g)?.length ?? 0), 0);

export const countSpeakers = (segments) =>
  new Set(segments.map((s) => s.speaker).filter((speaker) => speaker !== undefined)).size;

export const toSrt = (cues) =>
  cues
    .map((c, i) => `${i + 1}\n${subtitleTime(c.start, ',')} --> ${subtitleTime(c.end, ',')}\n${withSpeaker(c)}\n`)
    .join('\n');

const escapeVtt = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const toVtt = (cues) =>
  `WEBVTT\n\n${cues
    .map((c) => {
      const voice = c.speaker === undefined ? '' : `<v ${speakerName(c.speaker)}>`;
      return `${subtitleTime(c.start, '.')} --> ${subtitleTime(c.end, '.')}\n${voice}${escapeVtt(c.text)}\n`;
    })
    .join('\n')}`;

// The file that gets uploaded to Mistral by hand.
export function toMarkdown({ source, date, segments }) {
  const speakers = countSpeakers(segments);
  return [
    '# Meeting transcript',
    '',
    `- Source: ${source}`,
    `- Transcribed: ${date}`,
    speakers ? `- Speakers: ${speakers}, recognised by voice and numbered in order of appearance` : '- Speakers: not labelled',
    '',
    ...segments.map((s) => `[${timestamp(s.start)}] ${s.speaker === undefined ? '' : `**${speakerName(s.speaker)}:** `}${s.text}\n`),
  ].join('\n');
}
