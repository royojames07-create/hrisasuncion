'use client';
// Update employee information from any Excel file: the columns are recognised from their headings (and can be
// set by hand), each row is matched to an employee, and only the ticked changes are saved.
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR, api } from '@/lib/client';
import { EmpPicker, attempt, toast } from '@/components/ui';
import { EMP_HEADERS } from '@/lib/importer';
import { EMPLOYEE_FIELDS, DATE_FIELDS } from '@/lib/fields';
import * as hr from '@/lib/hr';
import { PLANTILLA_TYPE } from '@/lib/occupancy';

const LABEL = Object.fromEntries(EMPLOYEE_FIELDS.map(([k, l]) => [k, l]));
const H = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const strip = (v) => H(v).replace(/\s*\(.*?\)\s*/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
const show = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? hr.fmtDate(v) : v);
const NOT_UPDATED = new Set(['name', 'employmentStatus']); // name is used for matching; status changes go through Encoding
const DIGITS = new Set(['contact', 'tin', 'gsis', 'philhealth', 'pagibig', 'sss', 'emergencyContact']); // same number, different spacing or dashes
const digits = (v) => String(v ?? '').replace(/\D/g, '');
const MONEY = new Set(['authSalary', 'actualSalary', 'dailyRate', 'monthlyRate']);

// Common headings that are not worded like the fields
const ALIASES = [
  ['_id', /^(employee )?id( no)?$|^employee (no|number)$/], ['name', /^(full )?name( of (the )?employee)?$|^employee( name)?$/],
  ['cscLast', /^(last name|surname|family name)$/], ['cscFirst', /^(first name|given name)$/], ['cscMiddle', /^middle name$/],
  ['birthdate', /^(birth ?date|birthday|date of birth)$/], ['sex', /^(sex|gender)$/], ['position', /^(position|designation title|position title)$/],
  ['office', /^(office|department|office assignment)$/], ['contact', /^(mobile|cellphone|cp|contact)( no| number)?$/], ['email', /^e ?mail( address)?$/],
  ['tin', /^tin( no| number)?$/], ['gsis', /^gsis( bp| id)?( no| number)?$/], ['philhealth', /^(phil ?health|phic)( id| identification)?( no| number| pin)?$|^pin$/], ['pagibig', /^(pag ?ibig|hdmf)( mid| id)?( no| number)?$/],
  ['sss', /^sss( no)?$/], ['address', /^(address|residential address|home address)$/], ['civilStatus', /^civil status$/],
  ['doe', /^date (of )?(employment|hired)$/], ['doePerm', /^date of original appointment$/], ['lastPromotion', /^date of last promotion/],
  ['dailyRate', /^daily (rate|wage)$/], ['monthlyRate', /^monthly rate$/], ['itemNo', /^item( no| number)?$/], ['step', /^step$/], ['sg', /^sg$/],
];

function guess(head) {
  const h = H(head);
  const s = strip(head);
  if (!h) return '';
  for (const [k, re] of ALIASES) if (re.test(s)) return k;
  for (const [k, test] of EMP_HEADERS) if (test(h)) return k;
  if (/(^| )(name|names|employee|member|personnel)$/.test(s) && !/(first|last|middle|maiden|mother|father|spouse|emergency|office|position|agency|school)/.test(s)) return 'name'; // e.g. MEMBER NAME, NAME OF PERSONNEL
  const byLabel = EMPLOYEE_FIELDS.find(([, l]) => strip(l) === s);
  return byLabel ? byLabel[0] : '';
}

function value(k, v) {
  if (v === '' || v == null) return '';
  if (DATE_FIELDS.includes(k)) return hr.toISO(typeof v === 'string' ? v.trim() : v) || '';
  if (k === 'sex') return /^m/i.test(String(v)) ? 'Male' : /^f/i.test(String(v)) ? 'Female' : String(v).trim();
  if (MONEY.has(k)) { const t = String(v).replace(/[₱,\s]/g, ''); return /^\d+(\.\d+)?$/.test(t) ? String(Number(t)) : String(v).trim(); }
  // 12-digit PhilHealth / Pag-IBIG numbers kept as numbers in Excel lose their leading zero
  if (['philhealth', 'pagibig'].includes(k) && /^\d{11}$/.test(String(v).trim())) return `0${String(v).trim()}`;
  if (typeof v === 'number') return String(v);
  return String(v).replace(/\s+/g, ' ').trim();
}

