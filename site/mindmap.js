// Draws a summary as a mind map: the title in the middle, the headings around it, and their points further out.
// layout() only calculates, so that the page and the picture to download show the same map.
import { t } from './i18n.js';
import { outline } from './outline.js';

const FONT = "'Schibsted Grotesk', system-ui, sans-serif";
const LEVELS = [ // From the middle outwards
  { size: 19, weight: 750, width: 170, padX: 18, padY: 14, gap: 26 },
  { size: 16, weight: 650, width: 180, padX: 12, padY: 7, gap: 22 },
  { size: 15, weight: 400, width: 225, padX: 6, padY: 5, gap: 8 },
  { size: 14, weight: 400, width: 180, padX: 6, padY: 4, gap: 5 },
];
const REACH = 32; // Between two columns, for the lines
const MARGIN = 16;
const LINES = 5; // Longer points are cut off
export const COLOURS = ['#0b7a6f', '#c2452a', '#3d5bb8', '#8a5a00', '#9a3a80', '#4d7414', '#6a4bb5', '#1c6d94']; // As in style.css
const levelOf = (depth) => LEVELS[Math.min(depth, LEVELS.length - 1)];
const fontOf = ({ size, weight }) => `${weight} ${size}px ${FONT}`;

// One heading around everything adds nothing, because the title is in the middle already.
export function mapPoints(markdown) {
  const filled = (points) => points.map((point) => ({ ...point, children: filled(point.children) })).filter(({ heading, children }) => !heading || children.length);
  const points = filled(outline(markdown));
  const branches = points.length === 1 && points[0].children.some(({ children }) => children.length) ? points[0].children : points;
  // Next to headings, loose lines are only a date or an introduction.
  return branches.some(({ heading }) => heading) ? branches.filter(({ heading }) => heading) : branches;
}
export const canDraw = (markdown) => mapPoints(markdown).length > 1;

// `measure(text, font)` gives the width of a text in pixels.
function wrap(text, level, measure) {
  const font = fontOf(level);
  const fits = (line) => measure(line, font) <= level.width;
  const lines = [''];
  for (let word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (fits(longer)) {
      lines[lines.length - 1] = longer;
      continue;
    }
    if (lines.at(-1)) lines.push('');
    while (!fits(word)) {
      const letters = [...word];
      let count = letters.length - 1;
      while (count > 1 && !fits(letters.slice(0, count).join(''))) count--;
      lines[lines.length - 1] = letters.slice(0, count).join('');
      word = letters.slice(count).join('');
      if (!word) break;
      lines.push('');
    }
    lines[lines.length - 1] = word;
  }
  if (lines.length <= LINES) return { lines };
  const last = lines[LINES - 1].replace(/[\s.,;:]+$/, '');
  return { lines: [...lines.slice(0, LINES - 1), `${last}…`], cut: true };
}

// Gives { width, height, nodes, links }. A node is { x, y, width, height, depth, colour, lines, full }, with x and y of its
// top left corner. A link goes from one point to another: { from: [x, y], to: [x, y], colour }.
export function layout(title, markdown, measure) {
  const build = ({ text, children }, depth, colour) => {
    const level = levelOf(depth);
    const { lines, cut } = wrap(text, level, measure);
    const node = { depth, colour, lines, full: cut ? text : undefined, children: children.map((child) => build(child, depth + 1, colour)) };
    node.width = Math.max(...lines.map((line) => measure(line, fontOf(level)))) + 2 * level.padX;
    node.height = lines.length * lineHeight(level) + 2 * level.padY;
    node.room = Math.max(node.height, roomFor(node.children));
    return node;
  };
  const roomFor = (nodes) => nodes.reduce((sum, { room }) => sum + room, 0) + Math.max(0, nodes.length - 1) * (nodes.length ? levelOf(nodes[0].depth).gap : 0);

  const middle = build({ text: title, children: [] }, 0);
  const branches = mapPoints(markdown).map((point, i) => build(point, 1, i % COLOURS.length));

  // The first branches go on the right and the others on the left, where the two sides differ least in height.
  let right = branches.length;
  let least = Infinity;
  for (let count = 1; count <= branches.length; count++) {
    const height = Math.max(roomFor(branches.slice(0, count)), roomFor(branches.slice(count)));
    if (height < least) [least, right] = [height, count];
  }

  const nodes = [middle];
  const links = [];
  middle.x = -middle.width / 2;
  middle.y = -middle.height / 2;
  for (const [side, group] of [[1, branches.slice(0, right)], [-1, branches.slice(right)]]) {
    const columns = []; // The widest node of each depth
    const widen = (list) => list.forEach((node) => {
      columns[node.depth] = Math.max(columns[node.depth] ?? 0, node.width);
      widen(node.children);
    });
    widen(group);
    const place = (list, parent, top, edge) => {
      let y = top;
      for (const node of list) {
        node.y = y + (node.room - node.height) / 2;
        node.x = side > 0 ? edge : edge - node.width;
        const start = parent === middle ? [0, 0] : [side > 0 ? parent.x + parent.width : parent.x, parent.y + parent.height / 2];
        links.push({ from: start, to: [side > 0 ? node.x : node.x + node.width, node.y + node.height / 2], colour: node.colour });
        nodes.push(node);
        place(node.children, node, y + (node.room - roomFor(node.children)) / 2, edge + side * (columns[node.depth] + REACH));
        y += node.room + levelOf(node.depth).gap;
      }
    };
    place(group, middle, -roomFor(group) / 2, side * (middle.width / 2 + REACH));
  }

  const left = Math.min(...nodes.map(({ x }) => x)) - MARGIN;
  const top = Math.min(...nodes.map(({ y }) => y)) - MARGIN;
  for (const node of nodes) {
    node.x -= left;
    node.y -= top;
  }
  for (const { from, to } of links) for (const point of [from, to]) {
    point[0] -= left;
    point[1] -= top;
  }
  return {
    width: Math.ceil(Math.max(...nodes.map(({ x, width }) => x + width)) + MARGIN),
    height: Math.ceil(Math.max(...nodes.map(({ y, height }) => y + height)) + MARGIN),
    nodes: nodes.map(({ children, room, ...node }) => node),
    links,
  };
}
const lineHeight = ({ size }) => Math.round(size * 1.3);

