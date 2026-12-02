'use client';
import { useMemo, useState } from 'react';
import { useCollection } from '@/lib/client';
import { PageHead, Loading } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';

const PAGE = 200;

export default function ChangeLog() {
  const { rows, loading, error } = useCollection('changelog');
  const [q, setQ] = useState('');
  const [where, setWhere] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const all = useMemo(() => [...(rows || [])].sort((a, b) => b.id.localeCompare(a.id)), [rows]);
  const places = useMemo(() => [...new Set(all.map((r) => r.where).filter(Boolean))].sort(), [all]);
  const shown = useMemo(() => {
    const w = q.toUpperCase();
    return all.filter((r) => (!where || r.where === where) && (!w || `${r.user} ${r.action} ${r.subject} ${r.oldValue} ${r.newValue}`.toUpperCase().includes(w)));
  }, [all, q, where]);

  if (loading || error) return <Loading error={error} />;
  return (
    <>
      <PageHead title="Change Log" sub="Every addition, correction and deletion is recorded here automatically with the name typed at sign-in.">
        <button onClick={() => downloadXlsx('Change Log.xlsx', [{ name: 'Change Log', rows: [['Date and Time', 'User', 'Action', 'Where', 'Employee / Record', 'Old Value', 'New Value'], ...shown.map((r) => [r.at, r.user, r.action, r.where, r.subject, r.oldValue, r.newValue])] }])}>Download .xlsx</button>
      </PageHead>
      <div className="card row">
        <input className="grow" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Search name, user or value…" />
        <select value={where} onChange={(e) => setWhere(e.target.value)} style={{ width: 220 }}><option value="">Everywhere</option>{places.map((p) => <option key={p}>{p}</option>)}</select>
        <span className="muted small">{shown.length} entries</span>
      </div>
      <div className="card tight">
        <div className="tablewrap tall">
          <table>
            <thead><tr><th>Date and time</th><th>User</th><th>Action</th><th>Where</th><th>Employee / record</th><th>Change</th></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((r) => (
                <tr key={r.id}>
                  <td className="nowrap small">{r.at}</td><td>{r.user}</td><td>{r.action}</td><td className="small">{r.where}</td><td>{r.subject}</td>
                  <td className="small" style={{ maxWidth: 520, wordBreak: 'break-word' }}>
                    {r.oldValue && <div className="muted">{r.oldValue.length > 300 ? r.oldValue.slice(0, 300) + '…' : r.oldValue}</div>}
                    {r.newValue && <div>{r.newValue.length > 300 ? r.newValue.slice(0, 300) + '…' : r.newValue}</div>}
                  </td>
                </tr>
              ))}
              {shown.length === 0 && <tr><td colSpan={6} className="muted">No entries.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {shown.length > limit && <button onClick={() => setLimit(limit + PAGE)}>Show more</button>}
    </>
  );
}
