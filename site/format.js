export function timestamp(seconds) {
  const s = Math.floor(seconds);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

// The file that gets uploaded to Mistral by hand.
export function toMarkdown(segments, { source, date }) {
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
