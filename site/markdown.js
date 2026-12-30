// Reads the Markdown that language models write: headings, paragraphs, lists, tables and bold text.
// Returns blocks: { type, level, items, rows, text }, where every text is a list of { text, bold }.
export function parseMarkdown(markdown) {
  const blocks = [];
  let open; // The block that the next line can add to
  const start = (block) => {
    blocks.push(block);
    open = block;
  };
  for (const line of markdown.split('\n')) {
    const text = line.trim();
    const heading = text.match(/^(#{1,6})\s+(.*?)\s*#*$/);
    const item = text.match(/^([-*+•]|\d+[.)])\s+(.*)$/);
    if (!text) {
      open = undefined;
    } else if (/^([-*_])( ?\1){2,}$/.test(text)) {
      open = undefined; // A line between two parts
    } else if (heading) {
      start({ type: 'heading', level: heading[1].length, text: inline(heading[2]) });
      open = undefined;
    } else if (text.startsWith('|')) {
      const cells = text.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'));
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
      if (open?.type !== 'table') start({ type: 'table', rows: [] });
      open.rows.push(cells.map(inline));
    } else if (item) {
      const type = /\d/.test(item[1]) ? 'numbers' : 'bullets';
      const depth = line.search(/\S/) >= 2 ? 1 : 0;
      const list = blocks.at(-1);
      // An empty line doesn't end a list, and a list inside a list stays part of it.
      if (list?.items && (list.type === type || depth)) {
        list.items.push({ depth, text: inline(item[2]) });
        open = list;
      } else start({ type, first: parseInt(item[1], 10) || 1, items: [{ depth, text: inline(item[2]) }] });
    } else if (open?.items) {
      open.items.at(-1).text.push({ text: ' ', bold: false }, ...inline(text));
    } else if (open?.type === 'paragraph') {
      open.text.push({ text: '\n', bold: false }, ...inline(text));
    } else {
      start({ type: 'paragraph', text: inline(text) });
    }
  }
  return blocks;
}

function inline(text) {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .split(/(\*\*.+?\*\*)/)
    .filter(Boolean)
    .map((piece) => {
      const bold = /^\*\*.+\*\*$/.test(piece);
      return { text: (bold ? piece.slice(2, -2) : piece).replace(/(?<![\w*])\*(\S(?:[^*]*\S)?)\*(?![\w*])/g, '$1').replace(/\\([*_#|[\]])/g, '$1'), bold };
    });
}

// The same as elements. Everything is added as text, so nothing in a summary can run or load anything.
// Also takes blocks that were read already.
export function markdownElements(markdown) {
  const fill = (tag, pieces) => {
    const node = document.createElement(tag);
    node.append(...pieces.map(({ text, bold }) => {
      if (!bold) return text;
      const strong = document.createElement('strong');
      strong.textContent = text;
      return strong;
    }));
    return node;
  };
  return (Array.isArray(markdown) ? markdown : parseMarkdown(markdown)).map((block) => {
    if (block.type === 'heading') return fill(block.level < 3 ? 'h3' : 'h4', block.text);
    if (block.type === 'paragraph') return fill('p', block.text);
    if (block.type === 'table') {
      const table = document.createElement('table');
      block.rows.forEach((row, i) => {
        const line = document.createElement('tr');
        line.append(...row.map((cell) => fill(i ? 'td' : 'th', cell)));
        table.append(line);
      });
      const frame = document.createElement('div');
      frame.className = 'table';
      frame.append(table);
      return frame;
    }
    const list = document.createElement(block.type === 'numbers' ? 'ol' : 'ul');
    if (block.type === 'numbers') list.start = block.first;
    list.append(...block.items.map(({ depth, text }) => {
      const item = fill('li', text);
      if (depth) item.className = 'inner';
      return item;
    }));
    return list;
  });
}
