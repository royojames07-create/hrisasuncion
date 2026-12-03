'use client';
// Salaries & Rates: monthly salaries (SG/step, salary schedule tranches) of Permanent, Casual, Temporary,
// Elective and Coterminous employees; daily rates of JO/COS; monthly rates of Honorarium.
// Edit one by one, apply a whole tranche, or download/upload an Excel file with every employee's rate.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, Modal, attempt, toast } from '@/components/ui';
import * as hr from '@/lib/hr';
import { downloadXlsx } from '@/lib/importer';
import { statusChangeLines } from '@/lib/servicerecord';
import { payKind, payOf, fieldsFromPay, rateFor, parseSchedule, salaryText, amt, PAY_LABEL } from '@/lib/salary';

const GROUPS = [['', 'All employees'], ['monthly', 'Permanent, Casual, Temporary, Elective, Coterminous'], ['daily', 'Job Order / COS'], ['honorarium', 'Honorarium']];
const COLS = ['Employee ID', 'Name', 'Employment Status', 'Office', 'Position', 'SG', 'Step', 'Monthly Salary', 'Daily Rate (JO/COS)', 'Monthly Rate (Honorarium)'];
const n = (v) => (amt(v) ? Number(amt(v)) : 0);

export default function Salary() {
  const { employees, settings, loading, error } = useHR();
  const sched = useCollection('salaryschedules');
  const service = useCollection('service');
  const [tab, setTab] = useState('rates');
  const [group, setGroup] = useState('');
  const [office, setOffice] = useState('');
  const [q, setQ] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [edits, setEdits] = useState({}); // id -> pay values being edited
  const [schedId, setSchedId] = useState('');
  const [saving, setSaving] = useState(null);
  const [busy, setBusy] = useState('');
  const [newSched, setNewSched] = useState(null);
  const [tranche, setTranche] = useState(null); // the schedule applied with "Apply to employees"

  const schedules = useMemo(() => [...(sched.rows || [])].sort((a, b) => String(b.effective).localeCompare(String(a.effective))), [sched.rows]);
  const schedule = schedules.find((s) => s.id === schedId) || null;
  const staff = useMemo(() => employees.filter((e) => hr.isActive(e) && payKind(e)).sort((a, b) => a.name.localeCompare(b.name)), [employees]);
  const offices = useMemo(() => [...new Set(staff.map((e) => e.office).filter(Boolean))].sort(), [staff]);

  const valueOf = (e) => ({ ...payOf(e), ...(edits[e.id] || {}) });
  const changed = (e) => { const a = payOf(e), b = valueOf(e); return Object.keys(b).some((k) => String(a[k] ?? '') !== String(b[k] ?? '') && !(k === 'monthly' && n(a[k]) === n(b[k]))); };
  const changedList = staff.filter((e) => edits[e.id] && changed(e));
  const rows = staff.filter((e) => (!group || payKind(e) === group) && (!office || e.office === office) && (!q || `${e.name} ${e.position}`.toUpperCase().includes(q.toUpperCase())) && (!onlyChanged || (edits[e.id] && changed(e))));

  function setPay(e, k, v) {
    setEdits((m) => {
      const cur = { ...payOf(e), ...(m[e.id] || {}), [k]: v };
      if (schedule && (k === 'sg' || k === 'step')) { const r = rateFor(schedule, cur.sg, cur.step || 1); if (r) cur.monthly = String(r); }
      return { ...m, [e.id]: cur };
    });
  }

  // Apply a salary schedule (tranche) to every salaried employee with SG and step
  function applySchedule(s) {
    const next = { ...edits };
    let skipped = [];
    for (const e of staff.filter((x) => payKind(x) === 'monthly')) {
      const cur = { ...payOf(e), ...(next[e.id] || {}) };
      const r = rateFor(s, cur.sg, cur.step || 1);
      if (!r || !cur.sg) { skipped.push(e); continue; }
      next[e.id] = { ...cur, step: cur.step || '1', monthly: String(r) };
    }
    setEdits(next); setSchedId(s.id); setTranche(s); setGroup('monthly'); setOnlyChanged(true); setTab('rates');
    toast(`${s.name} applied to the table. ${skipped.length ? `${skipped.length} employee(s) without SG were skipped. ` : ''}Review, then click Save changes.`);
  }

  async function downloadRates() {
    const list = rows.length ? rows : staff;
    await downloadXlsx(`Salaries and Rates ${hr.todayISO()}.xlsx`, [{ name: 'Rates', rows: [COLS, ...list.map((e) => { const p = valueOf(e); return [e.id, e.name, e.employmentStatus, e.office || '', e.position || '', p.sg || '', p.step || '', p.monthly ? Number(p.monthly) : '', p.daily ? Number(p.daily) : '', p.honorarium ? Number(p.honorarium) : '']; })] }]);
  }

  async function uploadRates(file) {
    setBusy('Reading the file…');
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      const hi = grid.findIndex((r) => r.some((c) => /^name$/i.test(String(c).trim())));
      if (hi < 0) throw new Error('No "Name" column. Use the file from "Download rates (.xlsx)".');
      const head = grid[hi].map((c) => String(c).trim().toLowerCase());
      const col = (re) => head.findIndex((h) => re.test(h));
      const c = { id: col(/^employee id/), name: col(/^name$/), sg: col(/^sg$|salary grade/), step: col(/^step/), monthly: col(/^monthly salary/), daily: col(/^daily rate/), honorarium: col(/^monthly rate/) };
      const next = { ...edits };
      let nChanged = 0; const unknown = [];
      for (const r of grid.slice(hi + 1)) {
        const nm = String(r[c.name] ?? '').trim();
        if (!nm) continue;
        const e = staff.find((x) => c.id >= 0 && x.id === String(r[c.id]).trim()) || staff.find((x) => hr.nameKey(x.name) === hr.nameKey(nm)) || (hr.bestMatch(nm, staff).score >= 0.97 ? hr.bestMatch(nm, staff).emp : null);
        if (!e) { unknown.push(nm); continue; }
        const k = payKind(e);
        const cur = { ...payOf(e), ...(next[e.id] || {}) };
        const get = (i) => (i >= 0 ? String(r[i] ?? '').trim() : undefined);
        if (k === 'monthly') { for (const f of ['sg', 'step']) if (get(c[f])) cur[f] = String(parseInt(get(c[f]), 10) || get(c[f])); if (amt(get(c.monthly))) cur.monthly = amt(get(c.monthly)); }
        if (k === 'daily' && amt(get(c.daily))) cur.daily = amt(get(c.daily));
        if (k === 'honorarium' && amt(get(c.honorarium))) cur.honorarium = amt(get(c.honorarium));
        next[e.id] = cur;
        const a = payOf(e); if (Object.keys(cur).some((f) => String(a[f] ?? '') !== String(cur[f] ?? '') && !(f === 'monthly' && n(a[f]) === n(cur[f])))) nChanged++;
      }
      setEdits(next); setOnlyChanged(true); setGroup('');
      toast(`${file.name}: ${nChanged} employee(s) with a new rate.${unknown.length ? ` ${unknown.length} name(s) not found: ${unknown.slice(0, 5).join('; ')}${unknown.length > 5 ? '…' : ''}` : ''} Review, then click Save changes.`, unknown.length > 0);
    } catch (e) { toast('Could not read the file: ' + e.message, true); }
    setBusy('');
  }

  async function saveAll() {
    const { date, addLine, remarks } = saving;
    if (addLine && !date) { alert('Enter the effective date.'); return; }
    const list = changedList;
    const linesToAdd = [];
    let done = 0;
    for (const e of list) {
      setBusy(`Saving ${done + 1} of ${list.length}: ${e.name}…`);
      const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...before } = e;
      const after = { ...before, ...fieldsFromPay(e, valueOf(e), schedule) };
      if ((await attempt(() => api.update('employees', id, after))) === undefined) break;
      if (addLine && salaryText(after) !== salaryText(before)) {
        const existing = (service.rows || []).filter((r) => r.employeeId === id);
        const { closes, adds } = statusChangeLines({ before, after, date, existing, settings, remarks: remarks || 'Salary adjustment' });
        for (const c of closes) { const { id: rid, ...row } = c.row; await api.update('service', rid, { ...row, to: c.to, toText: '' }); }
        linesToAdd.push(...adds.map((l) => ({ ...l, employeeId: id, employee: e.name })));
      }
      done++;
    }
    if (linesToAdd.length) { setBusy('Adding the service record lines…'); await attempt(() => api.bulkAdd('service', linesToAdd, `${remarks || 'Salary adjustment'}: ${done} employee(s), effective ${hr.fmtDate(date)}`)); }
    setBusy(''); setSaving(null);
    if (done === list.length) { setEdits({}); setOnlyChanged(false); setTranche(null); }
    toast(`${done} employee(s) updated${linesToAdd.length ? '; the new salary is in their service records' : ''}.`);
  }

  if (loading || error || sched.loading) return <Loading error={error || sched.error} />;
  const kindOf = (e) => payKind(e);
  return (
    <>
      <PageHead title="Salaries & Rates" sub="Monthly salaries by salary grade and step (Permanent, Casual, Temporary, Elective, Coterminous), daily rates of JO/COS and monthly rates of Honorarium. Edit one by one, apply a salary schedule tranche, or upload an Excel file with every employee's rate." />
      <div className="row" style={{ marginBottom: 12 }}>
        <button className={tab === 'rates' ? 'primary' : ''} onClick={() => setTab('rates')}>Rates of employees</button>
        <button className={tab === 'sched' ? 'primary' : ''} onClick={() => setTab('sched')}>Salary schedules (tranches)</button>
        <button className={tab === 'undo' ? 'primary' : ''} onClick={() => setTab('undo')}>Undo a salary adjustment</button>
      </div>

      {busy && <div className="note warn">{busy}</div>}

      {tab === 'rates' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <select value={group} onChange={(e) => setGroup(e.target.value)} style={{ width: 300 }}>{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select value={office} onChange={(e) => setOffice(e.target.value)} style={{ width: 160 }}><option value="">All offices</option>{offices.map((o) => <option key={o}>{o}</option>)}</select>
            <input placeholder="Search name or position" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} style={{ width: 'auto' }} /> Changed only</label>
            <select value={schedId} onChange={(e) => setSchedId(e.target.value)} style={{ width: 240 }} title="When set, changing SG or step fills in the monthly salary from this schedule">
              <option value="">SG/step lookup: none</option>{schedules.map((s) => <option key={s.id} value={s.id}>SG/step lookup: {s.name}</option>)}
            </select>
          </div>
          <div className="row" style={{ marginBottom: 10 }}>
            <button onClick={downloadRates}>Download rates (.xlsx)</button>
            <label className="btn">Upload rates (.xlsx)…<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && uploadRates(e.target.files[0]); e.target.value = ''; }} /></label>
            <span className="muted small">Download, change the rates in Excel (keep the Employee ID and Name columns), then upload. Changes appear below for review before saving.</span>
            <span style={{ flex: 1 }} />
            {changedList.length > 0 && <button onClick={() => { setEdits({}); setOnlyChanged(false); setTranche(null); }}>Discard changes</button>}
            <button className="primary" disabled={!changedList.length || !!busy} onClick={() => setSaving({ date: (tranche && tranche.effective) || hr.todayISO(), addLine: true, remarks: tranche ? `Salary adjustment: ${tranche.name}` : 'Salary adjustment' })}>Save changes ({changedList.length})</button>
          </div>
          <div className="tablewrap" style={{ maxHeight: 620 }}>
            <table>
              <thead><tr><th>Employee</th><th>Status</th><th>Office</th><th style={{ width: 70 }}>SG</th><th style={{ width: 70 }}>Step</th><th style={{ width: 150 }}>Rate</th><th>Now</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="muted">No employees to show.</td></tr>}
                {rows.map((e) => {
                  const k = kindOf(e); const p = valueOf(e); const ch = edits[e.id] && changed(e);
                  return (
                    <tr key={e.id} style={ch ? { background: 'var(--soft)' } : undefined}>
                      <td><Link href={`/search?id=${e.id}`}>{e.name}</Link><div className="small muted">{e.position}</div></td>
                      <td className="small">{e.employmentStatus}</td>
                      <td className="small">{e.office}</td>
                      <td>{k === 'monthly' && <input value={p.sg || ''} onChange={(x) => setPay(e, 'sg', x.target.value)} style={{ width: 56 }} />}</td>
                      <td>{k === 'monthly' && <input value={p.step || ''} onChange={(x) => setPay(e, 'step', x.target.value)} style={{ width: 56 }} />}</td>
                      <td>
                        <input value={(k === 'monthly' ? p.monthly : k === 'daily' ? p.daily : p.honorarium) || ''} onChange={(x) => setPay(e, k === 'monthly' ? 'monthly' : k, x.target.value)} style={{ width: 130 }} />
                        <div className="small muted">{k === 'monthly' ? 'per month' : k === 'daily' ? 'per day' : 'per month (honorarium)'}</div>
                      </td>
                      <td className="small nowrap">{salaryText(e) || '—'}{ch && <div><b>→ {salaryText({ ...e, ...fieldsFromPay(e, p, schedule) }) || '—'}</b></div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>{rows.length} shown · {PAY_LABEL.monthly}: annual salary = monthly × 12 · Separated employees are not listed.</p>
        </div>
      )}

      {tab === 'undo' && <UndoAdjustment service={service} setBusy={setBusy} busy={busy} />}

      {tab === 'sched' && (
        <div className="card">
          <h2>Salary schedules (tranches)</h2>
          <p className="muted">Keep each tranche of the salary schedule here (monthly salary per SG and step). <b>Apply to employees</b> fills in the new monthly salary of every Permanent, Casual, Temporary, Elective and Coterminous employee from their SG and step, for review before saving.</p>
          <div className="row" style={{ marginBottom: 10 }}>
            <button className="primary" onClick={() => setNewSched({ name: '', effective: '', rates: {} })}>Add a salary schedule…</button>
            <button onClick={() => downloadXlsx('Salary schedule template.xlsx', [{ name: 'Schedule', rows: [['SG', 'Step 1', 'Step 2', 'Step 3', 'Step 4', 'Step 5', 'Step 6', 'Step 7', 'Step 8'], ...Array.from({ length: 33 }, (_, i) => [i + 1])] }])}>Download blank template (.xlsx)</button>
          </div>
          {schedules.length === 0 && <p className="muted">No salary schedule yet.</p>}
          {schedules.map((s) => (
            <div key={s.id} className="card" style={{ background: 'var(--soft)' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div><b>{s.name}</b> <span className="muted small">· effective {hr.fmtDate(s.effective) || '—'} · {Object.keys(s.rates || {}).length} salary grades</span></div>
                <div className="row">
                  <button className="sm primary" onClick={() => applySchedule(s)}>Apply to employees…</button>
                  <button className="sm" onClick={() => setNewSched({ ...s })}>Edit</button>
                  <button className="sm danger" onClick={() => confirm(`Delete ${s.name}? Employee salaries already saved are not changed.`) && attempt(() => api.remove('salaryschedules', s.id), 'Deleted.')}>Delete</button>
                </div>
              </div>
              <ScheduleTable rates={s.rates} />
            </div>
          ))}
        </div>
      )}

      {newSched && <ScheduleEditor value={newSched} onClose={() => setNewSched(null)} onSaved={(id) => { setNewSched(null); setSchedId(id || schedId); }} />}

      {saving && (
        <Modal title={`Save new rates of ${changedList.length} employee(s)`} onClose={() => setSaving(null)}>
          <div className="fields">
            <label className="f"><span>Effective date</span><input type="date" value={saving.date} onChange={(e) => setSaving({ ...saving, date: e.target.value })} /></label>
            <label className="f"><span>Remarks in the service record</span><input value={saving.remarks} onChange={(e) => setSaving({ ...saving, remarks: e.target.value })} /></label>
          </div>
          <label className="row small" style={{ gap: 6, margin: '8px 0' }}><input type="checkbox" checked={saving.addLine} onChange={(e) => setSaving({ ...saving, addLine: e.target.checked })} style={{ width: 'auto' }} /> Add the new salary to each employee&rsquo;s service record from the effective date (the current line ends the day before)</label>
          <p className="small muted">Untick it for corrections of a wrongly encoded rate, so the service record is not changed.</p>
          <div className="row"><button className="primary" disabled={!!busy} onClick={saveAll}>Save</button><button onClick={() => setSaving(null)}>Cancel</button></div>
        </Modal>
      )}
    </>
  );
}

function ScheduleTable({ rates }) {
  const sgs = Object.keys(rates || {}).map(Number).sort((a, b) => a - b);
  if (!sgs.length) return null;
  return (
    <details style={{ marginTop: 6 }}><summary className="small">Show the schedule</summary>
      <div className="tablewrap" style={{ maxHeight: 360, marginTop: 6 }}><table>
        <thead><tr><th>SG</th>{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <th key={i}>Step {i}</th>)}</tr></thead>
        <tbody>{sgs.map((g) => <tr key={g}><td>{g}</td>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <td key={i} className="nowrap">{rates[g][i] ? hr.money(rates[g][i]) : ''}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
  );
}

function ScheduleEditor({ value, onClose, onSaved }) {
  const [s, setS] = useState({ ...value, rates: { ...(value.rates || {}) } });
  async function read(file) {
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      const rates = parseSchedule(grid);
      if (!Object.keys(rates).length) throw new Error('No rows with a salary grade and step amounts were found.');
      setS({ ...s, rates });
      toast(`${Object.keys(rates).length} salary grades read from ${file.name}.`);
    } catch (e) { toast('Could not read the file: ' + e.message, true); }
  }
  const cell = (g, i) => (s.rates[g] && s.rates[g][i]) || '';
  const setCell = (g, i, v) => { const row = [...(s.rates[g] || [])]; row[i] = amt(v) ? Number(amt(v)) : ''; setS({ ...s, rates: { ...s.rates, [g]: row } }); };
  async function save() {
    if (!s.name.trim() || !s.effective) { alert('Enter the name and the effective date.'); return; }
    const rates = Object.fromEntries(Object.entries(s.rates).map(([g, r]) => [g, (r || []).map((x) => (x ? Number(x) : 0))]).filter(([, r]) => r.some(Boolean)));
    const { id, ...data } = { ...s, rates };
    const r = await attempt(() => (id ? api.update('salaryschedules', id, data) : api.create('salaryschedules', data)), 'Salary schedule saved.');
    if (r) onSaved(id || r.id);
  }
  return (
    <Modal wide title={value.id ? `Edit ${value.name}` : 'Add a salary schedule'} onClose={onClose}>
      <div className="fields">
        <label className="f"><span>Name</span><input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="e.g. SSL VI – 2nd tranche (LBC No. __)" /></label>
        <label className="f"><span>Effective date</span><input type="date" value={s.effective} onChange={(e) => setS({ ...s, effective: e.target.value })} /></label>
      </div>
      <div className="row" style={{ margin: '8px 0' }}>
        <label className="btn sm">Read from Excel…<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && read(e.target.files[0]); e.target.value = ''; }} /></label>
        <span className="small muted">One row per salary grade (SG 1–33), monthly amounts for steps 1–8 across. Or type them below.</span>
      </div>
      <div className="tablewrap" style={{ maxHeight: 380 }}><table>
        <thead><tr><th>SG</th>{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <th key={i}>Step {i}</th>)}</tr></thead>
        <tbody>{Array.from({ length: 33 }, (_, k) => String(k + 1)).map((g) => (
          <tr key={g}><td>{g}</td>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <td key={i}><input value={cell(g, i)} onChange={(e) => setCell(g, i, e.target.value)} style={{ width: 88 }} /></td>)}</tr>
        ))}</tbody>
      </table></div>
      <div className="row" style={{ marginTop: 10 }}><button className="primary" onClick={save}>Save schedule</button><button onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}

