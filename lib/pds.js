// Reads the CSC Personal Data Sheet (CS Form No. 212, Excel version: sheets C1–C4).
const hr_full = (m) => { const t = String(m).trim().toUpperCase(); return t.replace(/\./g, '').length > 1 ? t : `${t.charAt(0)}.`; };
// Fields are found by their printed labels, not by fixed cells, so the 2017 and 2025 revisions
// and slightly shifted copies all work.
import { parseSrDate } from './servicerecord';

let XLSX = null;
const N = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const U = (v) => N(v).toUpperCase();
const EMPTY = /^(N\/?A|NONE|-+|—|NOT APPLICABLE|\.)$/i;
const clean = (v) => { const s = N(v); return EMPTY.test(s) ? '' : s; };
const CHECKED = /[☑☒✔✓■●◼▣xX√]/;

// Every printed label on the form; a value is the text next to a label, up to the next label.
const LABEL = new RegExp([
  '^\\d{1,2}\\.\\s', 'SURNAME$', '^FIRST NAME', '^MIDDLE NAME', 'NAME EXTENSION', 'DATE OF BIRTH', 'PLACE OF BIRTH', '^SEX', 'CIVIL STATUS',
  'HEIGHT', 'WEIGHT', 'BLOOD TYPE', 'GSIS', 'UMID', 'PAG-?IBIG', 'PHILHEALTH', '^SSS', 'PHILSYS', '^TIN', 'AGENCY EMPLOYEE', 'CITIZENSHIP',
  'RESIDENTIAL ADDRESS', 'PERMANENT ADDRESS', 'TELEPHONE', 'MOBILE', 'E-?MAIL', 'ZIP CODE', 'HOUSE/?BLOCK', '^STREET$', 'SUBDIVISION', '^BARANGAY$',
  'CITY/?MUNICIPALITY', '^PROVINCE$', 'MM/DD/YYYY', '^\\(', 'FILIPINO', 'DUAL CITIZENSHIP', 'BY BIRTH', 'BY NATURALIZATION', 'PLEASE INDICATE',
].join('|'), 'i');
const isLabel = (v) => LABEL.test(N(v));

function grids(wb) {
  return wb.SheetNames.map((n) => ({ name: n, g: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }) }));
}
function find(sheets, re, from = null) {
  for (const s of sheets) {
    if (from && s.name !== from.sheet) continue;
    for (let r = from ? from.r : 0; r < s.g.length; r++) for (let c = 0; c < s.g[r].length; c++) if (re.test(N(s.g[r][c]))) return { sheet: s.name, g: s.g, r, c };
  }
  return null;
}
// Text to the right of a label on the same row (stops at the next label)
function rightOf(hit) {
  if (!hit) return '';
  const row = hit.g[hit.r] || [];
  for (let c = hit.c + 1; c < row.length; c++) {
    const v = row[c];
    if (v === '' || v == null) continue;
    if (v instanceof Date || typeof v === 'number') return v;
    if (isLabel(v)) return '';
    return v;
  }
  return '';
}
const field = (sheets, re) => rightOf(find(sheets, re));

// Ticked choice among options printed next to a label (checkbox symbols or the chosen word alone)
function choice(sheets, labelRe, options, rowsDown = 3) {
  const hit = find(sheets, labelRe);
  if (!hit) return '';
  const cells = [];
  for (let r = hit.r; r <= hit.r + rowsDown && r < hit.g.length; r++) for (let c = hit.c + 1; c < (hit.g[r] || []).length; c++) cells.push(N(hit.g[r][c]));
  for (const o of options) {
    const re = new RegExp(`\\b${o.re}\\b`, 'i');
    if (cells.some((t) => re.test(t) && CHECKED.test(t.replace(re, '')))) return o.value; // "☑ Male"
  }
  // a dropdown cell holds just the chosen word; if every option is printed (unticked boxes), it is unknown
  const plain = cells.filter((t) => t && !isLabel(t));
  const shown = options.filter((o) => plain.some((t) => new RegExp(`^${o.re}$`, 'i').test(t)));
  if (shown.length === 1) return shown[0].value;
  // a lone mark in the cell just before an option ("X" | "Male")
  for (let r = hit.r; r <= hit.r + rowsDown && r < hit.g.length; r++) {
    const row = hit.g[r] || [];
    for (let c = hit.c + 1; c < row.length - 1; c++) {
      if (/^[xX☑☒✔✓■●√]$/.test(N(row[c]))) for (const o of options) if (new RegExp(`\\b${o.re}\\b`, 'i').test(N(row[c + 1]))) return o.value;
    }
  }
  return '';
}

