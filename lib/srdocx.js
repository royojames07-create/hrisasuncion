'use client';
// Builds the Service Record as a Word document (.docx) with the HRMO letterhead, on A4 or 8.5 × 13 in paper.
import { srDate, srName, sortRows } from './servicerecord';
import { longDate } from './hr';

export const PAPERS = {
  a4: { label: 'A4 (8.27 × 11.69 in)', w: 11906, h: 16838, css: 'A4', xlsx: 9 },
  folio: { label: '8.5 × 13 in (long bond)', w: 12240, h: 18720, css: '8.5in 13in', xlsx: 14 },
};

async function bytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return new Uint8Array(await r.arrayBuffer());
}

export async function downloadServiceRecordDocx({ emp, rows, date, sigName, sigPos, controlNo, orNo, orDate, paper = 'a4' }) {
  const D = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, VerticalAlign, BorderStyle, ImageRun, Header, Footer, TableLayoutType } = D;
  const P = PAPERS[paper] || PAPERS.a4;
  const margin = 720; // 0.5 in
  const contentW = P.w - margin * 2; // twips
  const contentPx = Math.round((contentW / 1440) * 96);
  const [head, foot] = await Promise.all([bytes('/letterhead-header.png'), bytes('/letterhead-footer.png')]);
  const pageImg = (data, ratio) => new ImageRun({ type: 'png', data, transformation: { width: Math.round((P.w / 1440) * 96), height: Math.round(((P.w / 1440) * 96) * ratio) } });
  const font = 'Verdana';
  const t = (text, o = {}) => new TextRun({ text: String(text ?? ''), font, size: (o.size || 12) * 2, bold: o.bold, italics: o.italics });
  const p = (children, o = {}) => new Paragraph({ children: Array.isArray(children) ? children : [children], alignment: o.align, spacing: { before: o.before || 0, after: o.after || 0, line: o.line }, indent: o.indent });
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const line = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
  const n = srName(emp);

  // name / birth lines: value over a rule, label below
  const labelled = (pairs, widths) => new Table({
    width: { size: contentW, type: WidthType.DXA }, borders: noBorders, layout: TableLayoutType.FIXED, columnWidths: widths,
    rows: [
      new TableRow({ children: pairs.map(([v], i) => new TableCell({ width: { size: widths[i], type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: v === null ? none : line }, margins: { left: 80, right: 80 }, children: [p(t(v || ' ', { bold: true, size: 11 }), { align: AlignmentType.CENTER })] })) }),
      new TableRow({ children: pairs.map(([, l], i) => new TableCell({ width: { size: widths[i], type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: none }, children: [p(t(l, { italics: true, size: 9 }), { align: AlignmentType.CENTER })] })) }),
    ],
  });

  // service table
  const pct = [8, 8, 17, 9.5, 11, 15, 8, 7.5, 7, 9];
  const cw = pct.map((x) => Math.round((contentW * x) / 100));
  const cellBorder = { top: line, bottom: line, left: line, right: line };
  const span = (from, count) => cw.slice(from, from + count).reduce((a, b) => a + b, 0);
  const hc = (text, col, cols = 1, rowSpan = 1) => new TableCell({ columnSpan: cols, rowSpan, width: { size: span(col, cols), type: WidthType.DXA }, borders: cellBorder, verticalAlign: VerticalAlign.CENTER, shading: { fill: 'EEEEEE' }, margins: { left: 40, right: 40 }, children: [p(t(text, { bold: true, size: 6.5 }), { align: AlignmentType.CENTER })] });
  const dc = (text, col, align = AlignmentType.CENTER, size = 7.5) => new TableCell({ width: { size: cw[col], type: WidthType.DXA }, borders: cellBorder, verticalAlign: VerticalAlign.CENTER, margins: { left: 50, right: 50, top: 20, bottom: 20 }, children: String(text ?? '').split('\n').map((s, i) => p(t(s, { size: i ? 7 : size, italics: i > 0 }), { align })) });
  const header = [
    new TableRow({ tableHeader: true, children: [hc('SERVICE', 0, 2), hc('RECORD OF APPOINTMENT', 2, 3), hc('OFFICE/ENTITY/DIVISION', 5, 2), hc('LEAVE OF', 7), hc('SEPARATION', 8, 2)] }),
    new TableRow({ tableHeader: true, children: [hc('INCLUSIVE DATES', 0, 2), hc('DESIGNATION', 2, 1, 2), hc('STATUS', 3, 1, 2), hc('SALARY', 4, 1, 2), hc('STATION/PLACE', 5, 2), hc('ABSENCE', 7), hc('Date', 8, 1, 2), hc('Cause', 9, 1, 2)] }),
    new TableRow({ tableHeader: true, children: [hc('FROM', 0), hc('TO', 1), hc('ASSIGNMENT', 5), hc('BRANCH', 6), hc('W/OUT PAY', 7)] }),
  ];
  const lines = sortRows(rows);
  const body = lines.length ? lines.map((x) => new TableRow({ cantSplit: true, children: [
    dc(srDate(x.from, x.fromText), 0), dc(srDate(x.to, x.toText), 1), dc([x.designation, x.remarks].filter(Boolean).join('\n'), 2, AlignmentType.LEFT),
    dc(x.status, 3), dc(x.salary, 4, AlignmentType.RIGHT), dc(x.station, 5, AlignmentType.LEFT), dc(x.branch, 6), dc(x.lwop, 7),
    dc(srDate(x.sepDate, x.sepDateText) || (x.sepCause ? '' : '-'), 8), dc(x.sepCause || '-', 9, AlignmentType.LEFT, x.sepCause && x.sepCause.length > 40 ? 6 : 7.5),
  ] })) : [new TableRow({ children: [new TableCell({ columnSpan: 10, borders: cellBorder, children: [p(t('No service history recorded.', { size: 7.5 }), { align: AlignmentType.CENTER })] })] })];
  const table = new Table({ width: { size: contentW, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: cw, rows: [...header, ...body] });

  // signature: date (left) and certified correct (right)
  const sigW = [Math.round(contentW * 0.32), Math.round(contentW * 0.18), contentW - Math.round(contentW * 0.32) - Math.round(contentW * 0.18)];
  const cell = (children, w, b = none) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: b }, children });
  const sign = new Table({ width: { size: contentW, type: WidthType.DXA }, borders: noBorders, layout: TableLayoutType.FIXED, columnWidths: sigW, rows: [
    new TableRow({ children: [cell([p(t(''))], sigW[0]), cell([p(t(''))], sigW[1]), cell([p(t('CERTIFIED CORRECT:', { bold: true }), { after: 500 })], sigW[2])] }),
    new TableRow({ children: [cell([p(t(date ? longDate(date).toUpperCase() : ' ', { bold: true }), { align: AlignmentType.CENTER })], sigW[0], line), cell([p(t(''))], sigW[1]), cell([p(t(sigName || ' ', { bold: true }), { align: AlignmentType.CENTER })], sigW[2], line)] }),
    new TableRow({ children: [cell([p(t('Date', { italics: true, size: 9 }), { align: AlignmentType.CENTER })], sigW[0]), cell([p(t(''))], sigW[1]), cell([p(t(sigPos || '', { size: 9 }), { align: AlignmentType.CENTER })], sigW[2])] }),
  ] });

  const doc = new Document({
    creator: 'HRIS Asuncion', title: `Service Record – ${emp.name}`,
    styles: { default: { document: { run: { font, size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: P.w, height: P.h }, margin: { top: 2500, bottom: 1500, left: margin, right: margin, header: 0, footer: 0 } } },
      headers: { default: new Header({ children: [new Paragraph({ indent: { left: -margin, right: -margin }, children: [pageImg(head, 440 / 2480)] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ indent: { left: -margin, right: -margin }, children: [pageImg(foot, 270 / 2480)] })] }) },
      children: [
        p(t(`Control No.: ${controlNo || ''}`, { size: 9, bold: true }), { align: AlignmentType.RIGHT, after: 120 }),
        p(t('SERVICE RECORD', { bold: true, size: 14 }), { align: AlignmentType.CENTER }),
        p(t('(To be accomplished by the employer)', { italics: true, size: 9 }), { align: AlignmentType.CENTER, after: 240 }),
        labelled([[n.surname, 'Surname'], [n.given, 'Given name'], [n.middle, 'Middle name'], [n.maiden || ' ', 'Maiden name if married']], [0.22, 0.3, 0.22, 0.26].map((x) => Math.round(contentW * x))),
        p(t(''), { after: 120 }),
        new Table({ width: { size: contentW, type: WidthType.DXA }, borders: noBorders, layout: TableLayoutType.FIXED, columnWidths: [0.22, 0.32, 0.46].map((x) => Math.round(contentW * x)), rows: [
          new TableRow({ children: [
            new TableCell({ width: { size: Math.round(contentW * 0.22), type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: line }, children: [p(t(emp.birthdate ? longDate(emp.birthdate).toUpperCase() : ' ', { bold: true, size: 11 }), { align: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: Math.round(contentW * 0.32), type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: line }, children: [p(t(emp.placeOfBirth || ' ', { bold: true, size: 11 }), { align: AlignmentType.CENTER })] }),
            new TableCell({ rowSpan: 2, width: { size: Math.round(contentW * 0.46), type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: none }, margins: { left: 160 }, children: [p(t('Data herein should be checked from Birth or Baptismal Certificate or some other reliable document.', { italics: true, size: 9 }))] }),
          ] }),
          new TableRow({ children: [
            new TableCell({ width: { size: Math.round(contentW * 0.22), type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: none }, children: [p(t('Birthday', { italics: true, size: 9 }), { align: AlignmentType.CENTER })] }),
            new TableCell({ width: { size: Math.round(contentW * 0.32), type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: none }, children: [p(t('Place of birth', { italics: true, size: 9 }), { align: AlignmentType.CENTER })] }),
          ] }),
        ] }),
        p(t('This is to certify that the employee named above actually rendered service in this office as shown by the service record below, each line of which is supported by appointment and other papers actually issued by this office and approved by the authorities concerned.'), { align: AlignmentType.JUSTIFIED, before: 200, after: 160, indent: { firstLine: 720 } }),
        table,
        p(t('Issued in compliance with Executive Order No. 54 dated August 10, 1954 and in accordance with Circular No. 58, dated August 10, 1954 of the System.'), { align: AlignmentType.JUSTIFIED, before: 200, after: 300, indent: { firstLine: 720 } }),
        sign,
        p(t(`O.R. No.: ${orNo || '____________________'}`, { size: 9 }), { before: 400 }),
        p(t(`Date: ${orDate ? longDate(orDate) : '____________________'}`, { size: 9 })),
      ],
    }],
  });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Service Record - ${emp.name.replace(/[\\/:*?"<>|]/g, '')}${date ? ` (${date})` : ''}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
