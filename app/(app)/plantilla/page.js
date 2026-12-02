'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, DataTable, Modal, attempt } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

const FIELDS = [
  ['type', 'Type', ['Permanent', 'Casual', 'Unfunded']], ['officePlantilla', 'Office (as in the plantilla)'], ['office', 'Office code'],
  ['itemOld', 'Item No. (old)'], ['itemNew', 'Item No. (new)'], ['position', 'Position title'], ['incumbent', 'Incumbent (as written in the plantilla; VACANT if none)'],
  ['sg26', 'SG CY 2026'], ['step26', 'Step CY 2026'], ['rate26', 'Rate/annum CY 2026'], ['sg27', 'SG CY 2027'], ['step27', 'Step CY 2027'], ['rate27', 'Rate/annum CY 2027'],
  ['fileStatus', 'Status in plantilla file'],
];

export default function Plantilla() {
  const { employees, asOf, loading, error } = useHR();
  const pl = useCollection('plantilla');
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);

  const matched = useMemo(() => hr.matchPlantilla(pl.rows || [], employees), [pl.rows, employees]);
  const sum = hr.plantillaSummary(matched);
  const rows = useMemo(() => {
    const w = q.toUpperCase();
    return matched.filter((r) => (!type || r.type === type)
      && (!state || (state === 'check' ? r.type !== 'Unfunded' && r.checks.length : r.effectiveStatus === state))
      && (!w || `${r.position} ${r.incumbent} ${r.empName} ${r.itemOld} ${r.itemNew} ${r.officePlantilla} ${r.office}`.toUpperCase().includes(w)));
  }, [matched, type, state, q]);

  async function save() {
    const { id, empId, empName, empPosition, empStatus, empEmpStatus, match, checks, effectiveStatus, ...data } = edit;
    const ok = await attempt(() => (id ? api.update('plantilla', id, data) : api.create('plantilla', data)), 'Plantilla item saved.');
    if (ok) setEdit(null);
  }
  async function remove() {
    if (!confirm('Delete this plantilla item?')) return;
    const ok = await attempt(() => api.remove('plantilla', edit.id), 'Plantilla item deleted.');
    if (ok) setEdit(null);
  }
  function exportXlsx() {
    const head = ['Type', 'Office (as in plantilla)', 'Office', 'Item No. (old)', 'Item No. (new)', 'Position Title', 'Incumbent (plantilla)', 'Matched employee', 'Match', 'SG CY 2026', 'Step CY 2026', 'Rate/annum CY 2026', 'SG CY 2027', 'Step CY 2027', 'Rate/annum CY 2027', 'Status', 'What to check'];
    downloadXlsx(`Plantilla Items ${asOf}.xlsx`, [{ name: 'Plantilla Items', rows: [head, ...rows.map((r) => [r.type, r.officePlantilla, r.office, r.itemOld, r.itemNew, r.position, r.incumbent, r.empName, r.match, r.sg26, r.step26, r.rate26, r.sg27, r.step27, r.rate27, r.type === 'Unfunded' ? 'Unfunded' : r.effectiveStatus, r.checks.join('; ')])] }]);
  }

  if (loading || error || pl.loading) return <Loading error={error || pl.error} />;
  const statusPill = (r) => r.type === 'Unfunded' ? <span className="pill">Unfunded</span> : <span className={'pill ' + (r.effectiveStatus === 'Filled' ? 'ok' : 'warn')}>{r.effectiveStatus}</span>;

  return (
    <>
      <PageHead title="Plantilla Items" sub="Plantilla of Personnel, with each incumbent matched to the employee records. Separated incumbents are counted as vacant.">
        <button className="primary" onClick={() => setEdit({ type: 'Permanent' })}>Add item</button>
        <button onClick={exportXlsx}>Download .xlsx</button>
      </PageHead>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="v">{sum.permanent.filled} / {sum.permanent.total}</div><div className="l">Permanent items filled · <b>{sum.permanent.vacant} vacant</b></div></div>
        <div className="stat"><div className="v">{sum.casual.filled} / {sum.casual.total}</div><div className="l">Casual items filled · <b>{sum.casual.vacant} vacant</b></div></div>
        <div className="stat"><div className="v">{sum.unfunded}</div><div className="l">Unfunded items</div></div>
        <div className="stat" style={{ cursor: 'pointer' }} onClick={() => setState('check')}><div className="v" style={{ color: sum.toCheck ? 'var(--warn)' : undefined }}>{sum.toCheck}</div><div className="l">Rows to check</div></div>
      </div>
      <div className="card row">
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search position, incumbent, item no. or office" />
        <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 160 }}><option value="">All types</option><option>Permanent</option><option>Casual</option><option>Unfunded</option></select>
        <select value={state} onChange={(e) => setState(e.target.value)} style={{ width: 180 }}><option value="">Filled and vacant</option><option value="Filled">Filled</option><option value="Vacant">Vacant</option><option value="check">Rows to check</option></select>
        <span className="muted small">{rows.length} rows</span>
      </div>
      <div className="card tight">
        <DataTable rows={rows} onRowClick={(r) => setEdit({ ...r })} columns={[
          { key: 'type', label: 'Type' },
          { key: 'office', label: 'Office', render: (r) => r.office || r.officePlantilla },
          { key: 'item', label: 'Item no.', sort: (r) => Number(r.itemNew || r.itemOld) || r.itemNew || r.itemOld, render: (r) => <span className="nowrap">{r.itemOld}{r.itemNew && r.itemNew !== r.itemOld ? ` / ${r.itemNew}` : ''}</span> },
          { key: 'position', label: 'Position title' },
          { key: 'incumbent', label: 'Incumbent (plantilla)' },
          { key: 'empName', label: 'Employee records', render: (r) => r.empId ? <span><Link href={`/search?id=${r.empId}`} onClick={(e) => e.stopPropagation()}>{r.empName}</Link>{r.match && r.match !== 'Exact' && <span className="pill warn" style={{ marginLeft: 4 }}>close</span>}</span> : r.match ? <span className="pill bad">not found</span> : '' },
          { key: 'sg27', label: 'SG', num: true, render: (r) => r.sg27 || r.sg26 },
          { key: 'step27', label: 'Step', num: true, render: (r) => r.step27 || r.step26 },
          { key: 'rate27', label: 'Rate/annum', num: true, sort: (r) => hr.num(r.rate27 || r.rate26), render: (r) => hr.money(r.rate27 || r.rate26) },
          { key: 'effectiveStatus', label: 'Status', render: statusPill },
          { key: 'checks', label: 'What to check', sort: (r) => r.checks.length, render: (r) => <span className="small" style={{ color: 'var(--warn)' }}>{r.checks.join('; ')}</span> },
        ]} />
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit plantilla item' : 'Add plantilla item'} onClose={() => setEdit(null)}>
          {edit.checks?.length > 0 && <div className="note warn">{edit.checks.join('; ')}</div>}
          <div className="fields">
            {FIELDS.map(([k, label, opts]) => (
              <label className="f" key={k} style={k === 'incumbent' || k === 'position' ? { gridColumn: '1 / -1' } : undefined}><span>{label}</span>
                {opts ? <select value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select>
                  : <input value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />}
              </label>
            ))}
          </div>
          <div className="row">
            <button className="primary" onClick={save}>Save</button>
            {edit.id && <button className="danger" onClick={remove}>Delete</button>}
          </div>
        </Modal>
      )}
    </>
  );
}
