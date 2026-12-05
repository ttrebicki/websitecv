/**
 * Builds public/cv.pdf from the cv export in src/content/site.ts.
 * Two A4 pages, one column, selectable text. Portrait on page 1 only.
 *
 * Run from the repo root:
 *   cp scripts/build-cv.tsx scripts/build-cv.ts && node scripts/build-cv.ts; rm -f scripts/build-cv.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { cv } from '../src/content/site.ts';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const CONTENT_X = 44;
const CONTENT_RIGHT = 551;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_X;
const FOOTER_CLEARANCE = 44;
const BULLET = '•';

const INK = [0.078, 0.129, 0.11] as const;
const MINT = [0.384, 0.992, 0.737] as const;
const DEEP = [0.071, 0.412, 0.365] as const;
const MUTED = [0.325, 0.396, 0.353] as const;
const PAPER = [0.957, 0.961, 0.941] as const;
const LINE = [0.827, 0.863, 0.824] as const;
const SOFT = [0.902, 0.922, 0.89] as const;

const HEADING_SIZE = 13.5;
const BODY_SIZE = 10.5;
const BODY_LEADING = 14.4;
const JOB_SIZE = 12.5;
const META_SIZE = 9;

type Rgb = readonly [number, number, number];

type TtfTable = { offset: number; length: number };

type TtfFont = {
  psName: string;
  unitsPerEm: number;
  ascent: number;
  descent: number;
  capHeight: number;
  italicAngle: number;
  bbox: [number, number, number, number];
  file: Buffer;
  glyphId: (codePoint: number) => number;
  glyphWidth: (gid: number) => number;
};

type DrawOp =
  | {
      kind: 'text';
      face: Face;
      size: number;
      x: number;
      y: number;
      text: string;
      color: Rgb;
    }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; color: Rgb }
  | { kind: 'image'; x: number; y: number; width: number; height: number };

type Cursor = { y: number };

type Face = 'body' | 'bodySemi' | 'display' | 'displayBold' | 'mono';

type FontSet = Record<Face, TtfFont>;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const findFont = (candidates: string[]): string => {
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`Font not found. Tried: ${candidates.join(', ')}`);
  return found;
};

const readU16 = (file: Buffer, offset: number) => file.readUInt16BE(offset);
const readI16 = (file: Buffer, offset: number) => file.readInt16BE(offset);
const readU32 = (file: Buffer, offset: number) => file.readUInt32BE(offset);
const readI32 = (file: Buffer, offset: number) => file.readInt32BE(offset);

const tableMap = (file: Buffer): Map<string, TtfTable> => {
  const numTables = readU16(file, 4);
  const tables = new Map<string, TtfTable>();
  for (let i = 0; i < numTables; i += 1) {
    const entry = 12 + i * 16;
    tables.set(file.toString('ascii', entry, entry + 4), {
      offset: readU32(file, entry + 8),
      length: readU32(file, entry + 12),
    });
  }
  return tables;
};

const requireTable = (tables: Map<string, TtfTable>, tag: string): TtfTable => {
  const table = tables.get(tag);
  if (!table) throw new Error(`TTF is missing table ${tag}`);
  return table;
};

const parseCmapLookup = (file: Buffer, cmap: TtfTable): ((code: number) => number) => {
  const start = cmap.offset;
  const numSubtables = readU16(file, start + 2);
  type Record = { platform: number; encoding: number; offset: number };
  const records: Record[] = [];
  for (let i = 0; i < numSubtables; i += 1) {
    const o = start + 4 + i * 8;
    records.push({
      platform: readU16(file, o),
      encoding: readU16(file, o + 2),
      offset: start + readU32(file, o + 4),
    });
  }

  const score = (record: Record) => {
    if (record.platform === 3 && record.encoding === 10) return 4;
    if (record.platform === 3 && record.encoding === 1) return 3;
    if (record.platform === 0 && record.encoding === 4) return 2;
    if (record.platform === 0) return 1;
    return 0;
  };

  const chosen = records.reduce<Record | undefined>((best, record) => {
    if (!best || score(record) > score(best)) return record;
    return best;
  }, undefined);
  if (!chosen || score(chosen) === 0) throw new Error('No Unicode cmap subtable');

  const format = readU16(file, chosen.offset);

  if (format === 12) {
    const nGroups = readU32(file, chosen.offset + 12);
    const groups: Array<{ start: number; end: number; glyph: number }> = [];
    for (let i = 0; i < nGroups; i += 1) {
      const o = chosen.offset + 16 + i * 12;
      groups.push({
        start: readU32(file, o),
        end: readU32(file, o + 4),
        glyph: readU32(file, o + 8),
      });
    }
    return (code) => {
      const group = groups.find((item) => code >= item.start && code <= item.end);
      if (!group) return 0;
      return group.glyph + (code - group.start);
    };
  }

  if (format !== 4) throw new Error(`Unsupported cmap format ${format}`);

  // Format 4: segmented coverage. idRangeOffset is a byte offset from its own
  // slot in the table, not an index into glyphIdArray.
  const segCount = readU16(file, chosen.offset + 6) / 2;
  const endCodesOff = chosen.offset + 14;
  const startCodesOff = endCodesOff + segCount * 2 + 2;
  const deltasOff = startCodesOff + segCount * 2;
  const rangeOff = deltasOff + segCount * 2;
  type Segment = {
    start: number;
    end: number;
    delta: number;
    rangeOffset: number;
    rangePos: number;
  };
  const segments: Segment[] = [];
  for (let i = 0; i < segCount; i += 1) {
    segments.push({
      start: readU16(file, startCodesOff + i * 2),
      end: readU16(file, endCodesOff + i * 2),
      delta: readI16(file, deltasOff + i * 2),
      rangeOffset: readU16(file, rangeOff + i * 2),
      rangePos: rangeOff + i * 2,
    });
  }

  return (code) => {
    const segment = segments.find((item) => code >= item.start && code <= item.end);
    if (!segment) return 0;
    if (segment.rangeOffset === 0) return (code + segment.delta) & 0xffff;
    const glyphPos = segment.rangePos + segment.rangeOffset + (code - segment.start) * 2;
    const gid = readU16(file, glyphPos);
    if (gid === 0) return 0;
    return (gid + segment.delta) & 0xffff;
  };
};

const parseTtf = (filePath: string, psName: string): TtfFont => {
  const file = readFileSync(filePath);
  const tables = tableMap(file);
  const head = requireTable(tables, 'head');
  const hhea = requireTable(tables, 'hhea');
  const hmtx = requireTable(tables, 'hmtx');
  const maxp = requireTable(tables, 'maxp');
  const cmap = requireTable(tables, 'cmap');
  const os2 = tables.get('OS/2');
  const post = tables.get('post');

  const unitsPerEm = readU16(file, head.offset + 18);
  const bbox: [number, number, number, number] = [
    readI16(file, head.offset + 36),
    readI16(file, head.offset + 38),
    readI16(file, head.offset + 40),
    readI16(file, head.offset + 42),
  ];
  const ascent = readI16(file, hhea.offset + 4);
  const descent = readI16(file, hhea.offset + 6);
  const numberOfHMetrics = readU16(file, hhea.offset + 34);
  const numGlyphs = readU16(file, maxp.offset + 4);
  const glyphId = parseCmapLookup(file, cmap);

  const widths = Array.from({ length: numGlyphs }, () => 0);
  for (let i = 0; i < numberOfHMetrics; i += 1)
    widths[i] = readU16(file, hmtx.offset + i * 4);
  const lastWidth = widths[numberOfHMetrics - 1] ?? 0;
  for (let i = numberOfHMetrics; i < numGlyphs; i += 1) widths[i] = lastWidth;

  const capHeight =
    os2 && readU16(file, os2.offset) >= 2 ? readI16(file, os2.offset + 88) : Math.round(unitsPerEm * 0.7);
  const italicAngle = post ? readI32(file, post.offset + 4) / 65536 : 0;
  return {
    psName,
    unitsPerEm,
    ascent,
    descent,
    capHeight,
    italicAngle,
    bbox,
    file,
    glyphId,
    glyphWidth: (gid) => widths[gid] ?? lastWidth,
  };
};

const to1000 = (font: TtfFont, value: number) =>
  Math.round((value * 1000) / font.unitsPerEm);

const pdfNumber = (value: number) => {
  const text = value.toFixed(3).replace(/\.?0+$/, '');
  return text === '' || text === '-' ? '0' : text;
};

const pdfColor = (color: Rgb) => color.map(pdfNumber).join(' ');

const hex4 = (value: number) => value.toString(16).toUpperCase().padStart(4, '0');

const measure = (font: TtfFont, text: string, size: number) =>
  Array.from(text).reduce((width, ch) => {
    const code = ch.codePointAt(0);
    if (code === undefined) return width;
    return width + (font.glyphWidth(font.glyphId(code)) * size) / font.unitsPerEm;
  }, 0);

const wrapText = (font: TtfFont, text: string, size: number, maxWidth: number): string[] => {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let current = '';
  const pushChunked = (word: string) => {
    let chunk = '';
    Array.from(word).forEach((ch) => {
      const trial = `${chunk}${ch}`;
      if (chunk !== '' && measure(font, trial, size) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
        return;
      }
      chunk = trial;
    });
    current = chunk;
  };
  words.forEach((word) => {
    const next = current === '' ? word : `${current} ${word}`;
    if (measure(font, next, size) <= maxWidth) {
      current = next;
      return;
    }
    if (current !== '') lines.push(current);
    if (measure(font, word, size) <= maxWidth) {
      current = word;
      return;
    }
    pushChunked(word);
  });
  if (current !== '') lines.push(current);
  return lines.length > 0 ? lines : [''];
};

const addLines = (
  ops: DrawOp[],
  fonts: FontSet,
  face: Face,
  size: number,
  leading: number,
  x: number,
  maxWidth: number,
  text: string,
  cursor: Cursor,
  color: Rgb = INK,
) => {
  wrapText(fonts[face], text, size, maxWidth).forEach((line) => {
    ops.push({ kind: 'text', face, size, x, y: cursor.y, text: line, color });
    cursor.y -= leading;
  });
};

const addBullet = (
  ops: DrawOp[],
  fonts: FontSet,
  text: string,
  cursor: Cursor,
) => {
  const font = fonts.body;
  const marker = `${BULLET} `;
  const indent = measure(font, marker, BODY_SIZE);
  const lines = wrapText(font, text, BODY_SIZE, CONTENT_WIDTH - indent);
  lines.forEach((line, index) => {
    const isFirst = index === 0;
    ops.push({
      kind: 'text',
      face: 'body',
      size: BODY_SIZE,
      x: isFirst ? CONTENT_X : CONTENT_X + indent,
      y: cursor.y,
      text: isFirst ? `${marker}${line}` : line,
      color: INK,
    });
    cursor.y -= BODY_LEADING;
  });
};

/** Bold label, then the rest of the line in the body face. Later lines stay body. */
const addLabeled = (ops: DrawOp[], fonts: FontSet, text: string, cursor: Cursor) => {
  const splitAt = text.indexOf(':');
  const label = splitAt >= 0 ? text.slice(0, splitAt + 1) : '';
  const lines = wrapText(fonts.body, text, BODY_SIZE, CONTENT_WIDTH);
  lines.forEach((line, index) => {
    const startsWithLabel = index === 0 && label !== '' && line.startsWith(label);
    if (!startsWithLabel) {
      ops.push({
        kind: 'text',
        face: 'body',
        size: BODY_SIZE,
        x: CONTENT_X,
        y: cursor.y,
        text: line,
        color: INK,
      });
    } else {
      ops.push({
        kind: 'text',
        face: 'bodySemi',
        size: BODY_SIZE,
        x: CONTENT_X,
        y: cursor.y,
        text: label,
        color: INK,
      });
      const rest = line.slice(label.length);
      if (rest !== '') {
        ops.push({
          kind: 'text',
          face: 'body',
          size: BODY_SIZE,
          x: CONTENT_X + measure(fonts.bodySemi, label, BODY_SIZE),
          y: cursor.y,
          text: rest,
          color: INK,
        });
      }
    }
    cursor.y -= BODY_LEADING;
  });
};

