'use client';
// Released documents: every certificate and service record printed or downloaded, with its control number.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHead, Loading, toast } from '@/components/ui';
import { useRole } from '@/components/Shell';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: '2-digit' }) : '');
const dayOf = (iso) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }) : '');

export default function Releases() {
  const isAdmin = useRole() === 'admin';
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => { fetch('/api/releases', { cache: 'no-store' }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setRows(d); }).catch((e) => setErr(e.message)); }, []);
  const types = useMemo(() => [...new Set((rows || []).map((r) => r.type))].sort(), [rows]);
  const shown = (rows || []).filter((r) => (!type || r.type === type) && (!from || dayOf(r.releasedAt) >= from) && (!to || dayOf(r.releasedAt) <= to)
    && (!q || `${r.controlNo} ${r.employee} ${r.orNo} ${r.releasedBy}`.toUpperCase().includes(q.toUpperCase())));
  async function remove(r) {
    const reason = prompt(`Delete the log of ${r.controlNo} (${r.type}, ${r.employee})?\n\nType the reason (e.g. released by mistake):`, 'Released by mistake');
    if (reason === null) return;
    const res = await fetch(`/api/releases?id=${encodeURIComponent(r.controlNo)}&reason=${encodeURIComponent(reason)}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { toast(d.error || 'Could not delete.', true); return; }
    setRows((list) => list.filter((x) => x.controlNo !== r.controlNo));
    toast(`${r.controlNo} deleted from the log. The deletion is recorded in the Change Log.`);
  }
  if (!rows) return <Loading error={err} />;
  const download = () => downloadXlsx(`Released documents ${hr.todayISO()}.xlsx`, [{ name: 'Released', rows: [
    ['Control No.', 'Document', 'Employee', 'O.R. No.', 'O.R. date', 'Date issued', 'Released (date and time)', 'Released by', 'Format', 'Purpose'],
    ...shown.map((r) => [r.controlNo, r.type, r.employee, r.orNo, r.orDate, r.issuedOn, when(r.releasedAt), r.releasedBy, r.format, r.purpose]),
  ] }]);
  return (
    <>
      <PageHead title="Released Documents" sub="Every certificate and service record printed or downloaded is recorded here with its control number, for tracking."><button onClick={download}>Download (.xlsx)</button></PageHead>
      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <input placeholder="Search control no., name, O.R. no." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 280 }} />
          <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 240 }}><option value="">All documents</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
          <label className="row small" style={{ gap: 6 }}>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="row small" style={{ gap: 6 }}>To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <span className="muted small">{shown.length} of {rows.length}</span>
        </div>
        <div className="tablewrap" style={{ maxHeight: 640 }}><table>
          <thead><tr><th>Control No.</th><th>Document</th><th>Employee</th><th>O.R. No.</th><th>Date issued</th><th>Released</th><th>Released by</th><th>Format</th>{isAdmin && <th></th>}</tr></thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={9} className="muted">No released documents{rows.length ? ' match' : ' yet'}.</td></tr>}
            {shown.map((r) => (
              <tr key={r.controlNo}>
                <td className="nowrap"><b>{r.controlNo}</b></td><td>{r.type}{r.purpose ? <div className="small muted">{r.purpose}</div> : null}</td>
                <td>{r.employeeId ? <Link href={`/search?id=${r.employeeId}`}>{r.employee}</Link> : r.employee}</td>
                <td>{r.orNo || '—'}{r.orDate ? <div className="small muted">{hr.fmtDate(r.orDate)}</div> : null}</td>
                <td className="nowrap">{hr.fmtDate(r.issuedOn)}</td><td className="nowrap">{when(r.releasedAt)}</td><td>{r.releasedBy}</td><td className="small">{r.format}</td>
                {isAdmin && <td><button className="sm danger" onClick={() => remove(r)} title="Delete this log entry">Delete</button></td>}
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
