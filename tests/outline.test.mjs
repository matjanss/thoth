import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout, canDraw } from '../site/mindmap.js';
import { isNothing, outline } from '../site/outline.js';
import { keepTicks, openPoints, parkedIn } from '../site/parked.js';

const notes = `## Samenvatting

De website gaat op 1 februari live. [00:12] Het zoeken is nog traag.

## Actiepunten

| Actie | Wie | Tijd |
| --- | --- | --- |
| Zoeken versnellen | Daan | [01:17] |
| Server regelen |  | [01:26] |

## Open vragen

- Geen.

## Geparkeerd

- **Nieuwsbrief:** volgende keer met Priya [02:10]
- Budget voor foto's
  - na de zomer`;

const texts = (points) => points.map(({ text }) => text);

test('a summary becomes a tree without times and without points that say nothing', () => {
  const tree = outline(notes);
  assert.deepEqual(texts(tree), ['Samenvatting', 'Actiepunten', 'Open vragen', 'Geparkeerd']);
  assert.deepEqual(texts(tree[0].children), ['De website gaat op 1 februari live.', 'Het zoeken is nog traag.']);
  assert.equal(tree[1].children[0].text, 'Zoeken versnellen');
  assert.deepEqual(texts(tree[1].children[0].children), ['Wie: Daan']);
  assert.deepEqual(tree[1].children[1].children, []);
});

test('headings in bold count, and a title around everything stays one', () => {
  assert.deepEqual(texts(outline('**Decisions**\n\n- One\n\nParked:\n- Two')), ['Decisions', 'Parked']);
  assert.deepEqual(texts(outline('# Notes\n\n## A\n- x\n\n## B\n- y')[0].children), ['A', 'B']);
});

test('a heading can have a number, and its text on the next line', () => {
  const tree = outline('**Notulen**\n\n**1. Samenvatting**\nHet ging goed. Iedereen was er.\n\n**2. Besluiten**\n* Door [00:51].');
  assert.deepEqual(texts(tree), ['Notulen', 'Samenvatting', 'Besluiten']);
  assert.deepEqual(texts(tree[1].children), ['Het ging goed.', 'Iedereen was er.']);
  assert.deepEqual(texts(tree[2].children), ['Door.']);
});

test('lines of text without a full stop stay apart', () => {
  assert.deepEqual(texts(outline('Eerste punt [00:11]\nTweede punt gaat\nhier verder')), ['Eerste punt', 'Tweede punt gaat hier verder']);
});

test('knows when there is nothing', () => {
  for (const text of ['None.', 'Geen', 'Nothing was parked.', 'Er is niets geparkeerd.', 'There were no open questions.', 'Er zijn geen punten geparkeerd', '-']) assert.ok(isNothing(text), text);
  for (const text of ['No smoking policy for the garden', 'Geen besluit over de prijs', 'Nothing about the budget before the board meets', 'Normen']) assert.ok(!isNothing(text), text);
});

test('finds what was parked in both languages', () => {
  assert.deepEqual(texts(parkedIn(notes)), ['Nieuwsbrief: volgende keer met Priya', 'Budget voor foto\'s · na de zomer']);
  assert.deepEqual(parkedIn('## Parked\n\nNone.'), []);
  assert.deepEqual(texts(parkedIn('## Besprechung (Parked)\n\n- Preis')), ['Preis']);
  assert.deepEqual(texts(parkedIn('1. **Summary**\n   - Fine\n2. **Parked**\n   - The price')), ['The price']);
  assert.equal(parkedIn('## Decisions\n\n- The car is parked outside'), undefined);
});

const meeting = (id, title, when, parked) => ({ id, title, when, parked });
const timeOf = ({ when }) => when;

test('parked points come back in later meetings with the same title, until they are ticked off', () => {
  const all = [
    meeting('a', 'Team meeting 3 March', 1, [{ text: 'Price' }, { text: 'Logo', done: 5, by: 'b' }]),
    meeting('b', 'Team meeting 10 March', 2, [{ text: 'price' }, { text: 'Chairs' }]),
    meeting('c', 'Budget', 2, [{ text: 'Other' }]),
    meeting('d', 'Team meeting 17 March', 3),
  ];
  const open = (item) => openPoints(item, all, timeOf).map(({ from, point }) => `${from.id} ${point.text}`);
  assert.deepEqual(open(all[3]), ['b price', 'b Chairs']);
  assert.deepEqual(open(all[1]), ['a Price', 'a Logo']);
  assert.deepEqual(open(all[0]), []);
  assert.deepEqual(open(meeting('e', undefined, 9)), []);
  assert.equal(openPoints(meeting('y', 'MT', 9), [meeting('x', 'mt', 1, [{ text: 'Short title' }])], timeOf).length, 1);
});

test('a new summary keeps the ticks', () => {
  assert.deepEqual(keepTicks([{ text: 'Price' }, { text: 'New' }], [{ text: 'price', done: 1, by: 'b' }]), [{ text: 'price', done: 1, by: 'b' }, { text: 'New' }]);
});

test('a mind map has no overlapping points and stays within its size', () => {
  const measure = (text, font) => text.length * parseInt(font.split(' ')[1], 10) * 0.52;
  const long = `${notes}\n\n## Long\n\n- ${'many words '.repeat(60)}\n- ${'x'.repeat(200)}`;
  const { width, height, nodes, links } = layout('Website relaunch: weekly meeting', long, measure);
  assert.equal(links.length, nodes.length - 1);
  for (const node of nodes) {
    assert.ok(node.x >= 0 && node.y >= 0 && node.x + node.width <= width && node.y + node.height <= height);
    assert.ok(node.lines.length <= 5);
    for (const other of nodes) {
      const apart = node === other || node.x + node.width <= other.x || other.x + other.width <= node.x || node.y + node.height <= other.y || other.y + other.height <= node.y;
      assert.ok(apart, `${node.lines[0]} / ${other.lines[0]}`);
    }
  }
  assert.ok(!nodes.some(({ lines }) => lines[0] === 'Open vragen'));
  assert.ok(nodes.some(({ full }) => full?.startsWith('many words')));
  assert.ok(nodes.some(({ x }) => x < nodes[0].x) && nodes.some(({ x }) => x > nodes[0].x));
  assert.equal(canDraw('Only one line.'), false);
  const loose = layout('T', '# Minutes\n\n**Date:** unknown\n\n## A\n- x\n\n## B\n- y', measure);
  assert.deepEqual(loose.nodes.map(({ lines }) => lines[0]), ['T', 'A', 'x', 'B', 'y']);
});
