// Checks what comes from the folder for everything. Any program can change the files in it, and a value of the wrong kind would
// stop the rest of Thoth. What has the wrong form is left out, and everything else stays as it is.
const text = (value) => typeof value === 'string';
const number = (value) => Number.isFinite(value);
const flag = (value) => typeof value === 'boolean';
const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Blob);
const blob = (value) => value instanceof Blob;
const either = (...forms) => (value) => forms.some((fits) => fits(value));

const all = (fits) => (value) => (Array.isArray(value) ? value.filter(fits) : undefined);
const having = (forms) => (value) => object(value) && Object.entries(forms).every(([key, fits]) => fits(value[key]));
const maybe = (fits) => (value) => value === undefined || fits(value);

// Of a text, everything that can be read stays, also without a good time.
const timed = ({ speaker, ...value }) => ({ ...value, start: number(value.start) ? value.start : 0, end: number(value.end) ? value.end : 0, ...(number(speaker) && { speaker }) });
const pieces = (value) => all(having({ text }))(value)?.map(timed);
const segments = (value) => pieces(value)?.map(({ words, ...segment }) => (Array.isArray(words) ? { ...segment, words: pieces(words) } : segment));
const names = (value) => (object(value) ? Object.fromEntries(Object.entries(value).filter(([, name]) => text(name))) : undefined);
const only = (fits) => (value) => (fits(value) ? value : undefined);
const written = only(having({ text }));
const seal = only(having({ list: text, signature: text, key: text }));
const point = having({ text });

// For each kind of item, what gives a value in its right form, or undefined. Anything that isn't in the list stays.
const FORMS = {
  meetings: {
    ...Object.fromEntries(['title', 'titleBy', 'source', 'date', 'category', 'categoryBy', 'notes', 'agenda', 'follows', 'model', 'language'].map((key) => [key, only(text)])),
    ...Object.fromEntries(['at', 'when', 'created', 'changed', 'duration', 'elapsed', 'words', 'bytes', 'heads', 'copied', 'soundRemoved', 'anonymised'].map((key) => [key, only(number)])),
    ...Object.fromEntries(['live', 'batch', 'joined', 'keep', 'summarised', 'unsaved'].map((key) => [key, only(flag)])),
    recording: only(either(text, (value) => value === null)),
    names, seal,
    people: all(text), documents: all(text), photos: all(text),
    tags: all(having({ name: text })), parked: all(point), ticked: all(point), noted: all(point),
    marks: all(having({ at: number, note: maybe(text) })), offRecord: all(having({ start: number, end: number })),
    terms: all(Array.isArray), saved: only(having({ name: text, at: number })), origin: only(having({ state: text })), receipt: only(object),
  },
  texts: {
    segments, original: segments, summary: written, answers: all(having({ question: text, text })),
    previous: (value) => (object(value) && Array.isArray(value.segments) ? { ...value, segments: segments(value.segments), ...(value.names !== undefined && { names: names(value.names) ?? {} }) } : undefined),
    fun: (value) => (object(value) ? Object.fromEntries(Object.entries(value).filter(([, item]) => point(item))) : undefined),
  },
  recordings: { blob: only(blob), peaks: all(number), seconds: only(number) },
  documents: { blob: only(blob), original: only(blob), meeting: only(text), name: only(text), kind: only(text), text: only(text), caption: only(text), use: only(flag), added: only(number), at: only(number) },
};
// What the rest of Thoth counts on
const NEEDED = { meetings: { source: 'Meeting', created: 0, changed: 0 }, texts: { segments: [] }, recordings: { peaks: [], seconds: 0 }, documents: { name: 'document', kind: 'document', meeting: '' } };

export function cleanItem(shelf, item) {
  const forms = FORMS[shelf] ?? {};
  const entries = Object.entries(item).map(([key, value]) => [key, Object.hasOwn(forms, key) && value !== undefined ? forms[key](value) : value]);
  return { ...NEEDED[shelf], ...Object.fromEntries(entries.filter(([, value]) => value !== undefined)) };
}
