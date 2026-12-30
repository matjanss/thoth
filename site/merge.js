// Puts the parts of a meeting that was stopped by accident back together: when each part begins in the whole, the texts,
// and the sound. merge-meetings.js asks the user and stores the result.

export const LONGEST_GAP = 1800; // Seconds. A longer time between two parts doesn't become silence in the recording.
const OVERLAP = 5; // Seconds that the clocks of two devices may differ

// The time between the parts, which come in order. Each is { after, seconds, silence }: `seconds` is undefined if nobody
// knows it, and `silence` is how much of it goes into the recording. `after` is the index of the part before it.
export function gapsOf(parts) {
  return parts.slice(1).map((next, after) => {
    const { at, duration = 0 } = parts[after];
    const known = at !== undefined && next.at !== undefined;
    const seconds = known ? Math.max(0, (next.at - at) / 1000 - duration) : undefined;
    return { after, seconds, silence: seconds <= LONGEST_GAP ? seconds : 0 };
  });
}

// Two devices that recorded the same meeting are not parts that follow each other.
export const overlap = (parts) => parts.slice(1).some((next, i) => next.at !== undefined && parts[i].at !== undefined && next.at < parts[i].at + 1000 * ((parts[i].duration ?? 0) - OVERLAP));

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const unique = (list, isSame) => list.filter((item, i) => list.findIndex((other) => isSame(other, item)) === i);
const joined = (texts, between) => unique(texts.map((text) => text?.trim()).filter(Boolean), same).join(between) || undefined;
const shift = (item, by) => ({ ...item, start: item.start + by, end: item.end + by });

// Gives everybody a number of their own, except people with the same name. Speaker 1 in one part is not Speaker 1 in the
// next, because each part was labelled apart. Gives { names, maps }, with a Map from old to new numbers for each part.
export function joinSpeakers(parts) {
  const names = {};
  let count = 0;
  const maps = parts.map(({ segments = [], original = [], names: own = {} }) => {
    const known = Object.entries(names);
    const numbers = new Set([...segments, ...original].flatMap(({ speaker, words = [] }) => [speaker, ...words.map((word) => word.speaker)]).filter((speaker) => speaker !== undefined));
    return new Map([...numbers].sort((a, b) => a - b).map((speaker) => {
      const name = own[speaker]?.trim();
      const found = name && known.find(([, other]) => same(other, name));
      if (found) return [speaker, Number(found[0])];
      if (name) names[count] = name;
      return [speaker, count++];
    }));
  });
  return { names, maps };
}

const moved = (segments, by, map) => segments.map((segment) => {
  const renumber = (item) => (item.speaker === undefined ? shift(item, by) : { ...shift(item, by), speaker: map.get(item.speaker) });
  return { ...renumber(segment), ...(segment.words && { words: segment.words.map(renumber) }) };
});

// `parts` are meetings with their text, in order, `starts` is when each begins in the whole, and `ends` when it ends, in
// seconds. Gives what the merged meeting knows: { item, extra }, as for save() in meetings.js.
export function joinMeetings(parts, starts, ends) {
  const real = parts.filter(({ duration }) => duration);
  const first = real[0] ?? parts[0];
  const all = (key) => parts.flatMap((part) => part[key] ?? []);
  const timed = (key, move) => {
    const list = parts.flatMap((part, i) => (part[key] ?? []).map((entry) => move(entry, starts[i])));
    return list.length ? list : undefined;
  };
  const { names, maps } = joinSpeakers(parts);
  const texts = (get) => parts.flatMap((part, i) => moved(get(part) ?? [], starts[i], maps[i]));
  const segments = texts((part) => part.segments);
  const spoken = parts.filter((part) => part.segments?.length);
  const gaps = gapsOf(parts).filter(({ after, seconds }) => parts[after].duration && parts[after + 1].duration && !(seconds < 1))
    .map(({ after, seconds }) => ({ start: ends[after], end: starts[after + 1], gap: true, away: seconds }));
  const offRecord = [...(timed('offRecord', shift) ?? []), ...gaps].sort((a, b) => a.start - b.start);
  const models = new Set(spoken.map(({ model }) => model));
  const titled = parts.find(({ title }) => title);
  const recorded = real.length > 0 && real.every(({ at }) => at !== undefined);
  const labelled = parts.find(({ category, categoryBy }) => category && categoryBy === 'user') ?? parts.find(({ category }) => category);
  const ids = parts.map(({ id }) => id);
  const tags = unique(all('tags').toSorted((a, b) => Boolean(a.auto) - Boolean(b.auto)), (a, b) => same(a.name, b.name));
  return {
    item: {
      source: first.source,
      date: (spoken.at(-1) ?? first).date,
      duration: ends.at(-1),
      segments,
      names,
      original: parts.some(({ original }) => original) ? texts((part) => part.original ?? part.segments) : undefined,
      // These cover one part. With only one that has a text, they still cover everything.
      ...(spoken.length === 1 && real.length === 1 && { summary: spoken[0].summary, answers: spoken[0].answers, fun: spoken[0].fun }),
      model: models.size === 1 ? [...models][0] : undefined,
      elapsed: spoken.length && spoken.every(({ elapsed }) => elapsed) ? spoken.reduce((sum, { elapsed }) => sum + elapsed, 0) : undefined,
      live: spoken.some(({ live }) => live) || undefined,
      joined: (spoken.length > 0 && real.length > 1) || undefined,
      // Only if Thoth recorded all of it, because nobody can change this time.
      at: recorded ? first.at : undefined,
      marks: timed('marks', (mark, by) => ({ ...mark, at: mark.at + by })),
      offRecord: offRecord.length ? offRecord : undefined,
      heads: Math.max(...parts.map(({ heads = 0 }) => heads)) || undefined,
    },
    extra: {
      created: Math.min(...parts.map(({ created }) => created)),
      when: recorded ? undefined : first.at ?? first.when,
      title: titled?.title, titleBy: titled?.titleBy,
      category: labelled?.category, categoryBy: labelled?.categoryBy,
      tags: tags.length ? tags : undefined,
      notes: joined(parts.map(({ notes }) => notes), '\n\n'),
      noted: timed('noted', (line, by) => (line.at === undefined ? line : { ...line, at: line.at + by })),
      agenda: joined(parts.map(({ agenda }) => agenda), '\n'),
      planned: parts.find(({ planned }) => planned)?.planned,
      follows: parts.map(({ follows }) => follows).find((id) => id && !ids.includes(id)),
      keep: parts.some(({ keep }) => keep) || undefined,
      anonymised: spoken.length && spoken.every(({ anonymised }) => anonymised) ? Math.max(...spoken.map(({ anonymised }) => anonymised)) : undefined,
      parked: parts.some(({ parked }) => parked) ? unique(all('parked'), (a, b) => same(a.text, b.text)) : undefined,
      ticked: parts.some(({ ticked }) => ticked) ? unique(all('ticked'), (a, b) => same(a.text, b.text)) : undefined,
      receipt: joinReceipts(real.map(({ receipt }) => receipt)),
    },
  };
}