const addHeading = (ops: DrawOp[], fonts: FontSet, text: string, cursor: Cursor) => {
  ops.push({
    kind: 'text',
    face: 'displayBold',
    size: HEADING_SIZE,
    x: CONTENT_X,
    y: cursor.y,
    text,
    color: INK,
  });
  const accentX = CONTENT_X + measure(fonts.displayBold, text, HEADING_SIZE) + 14;
  const ruleY = cursor.y + 3;
  ops.push({ kind: 'rect', x: accentX, y: ruleY, width: 26, height: 2, color: MINT });
  ops.push({
    kind: 'rect',
    x: accentX + 26,
    y: ruleY,
    width: CONTENT_RIGHT - (accentX + 26),
    height: 1,
    color: LINE,
  });
  cursor.y -= 22;
};

const addJobBreak = (ops: DrawOp[], cursor: Cursor) => {
  cursor.y -= 6;
  ops.push({
    kind: 'rect',
    x: CONTENT_X,
    y: cursor.y,
    width: CONTENT_WIDTH,
    height: 1,
    color: SOFT,
  });
  cursor.y -= 14;
};

const addFooter = (ops: DrawOp[], fonts: FontSet, pageNumber: string) => {
  const tile = 18;
  const tileY = 841.89 - 801 - tile;
  ops.push({ kind: 'rect', x: CONTENT_X, y: tileY, width: tile, height: tile, color: INK });
  const mark = '*';
  const markSize = 13;
  ops.push({
    kind: 'text',
    face: 'displayBold',
    size: markSize,
    x: CONTENT_X + (tile - measure(fonts.displayBold, mark, markSize)) / 2,
    y: tileY + 3,
    text: mark,
    color: MINT,
  });
  ops.push({
    kind: 'rect',
    x: 75,
    y: 841.89 - 810 - 1,
    width: 426,
    height: 1,
    color: LINE,
  });
  ops.push({
    kind: 'text',
    face: 'mono',
    size: 8.5,
    x: CONTENT_RIGHT - measure(fonts.mono, pageNumber, 8.5),
    y: 841.89 - 804 - 8.5,
    text: pageNumber,
    color: MUTED,
  });
};

