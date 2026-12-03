'use client';
// Reads filled-in CSC IGHR reports (Plantilla, Casual/Contractual, JO/COS) back into employee fields,
// so a submitted IGHR file can update existing employees and enroll new ones.
import { toISO } from './hr';

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const na = (v) => (/^(N\/?A|NONE?|-+)$/i.test(clean(v)) ? '' : clean(v));
const yes = (v) => (/^Y/i.test(clean(v)) ? 'Y' : '');
const sex = (v) => (/^M/i.test(clean(v)) ? 'Male' : /^F/i.test(clean(v)) ? 'Female' : '');
const date = (v) => (clean(v) ? toISO(typeof v === 'string' ? v.trim() : v) : '');
const amount = (v) => { const s = clean(v).replace(/[₱,\s]/g, ''); return /^\d+(\.\d+)?$/.test(s) ? String(Number(s)) : clean(v); };
const intText = (v) => { const s = clean(v); return /^\d+(\.0+)?$/.test(s) ? String(parseInt(s, 10)) : s; };

export const STATUS_FROM_APPT = { P: 'REGULAR - PERMANENT', T: 'TEMPORARY', CT: 'COTERMINOUS', E: 'ELECTIVE' };
export const KIND_LABEL = { plantilla: 'Plantilla', casual: 'Casual/Contractual', jocos: 'JO/COS' };

export function fullName({ cscLast, cscFirst, cscMiddle }) {
  const mi = cscMiddle ? ` ${cscMiddle.charAt(0)}.` : '';
  return `${cscLast}, ${cscFirst}${mi}`.toUpperCase();
}

function officeCode(name, offices) {
  const n = clean(name).toUpperCase();
  if (!n) return '';
  const o = offices.find((x) => clean(x.name).toUpperCase() === n || clean(x.code).toUpperCase() === n);
  return o ? o.code : '';
}

export function plantillaRow(r, offices) {
  const appt = clean(r[21]).toUpperCase();
  const f = {
    office: officeCode(r[0], offices), itemNo: clean(r[1]), position: clean(r[2]), sg: intText(na(r[3])),
    authSalary: amount(na(r[6])), actualSalary: amount(na(r[7])), step: intText(na(r[8])), posLevel: clean(r[11]).toUpperCase(),
    cscLast: clean(r[12]).toUpperCase(), cscFirst: clean(r[13]).toUpperCase(), cscMiddle: na(r[14]).toUpperCase(),
    sex: sex(r[15]), birthdate: date(r[16]), tin: na(r[18]), doePerm: date(r[19]), lastPromotion: date(r[20]),
    apptStatus: appt, eligibility: clean(r[22]), pwd: yes(r[24]), ip: yes(r[25]), soloParent: na(r[26]),
    abolished: yes(r[27]), dissolved: yes(r[28]), gsis: na(r[29]), posClass: clean(r[30]), cscEducLevel: clean(r[31]),
    jocosc6: clean(r[32]), csEligUsed: clean(r[33]), csEligOther: na(r[34]),
  };
  return { fields: f, employmentStatus: STATUS_FROM_APPT[appt] || (appt ? 'REGULAR - PERMANENT' : ''), officeText: clean(r[0]) };
}

export function casualRow(r) {
  const f = {
    cscLast: clean(r[1]).toUpperCase(), cscFirst: clean(r[2]).toUpperCase(), cscMiddle: na(r[3]).toUpperCase(),
    birthdate: date(r[4]), sex: sex(r[6]), csLevel: clean(r[7]), eligibility: clean(r[8]), yearsCasual: intText(r[10]),
    natureOfWork: clean(r[11]), natureOfWorkSpecify: clean(r[12]), pwd: yes(r[13]), ip: yes(r[14]), soloParent: na(r[15]), cscEducLevel: clean(r[16]),
  };
  return { fields: f, employmentStatus: 'CASUAL' };
}

