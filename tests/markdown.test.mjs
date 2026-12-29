import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown } from '../site/markdown.js';

const plain = (pieces) => pieces.map(({ text }) => text).join('');

test('headings, paragraphs and bold text', () => {
  const [heading, paragraph] = parseMarkdown('## Besluiten\nWe gaan **live** op\n1 maart, *echt*.');
  assert.deepEqual([heading.type, heading.level, plain(heading.text)], ['heading', 2, 'Besluiten']);
  assert.equal(plain(paragraph.text), 'We gaan live op\n1 maart, echt.');
  assert.deepEqual(paragraph.text[1], { text: 'live', bold: true });
});

test('a table without its line of dashes', () => {
  const [table, after] = parseMarkdown('| actie | eigenaar |\n| :--- | --- |\n| Bellen | |\n\nKlaar.');
  assert.deepEqual(table.rows.map((row) => row.map(plain)), [['actie', 'eigenaar'], ['Bellen', '']]);
  assert.equal(after.type, 'paragraph');
});

test('numbered lists go on after an empty line and hold inner lists', () => {
  const blocks = parseMarkdown('1. Een\n   - binnen\n\n2. Twee\n\n- los');
  assert.deepEqual(blocks.map(({ type }) => type), ['numbers', 'bullets']);
  assert.deepEqual(blocks[0].items.map(({ depth, text }) => [depth, plain(text)]), [[0, 'Een'], [1, 'binnen'], [0, 'Twee']]);
});

test('half-written text while the model is writing', () => {
  for (const text of ['', '|', '| a', '**half', '#', '1.', '- ']) assert.ok(Array.isArray(parseMarkdown(text)));
});
