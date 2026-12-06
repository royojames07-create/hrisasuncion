'use client';
// Certification of Net Take-Home Pay: the employee's pay in a payroll period (salaries, every deduction, net),
// laid out like the Certificate of Employment with Compensation.
import { LetterheadPage, ControlNo, OrLine } from '@/components/ui';
import * as hr from '@/lib/hr';
import { coeName } from '@/components/CoeDoc';

function ordinalParts(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return [n, s[(v - 20) % 10] || s[v] || s[0]]; }
const m = (n) => hr.money(n);

export default function NthpDoc({ e, o, settings, controlNo, pay }) {
  const lgu = `Local Government Unit of ${settings.lguName.replace(/^Municipality of /, '')}`;
  const [d, suf] = ordinalParts(Number((o.date || '').slice(8, 10)) || 1);
  const month = o.date ? new Date(Date.UTC(+o.date.slice(0, 4), +o.date.slice(5, 7) - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }) : '';
  const office = e.officeFull || e.office || '—';
  return (
    <LetterheadPage paper={o.paper}>
      <div className="coec">
        <ControlNo no={controlNo} />
        <div className="coec-title">CERTIFICATION OF<br />NET TAKE-HOME PAY</div>
        <p><b>TO WHOM IT MAY CONCERN:</b></p>
        <p>This is to certify that <b>{coeName(e)}</b>, holding the position of <b>{String(e.position || '—').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')}</b>, assigned at the <b>{office}</b> of the {lgu}, has the following compensation{pay && pay.period ? <> based on the payroll for <b>{pay.period.label}</b></> : null}:</p>
        {!pay || !pay.period ? (
          <p className="muted noprint" style={{ color: '#a33' }}>This employee is not in any payroll period yet.</p>
        ) : (
          <table className="coec-table">
            <colgroup><col style={{ width: '70%' }} /><col style={{ width: '30%' }} /></colgroup>
            <thead><tr><th>Particulars</th><th>Amount (₱)</th></tr></thead>
            <tbody>
              {pay.lines.earnings.map((x, i) => <tr key={'e' + i}><td>{x.label}</td><td className="r">{m(x.amount)}</td></tr>)}
              <tr className="tot"><td>GROSS PAY</td><td className="r">{m(pay.gross)}</td></tr>
              <tr><td colSpan={2} style={{ fontWeight: 700 }}>Less: Deductions</td></tr>
              {pay.lines.deductions.length === 0 && <tr><td style={{ paddingLeft: '16pt' }}>None</td><td className="r">—</td></tr>}
              {pay.lines.deductions.map((x, i) => <tr key={'d' + i}><td style={{ paddingLeft: '16pt' }}>{x.label}</td><td className="r">{m(x.amount)}</td></tr>)}
              <tr className="tot"><td>TOTAL DEDUCTIONS</td><td className="r">{m(pay.totalDeductions)}</td></tr>
              <tr className="tot net"><td>NET TAKE-HOME PAY (monthly)</td><td className="r">{m(pay.net)}</td></tr>
            </tbody>
          </table>
        )}
        <p>This certification is issued upon the request of the employee for {o.purpose} and is based on official payroll records.</p>
        <p>Issued this <b>{d}<sup>{suf}</sup></b> day of <b>{month}, {(o.date || '').slice(0, 4)}</b> at the {settings.lguName}, Philippines.</p>
        <div className="coec-sign"><b>{o.sigName}</b><span>{o.sigPos}</span><span>{lgu}</span></div>
        <OrLine orNo={o.orNo} orDate={o.orDate} />
      </div>
    </LetterheadPage>
  );
}
