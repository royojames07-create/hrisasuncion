'use client';
import { useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { Modal, EmpPicker, attempt } from '@/components/ui';
import { parseSheetFile, downloadXlsx } from '@/lib/importer';
import { TRAINING_TYPES } from '@/lib/fields';
import * as hr from '@/lib/hr';

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
// Which file column holds each field (header text tests)
const COLS = {
  name: (h) => /employee|^name|participant|attendee/.test(h),
  title: (h) => /title|training|seminar|intervention|course/.test(h) && !/type/.test(h),
  from: (h) => /^from|start|date/.test(h) && !/to\b|end/.test(h),
  to: (h) => /^to\b|^to |end/.test(h),
  hours: (h) => /hour/.test(h),
  ldType: (h) => /type/.test(h),
  sponsor: (h) => /conduct|sponsor|organi[sz]er|provider/.test(h),
  remarks: (h) => /remark|note/.test(h),
};
const key = (r) => `${r.employeeId}|${norm(r.title)}|${r.from}`;

export default function TrainingUpload({ onClose }) {
  const { employees } = useHR();
  const trainings = useCollection('trainings');
  const [mode, setMode] = useState('records');
  const [common, setCommon] = useState({ title: '', from: '', to: '', hours: '', ldType: '', sponsor: '' });
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);

  async function read(file) {
    setFileName(file.name);
    let grid;
    try { grid = (await parseSheetFile(file)).filter((r) => r.some((c) => String(c).trim())); }
    catch (e) { alert('Could not read the file: ' + e.message); return; }
    // header = first of the first 10 rows that mentions a name column
    let hi = grid.slice(0, 10).findIndex((r) => r.map(norm).some(COLS.name));
    const head = hi >= 0 ? grid[hi].map(norm) : [];
    const ci = {};
    for (const [k, t] of Object.entries(COLS)) ci[k] = head.findIndex((h, i) => t(h) && !Object.values(ci).includes(i));
    if (ci.name < 0) ci.name = 0;
    const cell = (r, k) => (ci[k] >= 0 ? r[ci[k]] : '');
    const out = grid.slice(hi + 1).map((r, i) => {
      // A names-only list saved as CSV without quotes splits "SURNAME, FIRST" into two cells: join them back
      const nameOnly = head.filter(Boolean).length <= 1;
      const raw = nameOnly ? r.map((c) => String(c).trim()).filter(Boolean).join(', ') : String(cell(r, 'name'));
      const name = raw.trim().toUpperCase().replace(/\s+/g, ' ');
      const m = hr.bestMatch(name, employees);
      return {
        i, name, empId: m.score >= 0.84 ? m.emp.id : '', score: m.score, guess: m.emp?.name || '',
        title: String(cell(r, 'title')).trim(), from: hr.toISO(cell(r, 'from')), to: hr.toISO(cell(r, 'to')),
        hours: String(cell(r, 'hours')).trim(), ldType: String(cell(r, 'ldType')).trim(), sponsor: String(cell(r, 'sponsor')).trim(), remarks: String(cell(r, 'remarks')).trim(),
      };
    }).filter((r) => r.name);
    setRows(out);
    if (ci.title < 0) setMode('attendance');
  }

  // Final values for a row: in attendance mode the typed details fill in anything the file left blank
  const final = (r) => (mode === 'attendance'
    ? { ...r, title: r.title || common.title, from: r.from || common.from, to: r.to || common.to, hours: r.hours || common.hours, ldType: r.ldType || common.ldType, sponsor: r.sponsor || common.sponsor }
    : r);
  const problem = (r) => {
    const f = final(r);
    if (!r.empId) return 'Name not matched';
    if (!f.title) return 'No training title';
    if (!f.from) return 'No start date';
    return '';
  };

  async function save() {
    const existing = new Map((trainings.rows || []).map((t) => [key(t), t]));
    const items = []; let added = 0, updated = 0;
    const seen = new Set();
    for (const r of rows) {
      if (problem(r)) continue;
      const f = final(r);
      const e = employees.find((x) => x.id === r.empId);
      const rec = { employeeId: e.id, employee: e.name, title: f.title, from: f.from, to: f.to || f.from, hours: f.hours, ldType: f.ldType, sponsor: f.sponsor, remarks: f.remarks };
      const k = key(rec);
      if (seen.has(k)) continue;
      seen.add(k);
      const old = existing.get(k);
      old ? updated++ : added++;
      items.push({ ...rec, id: old ? old.id : undefined });
    }
    if (!items.length) { alert('There are no rows ready to save.'); return; }
    setBusy(true);
    const notMatched = rows.filter((r) => !r.empId).length;
    const ok = await attempt(() => api.bulkAdd('trainings', items, `Upload ${fileName}: ${added} training(s) added, ${updated} updated, ${notMatched} name(s) not matched.`),
      `${added} training(s) added, ${updated} updated.`);
    setBusy(false);
    if (ok) onClose();
  }

  function template() {
    if (mode === 'attendance') downloadXlsx('Training attendance template.xlsx', [{ name: 'Attendance', rows: [['Employee'], ['DELA CRUZ, JUAN A.'], ['SANTOS, MARIA B.']] }]);
    else downloadXlsx('Trainings upload template.xlsx', [{ name: 'Trainings', rows: [
      ['Employee', 'Title of Training / L&D Intervention', 'From', 'To', 'No. of Hours', 'Type of L&D', 'Conducted / Sponsored by', 'Remarks'],
      ['DELA CRUZ, JUAN A.', 'Records Management Seminar', '03/15/2026', '03/16/2026', 16, 'Technical', 'CSC Regional Office XI', ''],
    ] }]);
  }

  const setEmp = (i, id) => setRows(rows.map((r) => (r.i === i ? { ...r, empId: id, score: 1 } : r)));
  const ready = rows ? rows.filter((r) => !problem(r)).length : 0;
  const setC = (k) => (e) => setCommon({ ...common, [k]: e.target.value });

  return (
    <Modal title="Upload trainings" onClose={onClose} wide>
      <div className="tabs">
        <button className={mode === 'records' ? 'on' : ''} onClick={() => setMode('records')}>Training records (one row per training)</button>
        <button className={mode === 'attendance' ? 'on' : ''} onClick={() => setMode('attendance')}>Attendance list (one training, many employees)</button>
      </div>
      <p className="small muted">
        {mode === 'records'
          ? 'Use a .xlsx or .csv file with the columns Employee, Title, From, To, No. of Hours, Type of L&D, Conducted by and Remarks (the same columns as the Trainings tab of the workbook).'
          : 'Use a .xlsx or .csv file that lists the attendees’ names (one per row, under a heading such as “Employee” or “Name”). Type the training details below; they are given to everyone on the list.'}
        {' '}Names spelled a little differently are matched to the nearest employee; check those marked “close”. A training already recorded for the same employee, title and start date is updated, not added twice.
      </p>

      {mode === 'attendance' && (
        <div className="fields" style={{ marginBottom: 6 }}>
          <label className="f" style={{ gridColumn: '1 / -1' }}><span>Title of training / L&amp;D intervention *</span><input value={common.title} onChange={setC('title')} /></label>
          <label className="f"><span>From *</span><input type="date" value={common.from} onChange={setC('from')} /></label>
          <label className="f"><span>To</span><input type="date" value={common.to} onChange={setC('to')} /></label>
          <label className="f"><span>No. of hours</span><input type="number" value={common.hours} onChange={setC('hours')} /></label>
          <label className="f"><span>Type of L&amp;D</span><select value={common.ldType} onChange={setC('ldType')}><option value="">—</option>{TRAINING_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Conducted / sponsored by</span><input value={common.sponsor} onChange={setC('sponsor')} /></label>
        </div>
      )}

      <div className="row" style={{ marginBottom: 12 }}>
        <label className="btn primary">{rows ? 'Choose another file…' : 'Choose file…'}<input type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { e.target.files[0] && read(e.target.files[0]); e.target.value = ''; }} /></label>
        <button onClick={template}>Download template</button>
        {fileName && <span className="small muted">{fileName}</span>}
      </div>

      {rows && (
        <>
          <p><b>{rows.length}</b> rows · <b>{rows.filter((r) => r.empId && r.score >= 0.97).length}</b> exact · <b>{rows.filter((r) => r.empId && r.score < 0.97).length}</b> close · <b style={{ color: 'var(--bad)' }}>{rows.filter((r) => !r.empId).length}</b> not matched · <b>{ready}</b> ready to save</p>
          <div className="tablewrap" style={{ maxHeight: 380 }}>
            <table>
              <thead><tr><th>Name in file</th><th>Employee record</th><th>Training</th><th>Dates</th><th className="num">Hours</th><th>Status</th></tr></thead>
              <tbody>{rows.map((r) => {
                const f = final(r); const p = problem(r);
                return (
                  <tr key={r.i}>
                    <td>{r.name}</td>
                    <td style={{ minWidth: 250 }}><EmpPicker employees={employees} value={r.empId} onPick={(e) => setEmp(r.i, e.id)} placeholder={r.guess ? `Nearest: ${r.guess}` : 'Pick employee'} /></td>
                    <td className="small">{f.title}{f.sponsor && <div className="muted">{f.sponsor}</div>}</td>
                    <td className="small nowrap">{hr.fmtDate(f.from)}{f.to && f.to !== f.from ? ` – ${hr.fmtDate(f.to)}` : ''}</td>
                    <td className="num">{f.hours}</td>
                    <td>{p ? <span className="pill bad">{p}</span> : r.score >= 0.97 ? <span className="pill ok">ready</span> : <span className="pill warn">close {Math.round(r.score * 100)}%</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" disabled={busy || !ready} onClick={save}>{busy ? 'Saving…' : `Save ${ready} training record(s)`}</button>
            {rows.length - ready > 0 && <span className="small muted">{rows.length - ready} row(s) will be skipped until fixed.</span>}
          </div>
        </>
      )}
    </Modal>
  );
}
