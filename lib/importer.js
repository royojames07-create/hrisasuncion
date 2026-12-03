// Reads the workbook (.xlsx exported from Google Sheets) and turns each tab into records.
// The spreadsheet library is large, so it is loaded only when a file is read or downloaded.
let XLSX = null;
async function loadXLSX() { if (!XLSX) XLSX = await import('xlsx'); return XLSX; }
import { toISO, bestMatch } from './hr';
import { DATE_FIELDS, DEFAULT_SETTINGS } from './fields';

const norm = (h) => String(h ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const cell = (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : v);

// [field, test(normalizedHeader)] — first matching column wins.
export const EMP_HEADERS = [
  ['name', (h) => h.startsWith('name of the employee')],
  ['position', (h) => h.startsWith('position title')],
  ['employmentStatus', (h) => h.startsWith('employment status')],
  ['sg', (h) => h.startsWith('salary grade')],
  ['dailyRate', (h) => h.startsWith('daily rate')],
  ['bachelor', (h) => h.startsWith('bachelor')],
  ['master', (h) => h.startsWith('master')],
  ['doctor', (h) => h.startsWith('doctor')],
  ['birthdate', (h) => h.startsWith('birthdate')],
  ['doePerm', (h) => h.startsWith('date of employment') && h.includes('permanent')],
  ['doe', (h) => h.startsWith('date of employment') && !h.includes('permanent')],
  ['eligibility', (h) => h.startsWith('eligib')],
  ['office', (h) => h.startsWith('present office')],
  ['station', (h) => h.startsWith('official station')],
  ['designation', (h) => h.startsWith('designation')],
  ['sex', (h) => h === 'sex'],
  ['status', (h) => h.startsWith('employee status')],
  ['separationDate', (h) => h.startsWith('date of separation')],
  ['remarks', (h) => h.startsWith('remarks')],
  ['highestEduc', (h) => h.startsWith('highest educational attainment')],
  ['cscEducLevel', (h) => h.startsWith('highest educational level')],
  ['cscLast', (h) => h.startsWith('last name')],
  ['cscFirst', (h) => h.startsWith('first name')],
  ['cscMiddle', (h) => h.startsWith('middle name')],
  ['tin', (h) => h === 'tin'],
  ['gsis', (h) => h.startsWith('gsis')],
  ['itemNo', (h) => h.startsWith('plantilla item')],
  ['step', (h) => h.startsWith('salary step')],
  ['authSalary', (h) => h.startsWith('authorized annual')],
  ['actualSalary', (h) => h.startsWith('actual annual')],
  ['posLevel', (h) => h.startsWith('position level')],
  ['posClass', (h) => h.startsWith('position classification')],
  ['apptStatus', (h) => h.startsWith('appointment status')],
  ['lastPromotion', (h) => h.startsWith('date of last promotion')],
  ['csLevel', (h) => h.startsWith('level of cs')],
  ['csEligUsed', (h) => h.startsWith('cs eligibility used')],
  ['csEligOther', (h) => h.startsWith('other cs eligibility')],
  ['jocosc6', (h) => h.startsWith('latest previous engagement')],
  ['pwd', (h) => h.startsWith('pwd')],
  ['ip', (h) => h.startsWith('indigenous')],
  ['soloParent', (h) => h.startsWith('solo parent')],
  ['abolished', (h) => h.startsWith('position abolished')],
  ['dissolved', (h) => h.startsWith('position dissolved')],
  ['workStatus', (h) => h.startsWith('work status')],
  ['natureOfWorkSpecify', (h) => h.startsWith('nature of work') && h.includes('specify')],
  ['natureOfWork', (h) => h.startsWith('nature of work')],
  ['yearsCasual', (h) => h.startsWith('years of service as')],
  ['yearFirstJo', (h) => h.startsWith('year first engaged')],
  ['philhealth', (h) => h.startsWith('philhealth')],
  ['pagibig', (h) => h.startsWith('pag-ibig')],
  ['sss', (h) => h.startsWith('sss')],
  ['civilStatus', (h) => h.startsWith('civil status')],
  ['address', (h) => h.startsWith('residential')],
  ['contact', (h) => h.startsWith('contact number')],
  ['email', (h) => h.startsWith('email')],
  ['emergencyName', (h) => h.startsWith('emergency contact person')],
  ['emergencyContact', (h) => h.startsWith('emergency contact number')],
  ['contractStart', (h) => h.startsWith('contract start')],
  ['contractEnd', (h) => h.startsWith('contract end')],
  ['lastStepIncrement', (h) => h.startsWith('date of last step')],
];

function rowsOf(wb, name) {
  const ws = wb.Sheets[name];
  if (!ws) return null;
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
}
function findHeader(rows, test) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) if (test(rows[i].map(norm))) return i;
  return -1;
}
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID().slice(0, 12) : Math.random().toString(36).slice(2, 14));