const assertFits = (cursor: Cursor, label: string) => {
  if (cursor.y < FOOTER_CLEARANCE)
    throw new Error(`${label} overflowed the page (y=${cursor.y.toFixed(1)})`);
};

const baseline = (font: TtfFont, size: number, top: number) =>
  PAGE_HEIGHT - top - (font.ascent * size) / font.unitsPerEm;

const addJobs = (ops: DrawOp[], fonts: FontSet, jobs: (typeof cv.experience.jobs)[number][], cursor: Cursor) => {
  jobs.forEach((job, jobIndex) => {
    addLines(ops, fonts, 'display', JOB_SIZE, 16, CONTENT_X, CONTENT_WIDTH, job.title, cursor);
    addLines(ops, fonts, 'mono', META_SIZE, 14, CONTENT_X, CONTENT_WIDTH, job.meta, cursor, MUTED);
    cursor.y -= 2;
    job.bullets.forEach((bullet) => addBullet(ops, fonts, bullet, cursor));
    if (jobIndex < jobs.length - 1) addJobBreak(ops, cursor);
  });
};

const layoutPage1 = (fonts: FontSet): DrawOp[] => {
  const ops: DrawOp[] = [];
  ops.push({ kind: 'rect', x: 0, y: PAGE_HEIGHT - 164, width: PAGE_WIDTH, height: 164, color: PAPER });
  ops.push({ kind: 'rect', x: 0, y: PAGE_HEIGHT - 3, width: PAGE_WIDTH, height: 3, color: MINT });
  ops.push({ kind: 'image', x: 461, y: PAGE_HEIGHT - 36 - 92, width: 92, height: 92 });
  ops.push({
    kind: 'text',
    face: 'display',
    size: 36,
    x: CONTENT_X,
    y: baseline(fonts.display, 36, 36),
    text: cv.name,
    color: INK,
  });
  ops.push({
    kind: 'text',
    face: 'display',
    size: 12.5,
    x: CONTENT_X,
    y: baseline(fonts.display, 12.5, 86),
    text: cv.role,
    color: DEEP,
  });
  ops.push({
    kind: 'text',
    face: 'mono',
    size: 9,
    x: CONTENT_X,
    y: baseline(fonts.mono, 9, 116),
    text: cv.header.locationLine,
    color: INK,
  });
  ops.push({
    kind: 'text',
    face: 'mono',
    size: 9,
    x: CONTENT_X,
    y: baseline(fonts.mono, 9, 133),
    text: cv.header.linksLine,
    color: INK,
  });
  ops.push({ kind: 'rect', x: CONTENT_X, y: PAGE_HEIGHT - 165, width: CONTENT_WIDTH, height: 1, color: LINE });

  const cursor: Cursor = { y: baseline(fonts.displayBold, HEADING_SIZE, 181) };
  addHeading(ops, fonts, cv.profile.heading, cursor);
  addLines(ops, fonts, 'body', BODY_SIZE, BODY_LEADING, CONTENT_X, CONTENT_WIDTH, cv.profile.body, cursor);
  cursor.y -= 8;
  addHeading(ops, fonts, cv.technicalSkills.heading, cursor);
  [cv.technicalSkills.frontend, cv.technicalSkills.backend, cv.technicalSkills.testing].forEach((line) =>
    addLabeled(ops, fonts, line, cursor),
  );
  cursor.y -= 8;
  addHeading(ops, fonts, cv.experience.heading, cursor);
  addJobs(ops, fonts, cv.experience.jobs.slice(0, 2), cursor);
  addFooter(ops, fonts, cv.pageNumbers[0]);
  assertFits(cursor, 'page 1');
  return ops;
};

