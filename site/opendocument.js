// Writes OpenDocument files, the open standard (ISO/IEC 26300) of LibreOffice and others: text (.odt) and spreadsheets (.ods).
// Like a Word file, each is a ZIP file with XML in it.
import { pictureSize, WIDTH, widthsOf } from './word.js';
import { escapeXml } from './xml.js';
import { makeZip } from './zip.js';

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const VERSION = 'office:version="1.2"';
const SPACES = Object.entries({
  office: 'office', style: 'style', text: 'text', table: 'table', draw: 'drawing', meta: 'meta', number: 'datastyle', config: 'config', svg: 'svg-compatible', fo: 'xsl-fo-compatible',
}).map(([name, space]) => `xmlns:${name}="urn:oasis:names:tc:opendocument:xmlns:${space}:1.0"`).join(' ') + ' xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/"';
const root = (name, content) => `${HEAD}<office:${name} ${SPACES} ${VERSION}>${content}</office:${name}>`;
const TEXT = 'application/vnd.oasis.opendocument.text';
const SHEET = 'application/vnd.oasis.opendocument.spreadsheet';
const FONTS = '<office:font-face-decls><style:font-face style:name="Sans" svg:font-family="\'Liberation Sans\', Arial, sans-serif" style:font-family-generic="swiss" style:font-pitch="variable"/></office:font-face-decls>';

// More than one space in a row, tabs and new lines have their own elements.
const inline = (text) => escapeXml(text)
  .replace(/ {2,}/g, (spaces) => ` <text:s text:c="${spaces.length - 1}"/>`)
  .replaceAll('\t', '<text:tab/>').replace(/\r?\n/g, '<text:line-break/>');
const run = ({ text, bold }) => (bold ? `<text:span text:style-name="Strong">${inline(text)}</text:span>` : inline(text));
const paragraph = (pieces, style = 'Standard') => `<text:p text:style-name="${style}">${pieces.map(run).join('')}</text:p>`;
const plain = (text) => [{ text }];
const cm = (twentieths) => `${((twentieths / 1440) * 2.54).toFixed(3)}cm`;

const language = (code) => {
  const [name, country = 'none'] = code.split('-');
  return `fo:language="${name}" fo:country="${country}"`;
};

function pack(type, files, { title, code }, photos = []) {
  const all = {
    ...files,
    'meta.xml': root('document-meta', `<office:meta><meta:generator>Thoth</meta:generator><dc:title>${escapeXml(title)}</dc:title><dc:language>${code}</dc:language></office:meta>`),
  };
  const entry = (path, kind, more = '') => `<manifest:file-entry manifest:full-path="${path}" manifest:media-type="${kind}"${more}/>`;
  const manifest = `${HEAD}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">${[
    entry('/', type, ' manifest:version="1.2"'), ...Object.keys(all).map((path) => entry(path, 'text/xml')), ...photos.map(({ path, blob }) => entry(path, blob.type)),
  ].join('')}</manifest:manifest>`;
  return makeZip([
    { name: 'mimetype', blob: new Blob([type]) }, // Has to be the first one.
    ...Object.entries({ ...all, 'META-INF/manifest.xml': manifest }).map(([name, text]) => ({ name, blob: new Blob([text]) })),
    ...photos.map(({ path, blob }) => ({ name: path, blob })),
  ]).then((zip) => new Blob([zip], { type }));
}

// The looks of a text, with names that show up in the list of styles, so that they are easy to change.
const style = (name, about, text = '', { shown = name, parent = 'Standard', next = 'Standard', more = '' } = {}) =>
  `<style:style style:name="${name}" style:display-name="${shown}" style:family="paragraph"${name === 'Standard' ? '' : ` style:parent-style-name="${parent}" style:next-style-name="${next}"`}${more}><style:paragraph-properties ${about}/>${text && `<style:text-properties ${text}/>`}</style:style>`;
const heading = (level, size, before) =>
  style(`Heading_20_${level}`, `fo:margin-top="${before}pt" fo:margin-bottom="4pt" fo:keep-with-next="always" fo:keep-together="always"`, `fo:font-size="${size}pt" fo:font-weight="bold" fo:color="#0b665d"`, { shown: `Heading ${level}`, more: ` style:default-outline-level="${level}"` });
