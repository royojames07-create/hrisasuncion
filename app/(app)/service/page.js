'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Upload, Plus, FileSpreadsheet, Printer, Building2, AlertTriangle, CalendarDays, ListOrdered, Briefcase, FileText } from 'lucide-react';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, EmpPicker, Modal, DataTable, attempt, toast } from '@/components/ui';
import ServiceRecordUpload from '@/components/ServiceRecordUpload';
import ServiceRecordDoc from '@/components/ServiceRecordDoc';
import { parseSrDate, srDate, sortRows, rowWarnings, orderWarnings, groupByStation, rowsFromRecord, srName } from '@/lib/servicerecord';
import { downloadServiceRecordXlsx } from '@/lib/srxlsx';
import { useRelease } from '@/lib/releases';
import { downloadServiceRecordDocx, PAPERS } from '@/lib/srdocx';
import * as hr from '@/lib/hr';

const LINE_FIELDS = [
  ['from', 'From', 'mm/dd/yyyy, or mm/yyyy'], ['to', 'To', 'mm/dd/yyyy, mm/yyyy, or Present'],
  ['designation', 'Designation (position)', '', true], ['status', 'Status', 'e.g. Permanent, Casual, COS, Coterminous'],
  ['salary', 'Salary', 'e.g. 18,549.00/m or 481.00/day'], ['station', 'Station / place of assignment', '', true],
  ['branch', 'Branch', 'e.g. Municipal, National'], ['lwop', 'Leave of absence without pay', 'e.g. None'],
  ['sepDate', 'Separation date', 'mm/dd/yyyy'], ['sepCause', 'Separation cause', '', true], ['remarks', 'Remarks (printed under the designation)', '', true],
];

