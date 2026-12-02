'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useHR, saveSettings } from '@/lib/client';
import { PageHead, Loading, attempt } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

const TABS = [['plantilla', 'IGHR Plantilla'], ['casual', 'IGHR Casual-Contractual'], ['jocos', 'IGHR JO-COS']];

export default function IGHR() {
  const { employees, settings, asOf, loading, error } = useHR();
  const [tab, setTab] = useState('plantilla');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [s, setS] = useState(null);
  useEffect(() => { if (!loading) setS({ agency: settings.agency, cscRO: settings.cscRO, areaCode: settings.areaCode, areaType: settings.areaType, asOf: settings.asOf }); }, [loading, settings]);

  const lists = useMemo(() => hr.ighrLists(employees, settings, asOf), [employees, settings, asOf]);
  if (loading || error || !s) return <Loading error={error} />;

  const rows = lists[tab].filter((r) => !onlyMissing || r.missing.length);
  const heads = hr.IGHR_HEADERS[tab];

  function exportAll() {
    const titleRows = (name) => [[`INVENTORY OF GOVERNMENT HUMAN RESOURCES – ${name}`], [`Agency: ${settings.agency}`], [`CSC Regional Office: ${settings.cscRO}`], [`As of ${hr.longDate(asOf)}`], []];
    downloadXlsx(`IGHR ${settings.agency.slice(0, 40)} ${asOf}.xlsx`, TABS.map(([k, name]) => ({
      name: name.replace('IGHR ', ''),
      rows: [...titleRows(name.replace('IGHR ', '').toUpperCase()), hr.IGHR_HEADERS[k], ...lists[k].map((r) => r.values.map((v) => (v == null ? '' : v)))],
    })).concat([{ name: 'Missing information', rows: [['List', 'Employee', 'Missing'], ...TABS.flatMap(([k, n]) => lists[k].filter((r) => r.missing.length).map((r) => [n, r.emp.name, r.missing.join(', ')]))] }]));
  }

  return (
    <>
      <PageHead title="IGHR (CSC)" sub="CSC Inventory of Government Human Resources. Lists are built from the employee records; blanks are filled from defaults where the CSC rules allow.">
        <button className="primary" onClick={exportAll}>Download the three lists (.xlsx)</button>
      </PageHead>

      <div className="card">
        <h2>Agency details</h2>
        <div className="fields">
          <label className="f"><span>Agency / office name</span><input value={s.agency} onChange={(e) => setS({ ...s, agency: e.target.value })} /></label>
          <label className="f"><span>CSC Regional Office</span><input value={s.cscRO} onChange={(e) => setS({ ...s, cscRO: e.target.value })} /></label>
          <label className="f"><span>Area code (Region)</span><input value={s.areaCode} onChange={(e) => setS({ ...s, areaCode: e.target.value })} /></label>
          <label className="f"><span>Area type</span><input value={s.areaType} onChange={(e) => setS({ ...s, areaType: e.target.value })} /></label>
          <label className="f"><span>&ldquo;As of&rdquo; date (blank = today)</span><input type="date" value={s.asOf || ''} onChange={(e) => setS({ ...s, asOf: e.target.value })} /></label>
        </div>
        <button onClick={() => attempt(() => saveSettings({ ...settings, ...s }), 'Agency details saved.')}>Save agency details</button>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {TABS.map(([k, name]) => {
          const miss = lists[k].filter((r) => r.missing.length).length;
          return <div key={k} className="stat" style={{ cursor: 'pointer', outline: tab === k ? '2px solid var(--brand)' : 'none' }} onClick={() => setTab(k)}>
            <div className="v">{lists[k].length}</div><div className="l">{name} · {miss ? <b style={{ color: 'var(--warn)' }}>{miss} with missing info</b> : 'complete'}</div>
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
      <p className="small muted">The download uses the CSC column headings and order. If the CSC gives you its official template file, copy the rows into it.</p>
    </>
  );
}
