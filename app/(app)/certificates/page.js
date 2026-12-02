'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection } from '@/lib/client';
import { PageHead, Loading, EmpPicker, LetterheadPage } from '@/components/ui';
import * as hr from '@/lib/hr';

function fullName(e) {
  const s = hr.splitName(e.name);
  return [s.first, s.middleInitial && s.middleInitial + '.', s.last].filter(Boolean).join(' ') + (s.ext ? ` ${s.ext}` : '');
}
function ordinal(n) {
  const v = n % 100;
  return n + (v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
}
function issuedLine(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${ordinal(d)} day of ${hr.longDate(iso).split(' ')[0]} ${y}`;
}
const title = (e) => (e.sex === 'Female' ? 'Ms.' : e.sex === 'Male' ? 'Mr.' : 'Mr./Ms.');

export default function Certificates() {
  const { employees, settings, loading, error } = useHR();
  const service = useCollection('service');
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id');
  const e = employees.find((x) => x.id === id);
  const [o, setO] = useState({ kind: 'Certificate of Employment', purpose: 'whatever legal purpose it may serve', date: hr.todayISO(), salary: 'Yes', sigName: '', sigPos: '' });
  useEffect(() => { if (!loading) setO((x) => ({ ...x, sigName: x.sigName || settings.certSignatoryName, sigPos: x.sigPos || settings.certSignatoryPosition })); }, [loading, settings]);
  const set = (k) => (ev) => setO({ ...o, [k]: ev.target.value });

  const srRows = useMemo(() => {
    if (!e) return [];
    const rows = (service.rows || []).filter((r) => r.employeeId === e.id).sort((a, b) => String(a.from).localeCompare(String(b.from)));
    if (rows.length) return rows;
    const isDaily = hr.isJoCos(e) || e.employmentStatus === 'HONORARIUM';
    return [{ id: 'current', from: e.doePerm || e.doe, to: hr.isActive(e) ? '' : e.separationDate, designation: e.position, status: e.employmentStatus, salary: isDaily ? (e.dailyRate ? `${hr.money(e.dailyRate)}/day` : '') : e.actualSalary, station: e.stationFull || e.officeFull, branch: 'LGU', lwop: '', sepDate: hr.isActive(e) ? '' : e.separationDate, sepCause: hr.isActive(e) ? '' : e.status }];
  }, [e, service.rows]);

  if (loading || error) return <Loading error={error} />;

  const isDaily = e && (hr.isJoCos(e) || e.employmentStatus === 'HONORARIUM');
  const pay = e && (isDaily ? (e.dailyRate ? `a daily rate of ₱${hr.money(e.dailyRate)}` : '') : e.actualSalary ? `an annual salary of ₱${hr.money(e.actualSalary)}` : '');
  const sp = e ? hr.splitName(e.name) : null;

  return (
    <>
      <PageHead title="Certificates" sub="Choose the certificate and the employee, check the preview, then click Print (choose “Save as PDF” in the print window for a PDF copy)." />
      <div className="card noprint">
        <div className="fields">
          <label className="f"><span>Certificate</span><select value={o.kind} onChange={set('kind')}><option>Certificate of Employment</option><option>Service Record</option></select></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Employee</span><EmpPicker employees={employees} value={id} onPick={(x) => router.replace(`/certificates?id=${x.id}`)} /></label>
          <label className="f"><span>Date issued</span><input type="date" value={o.date} onChange={set('date')} /></label>
          {o.kind === 'Certificate of Employment' && <>
            <label className="f" style={{ gridColumn: 'span 2' }}><span>Purpose (for the request)</span><input value={o.purpose} onChange={set('purpose')} /></label>
            <label className="f"><span>Include salary?</span><select value={o.salary} onChange={set('salary')}><option>Yes</option><option>No</option></select></label>
          </>}
          <label className="f"><span>Signatory (name)</span><input value={o.sigName} onChange={set('sigName')} /></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Signatory (position)</span><input value={o.sigPos} onChange={set('sigPos')} /></label>
        </div>
        <div className="row">
          <button className="primary" disabled={!e} onClick={() => window.print()}>Print / Save as PDF</button>
          {o.kind === 'Service Record' && e && <span className="small muted">{(service.rows || []).some((r) => r.employeeId === e.id) ? 'Using the rows on the Service History page.' : 'No Service History rows yet; the current record is used (date of employment to present).'}</span>}
        </div>
      </div>

      {!e && <div className="note noprint">Pick an employee to see the certificate.</div>}

      {e && o.kind === 'Certificate of Employment' && (
        <LetterheadPage>
          <div className="title">Certification</div>
          <p><b>TO WHOM IT MAY CONCERN:</b></p>
          <p style={{ textIndent: 40 }}>
            This is to certify that <b>{title(e).toUpperCase()} {fullName(e)}</b> {hr.isActive(e) ? 'is presently employed' : 'was employed'} in the {settings.lguName}, {settings.province.replace(/^Province of /, '')} as <b>{e.position}</b> under {e.employmentStatus && /^[AEIOU]/i.test(e.employmentStatus) ? 'an' : 'a'} <b>{(e.employmentStatus || '').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Of|And)\b/g, (w) => w.toLowerCase())}</b> status, assigned at the <b>{e.officeFull || '—'}</b>, from <b>{hr.longDate(e.doe) || '—'}</b> {hr.isActive(e) ? 'up to the present' : <>to <b>{hr.longDate(e.separationDate) || '—'}</b></>}{o.salary === 'Yes' && pay ? `, with ${pay}` : ''}.
          </p>
          <p style={{ textIndent: 40 }}>
            This certification is issued upon the request of {title(e)} {sp.last.charAt(0) + sp.last.slice(1).toLowerCase()} for {o.purpose}.
          </p>
          <p style={{ textIndent: 40 }}>Issued this {issuedLine(o.date)} at {settings.lguName.replace(/^Municipality of /, '')}, {settings.province.replace(/^Province of /, '')}, Philippines.</p>
          <div style={{ marginTop: 60, marginLeft: '55%' }}>
            <div style={{ fontWeight: 700, textTransform: 'uppercase' }}>{o.sigName}</div>
            <div style={{ fontSize: 14 }}>{o.sigPos}</div>
          </div>
        </LetterheadPage>
      )}

      {e && o.kind === 'Service Record' && (
        <LetterheadPage landscape>
          <div className="title" style={{ marginBottom: 6 }}>Service Record</div>
          <p style={{ textAlign: 'center', fontSize: 12, margin: '0 0 8px' }}>(To be accomplished by employer)</p>
          <table style={{ marginBottom: 10, fontSize: 13 }}>
            <tbody>
              <tr><td style={{ width: 90 }}><b>NAME</b></td><td><b>{sp.last}</b><div className="small">(Surname)</div></td><td><b>{[sp.first, sp.ext].filter(Boolean).join(' ')}</b><div className="small">(Given name)</div></td><td><b>{e.cscMiddle || sp.middleInitial}</b><div className="small">(Middle name)</div></td></tr>
              <tr><td><b>BIRTH</b></td><td colSpan={3}><b>{hr.longDate(e.birthdate) || '—'}</b><div className="small">(Date)</div></td></tr>
            </tbody>
          </table>
          <p style={{ fontSize: 13 }}>This is to certify that the employee named hereinabove actually rendered services in this Office as shown by the service record below, each line of which is supported by appointment and other papers actually issued by this Office and approved by the authorities concerned.</p>
          <table>
            <thead>
              <tr><th colSpan={2}>SERVICE (Inclusive dates)</th><th colSpan={3}>RECORD OF APPOINTMENT</th><th colSpan={2}>OFFICE / ENTITY / DIVISION</th><th rowSpan={2}>Leave w/o Pay</th><th colSpan={2}>SEPARATION</th></tr>
              <tr><th>From</th><th>To</th><th>Designation</th><th>Status</th><th>Salary (Annual)</th><th>Station / Place of Assignment</th><th>Branch</th><th>Date</th><th>Cause</th></tr>
            </thead>
            <tbody>
              {srRows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{hr.fmtDate(r.from)}</td><td className="nowrap">{hr.fmtDate(r.to) || r.to || 'Present'}</td><td>{r.designation}</td><td>{r.status}</td>
                  <td className="num">{/\/day/.test(String(r.salary)) ? r.salary : hr.money(r.salary)}</td><td>{r.station}</td><td>{r.branch}</td><td>{r.lwop}</td><td className="nowrap">{hr.fmtDate(r.sepDate)}</td><td>{r.sepCause}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ fontSize: 12, marginTop: 10 }}>Issued in compliance with Executive Order No. 54 dated August 10, 1954, and in accordance with Circular No. 58 dated August 10, 1954 of the System.</p>
          <div className="row sig-block" style={{ justifyContent: 'space-between', marginTop: 22, fontSize: 14 }}>
            <div>{hr.longDate(o.date)}<div className="small">(Date)</div></div>
            <div style={{ textAlign: 'center' }}><b style={{ textTransform: 'uppercase' }}>{o.sigName}</b><div>{o.sigPos}</div><div className="small">(Certified correct)</div></div>
          </div>
        </LetterheadPage>
      )}
    </>
  );
}
