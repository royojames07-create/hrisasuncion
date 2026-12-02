'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useHR, saveSettings } from '@/lib/client';
import { PageHead, Loading, attempt, toast } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import { downloadIghrPlantilla, downloadIghrCasual, downloadIghrJocos } from '@/lib/ighrxlsx';
import * as hr from '@/lib/hr';

const TABS = [['plantilla', 'IGHR Plantilla'], ['casual', 'IGHR Casual-Contractual'], ['jocos', 'IGHR JO-COS']];

export default function IGHR() {
  const { employees, settings, asOf, loading, error } = useHR();
  const [tab, setTab] = useState('plantilla');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState('');
  const KEYS = ['agency', 'cscRO', 'cscFieldOffice', 'areaCode', 'areaType', 'asOf', 'agencyEmail', 'headOfOffice', 'hrmoFocalLast', 'hrmoFocalFirst', 'hrmoFocalMiddle', 'hrmoFocalSex', 'hrmoFocalPosition', 'hrmoFocalStatus', 'hrmoContact', 'hrmoEmail'];
  useEffect(() => { if (!loading) setS(Object.fromEntries(KEYS.map((k) => [k, settings[k] || '']))); }, [loading, settings]); // eslint-disable-line

  const lists = useMemo(() => hr.ighrLists(employees, settings, asOf), [employees, settings, asOf]);
  if (loading || error || !s) return <Loading error={error} />;

  const rows = lists[tab].filter((r) => !onlyMissing || r.missing.length);
  const heads = hr.IGHR_HEADERS[tab];

  async function download(which) {
    const jobs = which === 'all' ? ['plantilla', 'casual', 'jocos'] : [which];
    const fn = { plantilla: downloadIghrPlantilla, casual: downloadIghrCasual, jocos: downloadIghrJocos };
    for (const j of jobs) {
      setBusy(`Preparing ${TABS.find((t) => t[0] === j)[1]}…`);
      const n = await attempt(() => fn[j](employees, settings, asOf));
      if (n === undefined) break;
      toast(`${TABS.find((t) => t[0] === j)[1]}: ${n} employee(s) written to the CSC template.`);
    }
    setBusy('');
  }

  function exportMissing() {
    downloadXlsx(`IGHR missing information ${asOf}.xlsx`, [{ name: 'Missing information', rows: [['List', 'Employee', 'Missing'], ...TABS.flatMap(([k, n]) => lists[k].filter((r) => r.missing.length).map((r) => [n, r.emp.name, r.missing.join(', ')]))] }]);
  }



  return (
    <>
      <PageHead title="IGHR (CSC)" sub="CSC Inventory of Government Human Resources. Lists are built from the employee records; blanks are filled from defaults where the CSC rules allow.">
        <button className="primary" disabled={!!busy} onClick={() => download('all')}>Download all three CSC templates</button>
        <button disabled={!!busy} onClick={exportMissing}>Missing-information list</button>
      </PageHead>

      <div className="card">
        <h2>Agency details</h2>
        <div className="fields">
          <label className="f"><span>Agency / office name</span><input value={s.agency} onChange={(e) => setS({ ...s, agency: e.target.value })} /></label>
          <label className="f"><span>CSC Regional Office</span><input value={s.cscRO} onChange={(e) => setS({ ...s, cscRO: e.target.value })} /></label>
          <label className="f"><span>Area code (Region)</span><input value={s.areaCode} onChange={(e) => setS({ ...s, areaCode: e.target.value })} /></label>
          <label className="f"><span>Area type</span><input value={s.areaType} onChange={(e) => setS({ ...s, areaType: e.target.value })} /></label>
          <label className="f"><span>&ldquo;As of&rdquo; date (blank = today)</span><input type="date" value={s.asOf || ''} onChange={(e) => setS({ ...s, asOf: e.target.value })} /></label>
          <label className="f"><span>CSC Field Office</span><input value={s.cscFieldOffice} onChange={(e) => setS({ ...s, cscFieldOffice: e.target.value })} /></label>
        </div>
        <h3 style={{ marginTop: 6 }}>HRMO Account Update Form <span className="small muted" style={{ textTransform: 'none', letterSpacing: 0 }}>(first sheet of the plantilla template)</span></h3>
        <div className="fields">
          <label className="f"><span>Agency official email address</span><input value={s.agencyEmail} onChange={(e) => setS({ ...s, agencyEmail: e.target.value })} /></label>
          <label className="f"><span>Current head of office (blank = Reports “Noted by”)</span><input value={s.headOfOffice} onChange={(e) => setS({ ...s, headOfOffice: e.target.value })} placeholder={settings.notedBy} /></label>
          <label className="f"><span>HRMO focal person – last name</span><input value={s.hrmoFocalLast} onChange={(e) => setS({ ...s, hrmoFocalLast: e.target.value })} /></label>
          <label className="f"><span>First name</span><input value={s.hrmoFocalFirst} onChange={(e) => setS({ ...s, hrmoFocalFirst: e.target.value })} /></label>
          <label className="f"><span>Middle name / MI</span><input value={s.hrmoFocalMiddle} onChange={(e) => setS({ ...s, hrmoFocalMiddle: e.target.value })} /></label>
          <label className="f"><span>Sex</span><select value={s.hrmoFocalSex} onChange={(e) => setS({ ...s, hrmoFocalSex: e.target.value })}><option value="">—</option><option>Male</option><option>Female</option></select></label>
          <label className="f"><span>Position</span><input value={s.hrmoFocalPosition} onChange={(e) => setS({ ...s, hrmoFocalPosition: e.target.value })} /></label>
          <label className="f"><span>Status of employment</span><input value={s.hrmoFocalStatus} onChange={(e) => setS({ ...s, hrmoFocalStatus: e.target.value })} placeholder="e.g. Permanent" /></label>
          <label className="f"><span>Contact no.</span><input value={s.hrmoContact} onChange={(e) => setS({ ...s, hrmoContact: e.target.value })} /></label>
          <label className="f"><span>HRMO email address</span><input value={s.hrmoEmail} onChange={(e) => setS({ ...s, hrmoEmail: e.target.value })} /></label>
        </div>
        <button className="primary" onClick={() => attempt(() => saveSettings({ ...settings, ...s }), 'Agency details saved.')}>Save agency details</button>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {TABS.map(([k, name]) => {
          const miss = lists[k].filter((r) => r.missing.length).length;
          return <div key={k} className="stat" style={{ cursor: 'pointer', outline: tab === k ? '2px solid var(--brand)' : 'none' }} onClick={() => setTab(k)}>
            <div className="v">{lists[k].length}</div><div className="l">{name} · {miss ? <b style={{ color: 'var(--warn)' }}>{miss} with missing info</b> : 'complete'}</div>
            <button className="sm" style={{ marginTop: 8 }} disabled={!!busy} onClick={(ev) => { ev.stopPropagation(); download(k); }}>Download CSC template (.xlsx)</button>
          </div>;
        })}
      </div>

      <div className="card tight">
        <div className="row" style={{ padding: '10px 12px' }}>
          <div className="tabs" style={{ marginBottom: 0, borderBottom: 0 }}>{TABS.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
          <label className="row small"><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> Only employees with missing information</label>
        </div>
        <div className="tablewrap tall">
          <table>
            <thead><tr><th>Employee (records)</th><th>Missing</th>{heads.map((h) => <th key={h} className="small">{h.length > 60 ? h.slice(0, 57) + '…' : h}</th>)}</tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={heads.length + 2} className="muted">No employees in this list.</td></tr>}
              {rows.map((r) => (
                <tr key={r.emp.id}>
                  <td className="nowrap"><Link href={`/encode?id=${r.emp.id}`}>{r.emp.name}</Link></td>
                  <td className="small" style={{ color: 'var(--warn)', minWidth: 160 }}>{r.missing.join(', ')}</td>
                  {r.values.map((v, i) => <td key={i} className="small nowrap">{v == null ? '' : String(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {busy && <div className="toast">{busy}</div>}
      <p className="small muted">Downloads are the official CSC templates (revised) with your data written in: the HRMO Account Update Form and Plantilla sheets, the Casual/Contractual list and the JO/COS list. Their guideline and dropdown sheets are kept as issued.</p>
    </>
  );
}