const textStyles = (code, page) => root('document-styles', `${FONTS}<office:styles><style:default-style style:family="paragraph"><style:paragraph-properties style:tab-stop-distance="1.25cm"/><style:text-properties style:font-name="Sans" fo:font-size="10.5pt" ${language(code)}/></style:default-style>${[
  style('Standard', 'fo:margin-top="0pt" fo:margin-bottom="6pt" fo:line-height="115%" fo:orphans="2" fo:widows="2"'),
  style('Title', 'fo:margin-bottom="10pt" fo:keep-with-next="always"', 'fo:font-size="20pt" fo:font-weight="bold"'),
  heading(1, 14, 16), heading(2, 12, 12), heading(3, 11, 10),
  style('List', 'fo:margin-bottom="3pt"', '', { next: 'List' }),
  style('Table_20_text', 'fo:margin-top="2pt" fo:margin-bottom="2pt" fo:line-height="100%"', '', { shown: 'Table text', next: 'Table_20_text' }),
  style('Table_20_heading', 'fo:keep-with-next="always"', 'fo:font-weight="bold"', { shown: 'Table heading', parent: 'Table_20_text', next: 'Table_20_text' }),
  style('Signature', 'fo:margin-top="35pt" fo:margin-right="0.5cm" fo:border-bottom="0.75pt solid #516662" fo:keep-with-next="always"', '', { parent: 'Table_20_text' }),
  style('Photo', 'fo:margin-top="10pt" fo:margin-bottom="4pt"'),
  style('Caption', 'fo:margin-bottom="10pt"', 'fo:font-size="9.5pt" fo:font-style="italic" fo:color="#516662"'),
  style('Footer', 'fo:text-align="end"', '', { parent: 'Caption' }),
].join('')}<style:style style:name="Strong" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>${listStyle('Bullets', false)}${listStyle('Numbers', true)}</office:styles>`
  + '<office:automatic-styles><style:page-layout style:name="A4"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin-top="2.5cm" fo:margin-bottom="1.5cm" fo:margin-left="2.5cm" fo:margin-right="2.5cm"/><style:footer-style><style:header-footer-properties fo:min-height="1cm" fo:margin-top="0.4cm"/></style:footer-style></style:page-layout></office:automatic-styles>'
  + `<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4"><style:footer><text:p text:style-name="Footer">${escapeXml(page)} <text:page-number text:select-page="current">1</text:page-number></text:p></style:footer></style:master-page></office:master-styles>`);
function listStyle(name, numbers) {
  const place = (level) => `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${0.75 * level}cm" fo:text-indent="-0.75cm" fo:margin-left="${0.75 * level}cm"/></style:list-level-properties>`;
  const bullet = (level, sign) => `<text:list-level-style-bullet text:level="${level}" text:bullet-char="${sign}">${place(level)}</text:list-level-style-bullet>`;
  return `<text:list-style style:name="${name}">${numbers ? `<text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix=".">${place(1)}</text:list-level-style-number>` : bullet(1, '•')}${bullet(2, '–')}</text:list-style>`;
}

// A list inside a list belongs to the point above it.
function list({ type, items, first = 1 }) {
  const name = type === 'numbers' ? 'Numbers' : 'Bullets';
  const points = [];
  for (const { depth, text } of items) {
    if (depth && points.length) points.at(-1).inner.push(text);
    else points.push({ text, inner: [] });
  }
  const item = (text, inner = [], more = '') => `<text:list-item${more}>${paragraph(text, 'List')}${inner.length ? `<text:list>${inner.map((one) => item(one)).join('')}</text:list>` : ''}</text:list-item>`;
  return `<text:list text:style-name="${name}">${points.map(({ text, inner }, i) => item(text, inner, i === 0 && type === 'numbers' ? ` text:start-value="${first}"` : '')).join('')}</text:list>`;
}

