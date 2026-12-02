'use client';
import { useState } from 'react';
import RecordsPage from '@/components/RecordsPage';
import { useHR, useCollection, api } from '@/lib/client';
import { Modal, EmpPicker, attempt } from '@/components/ui';
import { RATING_PERIODS } from '@/lib/fields';
import { parseCsvRatings } from '@/lib/importer';

function downloadCsv(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'IPCR upload template.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
import * as hr from '@/lib/hr';

const thisYear = () => hr.todayISO().slice(0, 4);
const thisPeriod = () => (Number(hr.todayISO().slice(5, 7)) <= 6 ? 'July-December' : 'January-June');

const FIELDS = [
  { key: 'period', label: 'Rating period', type: 'select', options: RATING_PERIODS, required: true },
  { key: 'year', label: 'Year', required: true },
  { key: 'rating', label: 'Numerical rating', type: 'number', required: true, hint: (r) => hr.adjectival(r.rating) || '5.0 O · 4.0–4.99 VS · 3.0–3.99 S · 2.0–2.99 US · 1.0–1.99 P' },
  { key: 'remarks', label: 'Remarks (optional)', wide: true },
];
const stamp = () => new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila', month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const prepare = (d, e) => ({ ...d, office: e.officeFull || e.office || '', rating: d.rating === '' ? '' : Number(d.rating).toFixed(3), recorded: d.recorded || stamp() });
const sortRows = (r) => [...r].sort((a, b) => `${b.year}${b.period === 'July-December' ? 2 : 1}`.localeCompare(`${a.year}${a.period === 'July-December' ? 2 : 1}`) || String(a.emp?.name || a.employee).localeCompare(String(b.emp?.name || b.employee)));

function Upload({ onClose }) {
  const { employees } = useHR();
  const ipcr = useCollection('ipcr');
  const [period, setPeriod] = useState(thisPeriod());
  const [year, setYear] = useState(thisYear());
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);

  async function read(file) {
    const text = await file.text();
    const grid = (await parseCsvRatings(text)).filter((r) => r.some((c) => String(c).trim()));
    const head = (grid[0] || []).map((h) => String(h).toLowerCase());
    const hasHead = head.some((h) => /employee|name/.test(h));
    const col = (re, dflt) => { const i = head.findIndex((h) => re.test(h)); return hasHead && i >= 0 ? i : dflt; };
    const ci = { name: col(/employee|name/, 0), rating: col(/rating|numerical|score/, 1), period: col(/period/, -1), year: col(/^year/, -1), remarks: col(/remark/, -1) };
    const out = (hasHead ? grid.slice(1) : grid).map((r, i) => {
      const name = String(r[ci.name] || '').trim().toUpperCase();
      const m = hr.bestMatch(name, employees);
      const ok = m.score >= 0.84;
      return {
        i, name, rating: String(r[ci.rating] ?? '').trim(),
        period: ci.period >= 0 && r[ci.period] ? String(r[ci.period]).trim() : '', year: ci.year >= 0 && r[ci.year] ? String(r[ci.year]).trim() : '',
        remarks: ci.remarks >= 0 ? String(r[ci.remarks] || '') : '',
        empId: ok ? m.emp.id : '', score: m.score, guess: m.emp ? m.emp.name : '',
      };
    }).filter((r) => r.name);
    setRows(out);
  }

  async function save() {
    const existing = ipcr.rows || [];
    const items = [];
    let added = 0, updated = 0;
    for (const r of rows) {
      if (!r.empId || r.rating === '' || isNaN(Number(r.rating))) continue;
      const e = employees.find((x) => x.id === r.empId);
      const p = r.period || period, y = r.year || year;
      const old = existing.find((x) => x.employeeId === e.id && x.period === p && String(x.year) === String(y));
      old ? updated++ : added++;
      items.push({ ...(old || {}), id: old ? old.id : undefined, employeeId: e.id, employee: e.name, office: e.officeFull || e.office, period: p, year: y, rating: Number(r.rating).toFixed(3), remarks: r.remarks || old?.remarks || '', recorded: stamp() });
    }
    if (!items.length) { alert('No rows with a matched employee and a valid rating.'); return; }
    setBusy(true);
    const fuzzy = rows.filter((r) => r.empId && r.score < 0.97).length;
    const notMatched = rows.filter((r) => !r.empId).length;
    const ok = await attempt(() => api.bulkAdd('ipcr', items, `CSV upload: ${added} rating(s) added, ${updated} updated, ${fuzzy} misspelled name(s) matched to the nearest employee, ${notMatched} not matched.`),
      `${added} rating(s) added, ${updated} updated.`);
    setBusy(false);
    if (ok) onClose();
  }

  const setEmp = (i, id) => setRows(rows.map((r) => (r.i === i ? { ...r, empId: id, score: 1 } : r)));

  return (
    <Modal title="Upload ratings from a .csv file" onClose={onClose} wide>
      <p className="small muted">The file needs one row per employee with the employee&rsquo;s name and numerical rating (columns &ldquo;Employee&rdquo; and &ldquo;Numerical Rating&rdquo;; &ldquo;Rating Period&rdquo;, &ldquo;Year&rdquo; and &ldquo;Remarks&rdquo; are optional). Names that are spelled a little differently are matched to the nearest employee; check those marked &ldquo;close&rdquo;. A rating for the same employee, period and year replaces the old one.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <label className="f" style={{ marginBottom: 0 }}><span>Rating period (if not in the file)</span><select value={period} onChange={(e) => setPeriod(e.target.value)}>{RATING_PERIODS.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="f" style={{ marginBottom: 0, width: 100 }}><span>Year</span><input value={year} onChange={(e) => setYear(e.target.value)} /></label>
        <label className="f" style={{ marginBottom: 0 }}><span>CSV file</span><input type="file" accept=".csv,text/csv,.txt" onChange={(e) => e.target.files[0] && read(e.target.files[0])} /></label>
        <button className="sm" onClick={() => downloadCsv(`Employee,Numerical Rating,Rating Period,Year,Remarks\n"DELA CRUZ, JUAN A.",4.500,${period},${year},\n`)}>Download the CSV template</button>
      </div>
      {rows && (
        <>
          <p><b>{rows.length}</b> rows · <b>{rows.filter((r) => r.empId && r.score >= 0.97).length}</b> exact · <b>{rows.filter((r) => r.empId && r.score < 0.97).length}</b> close · <b style={{ color: 'var(--bad)' }}>{rows.filter((r) => !r.empId).length}</b> not matched</p>
          <div className="tablewrap" style={{ maxHeight: 360 }}>
            <table>
              <thead><tr><th>Name in file</th><th>Rating</th><th>Employee record</th><th>Match</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.i}>
                  <td>{r.name}</td><td className="num">{r.rating}</td>
                  <td style={{ minWidth: 260 }}><EmpPicker employees={employees} value={r.empId} onPick={(e) => setEmp(r.i, e.id)} placeholder={r.guess ? `Nearest: ${r.guess}` : 'Pick employee'} /></td>
                  <td>{!r.empId ? <span className="pill bad">not matched</span> : r.score >= 0.97 ? <span className="pill ok">exact</span> : <span className="pill warn">close {Math.round(r.score * 100)}%</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 12 }}><button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save ratings'}</button></div>
        </>
      )}
    </Modal>
  );
}

export default function IPCR() {
  const [up, setUp] = useState(false);
  return (
    <>
      <RecordsPage collection="ipcr" title="IPCR Ratings" exportName="IPCR Ratings"
        sub="One row per employee per rating period. The office is taken from the employee record and the adjectival rating fills in by itself."
        fields={FIELDS} prepare={prepare} sortRows={sortRows} defaults={() => ({ period: thisPeriod(), year: thisYear() })}
        toolbar={<button onClick={() => setUp(true)}>Upload .csv</button>}
        columns={[
          { key: 'office', label: 'Office' },
          { key: 'period', label: 'Rating period' },
          { key: 'year', label: 'Year' },
          { key: 'rating', label: 'Rating', num: true, sort: (r) => hr.num(r.rating) },
          { key: 'adj', label: 'Adjectival', sort: (r) => hr.num(r.rating), render: (r) => hr.adjectival(r.rating) },
          { key: 'remarks', label: 'Remarks' },
          { key: 'recorded', label: 'Recorded' },
        ]} />
      {up && <Upload onClose={() => setUp(false)} />}
    </>
  );
}