const layoutPage2 = (fonts: FontSet): DrawOp[] => {
  const ops: DrawOp[] = [];
  ops.push({ kind: 'rect', x: 0, y: PAGE_HEIGHT - 110, width: PAGE_WIDTH, height: 110, color: PAPER });
  ops.push({ kind: 'rect', x: 0, y: PAGE_HEIGHT - 3, width: PAGE_WIDTH, height: 3, color: MINT });
  ops.push({
    kind: 'text',
    face: 'display',
    size: 22,
    x: CONTENT_X,
    y: baseline(fonts.display, 22, 34),
    text: cv.name,
    color: INK,
  });
  ops.push({
    kind: 'text',
    face: 'display',
    size: 11.5,
    x: CONTENT_X,
    y: baseline(fonts.display, 11.5, 70),
    text: cv.role,
    color: DEEP,
  });
  ops.push({ kind: 'rect', x: CONTENT_X, y: PAGE_HEIGHT - 111, width: CONTENT_WIDTH, height: 1, color: LINE });

  const cursor: Cursor = { y: baseline(fonts.displayBold, HEADING_SIZE, 128) };
  addHeading(ops, fonts, cv.experience.continuedHeading, cursor);
  addJobs(ops, fonts, cv.experience.jobs.slice(2), cursor);
  cursor.y -= 10;
  addHeading(ops, fonts, cv.selectedProjects.heading, cursor);
  cv.selectedProjects.items.forEach((item) => addLabeled(ops, fonts, item, cursor));
  cursor.y -= 8;
  addHeading(ops, fonts, cv.education.heading, cursor);
  cv.education.items.forEach((item) => {
    if ('meta' in item) {
      addLines(ops, fonts, 'display', JOB_SIZE, 16, CONTENT_X, CONTENT_WIDTH, item.title, cursor);
      addLines(ops, fonts, 'mono', META_SIZE, 16, CONTENT_X, CONTENT_WIDTH, item.meta, cursor, MUTED);
      return;
    }
    addLabeled(ops, fonts, item.title, cursor);
  });
  cursor.y -= 8;
  addHeading(ops, fonts, cv.languages.heading, cursor);
  addLines(ops, fonts, 'body', BODY_SIZE, BODY_LEADING, CONTENT_X, CONTENT_WIDTH, cv.languages.body, cursor);
  addFooter(ops, fonts, cv.pageNumbers[1]);
  assertFits(cursor, 'page 2');
  return ops;
};

