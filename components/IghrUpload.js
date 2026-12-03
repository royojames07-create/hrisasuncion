'use client';
// Upload filled-in IGHR reports (CSC templates) to update existing employees and enroll new ones.
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { EmpPicker, attempt, toast } from '@/components/ui';
import { parseIghrFile, KIND_LABEL, exportedFields } from '@/lib/ighrimport';
import { EMPLOYEE_FIELDS } from '@/lib/fields';
import * as hr from '@/lib/hr';
import { PLANTILLA_TYPE, vacantItems, fieldsFromItem, occupyItem, itemNo, itemLabel, isDeclaredVacant } from '@/lib/occupancy';
import { statusChangeLines, titleStatus } from '@/lib/servicerecord';

const LABEL = Object.fromEntries(EMPLOYEE_FIELDS.map(([k, l]) => [k, l.replace(/\s*\((CSC|full|1-8|type NONE if none)\)$/, '')]));
const POSITION_FIELDS = ['position', 'itemNo', 'sg', 'authSalary'];
const show = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? hr.fmtDate(v) : v);
const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
const same = (k, a, b) => (['authSalary', 'actualSalary'].includes(k) ? hr.num(a) === hr.num(b) : norm(a) === norm(b));

// Find the employee a report row belongs to: same name, preferring the same birthdate
function findEmployee(r, employees) {
  const f = r.fields;
  const byBirth = f.birthdate ? employees.filter((e) => e.birthdate === f.birthdate) : [];
  const cands = [hr.bestMatch(r.name, byBirth), hr.bestMatch(r.name, employees)];
  const m = cands.find((c) => c.emp && c.score >= 0.84 && c.emp.birthdate === f.birthdate) || cands[1];
  const sameBirth = m.emp && f.birthdate && m.emp.birthdate === f.birthdate;
  const ok = m.emp && (m.score >= 0.97 || (m.score >= 0.84 && (sameBirth || !f.birthdate || !m.emp.birthdate)));
  return { emp: m.emp || null, score: m.score || 0, ok: !!ok };
}

// What would change on an existing employee, and what is held back (with the reason)
function planUpdate(r, emp, blanksOnly, ctx) {
  const shown = exportedFields(emp, r.kind, ctx.settings, ctx.asOf, hr.ighrRow) || {};
  const changes = [];
  const notes = [];
  const holdPosition = r.kind === 'plantilla' && r.fields.itemNo && norm(r.fields.itemNo) !== norm(emp.itemNo);
  if (holdPosition) notes.push(`Item No. in the report is ${r.fields.itemNo}, the record has ${emp.itemNo || 'none'}. Position changes go through Encoding (Choose from vacant items), so the position was not changed.`);
  for (const [k, v] of Object.entries(r.fields)) {
    const cur = k === 'doe' ? emp.doe : shown[k] !== undefined && shown[k] !== '' ? shown[k] : emp[k];
    if (!v || same(k, cur, v)) continue;
    // a hiring year only: keep the exact date already in the record when the year is the same
    if (k === 'doe' && r.doeYearOnly && String(cur || '').slice(0, 4) === v.slice(0, 4)) continue;
    if (holdPosition && POSITION_FIELDS.includes(k)) continue;
    if (r.kind === 'plantilla' && ['position', 'itemNo'].includes(k)) continue; // these come from the plantilla item
    if (blanksOnly && String(cur ?? '').trim()) continue;
    changes.push({ k, from: cur || '', to: v, note: k === 'doe' && r.doeYearOnly ? 'from the year of original hiring as JO/COS; the report has no month and day' : '' });
  }
  if (r.kind === 'plantilla' && r.officeText && !r.fields.office) notes.push(`Office “${r.officeText}” is not in the office list (Settings), so the office was not changed.`);
  const fileStatus = r.employmentStatus;
  if (fileStatus && fileStatus !== emp.employmentStatus) {
    if (emp.employmentStatus === 'JOB ORDER/CONTRACT OF SERVICE' && r.kind === 'jocos') changes.push({ k: 'employmentStatus', from: emp.employmentStatus, to: fileStatus });
    else notes.push(`The report lists this employee as ${titleStatus(fileStatus)}; the record says ${titleStatus(emp.employmentStatus) || 'no status'}. The status was not changed: change it in Encoding so the date of appointment goes into the service record.`);
  }
  if (!hr.isActive(emp)) notes.push(`The record is marked ${emp.status}${emp.separationDate ? ` (${hr.fmtDate(emp.separationDate)})` : ''}.`);
  return { changes, notes };
}

