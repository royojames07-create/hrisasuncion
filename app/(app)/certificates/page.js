'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection } from '@/lib/client';
import { PageHead, Loading, EmpPicker, LetterheadPage, attempt, toast, ControlNo, OrLine } from '@/components/ui';
import * as hr from '@/lib/hr';
import ServiceRecordDoc from '@/components/ServiceRecordDoc';
import { rowsFromRecord } from '@/lib/servicerecord';
import { downloadServiceRecordXlsx } from '@/lib/srxlsx';
import { useRelease } from '@/lib/releases';
import { downloadServiceRecordDocx, PAPERS } from '@/lib/srdocx';

function fullName(e) {
  const s = hr.splitName(e.name);
  const mid = hr.fullMiddle(e.cscMiddle) || (s.middleInitial && s.middleInitial + '.');
  return [e.cscFirst && e.cscLast ? e.cscFirst.replace(/\s+(JR|SR|II|III|IV|V)\.?$/i, '') : s.first, mid, e.cscLast || s.last].filter(Boolean).join(' ') + (s.ext ? ` ${s.ext}` : '');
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
  const [o, setO] = useState({ kind: 'Certificate of Employment', purpose: 'whatever legal purpose it may serve', date: hr.todayISO(), salary: 'Yes', sigName: '', sigPos: '', orNo: '', orDate: '', paper: 'a4' });
  useEffect(() => { if (!loading) setO((x) => ({ ...x, sigName: x.sigName || settings.certSignatoryName, sigPos: x.sigPos || settings.certSignatoryPosition })); }, [loading, settings]);
  const set = (k) => (ev) => setO({ ...o, [k]: ev.target.value });

  const srRows = useMemo(() => {
    if (!e) return [];
    const rows = (service.rows || []).filter((r) => r.employeeId === e.id);
    return rows.length ? rows : rowsFromRecord(e);
  }, [e, service.rows]);

  // Every printed or downloaded document is recorded with the next control number; printing the same
  // document again (same employee, type, date and O.R.) keeps its number.
  const relKey = [o.kind, id, o.date, o.orNo, o.orDate, o.kind === 'Service Record' ? '' : o.purpose].join('|');
  const { controlNo, release: rec } = useRelease(relKey);
  const release = (format) => rec({ type: o.kind, employeeId: e.id, employee: e.name, orNo: o.orNo, orDate: o.orDate, issuedOn: o.date, purpose: o.kind === 'Service Record' ? '' : o.purpose, format, signatory: o.sigName });
  async function printDoc() {
    try { await release('Print / PDF'); setTimeout(() => window.print(), 250); } catch (err) { toast(err.message, true); }
  }

  if (loading || error) return <Loading error={error} />;

  const isDaily = e && (hr.isJoCos(e) || e.employmentStatus === 'HONORARIUM');
  const pay = e && (e.employmentStatus === 'HONORARIUM' ? (e.monthlyRate ? `a monthly honorarium of ₱${hr.money(e.monthlyRate)}` : '') : isDaily ? (e.dailyRate ? `a daily rate of ₱${hr.money(e.dailyRate)}` : '') : e.actualSalary ? `an annual salary of ₱${hr.money(e.actualSalary)}` : '');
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
          <label className="f"><span>Paper size</span><select value={o.paper} onChange={set('paper')}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="f"><span>O.R. No.</span><input value={o.orNo} onChange={set('orNo')} placeholder="Official Receipt number" /></label>
          <label className="f"><span>O.R. date</span><input type="date" value={o.orDate} onChange={set('orDate')} /></label>
          <label className="f"><span>Signatory (name)</span><input value={o.sigName} onChange={set('sigName')} /></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Signatory (position)</span><input value={o.sigPos} onChange={set('sigPos')} /></label>
        </div>
        <div className="row">
          <button className="primary" disabled={!e} onClick={printDoc}>Print / Save as PDF</button>
          {o.kind === 'Service Record' && e && <button onClick={() => attempt(async () => { const c = await release('Excel'); await downloadServiceRecordXlsx({ emp: e, rows: srRows, settings, date: o.date, sigName: o.sigName, sigPos: o.sigPos, controlNo: c, orNo: o.orNo, orDate: o.orDate, paper: o.paper }); return true; }, 'Service Record downloaded.')}>Download (.xlsx)</button>}
          {o.kind === 'Service Record' && e && <button onClick={() => attempt(async () => { const c = await release('Word'); await downloadServiceRecordDocx({ emp: e, rows: srRows, date: o.date, sigName: o.sigName, sigPos: o.sigPos, controlNo: c, orNo: o.orNo, orDate: o.orDate, paper: o.paper }); return true; }, 'Service Record downloaded as Word.')}>Download (Word)</button>}
          {e && <span className="small">{controlNo ? <>Released as <b>{controlNo}</b></> : <span className="muted">A control number is given when you print or download.</span>}</span>}
          {o.kind === 'Service Record' && e && <span className="small muted">{(service.rows || []).some((r) => r.employeeId === e.id) ? 'Using the lines on the Service History page (edit them there).' : 'No Service History rows yet; the current record is used (date of employment to present).'}</span>}
        </div>
      </div>

      {!e && <div className="note noprint">Pick an employee to see the certificate.</div>}

      {e && o.kind === 'Certificate of Employment' && (
        <LetterheadPage paper={o.paper}>
          <ControlNo no={controlNo} />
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
          <OrLine orNo={o.orNo} orDate={o.orDate} />
        </LetterheadPage>
      )}

      {e && o.kind === 'Service Record' && <ServiceRecordDoc emp={e} rows={srRows} date={o.date} sigName={o.sigName} sigPos={o.sigPos} controlNo={controlNo} orNo={o.orNo} orDate={o.orDate} paper={o.paper} />}
    </>
  );
}
