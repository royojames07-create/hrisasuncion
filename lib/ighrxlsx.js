'use client';
// Fills the official CSC IGHR templates (public/ighr-templates/*.xlsx) without re-creating them:
// the original file is opened and only the target cells are written in the sheet XML, so every style,
// dropdown (including those pointing to the lookup sheets), guideline sheet and setting stays exactly as issued.
import { ighrLists, longDate, settingsWithDefaults } from './hr';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const colNum = (letters) => letters.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const colName = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const splitRef = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return { col: colNum(m[1]), row: Number(m[2]) }; };
class DateSerial { constructor(n) { this.n = n; } }
const excelDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new DateSerial(Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000)); };
const toNumber = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(/,/g, '').trim());
  return Number.isFinite(n) && /^-?[\d,]*\.?\d+$/.test(String(v).replace(/,/g, '').trim()) ? n : null;
};

async function openTemplate(url) {
  const JSZip = (await import('jszip')).default;
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`The template ${url} could not be loaded.`);
  const zip = await JSZip.loadAsync(await res.arrayBuffer(), { createFolders: false });
  const parse = async (path) => new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
  const wb = await parse('xl/workbook.xml');
  const rels = await parse('xl/_rels/workbook.xml.rels');
  const sheetPath = (name) => {
    const sh = [...wb.getElementsByTagName('sheet')].find((s) => s.getAttribute('name') === name);
    if (!sh) throw new Error(`Sheet “${name}” is missing from the template.`);
    const rid = sh.getAttributeNS(REL_NS, 'id') || sh.getAttribute('r:id');
    const rel = [...rels.getElementsByTagName('Relationship')].find((r) => r.getAttribute('Id') === rid);
    const t = rel.getAttribute('Target');
    return t.startsWith('/') ? t.slice(1) : `xl/${t}`;
  };
  // which cell styles show numbers as dates (some template cells are pre-formatted as dates by mistake)
  const st = await parse('xl/styles.xml');
  const custom = new Map([...st.getElementsByTagName('numFmt')].map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode') || '']));
  const xfs = [...(st.getElementsByTagName('cellXfs')[0]?.getElementsByTagName('xf') || [])];
  const dateStyles = new Set(xfs.map((xf, i) => {
    const id = xf.getAttribute('numFmtId') || '0';
    const code = custom.get(id) || '';
    const isDate = (Number(id) >= 14 && Number(id) <= 22) || (Number(id) >= 45 && Number(id) <= 47) || /(^|[^\\"])[ymdhs]/i.test(code.replace(/\[[^\]]*\]|"[^"]*"/g, ''));
    return isDate ? String(i) : null;
  }).filter(Boolean));
  // Entries are written in 12-pt: each template style used by an entry gets a copy with the same
  // borders, fill, alignment and number format, but a 12-pt version of its font.
  const fontsEl = st.getElementsByTagName('fonts')[0];
  const xfsEl = st.getElementsByTagName('cellXfs')[0];
  const ORDER = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme'];
  const sized = new Map();
  const withFontSize = (styleIndex, size) => {
    const key = `${styleIndex || '0'}|${size}`;
    if (sized.has(key)) return sized.get(key);
    const allXf = [...xfsEl.getElementsByTagName('xf')];
    const xf = allXf[Number(styleIndex || 0)] || allXf[0];
    const allFonts = [...fontsEl.getElementsByTagName('font')];
    const font = (allFonts[Number(xf.getAttribute('fontId') || 0)] || allFonts[0]).cloneNode(true);
    let sz = [...font.childNodes].find((n) => n.nodeName === 'sz');
    if (!sz) {
      sz = st.createElementNS(NS, 'sz');
      const after = [...font.childNodes].find((n) => ORDER.indexOf(n.nodeName) > ORDER.indexOf('sz'));
      font.insertBefore(sz, after || null);
    }
    sz.setAttribute('val', String(size));
    fontsEl.appendChild(font);
    const fontId = fontsEl.getElementsByTagName('font').length - 1;
    fontsEl.setAttribute('count', String(fontId + 1));
    const nx = xf.cloneNode(true);
    nx.setAttribute('fontId', String(fontId));
    nx.setAttribute('applyFont', '1');
    xfsEl.appendChild(nx);
    const idx = String(xfsEl.getElementsByTagName('xf').length - 1);
    xfsEl.setAttribute('count', idx === '0' ? '1' : String(Number(idx) + 1));
    if (dateStyles.has(String(styleIndex || '0'))) dateStyles.add(idx);
    sized.set(key, idx);
    return idx;
  };
  const stylesXml = () => new XMLSerializer().serializeToString(st);
  return { zip, parse, sheetPath, dateStyles, withFontSize, stylesXml };
}

// Cell writer for one sheet
function sheetWriter(doc, dateStyles = new Set(), withFontSize = null, entrySize = 12) {
  const sheetData = doc.getElementsByTagName('sheetData')[0];
  const rows = new Map([...sheetData.getElementsByTagName('row')].map((r) => [Number(r.getAttribute('r')), r]));
  let maxRow = Math.max(0, ...rows.keys());
  const rowEl = (n) => {
    let r = rows.get(n);
    if (r) return r;
    r = doc.createElementNS(NS, 'row');
    r.setAttribute('r', String(n));
    const after = [...rows.keys()].filter((k) => k > n).sort((a, b) => a - b)[0];
    sheetData.insertBefore(r, after ? rows.get(after) : null);
    rows.set(n, r);
    maxRow = Math.max(maxRow, n);
    return r;
  };
  const cellEl = (ref) => {
    const { col, row } = splitRef(ref);
    const r = rowEl(row);
    r.removeAttribute('spans');
    const cells = [...r.getElementsByTagName('c')];
    let c = cells.find((x) => x.getAttribute('r') === ref);
    if (c) return c;
    c = doc.createElementNS(NS, 'c');
    c.setAttribute('r', ref);
    const next = cells.find((x) => splitRef(x.getAttribute('r')).col > col);
    r.insertBefore(c, next || null);
    return c;
  };
  const styleOf = (ref) => { const { row } = splitRef(ref); const r = rows.get(row); if (!r) return null; const c = [...r.getElementsByTagName('c')].find((x) => x.getAttribute('r') === ref); return c ? c.getAttribute('s') : null; };
  const clear = (c) => { while (c.firstChild) c.removeChild(c.firstChild); c.removeAttribute('t'); };
  // One style per column for the data rows: the style the template uses most in that column
  // (the templates carry leftover bold/size/alignment on a few pre-formatted rows).
  let colStyle = null, dataFrom = Infinity, entriesFrom = Infinity;
  const entryStyle = (s, row) => (withFontSize && row >= entriesFrom ? withFontSize(s, entrySize) : s);
  return {
    // rows from here on are entries (written in 12-pt)
    entries(firstRow) { entriesFrom = firstRow; },
    uniformColumns(firstRow, firstCol, lastCol, numberCols = []) {
      colStyle = new Map(); dataFrom = firstRow;
      for (let c = firstCol; c <= lastCol; c++) {
        const count = new Map();
        for (const [n, r] of rows) {
          if (n < firstRow) continue;
          const el = [...r.getElementsByTagName('c')].find((x) => x.getAttribute('r') === `${colName(c)}${n}`);
          const st = el && el.getAttribute('s');
          if (st) count.set(st, (count.get(st) || 0) + 1);
        }
        let ranked = [...count.entries()].sort((a, b) => b[1] - a[1]);
        // number columns (age, years): prefer a style that does not display numbers as dates
        if (numberCols.includes(c) && ranked.some(([st]) => !dateStyles.has(st))) ranked = ranked.filter(([st]) => !dateStyles.has(st));
        const top = ranked[0];
        if (top) colStyle.set(c, top[0]);
      }
    },
    // value: string -> text; number -> number. modelRef: copy its style when the cell has none yet.
    set(ref, value, modelRef) {
      if (value === null || value === undefined || value === '') return;
      const c = cellEl(ref);
      const { col, row } = splitRef(ref);
      if (colStyle && row >= dataFrom && colStyle.has(col)) c.setAttribute('s', colStyle.get(col));
      else if (!c.getAttribute('s') && modelRef) { const s = styleOf(modelRef); if (s) c.setAttribute('s', s); }
      if (row >= entriesFrom) c.setAttribute('s', entryStyle(c.getAttribute('s'), row));
      clear(c);
      if (typeof value === 'number' && !(value instanceof DateSerial) && dateStyles.has(c.getAttribute('s') || '')) value = String(value); // keep e.g. AGE readable
      if (value instanceof DateSerial) value = value.n;
      if (typeof value === 'number') {
        const v = doc.createElementNS(NS, 'v'); v.textContent = String(value); c.appendChild(v);
      } else {
        c.setAttribute('t', 'inlineStr');
        const is = doc.createElementNS(NS, 'is'); const t = doc.createElementNS(NS, 't');
        t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        t.textContent = String(value); is.appendChild(t); c.appendChild(is);
      }
    },
    // keep the style of a model row for an otherwise empty row (borders down the list)
    styleRow(rowNum, modelRow, firstCol, lastCol) {
      for (let c = firstCol; c <= lastCol; c++) {
        const ref = `${colName(c)}${rowNum}`, model = `${colName(c)}${modelRow}`;
        const s = (colStyle && colStyle.get(c)) || styleOf(model);
        if (!s) continue;
        cellEl(ref).setAttribute('s', entryStyle(s, rowNum));
      }
    },
    // widen one column (splitting a <col> range if needed); used only where the template column is too
    // narrow to show its own date format
    colWidth(n, width) {
      const cols = doc.getElementsByTagName('cols')[0];
      if (!cols) return;
      for (const el of [...cols.getElementsByTagName('col')]) {
        const min = Number(el.getAttribute('min')), max = Number(el.getAttribute('max'));
        if (n < min || n > max) continue;
        const make = (a, b, w, custom) => { const c = el.cloneNode(false); c.setAttribute('min', String(a)); c.setAttribute('max', String(b)); if (w) c.setAttribute('width', String(w)); if (custom) c.setAttribute('customWidth', '1'); return c; };
        if (Number(el.getAttribute('width')) >= width) return;
        if (min < n) cols.insertBefore(make(min, n - 1), el);
        cols.insertBefore(make(n, n, width, true), el);
        if (max > n) cols.insertBefore(make(n + 1, max), el);
        cols.removeChild(el);
        return;
      }
    },
    finish() {
      const dim = doc.getElementsByTagName('dimension')[0];
      if (dim) { const [a, b] = (dim.getAttribute('ref') || 'A1').split(':'); const end = b ? splitRef(b) : splitRef(a); if (maxRow > end.row) dim.setAttribute('ref', `${a}:${colName(end.col)}${maxRow}`); }
      return new XMLSerializer().serializeToString(doc);
    },
  };
}

async function fillAndDownload(url, fileName, fill) {
  const { zip, parse, sheetPath, dateStyles, withFontSize, stylesXml } = await openTemplate(url);
  const edits = await fill({ parse, sheetPath, dateStyles, withFontSize });
  edits.push(['xl/styles.xml', stylesXml()]);
  for (const [path, xml] of edits) zip.file(path, xml, { createFolders: false });
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
const asOfLine = (asOf) => `(As of ${longDate(asOf)})`;

// Per-column value types for each template
const PLANTILLA_NUM = new Set([3, 6, 7, 8, 17]); // SG, authorized & actual salary, step, age (0-based)
function plantillaCell(i, v) {
  if (PLANTILLA_NUM.has(i)) { const n = toNumber(v); return n === null ? (v === '' ? '' : String(v)) : n; }
  return v === null || v === undefined ? '' : String(v);
}

export async function downloadIghrPlantilla(employees, settingsIn, asOf) {
  const s = settingsWithDefaults(settingsIn);
  const rows = ighrLists(employees, s, asOf).plantilla;
  await fillAndDownload('/ighr-templates/plantilla.xlsx', `IGHR Plantilla - ${safe(s.agency)} - ${asOf}.xlsx`, async ({ parse, sheetPath, dateStyles, withFontSize }) => {
    const out = [];
    // HRMO account sheet
    const hp = sheetPath('HRMO'); const hd = sheetWriter(await parse(hp), dateStyles, withFontSize);
    hd.set('B3', s.cscRO); hd.set('B4', s.cscFieldOffice);
    hd.entries(9);
    hd.set('A9', s.agency); hd.set('B9', s.agencyEmail); hd.set('C9', s.headOfOffice || s.notedBy);
    hd.set('D9', s.hrmoFocalLast); hd.set('E9', s.hrmoFocalFirst); hd.set('F9', s.hrmoFocalMiddle); hd.set('G9', s.hrmoFocalSex);
    hd.set('H9', s.hrmoFocalPosition); hd.set('I9', s.hrmoFocalStatus); hd.set('J9', s.hrmoContact); hd.set('K9', s.hrmoEmail);
    out.push([hp, hd.finish()]);
    // PLANTILLA sheet: agency in A1, one row per employee from row 3
    const pp = sheetPath('PLANTILLA'); const pd = sheetWriter(await parse(pp), dateStyles, withFontSize);
    pd.set('A1', `AGENCY/OFFICE:  ${s.agency}`);
    pd.entries(3);
    rows.forEach((r, k) => {
      const rowNum = 3 + k;
      r.values.forEach((v, i) => pd.set(`${colName(i + 1)}${rowNum}`, plantillaCell(i, v), `${colName(i + 1)}3`));
    });
    out.push([pp, pd.finish()]);
    return out;
  });
  return rows.length;
}

export async function downloadIghrCasual(employees, settingsIn, asOf) {
  const s = settingsWithDefaults(settingsIn);
  const rows = ighrLists(employees, s, asOf).casual;
  await fillAndDownload('/ighr-templates/casual-contractual.xlsx', `IGHR Casual-Contractual - ${safe(s.agency)} - ${asOf}.xlsx`, async ({ parse, sheetPath, dateStyles, withFontSize }) => {
    const p = sheetPath('CASCON'); const w = sheetWriter(await parse(p), dateStyles, withFontSize);
    w.set('A2', asOfLine(asOf)); w.set('E4', s.agency); w.set('E5', s.cscRO);
    const first = 9;
    w.uniformColumns(first, 1, 17, [1, 6, 11]);
    w.entries(first);
    rows.forEach((r, k) => {
      const rowNum = first + k;
      w.styleRow(rowNum, first, 1, 17);
      r.values.forEach((v, i) => {
        // 0 No., 5 age, 10 years: numbers; dates stay as YYYY-MM-DD text as the heading asks
        const val = [0, 5, 10].includes(i) ? (toNumber(v) ?? v) : v;
        w.set(`${colName(i + 1)}${rowNum}`, val, `${colName(i + 1)}${first}`);
      });
    });
    return [[p, w.finish()]];
  });
  return rows.length;
}

export async function downloadIghrJocos(employees, settingsIn, asOf) {
  const s = settingsWithDefaults(settingsIn);
  const rows = ighrLists(employees, s, asOf).jocos;
  await fillAndDownload('/ighr-templates/jocos.xlsx', `IGHR JO-COS - ${safe(s.agency)} - ${asOf}.xlsx`, async ({ parse, sheetPath, dateStyles, withFontSize }) => {
    const p = sheetPath('JOCOS'); const w = sheetWriter(await parse(p), dateStyles, withFontSize);
    w.set('A3', asOfLine(asOf)); w.set('E5', s.agency); w.set('E6', s.cscRO);
    const first = 10;
    w.uniformColumns(first, 1, 18, [1, 6, 11, 12]);
    w.entries(first);
    w.colWidth(5, 11); // DATE OF BIRTH: the template column is too narrow for yyyy-mm-dd (shows ###)
    rows.forEach((r, k) => {
      const rowNum = first + k;
      w.styleRow(rowNum, first, 1, 18);
      r.values.forEach((v, i) => {
        let val = v;
        if ([0, 5, 10, 11].includes(i)) val = toNumber(v) ?? v; // No., age, years, year of hiring
        if (i === 4 && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) val = excelDate(v); // the template formats this column as yyyy-mm-dd
        w.set(`${colName(i + 1)}${rowNum}`, val, `${colName(i + 1)}${first}`);
      });
    });
    return [[p, w.finish()]];
  });
  return rows.length;
}