let pen;
function measureText(text, font) {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = font;
  return pen.measureText(text).width;
}
// The typeface has to be there before anything is measured.
const fontsReady = () => Promise.all(LEVELS.map((level) => document.fonts.load(fontOf(level)))).catch(() => {});

const curve = ({ from: [x, y], to: [u, v] }) => `M${x} ${y}C${(x + u) / 2} ${y} ${(x + u) / 2} ${v} ${u} ${v}`;
const baseline = (node, level, i) => node.y + level.padY + lineHeight(level) * (i + 0.5) + level.size * 0.35;

// As an element. The colours come from style.css, so that they also fit the dark theme.
export async function drawMap(title, markdown) {
  await fontsReady();
  const map = layout(title, markdown, measureText);
  const make = (name, attributes, ...children) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(key, value);
    node.append(...children);
    return node;
  };
  const svg = make('svg', { viewBox: `0 0 ${map.width} ${map.height}`, width: map.width, height: map.height, role: 'group', 'aria-label': t`Mind map of ${title}` });
  svg.append(...map.links.map((link) => make('path', { d: curve(link), 'data-colour': link.colour })));
  svg.append(...map.nodes.map((node) => {
    const level = levelOf(node.depth);
    const group = make('g', { class: `level${Math.min(node.depth, 2)}`, 'data-colour': node.colour });
    if (node.full) group.append(make('title', {}, node.full));
    group.append(
      make('rect', { x: node.x, y: node.y, width: node.width, height: node.height, rx: node.depth ? 8 : 14 }),
      make('text', { 'font-size': level.size, 'font-weight': level.weight }, ...node.lines.map((line, i) => make('tspan', { x: node.x + level.padX, y: baseline(node, level, i) }, line))),
    );
    return group;
  }));
  return svg;
}

const LARGEST = 40e6; // Pixels that every browser can still turn into a picture
const LONGEST = 8000;

// As a picture on white, for a document or a presentation.
export async function mapPicture(title, markdown) {
  await fontsReady();
  const map = layout(title, markdown, measureText);
  const scale = Math.min(2, Math.sqrt(LARGEST / (map.width * map.height)), LONGEST / map.width, LONGEST / map.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(map.width * scale);
  canvas.height = Math.floor(map.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.lineWidth = 2;
  for (const link of map.links) {
    context.strokeStyle = COLOURS[link.colour];
    context.stroke(new Path2D(curve(link)));
  }
  for (const node of map.nodes) {
    const level = levelOf(node.depth);
    if (node.depth < 2) {
      context.fillStyle = node.depth ? COLOURS[node.colour] : '#0d3835';
      context.beginPath();
      context.roundRect(node.x, node.y, node.width, node.height, node.depth ? 8 : 14);
      context.fill();
    }
    context.fillStyle = node.depth < 2 ? '#fff' : '#10211f';
    context.font = fontOf(level);
    node.lines.forEach((line, i) => context.fillText(line, node.x + level.padX, baseline(node, level, i)));
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(t('This browser could not make the picture.'));
  return blob;
}
