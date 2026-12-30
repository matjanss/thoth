// The kinds of summary and the levels of detail: those that Thoth comes with, and those that the user made or changed.
//
// A kind is { id, name, task, text, headings, times, levels }. `task` is one sentence on what to write, and `text` says what
// has to be in it. With `headings`, every line of the text is a part with a heading of its own. With `times: false`, the
// times of the passages are left out. `levels` holds a text that replaces `text` at one level of detail: { full: '…' }.
// A level is { id, name, text }, and its text goes along with every kind.
import { t } from './i18n.js';

const ACTIONS = 'only what someone took on or was asked to do, and not what was dropped later in the meeting. Leave an unknown owner or deadline empty';
export const ACTION_TABLE = `a table with the columns action, owner and deadline, with ${ACTIONS}`;
// Thoth finds these points again by the heading; see parked.js.
const PARKED = 'Parked: a list of what someone put off on purpose to another time or place, as in "let\'s take that offline" or "not today", with when and with whom if that was said. One item per subject';
const DECISIONS = 'only what was actually agreed, not what was merely proposed';

// One part per line: its heading, a colon and what belongs there
const lines = (...parts) => parts.join('\n');

export const KINDS = {
  notes: {
    name: t('Meeting notes'),
    task: 'Write the minutes of this meeting',
    headings: true,
    text: lines(
      'Summary: what the meeting was about and what came out of it, in at most five sentences.',
      'Topics: for each topic, the main points and the reasons given for them.',
      `Decisions: ${DECISIONS}.`,
      `Action items: a table with the columns action, owner and deadline, with ${ACTIONS}.`,
      'Open questions: what was raised but not settled, except what was parked.',
      `${PARKED}.`,
    ),
    levels: {
      short: lines(
        'Summary: what came out of the meeting, in at most three sentences.',
        `Decisions: ${DECISIONS}.`,
        `Action items: a table with the columns action, owner and deadline, with ${ACTIONS}.`,
        `${PARKED}.`,
      ),
      full: lines(
        'Summary: what the meeting was about and what came out of it, in at most five sentences.',
        'Topics: for each topic, every point of substance in the order it came up, with who made it and who agreed or objected.',
        `Decisions: ${DECISIONS}, with who proposed it and who agreed or objected.`,
        `Action items: a table with the columns action, owner, deadline and who asked for it, with ${ACTIONS}.`,
        'Open questions: what was raised but not settled, and by whom, except what was parked.',
        `${PARKED}. Say who put it off.`,
      ),
    },
  },
  filled: { // Only offered for a meeting with notes of the user
    name: t('My rough notes, filled in'),
    task: 'Complete the rough notes that the user typed in this meeting with what was said',
    text: 'Write one to three short points for each note, with the reasons that were given.',
    levels: {
      short: 'Write one short sentence for each note.',
      full: 'Write for each note every point of substance, with who made it and who agreed or objected.',
    },
  },
  actions: {
    name: t('Action item list'),
    task: 'List the action items of this meeting, and nothing else',
    text: `Make one table with the columns action, owner, deadline and reason, with ${ACTIONS}.`,
    levels: {
      short: `Make one table with the columns action, owner and deadline, with ${ACTIONS}.`,
      full: `Make one table with the columns action, owner, deadline, reason and who said what about it, with ${ACTIONS}.`,
    },
  },
  decisions: {
    name: t('Decisions list'),
    task: 'List the decisions of this meeting, and nothing else. Leave out tasks that someone takes on and matters that were left open',
    text: `Make one numbered list: ${DECISIONS}. Give the reason with each decision, if one was given.`,
    levels: {
      short: `Make one numbered list with one sentence per decision: ${DECISIONS}.`,
      full: `Make one numbered list: ${DECISIONS}. With each decision, give the reason, the alternatives that were discussed, who proposed it and who agreed or objected.`,
    },
  },
  summary: {
    name: t('Short summary'),
    task: 'Summarise this meeting in plain paragraphs, without headings or lists',
    text: 'Use at most two paragraphs: what the meeting was about, what came out of it and why.',
    levels: {
      short: 'Use at most three sentences, only about what came out of the meeting.',
      full: 'Use at most five paragraphs: what the meeting was about, who said what on the main points, and what came out of it.',
    },
  },
  email: {
    name: t('Follow-up email'),
    times: false, // They would mean nothing to those who receive it.
    task: 'Write an email to the people who were in this meeting, with a subject line, that one of them can send. Keep the tone businesslike and friendly',
    text: `Give the main points and the reasons for them, the decisions, and the action items with owner and deadline: ${ACTIONS}.`,
    levels: {
      short: `Give only the decisions and the action items with owner and deadline: ${ACTIONS}.`,
      full: `Give the main points with who made them, the decisions with who agreed or objected, the action items with owner and deadline, and what is still open: ${ACTIONS}.`,
    },
  },
  interview: {
    name: t('Interview'),
    task: 'Write a report of this interview. Report what was said, and don\'t judge the person or guess what they feel',
    headings: true,
    text: lines(
      'Summary: who was asked about what, and what came out of it, in at most five sentences.',
      'Questions and answers: each question, with the main point of the answer and the reason or example that was given.',
      'Quotes: at most five sentences that say it best, word for word as in the transcript.',
      'Follow-up: what was promised or still has to be asked.',
    ),
    levels: {
      short: lines(
        'Summary: who was asked about what, and what came out of it, in at most three sentences.',
        'Main answers: a list of the most important things the person said.',
      ),
      full: lines(
        'Summary: who was asked about what, and what came out of it, in at most five sentences.',
        'Questions and answers: every question in the order it was asked, with who asked it and the full substance of the answer.',
        'Quotes: at most ten sentences that say it best, word for word as in the transcript, with who said them.',
        'Follow-up: what was promised or still has to be asked, and by whom.',
      ),
    },
  },
  oneToOne: {
    name: t('One-to-one'),
    task: 'Write the notes of this conversation between two people, so that both can agree with them. Report what was said, and don\'t judge anyone or guess what they feel',
    headings: true,
    text: lines(
      'Summary: what the conversation was about, in at most five sentences.',
      'Topics: for each topic, the main points and the reasons given for them.',
      'Feedback: what one said about the work of the other, in both directions.',
      `Agreements: ${ACTION_TABLE}.`,
      'Next time: what they want to come back to.',
    ),
    levels: {
      short: lines(
        'Summary: what the conversation was about, in at most three sentences.',
        `Agreements: ${ACTION_TABLE}.`,
        'Next time: what they want to come back to.',
      ),
      full: lines(
        'Summary: what the conversation was about, in at most five sentences.',
        'Topics: for each topic, what each of the two said about it, in the order it came up.',
        'Feedback: what one said about the work of the other, in both directions, with the examples that were given.',
        `Agreements: ${ACTION_TABLE}.`,
        'Next time: what they want to come back to, and who brought it up.',
      ),
    },
  },
  standUp: {
    name: t('Stand-up'),
    task: 'Write the notes of this stand-up, short enough to read in a minute',
    headings: true,
    text: lines(
      'Round: a table with the columns who, done, next and in the way. One row per person.',
      'In the way: what keeps someone from going on, with who can help if that was said.',
      `${PARKED}.`,
    ),
    levels: {
      short: lines(
        'In the way: what keeps someone from going on, with who can help if that was said.',
        'Today: a table with the columns who and what they do next.',
        `${PARKED}.`,
      ),
      full: lines(
        'Round: a table with the columns who, done, next and in the way. One row per person, with everything they named.',
        'In the way: what keeps someone from going on, since when, and who offered to help.',
        'Also discussed: what else came up, and who said what about it.',
        `${PARKED}. Say who put it off.`,
      ),
    },
  },
  retrospective: {
    name: t('Retrospective'),
    task: 'Write the notes of this retrospective, in which a team looks back on how it worked',
    headings: true,
    text: lines(
      'What went well: each point, with the reason. Leave out who said it.',
      'What could be better: each point, with the cause that was named. Leave out who said it.',
      'Ideas: what was suggested but not agreed.',
      `What we will change: ${ACTION_TABLE}.`,
    ),
    levels: {
      short: lines(
        'What went well: a list with the main points.',
        'What could be better: a list with the main points.',
        `What we will change: ${ACTION_TABLE}.`,
      ),
      full: lines(
        'What went well: each point, with the reason and who brought it up.',
        'What could be better: each point, with the cause that was named, who brought it up and who saw it differently.',
        'Ideas: what was suggested but not agreed, and by whom.',
        `What we will change: ${ACTION_TABLE}.`,
      ),
    },
  },
  lecture: {
    name: t('Lecture'),
    task: 'Write study notes of this lecture or presentation, for someone who was not there',
    headings: true,
    text: lines(
      'In short: what it was about and the main message, in at most five sentences.',
      'Outline: for each subject, in the order it came up, the main points and the explanation given for them.',
      'Terms: each term that was explained, with its meaning as the speaker gave it.',
      'Questions from the audience: each question with its answer.',
      'To do: what the audience was told to read, make or prepare.',
    ),
    levels: {
      short: lines(
        'In short: what it was about and the main message, in at most three sentences.',
        'Remember: a list of at most seven points.',
      ),
      full: lines(
        'In short: what it was about and the main message, in at most five sentences.',
        'Outline: for each subject, in the order it came up, every point of substance with its explanation, examples and numbers.',
        'Terms: each term that was explained, with its meaning as the speaker gave it.',
        'Questions from the audience: each question with who asked it and the full answer.',
        'To do: what the audience was told to read, make or prepare.',
      ),
    },
  },
};

