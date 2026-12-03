'use client';
import { useEffect, useState } from 'react';
import { useHR, api, saveSettings, loadCollection } from '@/lib/client';
import { PageHead, Loading, attempt, toast } from '@/components/ui';
import { DEFAULT_SETTINGS } from '@/lib/fields';
import IghrUpload from '@/components/IghrUpload';
import ExcelUpdate from '@/components/ExcelUpdate';

const TEXT = [
  ['agency', 'Agency / office name'], ['lguName', 'LGU name (letterhead)'], ['province', 'Province (letterhead)'], ['hrmoName', 'Office name (letterhead)'],
  ['certSignatoryName', 'Certificates – signatory name'], ['certSignatoryPosition', 'Certificates – signatory position'],
  ['preparedBy', 'Reports – prepared by'], ['preparedByPosition', 'Reports – prepared by (position)'],
  ['certifiedBy', 'Reports – certified correct by'], ['certifiedByPosition', 'Reports – certified correct by (position)'],
  ['notedBy', 'Reports – noted by'], ['notedByPosition', 'Reports – noted by (position)'],
  ['srSignatoryName', 'Service Record – certified correct by (blank = certificates signatory)'], ['srSignatoryPosition', 'Service Record – signatory position'],
];

export default function Settings() {
  const { settings, loading, error, employees } = useHR();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (!loading) setS(settings); }, [loading, settings]);

  async function backup() {
    setBusy('Preparing backup…');
    const out = { exportedAt: new Date().toISOString() };
    for (const c of ['employees', 'plantilla', 'ipcr', 'trainings', 'service', 'settings', 'changelog']) out[c] = await loadCollection(c, true);
    const url = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `HRIS backup ${out.exportedAt.slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBusy('');
  }
  async function restore(f) {
    let d;
    try { d = JSON.parse(await f.text()); } catch { toast('That is not a backup file.', true); return; }
    if (!Array.isArray(d.employees)) { toast('That is not a backup file.', true); return; }
    if (!confirm(`Restore the backup from ${d.exportedAt || 'unknown date'}? Records in the system will be replaced (photos are kept).`)) return;
    for (const c of ['employees', 'plantilla', 'ipcr', 'trainings', 'service', 'settings', 'changelog']) {
      if (!Array.isArray(d[c])) continue;
      setBusy(`Restoring ${c}…`);
      if ((await attempt(() => api.importCollection(c, d[c], true))) === undefined) { setBusy(''); return; }
    }
    setBusy(''); toast('Backup restored.');
  }

  if (loading || error || !s) return <Loading error={error} />;
  const setOffice = (i, k, v) => setS({ ...s, offices: s.offices.map((o, j) => (j === i ? { ...o, [k]: v } : o)) });

  return (
    <>
      <PageHead title="Settings & Import" />
      {busy && <div className="note warn">{busy}</div>}

      <ExcelUpdate />

      <IghrUpload />



      <div className="card">
        <h2>Agency, letterhead and signatories</h2>
        <div className="fields">
          {TEXT.map(([k, label]) => <label key={k} className="f"><span>{label}</span><input value={s[k] || ''} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>)}
          <label className="f"><span>CSC Regional Office</span><input value={s.cscRO || ''} onChange={(e) => setS({ ...s, cscRO: e.target.value })} /></label>
          <label className="f"><span>Area code / area type</span><div className="row" style={{ flexWrap: 'nowrap' }}><input value={s.areaCode || ''} onChange={(e) => setS({ ...s, areaCode: e.target.value })} /><input value={s.areaType || ''} onChange={(e) => setS({ ...s, areaType: e.target.value })} /></div></label>
          <label className="f"><span>&ldquo;As of&rdquo; date for counts (blank = today)</span><input type="date" value={s.asOf || ''} onChange={(e) => setS({ ...s, asOf: e.target.value })} /></label>
        </div>
        <div className="row"><button className="primary" onClick={() => attempt(() => saveSettings(s), 'Settings saved.')}>Save settings</button>
          <button onClick={() => setS({ ...DEFAULT_SETTINGS, offices: s.offices })}>Reset to defaults</button></div>
      </div>

      <div className="card">
        <div className="cardhead"><h2 style={{ margin: 0 }}>Offices</h2><button className="sm" onClick={() => setS({ ...s, offices: [...s.offices, { code: '', name: '' }] })}>Add office</button></div>
        <p className="small muted">The code is what is stored in each employee record (Present Office Assignment / Official Station); the full name appears on reports and the IGHR.</p>
        <div className="tablewrap" style={{ maxHeight: 420 }}>
          <table>
            <thead><tr><th style={{ width: 220 }}>Code</th><th>Full name</th><th className="num">Employees</th><th></th></tr></thead>
            <tbody>{s.offices.map((o, i) => (
              <tr key={i}>
                <td><input value={o.code} onChange={(e) => setOffice(i, 'code', e.target.value)} /></td>
                <td><input value={o.name} onChange={(e) => setOffice(i, 'name', e.target.value)} /></td>
                <td className="num">{employees.filter((e) => e.office === o.code).length}</td>
                <td><button className="sm danger" onClick={() => setS({ ...s, offices: s.offices.filter((_, j) => j !== i) })}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <button className="primary" style={{ marginTop: 10 }} onClick={() => attempt(() => saveSettings({ ...s, offices: s.offices.filter((o) => o.code && o.name) }), 'Offices saved.')}>Save offices</button>
      </div>

      <div className="card">
        <h2>Backup</h2>
        <p className="muted">Download everything (except photos) as one file to keep a copy outside the system, or restore such a file.</p>
        <div className="row">
          <button onClick={backup}>Download backup (.json)</button>
          <label className="btn">Restore from backup…<input type="file" accept=".json,application/json" hidden onChange={(e) => { e.target.files[0] && restore(e.target.files[0]); e.target.value = ''; }} /></label>
        </div>
      </div>
    </>
  );
}
