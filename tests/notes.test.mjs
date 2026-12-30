// The user's own notes and the agenda during a meeting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaLines, agendaOf, lengthOfAll, progress, readAgenda, shares } from '../site/agenda.js';
import { fillIn, linesOf, notesText, timeLines } from '../site/notes.js';
import { talkMeter } from '../site/quiet.js';

test('notes are lines, with or without bullets', () => {
  assert.deepEqual(linesOf('- budget\n\n2. Anna?\n   • test server \n3 weeks'), ['budget', 'Anna?', 'test server', '3 weeks']);
  assert.deepEqual(linesOf(undefined), []);
});

test('a line keeps the time at which it was begun', () => {
  let lines = timeLines([], 'prepared', undefined);
  lines = timeLines(lines, 'prepared\nb', 60);
  lines = timeLines(lines, 'prepared\nbudget', 65);
  assert.deepEqual(lines, [{ text: 'prepared', at: undefined }, { text: 'budget', at: 60 }]);
  lines = timeLines(lines, 'prepared\nfirst\nbudget', 90);
  assert.deepEqual(lines.map(({ at }) => at), [undefined, 90, 60]);
  assert.match(notesText('prepared\nfirst\nbudget', lines), /1\. prepared\n2\. \[01:30\] first\n3\. \[01:00\] budget/);
  assert.match(notesText('budget', lines, false), /- \[01:00\] budget/);
});

test('the user\'s own lines come back where the model wrote numbers', () => {
  const lines = ['budget', 'test server?', 'party'];
  const filled = fillIn('## 1\n\n- Fine.\n\n## 2. Test server\n\n1. First Anna\n2. Then Jan\n\n## Also discussed\n\n- News', lines, { complete: true, language: 'en' });
  assert.equal(filled, '## budget\n\n- Fine.\n\n## test server?\n\n1. First Anna\n2. Then Jan\n\n## Also discussed\n\n- News\n\n## Not filled in\n\n- party');
  assert.equal(fillIn('**1**\nYes\n**2.**\nNo', lines), '## budget\nYes\n## test server?\nNo');
  assert.equal(fillIn('## 2027 budget\n\n- 4 pages', lines), '## 2027 budget\n\n- 4 pages');
});

test('reads an agenda with minutes', () => {
  assert.deepEqual(readAgenda('Agenda points\n1. Budget 10 min\n- Launch (5 minuten)\n3) Plan for 2027\nNews, 15\''), [
    { text: 'Agenda points', minutes: undefined }, { text: 'Budget', minutes: 10 }, { text: 'Launch', minutes: 5 }, { text: 'Plan for 2027', minutes: undefined }, { text: 'News', minutes: 15 },
  ]);
  assert.equal(agendaLines('Agenda\n1. Budget\n2. Launch\nSee you there'), '1. Budget\n2. Launch');
  assert.equal(agendaLines('Agenda Monday\nBudget\nLaunch'), 'Budget\nLaunch');
  assert.equal(agendaLines(Array(40).fill('A sentence in a long document.').join('\n')), '');
  const file = { kind: 'agenda', text: '- A\n- B' };
  assert.equal(agendaOf({}, [file]), '- A\n- B');
  assert.equal(agendaOf({ agenda: '' }, [file]), ''); // The user emptied it.
});

test('says when the time for a point or the meeting is over', () => {
  const points = readAgenda('A 5 min\nB\nC');
  assert.deepEqual(shares(points, 3600), [300, 1650, 1650]);
  assert.deepEqual(shares(points, undefined), [300, undefined, undefined]);
  assert.equal(lengthOfAll(points), undefined);
  assert.equal(lengthOfAll(readAgenda('A 5 min\nB 10 min')), 900);
  assert.equal(progress({ points, index: 0, since: 0 }, 200, 3600).late, undefined);
  assert.deepEqual(progress({ points, index: 0, since: 0 }, 310, 3600), { left: -10, end: 3290, late: 'point', to: 2 });
  assert.equal(progress({ points, index: 1, since: 2000 }, 3100, 3600).late, 'end');
  assert.equal(progress({ points, index: 2, since: 100 }, 2900, 3600).late, undefined); // The last point may take what is left.
  assert.equal(progress({ points, index: 2, since: 100 }, 3700, 3600).late, 'over');
  assert.equal(progress({ points, index: 1, since: 0 }, 9000, undefined).late, undefined);
});

test('counts how long one side of a call talks', () => {
  const talk = (t, i) => (Math.sin(t * 2.1) > -0.2 && i % 3 ? 0.1 : 0.002);
  const quiet = () => 0.002;
  const run = (meter, from, to, mic, call) => {
    let talked;
    for (let i = from * 10; i < to * 10; i++) talked = meter({ mic: mic(i / 10, i), call: call(i / 10, i) }, i / 10);
    return talked;
  };
  const meter = talkMeter();
  assert.ok(run(meter, 0, 400, talk, quiet) > 370);
  assert.ok(run(meter, 400, 402, quiet, talk) > 370, 'a short "yes" is no turn');
  assert.equal(run(meter, 402, 440, quiet, talk), 0);
  assert.equal(run(meter, 440, 500, talk, talk), 0, 'the microphone also hears the call');
  assert.ok(run(meter, 500, 560, talk, quiet) < 60);
  assert.equal(run(meter, 560, 600, quiet, quiet), 0);
});