// Name words, ignoring order, punctuation, initials and suffixes ("JUAN DELA CRUZ SANTOS" ~ "SANTOS, JUAN D.")
const words = (n) => hr.nameKey(n).split(' ').filter(Boolean);
const near = (a, b) => a === b || (a.length > 4 && b.length > 4 && hr.levenshtein(a, b) <= 1);
function overlap(fileName, emp) {
  const f = words(fileName), e = words(emp.name);
  if (!f.length || !e.length) return 0;
  const surname = words(String(emp.name).split(',')[0]);
  if (!surname.every((t) => f.some((x) => near(x, t)))) return 0; // the surname must be there
  const hit = e.filter((t) => f.some((x) => near(x, t))).length;
  return hit / e.length >= 0.99 ? 0.9 : hit >= 2 && hit / e.length >= 0.66 ? 0.75 : 0;
}

// Exact or close names are matched; otherwise the closest name is taken (the review shows it as "closest name — check")
function findEmployee(r, employees) {
  if (r._id) { const e = employees.find((x) => x.id === r._id); if (e) return { emp: e, ok: true, score: 1 }; }
  const name = r.name || (r.cscLast ? `${r.cscLast}, ${r.cscFirst || ''} ${r.cscMiddle || ''}` : '');
  if (!name) return { emp: null, ok: false, score: 0 };
  const pool = r.birthdate ? employees.filter((e) => e.birthdate === r.birthdate) : [];
  const a = hr.bestMatch(name, pool), b = hr.bestMatch(name, employees);
  let m = a.emp && a.score >= 0.84 ? a : b;
  if (m.score < 0.9) {
    let best = null, bs = 0;
    for (const e of employees) { const s = overlap(name, e) + (r.birthdate && e.birthdate === r.birthdate ? 0.05 : 0) + (hr.isActive(e) ? 0.01 : 0); if (s > bs) { bs = s; best = e; } }
    if (best && bs > m.score) m = { emp: best, score: Math.min(bs, 0.96) };
  }
  if (!m.emp || m.score < 0.6) return { emp: m.emp || null, score: m.score || 0, ok: false };
  if (r.birthdate && m.emp.birthdate && m.emp.birthdate !== r.birthdate && m.score < 0.97) return { emp: m.emp, score: m.score, ok: false, birthDiffers: true };
  return { emp: m.emp, score: m.score, ok: true, closest: m.score < 0.97 };
}

// a changed Last/First/Middle name also updates the name of the record
const withName = (e) => ({ ...e, name: hr.nameFromParts(e) });