export default function ServiceHistory() {
  const { employees, settings, asOf, loading, error } = useHR();
  const service = useCollection('service');
  const params = useSearchParams();
  const router = useRouter();
  const empId = params.get('emp') || '';
  const emp = employees.find((e) => e.id === empId);
  const [upload, setUpload] = useState(false);
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState('');
  const [doc, setDoc] = useState({ date: hr.todayISO(), sigName: '', sigPos: '', orNo: '', orDate: '', paper: 'a4' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!loading) setDoc((d) => ({ ...d, sigName: d.sigName || settings.srSignatoryName || settings.certSignatoryName, sigPos: d.sigPos || settings.srSignatoryPosition || settings.certSignatoryPosition }));
  }, [loading, settings]);

  const all = service.rows || [];
  const byEmp = useMemo(() => {
    const m = new Map();
    for (const r of all) { if (!m.has(r.employeeId)) m.set(r.employeeId, []); m.get(r.employeeId).push(r); }
    return m;
  }, [all]);

  const mine = useMemo(() => (empId ? byEmp.get(empId) || [] : []), [byEmp, empId]);
  const flags = useMemo(() => {
    const ow = orderWarnings(mine);
    return new Map(mine.map((r) => [r.id, [...rowWarnings(r, asOf), ...(ow.has(r) ? [ow.get(r)] : [])]]));
  }, [mine, asOf]);
  const groups = useMemo(() => groupByStation(mine), [mine]);
  const docRows = emp ? (mine.length ? mine : rowsFromRecord(emp)) : [];

  const { controlNo, release } = useRelease(['Service Record', emp && emp.id, doc.date, doc.orNo, doc.orDate].join('|'));
  if (loading || error || service.loading) return <Loading error={error || service.error} />;

  function openLine(r) {
    setEdit(r ? { ...r, from: srDate(r.from, r.fromText), to: srDate(r.to, r.toText), sepDate: srDate(r.sepDate, r.sepDateText) } : { branch: 'Municipal', lwop: 'None', to: 'Present' });
  }
  async function saveLine() {
    const f = parseSrDate(edit.from), t = parseSrDate(edit.to), sd = parseSrDate(edit.sepDate);
    if (!f.iso && !f.text) { alert('Please type the “From” date.'); return; }
    if (!String(edit.designation || '').trim()) { alert('Please type the designation.'); return; }
    const { id, ...rest } = edit;
    const data = { ...rest, from: f.iso, fromText: f.text, to: t.iso, toText: t.text, sepDate: sd.iso, sepDateText: sd.text, employeeId: emp.id, employee: emp.name };
    if (!id) data.seq = Math.max(-1, ...mine.map((r) => r.seq ?? -1)) + 1;
    const ok = await attempt(() => (id ? api.update('service', id, data) : api.create('service', data)), 'Saved.');
    if (ok) setEdit(null);
  }
  async function removeLine() {
    if (!confirm('Delete this line of the service record?')) return;
    if (await attempt(() => api.remove('service', edit.id), 'Line deleted.')) setEdit(null);
  }
  const releaseBody = (format) => ({ type: 'Service Record', employeeId: emp.id, employee: emp.name, orNo: doc.orNo, orDate: doc.orDate, issuedOn: doc.date, format, signatory: doc.sigName });
  async function download() {
    setBusy(true);
    await attempt(async () => { const c = await release(releaseBody('Excel')); await downloadServiceRecordXlsx({ emp, rows: docRows, settings, ...doc, controlNo: c }); return true; }, 'Service Record downloaded.');
    setBusy(false);
  }
  async function downloadWord() {
    setBusy(true);
    await attempt(async () => { const c = await release(releaseBody('Word')); await downloadServiceRecordDocx({ emp, rows: docRows, ...doc, controlNo: c }); return true; }, 'Service Record downloaded as Word.');
    setBusy(false);
  }
  async function printDoc() {
    try { await release(releaseBody('Print / PDF')); setTimeout(() => window.print(), 250); } catch (err) { toast(err.message, true); }
  }

  // ---------- list of employees (no one picked) ----------
  if (!emp) {
    const w = q.toUpperCase();
    const list = employees.filter((e) => byEmp.has(e.id)).filter((e) => !w || e.name.includes(w)).map((e) => {
      const rows = byEmp.get(e.id);
      const ow = orderWarnings(rows);
      const sorted = sortRows(rows);
      return { id: e.id, name: e.name, office: e.office, lines: rows.length, first: sorted.find((r) => r.from)?.from || '', latest: sorted[sorted.length - 1], flags: rows.filter((r) => rowWarnings(r, asOf).length || ow.has(r)).length };
    });
    const unlinked = all.filter((r) => !employees.some((e) => e.id === r.employeeId)).length;
    return (
      <>
        <PageHead title="Service History" sub="Every appointment, promotion, salary change, transfer and separation of each employee, kept as their Service Record.">
          <button className="primary" onClick={() => setUpload(true)}><Upload size={16} /> Upload Service Record files</button>
        </PageHead>
        <div className="card row">
          <b>Open an employee:</b>
          <EmpPicker employees={employees} value="" onPick={(e) => router.push(`/service?emp=${e.id}`)} style={{ flex: '1 1 300px' }} />
        </div>
        <div className="grid g3" style={{ marginBottom: 16 }}>
          <div className="stat"><div className="v">{list.length}</div><div className="l">Employees with a service history</div></div>
          <div className="stat"><div className="v">{employees.filter(hr.isActive).filter((e) => !byEmp.has(e.id)).length}</div><div className="l">Active employees without one yet (their Service Record shows the current appointment)</div></div>
          <div className="stat"><div className="v">{all.length}</div><div className="l">Lines of service recorded</div></div>
        </div>
        {unlinked > 0 && <div className="note warn">{unlinked} line(s) belong to employees no longer in the records.</div>}
        <div className="card tight">
          <div className="row" style={{ padding: 10 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name…" style={{ maxWidth: 300 }} /></div>
          <DataTable rows={list} onRowClick={(r) => router.push(`/service?emp=${r.id}`)} empty="No service history yet. Upload Service Record files, or open an employee and add lines."
            columns={[
              { key: 'name', label: 'Employee', render: (r) => <b>{r.name}</b> },
              { key: 'office', label: 'Office' },
              { key: 'lines', label: 'Lines', num: true },
              { key: 'first', label: 'First service', render: (r) => hr.fmtDate(r.first) },
              { key: 'latest', label: 'Latest line', sort: (r) => r.latest?.from, render: (r) => r.latest ? `${r.latest.designation} (${srDate(r.latest.from, r.latest.fromText)} – ${srDate(r.latest.to, r.latest.toText) || '…'})` : '' },
              { key: 'flags', label: 'To check', num: true, render: (r) => r.flags ? <span className="pill warn">{r.flags}</span> : '' },
            ]} />
        </div>
        {upload && <ServiceRecordUpload onClose={() => setUpload(false)} onDone={(id) => router.push(`/service?emp=${id}`)} />}
      </>
    );
  }

  // ---------- one employee ----------
  const n = srName(emp);
  const sorted = sortRows(mine);
  const flagged = [...flags.values()].filter((w) => w.length).length;
  const current = sorted.filter((r) => r.toText === 'Present').pop() || sorted[sorted.length - 1];
  return (
    <>
      <div className="noprint">
        <PageHead title="Service History" sub="Check the lines below, then download or print the Service Record on the HRMO letterhead.">
          <button onClick={() => setUpload(true)}><Upload size={16} /> Upload file</button>
          <button onClick={() => openLine(null)}><Plus size={16} /> Add line</button>
          <button className="primary" disabled={busy} onClick={download}><FileSpreadsheet size={16} /> {busy ? 'Preparing…' : 'Download Service Record (.xlsx)'}</button>
          <button onClick={printDoc}><Printer size={16} /> Print / PDF</button>
        </PageHead>
        <div className="card row">
          <b>Employee:</b>
          <EmpPicker employees={employees} value={empId} onPick={(e) => router.push(`/service?emp=${e.id}`)} style={{ flex: '1 1 300px' }} />
          <Link href="/service" className="small">All employees</Link>
          <Link href={`/search?id=${emp.id}`} className="small">Open profile →</Link>
        </div>

        <div className="sh-summary">
          <div className="kpi" style={{ '--kpi': '#257de0' }}><span className="k-ico"><Briefcase size={20} /></span><div><div className="k-lbl">Current</div><div style={{ fontWeight: 700 }}>{current ? current.designation : emp.position}</div><div className="k-sub">{current ? current.station : emp.officeFull}</div></div></div>
          <div className="kpi" style={{ '--kpi': '#00b894' }}><span className="k-ico"><CalendarDays size={20} /></span><div><div className="k-lbl">First service</div><div className="k-val" style={{ fontSize: 20 }}>{sorted[0] ? srDate(sorted[0].from, sorted[0].fromText) : hr.fmtDate(emp.doe) || '—'}</div><div className="k-sub">{emp.doe ? `In the LGU since ${hr.fmtDate(emp.doe)}` : ''}</div></div></div>
          <div className="kpi" style={{ '--kpi': '#6a4ce2' }}><span className="k-ico"><ListOrdered size={20} /></span><div><div className="k-lbl">Lines of service</div><div className="k-val" style={{ fontSize: 20 }}>{mine.length}</div><div className="k-sub">{groups.length} office(s) / station(s)</div></div></div>
          <div className="kpi" style={{ '--kpi': flagged ? '#f47230' : '#00b894' }}><span className="k-ico"><AlertTriangle size={20} /></span><div><div className="k-lbl">To check</div><div className="k-val" style={{ fontSize: 20 }}>{flagged}</div><div className="k-sub">{flagged ? 'Lines with a date to check' : 'No problems found'}</div></div></div>
        </div>

        <div className="card">
          <div className="sh-person">
            <div><span>Surname</span><b>{n.surname}</b></div>
            <div><span>Given name</span><b>{n.given}</b></div>
            <div><span>Middle name</span><b>{n.middle || '—'}</b></div>
            <div><span>Maiden name</span><b>{n.maiden || '—'}</b></div>
            <div><span>Birthday</span><b>{hr.longDate(emp.birthdate) || '—'}</b></div>
            <div><span>Place of birth</span><b>{emp.placeOfBirth || <Link href={`/encode?id=${emp.id}`} className="small">add on Encoding</Link>}</b></div>
          </div>
        </div>

        {mine.length === 0 && <div className="note">No lines recorded yet for {emp.name}. Until you upload or add them, the Service Record shows the current appointment from the employee record.</div>}

        {groups.map((g) => (
          <div className="sh-group" key={g.key}>
            <div className="sh-group-head">
              <span className="g-ico"><Building2 size={17} /></span>
              <div style={{ flex: 1, minWidth: 200 }}><b>{g.station}</b>{g.branch && <span className="g-meta"> · {g.branch}</span>}<div className="g-meta">{hr.fmtDate(g.first) || '?'} – {g.present ? 'Present' : hr.fmtDate(g.last) || '?'} · {g.rows.length} line(s)</div></div>
            </div>
            <div className="tablewrap">
              <table>
                <thead><tr><th>From</th><th>To</th><th>Designation</th><th>Status</th><th className="num">Salary</th><th>Leave w/o pay</th><th>Separation</th><th></th></tr></thead>
                <tbody>{g.rows.map((r) => {
                  const w = flags.get(r.id) || [];
                  return (
                    <tr key={r.id} className={'clickable' + (w.length ? ' flag' : '')} onClick={() => openLine(r)}>
                      <td className="dates">{srDate(r.from, r.fromText)}</td>
                      <td className="dates">{srDate(r.to, r.toText)}</td>
                      <td><b style={{ fontWeight: 600 }}>{r.designation}</b>{r.remarks && <div className="small muted">{r.remarks}</div>}{w.length > 0 && <div className="small" style={{ color: 'var(--warn)' }}>⚠ {w.join('; ')}</div>}</td>
                      <td>{r.status}</td>
                      <td className="num nowrap">{r.salary}</td>
                      <td>{r.lwop}</td>
                      <td className="small">{[srDate(r.sepDate, r.sepDateText), r.sepCause].filter(Boolean).join(' · ')}</td>
                      <td><button className="sm">Edit</button></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          </div>
        ))}

        <div className="card">
          <h2>Service Record to issue</h2>
          <div className="fields">
            <label className="f"><span>Date issued</span><input type="date" value={doc.date} onChange={(e) => setDoc({ ...doc, date: e.target.value })} /></label>
            <label className="f"><span>Certified correct by</span><input value={doc.sigName} onChange={(e) => setDoc({ ...doc, sigName: e.target.value })} /></label>
            <label className="f" style={{ gridColumn: 'span 2' }}><span>Position</span><input value={doc.sigPos} onChange={(e) => setDoc({ ...doc, sigPos: e.target.value })} /></label>
            <label className="f"><span>Paper size</span><select value={doc.paper} onChange={(e) => setDoc({ ...doc, paper: e.target.value })}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="f"><span>O.R. No.</span><input value={doc.orNo} onChange={(e) => setDoc({ ...doc, orNo: e.target.value })} placeholder="Official Receipt number" /></label>
            <label className="f"><span>O.R. date</span><input type="date" value={doc.orDate} onChange={(e) => setDoc({ ...doc, orDate: e.target.value })} /></label>
          </div>
          <div className="row">
            <button className="primary" disabled={busy} onClick={download}><FileSpreadsheet size={16} /> Download (.xlsx)</button>
            <button disabled={busy} onClick={downloadWord}><FileText size={16} /> Download (Word)</button>
            <button onClick={printDoc}><Printer size={16} /> Print / Save as PDF</button>
            <span className="small">{controlNo ? <>Released as <b>{controlNo}</b></> : <span className="muted">A control number is given when you print or download.</span>}</span>
          </div>
        </div>
        <h3>Preview</h3>
      </div>

      <ServiceRecordDoc emp={emp} rows={docRows} {...doc} controlNo={controlNo} />

      {edit && (
        <Modal title={edit.id ? 'Edit line' : `Add a line for ${emp.name}`} onClose={() => setEdit(null)}>
          <div className="fields">
            {LINE_FIELDS.map(([k, label, hint, wide]) => (
              <label key={k} className="f" style={wide ? { gridColumn: '1 / -1' } : undefined}><span>{label}</span>
                <input value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} placeholder={hint} />
              </label>
            ))}
          </div>
          <div className="row">
            <button className="primary" onClick={saveLine}>Save</button>
            {edit.id && <button className="danger" onClick={removeLine}>Delete</button>}
          </div>
        </Modal>
      )}
      {upload && <ServiceRecordUpload onClose={() => setUpload(false)} onDone={(id) => { router.push(`/service?emp=${id}`); toast('Service Record saved.'); }} />}
    </>
  );
}
