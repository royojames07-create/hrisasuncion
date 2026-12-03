// Service Record: date handling, reading the HRMO template, ordering, checks and grouping.
let XLSX = null; // loaded only when a file is read
import { fmtDate, money, todayISO, splitName, bestMatch, isJoCos, isActive, addDays, officeName } from './hr';

const pad = (n) => String(n).padStart(2, '0');
const twoDigitYear = (yy) => {
  const cur = Number(todayISO().slice(2, 4));
  return yy <= cur + 1 ? 2000 + yy : 1900 + yy;
};

// Reads a Service Record date as people write it.
// Returns { iso, text }: iso is used for ordering (blank if unknown); text keeps the original
// wording when it is not a full date ("06/2014", "Present", "None", "-").
export function parseSrDate(v) {
  if (v === null || v === undefined || v === '') return { iso: '', text: '' };
  if (v instanceof Date && !isNaN(v)) {
    const d = new Date(v.getTime() + 12 * 3600 * 1000); // avoid timezone day shifts
    return { iso: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, text: '' };
  }
  if (typeof v === 'number') {
    if (v > 1000 && v < 80000) return parseSrDate(new Date(Math.round((v - 25569) * 86400000)));
    return { iso: '', text: String(v) };
  }
  const s = String(v).trim();
  if (!s) return { iso: '', text: '' };
  if (/^(present|to date|date)$/i.test(s)) return { iso: '', text: 'Present' };
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return { iso: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, text: '' };
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? twoDigitYear(Number(m[3])) : Number(m[3]);
    const mo = Number(m[1]), d = Number(m[2]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return { iso: `${y}-${pad(mo)}-${pad(d)}`, text: '' };
  }
  m = s.match(/^(\d{1,2})[/.-](\d{4})$/); // month/year only
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return { iso: `${m[2]}-${pad(m[1])}-01`, text: `${pad(m[1])}/${m[2]}` };
  const d = new Date(s);
  if (!isNaN(d) && /[a-z]/i.test(s) && /\d{4}/.test(s)) return parseSrDate(d); // "October 07, 1992"
  return { iso: '', text: s };
}

// How a date shows on the Service Record
export function srDate(iso, text) {
  if (text) return text;
  return iso ? fmtDate(iso) : '';
}

// Salary as written: numbers get thousands separators, text is kept ("18,549.00/m", "108.00/hr")
export function srSalary(v) {
  if (v === null || v === undefined || v === '') return '';
  const s = String(v).trim();
  if (/^-?[\d,]+(\.\d+)?$/.test(s)) return money(s.replace(/,/g, ''));
  return s;
}

const START = (r) => r.from || '';
export function sortRows(rows) {
  return [...rows].sort((a, b) => {
    const x = START(a), y = START(b);
    if (x && y && x !== y) return x.localeCompare(y);
    if (!x !== !y) return x ? -1 : 1;
    return (a.seq ?? 0) - (b.seq ?? 0);
  });
}

// Things worth a second look on a line of the service record
export function rowWarnings(r, asOf = todayISO()) {
  const w = [];
  if (!r.from && !r.fromText) w.push('No start date');
  if (r.from && r.to && r.to < r.from) w.push('“To” is before “From”');
  if (r.to && r.to > asOf && r.to.slice(0, 4) > String(Number(asOf.slice(0, 4)) + 1)) w.push('“To” date is far in the future');
  if (r.from && r.from > asOf) w.push('Starts in the future');
  return w;
}

// Lines grouped by office/station (each group in date order; groups ordered by their first date)
export function groupByStation(rows) {
  const map = new Map();
  for (const r of sortRows(rows)) {
    const key = `${(r.station || '').trim().toUpperCase()}|${(r.branch || '').trim().toUpperCase()}`;
    if (!map.has(key)) map.set(key, { key, station: r.station || '(no station written)', branch: r.branch || '', rows: [] });
    map.get(key).rows.push(r);
  }
  const groups = [...map.values()];
  for (const g of groups) {
    const starts = g.rows.map((r) => r.from).filter(Boolean).sort();
    const ends = g.rows.map((r) => r.to).filter(Boolean).sort();
    g.first = starts[0] || '';
    g.present = g.rows.some((r) => r.toText === 'Present');
    g.last = ends[ends.length - 1] || '';
  }
  return groups.sort((a, b) => (a.first || '9999').localeCompare(b.first || '9999'));
}