const gidHex = (font: TtfFont, text: string) =>
  Array.from(text)
    .map((ch) => {
      const code = ch.codePointAt(0);
      if (code === undefined) return '0000';
      const gid = font.glyphId(code);
      if (gid === 0 && code !== 0)
        throw new Error(`Missing glyph U+${code.toString(16)} (${ch}) in ${font.psName}`);
      return hex4(gid);
    })
    .join('');

const collectGidMap = (ops: DrawOp[], face: Face, font: TtfFont) => {
  const gidToCode = new Map<number, number>();
  ops.forEach((op) => {
    if (op.kind !== 'text' || op.face !== face) return;
    Array.from(op.text).forEach((ch) => {
      const code = ch.codePointAt(0);
      if (code === undefined) return;
      gidToCode.set(font.glyphId(code), code);
    });
  });
  return gidToCode;
};

const widthArray = (font: TtfFont, gids: number[]) => {
  const sorted = [...gids].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    const start = i;
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i += 1;
    const widths = sorted
      .slice(start, i + 1)
      .map((gid) => String(to1000(font, font.glyphWidth(gid))));
    parts.push(`${sorted[start]} [${widths.join(' ')}]`);
    i += 1;
  }
  return `[ ${parts.join(' ')} ]`;
};

const toUnicodeCmap = (gidToCode: Map<number, number>) => {
  const pairs = [...gidToCode.entries()].sort((a, b) => a[0] - b[0]);
  const blocks: string[] = [];
  for (let start = 0; start < pairs.length; start += 100) {
    const slice = pairs.slice(start, start + 100);
    const lines = slice.map(([gid, code]) => `<${hex4(gid)}> <${hex4(code)}>`).join('\n');
    blocks.push(`${slice.length} beginbfchar\n${lines}\nendbfchar`);
  }
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    ...blocks,
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');
};

