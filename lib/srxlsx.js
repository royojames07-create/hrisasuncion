'use client';
// Builds the Service Record as an Excel file laid out like the HRMO template, with the letterhead pictures.
import { srDate, srName, sortRows } from './servicerecord';
import { longDate } from './hr';

const WIDTHS = [9.6, 9.6, 28, 13.5, 12.3, 18.4, 10, 9.1, 10.3, 22]; // columns A–J (template widths)
const px = (w) => Math.round(w * 7 + 5);
const TOTAL_PX = WIDTHS.reduce((s, w) => s + px(w), 0);

async function imageBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function downloadServiceRecordXlsx({ emp, rows, settings, date, sigName, sigPos, controlNo, orNo, orDate, paper }) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HRIS Asuncion';
  const ws = wb.addWorksheet('Service Record', {
    pageSetup: { paperSize: paper === 'folio' ? 14 : 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0, footer: 0 } },
    views: [{ showGridLines: false }],
  });
  ws.columns = WIDTHS.map((width) => ({ width }));
  const font = { name: 'Verdana', size: 12 };
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  let r = 1;
  const merge = (a, b, row = r) => ws.mergeCells(row, a, row, b);
  const put = (row, col, value, style = {}) => { const c = ws.getCell(row, col); c.value = value; c.font = { ...font, ...(style.font || {}) }; c.alignment = { vertical: 'middle', wrapText: true, ...(style.alignment || {}) }; if (style.border) c.border = style.border; if (style.fill) c.fill = style.fill; return c; };

  // --- letterhead banner ---
  const headH = Math.round(TOTAL_PX * 440 / 2480);
  const head = wb.addImage({ base64: await imageBase64('/letterhead-header.png'), extension: 'png' });
  ws.addImage(head, { tl: { col: 0, row: 0 }, ext: { width: TOTAL_PX, height: headH } });
  const headRows = 6;
  for (let i = 1; i <= headRows; i++) ws.getRow(i).height = (headH * 0.75) / headRows + 1;
  r = headRows + 2;

  // --- control number (upper right) ---
  if (controlNo) { merge(7, 10, r - 1); put(r - 1, 7, `Control No.: ${controlNo}`, { font: { size: 9, bold: true }, alignment: { horizontal: 'right' } }); }

  // --- title ---
  merge(1, 10); put(r, 1, 'SERVICE RECORD', { font: { bold: true, size: 14 }, alignment: { horizontal: 'center' } }); ws.getRow(r).height = 22; r++;
  merge(1, 10); put(r, 1, '(To be accomplished by the employer)', { font: { italic: true, size: 9 }, alignment: { horizontal: 'center' } }); r += 2;

  // --- name ---
  const n = srName(emp);
  const valueStyle = { font: { bold: true, size: 11 }, alignment: { horizontal: 'center' }, border: { bottom: thin } };
  const labelStyle = { font: { size: 8, italic: true }, alignment: { horizontal: 'center', vertical: 'top' } };
  merge(1, 2); put(r, 1, (n.surname || '').toUpperCase(), valueStyle);
  merge(3, 5); put(r, 3, (n.given || '').toUpperCase(), valueStyle);
  merge(6, 7); put(r, 6, (n.middle || '').toUpperCase(), valueStyle);
  merge(8, 10); put(r, 8, n.maiden || '', valueStyle);
  ws.getRow(r).height = 20; r++;
  merge(1, 2); put(r, 1, 'SURNAME', labelStyle); merge(3, 5); put(r, 3, 'GIVEN NAME', labelStyle); merge(6, 7); put(r, 6, 'MIDDLE NAME', labelStyle); merge(8, 10); put(r, 8, 'Maiden Name if married', labelStyle); r++;
  // --- birth ---
  merge(1, 2); put(r, 1, emp.birthdate ? longDate(emp.birthdate) : '', valueStyle);
  merge(3, 5); put(r, 3, emp.placeOfBirth || '', valueStyle);
  ws.mergeCells(r, 6, r + 1, 10); put(r, 6, 'Data herein should be checked from Birth or Baptismal Certificate or some other reliable document.', { font: { size: 8, italic: true }, alignment: { vertical: 'top' } });
  ws.getRow(r).height = 20; r++;
  merge(1, 2); put(r, 1, 'Birthday', labelStyle); merge(3, 5); put(r, 3, 'Place of Birth', labelStyle); r += 2;

  // --- certification ---
  merge(1, 10);
  put(r, 1, '          This is to certify that the employee named above actually rendered service in this office as shown by the service record below, each line of which is supported by appointment and other papers actually issued by this office and approved by the authorities concerned.', { alignment: { horizontal: 'justify', vertical: 'top' } });
  ws.getRow(r).height = 64; r += 2;

  // --- table header (3 rows, merged like the template) ---
  const h = r;
  const hs = { font: { bold: true, size: 8 }, alignment: { horizontal: 'center' }, border: box, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } } };
  const cells = [
    [h, 1, h, 2, 'SERVICE'], [h, 3, h, 5, 'RECORD OF APPOINTMENT'], [h, 6, h, 7, 'OFFICE/ENTITY/DIVISION'], [h, 8, h, 8, 'LEAVE OF'], [h, 9, h, 10, 'SEPARATION'],
    [h + 1, 1, h + 1, 2, 'INCLUSIVE DATES'], [h + 1, 3, h + 2, 3, 'DESIGNATION'], [h + 1, 4, h + 2, 4, 'STATUS'], [h + 1, 5, h + 2, 5, 'SALARY'],
    [h + 1, 6, h + 1, 7, 'STATION/PLACE'], [h + 1, 8, h + 1, 8, 'ABSENCE'], [h + 1, 9, h + 2, 9, 'Date'], [h + 1, 10, h + 2, 10, 'Cause'],
    [h + 2, 1, h + 2, 1, 'FROM'], [h + 2, 2, h + 2, 2, 'TO'], [h + 2, 6, h + 2, 6, 'ASSIGNMENT'], [h + 2, 7, h + 2, 7, 'BRANCH'], [h + 2, 8, h + 2, 8, 'W/OUT PAY'],
  ];
  for (const [r1, c1, r2, c2, text] of cells) {
    if (r1 !== r2 || c1 !== c2) ws.mergeCells(r1, c1, r2, c2);
    put(r1, c1, text, hs);
    for (let rr = r1; rr <= r2; rr++) for (let cc = c1; cc <= c2; cc++) { const c = ws.getCell(rr, cc); c.border = box; c.fill = hs.fill; }
  }
  r = h + 3;

  // --- lines ---
  const ds = { font: { size: 8 }, border: box, alignment: { horizontal: 'center' } };
  const ls = { font: { size: 8 }, border: box, alignment: { horizontal: 'left' } };
  for (const x of sortRows(rows)) {
    const designation = [x.designation, x.remarks].filter(Boolean).join('\n');
    put(r, 1, srDate(x.from, x.fromText), ds); put(r, 2, srDate(x.to, x.toText), ds);
    put(r, 3, designation, ls); put(r, 4, x.status || '', ds); put(r, 5, x.salary || '', { ...ds, alignment: { horizontal: 'right' } });
    put(r, 6, x.station || '', ls); put(r, 7, x.branch || '', ds); put(r, 8, x.lwop || '', ds);
    put(r, 9, srDate(x.sepDate, x.sepDateText) || (x.sepCause ? '' : '-'), ds); put(r, 10, x.sepCause || '-', { ...ls, font: { size: x.sepCause && x.sepCause.length > 40 ? 7 : 9 }, alignment: { vertical: 'top', wrapText: true } });
    const long = x.sepCause && x.sepCause.length > 40;
    const lines = Math.max(1, Math.ceil((x.designation || '').length / 30) + (x.remarks ? Math.ceil(x.remarks.length / 30) : 0),
      Math.ceil((x.status || '').length / 14), Math.ceil((x.station || '').length / 19));
    const causeLines = x.sepCause ? Math.ceil(x.sepCause.length / (long ? 36 : 22)) : 1;
    ws.getRow(r).height = Math.min(409, Math.max(13 * lines + 2, (long ? 9 : 12) * causeLines + 2));
    r++;
  }
  ws.pageSetup.printTitlesRow = `${h}:${h + 2}`;
  r++;

  // --- closing ---
  merge(1, 10);
  put(r, 1, '          Issued in compliance with Executive Order No. 54 dated August 10, 1954 and in accordance with Circular No. 58, dated August 10, 1954 of the System.', { alignment: { horizontal: 'justify', vertical: 'top' } });
  ws.getRow(r).height = 44; r += 2;
  merge(6, 10); put(r, 6, 'CERTIFIED CORRECT:', { font: { bold: true }, alignment: { wrapText: false } }); r += 3;
  merge(1, 3); put(r, 1, date ? longDate(date).toUpperCase() : '', { font: { bold: true }, alignment: { horizontal: 'center' }, border: { bottom: thin } });
  merge(6, 10); put(r, 6, sigName || '', { font: { bold: true }, alignment: { horizontal: 'center' }, border: { bottom: thin } }); r++;
  merge(1, 3); put(r, 1, 'Date', { font: { size: 9, italic: true }, alignment: { horizontal: 'center' } });
  merge(6, 10); put(r, 6, sigPos || '', { font: { size: 9 }, alignment: { horizontal: 'center' } }); r += 2;
  // --- O.R. number (lower left) ---
  merge(1, 4); put(r, 1, `O.R. No.: ${orNo || '________________'}`, { font: { size: 9 } }); r++;
  merge(1, 4); put(r, 1, `Date: ${orDate ? longDate(orDate) : '________________'}`, { font: { size: 9 } }); r += 2;

  // --- contact footer ---
  const footH = Math.round(TOTAL_PX * 270 / 2480);
  const foot = wb.addImage({ base64: await imageBase64('/letterhead-footer.png'), extension: 'png' });
  ws.addImage(foot, { tl: { col: 0, row: r - 1 }, ext: { width: TOTAL_PX, height: footH } });
  for (let i = 0; i < 4; i++) ws.getRow(r + i).height = (footH * 0.75) / 4 + 1;
  ws.pageSetup.printArea = `A1:J${r + 3}`;

  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Service Record - ${emp.name.replace(/[\\/:*?"<>|]/g, '')}${date ? ` (${date})` : ''}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
