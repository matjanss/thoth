// Writes a Word document (.docx): a ZIP file with XML in it. `blocks` are those of parseMarkdown(), and these:
// - { type: 'title', text }
// - { type: 'facts', rows: [[name, value]] }
// - { type: 'photo', blob, width, height, caption }
// - { type: 'signature', labels }: lines to fill in by hand
// - { type: 'break' }: a new page
import { makeZip } from './zip.js';

const MAIN = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELATED = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WIDTH = 9070; // Of the text on A4 with margins of 2.5 cm, in twentieths of a point
const POINT = 12700; // The unit of pictures
const PICTURE = [453, 480]; // The most points a photo takes: the width of the text, and two thirds of the page

const escape = (text) =>
  String(text).toWellFormed().replace(/[^\t\n\r\u0020-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const run = ({ text, bold }) => {
  const lines = text.split('\n').map((line) => `<w:t xml:space="preserve">${escape(line)}</w:t>`);
  return `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}${lines.join('<w:br/>')}</w:r>`;
};
const paragraph = (pieces, style, more = '') => {
  const about = `${style ? `<w:pStyle w:val="${style}"/>` : ''}${more}`;
  return `<w:p>${about && `<w:pPr>${about}</w:pPr>`}${pieces.map(run).join('')}</w:p>`;
};
const plain = (text) => [{ text }];

function table(rows, widths, { lines, header } = {}) {
  const border = (kind) => ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} w:val="${kind}" w:sz="4" w:space="0" w:color="A6B5B2"/>`).join('');
  const line = (cells, i) => {
    const head = header && i === 0;
    const about = `<w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>`;
    return `<w:tr>${about}${widths.map((width, column) => {
      const cell = (cells[column] ?? []).map((piece) => (head ? { ...piece, bold: true } : piece));
      return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF5F3"/>' : ''}</w:tcPr>${paragraph(cell, 'InTable')}</w:tc>`;
    }).join('')}</w:tr>`;
  };
  return `<w:tbl><w:tblPr><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblBorders>${border(lines ? 'single' : 'nil')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${lines ? 100 : 0}" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${rows.map(line).join('')}</w:tbl>`;
}

// Wider columns for more text, but none so narrow that every word is cut.
function widthsOf(rows) {
  const count = Math.max(...rows.map((row) => row.length));
  const sizes = Array.from({ length: count }, (_, i) => Math.min(60, Math.max(12, ...rows.map((row) => (row[i] ?? []).reduce((sum, { text }) => sum + text.length, 0)))));
  const total = sizes.reduce((a, b) => a + b);
  return sizes.map((size) => Math.floor((size / total) * WIDTH));
}

function picture({ width, height, caption }, number) {
  const scale = Math.min(PICTURE[0] / width, PICTURE[1] / height, 0.75); // A pixel is at most three quarters of a point.
  const [x, y] = [width, height].map((size) => Math.max(1, Math.round(size * scale * POINT)));
  const name = `<wp:docPr id="${number}" name="Photo ${number}" descr="${escape(caption || `Photo ${number}`)}"/>`;
  return `<w:p><w:pPr>${caption ? '<w:keepNext/>' : ''}<w:spacing w:before="200" w:after="80"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${x}" cy="${y}"/>${name}`
    + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${number}" name="Photo ${number}"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="photo${number}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${x}" cy="${y}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
    + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>${caption ? paragraph(plain(caption), 'Caption') : ''}`;
}

const style = (id, name, about, text, { based = 'Normal', next = 'Normal' } = {}) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${based}"/><w:next w:val="${next}"/>`}<w:qFormat/><w:pPr>${about}</w:pPr><w:rPr>${text}</w:rPr></w:style>`;
const heading = (level, size, before) =>
  style(`Heading${level}`, `heading ${level}`, `<w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="80"/><w:outlineLvl w:val="${level - 1}"/>`, `<w:b/><w:color w:val="0B665D"/><w:sz w:val="${size}"/>`);
const styles = (language) => `${HEAD}<w:styles xmlns:w="${MAIN}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${language}"/></w:rPr></w:rPrDefault></w:docDefaults>${[
  style('Normal', 'Normal', '<w:spacing w:after="120" w:line="264" w:lineRule="auto"/>', ''),
  style('Title', 'Title', '<w:keepNext/><w:spacing w:after="200"/>', '<w:b/><w:sz w:val="40"/>'),
  heading(1, 28, 320), heading(2, 24, 240), heading(3, 22, 200),
  style('ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/>', '', { next: 'ListParagraph' }),
  style('InTable', 'Table text', '<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>', '', { next: 'InTable' }),
  style('Caption', 'caption', '<w:spacing w:after="200"/>', '<w:i/><w:color w:val="516662"/><w:sz w:val="19"/>'),
].join('')}</w:styles>`;

// One kind of bullets, and every numbered list by itself, because each starts again.
function numbering(starts) {
  const level = (depth, format, text, start = 1) =>
    `<w:lvl w:ilvl="${depth}"><w:start w:val="${start}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${425 * (depth + 1)}" w:hanging="425"/></w:pPr></w:lvl>`;
  const list = (id, levels) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`;
  const kinds = [list(0, level(0, 'bullet', '•') + level(1, 'bullet', '–')), ...starts.map((start, i) => list(i + 1, level(0, 'decimal', '%1.', start) + level(1, 'bullet', '–')))];
  return `${HEAD}<w:numbering xmlns:w="${MAIN}">${kinds.join('')}${kinds.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('')}</w:numbering>`;
}

export async function toDocx(blocks, { title, language = 'en-GB', page = 'Page' }) {
  const photos = [];
  const starts = [];
  const write = {
    title: ({ text }) => paragraph(plain(text), 'Title'),
    facts: ({ rows }) => table(rows.map(([name, value]) => [[{ text: name, bold: true }], plain(value)]), [1900, WIDTH - 1900]),
    heading: ({ level, text }) => paragraph(text, `Heading${Math.min(3, Math.max(1, level - 1))}`), // Models start at the second level.
    paragraph: ({ text }) => paragraph(text),
    table: ({ rows }) => table(rows, widthsOf(rows), { lines: true, header: true }) + paragraph([]), // Two tables in a row would become one.
    list({ type, items, first = 1 }) {
      const id = type === 'numbers' ? starts.push(first) + 1 : 1;
      return items.map(({ depth, text }) => paragraph(text, 'ListParagraph', `<w:numPr><w:ilvl w:val="${depth}"/><w:numId w:val="${id}"/></w:numPr>`)).join('');
    },
    photo: (photo) => picture(photo, photos.push(photo)),
    signature({ labels }) {
      const cells = labels.map((label) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(WIDTH / labels.length)}" w:type="dxa"/></w:tcPr>${paragraph([], 'InTable', '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="516662"/></w:pBdr><w:spacing w:before="700"/><w:ind w:right="300"/>')}${paragraph(plain(label), 'InTable')}</w:tc>`);
      return `<w:tbl><w:tblPr><w:tblW w:w="${WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${labels.map(() => `<w:gridCol w:w="${Math.floor(WIDTH / labels.length)}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join('')}</w:tr></w:tbl>${paragraph([])}`;
    },
    break: () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  };
  const body = blocks.map((block) => (write[block.type] ?? write.list)(block)).join('');
  const relation = (id, kind, target) => `<Relationship Id="${id}" Type="${RELATED}/${kind}" Target="${target}"/>`;
  const relations = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join('')}</Relationships>`;
  const file = ({ blob }, i) => `media/photo${i + 1}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
  const part = (name, kind) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-${kind}+xml"/>`;
  const word = 'officedocument.wordprocessingml';
  const files = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>${part('word/document.xml', `${word}.document.main`)}${part('word/styles.xml', `${word}.styles`)}${part('word/numbering.xml', `${word}.numbering`)}${part('word/footer1.xml', `${word}.footer`)}${part('docProps/core.xml', 'package.core-properties')}</Types>`,
    '_rels/.rels': relations([relation('main', 'officeDocument', 'word/document.xml'), '<Relationship Id="about" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>']),
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escape(title)}</dc:title><dc:language>${language}</dc:language></cp:coreProperties>`,
    'word/document.xml': `${HEAD}<w:document xmlns:w="${MAIN}" xmlns:r="${RELATED}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/_rels/document.xml.rels': relations([relation('styles', 'styles', 'styles.xml'), relation('lists', 'numbering', 'numbering.xml'), relation('footer', 'footer', 'footer1.xml'), ...photos.map((photo, i) => relation(`photo${i + 1}`, 'image', file(photo, i)))]),
    'word/styles.xml': styles(language),
    'word/numbering.xml': numbering(starts),
    'word/footer1.xml': `${HEAD}<w:ftr xmlns:w="${MAIN}"><w:p><w:pPr><w:pStyle w:val="Caption"/><w:jc w:val="right"/></w:pPr>${run({ text: `${page} ` })}<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`,
  };
  const zip = await makeZip([...Object.entries(files).map(([name, text]) => ({ name, blob: new Blob([text]) })), ...photos.map((photo, i) => ({ name: `word/${file(photo, i)}`, blob: photo.blob }))]);
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