const latin1 = (text: string) => Buffer.from(text, 'latin1');

const FACE_TAG: Record<Face, string> = {
  body: 'Body',
  bodySemi: 'BodySemi',
  display: 'Display',
  displayBold: 'DisplayBold',
  mono: 'Mono',
};

const buildPdf = (
  page1: DrawOp[],
  page2: DrawOp[],
  fonts: FontSet,
  image: { data: Buffer; width: number; height: number },
) => {
  const objects: Buffer[] = [];
  const add = (body: Buffer) => {
    objects.push(body);
    return objects.length;
  };
  const addDict = (body: string) => add(latin1(body));
  const addStream = (dict: string, data: Buffer) =>
    add(Buffer.concat([latin1(`${dict}\nstream\n`), data, latin1('endstream')]));

  const embedFont = (font: TtfFont, gidToCode: Map<number, number>, stemV: number) => {
    const compressed = deflateSync(font.file, { level: 9 });
    const fileId = addStream(
      `<< /Length ${compressed.length} /Length1 ${font.file.length} /Filter /FlateDecode >>`,
      compressed,
    );
    const uni = latin1(toUnicodeCmap(gidToCode));
    const uniCompressed = deflateSync(uni, { level: 9 });
    const uniId = addStream(
      `<< /Length ${uniCompressed.length} /Filter /FlateDecode >>`,
      uniCompressed,
    );
    const bbox = font.bbox.map((value) => to1000(font, value)).join(' ');
    const descId = addDict(
      `<< /Type /FontDescriptor /FontName /${font.psName} /Flags 32 /FontBBox [${bbox}] /ItalicAngle ${pdfNumber(font.italicAngle)} /Ascent ${to1000(font, font.ascent)} /Descent ${to1000(font, font.descent)} /CapHeight ${to1000(font, font.capHeight)} /StemV ${stemV} /FontFile2 ${fileId} 0 R >>`,
    );
    const cidId = addDict(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${font.psName} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descId} 0 R /DW 1000 /W ${widthArray(font, [...gidToCode.keys()])} /CIDToGIDMap /Identity >>`,
    );
    const type0Id = addDict(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${font.psName} /Encoding /Identity-H /DescendantFonts [${cidId} 0 R] /ToUnicode ${uniId} 0 R >>`,
    );
    return type0Id;
  };

  const allOps = [...page1, ...page2];
  const fontIds = {
    body: embedFont(fonts.body, collectGidMap(allOps, 'body', fonts.body), 80),
    bodySemi: embedFont(fonts.bodySemi, collectGidMap(allOps, 'bodySemi', fonts.bodySemi), 110),
    display: embedFont(fonts.display, collectGidMap(allOps, 'display', fonts.display), 90),
    displayBold: embedFont(fonts.displayBold, collectGidMap(allOps, 'displayBold', fonts.displayBold), 130),
    mono: embedFont(fonts.mono, collectGidMap(allOps, 'mono', fonts.mono), 70),
  };

  const imageCompressed = deflateSync(image.data, { level: 9 });
  const imageId = addStream(
    `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${imageCompressed.length} >>`,
    imageCompressed,
  );

  const pageStream = (ops: DrawOp[]) => {
    const chunks: string[] = [];
    ops.forEach((op) => {
      if (op.kind === 'rect') {
        chunks.push(
          `${pdfColor(op.color)} rg ${pdfNumber(op.x)} ${pdfNumber(op.y)} ${pdfNumber(op.width)} ${pdfNumber(op.height)} re f`,
        );
        return;
      }
      if (op.kind === 'image') {
        chunks.push(
          `q ${pdfNumber(op.width)} 0 0 ${pdfNumber(op.height)} ${pdfNumber(op.x)} ${pdfNumber(op.y)} cm /Im1 Do Q`,
        );
        return;
      }
      if (op.text === '') return;
      chunks.push(
        `${pdfColor(op.color)} rg BT /${FACE_TAG[op.face]} ${pdfNumber(op.size)} Tf 1 0 0 1 ${pdfNumber(op.x)} ${pdfNumber(op.y)} Tm <${gidHex(fonts[op.face], op.text)}> Tj ET`,
      );
    });
    const data = deflateSync(latin1(chunks.join('\n')), { level: 9 });
    return addStream(`<< /Length ${data.length} /Filter /FlateDecode >>`, data);
  };

  const content1 = pageStream(page1);
  const content2 = pageStream(page2);
  const fontResources = (Object.keys(FACE_TAG) as Face[])
    .map((face) => `/${FACE_TAG[face]} ${fontIds[face]} 0 R`)
    .join(' ');

  const resources1 = `<< /Font << ${fontResources} >> /XObject << /Im1 ${imageId} 0 R >> >>`;
  const resources2 = `<< /Font << ${fontResources} >> >>`;
  const media = `[0 0 ${pdfNumber(PAGE_WIDTH)} ${pdfNumber(PAGE_HEIGHT)}]`;

  const pagesId = objects.length + 3;
  const page1Id = addDict(
    `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${media} /Contents ${content1} 0 R /Resources ${resources1} >>`,
  );
  const page2Id = addDict(
    `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${media} /Contents ${content2} 0 R /Resources ${resources2} >>`,
  );
  const actualPagesId = addDict(
    `<< /Type /Pages /Kids [${page1Id} 0 R ${page2Id} 0 R] /Count 2 >>`,
  );
  if (actualPagesId !== pagesId)
    throw new Error(`Pages id mismatch: expected ${pagesId}, got ${actualPagesId}`);
  const catalogId = addDict(`<< /Type /Catalog /Pages ${actualPagesId} 0 R >>`);

  const header = latin1('%PDF-1.4\n%\x80\x81\x82\x83\n');
  const parts: Buffer[] = [header];
  let offset = header.length;
  const xrefEntries = ['0000000000 65535 f \n'];
  objects.forEach((body, index) => {
    xrefEntries.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
    const obj = latin1(`${index + 1} 0 obj\n`);
    const end = latin1('\nendobj\n');
    parts.push(obj, body, end);
    offset += obj.length + body.length + end.length;
  });
  const xrefOffset = offset;
  const xref = latin1(`xref\n0 ${objects.length + 1}\n${xrefEntries.join('')}`);
  const trailer = latin1(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );
  return Buffer.concat([...parts, xref, trailer]);
};

