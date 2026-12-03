// HR computations that the workbook did with formulas. Pure functions, used in the browser.
import { DEFAULT_SETTINGS } from './fields';

// ---------------- dates ----------------
export function todayISO() {
  const d = new Date();
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return p; // yyyy-mm-dd
}

// Accepts yyyy-mm-dd, m/d/yyyy, Excel serial numbers and Date objects. Returns yyyy-mm-dd or ''.
export function toISO(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' || /^\d{4,5}(\.\d+)?$/.test(String(v).trim())) {
    const n = Number(v);
    if (n > 1000 && n < 80000) {
      const ms = Math.round((n - 25569) * 86400000);
      return new Date(ms).toISOString().slice(0, 10);
    }
    return '';
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += y > 40 ? 1900 : 2000;
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  const d = new Date(s);
  return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}

function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}
export function fmtDate(iso) {
  if (!iso) return '';
  const { y, m, d } = parts(iso);
  return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function longDate(iso) {
  if (!iso) return '';
  const { y, m, d } = parts(iso);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
export function shortMonthDay(iso) {
  const { m, d } = parts(iso);
  return `${MONTHS[m - 1].slice(0, 3)} ${d}`;
}
export function addYears(iso, n) {
  const { y, m, d } = parts(iso);
  const dd = m === 2 && d === 29 && !isLeap(y + n) ? 28 : d;
  return `${y + n}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
export function addMonths(iso, n) {
  const { y, m, d } = parts(iso);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
export function addDays(iso, n) {
  const t = Date.UTC(...(() => { const { y, m, d } = parts(iso); return [y, m - 1, d]; })()) + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
export function yearsBetween(from, to) {
  if (!from || !to) return null;
  const a = parts(from), b = parts(to);
  let n = b.y - a.y;
  if (b.m < a.m || (b.m === a.m && b.d < a.d)) n--;
  return n;
}

// ---------------- names ----------------
const SUFFIX = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']);
const CREDS = new Set(['MPA', 'LPT', 'MD', 'RN', 'RSW', 'CPA', 'PHD', 'CHRA', 'LLB', 'CE', 'REA', 'RMT', 'RM', 'RPH', 'MN', 'DPA', 'MBA', 'DMD', 'ENP', 'LAGR', 'RAE', 'DR', 'ATTY', 'HON', 'ENGR', 'MAED', 'EDD']);

// SURNAME, FIRST MIDDLE — the middle name in full; the middle initial only when it is all that is known
export const fullMiddle = (m) => { const t = String(m || '').replace(/\s+/g, ' ').trim(); return t.replace(/\./g, '').length > 1 ? t : ''; };
export function formatName(last, first, middle, prevName = '') {
  const L = String(last || '').trim().toUpperCase(), F = String(first || '').trim().toUpperCase();
  if (!L) return prevName || '';
  const full = fullMiddle(middle).toUpperCase();
  const mi = full ? '' : (String(middle || '').replace(/\./g, '').trim().charAt(0) || splitName(prevName).middleInitial || '').toUpperCase();
  return `${L}, ${F}${full ? ` ${full}` : mi ? ` ${mi}.` : ''}`.replace(/\s+/g, ' ').trim();
}
// The name an employee record should carry, from its Last/First/Middle name fields
export function nameFromParts(e) {
  if (!e.cscLast || !e.cscFirst) return e.name;
  return formatName(e.cscLast, e.cscFirst, e.cscMiddle, e.name);
}
export function splitName(name = '') {
  const s = String(name).toUpperCase().trim();
  const idx = s.indexOf(',');
  if (idx < 0) return { last: s, first: '', middleInitial: '', ext: '' };
  const last = s.slice(0, idx).trim();
  let toks = s.slice(idx + 1).replace(/,/g, ' ').split(/\s+/).filter(Boolean);
  let ext = '';
  toks = toks.filter((t) => {
    const b = t.replace(/\./g, '');
    if (SUFFIX.has(b)) { ext = b === 'JR' || b === 'SR' ? b + '.' : b; return false; }
    return true;
  });
  let middleInitial = '';
  const lastTok = toks[toks.length - 1] || '';
  if (toks.length > 1 && /^[A-ZÑ]\.?$/.test(lastTok)) { middleInitial = lastTok.replace('.', ''); toks.pop(); }
  return { last, first: toks.join(' '), middleInitial, ext };
}

export function nameFormatOk(name = '') {
  return /^[^,]+,\s*\S/.test(name) && name === name.toUpperCase();
}

function stripAccents(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}
// Canonical token string for comparing names written in different orders/styles.
export function nameKey(name = '') {
  let s = stripAccents(String(name).toUpperCase()).replace(/[^A-Z\s,.-]/g, ' ');
  const toks = s.replace(/[,.]/g, ' ').replace(/-/g, ' ').split(/\s+/).filter(Boolean)
    .filter((t) => t.length > 1 && !SUFFIX.has(t) && !CREDS.has(t));
  return toks.sort().join(' ');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
export function similarity(a, b) {
  const x = nameKey(a), y = nameKey(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const tokenScore = 1 - levenshtein(x, y) / Math.max(x.length, y.length);
  // Same letters but split differently ("FREDIEBOY" vs "FREDIE BOY"): treat as a close match, never exact.
  const cx = x.replace(/ /g, '').split('').sort().join(''), cy = y.replace(/ /g, '').split('').sort().join('');
  const charScore = cx === cy ? 0.95 : 0;
  return Math.max(tokenScore, charScore);
}
function suffixOf(name) {
  const m = stripAccents(String(name).toUpperCase()).match(/\b(JR|SR|II|III|IV|V|VI|VII|VIII)\b/);
  return m ? m[1] : '';
}
// Best match for a free-text name among employees. Returns {emp, score}.
// The employees' name keys are worked out once per list (not once per comparison), and names that cannot
// beat the best score so far are skipped without the slow letter-by-letter comparison.
const nameIndexCache = new WeakMap();
function nameIndex(emps) {
  let idx = nameIndexCache.get(emps);
  if (!idx) {
    const byName = new Map();
    const byKey = new Map();
    const entries = emps.map((e) => {
      if (!byName.has(e.name)) byName.set(e.name, e);
      const key = nameKey(e.name);
      return { e, key, len: key.length, chars: key.replace(/ /g, '').split('').sort().join(''), rank: (isActive(e) ? 1 : 0), suf: suffixOf(e.name) };
    });
    // a name written with the full middle name is also known by its initial form (and the other way round)
    for (const e of emps) {
      const alt = [];
      if (e.cscLast && e.cscFirst) { alt.push(`${e.cscLast}, ${e.cscFirst}${e.cscMiddle ? ` ${String(e.cscMiddle).charAt(0)}.` : ''}`); if (fullMiddle(e.cscMiddle)) alt.push(`${e.cscLast}, ${e.cscFirst} ${e.cscMiddle}`); }
      for (const a of alt) { const key = nameKey(a); if (key && key !== nameKey(e.name)) entries.push({ e, key, len: key.length, chars: key.replace(/ /g, '').split('').sort().join(''), rank: (isActive(e) ? 1 : 0), suf: suffixOf(e.name) }); }
    }
    for (const en of entries) { if (!en.key) continue; if (!byKey.has(en.key)) byKey.set(en.key, []); byKey.get(en.key).push(en); }
    idx = { byName, byKey, entries };
    nameIndexCache.set(emps, idx);
  }
  return idx;
}
export function bestMatch(name, emps) {
  const { byName, byKey, entries } = nameIndex(emps);
  const exact = byName.get(String(name).trim().toUpperCase());
  if (exact) return { emp: exact, score: 1 };
  const x = nameKey(name);
  const lx = x.length;
  const cx = x.replace(/ /g, '').split('').sort().join('');
  const suf = suffixOf(name);
  const rank = (en) => (en.suf === suf ? 2 : 0) + en.rank;
  // Same name once tidied up (order, punctuation, initials, suffixes ignored): no need to compare with everyone
  const same = x && byKey.get(x);
  if (same) {
    let b = same[0];
    for (const en of same) if (rank(en) > rank(b)) b = en;
    return { emp: b.e, score: 1 };
  }
  let best = null, bestEn = null, score = 0;
  for (const en of entries) {
    if (!x || !en.key) continue;
    const charScore = en.chars === cx ? 0.95 : 0;
    const bound = en.key === x ? 1 : Math.max(1 - Math.abs(en.len - lx) / Math.max(en.len, lx), charScore);
    if (bound < score) continue;
    const s = en.key === x ? 1 : Math.max(1 - levenshtein(x, en.key) / Math.max(en.len, lx), charScore);
    if (s > score || (s === score && bestEn && s > 0 && rank(en) > rank(bestEn))) { score = s; best = en.e; bestEn = en; }
  }
  return { emp: best, score };
}

// ---------------- employee helpers ----------------
export const isActive = (e) => (e.status || 'Active') === 'Active';
export const isPermanent = (e) => e.employmentStatus === 'REGULAR - PERMANENT';
export const isCoterminous = (e) => e.employmentStatus === 'COTERMINOUS';
export const isJoCos = (e) => ['JOB ORDER', 'CONTRACT OF SERVICE', 'JOB ORDER/CONTRACT OF SERVICE'].includes(e.employmentStatus);
// JO or COS for the CSC list: from the Employment Status (Job Order → JO, Contract of Service → COS)
export const joOrCos = (e) => (e.employmentStatus === 'JOB ORDER' ? 'JO' : e.employmentStatus === 'CONTRACT OF SERVICE' || e.employmentStatus === 'JOB ORDER/CONTRACT OF SERVICE' ? 'COS' : e.workStatus || '');
export const isCasual = (e) => e.employmentStatus === 'CASUAL';
// Temporary appointees: Employment Status TEMPORARY, or Status of Appointment T
export const isTemporary = (e) => e.employmentStatus === 'TEMPORARY' || String(e.apptStatus || '').toUpperCase() === 'T';

export function settingsWithDefaults(s) {
  return { ...DEFAULT_SETTINGS, ...(s || {}), offices: (s && s.offices && s.offices.length ? s.offices : DEFAULT_SETTINGS.offices) };
}
export function officeName(code, settings) {
  if (!code) return '';
  const o = settingsWithDefaults(settings).offices.find((x) => x.code === code);
  return o ? o.name : code;
}

export function asOfDate(settings) {
  return (settings && settings.asOf) || todayISO();
}

const firstDay = (e) => [e.doe, e.doePerm].filter(Boolean).sort()[0] || '';
export function enrich(e, settings, asOf) {
  return {
    ...e,
    age: e.birthdate ? yearsBetween(e.birthdate, asOf) : null,
    // Years in the LGU: from the first day of work here, including JO/COS; Years in the Government: from the original appointment (Casual or Permanent)
    yearsLgu: firstDay(e) ? yearsBetween(firstDay(e), asOf) : null,
    yearsPerm: e.doePerm ? yearsBetween(e.doePerm, asOf) : null,
    officeFull: officeName(e.office, settings),
    stationFull: officeName(e.station, settings),
  };
}

export function money(v) {
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''));
  if (!v && v !== 0) return '';
  if (isNaN(n)) return String(v);
  return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function num(v) {
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''));
  return isNaN(n) ? 0 : n;
}

export function adjectival(r) {
  const n = Number(r);
  if (!r && r !== 0) return '';
  if (n >= 5) return 'Outstanding (O)';
  if (n >= 4) return 'Very Satisfactory (VS)';
  if (n >= 3) return 'Satisfactory (S)';
  if (n >= 2) return 'Unsatisfactory (US)';
  if (n >= 1) return 'Poor (P)';
  return '';
}

// ---------------- alerts ----------------
function nextMultiple(basis, every, asOf, startAt = every) {
  let k = startAt;
  let d = addYears(basis, k);
  while (d <= asOf) { k += every; d = addYears(basis, k); }
  return { date: d, years: k };
}

// Step increments: every 3 years counted from the later of the Date of Last Promotion/Appointment and the
// Date of Original Appointment. The first date of employment (which can include casual or JO/COS
// service) is never used.
export function stepBasis(e) {
  const dates = [e.lastPromotion, e.doePerm].filter(Boolean).sort();
  if (!dates.length) return null;
  const date = dates[dates.length - 1];
  const label = date === e.lastPromotion && date !== e.doePerm ? `Last promotion/appointment ${fmtDate(date)}` : `Permanent appointment ${fmtDate(date)}`;
  return { date, label };
}
export function stepIncrements(emps, asOf, days = 90) {
  const end = addDays(asOf, days);
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !(isPermanent(e) || isCoterminous(e))) continue;
    if (Number(e.step) >= 8) continue;
    const b = stepBasis(e);
    if (!b) continue;
    const { date } = nextMultiple(b.date, 3, asOf);
    if (date <= end) out.push({ emp: e, basisLabel: b.label, due: date });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
export function nextStepIncrement(e, asOf) {
  if (!(isPermanent(e) || isCoterminous(e)) || !isActive(e)) return null;
  if (Number(e.step) >= 8) return 'Already at step 8';
  const b = stepBasis(e);
  if (!b) return 'Cannot be computed — encode the Date of Last Promotion/Appointment or the Date of Original Appointment';
  return `${longDate(nextMultiple(b.date, 3, asOf).date)} (counted from the ${b.label.charAt(0).toLowerCase() + b.label.slice(1)})`;
}
// Active Regular/Permanent and Coterminous employees whose step increment cannot be computed
export function stepIncrementsMissingBasis(emps) {
  return emps.filter((e) => isActive(e) && (isPermanent(e) || isCoterminous(e)) && Number(e.step) < 8 && !stepBasis(e));
}

export function loyaltyAwards(emps, asOf, months = 12) {
  const end = addDays(asOf, Math.round(months * 30.44));
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !(isPermanent(e) || isCoterminous(e)) || !e.doe) continue;
    const yrs = yearsBetween(e.doe, asOf);
    let k = yrs < 10 ? 10 : 10 + Math.ceil((yrs + 1 - 10) / 5) * 5;
    let d = addYears(e.doe, k);
    while (d <= asOf) { k += 5; d = addYears(e.doe, k); }
    if (d <= end) out.push({ emp: e, due: d, milestone: `${k} years on ${longDate(d).replace(/^(\w{3})\w*/, '$1')}` });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
export function nextLoyalty(e, asOf) {
  if (!(isPermanent(e) || isCoterminous(e)) || !isActive(e) || !e.doe) return null;
  const yrs = yearsBetween(e.doe, asOf);
  let k = yrs < 10 ? 10 : 10 + Math.ceil((yrs + 1 - 10) / 5) * 5;
  let d = addYears(e.doe, k);
  while (d <= asOf) { k += 5; d = addYears(e.doe, k); }
  return `${k} years on ${longDate(d)}`;
}

// ---------- temporary appointments ----------
// A temporary appointment is good for one year. The appointee's eligibility papers should be processed
// starting 3 months before it ends.
export function tempAppointmentStart(e) { return e.tempApptDate || e.lastPromotion || e.doe || ''; }
export function temporaryAppointments(emps, asOf, leadDays = 30) {
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !isTemporary(e)) continue;
    const start = tempAppointmentStart(e);
    if (!start) { out.push({ emp: e, start: '', expiry: '', processBy: '', state: 'No appointment date', order: 0 }); continue; }
    const expiry = addDays(addYears(start, 1), -1);
    const processBy = addMonths(expiry, -3);
    let state = null, order = 9;
    if (expiry < asOf) { state = 'Appointment has expired'; order = 1; }
    else if (processBy <= asOf) { state = 'Process the eligibility now'; order = 2; }
    else if (processBy <= addDays(asOf, leadDays)) { state = `Start processing on ${fmtDate(processBy)}`; order = 3; }
    out.push({ emp: e, start, expiry, processBy, state: state || 'On track', order, due: expiry, daysLeft: Math.round((Date.parse(expiry) - Date.parse(asOf)) / 86400000) });
  }
  return out.sort((a, b) => a.order - b.order || String(a.expiry).localeCompare(String(b.expiry)));
}
export const temporaryAlerts = (emps, asOf) => temporaryAppointments(emps, asOf).filter((x) => x.order <= 3);

// ---------- budget preparation (next year's step increments and loyalty awards) ----------
export function budgetStepIncrements(emps, year) {
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !(isPermanent(e) || isCoterminous(e))) continue;
    const step = Number(e.step) || 0;
    if (step >= 8) continue;
    const b = stepBasis(e);
    if (!b) continue;
    for (let k = 3; k <= 60; k += 3) {
      const d = addYears(b.date, k);
      if (d > to) break;
      if (d >= from) {
        out.push({ emp: e, due: d, basisLabel: b.label, fromStep: step || '', toStep: step ? Math.min(8, step + 1) : '' });
        break;
      }
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.emp.name.localeCompare(b.emp.name));
}
export function budgetLoyaltyAwards(emps, year) {
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !(isPermanent(e) || isCoterminous(e)) || !e.doe) continue;
    const n = year - Number(e.doe.slice(0, 4));
    if (n < 10 || (n - 10) % 5 !== 0) continue;
    const yearsCovered = n === 10 ? 10 : 5;
    out.push({ emp: e, due: addYears(e.doe, n), milestone: n, yearsCovered });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.emp.name.localeCompare(b.emp.name));
}

export function retirements(emps, asOf, months = 12) {
  const end = addDays(asOf, Math.round(months * 30.44));
  const out = [];
  for (const e of emps) {
    if (!isActive(e) || !(isPermanent(e) || isCoterminous(e)) || !e.birthdate) continue;
    const age = yearsBetween(e.birthdate, asOf);
    if (age >= 65) { out.push({ emp: e, due: e.birthdate, event: `Already ${age} (compulsory retirement age)` }); continue; }
    for (const a of [60, 65]) {
      const d = addYears(e.birthdate, a);
      if (d > asOf && d <= end) out.push({ emp: e, due: d, event: `Turns ${a} on ${longDate(d).replace(/^(\w{3})\w*/, '$1')}` });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
export function retirementDates(e) {
  if (!(isPermanent(e) || isCoterminous(e)) || !e.birthdate) return null;
  return `Optional (60): ${longDate(addYears(e.birthdate, 60))} · Compulsory (65): ${longDate(addYears(e.birthdate, 65))}`;
}

// Contract periods: JO/COS and Honorarium run January–June, July–September and October–December;
// Casual appointments run January–June and July–December
export const CONTRACT_PERIODS = [[1, 6], [7, 9], [10, 12]];
export const CASUAL_PERIODS = [[1, 6], [7, 12]];
const lastDay = (y, m) => `${y}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
export function contractPeriod(iso, periods = CONTRACT_PERIODS) {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7));
  const [a, b] = periods.find(([s, e]) => m >= s && m <= e);
  return { start: `${y}-${String(a).padStart(2, '0')}-01`, end: lastDay(y, b) };
}
export const nextContractPeriod = (iso, periods = CONTRACT_PERIODS) => contractPeriod(addDays(contractPeriod(iso, periods).end, 1), periods);
export const isContractual = (e) => isJoCos(e) || e.employmentStatus === 'HONORARIUM';
// Renewal reminder: from 1 month before the current contract period ends, list every active JO/COS and Honorarium
// worker whose contract would need to be made for the next period.
export function contractRenewals(emps, asOf, kind = 'jocos') {
  const periods = kind === 'casual' ? CASUAL_PERIODS : CONTRACT_PERIODS;
  const cur = contractPeriod(asOf, periods);
  const remindFrom = addMonths(cur.end, -1);
  const next = nextContractPeriod(asOf, periods);
  const people = emps.filter((e) => isActive(e) && (kind === 'casual' ? isCasual(e) : isContractual(e))).sort((a, b) => String(a.office || '').localeCompare(String(b.office || '')) || a.name.localeCompare(b.name));
  const nextRemind = addMonths(next.end, -1);
  return { kind, current: cur, next, remindFrom, active: asOf >= remindFrom, daysLeft: Math.round((Date.parse(cur.end) - Date.parse(asOf)) / 86400000), people, nextRemind: asOf >= remindFrom ? nextRemind : remindFrom };
}
export function contractsEnding(emps, asOf, days = 30) {
  const end = addDays(asOf, days);
  return emps.filter((e) => isActive(e) && !isContractual(e) && !isCasual(e) && e.contractEnd && e.contractEnd >= asOf && e.contractEnd <= end)
    .map((e) => ({ emp: e, due: e.contractEnd })).sort((a, b) => a.due.localeCompare(b.due));
}

export function birthdaysThisMonth(emps, asOf) {
  const m = asOf.slice(5, 7);
  const y = Number(asOf.slice(0, 4));
  return emps.filter((e) => isActive(e) && e.birthdate && e.birthdate.slice(5, 7) === m)
    .map((e) => ({ emp: e, day: e.birthdate.slice(5), turning: y - Number(e.birthdate.slice(0, 4)) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function preRetirement(emps, asOf) {
  return emps.filter((e) => isActive(e) && (isPermanent(e) || isCasual(e)) && e.birthdate && yearsBetween(e.birthdate, asOf) >= 60)
    .map((e) => ({ emp: e, age: yearsBetween(e.birthdate, asOf) }))
    .sort((a, b) => a.emp.birthdate.localeCompare(b.emp.birthdate));
}

// ---------------- plantilla matching ----------------
// Matches each plantilla item to an employee record and lists what to check.
// item.linkedEmpId: employee picked by hand (treated as the correct match).
// item.reviewedChecks: remarks the HRMO marked as checked; they stay hidden until the remark itself changes.
export const NO_APPROP_RE = /^NO\s*APP?RO?P?R?I?A?T?I?O?N|^NO\s*APPROP|^UNFUNDED/i;
export const isNoAppropriation = (it) => it.type === 'Unfunded' || NO_APPROP_RE.test(String(it.incumbent || '').trim());
export function matchPlantilla(items, emps) {
  const used = new Map();
  const byId = new Map(emps.map((e) => [e.id, e]));
  return items.map((it) => {
    const inc = String(it.incumbent || '').trim();
    // "NO APPROPRIATION" (also misspelled, e.g. NO APPRORIATION) or an Unfunded item means unfunded, not a name
    const noApprop = isNoAppropriation(it);
    const vacantInFile = !inc || /^VACANT/i.test(inc) || noApprop;
    if (vacantInFile) return { ...it, empId: '', match: '', checks: [], doneChecks: [], effectiveStatus: noApprop ? 'No appropriation' : 'Vacant' };
    let emp, score, match;
    const link = it.occupantId || it.linkedEmpId; // occupant recorded by the system (appointment) or linked by hand
    if (link && byId.has(link)) {
      emp = byId.get(link); score = 1; match = 'Linked';
    } else {
      ({ emp, score } = bestMatch(inc, emps));
      // try "SURNAME, FIRST" conversion for "FIRST M. SURNAME, CREDS"
      const alt = bestMatch(inc.split(',')[0], emps);
      if (alt.score > score) ({ emp, score } = alt);
      match = score >= 0.97 ? 'Exact' : score >= 0.8 ? 'Close match – please check' : 'Not found in records';
    }
    const all = [];
    if (score < 0.8) emp = null;
    if (emp) {
      if (score < 0.97) all.push('Name spelled differently in records');
      if (it.type === 'Casual' && emp.employmentStatus !== 'CASUAL') all.push(`Records say ${emp.employmentStatus || '(no employment status)'}`);
      if (it.type === 'Permanent' && !['REGULAR - PERMANENT', 'ELECTIVE', 'COTERMINOUS'].includes(emp.employmentStatus)) all.push(`Records say ${emp.employmentStatus || '(no employment status)'}`);
      // The record's SG may match either year of the plantilla (current year or the next budget year)
      const sgs = [it.sg26, it.sg27].map((x) => String(x || '').trim()).filter(Boolean);
      const recSg = String(emp.sg || '').trim();
      if (sgs.length && !sgs.includes(recSg)) {
        const years = [it.sg26 && `${it.sg26} (CY 2026)`, it.sg27 && it.sg27 !== it.sg26 && `${it.sg27} (CY 2027)`].filter(Boolean).join(' / ');
        all.push(`SG ${recSg || '(blank)'} in records vs ${years} in plantilla`);
      }
      const itemNo = it.itemNew || it.itemOld;
      if (it.type === 'Permanent' && emp.itemNo && itemNo && String(emp.itemNo).trim() !== String(it.itemOld).trim() && String(emp.itemNo).trim() !== String(it.itemNew).trim()) all.push(`Item ${emp.itemNo} in records vs ${itemNo} in plantilla`);
      if (used.has(emp.id)) all.push(`Same employee matched to another item (${used.get(emp.id)})`);
      used.set(emp.id, `item ${itemNo || '?'}`);
    } else {
      all.push('Incumbent not found in Employee Records');
    }
    let effectiveStatus = 'Filled';
    if (emp && !isActive(emp)) {
      effectiveStatus = 'Vacant';
      all.push(`Incumbent ${emp.status} on ${fmtDate(emp.separationDate)} – item now counted as VACANT (update the plantilla file)`);
    }
    const reviewed = Array.isArray(it.reviewedChecks) ? it.reviewedChecks : [];
    const checks = all.filter((c) => !reviewed.includes(c));
    const doneChecks = all.filter((c) => reviewed.includes(c));
    return { ...it, empId: emp ? emp.id : '', empName: emp ? emp.name : '', empPosition: emp ? emp.position : '', empStatus: emp ? emp.employmentStatus : '', empEmpStatus: emp ? (emp.status || 'Active') : '', match, checks, doneChecks, effectiveStatus };
  });
}

export function plantillaSummary(matched) {
  const sum = (type) => {
    const rows = matched.filter((r) => r.type === type);
    return { total: rows.length, filled: rows.filter((r) => r.effectiveStatus === 'Filled').length, vacant: rows.filter((r) => r.effectiveStatus === 'Vacant').length };
  };
  return { permanent: sum('Permanent'), casual: sum('Casual'), unfunded: matched.filter((r) => r.type === 'Unfunded').length, toCheck: matched.filter((r) => r.type !== 'Unfunded' && r.checks.length).length };
}

// ---------------- CSC / IGHR ----------------
export function estimateCsLevel(elig = '') {
  const s = String(elig).toUpperCase();
  if (!s || s === 'NONE' || s === 'N/A') return 'No eligibility';
  if (/RA ?1080|CS ?PROF|CSE ?PROF|PROFESSIONAL|LAWYER|PHYSICIAN/.test(s) && !/SUB/.test(s)) return '2nd level';
  return '1st level';
}
const APPT_FROM_STATUS = { 'REGULAR - PERMANENT': 'P', TEMPORARY: 'T', COTERMINOUS: 'CT', ELECTIVE: 'E', CASUAL: 'CASUAL' };

function educFromDegrees(e) {
  const d = (e.doctor || '').toUpperCase();
  const m = (e.master || '').toUpperCase();
  const b = (e.bachelor || '').toUpperCase();
  const real = (x) => x && !['N/A', 'NONE', '-'].includes(x.trim());
  if (real(d)) return /LAWS|JURIS|MEDICINE/.test(d) ? 'Post-baccalaureate Professional Degree (e.g., MD, JD, LL.B.)' : 'Doctoral Degree (e.g., PhD, EdD)';
  if (real(m)) return 'Master’s Degree';
  if (real(b)) return 'College Graduate / Bachelor’s Degree';
  return '';
}

export function cscNames(e) {
  const sp = splitName(e.name);
  return {
    last: e.cscLast || sp.last,
    first: e.cscFirst || [sp.first, sp.ext].filter(Boolean).join(' '),
    middle: e.cscMiddle || '',
  };
}

export const IGHR_HEADERS = {
  plantilla: ['ORGANIZATIONAL UNIT (1)', 'ITEM NUMBER (2)', 'POSITION TITLE (3)', 'SALARY GRADE (4)', 'PAY GRADE (5)', 'JOB GRADE (6)', 'AUTHORIZED ANNUAL SALARY(7)', 'ACTUAL ANNUAL SALARY (8)', 'STEP (9)', 'AREA CODE (10)', 'AREA TYPE (11)', 'LEVEL (12)', 'LAST NAME (13)', 'FIRST NAME (14)', 'MIDDLE NAME (15)', 'SEX (16)', 'DATE OF BIRTH (17)', 'AGE (18)', 'TIN (19)', 'DATE OF ORIGINAL APPOINTMENT (20)', 'DATE OF LAST PROMOTION/APPOINTMENT (21)', 'STATUS (22)', 'ELIGIBILITY/IES(23)', 'COMMENT/ANNOTATION (24)', 'PWD (Y) (25)', 'INDIGENOUS PEOPLE (Y) (26)', 'SOLO PARENT (ID_NUMBER) (27)', 'ABOLISHED (28)', 'DISSOLVED (29)', 'GSIS BP NUMBER (30)', 'POSITION CLASSIFICATION  (31)', 'HIGHEST EDUCATIONAL LEVEL OR DEGREE COMPLETED AS OF THE DATE OF ISSUANCE OF FIRST OR ORIGINAL APPOINTMENT (32)', 'LATEST PREVIOUS ENGAGEMENT AS JOCOSC6 OR OTHER NON-PERMANENT WORKER (33)', 'AVAILED OF CAREER SERVICE ELIGIBILITY FOR LATEST APPOINTMENT ISSUED (34)', 'OTHERS, PLS SPECIFY (35)'],
  casual: ['NO. (1)', 'SURNAME (2)', 'FIRST NAME/ EXTENSION NAME (3)', 'MIDDLE NAME (4)', 'DATE OF BIRTH YYYY-MM-DD (5)', 'AGE (6)', 'SEX (7)', 'Level of CS Eligibility (8)', 'Type of Eligibility (9)', 'WORK STATUS (10)', 'No. of Years of Service as Casual/Contractual personnel (11)', 'NATURE OF WORK (12)', 'NATURE OF WORK - specify (13)', 'PWD (Y) (14)', 'INDIGENOUS PEOPLE (Y) (15)', 'SOLO PARENT (ID_NUMBER) (16)', 'HIGHEST EDUCATIONAL LEVEL OR DEGREE COMPLETED AS OF FIRST OR ORIGINAL APPOINTMENT / PLANTILLA OF CASUAL (17)'],
  jocos: ['NO. (1)', 'SURNAME (2)', 'FIRST NAME/ EXTENSION NAME (3)', 'MIDDLE NAME (4)', 'DATE OF BIRTH YYYY-MM-DD (5)', 'AGE (6)', 'SEX (7)', 'Level of Eligibility (8)', 'Type of Eligibility (9)', 'WORK STATUS (10)', 'No. of Years of Service as JO/COS personnel (11)', 'YEAR OF ORIGINAL HIRING AS JO/COS (12)', 'NATURE OF WORK (13)', 'NATURE OF WORK - specify (14)', 'PWD (Y) (15)', 'INDIGENOUS PEOPLE (Y) (16)', 'SOLO PARENT (ID_NUMBER) (17)', 'HIGHEST EDUCATIONAL LEVEL OR DEGREE COMPLETED AS OF THE SIGNING DATE OF THE LATEST CONTRACT (18)'],
};

// What goes into the CSC file for one employee (computed defaults filled in), plus what is missing.
export function ighrRow(e, settings, asOf) {
  const s = settingsWithDefaults(settings);
  const n = cscNames(e);
  const age = e.birthdate ? yearsBetween(e.birthdate, asOf) : '';
  const educ = e.cscEducLevel || educFromDegrees(e);
  const missing = [];
  const need = (cond, label) => { if (!cond) missing.push(label); };
  if (['REGULAR - PERMANENT', 'TEMPORARY', 'ELECTIVE', 'COTERMINOUS'].includes(e.employmentStatus)) {
    const sgN = Number(e.sg);
    const posClass = e.posClass || (sgN ? (sgN >= 11 ? '2' : '1') : '');
    const values = [officeName(e.office, s), e.itemNo || '', e.position || '', e.sg || '', 'N/A', 'N/A', money(e.authSalary), money(e.actualSalary), e.step || '', s.areaCode, s.areaType, e.posLevel || '', n.last, n.first, n.middle, e.sex || '', e.birthdate || '', age, e.tin || '', e.doePerm || e.doe || '', e.lastPromotion || '', e.apptStatus || APPT_FROM_STATUS[e.employmentStatus] || '', e.eligibility || '', '', e.pwd || '', e.ip || '', e.soloParent || '', e.abolished || '', e.dissolved || '', e.gsis || '', posClass, educ, e.jocosc6 || '', e.csEligUsed || '', e.csEligOther || ''];
    need(e.itemNo, 'Item no.'); need(e.posLevel, 'Level'); need(n.middle, 'Middle name'); need(e.sex, 'Sex'); need(e.birthdate, 'Birthdate');
    need(e.step, 'Step'); need(e.authSalary, 'Authorized salary'); need(e.actualSalary, 'Actual salary'); need(educ, 'Educational level');
    need(e.jocosc6, 'JOCOSC6'); need(e.csEligUsed, 'CS eligibility for latest appt.');
    return { list: 'plantilla', values, missing };
  }
  const level = e.csLevel || estimateCsLevel(e.eligibility);
  if (isCasual(e)) {
    const yrs = e.doe ? yearsBetween(e.doe, asOf) : e.yearsCasual || '';
    const values = [null, n.last, n.first, n.middle, e.birthdate || '', age, e.sex || '', level, e.eligibility || 'NONE', 'Casual', yrs, e.natureOfWork || '', e.position || e.natureOfWorkSpecify || '', e.pwd || '', e.ip || '', e.soloParent || '', educ];
    need(n.middle, 'Middle name'); need(e.sex, 'Sex'); need(e.natureOfWork, 'Nature of work'); need(educ, 'Educational level');
    return { list: 'casual', values, missing };
  }
  if (isJoCos(e) || e.employmentStatus === 'HONORARIUM') {
    const yrs = e.doe ? yearsBetween(e.doe, asOf) : e.yearsCasual || '';
    const yr = e.doe ? e.doe.slice(0, 4) : e.yearFirstJo || '';
    const values = [null, n.last, n.first, n.middle, e.birthdate || '', age, e.sex || '', level, e.eligibility || 'NONE', joOrCos(e), yrs, yr, e.natureOfWork || '', e.position || e.natureOfWorkSpecify || '', e.pwd || '', e.ip || '', e.soloParent || '', educ];
    need(n.middle, 'Middle name'); need(e.sex, 'Sex'); need(e.natureOfWork, 'Nature of work'); need(educ, 'Educational level');
    return { list: 'jocos', values, missing };
  }
  return { list: null, values: [], missing: [] };
}

export function ighrLists(emps, settings, asOf) {
  const out = { plantilla: [], casual: [], jocos: [] };
  const sorted = [...emps].filter(isActive).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of sorted) {
    const r = ighrRow(e, settings, asOf);
    if (!r.list) continue;
    out[r.list].push({ emp: e, values: r.values, missing: r.missing });
  }
  out.plantilla.sort((a, b) => String(a.values[0]).localeCompare(String(b.values[0])) || a.emp.name.localeCompare(b.emp.name));
  for (const k of ['casual', 'jocos']) out[k].forEach((r, i) => { r.values[0] = i + 1; });
  return out;
}

// ---------------- data checks ----------------
const APPOINTED = ['REGULAR - PERMANENT', 'CASUAL', 'TEMPORARY', 'COTERMINOUS', 'ELECTIVE'];
export function dataChecks(emps, plantillaMatched = []) {
  const active = emps.filter(isActive);
  const names = new Map();
  for (const e of active) { const k = nameKey(e.name); names.set(k, (names.get(k) || 0) + 1); }
  const inPlantilla = new Set(plantillaMatched.filter((p) => p.empId).map((p) => p.empId));
  const checks = [
    ['No sex encoded', (e) => !e.sex],
    ['No birthdate', (e) => !e.birthdate],
    ['No date of employment (JO/COS)', (e) => (isJoCos(e) || e.employmentStatus === 'HONORARIUM') && !e.doe],
    ['No date of original appointment', (e) => APPOINTED.includes(e.employmentStatus) && !e.doePerm],
    ['No date of last promotion/appointment', (e) => APPOINTED.includes(e.employmentStatus) && !e.lastPromotion],
    ['Name not in SURNAME, FIRST NAME format', (e) => !nameFormatOk(e.name)],
    ['No office', (e) => !e.office],
    ['Possible duplicate name', (e) => names.get(nameKey(e.name)) > 1],
    ['No plantilla item number', (e) => isPermanent(e) && !e.itemNo],
    ['Position title differs from the plantilla item', (e) => { const r = plantillaMatched.find((p) => p.empId === e.id && p.effectiveStatus === 'Filled'); return !!(r && r.position && (isPermanent(e) || isCasual(e)) && String(r.position).replace(/\s+/g, ' ').trim().toUpperCase() !== String(e.position || '').replace(/\s+/g, ' ').trim().toUpperCase()); }],
    ['Not found in the Plantilla of Personnel', (e) => isPermanent(e) && plantillaMatched.length > 0 && !inPlantilla.has(e.id)],
    ['No date of last promotion / permanent appointment (step increment cannot be computed)', (e) => (isPermanent(e) || isCoterminous(e)) && !e.lastPromotion && !e.doePerm],
  ];
  const counts = checks.map(([label]) => ({ label, count: 0 }));
  const rows = [];
  for (const e of active) {
    const issues = [];
    checks.forEach(([label, fn], i) => { if (fn(e)) { issues.push(label); counts[i].count++; } });
    if (issues.length) rows.push({ emp: e, issues });
  }
  rows.sort((a, b) => a.emp.name.localeCompare(b.emp.name));
  return { counts, rows };
}

// ---------------- grouping ----------------
export function countBy(rows, fn, order) {
  const m = new Map();
  for (const r of rows) { const k = fn(r) ?? '(blank)'; m.set(k, (m.get(k) || 0) + 1); }
  let arr = [...m.entries()].map(([label, count]) => ({ label, count }));
  if (order) arr.sort((a, b) => (order.indexOf(a.label) + 1 || 999) - (order.indexOf(b.label) + 1 || 999));
  else arr.sort((a, b) => b.count - a.count || String(a.label).localeCompare(String(b.label)));
  return arr;
}
export function ageGroup(age) {
  if (age === null || age === undefined || age === '') return 'No birthdate encoded';
  if (age < 30) return 'Below 30';
  if (age < 40) return '30 to 39';
  if (age < 50) return '40 to 49';
  if (age < 60) return '50 to 59';
  if (age < 65) return '60 to 64 (optional retirement age)';
  return '65 and above (compulsory retirement age)';
}
export const AGE_GROUPS = ['Below 30', '30 to 39', '40 to 49', '50 to 59', '60 to 64 (optional retirement age)', '65 and above (compulsory retirement age)', 'No birthdate encoded'];
export function yearsGroup(y) {
  if (y === null || y === undefined || y === '') return 'No hire date encoded';
  if (y < 5) return 'Below 5 years';
  if (y < 10) return '5 to 9 years';
  if (y < 20) return '10 to 19 years';
  if (y < 30) return '20 to 29 years';
  return '30 years and above';
}
export const YEARS_GROUPS = ['Below 5 years', '5 to 9 years', '10 to 19 years', '20 to 29 years', '30 years and above', 'No hire date encoded'];
export const REASONS = ['Resigned', 'Transferred Out', 'Retired', 'Separated by Death', 'Dismissed', 'End of Contract'];