// Flags a line whose date is far out of order with the lines just before/after it in the file
// (usually a mistyped year, e.g. 06/13/26 written for 06/13/16)
export function orderWarnings(rows) {
  const out = new Map();
  const yr = 365 * 86400000;
  const stations = new Map();
  for (const r of rows) {
    if (!r.from || r.seq == null) continue;
    const k = (r.station || '').trim().toUpperCase();
    if (!stations.has(k)) stations.set(k, []);
    stations.get(k).push(r);
  }
  for (const list of stations.values()) {
    const bySeq = list.sort((a, b) => a.seq - b.seq);
    bySeq.forEach((r, i) => {
      const t = Date.parse(r.from);
      const prev = bySeq[i - 1], next = bySeq[i + 1];
      const later = next && t - Date.parse(next.from) > yr && (!prev || t - Date.parse(prev.from) > yr);
      const earlier = prev && Date.parse(prev.from) - t > yr && (!next || Date.parse(next.from) - t > yr);
      if (later || earlier) out.set(r, 'Date is out of order with the lines around it — check the year');
    });
  }
  return out;
}

// When an employee has no service history yet, the Service Record shows the current appointment
export function rowsFromRecord(e) {
  const daily = isJoCos(e) || e.employmentStatus === 'HONORARIUM';
  const monthly = !daily && e.actualSalary ? `${money(Number(String(e.actualSalary).replace(/,/g, '')) / 12)}/m` : '';
  return [{
    id: 'current', from: e.doePerm || e.doe || '', to: isActive(e) ? '' : e.separationDate || '', toText: isActive(e) ? 'Present' : '',
    designation: e.position || '', status: titleStatus(e.employmentStatus), salary: daily ? (e.dailyRate ? `${money(e.dailyRate)}/day` : '') : monthly,
    station: e.stationFull || e.officeFull || '', branch: 'Municipal', lwop: 'None',
    sepDate: isActive(e) ? '' : e.separationDate || '', sepCause: isActive(e) ? '' : e.status || '',
  }];
}
export const titleStatus = (s) => ({ 'REGULAR - PERMANENT': 'Permanent', 'JOB ORDER': 'Job Order', 'CONTRACT OF SERVICE': 'COS', 'JOB ORDER/CONTRACT OF SERVICE': 'COS' }[s] || (s ? s.charAt(0) + s.slice(1).toLowerCase() : ''));

// Name parts for the top of the form
export function srName(e) {
  const sp = splitName(e.name);
  return { surname: e.cscLast || sp.last, given: e.cscFirst || [sp.first, sp.ext].filter(Boolean).join(' '), middle: e.cscMiddle || sp.middleInitial || '', maiden: e.maidenName || '' };
}

// ---------------- reading uploaded Service Record files ----------------
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toUpperCase();

