'use client';
import { useEffect, useState } from 'react';
import { useHR, api, saveSettings, loadCollection } from '@/lib/client';
import { PageHead, Loading, attempt, toast } from '@/components/ui';
import { parseWorkbook } from '@/lib/importer';
import { DEFAULT_SETTINGS } from '@/lib/fields';
import IghrUpload from '@/components/IghrUpload';
import ExcelUpdate from '@/components/ExcelUpdate';
import MiddleNames from '@/components/MiddleNames';

const TEXT = [
  ['agency', 'Agency / office name'], ['lguName', 'LGU name (letterhead)'], ['province', 'Province (letterhead)'], ['hrmoName', 'Office name (letterhead)'],
  ['certSignatoryName', 'Certificates – signatory name'], ['certSignatoryPosition', 'Certificates – signatory position'],
  ['preparedBy', 'Reports – prepared by'], ['preparedByPosition', 'Reports – prepared by (position)'],
  ['certifiedBy', 'Reports – certified correct by'], ['certifiedByPosition', 'Reports – certified correct by (position)'],
  ['notedBy', 'Reports – noted by'], ['notedByPosition', 'Reports – noted by (position)'],
  ['srSignatoryName', 'Service Record – certified correct by (blank = certificates signatory)'], ['srSignatoryPosition', 'Service Record – signatory position'],
];
const IMPORTS = [['employees', 'Employee Records'], ['plantilla', 'Plantilla Items'], ['ipcr', 'IPCR Ratings'], ['trainings', 'Trainings'], ['service', 'Service History'], ['changelog', 'Change Log (history)']];

export default function Settings() {
  const { settings, loading, error, employees } = useHR();
  const [s, setS] = useState(null);
  const [wb, setWb] = useState(null);
  const [pickC, setPickC] = useState({});
  const [replace, setReplace] = useState(true);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (!loading) setS(settings); }, [loading, settings]);

  async function readFile(f) {
    setBusy('Reading the workbook…');
    try {
      const d = await parseWorkbook(f);
      setWb(d);
      setPickC(Object.fromEntries(IMPORTS.map(([k]) => [k, d[k].length > 0])));
      if (!d.employees.length) toast('No “Employee Records” tab with a “Name of the Employee” column was found in this file.', true);
    } catch (e) { toast('Could not read the file: ' + e.message, true); }
    setBusy('');
  }

  async function runImport() {
    if (employees.length && replace && !confirm('This replaces the records already in the system with the ones in the workbook. Continue?')) return;
    for (const [k, label] of IMPORTS) {
      if (!pickC[k]) continue;
      setBusy(`Saving ${label} (${wb[k].length})…`);
      const ok = await attempt(() => api.importCollection(k, wb[k], replace));
      if (ok === undefined) { setBusy(''); return; }
    }
    if (pickC.settings !== false && wb.settings && Object.keys(wb.settings).length) {
      setBusy('Saving settings…');
      await attempt(() => saveSettings({ ...settings, ...wb.settings }));
    }
    setBusy('');
    setWb(null);
    toast('Import finished.');
  }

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

      <MiddleNames />

      <details className="card">
        <summary><b>Import the whole Employees Directory workbook (all tabs, first-time set-up)</b></summary>
        <p className="muted">In Google Sheets open the workbook, choose <b>File → Download → Microsoft Excel (.xlsx)</b>, then pick the downloaded file here. The tabs Employee Records, Plantilla Items, IPCR Ratings, Trainings, Service History, Change Log and the office list on IGHR (CSC) are read. Photos kept in Drive or Canva are not in the file; add them on Photo Import.</p>
        <label className="btn primary">Choose .xlsx file…<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && readFile(e.target.files[0]); e.target.value = ''; }} /></label>
        {wb && (
          <div style={{ marginTop: 14 }}>
            <table style={{ maxWidth: 520 }}>
              <thead><tr><th>Import</th><th>Tab</th><th className="num">Rows found</th></tr></thead>
              <tbody>
                {IMPORTS.map(([k, label]) => (
                  <tr key={k}><td><input type="checkbox" checked={!!pickC[k]} disabled={!wb[k].length} onChange={(e) => setPickC({ ...pickC, [k]: e.target.checked })} /></td><td>{label}</td><td className="num">{wb[k].length}</td></tr>
                ))}
                <tr><td><input type="checkbox" checked={pickC.settings !== false} onChange={(e) => setPickC({ ...pickC, settings: e.target.checked })} /></td><td>Agency details and office list</td><td className="num">{(wb.settings.offices || []).length} offices</td></tr>
              </tbody>
            </table>
            {wb.ipcr.some((r) => !r.employeeId) && <p className="small muted">{wb.ipcr.filter((r) => !r.employeeId).length} IPCR row(s) have names that do not exactly match an employee; you can link them later on the IPCR page.</p>}
            <label className="row" style={{ margin: '10px 0' }}><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace what is already in the system (recommended for the first import)</label>
            <button className="primary" disabled={!!busy} onClick={runImport}>Import now</button>
          </div>
        )}
      </details>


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