// YEAR OF ORIGINAL HIRING AS JO/COS (12): usually just a year (taken as January 1 of that year), sometimes a full date
function hiring(v) {
  const t = clean(v);
  if (!t) return { year: '', doe: '', yearOnly: false };
  if (/^\d{4}(\.0+)?$/.test(t) && Number(t) >= 1950 && Number(t) <= 2100) { const y = String(parseInt(t, 10)); return { year: y, doe: `${y}-01-01`, yearOnly: true }; }
  const d = date(v);
  return d ? { year: d.slice(0, 4), doe: d, yearOnly: false } : { year: t, doe: '', yearOnly: false };
}

export function jocosRow(r) {
  const hire = hiring(r[11]);
  const ws = clean(r[9]).toUpperCase();
  const workStatus = /^JO|JOB/.test(ws) ? 'JO' : /^COS|CONTRACT/.test(ws) ? 'COS' : '';
  const f = {
    cscLast: clean(r[1]).toUpperCase(), cscFirst: clean(r[2]).toUpperCase(), cscMiddle: na(r[3]).toUpperCase(),
    birthdate: date(r[4]), sex: sex(r[6]), csLevel: clean(r[7]), eligibility: clean(r[8]), yearsCasual: intText(r[10]),
    yearFirstJo: hire.year, doe: hire.doe, natureOfWork: clean(r[12]), natureOfWorkSpecify: clean(r[13]), pwd: yes(r[14]), ip: yes(r[15]), soloParent: na(r[16]), cscEducLevel: clean(r[17]),
  };
  return { fields: f, employmentStatus: workStatus === 'JO' ? 'JOB ORDER' : 'CONTRACT OF SERVICE', doeYearOnly: hire.yearOnly };
}

// Which IGHR list a sheet holds, and the first data row
function detect(grid) {
  for (let i = 0; i < Math.min(grid.length, 40); i++) {
    const row = grid[i].map((c) => clean(c).toUpperCase());
    if (row.some((c) => c.startsWith('LAST NAME (13)')) && row.some((c) => c.startsWith('ITEM NUMBER'))) return { kind: 'plantilla', from: i + 1 };
    if (/^SURNAME/.test(row[1] || '')) {
      const above = grid.slice(Math.max(0, i - 8), i + 1).flat().map((c) => clean(c).toUpperCase()).join(' | ');
      return { kind: /JO\/COS|JOB ORDER/.test(above) ? 'jocos' : 'casual', from: i + 1 };
    }
  }
  return null;
}

export async function parseIghrFile(file, offices = []) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
  const out = [];
  const found = [];
  for (const sn of wb.SheetNames) {
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    const d = detect(grid);
    if (!d) continue;
    let n = 0;
    for (let i = d.from; i < grid.length; i++) {
      const r = grid[i];
      const parsed = d.kind === 'plantilla' ? plantillaRow(r, offices) : d.kind === 'casual' ? casualRow(r) : jocosRow(r);
      const f = parsed.fields;
      if (!f.cscLast || !f.cscFirst || /^SURNAME|^LAST NAME/.test(f.cscLast)) continue;
      out.push({ key: `${sn}:${i}`, sheet: sn, row: i + 1, kind: d.kind, ...parsed, name: fullName(f) });
      n++;
    }
    found.push({ sheet: sn, kind: d.kind, rows: n });
  }
  if (!found.length) throw new Error('No IGHR list was found in this file. Use the CSC Plantilla, Casual/Contractual or JO/COS template.');
  return { rows: out, sheets: found };
}

// The fields the IGHR download would show for an employee (stored values, or the values worked out from
// the record), read back the same way as an uploaded row; used to tell real changes from formatting.
export function exportedFields(emp, kind, settings, asOf, ighrRow) {
  const x = ighrRow(emp, settings, asOf);
  if (x.list !== kind) return null;
  const parse = kind === 'plantilla' ? (v) => plantillaRow(v, (settings && settings.offices) || []) : kind === 'casual' ? casualRow : jocosRow;
  return parse(x.values).fields;
}