function str(v) {
  v = cell(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  return String(v);
}

export function readEmployees(rows) {
  const hi = findHeader(rows, (h) => h.some((x) => x.startsWith('name of the employee')));
  if (hi < 0) return [];
  const header = rows[hi].map(norm);
  const col = {};
  for (const [key, test] of EMP_HEADERS) {
    const idx = header.findIndex((h, i) => test(h) && !Object.values(col).includes(i));
    if (idx >= 0) col[key] = idx;
  }
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const name = str(r[col.name]).toUpperCase().replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const e = { id: 'e' + uid(), name };
    for (const [key, idx] of Object.entries(col)) {
      if (key === 'name') continue;
      const v = r[idx];
      e[key] = DATE_FIELDS.includes(key) ? toISO(v) : str(v);
    }
    e.status = e.status || 'Active';
    // the former combined JO/COS status is recorded as Contract of Service
    if (String(e.employmentStatus || '').toUpperCase().replace(/\s+/g, ' ').trim() === 'JOB ORDER/CONTRACT OF SERVICE') { e.employmentStatus = 'CONTRACT OF SERVICE'; e.workStatus = 'COS'; }
    for (const k of ['authSalary', 'actualSalary']) if (e[k]) e[k] = e[k].replace(/,/g, '');
    out.push(e);
  }
  return out;
}

export function readPlantilla(rows) {
  const hi = findHeader(rows, (h) => h[0] === 'type' && h.some((x) => x.startsWith('item no')));
  if (hi < 0) return [];
  const H = rows[hi].map(norm);
  const at = (t) => H.findIndex(t);
  const c = {
    type: 0, officePlantilla: at((h) => h.startsWith('office (as in')), office: at((h) => h === 'office'),
    itemOld: at((h) => h.startsWith('item no. (old')), itemNew: at((h) => h.startsWith('item no. (new')),
    position: at((h) => h === 'position title'), incumbent: at((h) => h.startsWith('incumbent')),
    sg26: at((h) => h.startsWith('sg cy 2026')), step26: at((h) => h.startsWith('step cy 2026')), rate26: at((h) => h.startsWith('rate/annum cy 2026')),
    sg27: at((h) => h.startsWith('sg cy 2027')), step27: at((h) => h.startsWith('step cy 2027')), rate27: at((h) => h.startsWith('rate/annum cy 2027')),
    fileStatus: at((h) => h.startsWith('status in plantilla')),
  };
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const type = str(r[0]);
    if (!['Permanent', 'Casual', 'Unfunded'].includes(type)) continue;
    const it = { id: 'p' + uid() };
    for (const [k, i] of Object.entries(c)) it[k] = i >= 0 ? str(r[i]).replace(/^\((.*)\)$/, '-$1') : '';
    for (const k of ['rate26', 'rate27']) it[k] = it[k].replace(/,/g, '');
    out.push(it);
  }
  return out;
}

function readSimple(rows, test, map, emps) {
  const hi = findHeader(rows, test);
  if (hi < 0) return [];
  const H = rows[hi].map(norm);
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const employee = str(r[0]).toUpperCase();
    if (!employee) continue;
    const o = { id: uid(), employee };
    for (const [k, [t, isDate]] of Object.entries(map)) {
      const i = H.findIndex(t);
      o[k] = i < 0 ? '' : isDate ? toISO(r[i]) : str(r[i]);
    }
    const m = bestMatch(employee, emps);
    o.employeeId = m.score >= 0.97 ? m.emp.id : '';
    out.push(o);
  }
  return out;
}