// Without the receipt of one part, the others don't tell what happened to the whole meeting.
export function joinReceipts(receipts) {
  if (!receipts.length || !receipts.every((receipt) => receipt?.from)) return undefined;
  const sites = {};
  for (const receipt of receipts) {
    for (const [host, { count, files }] of Object.entries(receipt.sites ?? {})) {
      const site = (sites[host] ??= { count: 0, files: [] });
      site.count += count;
      site.files = [...new Set([...site.files, ...files])];
    }
  }
  return {
    from: Math.min(...receipts.map(({ from }) => from)), to: Math.max(...receipts.map(({ to }) => to)), sites,
    content: receipts.reduce((sum, { content = 0 }) => sum + content, 0),
    taken: receipts.flatMap(({ taken = [] }) => taken).sort((a, b) => a.at - b.at),
  };
}

// The sound

const RATES = [44100, 48000, 32000];
const BITRATES = { 3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };

// Reads an MP3 frame by frame: { rate, kind, seconds, start, end }, where the frames are from `start` to `end`. Undefined if
// it isn't one steady stream, as Thoth makes them. `kind` is the same for files that can be put one after the other.
export function readFrames(bytes) {
  let at = 0;
  let start = 0;
  let frames = 0;
  let kind;
  let rate;
  let perFrame;
  while (at + 4 <= bytes.length) {
    const [a, b, c, d] = bytes.subarray(at, at + 4);
    const version = (b >> 3) & 3; // 3 is MPEG 1, 2 is MPEG 2, 0 is MPEG 2.5
    const index = (c >> 2) & 3;
    const speed = BITRATES[version === 3 ? 3 : 2][c >> 4];
    if (a !== 0xff || (b & 0xe6) !== 0xe2 || version === 1 || index === 3 || !speed) return undefined;
    const own = `${b & 0xfe} ${c & 0xfc} ${d >> 6}`; // Everything but padding, checksum and small marks
    if (kind !== undefined && own !== kind) return undefined;
    kind = own;
    rate = RATES[index] / { 3: 1, 2: 2, 0: 4 }[version];
    perFrame = version === 3 ? 1152 : 576;
    const length = Math.floor((perFrame * 125 * speed) / rate) + ((c >> 1) & 1);
    if (at + length > bytes.length) break; // A recording that was cut off can end halfway.
    // Some encoders begin with a frame that says how long the file is, which would be wrong for the whole.
    const about = frames === 0 && start === 0 && /Xing|Info/.test(String.fromCharCode(...bytes.subarray(at + 4, at + 44)));
    at += length;
    if (about) start = at;
    else frames++;
  }
  return frames ? { rate, kind, seconds: (frames * perFrame) / rate, start, end: at } : undefined;
}

// The waveform of the whole, of `count` levels. `parts` are { peaks, start, end }.
export function joinPeaks(parts, count) {
  const total = parts.at(-1).end;
  return Float32Array.from({ length: count }, (_, i) => {
    const from = (i / count) * total;
    const to = ((i + 1) / count) * total;
    let level = 0;
    for (const { peaks, start, end } of parts) {
      if (!peaks?.length || end <= from || start >= to) continue;
      const place = (time) => ((time - start) / (end - start)) * peaks.length;
      const last = Math.min(peaks.length, Math.ceil(place(to)));
      for (let n = Math.max(0, Math.floor(place(from))); n < last; n++) level = Math.max(level, peaks[n]);
    }
    return level;
  });
}
