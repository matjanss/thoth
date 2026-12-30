// Corrections to what was said: by hand, and with the user's own list of names and terms. The speech model can't be told
// about such words beforehand, so the list is used on the text it wrote. Nothing here changes its input.

const TOKEN = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]|[^\s\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]+/gu;
const tokensOf = (text) => text.match(TOKEN) ?? [];

// What changes from one list of words to another: [{ from, to, by }], where the words from..to are replaced by `by`.
export function changesBetween(before, after) {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  const a = before.slice(head, before.length - tail);
  const b = after.slice(head, after.length - tail);
  // The most words that can stay, from every place in both lists.
  const same = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) same[i][j] = a[i] === b[j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
  }
  const changes = [];
  let open;
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      open = undefined;
      i++;
      j++;
      continue;
    }
    if (!open) changes.push((open = { from: head + i, to: head + i, by: [] }));
    if (j >= b.length || (i < a.length && same[i + 1][j] >= same[i][j + 1])) open.to = head + ++i;
    else open.by.push(b[j++]);
  }
  return changes;
}

// New words share the time of the words they replace, in proportion to their length.
function spread(texts, start, end, like) {
  const total = texts.reduce((sum, text) => sum + text.length, 0);
  let done = 0;
  return texts.map((text) => {
    const from = start + ((end - start) * done) / total;
    done += text.length;
    return { ...like, text, start: from, end: start + ((end - start) * done) / total };
  });
}

// Gives a turn another text. Words that stay keep their own time.
export function reword(segment, text) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean === segment.text) return segment;
  const { words } = segment;
  if (!words?.length) return { ...segment, text: clean };
  const result = [];
  let next = 0;
  for (const { from, to, by } of changesBetween(words.map((word) => word.text), tokensOf(clean))) {
    result.push(...words.slice(next, from));
    const start = from < to ? words[from].start : words[from - 1]?.end ?? segment.start;
    const end = from < to ? words[to - 1].end : words[from]?.start ?? segment.end;
    result.push(...spread(by, start, Math.max(start, end), words[from] ?? words.at(-1)));
    next = to;
  }
  return { ...segment, text: clean, words: [...result, ...words.slice(next)] };
}

// The word list

const compact = (text) => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const WORD = /[\p{L}\p{N}]+(?:['’.&-][\p{L}\p{N}]+)*/gu;
const POSSESSIVE = /['’]s$/;

// Every line is a word as it should be, or "what Thoth writes, another mistake = as it should be".
export function readList(text) {
  const forms = new Map();
  let longest = 0;
  for (const line of (text ?? '').split('\n')) {
    const at = line.lastIndexOf('=');
    const right = line.slice(at + 1).trim();
    if (!right) continue;
    for (const form of [right, ...(at < 0 ? [] : line.slice(0, at).split(','))]) {
      const key = compact(form);
      if (key && !forms.has(key)) forms.set(key, right);
      longest = Math.max(longest, form.trim().split(/[\s-]+/).length);
    }
  }
  return { forms, longest: Math.min(8, longest + 1) }; // One more, because "SharePoint" can be heard as "share point".
}

export function correctText(text, { forms, longest }) {
  if (!forms.size) return text;
  const found = [...text.matchAll(WORD)].map(({ 0: word, index }) => ({ word, start: index, end: index + word.length }));
  let result = '';
  let done = 0;
  for (let i = 0; i < found.length; i++) {
    for (let count = Math.min(longest, found.length - i); count > 0; count--) {
      const last = found[i + count - 1];
      const gaps = found.slice(i, i + count - 1).every(({ end }, n) => /^[\s-]+$/.test(text.slice(end, found[i + n + 1].start)));
      if (!gaps) continue;
      const whole = text.slice(found[i].start, last.end);
      const suffix = whole.match(POSSESSIVE)?.[0] ?? '';
      const right = forms.get(compact(whole)) ?? (suffix && forms.has(compact(whole.slice(0, -2))) ? forms.get(compact(whole.slice(0, -2))) + suffix : undefined);
      if (right === undefined) continue;
      result += text.slice(done, found[i].start) + right;
      done = last.end;
      i += count - 1;
      break;
    }
  }
  return result + text.slice(done);
}

// Turns that the list doesn't change stay the same objects, so that a change is easy to see.
export const correctSegments = (segments, list) => segments.map((segment) => reword(segment, correctText(segment.text, list)));

// What a correction by hand could teach: { wrong, right }, if it replaced just one name or term.
export function lessonFrom(before, after) {
  const changes = changesBetween(tokensOf(before), tokensOf(after));
  if (changes.length !== 1) return undefined;
  const [{ from, to, by }] = changes;
  const edges = (words) => words.join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const wrong = edges(tokensOf(before).slice(from, to));
  const right = edges(by);
  if (!compact(wrong) || !compact(right) || wrong === right || to - from > 3 || by.length > 3) return undefined;
  return { wrong, right };
}

export function addToList(text, { wrong, right }) {
  const lines = (text ?? '').split('\n').filter((line) => line.trim());
  const at = lines.findIndex((line) => line.slice(line.lastIndexOf('=') + 1).trim() === right);
  const known = compact(wrong) === compact(right); // Only capitals, accents or spaces differ.
  if (at < 0) lines.push(known ? right : `${wrong} = ${right}`);
  else if (!known) lines[at] = lines[at].includes('=') ? `${wrong}, ${lines[at].trim()}` : `${wrong} = ${right}`;
  return lines.join('\n');
}