// An address block: the filled cells between the label and the next numbered label, without the small sub-labels
function address(sheets, labelRe, stopRe) {
  const hit = find(sheets, labelRe);
  if (!hit) return '';
  const stop = find(sheets, stopRe, { sheet: hit.sheet, r: hit.r + 1 });
  const end = stop ? stop.r : hit.r + 6;
  const parts = [];
  for (let r = hit.r; r < end; r++) {
    const row = hit.g[r] || [];
    for (let c = hit.c + 1; c < row.length; c++) {
      const v = clean(row[c]);
      if (!v || isLabel(v) || /^\d{4}$/.test(v)) continue;
      if (!parts.includes(v)) parts.push(v);
    }
  }
  return parts.join(', ');
}

// A table on the form: header row found by headRe; columns found by their header text in the 3 header rows
function table(sheets, headRe, cols, stopRe, keyCols) {
  const hit = (Array.isArray(headRe) ? headRe : [headRe]).reduce((h, re) => h || find(sheets, re), null);
  if (!hit) return [];
  const g = hit.g;
  let h0 = hit.r;
  const colOf = {};
  for (const [k, re, nth = 0] of cols) {
    let seen = 0;
    outer: for (let r = h0; r <= h0 + 2 && r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (re.test(N(g[r][c]))) { if (seen++ === nth) { colOf[k] = c; break outer; } }
  }
  // "From" / "To" sit under a period/inclusive-dates heading
  // the header ends at the row with the "From / To" sub-headings, if there is one
  let last = h0;
  for (let r = h0; r <= h0 + 2 && r < g.length; r++) if (g[r].some((v) => /^(FROM|TO)$/i.test(N(v)))) last = Math.max(last, r);
  const out = [];
  for (let r = last + 1; r < g.length; r++) {
    const row = g[r] || [];
    const joined = U(row.join(' '));
    if (stopRe.test(joined)) break;
    const o = {};
    for (const k of Object.keys(colOf)) o[k] = row[colOf[k]];
    if (keyCols.every((k) => !clean(o[k] instanceof Date ? 'd' : o[k]))) continue;
    out.push(o);
  }
  return out;
}

export async function parsePdsFile(file) {
  if (!XLSX) XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const sheets = grids(wb);
  if (!find(sheets, /SURNAME$/i)) throw new Error('This file does not look like a Personal Data Sheet (no “SURNAME” label found). Use the Excel PDS (CS Form No. 212).');

  const surname = clean(field(sheets, /^(2\.\s*)?SURNAME$/i));
  const first = clean(field(sheets, /^FIRST NAME$/i));
  const ext = clean(field(sheets, /NAME EXTENSION/i));
  const middle = clean(field(sheets, /^MIDDLE NAME$/i));
  const dob = parseSrDate(field(sheets, /DATE OF BIRTH/i)).iso;
  const p = {
    surname, first, ext, middle, birthdate: dob,
    placeOfBirth: clean(field(sheets, /PLACE OF BIRTH/i)),
    sex: choice(sheets, /^(5\.\s*)?SEX/i, [{ re: 'Male', value: 'Male' }, { re: 'Female', value: 'Female' }], 1),
    civilStatus: choice(sheets, /CIVIL STATUS/i, [{ re: 'Single', value: 'Single' }, { re: 'Married', value: 'Married' }, { re: 'Widowed', value: 'Widowed' }, { re: 'Separated', value: 'Separated' }, { re: 'Annulled', value: 'Annulled' }, { re: 'Solo Parent', value: 'Solo Parent' }], 3),
    gsis: clean(field(sheets, /GSIS|UMID/i)),
    pagibig: clean(field(sheets, /PAG-?IBIG/i)),
    philhealth: clean(field(sheets, /PHILHEALTH/i)),
    sss: clean(field(sheets, /^(\d+\.\s*)?SSS/i)),
    tin: clean(field(sheets, /^(\d+\.\s*)?TIN/i)),
    agencyNo: clean(field(sheets, /AGENCY EMPLOYEE/i)),
    address: address(sheets, /RESIDENTIAL ADDRESS/i, /PERMANENT ADDRESS/i),
    mobile: clean(field(sheets, /MOBILE/i)),
    telephone: clean(field(sheets, /TELEPHONE/i)),
    email: clean(field(sheets, /E-?MAIL/i)),
  };

  // III. Educational background
  const edu = table(sheets, /NAME OF SCHOOL/i, [
    ['level', /^(\d+\.\s*)?LEVEL$/i], ['school', /NAME OF SCHOOL/i], ['course', /BASIC EDUCATION|DEGREE|COURSE/i],
    ['from', /^FROM$/i], ['to', /^TO$/i], ['highest', /HIGHEST LEVEL|UNITS EARNED/i], ['year', /YEAR GRADUATED/i], ['honors', /SCHOLARSHIP|HONORS/i],
  ], /CIVIL SERVICE ELIGIBILITY|^SIGNATURE|CONTINUE ON SEPARATE|^ *DATE *$/, ['school', 'course']);
  let lvl = '';
  p.education = edu.map((e) => {
    const level = U(e.level) || lvl; lvl = level;
    const yr = e.year instanceof Date ? String(e.year.getFullYear()) : clean(e.year);
    return { level: level || U(e.school), school: clean(e.school), course: clean(e.course), highest: clean(e.highest), year: yr };
  }).filter((e) => e.school || e.course);
  // when the level column is missing, the level is usually written in the first column of each row
  const graduated = (e) => /^\d{4}$/.test(e.year) || /GRADUATE/i.test(e.highest);
  const college = p.education.filter((e) => /COLLEGE/.test(e.level) && e.course && graduated(e));
  const grad = p.education.filter((e) => /GRADUATE STUDIES|GRADUATE/.test(e.level) && !/COLLEGE/.test(e.level) && e.course);
  const describe = (e) => (graduated(e) ? e.course : `${e.course} (${e.highest || 'units earned'})`);
  p.bachelor = college.map((e) => e.course).join(' / ');
  p.doctor = grad.filter((e) => /DOCTOR|PH\.?\s?D|ED\.?\s?D|DBA|DPA/i.test(e.course)).map(describe).join(' / ');
  p.master = grad.filter((e) => !/DOCTOR|PH\.?\s?D|ED\.?\s?D|DBA|DPA/i.test(e.course)).map(describe).join(' / ');
  if (!p.bachelor) {
    const has = (re) => p.education.find((e) => re.test(e.level));
    const c = has(/COLLEGE/), v = has(/VOCATIONAL|TRADE/), s = has(/SECONDARY|HIGH SCHOOL/), el = has(/ELEMENTARY/);
    p.highestEduc = c ? 'College Level (did not finish)' : v ? 'Vocational/Technical Course' : s ? (graduated(s) ? 'High School Graduate' : 'High School Level') : el ? (graduated(el) ? 'Elementary Graduate' : 'Elementary Level') : '';
  } else p.highestEduc = '';

  // IV. Civil service eligibility
  const elig = table(sheets, /CES\/CSEE|CAREER SERVICE\/? ?RA ?1080|RA ?1080/i, [
    ['name', /CAREER SERVICE|CES\/CSEE|RA ?1080/i], ['rating', /RATING/i], ['date', /DATE OF EXAM/i], ['place', /PLACE OF EXAM/i], ['license', /^NUMBER$|LICENSE/i], ['valid', /VALID/i],
  ], /WORK EXPERIENCE|CONTINUE ON SEPARATE/, ['name']);
  p.eligibilities = elig.map((e) => ({ name: clean(e.name), rating: clean(e.rating), date: parseSrDate(e.date).iso })).filter((e) => e.name);
  p.eligibility = p.eligibilities.map((e) => e.name).join('; ');

  // V. Work experience
  const work = table(sheets, /POSITION TITLE/i, [
    ['from', /^FROM$/i], ['to', /^TO$/i], ['position', /POSITION TITLE/i], ['agency', /DEPARTMENT|AGENCY|COMPANY/i], ['salary', /MONTHLY SALARY/i],
    ['grade', /PAY GRADE|SALARY\/ ?JOB|STEP/i], ['status', /STATUS OF APPOINTMENT/i], ['govt', /GOV.?T|GOVERNMENT SERVICE/i],
  ], /^ *SIGNATURE|CONTINUE ON SEPARATE|VOLUNTARY WORK/, ['position']);
  p.work = work.map((w) => {
    const f = parseSrDate(w.from), t = parseSrDate(w.to);
    const sal = clean(w.salary);
    return { from: f.iso, fromText: f.text, to: t.iso, toText: /PRESENT/i.test(N(w.to)) ? 'Present' : t.text, position: clean(w.position), agency: clean(w.agency), salary: sal && /^[\d,.]+$/.test(sal) ? `${Number(sal.replace(/,/g, '')).toLocaleString('en-US', { minimumFractionDigits: 2 })}/m` : sal, grade: clean(w.grade), status: clean(w.status), govt: /^Y/i.test(N(w.govt)) };
  }).filter((w) => w.position && (w.from || w.fromText));

  // VII. Learning and development
  const ld = table(sheets, [/TITLE OF LEARNING/i, /TRAINING PROGRAMS ATTENDED|INTERVENTIONS\/TRAINING/i], [
    ['title', /TITLE OF LEARNING|INTERVENTIONS|TRAINING PROGRAMS/i], ['from', /^FROM$/i], ['to', /^TO$/i], ['hours', /NUMBER OF HOURS|NO\. OF HOURS/i],
    ['type', /TYPE OF L|TYPE OF LD|\(MANAGERIAL/i], ['sponsor', /CONDUCTED|SPONSORED/i],
  ], /OTHER INFORMATION|SPECIAL SKILLS|CONTINUE ON SEPARATE|^ *SIGNATURE/, ['title']);
  p.trainings = ld.map((t) => {
    const f = parseSrDate(t.from), to = parseSrDate(t.to);
    const ty = clean(t.type);
    return { title: clean(t.title), from: f.iso, to: to.iso || f.iso, hours: clean(t.hours), ldType: ['Managerial', 'Supervisory', 'Technical', 'Foundation'].find((x) => new RegExp(x, 'i').test(ty)) || (ty ? 'Others' : ''), sponsor: clean(t.sponsor) };
  }).filter((t) => t.title && t.from);

  p.name = surname ? `${surname.toUpperCase()}, ${first.toUpperCase()}${ext ? ` ${ext.toUpperCase().replace(/\.?$/, '.').replace(/^(II|III|IV|V|VI)\.$/, '$1')}` : ''}${middle ? ` ${hr_full(middle)}` : ''}` : '';
  p.contact = [p.mobile, p.telephone].filter(Boolean).join(' / ');
  return p;
}
