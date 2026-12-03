'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import JocosNotice from '@/components/JocosNotice';
import { useHR } from '@/lib/client';
import { PageHead, Loading, DataTable, Modal } from '@/components/ui';
import PdsUpload from '@/components/PdsUpload';
import Filters, { DEFAULT_FILTERS, applyFilters } from '@/components/Filters';
import { LIST_COLUMNS, EMPLOYEE_FIELDS } from '@/lib/fields';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

const DEFAULT_COLS = ['name', 'position', 'employmentStatus', 'sg', 'officeFull', 'sex', 'age', 'doe', 'yearsLgu', 'status'];
const ALL_COLS = [...LIST_COLUMNS, ...EMPLOYEE_FIELDS.filter(([k]) => !LIST_COLUMNS.some((c) => c[0] === k) && !['office', 'station'].includes(k)).map(([k, l]) => [k, l])];
const DATE_KEYS = new Set(EMPLOYEE_FIELDS.filter((f) => f[3] === 'date').map((f) => f[0]));

export default function MasterList() {
  const { employees, settings, asOf, loading, error } = useHR();
  const router = useRouter();
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, coverage: 'All' });
  const [cols, setCols] = useState(DEFAULT_COLS);
  const [picking, setPicking] = useState(false);
  const [pdsOpen, setPdsOpen] = useState(false);

  useEffect(() => { try { const c = JSON.parse(localStorage.getItem('hris_master_cols') || 'null'); if (Array.isArray(c) && c.length) setCols(c); } catch {} }, []);
  const saveCols = (c) => { setCols(c); try { localStorage.setItem('hris_master_cols', JSON.stringify(c)); } catch {} };

  const rows = useMemo(() => applyFilters(employees, filters), [employees, filters]);
  const show = (k, e) => (DATE_KEYS.has(k) ? hr.fmtDate(e[k]) : ['actualSalary', 'authSalary'].includes(k) ? hr.money(e[k]) : e[k] ?? '');
  const columns = [
    { key: '#', label: '#', render: (_r, i) => i + 1 },
    ...cols.map((k) => {
      const label = (ALL_COLS.find((c) => c[0] === k) || [k, k])[1];
      return { key: k, label, num: ['age', 'yearsLgu', 'yearsPerm', 'sg', 'step'].includes(k), render: (e) => (k === 'name' ? <b>{e.name}</b> : k === 'status' ? <span className={'pill ' + (hr.isActive(e) ? 'ok' : 'bad')}>{e.status || 'Active'}</span> : show(k, e)) };
    }),
  ];

  function exportXlsx() {
    const header = ['No.', ...cols.map((k) => (ALL_COLS.find((c) => c[0] === k) || [k, k])[1])];
    const body = rows.map((e, i) => [i + 1, ...cols.map((k) => (DATE_KEYS.has(k) ? hr.fmtDate(e[k]) : e[k] ?? ''))]);
    downloadXlsx(`Master List ${asOf}.xlsx`, [{ name: 'Master List', rows: [header, ...body] }]);
  }

  if (loading || error) return <Loading error={error} />;
  return (
    <>
      <PageHead title="Master List" sub={`${rows.length} of ${employees.length} employees shown · click a row to open the profile · click a column heading to sort`}>
        <button onClick={() => setPdsOpen(true)}>Upload PDS</button>
        <button onClick={() => setPicking(true)}>Choose columns</button>
        <button onClick={exportXlsx}>Download .xlsx</button>
        <button onClick={() => window.print()}>Print</button>
      </PageHead>
      <JocosNotice />
      <div className="card noprint"><Filters value={filters} onChange={setFilters} settings={settings} /></div>
      <div className="card tight">
        <DataTable columns={columns} rows={rows} onRowClick={(e) => router.push(`/search?id=${e.id}`)} />
      </div>
      {picking && (
        <Modal title="Columns to show" onClose={() => setPicking(false)}>
          <div className="fields">
            {ALL_COLS.map(([k, label]) => (
              <label key={k} className="row" style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
                <input type="checkbox" checked={cols.includes(k)} disabled={k === 'name'}
                  onChange={(ev) => saveCols(ev.target.checked ? [...cols, k] : cols.filter((c) => c !== k))} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button onClick={() => saveCols(DEFAULT_COLS)}>Reset to default</button>
            <button className="primary" onClick={() => setPicking(false)}>Done</button>
          </div>
        </Modal>
      )}
      {pdsOpen && <PdsUpload onClose={() => setPdsOpen(false)} />}
    </>
  );
}