// How a new employee would be enrolled, or why they cannot be yet
function planNew(r, items, pickedItemId) {
  const st = r.employmentStatus;
  const notes = [];
  let item = null, blocked = '';
  if (PLANTILLA_TYPE[st]) {
    if (st === 'CASUAL') {
      item = items.find((it) => it.id === pickedItemId) || null;
      if (!item) blocked = 'Choose the vacant casual item this employee will occupy.';
    } else {
      const no = norm(r.fields.itemNo);
      const its = items.filter((it) => no && it.type === PLANTILLA_TYPE[st] && (norm(itemNo(it)) === no || norm(it.itemOld) === no || norm(it.itemNew) === no));
      item = its.find(isDeclaredVacant) || null;
      if (!no) blocked = 'The report has no item number.';
      else if (!its.length) blocked = `There is no ${PLANTILLA_TYPE[st].toLowerCase()} plantilla item ${r.fields.itemNo}.`;
      else if (!item) blocked = `Item ${r.fields.itemNo} is not declared vacant. Declare it vacant on Plantilla Items first.`;
    }
  }
  if (item && r.kind === 'plantilla' && r.fields.position && norm(r.fields.position) !== norm(item.position)) notes.push(`The item’s position title is ${item.position}; the report says ${r.fields.position}.`);
  return { item, blocked, notes };
}

// Fields a new employee can take from the report (position, item no., SG, salary and office come from the item when there is one)
function newFields(r, item) {
  const f = r.fields;
  const start = f.lastPromotion || f.doePerm || '';
  const out = { ...f, position: f.position || f.natureOfWorkSpecify || '', doe: f.doePerm || f.doe || '', ...(r.employmentStatus === 'TEMPORARY' && start ? { tempApptDate: start } : {}) };
  if (item) for (const k of [...POSITION_FIELDS, 'office']) delete out[k];
  return Object.entries(out).filter(([, v]) => v !== '' && v != null).map(([k, v]) => ({ k, from: '', to: v, note: k === 'doe' && r.doeYearOnly ? 'year of original hiring' : '' }));
}

