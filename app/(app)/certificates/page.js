'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection } from '@/lib/client';
import { PageHead, Loading, EmpPicker, LetterheadPage, attempt, toast, ControlNo, OrLine } from '@/components/ui';
import * as hr from '@/lib/hr';
import ServiceRecordDoc from '@/components/ServiceRecordDoc';
import CoeDoc from '@/components/CoeDoc';
import CoecDoc, { COMP_ROWS, defaultComp } from '@/components/CoecDoc';
import NthpDoc from '@/components/NthpDoc';
import PayslipDoc from '@/components/PayslipDoc';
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
  const [o, setO] = useState({ kind: 'Certificate of Employment', purpose: 'whatever legitimate purpose it may serve best', character: 'Yes', allowances: 'Yes', monthly: '', from: '', date: hr.todayISO(), salary: 'Yes', sigName: '', sigPos: '', orNo: '', orDate: '', paper: 'a4' });
  useEffect(() => { if (!loading) setO((x) => ({ ...x, sigName: x.sigName || settings.certSignatoryName, sigPos: x.sigPos || settings.certSignatoryPosition })); }, [loading, settings]);
  const set = (k) => (ev) => setO({ ...o, [k]: ev.target.value, ...(k === 'kind' && ev.target.value === 'Certificate of Employment with Compensation' && o.purpose === 'whatever legitimate purpose it may serve best' ? { purpose: 'whatever legal purpose it may serve' } : {}), ...(k === 'kind' && ev.target.value === 'Certificate of Employment' && o.purpose === 'whatever legal purpose it may serve' ? { purpose: 'whatever legitimate purpose it may serve best' } : {}), ...(k === 'kind' && ev.target.value === 'Certification of Net Take-Home Pay' && /^whatever/.test(o.purpose) ? { purpose: 'bank loan application' } : {}) });
  const [comp, setComp] = useState({});
  // Net take-home pay and payslip: this employee's lines in a payroll period
  const usesPayroll = o.kind === 'Certification of Net Take-Home Pay' || o.kind === 'Payslip';
  const [netpay, setNetpay] = useState(null);
  const [payPeriod, setPayPeriod] = useState('');
  useEffect(() => {
    if (!e || !usesPayroll) return;
    let off = false;
    fetch(`/api/netpay?employeeId=${encodeURIComponent(e.id)}&period=${encodeURIComponent(payPeriod)}`, { cache: 'no-store' }).then((r) => r.json()).then((d) => { if (!off) setNetpay(d); }).catch(() => {});
    return () => { off = true; };
  }, [e && e.id, o.kind, payPeriod]); // eslint-disable-line react-hooks/exhaustive-deps
  // allowances are encoded for each request, starting from what the employee record has
  useEffect(() => { if (e) { setComp(defaultComp(e)); setO((x) => ({ ...x, rata: e.rata || '', mobile: e.mobileAllowance || '', magna: e.magnaCarta || '' })); } }, [e && e.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const srRows = useMemo(() => {
    if (!e) return [];
    const rows = (service.rows || []).filter((r) => r.employeeId === e.id);
    return rows.length ? rows : rowsFromRecord(e);
  }, [e, service.rows]);

  // Every printed or downloaded document is recorded with the next control number; printing the same
  // document again (same employee, type, date and O.R.) keeps its number.
  const relKey = [o.kind, id, o.date, o.orNo, o.orDate, o.kind === 'Service Record' || o.kind === 'Payslip' ? '' : o.purpose, o.rata, o.mobile, o.magna, o.kind === 'Certificate of Employment with Compensation' ? JSON.stringify(comp) : '', usesPayroll && netpay && netpay.period ? `${netpay.period.id}:${netpay.net}` : ''].join('|');
  const { controlNo, release: rec } = useRelease(relKey);
  const release = (format) => rec({ type: o.kind, employeeId: e.id, employee: e.name, orNo: o.orNo, orDate: o.orDate, issuedOn: o.date, purpose: o.kind === 'Service Record' ? '' : o.kind === 'Payslip' ? (netpay && netpay.period ? netpay.period.label : '') : o.purpose, format, signatory: o.sigName });
  // Print preview: opens the print window without giving a control number or logging a release;
  // the copy is marked PREVIEW so it can't pass for a released document.
  function previewDoc() {
    document.body.classList.add('print-preview');
    const done = () => { document.body.classList.remove('print-preview'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => { window.print(); setTimeout(done, 1000); }, 50);
  }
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
          <label className="f"><span>Certificate</span><select value={o.kind} onChange={set('kind')}><option>Certificate of Employment</option><option>Certificate of Employment with Compensation</option><option>Certification of Net Take-Home Pay</option><option>Payslip</option><option>Service Record</option></select></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Employee</span><EmpPicker employees={employees} value={id} onPick={(x) => router.replace(`/certificates?id=${x.id}`)} /></label>
          <label className="f"><span>Date issued</span><input type="date" value={o.date} onChange={set('date')} /></label>
          {o.kind === 'Certification of Net Take-Home Pay' && <>
            <label className="f" style={{ gridColumn: 'span 2' }}><span>Purpose (“…upon the request of the employee for …”)</span><input list="coe-purposes" value={o.purpose} onChange={set('purpose')} /></label>
          </>}
          {usesPayroll && e && <label className="f"><span>Payroll period</span><select value={payPeriod || (netpay && netpay.period ? netpay.period.id : '')} onChange={(ev) => setPayPeriod(ev.target.value)}>{(netpay && netpay.periods || []).map((p) => <option key={p.id} value={p.id}>{p.label}{p.status === 'final' ? '' : ' (draft)'}</option>)}{!(netpay && netpay.periods && netpay.periods.length) && <option value="">No payroll yet</option>}</select></label>}
          {o.kind === 'Certificate of Employment with Compensation' && <>
            <label className="f" style={{ gridColumn: 'span 2' }}><span>Purpose (“…issued upon the request of … for …”)</span><input list="coe-purposes" value={o.purpose} onChange={set('purpose')} /></label>
            <label className="f"><span>Employed since (blank = date of employment)</span><input type="date" value={o.from} onChange={set('from')} /></label>
          </>}
          {o.kind === 'Certificate of Employment' && <>
            <label className="f" style={{ gridColumn: 'span 2' }}><span>Purpose (“…issued to the above-named person for …”)</span><input list="coe-purposes" value={o.purpose} onChange={set('purpose')} /><datalist id="coe-purposes">{['whatever legitimate purpose it may serve best', 'loan purposes', 'employment purposes', 'credit card application', 'motorcycle loan', 'housing loan', 'scholarship application', 'travel abroad'].map((x) => <option key={x} value={x} />)}</datalist></label>
            <label className="f"><span>Include salary?</span><select value={o.salary} onChange={set('salary')}><option>Yes</option><option>No</option></select></label>
            <label className="f"><span>Include PERA and allowances?</span><select value={o.allowances} onChange={set('allowances')}><option>Yes</option><option>No</option></select></label>
            <label className="f"><span>RATA (monthly, ₱)</span><input value={o.rata || ''} onChange={set('rata')} placeholder="e.g. 15,300.00" /></label>
            <label className="f"><span>Mobile Allowance (monthly, ₱)</span><input value={o.mobile || ''} onChange={set('mobile')} placeholder="e.g. 5,000.00" /></label>
            <label className="f"><span>Magna Carta (monthly, ₱)</span><input value={o.magna || ''} onChange={set('magna')} placeholder="e.g. 10,128.30" /></label>
            <label className="f"><span>Good moral character paragraph?</span><select value={o.character} onChange={set('character')}><option>Yes</option><option>No</option></select></label>
            <label className="f"><span>Monthly amount (blank = from the record)</span><input value={o.monthly} onChange={set('monthly')} placeholder={e ? (e.employmentStatus === 'HONORARIUM' ? hr.money(e.monthlyRate) : hr.isJoCos(e) ? `${hr.money(hr.num(e.dailyRate) * 22)} (daily × 22)` : hr.money(hr.num(e.actualSalary) / 12)) : ''} /></label>
            <label className="f"><span>From (blank = date of appointment / employment)</span><input type="date" value={o.from} onChange={set('from')} /></label>
          </>}
          <label className="f"><span>Paper size</span><select value={o.paper} onChange={set('paper')}>{Object.entries(PAPERS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="f"><span>O.R. No.</span><input value={o.orNo} onChange={set('orNo')} placeholder="Official Receipt number" /></label>
          <label className="f"><span>O.R. date</span><input type="date" value={o.orDate} onChange={set('orDate')} /></label>
          <label className="f"><span>Signatory (name)</span><input value={o.sigName} onChange={set('sigName')} /></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Signatory (position)</span><input value={o.sigPos} onChange={set('sigPos')} /></label>
        </div>
        {e && o.kind === 'Certificate of Employment with Compensation' && (
          <div className="tablewrap" style={{ margin: '4px 0 12px' }}><table>
            <thead><tr><th>Include</th><th>Compensation / Benefit</th><th>Monthly rate (₱) — or the yearly amount for bonuses and gifts</th></tr></thead>
            <tbody>{COMP_ROWS.map(([k, label, monthly]) => (
              <tr key={k}>
                <td><input type="checkbox" checked={!!comp[k]?.on} onChange={(ev) => setComp({ ...comp, [k]: { ...comp[k], on: ev.target.checked } })} style={{ width: 'auto' }} /></td>
                <td>{label}{!monthly && <span className="small muted"> (yearly)</span>}</td>
                <td><input value={comp[k]?.amount || ''} onChange={(ev) => setComp({ ...comp, [k]: { ...comp[k], amount: ev.target.value, on: true } })} style={{ width: 160 }} /></td>
              </tr>
            ))}</tbody>
          </table><p className="small muted" style={{ margin: '4px 0 0' }}>Filled in from the employee record (basic salary, PERA, RATA, Magna Carta and mobile allowance in Encoding); mid-year and year-end bonuses = one month's basic salary; cash gift ₱5,000; clothing allowance ₱7,000. Change any amount or untick a row to leave it out.</p></div>
        )}
        <div className="row">
          <button className="primary" disabled={!e || (usesPayroll && !(netpay && netpay.period))} onClick={printDoc}>Print / Save as PDF</button>
          <button disabled={!e || (usesPayroll && !(netpay && netpay.period))} onClick={previewDoc} title="Opens the print window without giving a control number or recording it in Released Documents">Print preview (not logged)</button>
          {o.kind === 'Service Record' && e && <button onClick={() => attempt(async () => { const c = await release('Excel'); await downloadServiceRecordXlsx({ emp: e, rows: srRows, settings, date: o.date, sigName: o.sigName, sigPos: o.sigPos, controlNo: c, orNo: o.orNo, orDate: o.orDate, paper: o.paper }); return true; }, 'Service Record downloaded.')}>Download (.xlsx)</button>}
          {o.kind === 'Service Record' && e && <button onClick={() => attempt(async () => { const c = await release('Word'); await downloadServiceRecordDocx({ emp: e, rows: srRows, date: o.date, sigName: o.sigName, sigPos: o.sigPos, controlNo: c, orNo: o.orNo, orDate: o.orDate, paper: o.paper }); return true; }, 'Service Record downloaded as Word.')}>Download (Word)</button>}
          {e && <span className="small">{controlNo ? <>Released as <b>{controlNo}</b></> : <span className="muted">A control number is given when you print or download.</span>}</span>}
          {o.kind === 'Service Record' && e && <span className="small muted">{(service.rows || []).some((r) => r.employeeId === e.id) ? 'Using the lines on the Service History page (edit them there).' : 'No Service History rows yet; the current record is used (date of employment to present).'}</span>}
        </div>
      </div>

      <div className="preview-mark" aria-hidden="true">PREVIEW · NOT RELEASED</div>
      {!e && <div className="note noprint">Pick an employee to see the certificate.</div>}

      {e && o.kind === 'Certificate of Employment' && <CoeDoc e={e} o={o} settings={settings} controlNo={controlNo} />}
      {e && o.kind === 'Payslip' && <PayslipDoc o={o} controlNo={controlNo} pay={netpay} />}
      {e && o.kind === 'Certification of Net Take-Home Pay' && <NthpDoc e={e} o={o} settings={settings} controlNo={controlNo} pay={netpay} />}
      {e && o.kind === 'Certificate of Employment with Compensation' && <CoecDoc e={e} o={{ ...o, comp }} settings={settings} controlNo={controlNo} />}

      {e && o.kind === 'Service Record' && <ServiceRecordDoc emp={e} rows={srRows} date={o.date} sigName={o.sigName} sigPos={o.sigPos} controlNo={controlNo} orNo={o.orNo} orDate={o.orDate} paper={o.paper} />}
    </>
  );
}
