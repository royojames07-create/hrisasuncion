'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, DataTable, Modal, EmpPicker, Input, attempt } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

// A per-employee record list (IPCR ratings, trainings, service history) with add / edit / delete.
// fields: [{ key, label, type?, options?, required?, wide? }]
export default function RecordsPage({ collection, title, sub, fields, columns, defaults = () => ({}), prepare = (d) => d, sortRows, toolbar, exportName }) {
  const { employees, settings, loading, error } = useHR();
  const coll = useCollection(collection);
  const params = useSearchParams();
  const router = useRouter();
  const empFilter = params.get('emp') || '';
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const byId = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const rows = useMemo(() => {
    const w = q.toUpperCase();
    let r = (coll.rows || []).filter((x) => (!empFilter || x.employeeId === empFilter) && (!w || JSON.stringify(x).toUpperCase().includes(w)));
    r = r.map((x) => ({ ...x, emp: byId.get(x.employeeId) }));
    return sortRows ? sortRows(r) : r;
  }, [coll.rows, empFilter, q, byId, sortRows]);
  const unmatched = (coll.rows || []).filter((x) => !x.employeeId || !byId.has(x.employeeId)).length;

  async function save() {
    const { id, emp, ...data } = edit;
    const e = byId.get(data.employeeId);
    if (!e) { alert('Pick the employee first.'); return; }
    const missing = fields.filter((f) => f.required && !String(data[f.key] ?? '').trim()).map((f) => f.label);
    if (missing.length) { alert(`Please fill in: ${missing.join(', ')}`); return; }
    const clean = prepare({ ...data, employee: e.name }, e, settings);
    const ok = await attempt(() => (id ? api.update(collection, id, clean) : api.create(collection, clean)), 'Saved.');
    if (ok) setEdit(id ? null : { ...defaults(), employeeId: data.employeeId });
  }
  async function remove() {
    if (!confirm('Delete this row?')) return;
    const ok = await attempt(() => api.remove(collection, edit.id), 'Deleted.');
    if (ok) setEdit(null);
  }
  function exportXlsx() {
    const head = ['Employee', ...fields.map((f) => f.label)];
    downloadXlsx(`${exportName || title}.xlsx`, [{ name: title.slice(0, 31), rows: [head, ...rows.map((r) => [r.emp?.name || r.employee, ...fields.map((f) => (f.type === 'date' ? hr.fmtDate(r[f.key]) : r[f.key] ?? ''))])] }]);
  }

  if (loading || error || coll.loading) return <Loading error={error || coll.error} />;
  const filterEmp = byId.get(empFilter);

  return (
    <>
      <PageHead title={title} sub={sub}>
        {toolbar}
        <button className="primary" onClick={() => setEdit({ ...defaults(), employeeId: empFilter })}>Add</button>
        <button onClick={exportXlsx}>Download .xlsx</button>
      </PageHead>
      <div className="card row">
        <b>Employee:</b>
        <EmpPicker employees={employees} value={empFilter} onPick={(e) => router.replace(`?emp=${e.id}`)} placeholder="All employees (type to filter)" style={{ flex: '1 1 280px' }} />
        {empFilter && <button className="sm" onClick={() => router.replace('?')}>Show all</button>}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" style={{ width: 200 }} />
        <span className="muted small">{rows.length} rows</span>
        {filterEmp && <Link className="small" href={`/search?id=${filterEmp.id}`}>Open profile →</Link>}
      </div>
      {unmatched > 0 && !empFilter && <div className="note warn">{unmatched} row(s) are not linked to an employee record (name not found). Click a row to pick the right employee.</div>}
      <div className="card tight">
        <DataTable rows={rows} onRowClick={(r) => setEdit({ ...r })} columns={[
          { key: 'employee', label: 'Employee', sort: (r) => r.emp?.name || r.employee, render: (r) => r.emp ? r.emp.name : <span>{r.employee} <span className="pill bad">not linked</span></span> },
          ...columns,
        ]} />
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit row' : `Add to ${title}`} onClose={() => setEdit(null)}>
          <label className="f"><span>Employee</span>
            <EmpPicker employees={employees} value={edit.employeeId} onPick={(e) => setEdit({ ...edit, employeeId: e.id })} autoFocus={!edit.employeeId} />
            {edit.id && !byId.has(edit.employeeId) && <small>Written in the file as: {edit.employee}</small>}
          </label>
          <div className="fields">
            {fields.map((f) => (
              <label key={f.key} className="f" style={f.wide ? { gridColumn: '1 / -1' } : undefined}>
                <span>{f.label}{f.required && <em> *</em>}</span>
                <Input type={f.type || 'text'} value={edit[f.key]} options={f.options} offices={settings.offices} onChange={(v) => setEdit({ ...edit, [f.key]: v })} />
                {f.hint && <small>{typeof f.hint === 'function' ? f.hint(edit) : f.hint}</small>}
              </label>
            ))}
          </div>
          <div className="row">
            <button className="primary" onClick={save}>{edit.id ? 'Save' : 'Save and add another'}</button>
            {edit.id && <button className="danger" onClick={remove}>Delete</button>}
          </div>
        </Modal>
      )}
    </>
  );
}