function readSheet(ws, name) {
  const g = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  const findRow = (test, from = 0) => { for (let i = from; i < g.length; i++) if (g[i].some((c) => test(norm(c)))) return i; return -1; };
  const surnameRow = findRow((c) => c === 'SURNAME');
  const fromRow = findRow((c) => c === 'FROM');
  if (fromRow < 0 || surnameRow < 0) return null;

  // value above a label = the nearest filled cell in the row above, between this label and the previous one
  const labelsOf = (row) => g[row].map((c, i) => [norm(c), i]).filter(([c]) => c);
  const valueAbove = (row, labels, idx) => {
    const col = labels[idx][1], prev = idx > 0 ? labels[idx - 1][1] : -1;
    const above = g[row - 1] || [];
    for (let c = col; c > prev; c--) if (above[c] !== '' && above[c] != null) return above[c];
    return '';
  };
  const nl = labelsOf(surnameRow);
  const pick = (re) => { const i = nl.findIndex(([c]) => re.test(c)); return i < 0 ? '' : String(valueAbove(surnameRow, nl, i)).trim(); };
  const out = { sheet: name, surname: pick(/^SURNAME/), given: pick(/^GIVEN/), middle: pick(/^MIDDLE/), maiden: pick(/MAIDEN/), birth: '', placeOfBirth: '' };
  const bRow = findRow((c) => /^BIRTH(DAY| DATE|DATE)?$/.test(c) || c === 'DATE OF BIRTH');
  if (bRow > 0) {
    const bl = labelsOf(bRow);
    const bi = bl.findIndex(([c]) => /BIRTH/.test(c) && !/PLACE/.test(c)), pi = bl.findIndex(([c]) => /PLACE/.test(c));
    if (bi >= 0) out.birth = parseSrDate(valueAbove(bRow, bl, bi)).iso;
    if (pi >= 0) out.placeOfBirth = String(valueAbove(bRow, bl, pi)).trim();
  }

  // column of each field, from the 2–3 header rows above the first data row
  const head = (re) => {
    for (let r = fromRow; r >= Math.max(0, fromRow - 3); r--) { const i = g[r].findIndex((c) => re.test(norm(c))); if (i >= 0) return i; }
    return -1;
  };
  const col = {
    from: head(/^FROM$/), to: head(/^TO$/), designation: head(/^DESIGNATION/), status: head(/^STATUS/), salary: head(/^SALARY/),
    station: head(/STATION|PLACE OF ASSIGNMENT|^ASSIGNMENT$/), branch: head(/^BRANCH/), lwop: head(/W\/?OUT PAY|WITHOUT PAY|^LEAVE/),
    sepDate: head(/^DATE$/), sepCause: head(/^CAUSE$/),
  };
  if (col.to < 0) col.to = col.from + 1;
  const cell = (r, k) => (col[k] >= 0 ? r[col[k]] : '');
  const rows = [];
  for (let i = fromRow + 1; i < g.length; i++) {
    const r = g[i];
    const joined = norm(r.join(' '));
    if (/ISSUED IN COMPLIANCE|CERTIFIED CORRECT/.test(joined)) break;
    if (!joined) continue;
    const f = parseSrDate(cell(r, 'from')), t = parseSrDate(cell(r, 'to'));
    const hasDates = f.iso || f.text || t.iso || t.text;
    if (!hasDates) { // a continuation line (e.g. a note under the designation) belongs to the line above
      const extra = r.map((c) => String(c ?? '').trim()).filter((c) => c && !/^none$/i.test(c)).join(' ');
      if (rows.length && extra) rows[rows.length - 1].remarks = [rows[rows.length - 1].remarks, extra].filter(Boolean).join(' ');
      continue;
    }
    const sd = parseSrDate(cell(r, 'sepDate'));
    const keep = (v) => { const s = String(v ?? '').trim(); return s === '-' ? '' : s; };
    rows.push({
      seq: rows.length, from: f.iso, fromText: f.text, to: t.iso, toText: t.text,
      designation: keep(cell(r, 'designation')), status: keep(cell(r, 'status')), salary: srSalary(cell(r, 'salary')),
      station: keep(cell(r, 'station')), branch: keep(cell(r, 'branch')), lwop: keep(cell(r, 'lwop')),
      sepDate: sd.iso, sepDateText: /^none$/i.test(sd.text) ? '' : sd.text === '-' ? '' : sd.text, sepCause: /^none$/i.test(keep(cell(r, 'sepCause'))) ? '' : keep(cell(r, 'sepCause')), remarks: '',
    });
  }
  return out.surname || rows.length ? { ...out, rows } : null;
}

// Every sheet laid out like the Service Record template becomes one record
export async function parseServiceRecordFile(file) {
  if (!XLSX) XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  return wb.SheetNames.map((n) => readSheet(wb.Sheets[n], n)).filter(Boolean);
}