export function readIpcr(rows, emps) {
  return readSimple(rows, (h) => h[0] === 'employee' && h[1] === 'office' && h[2] === 'rating period', {
    office: [(h) => h === 'office'], period: [(h) => h === 'rating period'], year: [(h) => h === 'year'],
    rating: [(h) => h.startsWith('numerical rating')], remarks: [(h) => h === 'remarks'], recorded: [(h) => h.startsWith('date recorded')],
  }, emps).map((r) => ({ ...r, rating: r.rating ? Number(r.rating).toFixed(3) : '' }));
}
export function readTrainings(rows, emps) {
  return readSimple(rows, (h) => h[0] === 'employee' && h[1]?.startsWith('title'), {
    title: [(h) => h.startsWith('title')], from: [(h) => h === 'from', true], to: [(h) => h === 'to', true],
    hours: [(h) => h.startsWith('no. of hours')], ldType: [(h) => h.startsWith('type of l&d')], sponsor: [(h) => h.startsWith('conducted')], remarks: [(h) => h === 'remarks'],
  }, emps);
}
export function readService(rows, emps) {
  return readSimple(rows, (h) => h[0] === 'employee' && h[1] === 'from', {
    from: [(h) => h === 'from', true], to: [(h) => h.startsWith('to'), true], designation: [(h) => h.startsWith('designation')],
    status: [(h) => h === 'status'], salary: [(h) => h.startsWith('salary')], station: [(h) => h.startsWith('station')], branch: [(h) => h === 'branch'],
    lwop: [(h) => h.startsWith('leave without')], sepDate: [(h) => h === 'separation date', true], sepCause: [(h) => h === 'separation cause'], remarks: [(h) => h === 'remarks'],
  }, emps);
}
export function readChangeLog(rows) {
  const hi = findHeader(rows, (h) => h[0] === 'date and time');
  if (hi < 0) return [];
  return rows.slice(hi + 1).filter((r) => str(r[0])).map((r, i) => {
    let at = r[0];
    if (typeof at === 'number') { const d = new Date(Math.round((at - 25569) * 86400000)); at = d.toISOString().replace('T', ' ').slice(0, 19); }
    return { id: `0000-import-${String(i).padStart(5, '0')}`, at: str(at), user: str(r[1]), action: str(r[2]), where: str(r[3]), subject: str(r[4]), oldValue: str(r[5]).slice(0, 4000), newValue: str(r[6]).slice(0, 4000) };
  });
}
export function readSettings(rows) {
  const s = {};
  if (!rows) return s;
  const find = (label) => rows.find((r) => norm(r[1]) === norm(label));
  const v = (label) => { const r = find(label); return r ? str(r[2]) : ''; };
  if (v('Agency / Office name')) s.agency = v('Agency / Office name');
  if (v('CSC Regional Office')) s.cscRO = v('CSC Regional Office');
  if (v('Area code (Region)')) s.areaCode = v('Area code (Region)').padStart(3, '0');
  if (v('Area type')) s.areaType = v('Area type');
  const start = rows.findIndex((r) => norm(r[1]) === 'office (as encoded)');
  if (start >= 0) {
    const offices = [];
    for (const r of rows.slice(start + 1)) {
      const code = str(r[1]), name = str(r[2]);
      if (!code || code.startsWith('(')) continue;
      if (name) offices.push({ code, name });
    }
    if (offices.length) s.offices = offices;
  }
  return s;
}

export async function parseWorkbook(file) {
  await loadXLSX();
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const sheets = wb.SheetNames;
  const empRows = rowsOf(wb, sheets.find((n) => n.trim() === 'Employee Records') || sheets.find((n) => /employee records|master list/i.test(n)));
  const employees = empRows ? readEmployees(empRows) : [];
  const out = { sheets, employees };
  const pl = rowsOf(wb, 'Plantilla Items'); out.plantilla = pl ? readPlantilla(pl) : [];
  const ip = rowsOf(wb, 'IPCR Ratings'); out.ipcr = ip ? readIpcr(ip, employees) : [];
  const tr = rowsOf(wb, 'Trainings'); out.trainings = tr ? readTrainings(tr, employees) : [];
  const sh = rowsOf(wb, 'Service History'); out.service = sh ? readService(sh, employees) : [];
  const cl = rowsOf(wb, 'Change Log'); out.changelog = cl ? readChangeLog(cl) : [];
  out.settings = readSettings(rowsOf(wb, 'IGHR (CSC)'));
  return out;
}

// ---------- exports ----------
export async function downloadXlsx(filename, sheets) {
  await loadXLSX();
  // sheets: [{ name, rows: [[...]] }]
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = (s.rows[0] || []).map((h) => ({ wch: Math.min(40, Math.max(10, String(h).length + 2)) }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}

export async function parseCsvRatings(text) {
  await loadXLSX();
  const wb = XLSX.read(text, { type: 'string' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
}

export { DEFAULT_SETTINGS };

// Read the first sheet of a .csv / .xlsx / .xls file into rows of cells.
export async function parseSheetFile(file) {
  await loadXLSX();
  const isText = /\.(csv|txt)$/i.test(file.name);
  const wb = isText ? XLSX.read(await file.text(), { type: 'string' }) : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
}