export const LEVELS = {
  short: { name: t('Outcomes only'), text: 'Give only what came out of the meeting, and leave out how.' },
  normal: { name: t('Main points and reasons'), text: 'Give the main points and the reasons for them.' },
  full: { name: t('Who said what'), text: 'Say with each point who made it and who agreed or objected.' },
};

// What the user has in the options of the archive: own kinds and levels in `kinds` and `levels`, and what became of the
// built-in ones in `builtIn`: { kinds: { id: changes, or null if it was removed }, levels: the same }.
const BUILT_IN = { kinds: KINDS, levels: LEVELS };
export const OWN = 'own:'; // In front of the id of an own kind in the list of kinds, as it is kept in the settings

export function listOf(what, options) {
  const changes = options.builtIn?.[what] ?? {};
  return [
    ...Object.entries(BUILT_IN[what]).filter(([id]) => changes[id] !== null).map(([id, item]) => ({ ...item, ...changes[id], id, value: id, changed: Boolean(changes[id]) })),
    ...(options[what] ?? []).map((item) => ({ headings: true, ...item, value: what === 'kinds' ? OWN + item.id : item.id, own: true })),
  ];
}

export const original = (what, id) => BUILT_IN[what][id];

const FIELDS = { kinds: ['name', 'task', 'text', 'headings', 'times', 'levels'], levels: ['name', 'text'] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = (field, value) => {
  if (field === 'headings') return Boolean(value);
  if (field === 'times') return value !== false;
  if (field === 'levels') return Object.entries(value ?? {}).filter(([, text]) => text).sort(([a], [b]) => (a < b ? -1 : 1));
  return value ?? '';
};

// The options after saving `item`. Of a built-in one, only what differs is kept. So the rest follows the language of Thoth
// and later versions of it.
export function withItem(what, options, item) {
  const known = Object.hasOwn(BUILT_IN[what], item.id) && BUILT_IN[what][item.id];
  const fields = Object.fromEntries(FIELDS[what].filter((field) => item[field] !== undefined).map((field) => [field, item[field]]));
  if (!known) {
    const own = options[what] ?? [];
    const place = own.findIndex(({ id }) => id === item.id);
    const saved = { id: item.id, ...fields };
    return { [what]: place < 0 ? [...own, saved] : own.with(place, saved) };
  }
  const changes = Object.fromEntries(Object.entries(fields).filter(([field, value]) => !same(plain(field, value), plain(field, known[field]))));
  const { [item.id]: _, ...others } = options.builtIn?.[what] ?? {};
  return { builtIn: { ...options.builtIn, [what]: { ...others, ...(Object.keys(changes).length && { [item.id]: changes }) } } };
}

export const withoutItem = (what, options, id) => (Object.hasOwn(BUILT_IN[what], id)
  ? { builtIn: { ...options.builtIn, [what]: { ...options.builtIn?.[what], [id]: null } } }
  : { [what]: options[what].filter((item) => item.id !== id) });

export const withOriginals = (what, options) => ({ builtIn: { ...options.builtIn, [what]: {} } });