export function matchRecordToEmployee(rec, employees) {
  const name = `${rec.surname}, ${rec.given} ${rec.middle ? rec.middle.charAt(0) + '.' : ''}`.trim();
  const m = bestMatch(name, employees);
  return { name, empId: m.score >= 0.84 ? m.emp.id : '', score: m.score, guess: m.emp?.name || '' };
}

// ---------------- employment status changes ----------------
// Date the employee's current appointment began, for the status they hold
export function appointmentStart(e) {
  const st = e.employmentStatus;
  if (st === 'REGULAR - PERMANENT') return e.doePerm || e.doe || '';
  if (st === 'TEMPORARY') return e.tempApptDate || e.lastPromotion || e.doe || '';
  if (['CASUAL', 'JOB ORDER', 'CONTRACT OF SERVICE', 'JOB ORDER/CONTRACT OF SERVICE'].includes(st)) return e.contractStart || e.doe || '';
  return e.lastPromotion || e.doe || '';
}
// One line of the service record built from an employee record
export function lineFromRecord(e, settings, extra = {}) {
  const daily = isJoCos(e) || e.employmentStatus === 'HONORARIUM';
  const annual = Number(String(e.actualSalary || '').replace(/,/g, ''));
  const salary = !daily && annual ? `${money(annual / 12)}/m` : e.dailyRate ? `${money(e.dailyRate)}/day` : '';
  return {
    designation: e.position || '', status: titleStatus(e.employmentStatus), salary,
    station: officeName(e.station || e.office, settings) || '', branch: 'Municipal', lwop: 'None', sepDate: '', sepDateText: '', sepCause: '', remarks: '', ...extra,
  };
}
// What changes in the service record when the employment status changes on `date`:
// the open line(s) end the day before, and a new line starts on `date`. If the employee has no
// service record yet, the previous appointment is added first so the record stays continuous.
export function statusChangeLines({ before, after, date, existing, settings, remarks }) {
  const dayBefore = addDays(date, -1);
  const closes = [];
  const adds = [];
  let seq = Math.max(-1, ...existing.map((r) => (r.seq == null ? -1 : r.seq))) + 1;
  if (!existing.length) {
    const start = appointmentStart(before);
    if (start && start < date) adds.push({ seq: seq++, from: start, fromText: '', to: dayBefore, toText: '', ...lineFromRecord(before, settings) });
  } else {
    for (const r of existing) if (r.toText === 'Present' || (!r.to && !r.toText)) closes.push({ id: r.id, row: r, to: dayBefore });
  }
  adds.push({ seq: seq++, from: date, fromText: '', to: '', toText: 'Present', ...lineFromRecord(after, settings, { remarks: remarks || `Change of employment status: ${titleStatus(before.employmentStatus)} to ${titleStatus(after.employmentStatus)}` }) });
  return { closes, adds };
}
// The appointment date also goes into the matching date field of the employee record
export function datesForNewStatus(status, date, rec) {
  if (status === 'REGULAR - PERMANENT') return { doePerm: date };
  if (status === 'TEMPORARY') return { tempApptDate: date };
  if (['CASUAL', 'JOB ORDER', 'CONTRACT OF SERVICE'].includes(status)) return { contractStart: date, ...(rec.contractEnd && rec.contractEnd < date ? { contractEnd: '' } : {}) };
  if (status === 'COTERMINOUS') return { lastPromotion: date };
  return {};
}
// Consecutive lines with the same status, for the employment status history
export function statusHistory(rows) {
  const out = [];
  for (const r of sortRows(rows)) {
    const st = r.status || '(no status)';
    const last = out[out.length - 1];
    const end = r.toText || r.to || '';
    if (last && last.status.toUpperCase() === st.toUpperCase()) { last.to = r.to; last.toText = r.toText; last.lines++; }
    else out.push({ status: st, from: r.from, fromText: r.fromText, to: r.to, toText: r.toText, lines: 1, end });
  }
  return out;
}
