'use client';
import { useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, EmpPicker, attempt } from '@/components/ui';
import { resizeImage } from '@/lib/photo';
import * as hr from '@/lib/hr';

// "DELA CRUZ, JUAN A.jpg", "juan_a_dela_cruz.png", "DELA CRUZ JUAN - 377.jpeg" → a name to match
function nameFromFile(fn) {
  return fn.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').replace(/\s*-\s*\d+$/, '').replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

export default function PhotoImport() {
  const { employees, loading, error } = useHR();
  const photos = useCollection('photos');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const has = new Set((photos.rows || []).map((p) => p.id));

  async function pick(files) {
    setBusy(true);
    const out = [];
    for (const f of files) {
      try {
        const src = await resizeImage(f);
        const nm = nameFromFile(f.name);
        const m = hr.bestMatch(nm, employees);
        out.push({ key: f.name + out.length, file: f.name, src, empId: m.score >= 0.84 ? m.emp.id : '', score: m.score, guess: m.emp?.name || '' });
      } catch (e) { out.push({ key: f.name, file: f.name, error: e.message }); }
    }
    setRows(out);
    setBusy(false);
  }

  async function save() {
    const ready = rows.filter((r) => r.empId && r.src);
    if (!ready.length) return;
    setBusy(true);
    const items = ready.map((r) => ({ id: r.empId, src: r.src, employee: employees.find((e) => e.id === r.empId)?.name || '' }));
    const ok = await attempt(() => api.importCollection('photos', items, false), `${items.length} photo(s) saved.`);
    setBusy(false);
    if (ok) setRows(rows.filter((r) => !r.empId));
  }

  if (loading || error) return <Loading error={error} />;
  const ready = rows.filter((r) => r.empId && r.src).length;
  const withPhoto = employees.filter((e) => hr.isActive(e) && has.has(e.id)).length;

  return (
    <>
      <PageHead title="Photo Import" sub="Add many employee photos at once. Name each picture file after the employee (for example “DELA CRUZ, JUAN A.jpg”); files are matched to the closest name and shrunk before saving.">
        <label className="btn primary">Choose pictures…<input type="file" accept="image/*" multiple hidden onChange={(e) => { pick([...e.target.files]); e.target.value = ''; }} /></label>
      </PageHead>
      <div className="note">{withPhoto} of {employees.filter(hr.isActive).length} active employees have a photo. Single photos can also be uploaded from each profile on Employee Search.</div>
      {busy && <p className="muted">Working…</p>}
      {rows.length > 0 && (
        <div className="card">
          <div className="cardhead">
            <b>{rows.length} picture(s) · {ready} ready to save</b>
            <div className="row"><button onClick={() => setRows([])}>Clear</button><button className="primary" disabled={!ready || busy} onClick={save}>Save {ready} photo(s)</button></div>
          </div>
          <div className="tablewrap tall">
            <table>
              <thead><tr><th>Picture</th><th>File name</th><th>Employee</th><th>Match</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.key}>
                  <td>{r.src ? <img src={r.src} alt="" style={{ width: 54, height: 64, objectFit: 'cover', borderRadius: 6 }} /> : <span className="pill bad">unreadable</span>}</td>
                  <td className="small">{r.file}{r.error && <div style={{ color: 'var(--bad)' }}>{r.error}</div>}</td>
                  <td style={{ minWidth: 280 }}>{r.src && <EmpPicker employees={employees} value={r.empId} placeholder={r.guess ? `Nearest: ${r.guess}` : 'Pick employee'} onPick={(e) => setRows(rows.map((x) => (x.key === r.key ? { ...x, empId: e.id, score: 1 } : x)))} />}
                    {r.empId && has.has(r.empId) && <small className="muted">Already has a photo – will be replaced</small>}</td>
                  <td>{!r.empId ? <span className="pill bad">not matched</span> : r.score >= 0.97 ? <span className="pill ok">exact</span> : <span className="pill warn">close {Math.round(r.score * 100)}%</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
