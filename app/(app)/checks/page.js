'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR, useCollection } from '@/lib/client';
import { PageHead, Loading, DataTable } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

export default function DataCheck() {
  const { employees, asOf, loading, error } = useHR();
  const plantilla = useCollection('plantilla');
  const [only, setOnly] = useState('');

  const res = useMemo(() => hr.dataChecks(employees, hr.matchPlantilla(plantilla.rows || [], employees)), [employees, plantilla.rows]);
  const rows = only ? res.rows.filter((r) => r.issues.includes(only)) : res.rows;

  if (loading || error) return <Loading error={error} />;
  return (
    <>
      <PageHead title="Data Check" sub="Active employees whose records need attention. Click a name to correct the record.">
        <button onClick={() => downloadXlsx(`Data Check ${asOf}.xlsx`, [{ name: 'Data Check', rows: [['Employee', 'Office', 'Employment status', 'What to check'], ...rows.map((r) => [r.emp.name, r.emp.office, r.emp.employmentStatus, r.issues.join('; ')])] }])}>Download .xlsx</button>
      </PageHead>
      <div className="split wide-side">
        <div className="card tight">
          <DataTable rows={rows.map((r) => ({ ...r, id: r.emp.id }))} columns={[
            { key: 'name', label: 'Employee', sort: (r) => r.emp.name, render: (r) => <Link href={`/encode?id=${r.emp.id}`}>{r.emp.name}</Link> },
            { key: 'office', label: 'Office', sort: (r) => r.emp.office, render: (r) => r.emp.office },
            { key: 'es', label: 'Employment status', sort: (r) => r.emp.employmentStatus, render: (r) => r.emp.employmentStatus },
            { key: 'issues', label: 'What to check', sort: (r) => r.issues.length, render: (r) => r.issues.map((i) => <span key={i} className="pill warn" style={{ margin: '0 4px 3px 0' }}>{i}</span>) },
          ]} empty="No problems found." />
        </div>
        <div className="card stick" style={{ position: 'sticky', top: 16 }}>
          <h2>Summary</h2>
          <p className="small muted">{res.rows.length} of {employees.filter(hr.isActive).length} active employees have something to check. Click a line to show only those.</p>
          {res.counts.map((c) => (
            <div key={c.label} className="reminder" style={{ cursor: 'pointer', fontWeight: only === c.label ? 700 : 400 }} onClick={() => setOnly(only === c.label ? '' : c.label)}>
              <span>{c.label}</span><b className={c.count ? '' : 'muted'}>{c.count}</b>
            </div>
          ))}
          {only && <button className="sm" style={{ marginTop: 10 }} onClick={() => setOnly('')}>Show all</button>}
        </div>
      </div>
    </>
  );
}