// `blocks` are the same as for toDocx() in word.js.
export async function toOdt(blocks, { title, language: code = 'en-GB', page = 'Page' }) {
  const photos = [];
  const columns = []; // The widths that are used
  let tables = 0;
  let onNewPage = false;
  const table = (rows, widths, { kind, header, look }) => {
    const column = (width) => {
      if (!columns.includes(width)) columns.push(width);
      return `<table:table-column table:style-name="Column${width}"/>`;
    };
    const lines = rows.map((row, i) => {
      const head = header && i === 0;
      return `<table:table-row table:style-name="Row">${widths.map((_, at) => `<table:table-cell table:style-name="${head ? 'HeadCell' : kind}" office:value-type="string">${paragraph(row[at] ?? [], look?.(i, at) ?? (head ? 'Table_20_heading' : 'Table_20_text'))}</table:table-cell>`).join('')}</table:table-row>`;
    });
    if (header) lines[0] = `<table:table-header-rows>${lines[0]}</table:table-header-rows>`;
    return `<table:table table:name="Table${++tables}" table:style-name="Table">${widths.map(column).join('')}${lines.join('')}</table:table>`;
  };
  const write = {
    title: ({ text }) => paragraph(plain(text), 'Title'),
    facts: ({ rows }) => table(rows.map(([name, value]) => [[{ text: name, bold: true }], plain(value)]), [1900, WIDTH - 1900], { kind: 'OpenCell' }),
    heading({ level, text }) {
      const depth = Math.min(3, Math.max(1, level - 1)); // Models start at the second level.
      const name = onNewPage ? `NewPage${depth}` : `Heading_20_${depth}`;
      onNewPage = false;
      return `<text:h text:style-name="${name}" text:outline-level="${depth}">${text.map(run).join('')}</text:h>`;
    },
    paragraph: ({ text }) => paragraph(text),
    table: ({ rows }) => table(rows, widthsOf(rows), { kind: 'Cell', header: true }) + paragraph([]),
    photo(photo) {
      const number = photos.push({ path: `Pictures/photo${photos.length + 1}.${photo.blob.type === 'image/png' ? 'png' : 'jpg'}`, blob: photo.blob });
      const [width, height] = pictureSize(photo).map((points) => `${points.toFixed(2)}pt`);
      const frame = `<draw:frame draw:name="Photo ${number}" text:anchor-type="as-char" svg:width="${width}" svg:height="${height}"><draw:image xlink:href="${photos.at(-1).path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/><svg:desc>${escapeXml(photo.caption || `Photo ${number}`)}</svg:desc></draw:frame>`;
      return `<text:p text:style-name="${photo.caption ? 'PhotoAbove' : 'Photo'}">${frame}</text:p>${photo.caption ? paragraph(plain(photo.caption), 'Caption') : ''}`;
    },
    signature: ({ labels }) => table([[], labels.map(plain)], labels.map(() => Math.floor(WIDTH / labels.length)), { kind: 'OpenCell', look: (row) => (row ? undefined : 'Signature') }) + paragraph([]),
    break() {
      onNewPage = true; // Belongs to the heading that follows.
      return '';
    },
  };
  const body = blocks.map((block) => (write[block.type] ?? list)(block)).join('');
  const cell = (name, about) => `<style:style style:name="${name}" style:family="table-cell"><style:table-cell-properties ${about}/></style:style>`;
  const own = [
    ...[1, 2, 3].map((level) => `<style:style style:name="NewPage${level}" style:family="paragraph" style:parent-style-name="Heading_20_${level}"><style:paragraph-properties fo:break-before="page"/></style:style>`),
    '<style:style style:name="PhotoAbove" style:family="paragraph" style:parent-style-name="Photo"><style:paragraph-properties fo:keep-with-next="always"/></style:style>',
    `<style:style style:name="Table" style:family="table"><style:table-properties style:width="${cm(WIDTH)}" table:align="left"/></style:style>`,
    '<style:style style:name="Row" style:family="table-row"><style:table-row-properties fo:keep-together="always"/></style:style>',
    ...columns.map((width) => `<style:style style:name="Column${width}" style:family="table-column"><style:table-column-properties style:column-width="${cm(width)}"/></style:style>`),
    cell('Cell', 'fo:padding="0.1cm" fo:border="0.5pt solid #a6b5b2"'),
    cell('HeadCell', 'fo:padding="0.1cm" fo:border="0.5pt solid #a6b5b2" fo:background-color="#eef5f3"'),
    cell('OpenCell', 'fo:padding="0cm" fo:border="none"'),
  ].join('');
  return pack(TEXT, {
    'content.xml': root('document-content', `${FONTS}<office:automatic-styles>${own}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body>`),
    'styles.xml': textStyles(code, page),
  }, { title, code }, photos);
}

// Spreadsheets don't allow every name: not these signs, not too long for Excel, and not twice the same.
function sheetNames(sheets) {
  const used = new Set();
  return sheets.map(({ name }, i) => {
    const base = name.replace(/[[\]*?:/\\]/g, ' ').replace(/\s+/g, ' ').replace(/^[' ]+|[' ]+$/g, '') || `Table ${i + 1}`;
    let result = base.slice(0, 31).trim();
    for (let count = 2; used.has(result.toLowerCase()); count++) result = `${base.slice(0, 27).trim()} ${count}`;
    used.add(result.toLowerCase());
    return result;
  });
}

