'use client';
import { useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { Modal, EmpPicker, attempt } from '@/components/ui';
import { parseServiceRecordFile, matchRecordToEmployee, rowWarnings, orderWarnings, srDate, sortRows } from '@/lib/servicerecord';
import { longDate } from '@/lib/hr';

const RAW_SKIP = ['age', 'yearsLgu', 'yearsPerm', 'officeFull', 'stationFull'];

export default function ServiceRecordUpload({ onClose, onDone }) {
  const { employees, asOf } = useHR();
  const service = useCollection('service');
  const [recs, setRecs] = useState(null);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(null);

  async function read(files) {
    setBusy('Reading…');
    const out = [];
    for (const f of files) {
      try {
        for (const rec of await parseServiceRecordFile(f)) {
          const m = matchRecordToEmployee(rec, employees);
          const ow = orderWarnings(rec.rows);
          const rows = rec.rows.map((r) => ({ ...r, warnings: [...rowWarnings(r, asOf), ...(ow.has(r) ? [ow.get(r)] : [])] }));
          out.push({ key: `${f.name}|${rec.sheet}`, file: f.name, ...rec, rows, ...m, replace: true, saveInfo: true });
        }
      } catch (e) { out.push({ key: f.name, file: f.name, error: e.message, rows: [] }); }
    }
    setRecs(out);
    setBusy('');
  }

  const set = (key, patch) => setRecs(recs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const existingCount = (empId) => (service.rows || []).filter((r) => r.employeeId === empId).length;

  async function save() {
    const ready = recs.filter((r) => r.empId && r.rows.length);
    if (!ready.length) return;
    setBusy('Saving…');
    for (const rec of ready) {
      const emp = employees.find((e) => e.id === rec.empId);
      const items = rec.rows.map(({ warnings, ...r }) => ({ ...r, employeeId: emp.id, employee: emp.name, source: rec.file }));
      const ok = await attempt(() => api.bulkAdd('service', items,
        `Service Record upload (${rec.file}): ${items.length} line(s) for ${emp.name}${rec.replace ? ', replacing the previous lines' : ''}`, rec.replace ? [emp.id] : []));
      if (ok === undefined) { setBusy(''); return; }
      if (rec.saveInfo) {
        const patch = {};
        if (rec.placeOfBirth && !emp.placeOfBirth) patch.placeOfBirth = rec.placeOfBirth;
        if (rec.maiden && !emp.maidenName) patch.maidenName = rec.maiden;
        if (rec.middle && rec.middle.length > 2 && !emp.cscMiddle) patch.cscMiddle = rec.middle.toUpperCase();
        if (rec.birth && !emp.birthdate) patch.birthdate = rec.birth;
        if (Object.keys(patch).length) {
          const raw = Object.fromEntries(Object.entries(emp).filter(([k]) => !RAW_SKIP.includes(k) && k !== 'id'));
          await attempt(() => api.update('employees', emp.id, { ...raw, ...patch }));
        }
      }
    }
    setBusy('');
    onDone && onDone(ready[0].empId);
    onClose();
  }

  const ready = recs ? recs.filter((r) => r.empId && r.rows.length).length : 0;

  return (
    <Modal title="Upload Service Record files" onClose={onClose} wide>
      <p className="small muted">Choose one or more filled Service Record files (.xlsx) laid out like the HRMO template. Each sheet that looks like a Service Record is read: the name, birthday, place of birth and every line of service. Check the matched employee and the lines marked for checking before saving.</p>
      <label className="btn primary" style={{ marginBottom: 12 }}>{recs ? 'Choose other files…' : 'Choose files…'}
        <input type="file" accept=".xlsx,.xls" multiple hidden onChange={(e) => { e.target.files.length && read([...e.target.files]); e.target.value = ''; }} />
      </label>
      {busy && <p className="muted">{busy}</p>}
      {recs && recs.length === 0 && <div className="note warn">No sheet in these files looks like a Service Record (a “SURNAME” label and a “FROM / TO” table).</div>}
      {recs && recs.map((r) => {
        const flagged = r.rows.filter((x) => x.warnings.length).length;
        const emp = employees.find((e) => e.id === r.empId);
        const have = r.empId ? existingCount(r.empId) : 0;
        return (
          <div key={r.key} className="card" style={{ marginBottom: 10 }}>
            {r.error ? <div className="note bad">{r.file}: {r.error}</div> : (<>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <b>{r.surname}, {r.given} {r.middle}</b> <span className="muted small">· {r.file}{r.sheet !== 'Sheet1' ? ` / ${r.sheet}` : ''}</span>
                  <div className="small muted">Born {r.birth ? longDate(r.birth) : '—'} · {r.placeOfBirth || 'no place of birth'} · <b>{r.rows.length}</b> line(s){flagged ? <> · <span style={{ color: 'var(--warn)' }}>{flagged} to check</span></> : ''}</div>
                </div>
                {!r.empId ? <span className="pill bad">employee not matched</span> : r.score >= 0.97 ? <span className="pill ok">matched</span> : <span className="pill warn">close match {Math.round(r.score * 100)}%</span>}
              </div>
              <label className="f" style={{ marginTop: 8 }}><span>Employee in records</span>
                <EmpPicker employees={employees} value={r.empId} onPick={(e) => set(r.key, { empId: e.id, score: 1 })} placeholder={r.guess ? `Nearest: ${r.guess}` : 'Pick employee'} />
              </label>
              {emp && (
                <div className="row small" style={{ gap: 16 }}>
                  <label className="row"><input type="checkbox" checked={r.replace} onChange={(e) => set(r.key, { replace: e.target.checked })} /> Replace the {have} line(s) already recorded for this employee</label>
                  <label className="row"><input type="checkbox" checked={r.saveInfo} onChange={(e) => set(r.key, { saveInfo: e.target.checked })} /> Also fill in place of birth / maiden name / full middle name if blank</label>
                </div>
              )}
              <button className="link sm" style={{ marginTop: 6 }} onClick={() => setOpen(open === r.key ? null : r.key)}>{open === r.key ? 'Hide lines' : 'Show lines'}</button>
              {open === r.key && (
                <div className="tablewrap" style={{ maxHeight: 320, marginTop: 6 }}>
                  <table>
                    <thead><tr><th>From</th><th>To</th><th>Designation</th><th>Status</th><th>Salary</th><th>Station</th><th>Check</th></tr></thead>
                    <tbody>{sortRows(r.rows).map((x, i) => (
                      <tr key={i} style={x.warnings.length ? { background: 'var(--warn-soft)' } : undefined}>
                        <td className="nowrap">{srDate(x.from, x.fromText)}</td><td className="nowrap">{srDate(x.to, x.toText)}</td>
                        <td>{x.designation}{x.remarks && <div className="small muted">{x.remarks}</div>}</td><td>{x.status}</td><td className="nowrap">{x.salary}</td><td>{x.station}</td>
                        <td className="small" style={{ color: 'var(--warn)' }}>{x.warnings.join('; ')}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </>)}
          </div>
        );
      })}
      {recs && recs.length > 0 && (
        <div className="row">
          <button className="primary" disabled={!ready || !!busy} onClick={save}>Save {ready} Service Record(s)</button>
          {recs.length - ready > 0 && <span className="small muted">{recs.length - ready} file(s) will be skipped until an employee is picked.</span>}
        </div>
      )}
    </Modal>
  );
}