// Removes the service record lines added by a salary adjustment. The line before each one is extended again
// (to Present, or to where the removed line ended) and, if chosen, takes the adjusted salary, so the new rate
// is the salary of the period instead of starting a new line.
function UndoAdjustment({ service, setBusy, busy }) {
  const [keepSalary, setKeepSalary] = useState(true);
  const lines = service.rows || [];
  const groups = useMemo(() => {
    const m = new Map();
    for (const l of lines) {
      if (!/^Salary adjustment/i.test(String(l.remarks || ''))) continue;
      const key = `${l.remarks}|${l.from}`;
      if (!m.has(key)) m.set(key, { remarks: l.remarks, from: l.from, lines: [] });
      m.get(key).lines.push(l);
    }
    return [...m.values()].sort((a, b) => String(b.from).localeCompare(String(a.from)));
  }, [lines]);

  async function undo(g) {
    if (!confirm(`Remove ${g.lines.length} service record line(s) “${g.remarks}” from ${hr.fmtDate(g.from)}?${keepSalary ? ' The line before each one is extended and takes the adjusted salary.' : ' The line before each one is extended with its own salary.'} The salaries in the employee records are not changed.`)) return;
    let n = 0;
    for (const l of g.lines) {
      setBusy(`Removing ${n + 1} of ${g.lines.length}: ${l.employee || ''}`);
      const mine = lines.filter((x) => x.employeeId === l.employeeId && x.id !== l.id);
      const prev = mine.filter((x) => x.to === hr.addDays(l.from, -1)).sort((a, b) => String(b.from).localeCompare(String(a.from)))[0];
      const ok = await attempt(async () => {
        await api.remove('service', l.id);
        if (prev) { const { id, ...d } = prev; await api.update('service', id, { ...d, to: l.to || '', toText: l.to ? '' : l.toText || 'Present', ...(keepSalary && l.salary ? { salary: l.salary } : {}) }); }
        return true;
      });
      if (!ok) break;
      n++;
    }
    setBusy(''); toast(`${n} line(s) removed from the service records.`);
  }

  return (
    <div className="card">
      <h2>Undo a salary adjustment in the service records</h2>
      <p className="muted">Saving new rates can add a &ldquo;Salary adjustment&rdquo; line to each employee&rsquo;s service record. If that line should not be there (e.g. the new salary is the correct salary of the current period, or the effective date was wrong), remove the lines here. The salaries in the employee records stay as they are.</p>
      <label className="row small" style={{ gap: 6, marginBottom: 10 }}><input type="checkbox" checked={keepSalary} onChange={(e) => setKeepSalary(e.target.checked)} style={{ width: 'auto' }} /> The line before takes the adjusted salary (the new salary becomes the salary of that period)</label>
      {groups.length === 0 && <p className="muted">No salary adjustment lines in the service records.</p>}
      <div className="tablewrap"><table>
        <thead><tr><th>Remarks</th><th>Effective</th><th>Lines</th><th></th></tr></thead>
        <tbody>{groups.map((g) => (
          <tr key={g.remarks + g.from}>
            <td>{g.remarks}<details><summary className="small muted">Employees</summary><div className="small">{g.lines.map((l) => `${l.employee || ''} (${l.salary || '—'})`).join('; ')}</div></details></td>
            <td className="nowrap">{hr.fmtDate(g.from)}</td><td>{g.lines.length}</td>
            <td><button className="sm danger" disabled={!!busy} onClick={() => undo(g)}>Remove these lines</button></td>
          </tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}