// `sheets` are { name, widths, rows }, with the headings as the first row and widths in centimetres. A cell is a text, or
// { seconds } for a time that can be calculated with. Everything else is text, so nothing in a transcript becomes a formula.
export async function toOds(sheets, { title, language: code = 'en-GB' }) {
  const names = sheetNames(sheets);
  const widths = [...new Set(sheets.flatMap((sheet) => sheet.widths))];
  const cell = (value, head) => {
    if (value === undefined || value === '') return '<table:table-cell table:style-name="Text"/>';
    if (value.seconds === undefined) return `<table:table-cell table:style-name="${head ? 'Head' : 'Text'}" office:value-type="string">${value.split(/\r?\n/).map((line) => `<text:p>${inline(line)}</text:p>`).join('')}</table:table-cell>`;
    const whole = Math.floor(value.seconds);
    const [h, m, s] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60].map((part) => String(part).padStart(2, '0'));
    return `<table:table-cell table:style-name="Time" office:value-type="time" office:time-value="PT${h}H${m}M${s}S"><text:p>${h}:${m}:${s}</text:p></table:table-cell>`;
  };
  const row = (cells, count, head) => `<table:table-row table:style-name="Row">${Array.from({ length: count }, (_, i) => cell(cells[i], head)).join('')}</table:table-row>`;
  const tables = sheets.map(({ rows: [head, ...rows], widths: wide }, i) =>
    `<table:table table:name="${escapeXml(names[i])}" table:style-name="Sheet">${wide.map((width) => `<table:table-column table:style-name="Column${widths.indexOf(width)}" table:default-cell-style-name="Text"/>`).join('')}<table:table-header-rows>${row(head, wide.length, true)}</table:table-header-rows>${rows.map((cells) => row(cells, wide.length)).join('')}</table:table>`);
  const quoted = (name) => `'${name.replaceAll("'", "''")}'`;
  // The arrows to filter with, for example on one speaker
  const filters = sheets.map(({ rows, widths: wide }, i) => {
    const address = `${quoted(names[i])}.A1:${quoted(names[i])}.${letters(wide.length)}${rows.length}`;
    return `<table:database-range table:name="Filter${i + 1}" table:target-range-address="${escapeXml(address)}" table:display-filter-buttons="true"/>`;
  });
  const look = (name, about, more = '') => `<style:style style:name="${name}" style:family="table-cell" style:parent-style-name="Default"${more}><style:table-cell-properties ${about}/>${name === 'Head' ? '<style:text-properties fo:font-weight="bold"/>' : ''}</style:style>`;
  const own = [
    '<number:time-style style:name="Clock" number:truncate-on-overflow="false"><number:hours number:style="long"/><number:text>:</number:text><number:minutes number:style="long"/><number:text>:</number:text><number:seconds number:style="long"/></number:time-style>',
    ...widths.map((width, i) => `<style:style style:name="Column${i}" style:family="table-column"><style:table-column-properties style:column-width="${width}cm"/></style:style>`),
    '<style:style style:name="Row" style:family="table-row"><style:table-row-properties style:use-optimal-row-height="true"/></style:style>',
    '<style:style style:name="Sheet" style:family="table" style:master-page-name="Default"><style:table-properties table:display="true"/></style:style>',
    look('Text', 'fo:wrap-option="wrap" style:vertical-align="top"'),
    look('Head', 'fo:wrap-option="wrap" style:vertical-align="top" fo:background-color="#eef5f3"'),
    look('Time', 'style:vertical-align="top"', ' style:data-style-name="Clock"'),
  ].join('');
  // Keeps the headings in view.
  const item = (name, type, value) => `<config:config-item config:name="${name}" config:type="${type}">${value}</config:config-item>`;
  const view = names.map((name) => `<config:config-item-map-entry config:name="${escapeXml(name)}">${item('VerticalSplitMode', 'short', 2)}${item('VerticalSplitPosition', 'int', 1)}${item('ActiveSplitRange', 'short', 2)}${item('PositionBottom', 'int', 1)}</config:config-item-map-entry>`).join('');
  return pack(SHEET, {
    'content.xml': root('document-content', `${FONTS}<office:automatic-styles>${own}</office:automatic-styles><office:body><office:spreadsheet>${tables.join('')}<table:database-ranges>${filters.join('')}</table:database-ranges></office:spreadsheet></office:body>`),
    'styles.xml': root('document-styles', `${FONTS}<office:styles><style:default-style style:family="table-cell"><style:text-properties style:font-name="Sans" fo:font-size="10pt" ${language(code)}/></style:default-style><style:style style:name="Default" style:family="table-cell"/></office:styles><office:automatic-styles><style:page-layout style:name="Wide"><style:page-layout-properties fo:page-width="29.7cm" fo:page-height="21cm" style:print-orientation="landscape" fo:margin="1.5cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="Wide"/></office:master-styles>`),
    'settings.xml': root('document-settings', `<office:settings><config:config-item-set config:name="ooo:view-settings"><config:config-item-map-indexed config:name="Views"><config:config-item-map-entry>${item('ViewId', 'string', 'view1')}<config:config-item-map-named config:name="Tables">${view}</config:config-item-map-named></config:config-item-map-entry></config:config-item-map-indexed></config:config-item-set></office:settings>`).replace('xmlns:office', 'xmlns:ooo="http://openoffice.org/2004/office" xmlns:office'),
  }, { title, code });
}
const letters = (count) => (count > 26 ? String.fromCharCode(64 + Math.floor((count - 1) / 26)) : '') + String.fromCharCode(65 + ((count - 1) % 26));