export default function ExcelUpdate() {
  const { employees } = useHR();
  const [file, setFile] = useState(null); // { name, sheets: { name: grid } }
  const [sheet, setSheet] = useState('');
  const [headRow, setHeadRow] = useState(0);
  const [map, setMap] = useState({}); // column index -> field
  const [who, setWho] = useState({}); // row key -> employee id ('' = skip)
  const [pick, setPick] = useState({}); // row key -> { field: true }
  const [hideSame, setHideSame] = useState(true);
  const [bulkField, setBulkField] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');

  function pickSheet(f, name) {
    const grid = f.sheets[name];
    let best = 0, bestN = -1;
    for (let i = 0; i < Math.min(grid.length, 20); i++) { const nHits = grid[i].filter((c) => guess(c)).length; if (nHits > bestN) { best = i; bestN = nHits; } }
    const m = {};
    const used = new Set();
    grid[best].forEach((c, i) => { const g = guess(c); if (g && !used.has(g)) { m[i] = g; used.add(g); } });
    setSheet(name); setHeadRow(best); setMap(m); setWho({}); setPick({});
  }

  async function read(f) {
    setBusy('Reading the file…'); setDone('');
    try {
      const XLSX = await import('xlsx');
      const wb = /\.(csv|txt)$/i.test(f.name) ? XLSX.read(await f.text(), { type: 'string' }) : XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const sheets = Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' })]));
      const texts = Object.fromEntries(wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })]));
      const d = { name: f.name, sheets, texts };
      const first = wb.SheetNames.reduce((a, n) => (sheets[n].slice(0, 20).flat().filter((c) => guess(c)).length > sheets[a].slice(0, 20).flat().filter((c) => guess(c)).length ? n : a), wb.SheetNames[0]);
      setFile(d); pickSheet(d, first);
    } catch (e) { toast('Could not read the file: ' + e.message, true); }
    setBusy('');
  }

  const grid = file ? file.sheets[sheet] || [] : [];
  const tgrid = file ? (file.texts && file.texts[sheet]) || grid : [];
  const heads = grid[headRow] || [];
  const hasKey = Object.values(map).some((k) => ['_id', 'name', 'cscLast'].includes(k));

  const rows = useMemo(() => {
    if (!file || !hasKey) return [];
    const out = [];
    for (let i = headRow + 1; i < grid.length; i++) {
      const r = { key: `${sheet}:${i}`, line: i + 1 };
      for (const [c, k] of Object.entries(map)) if (k) r[k] = k === '_id' ? String(grid[i][c] ?? '').trim() : value(k, DIGITS.has(k) ? (tgrid[i] || [])[c] : grid[i][c]);
      if (!r._id && !r.name && !r.cscLast) continue;
      const m = findEmployee(r, employees);
      const id = who[r.key] !== undefined ? who[r.key] : m.ok ? m.emp.id : '';
      const emp = employees.find((e) => e.id === id) || null;
      const changes = [], notes = [];
      if (emp) {
        for (const k of Object.values(map)) {
          if (!k || k === '_id' || NOT_UPDATED.has(k) || !r[k]) continue;
          const cur = emp[k] ?? '';
          if (MONEY.has(k) ? hr.num(cur) === hr.num(r[k]) : DIGITS.has(k) ? digits(cur) === digits(r[k]) : norm(cur) === norm(r[k])) continue;
          if (PLANTILLA_TYPE[emp.employmentStatus] && ['position', 'itemNo'].includes(k)) { notes.push(`${LABEL[k]} comes from the plantilla item, so “${r[k]}” was not used.`); continue; }
          changes.push({ k, from: cur, to: r[k] });
        }
        if (r.employmentStatus && norm(r.employmentStatus) !== norm(emp.employmentStatus)) notes.push(`The file says ${r.employmentStatus}; the record says ${emp.employmentStatus || 'nothing'}. Change the employment status in Encoding so the date of appointment is recorded.`);
      }
      out.push({ ...r, guess: !m.ok && m.emp ? m : null, closest: who[r.key] === undefined && m.ok && m.closest, score: m.score, emp, changes, notes });
    }
    // one employee cannot take two rows by closest name: the closer row keeps them
    const claim = new Map();
    for (const r of out) if (r.emp && !r.closest) claim.set(r.emp.id, { score: 2 });
    for (const r of out) if (r.emp && r.closest) { const c = claim.get(r.emp.id); if (!c || r.score > c.score) claim.set(r.emp.id, r); }
    for (const r of out) if (r.emp && r.closest && claim.get(r.emp.id) !== r) { r.guess = { emp: r.emp, score: r.score }; r.emp = null; r.closest = false; r.changes = []; r.notes = []; }
    return out;
  }, [file, sheet, headRow, map, who, employees, grid, tgrid, hasKey]);

  const shown = rows.filter((r) => !(hideSame && r.emp && !r.changes.length && !r.notes.length));
  const picked = (r) => r.changes.filter((x) => pick[r.key]?.[x.k]);
  const toSave = rows.filter((r) => r.emp && picked(r).length);
  const fieldCounts = useMemo(() => { const m = new Map(); for (const r of shown) for (const x of r.changes) m.set(x.k, (m.get(x.k) || 0) + 1); return [...m.entries()]; }, [shown]);
  const tick = (key, ks, on) => setPick((m) => { const row = { ...(m[key] || {}) }; ks.forEach((k) => (on ? (row[k] = true) : delete row[k])); return { ...m, [key]: row }; });
  const tickAcross = (field, on) => setPick((m) => { const out = { ...m }; for (const r of shown) { const ks = r.changes.map((x) => x.k).filter((k) => !field || k === field); if (!ks.length) continue; const row = { ...(out[r.key] || {}) }; ks.forEach((k) => (on ? (row[k] = true) : delete row[k])); out[r.key] = row; } return out; });

  async function save() {
    // one update per employee, even if the file lists them more than once
    const byEmp = new Map();
    for (const r of toSave) byEmp.set(r.emp.id, { emp: r.emp, patch: { ...(byEmp.get(r.emp.id)?.patch || {}), ...Object.fromEntries(picked(r).map((x) => [x.k, x.to])) } });
    if (!confirm(`Update ${byEmp.size} employee(s) from ${file.name}?`)) return;
    let n = 0;
    for (const { emp, patch } of byEmp.values()) {
      setBusy(`Updating ${emp.name} (${n + 1} of ${byEmp.size})…`);
      const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = emp;
      if ((await attempt(() => api.update('employees', id, withName({ ...raw, ...patch })))) === undefined) break;
      n++;
    }
    setBusy(''); setDone(`${file.name}: ${n} employee(s) updated. The changes are in the Change Log.`); setFile(null);
    toast(`${n} employee(s) updated.`);
  }

  const fieldOptions = EMPLOYEE_FIELDS.filter(([k]) => k !== 'name').map(([k, l]) => [k, l]);
  const notFound = rows.filter((r) => !r.emp).length;
  return (
    <div className="card">
      <h2>Update employees from an Excel file</h2>
      <p className="muted">Pick any Excel (.xlsx, .xls) or CSV file that lists employees, one per row, with headings such as Name, Birthdate, TIN, Contact Number, Eligibility. The columns are recognised from their headings; you can correct them below. Each row is matched to an employee by Employee ID or name (and birthdate). Nothing is saved until you tick the changes and click Save.</p>
      <label className="btn primary">Choose Excel file…<input type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { e.target.files[0] && read(e.target.files[0]); e.target.value = ''; }} /></label>
      {busy && <div className="note warn" style={{ marginTop: 10 }}>{busy}</div>}
      {done && <div className="note" style={{ marginTop: 10 }}>{done}</div>}
      {file && (
        <div style={{ marginTop: 14 }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="small"><b>{file.name}</b></span>
            {Object.keys(file.sheets).length > 1 && <select value={sheet} onChange={(e) => pickSheet(file, e.target.value)} style={{ width: 220 }}>{Object.keys(file.sheets).map((n) => <option key={n}>{n}</option>)}</select>}
            <label className="row small" style={{ gap: 6 }}>Headings on row <input type="number" min={1} value={headRow + 1} onChange={(e) => setHeadRow(Math.max(0, (parseInt(e.target.value, 10) || 1) - 1))} style={{ width: 70 }} /></label>
          </div>
          <details open={!hasKey}>
            <summary className="small"><b>Columns</b> — {Object.values(map).filter(Boolean).length} of {heads.filter((h) => String(h).trim()).length} recognised (click to check or change)</summary>
            <div className="tablewrap" style={{ maxHeight: 300, marginTop: 6 }}><table>
              <thead><tr><th>Column in the file</th><th>Example</th><th>Goes to</th></tr></thead>
              <tbody>{heads.map((h, i) => String(h).trim() || grid[headRow + 1]?.[i] ? (
                <tr key={i}><td>{String(h) || <span className="muted">(no heading)</span>}</td><td className="small muted">{String(grid[headRow + 1]?.[i] ?? '').slice(0, 40)}</td>
                  <td><select value={map[i] || ''} onChange={(e) => setMap({ ...map, [i]: e.target.value })} style={{ width: 280 }}>
                    <option value="">— Ignore —</option><option value="_id">Employee ID (for matching)</option><option value="name">Name of Employee (for matching)</option>
                    {fieldOptions.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select></td></tr>
              ) : null)}</tbody>
            </table></div>
          </details>
          {!hasKey && <div className="note warn" style={{ marginTop: 8 }}>Set the column with the employee&rsquo;s name (or Last Name, or Employee ID) so the rows can be matched.</div>}
          {hasKey && (
            <>
              <div className="row" style={{ margin: '10px 0 8px' }}>
                <span className="pill ok">{toSave.length} row(s) with ticked changes</span>
                <span className="pill">{rows.filter((r) => r.emp && !r.changes.length).length} already up to date</span>
                {notFound > 0 && <span className="pill bad">{notFound} not matched</span>}
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={hideSame} onChange={(e) => setHideSame(e.target.checked)} style={{ width: 'auto' }} /> Hide rows already up to date</label>
              </div>
              <div className="row small" style={{ marginBottom: 8, padding: '8px 10px', background: 'var(--soft)', borderRadius: 8 }}>
                <b>Tick for all rows shown:</b>
                <select value={bulkField} onChange={(e) => setBulkField(e.target.value)} style={{ width: 300 }}><option value="">Every field</option>{fieldCounts.map(([k, c]) => <option key={k} value={k}>{LABEL[k] || k} ({c} rows)</option>)}</select>
                <button className="sm" onClick={() => tickAcross(bulkField, true)}>Tick</button><button className="sm" onClick={() => tickAcross(bulkField, false)}>Untick</button>
                <span className="muted">Only ticked data is saved. Employment status changes go through Encoding.</span>
              </div>
              <div className="tablewrap" style={{ maxHeight: 520 }}><table>
                <thead><tr><th>Row in the file</th><th style={{ width: 280 }}>Employee</th><th>What will be saved <span className="muted" style={{ fontWeight: 400 }}>(tick the data to save)</span></th></tr></thead>
                <tbody>
                  {shown.length === 0 && <tr><td colSpan={3} className="muted">Every row already matches the records.</td></tr>}
                  {shown.map((r) => (
                    <tr key={r.key}>
                      <td><b>{r.name || [r.cscLast, r.cscFirst].filter(Boolean).join(', ') || r._id}</b><div className="small muted">row {r.line}{r.birthdate ? ` · born ${hr.fmtDate(r.birthdate)}` : ''}</div></td>
                      <td>
                        <EmpPicker employees={employees} value={r.emp ? r.emp.id : ''} onPick={(e) => setWho({ ...who, [r.key]: e.id })} />
                        {r.closest && <div className="small" style={{ color: 'var(--warn)' }}>Closest name ({Math.round(r.score * 100)}%) — check that it is the same person.</div>}
                        {!r.emp && <div className="small" style={{ color: 'var(--bad)' }}>Not matched{r.guess ? ` — closest: ${r.guess.emp.name} (${Math.round(r.guess.score * 100)}%)${r.guess.birthDiffers ? ', but the birthdate differs' : ''}` : ''}. Pick the employee, or leave it to skip.</div>}
                        {r.guess && !r.emp && <button className="link sm" onClick={() => setWho({ ...who, [r.key]: r.guess.emp.id })}>Use {r.guess.emp.name}</button>}
                        {r.emp && who[r.key] !== undefined && <button className="link sm" onClick={() => setWho({ ...who, [r.key]: '' })}>Skip this row</button>}
                      </td>
                      <td className="small">
                        {r.emp && (r.changes.length ? (
                          <>
                            <div style={{ display: 'grid', gap: 2 }}>{r.changes.map((x) => (
                              <label key={x.k} className="row" style={{ gap: 6, flexWrap: 'nowrap', alignItems: 'flex-start', cursor: 'pointer' }}>
                                <input type="checkbox" checked={!!pick[r.key]?.[x.k]} onChange={(e) => tick(r.key, [x.k], e.target.checked)} style={{ width: 'auto', marginTop: 2 }} />
                                <span>{LABEL[x.k] || x.k}: <span className="muted">{show(x.from) || '(blank)'}</span> → <b>{show(x.to)}</b></span>
                              </label>
                            ))}</div>
                            <div style={{ marginTop: 4 }}><button className="link sm" onClick={() => tick(r.key, r.changes.map((x) => x.k), true)}>Tick all</button> · <button className="link sm" onClick={() => tick(r.key, r.changes.map((x) => x.k), false)}>Clear</button></div>
                          </>
                        ) : <span className="muted">No changes — <Link href={`/search?id=${r.emp.id}`}>{r.emp.name}</Link> already matches the file.</span>)}
                        {r.notes.map((n, i) => <div key={i} style={{ color: 'var(--warn)' }}>{n}</div>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="primary" disabled={!toSave.length || !!busy} onClick={save}>Save ticked changes ({toSave.length} row(s))</button>
                <button onClick={() => setFile(null)}>Cancel</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
