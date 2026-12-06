'use client';
// Payslip: one employee's earnings, deductions, net pay and the two payouts in a payroll period.
import { LetterheadPage, ControlNo, OrLine } from '@/components/ui';
import * as hr from '@/lib/hr';
import { coeName } from '@/components/CoeDoc';

const m = (n) => hr.money(n);
const STATUS = { 'REGULAR - PERMANENT': 'Permanent', CASUAL: 'Casual', TEMPORARY: 'Temporary', COTERMINOUS: 'Coterminous', ELECTIVE: 'Elective' };

export default function PayslipDoc({ e, o, settings, controlNo, pay }) {
  const lgu = `Local Government Unit of ${settings.lguName.replace(/^Municipality of /, '')}`;
  if (!pay || !pay.period) return (
    <LetterheadPage paper={o.paper}><div className="coec"><div className="coec-title">PAYSLIP</div><p className="muted noprint" style={{ color: '#a33' }}>This employee is not in any payroll period yet.</p></div></LetterheadPage>
  );
  const earn = pay.lines.earnings, ded = pay.lines.deductions;
  const n = Math.max(earn.length, ded.length, 1);
  const rows = Array.from({ length: n }, (_, i) => [earn[i], ded[i]]);
  const sgStep = [e.sg && `SG ${e.sg}`, e.step && `Step ${e.step}`].filter(Boolean).join(' / ');
  return (
    <LetterheadPage paper={o.paper}>
      <div className="coec payslip">
        <ControlNo no={controlNo} />
        <div className="coec-title">PAYSLIP</div>
        <div className="ps-period">For the period <b>{pay.period.label}</b>{pay.period.status === 'final' ? '' : <span className="noprint muted"> (draft payroll)</span>}</div>
        <table className="coec-table ps-info">
          <tbody>
            <tr><th>Name</th><td><b>{coeName(e)}</b></td><th>TIN</th><td>{e.tin || '—'}</td></tr>
            <tr><th>Position</th><td>{String(e.position || pay.emp?.position || '—').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')}</td><th>Status</th><td>{STATUS[e.employmentStatus] || e.employmentStatus || '—'}</td></tr>
            <tr><th>Office</th><td>{e.officeFull || e.office || '—'}</td><th>SG / Step</th><td>{sgStep || '—'}</td></tr>
          </tbody>
        </table>
        <table className="coec-table ps-lines">
          <colgroup><col style={{ width: '32%' }} /><col style={{ width: '18%' }} /><col style={{ width: '32%' }} /><col style={{ width: '18%' }} /></colgroup>
          <thead><tr><th>Earnings</th><th>Amount (₱)</th><th>Deductions</th><th>Amount (₱)</th></tr></thead>
          <tbody>
            {rows.map(([a, b], i) => (
              <tr key={i}>
                <td>{a ? a.label : ''}</td><td className="r">{a ? m(a.amount) : ''}</td>
                <td>{b ? b.label : (i === 0 ? 'None' : '')}</td><td className="r">{b ? m(b.amount) : (i === 0 ? '—' : '')}</td>
              </tr>
            ))}
            <tr className="tot"><td>GROSS PAY</td><td className="r">{m(pay.gross)}</td><td>TOTAL DEDUCTIONS</td><td className="r">{m(pay.totalDeductions)}</td></tr>
          </tbody>
        </table>
        <table className="coec-table ps-net">
          <colgroup><col style={{ width: '68%' }} /><col style={{ width: '32%' }} /></colgroup>
          <tbody>
            <tr className="tot net"><td>NET PAY</td><td className="r">{m(pay.net)}</td></tr>
            {(pay.payouts || []).map((x, i) => <tr key={i}><td style={{ paddingLeft: '16pt' }}>{i === 0 ? '1st' : '2nd'} payout ({x.label})</td><td className="r">{m(x.amount)}</td></tr>)}
          </tbody>
        </table>
        <div className="ps-foot">
          <div className="coec-sign" style={{ marginTop: 0 }}><span className="ps-lbl">Certified correct:</span><b>{o.sigName}</b><span>{o.sigPos}</span><span>{lgu}</span></div>
          <div className="coec-sign" style={{ marginTop: 0 }}><span className="ps-lbl">Received by:</span><b>{coeName(e)}</b><span>Employee</span><span>Date: ____________________</span></div>
        </div>
        <OrLine orNo={o.orNo} orDate={o.orDate} />
      </div>
    </LetterheadPage>
  );
}
