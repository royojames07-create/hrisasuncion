'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useHR } from '@/lib/client';
import { PageHead, Loading } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

function Section({ title, note, head, rows, empty }) {
  return (
    <div className="card">
      <div className="cardhead"><h2 style={{ margin: 0 }}>{title} <span className="pill brand">{rows.length}</span></h2></div>
      {note && <p className="small muted">{note}</p>}
      <div className="tablewrap" style={{ maxHeight: 420 }}>
        <table>
          <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={head.length} className="muted">{empty}</td></tr>}
            {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Alerts() {
  const { employees, asOf, loading, error } = useHR();
  const name = (e) => <Link href={`/search?id=${e.id}`}>{e.name}</Link>;

  const a = useMemo(() => ({
    missingBasis: hr.stepIncrementsMissingBasis(employees),
    step: hr.stepIncrements(employees, asOf),
    loyalty: hr.loyaltyAwards(employees, asOf),
    retire: hr.retirements(employees, asOf),
    contracts: hr.contractsEnding(employees, asOf),
    bday: hr.birthdaysThisMonth(employees, asOf),
    pre: hr.preRetirement(employees, asOf),
  }), [employees, asOf]);

  if (loading || error) return <Loading error={error} />;

  const sections = [
    ['Step increments due (next 90 days)', 'Active Regular/Permanent and Coterminous employees only. Due every 3 years counted from the Date of Last Promotion/Appointment or the Date of Employment (Permanent/Regular), whichever is later. Employees at step 8 are skipped.',
      ['Employee', 'Office', 'Basis date', 'Step increment due'], a.step.map((x) => [x.emp, x.emp.office, x.basisLabel, hr.fmtDate(x.due)]), 'None in the next 90 days'],
    ['Loyalty awards (next 12 months)', 'Active Regular/Permanent and Coterminous employees only. 10 years of continuous service, then every 5 years.',
      ['Employee', 'Office', 'Date of employment', 'Milestone'], a.loyalty.map((x) => [x.emp, x.emp.office, hr.fmtDate(x.emp.doe), x.milestone]), 'None in the next 12 months'],
    ['Retirement (next 12 months)', 'Active Regular/Permanent and Coterminous employees turning 60 (optional) or 65 (compulsory), or already 65 and above.',
      ['Employee', 'Office', 'Birthdate', 'Event'], a.retire.map((x) => [x.emp, x.emp.office, hr.fmtDate(x.emp.birthdate), x.event]), 'None in the next 12 months'],
    ['Contracts ending (next 30 days)', 'Based on the Contract End date encoded for JO/COS and Casual personnel.',
      ['Employee', 'Office', 'Employment status', 'Contract end'], a.contracts.map((x) => [x.emp, x.emp.office, x.emp.employmentStatus, hr.fmtDate(x.due)]), 'None in the next 30 days'],
    ['Birthdays this month', null,
      ['Employee', 'Office', 'Birthday', 'Turning'], a.bday.map((x) => [x.emp, x.emp.office, hr.shortMonthDay(x.emp.birthdate), `${x.turning} years old`]), 'No birthdays this month'],
    ['Pre-Retirement Program (age 60 and above)', 'Active Regular/Permanent and Casual employees aged 60 and above.',
      ['Employee', 'Office', 'Employment status', 'Birthdate (age)'], a.pre.map((x) => [x.emp, x.emp.office, x.emp.employmentStatus, `${hr.fmtDate(x.emp.birthdate)}  (${x.age} years old)`]), 'None'],
  ];

  function exportAll() {
    downloadXlsx(`Alerts ${asOf}.xlsx`, sections.map(([title, , head, rows]) => ({ name: title.replace(/[^\w ]/g, '').slice(0, 31), rows: [head, ...rows.map((r) => [r[0].name, ...r.slice(1)])] })));
  }

  return (
    <>
      <PageHead title="Alerts and Reminders" sub={`As of ${hr.longDate(asOf)}`}>
        <button onClick={exportAll}>Download .xlsx</button>
        <button onClick={() => window.print()}>Print</button>
      </PageHead>
      {a.missingBasis.length > 0 && (
        <div className="note warn">
          {a.missingBasis.length} Regular/Permanent or Coterminous employee(s) have neither a Date of Last Promotion/Appointment nor a Date of Employment (Permanent/Regular), so their step increment cannot be computed:{' '}
          {a.missingBasis.slice(0, 12).map((e, i) => <span key={e.id}>{i ? ', ' : ''}<Link href={`/encode?id=${e.id}`}>{e.name}</Link></span>)}{a.missingBasis.length > 12 ? ` and ${a.missingBasis.length - 12} more (see Data Check)` : ''}.
        </div>
      )}
      <div className="grid g2">
        {sections.map(([title, note, head, rows, empty]) => (
          <Section key={title} title={title} note={note} head={head} empty={empty} rows={rows.map((r) => [name(r[0]), ...r.slice(1)])} />
        ))}
      </div>
    </>
  );
}
