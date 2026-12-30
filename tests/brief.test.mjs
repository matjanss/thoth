// What Thoth takes from earlier meetings, and questions about all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { askAllRequest, findPassages, findSources, newestSummaries, passagesOf, readWords, wordsOfQuestion } from '../site/ask-all.js';
import { briefOf, partsOf } from '../site/brief.js';
import { changeRequest, cleanChange } from '../site/change.js';
import { earlierOf } from '../site/parked.js';

const english = '## Summary\n\nFine.\n\n## Decisions\n\n- Launch in May.\n\n## Action items\n\n| Action | Owner |\n|---|---|\n| Call Jan | Anna |\n\n## Open questions\n\n- Who pays?\n\n## Parked\n\n- Photos';

test('reads decisions, actions and questions from a summary', () => {
  const { decisions, actions, questions } = partsOf({ text: english });
  assert.deepEqual([decisions, questions], [['Launch in May.'], ['Who pays?']]);
  assert.equal(actions.length, 1);
  assert.match(actions[0], /Call Jan.*Anna/);
  const dutch = partsOf({ text: '**Besluiten**\n\n- Lancering in mei\n\n**Actiepunten**\n\n- Anna belt Jan\n\n**Open vragen**\n\nGeen.' });
  assert.deepEqual(dutch, { decisions: ['Lancering in mei'], actions: ['Anna belt Jan'], questions: [] });
  assert.deepEqual(partsOf({ text: '1. Launch in May\n2. No photos', style: 'decisions' }).decisions, ['Launch in May', 'No photos']);
  assert.deepEqual(partsOf(undefined), { decisions: [], actions: [], questions: [] });
});

test('actions come back until they are ticked, and decisions only from last time', () => {
  const old = { id: 'a', summary: { text: '## Decisions\n\n- Old\n\n## Actions\n\n- Book a room\n- Call Jan' }, ticked: [{ text: 'Book a room', done: 1, by: 'b' }] };
  const last = { id: 'b', summary: { text: '## Decisions\n\n- New\n\n## Actions\n\n- call jan\n- Write' } };
  const brief = briefOf({ id: 'c' }, [last, old]);
  assert.deepEqual([brief.last, brief.decisions, brief.actions.map(({ text }) => text)], [last, ['New'], ['call jan', 'Write']]);
  assert.equal(briefOf({ id: 'b' }, [old]).actions[0].tick.done, 1, 'in the meeting where it was ticked, it stays in sight');
});

test('a series goes by title or by what the user said it follows', () => {
  const all = [{ id: '1', title: 'Budget', when: 1 }, { id: '2', title: 'Budget', when: 2 }, { id: '3', title: 'Other', when: 3 }, { id: '5', title: 'Budget', when: 9 }];
  const ids = (meeting) => earlierOf(meeting, all, ({ when }) => when).map(({ id }) => id);
  assert.deepEqual(ids({ id: '4', title: 'Budget', when: 4 }), ['2', '1']);
  assert.deepEqual(ids({ id: '4', title: 'Go or no-go', when: 4, follows: '2' }), ['2', '1']);
  assert.deepEqual(ids({ id: '4', title: 'Go or no-go', when: 4 }), []);
});

const meetings = [
  { id: 'x', title: 'Weekly', when: Date.UTC(2026, 4, 1), segments: [{ start: 0, end: 9, speaker: 0, text: 'The jaarbudget is ten thousand euros.' }, { start: 9, end: 20, speaker: 1, text: 'And lunch was nice.' }] },
  { id: 'y', title: 'Launch', when: Date.UTC(2026, 3, 1), summary: { text: '## Decisions\n\nThe launch is in May and nothing else.' }, segments: [{ start: 5, end: 9, text: `${'word '.repeat(300)}phones` }] },
].map(({ segments, summary, ...meeting }) => ({ ...meeting, passages: passagesOf({ segments, summary, names: {} }) }));

test('finds the passages that fit a question', () => {
  assert.deepEqual(wordsOfQuestion('What did we decide about the budget?').includes('budget'), true);
  const [found, ...others] = findPassages(meetings, ['budget']);
  assert.deepEqual([found.id, found.number, found.passages[0].at, others], ['x', 1, 0, []]);
  assert.equal(findPassages(meetings, ['phone'])[0].passages[0].at > 5, true, 'a long turn is cut, each piece with its own time');
  assert.deepEqual(findPassages(meetings, ['lunch', 'launch']).map(({ id }) => id), ['y', 'x'], 'the oldest first');
  assert.deepEqual(findPassages(meetings, ['zebra']), []);
  assert.deepEqual(newestSummaries(meetings).map(({ id }) => id), ['y']);
  assert.deepEqual(readWords('Budget, kosten;\n"money", a'), ['budget', 'kosten', 'money']);
  const request = askAllRequest('Wat is het budget?', findPassages(meetings, ['budget']));
  assert.match(request, /\[1, 00:00\] .*jaarbudget/);
  assert.match(request, /in Dutch|Nederlands/);
});

test('links the sources in an answer', () => {
  const sources = [{ number: 1 }, { number: 2 }];
  const links = (text) => findSources(text, sources).filter(({ number }) => number).map(({ number, at }) => [number, at]);
  assert.deepEqual(links('Ten [1, 00:20]. May [2].'), [[1, 20], [2, undefined]]);
  assert.deepEqual(links('Both [1, 00:20; 2, 01:00:05]'), [[1, 20], [2, 3605]]);
  assert.deepEqual(links('Two times [1, 00:20, 00:40]'), [[1, 20], [1, 40]]);
  assert.deepEqual(links('No [7, 00:20], [sic], [2027]'), []);
  assert.equal(findSources('a [1] b', sources).map(({ text }) => text).join(''), 'a 1 b');
});

test('asks for a change of a summary, and only then for another language', () => {
  const transcript = { summary: { text: 'The launch is in May and we will write the texts.' }, segments: [{ start: 0, end: 1, text: 'Secret detail.' }], names: {} };
  assert.match(changeRequest(transcript, 'korter', false), /Write in British English/);
  assert.doesNotMatch(changeRequest(transcript, 'korter', false), /Secret detail/);
  assert.match(changeRequest(transcript, 'korter', true), /Secret detail/);
  for (const wish of ['In Dutch', 'in het Nederlands', 'Auf Englisch', 'En néerlandais', 'In olandese', 'En inglés']) assert.match(changeRequest(transcript, wish, false), /translate everything/, wish);
  assert.equal(cleanChange('```markdown\n# Samenvatting\n\n## Besluiten\n\n- Mei\n```'), '## Besluiten\n\n- Mei');
});