const fontFile = (name: string) => path.join(repoRoot, 'scripts', 'fonts', name);

const roundedSvg = (size: number, radius: number, fill: string) =>
  Buffer.from(
    `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${fill}"/></svg>`,
  );

const main = async () => {
  const fonts: FontSet = {
    body: parseTtf(fontFile('Inter-Regular.ttf'), 'Inter-Regular'),
    bodySemi: parseTtf(fontFile('Inter-SemiBold.ttf'), 'Inter-SemiBold'),
    display: parseTtf(fontFile('SpaceGrotesk-Medium.ttf'), 'SpaceGrotesk-Medium'),
    displayBold: parseTtf(fontFile('SpaceGrotesk-Bold.ttf'), 'SpaceGrotesk-Bold'),
    mono: parseTtf(fontFile('IBMPlexMono-Regular.ttf'), 'IBMPlexMono-Regular'),
  };
  (Object.keys(fonts) as Face[]).forEach((face) => {
    if (fonts[face].glyphId(0x0119) === 0) throw new Error(`${face} is missing ę`);
  });

  const portraitPath = path.join(repoRoot, 'public', ...cv.portrait.src.replace(/^\//, '').split('/'));
  const photo = await sharp(portraitPath).resize(88, 88, { fit: 'cover' }).png().toBuffer();
  const clipped = await sharp(photo)
    .composite([{ input: roundedSvg(88, 6, '#ffffff'), blend: 'dest-in' }])
    .png()
    .toBuffer();
  const framed = await sharp(roundedSvg(92, 8, '#62fdbc'))
    .composite([{ input: clipped, left: 2, top: 2 }])
    .flatten({ background: '#f4f5f0' })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (framed.info.channels !== 3)
    throw new Error(`Expected RGB portrait, got ${framed.info.channels} channels`);

  const page1 = layoutPage1(fonts);
  const page2 = layoutPage2(fonts);
  const pdf = buildPdf(page1, page2, fonts, {
    data: framed.data,
    width: framed.info.width,
    height: framed.info.height,
  });
  const outPath = path.join(repoRoot, 'public', 'cv.pdf');
  writeFileSync(outPath, pdf);
  console.log(`Wrote ${outPath} (${pdf.length} bytes)`);
};

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