export default function IghrUpload() {
  const { employees, settings, asOf } = useHR();
  const plantilla = useCollection('plantilla');
  const service = useCollection('service');
  const [file, setFile] = useState('');
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState({}); // key -> { action: 'update'|'new'|'skip', empId, itemId }
  const [blanksOnly, setBlanksOnly] = useState(false);
  const [kind, setKind] = useState('');
  const [hideSame, setHideSame] = useState(true);
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState(null);
  const [pick, setPick] = useState({}); // row key -> { field: true } — only ticked data is saved

  async function read(f) {
    setBusy('Reading the IGHR report…'); setFile(f.name); setDone(null);
    try {
      const d = await parseIghrFile(f, (settings && settings.offices) || []);
      const c = {};
      const seen = new Set();
      for (const r of d.rows) {
        const m = findEmployee(r, employees);
        const dup = m.ok && seen.has(m.emp.id);
        if (m.ok) seen.add(m.emp.id);
        c[r.key] = { action: dup ? 'skip' : m.ok ? 'update' : 'new', empId: m.ok ? m.emp.id : '', guess: m.emp && !m.ok ? { name: m.emp.name, score: m.score } : null, dup };
      }
      setData(d); setChoice(c); setKind(''); setPick({});
    } catch (e) { toast('Could not read the file: ' + e.message, true); setData(null); }
    setBusy('');
  }

  const items = plantilla.rows || [];
  const vacantCasual = useMemo(() => vacantItems(items, 'Casual'), [items]);
  const plans = useMemo(() => {
    if (!data) return [];
    const usedItems = new Set();
    return data.rows.map((r) => {
      const c = choice[r.key] || {};
      if (c.action === 'update') {
        const emp = employees.find((e) => e.id === c.empId);
        if (!emp) return { r, c, blocked: 'Pick the employee to update.' };
        return { r, c, emp, ...planUpdate(r, emp, blanksOnly, { settings, asOf }) };
      }
      if (c.action === 'new') {
        const p = planNew(r, items, c.itemId);
        if (p.item && usedItems.has(p.item.id)) return { r, c, ...p, item: null, blocked: `Item ${itemNo(p.item)} is already used by another row of this report.` };
        if (p.item) usedItems.add(p.item.id);
        return { r, c, ...p, changes: p.blocked ? [] : newFields(r, p.item) };
      }
      return { r, c, skipped: true };
    });
  }, [data, choice, employees, items, blanksOnly, settings, asOf]);

  const upToDate = (p) => p.c.action === 'update' && !p.blocked && p.emp && !p.changes.length && !p.notes.length;
  const shown = plans.filter((p) => (!kind || p.r.kind === kind) && !(hideSame && upToDate(p)));
  const picked = (p) => (p.c.action === 'new' ? p.changes || [] : (p.changes || []).filter((x) => pick[p.r.key]?.[x.k]));
  const count = {
    update: plans.filter((p) => p.c.action === 'update' && !p.blocked && picked(p).length).length,
    unchanged: plans.filter((p) => p.c.action === 'update' && !p.blocked && !p.changes.length).length,
    add: plans.filter((p) => p.c.action === 'new' && !p.blocked).length,
    blocked: plans.filter((p) => p.blocked).length,
  };
  const tick = (key, ks, on) => setPick((m) => { const row = { ...(m[key] || {}) }; for (const k of ks) { if (on) row[k] = true; else delete row[k]; } return { ...m, [key]: row }; });
  // fields that can be ticked across the rows shown, with how many rows have each
  const fieldCounts = useMemo(() => {
    const m = new Map();
    for (const p of shown) if (!p.blocked && p.c.action === 'update') for (const x of p.changes || []) m.set(x.k, (m.get(x.k) || 0) + 1);
    return [...m.entries()].sort((a, b) => (LABEL[a[0]] || a[0]).localeCompare(LABEL[b[0]] || b[0]));
  }, [shown]);
  const [bulkField, setBulkField] = useState('');
  function tickAcross(field, on) {
    setPick((m) => {
      const out = { ...m };
      for (const p of shown) {
        if (p.blocked || p.c.action !== 'update') continue;
        const ks = (p.changes || []).map((x) => x.k).filter((k) => !field || k === field);
        if (!ks.length) continue;
        const row = { ...(out[p.r.key] || {}) };
        for (const k of ks) { if (on) row[k] = true; else delete row[k]; }
        out[p.r.key] = row;
      }
      return out;
    });
  }
  const set = (key, patch) => setChoice((c) => ({ ...c, [key]: { ...c[key], ...patch } }));

  async function apply() {
    const ups = plans.filter((p) => p.c.action === 'update' && !p.blocked && picked(p).length);
    const adds = plans.filter((p) => p.c.action === 'new' && !p.blocked);
    if (!ups.length && !adds.length) { toast('Nothing to save.', true); return; }
    if (!confirm(`Update ${ups.length} employee(s) and enroll ${adds.length} new employee(s) from ${file}?`)) return;
    let nU = 0, nA = 0;
    for (const p of ups) {
      setBusy(`Updating ${p.emp.name} (${nU + 1} of ${ups.length})…`);
      const { id, ...raw } = p.emp;
      for (const k of ['age', 'yearsLgu', 'yearsPerm', 'officeFull', 'stationFull']) delete raw[k];
      const patch = Object.fromEntries(picked(p).map((x) => [x.k, x.to]));
      if ((await attempt(() => api.update('employees', p.emp.id, { ...raw, ...patch, name: hr.nameFromParts({ ...raw, ...patch }) }))) === undefined) { setBusy(''); return; }
      nU++;
    }
    for (const p of adds) {
      setBusy(`Enrolling ${p.r.name} (${nA + 1} of ${adds.length})…`);
      const f = p.r.fields;
      const start = f.lastPromotion || f.doePerm || '';
      const rec = {
        ...Object.fromEntries(picked(p).map((x) => [x.k, x.to])),
        name: p.r.name, employmentStatus: p.r.employmentStatus, status: 'Active',
        ...(p.item ? fieldsFromItem(p.item) : {}),
        remarks: `Enrolled from the IGHR report (${file})`,
      };
      Object.keys(rec).forEach((k) => rec[k] === '' && delete rec[k]);
      const r = await attempt(() => api.create('employees', rec));
      if (!r) { setBusy(''); return; }
      if (p.item) {
        const date = start || hr.todayISO();
        await attempt(() => api.update('plantilla', p.item.id, occupyItem(p.item, { emp: { id: r.id, name: rec.name }, date, reason: 'Appointment (from the IGHR report)' })));
        const { adds: lines } = statusChangeLines({ before: rec, after: rec, date, existing: [{ id: 'x', seq: -1, to: '1900-01-01' }], settings, remarks: `Appointment: ${p.item.position}, Item ${itemNo(p.item)}` });
        await attempt(() => api.bulkAdd('service', lines.map((l) => ({ ...l, seq: 0, employeeId: r.id, employee: rec.name })), `Appointment of ${rec.name} to Item ${itemNo(p.item)} (IGHR upload)`));
      }
      nA++;
    }
    setBusy('');
    setDone({ nU, nA, file });
    setData(null);
    toast(`IGHR upload: ${nU} employee(s) updated, ${nA} enrolled.`);
  }

  return (
    <div className="card">
      <h2>Upload IGHR reports (CSC)</h2>
      <p className="muted">Pick a filled-in IGHR file in the CSC template: Plantilla, Casual/Contractual or JO/COS (several lists in one file are read too). Each row is matched to an employee by name and birthdate. Matched employees get the report&rsquo;s values; employees not found can be enrolled. You review everything before it is saved.</p>
      <label className="btn primary">Choose IGHR .xlsx…<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && read(e.target.files[0]); e.target.value = ''; }} /></label>
      {busy && <div className="note warn" style={{ marginTop: 10 }}>{busy}</div>}
      {done && <div className="note" style={{ marginTop: 10 }}>{done.file}: {done.nU} employee(s) updated, {done.nA} enrolled. The changes are in the Change Log.</div>}
      {data && (
        <div style={{ marginTop: 14 }}>
          <p className="small">{file}: {data.sheets.map((s) => `${KIND_LABEL[s.kind]} list on “${s.sheet}” (${s.rows} rows)`).join(' · ')}</p>
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="pill ok">{count.update} to update</span>
            <span className="pill brand">{count.add} to enroll</span>
            <span className="pill">{count.unchanged} already up to date</span>
            {count.blocked > 0 && <span className="pill bad">{count.blocked} need attention</span>}
            <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: 200 }}><option value="">All lists</option>{data.sheets.map((s) => <option key={s.sheet} value={s.kind}>{KIND_LABEL[s.kind]}</option>)}</select>
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={hideSame} onChange={(e) => setHideSame(e.target.checked)} style={{ width: 'auto' }} /> Hide rows already up to date</label>
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={blanksOnly} onChange={(e) => setBlanksOnly(e.target.checked)} style={{ width: 'auto' }} /> Only fill fields that are blank in the records</label>
          </div>
          <div className="row small" style={{ marginBottom: 8, padding: '8px 10px', background: 'var(--soft)', borderRadius: 8 }}>
            <b>Tick for all rows shown:</b>
            <select value={bulkField} onChange={(e) => setBulkField(e.target.value)} style={{ width: 300 }}>
              <option value="">Every field</option>{fieldCounts.map(([k, n]) => <option key={k} value={k}>{LABEL[k] || k} ({n} rows)</option>)}
            </select>
            <button className="sm" onClick={() => tickAcross(bulkField, true)}>Tick</button>
            <button className="sm" onClick={() => tickAcross(bulkField, false)}>Untick</button>
            <span className="muted">Ticks apply to updates of existing employees; only ticked data is saved. New employees are enrolled with all the data in the report.</span>
          </div>
          <div className="tablewrap" style={{ maxHeight: 520 }}>
            <table>
              <thead><tr><th>Report row</th><th style={{ width: 280 }}>Action</th><th>What will be saved <span className="muted" style={{ fontWeight: 400 }}>(for updates, tick the data to save)</span></th></tr></thead>
              <tbody>{shown.length === 0 && <tr><td colSpan={3} className="muted">Every row of this report already matches the records.</td></tr>}{shown.map((p) => (
                <tr key={p.r.key} style={p.skipped ? { opacity: 0.55 } : undefined}>
                  <td><b>{p.r.name}</b><div className="small muted">{KIND_LABEL[p.r.kind]} · row {p.r.row}{p.r.fields.birthdate ? ` · born ${hr.fmtDate(p.r.fields.birthdate)}` : ''}</div></td>
                  <td>
                    <select value={p.c.action} onChange={(e) => set(p.r.key, { action: e.target.value })}>
                      <option value="update">Update an employee</option><option value="new">Enroll as new employee</option><option value="skip">Skip</option>
                    </select>
                    {p.c.action === 'update' && <EmpPicker employees={employees} value={p.c.empId} onPick={(e) => set(p.r.key, { empId: e.id })} style={{ marginTop: 4 }} />}
                    {p.c.action === 'new' && p.r.employmentStatus === 'CASUAL' && (
                      <select value={p.c.itemId || ''} onChange={(e) => set(p.r.key, { itemId: e.target.value })} style={{ marginTop: 4 }}>
                        <option value="">Choose a vacant casual item…</option>{vacantCasual.map((it) => <option key={it.id} value={it.id}>{itemLabel(it)}</option>)}
                      </select>
                    )}
                    {p.c.guess && p.c.action !== 'update' && <div className="small muted">Closest name: {p.c.guess.name} ({Math.round(p.c.guess.score * 100)}%)</div>}
                    {p.c.dup && <div className="small muted">Same employee as an earlier row.</div>}
                  </td>
                  <td className="small">
                    {p.blocked && <div style={{ color: 'var(--bad)' }}>{p.blocked}</div>}
                    {p.c.action === 'new' && !p.blocked && <div style={{ marginBottom: 4 }}>New {titleStatus(p.r.employmentStatus)} employee{p.item ? <>, appointed to <b>{itemLabel(p.item)}</b></> : ''}. All of this data from the report will be saved:</div>}
                    {p.c.action === 'new' && !p.blocked && p.changes.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: 16 }}>{p.changes.map((x) => <li key={x.k}>{LABEL[x.k] || x.k}: <b>{show(x.to)}</b>{x.note && <span className="muted"> ({x.note})</span>}</li>)}</ul>
                    )}
                    {!p.blocked && p.c.action === 'update' && p.emp && (p.changes.length ? (
                      <>
                        <div style={{ display: 'grid', gap: 2 }}>{p.changes.map((x) => (
                          <label key={x.k} className="row" style={{ gap: 6, flexWrap: 'nowrap', alignItems: 'flex-start', cursor: 'pointer' }}>
                            <input type="checkbox" checked={!!pick[p.r.key]?.[x.k]} onChange={(e) => tick(p.r.key, [x.k], e.target.checked)} style={{ width: 'auto', marginTop: 2 }} />
                            <span>{LABEL[x.k] || x.k}: <span className="muted">{show(x.from) || '(blank)'}</span> → <b>{show(x.to)}</b>{x.note && <span className="muted"> ({x.note})</span>}</span>
                          </label>
                        ))}</div>
                        <div style={{ marginTop: 4 }}><button className="link sm" onClick={() => tick(p.r.key, p.changes.map((x) => x.k), true)}>Tick all</button> · <button className="link sm" onClick={() => tick(p.r.key, p.changes.map((x) => x.k), false)}>Clear</button></div>
                      </>
                    ) : p.emp ? <span className="muted">No changes — <Link href={`/search?id=${p.emp.id}`}>{p.emp.name}</Link> already matches the report.</span> : null)}
                    {(p.notes || []).map((n, i) => <div key={i} style={{ color: 'var(--warn)' }}>{n}</div>)}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" disabled={!!busy} onClick={apply}>Save {count.update} update(s) and {count.add} new employee(s)</button>
            <button onClick={() => setData(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
