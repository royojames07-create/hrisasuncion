'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR } from '@/lib/client';
import { PageHead, Loading } from '@/components/ui';
import ConvertTemporary from '@/components/ConvertTemporary';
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
  const { employees, settings, asOf, loading, error } = useHR();
  const [budgetYear, setBudgetYear] = useState(null);
  const [convert, setConvert] = useState(null);
  const name = (e) => <Link href={`/search?id=${e.id}`}>{e.name}</Link>;

  const a = useMemo(() => ({
    missingBasis: hr.stepIncrementsMissingBasis(employees),
    step: hr.stepIncrements(employees, asOf),
    loyalty: hr.loyaltyAwards(employees, asOf),
    retire: hr.retirements(employees, asOf),
    contracts: hr.contractsEnding(employees, asOf),
    bday: hr.birthdaysThisMonth(employees, asOf),
    pre: hr.preRetirement(employees, asOf),
    temp: hr.temporaryAlerts(employees, asOf),
    tempAll: hr.temporaryAppointments(employees, asOf),
  }), [employees, asOf]);
  const year = budgetYear || Number(asOf.slice(0, 4)) + 1;
  const budget = useMemo(() => ({
    step: hr.budgetStepIncrements(employees, year),
    loyalty: hr.budgetLoyaltyAwards(employees, year),
  }), [employees, year]);

  if (loading || error) return <Loading error={error} />;

  const tempNote = `Temporary appointments are good for one year. Process the appointee's eligibility papers starting 3 months before the appointment ends. Listed: appointments already in that 3-month window, starting within 30 days, or already expired. ${a.tempAll.length} temporary appointee(s) on record.`;
  const sections = [
    ['Temporary appointments: process the eligibility', tempNote,
      ['Employee', 'Position', 'Temporary appointment', 'Ends on', 'Start processing by', 'Action'],
      a.temp.map((x) => [x.emp, x.emp.position, hr.fmtDate(x.start), hr.fmtDate(x.expiry), hr.fmtDate(x.processBy), x.order === 1 ? `Expired ${-x.daysLeft} day(s) ago` : x.order === 0 ? 'Encode the date of temporary appointment' : `${x.state} · ${x.daysLeft} day(s) left`]),
      'No temporary appointment needs action'],
    ['Step increments due (next 90 days)', 'Active Regular/Permanent and Coterminous employees only. Due every 3 years counted from the Date of Last Promotion/Appointment or the Date of Original Appointment, whichever is later. Employees at step 8 are skipped.',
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
          {a.missingBasis.length} Regular/Permanent or Coterminous employee(s) have neither a Date of Last Promotion/Appointment nor a Date of Original Appointment, so their step increment cannot be computed:{' '}
          {a.missingBasis.slice(0, 12).map((e, i) => <span key={e.id}>{i ? ', ' : ''}<Link href={`/encode?id=${e.id}`}>{e.name}</Link></span>)}{a.missingBasis.length > 12 ? ` and ${a.missingBasis.length - 12} more (see Data Check)` : ''}.
        </div>
      )}
      {a.tempAll.length > 0 && (
        <div className="card">
          <h2>Temporary appointees ({a.tempAll.length})</h2>
          <p className="small muted">When a temporary appointee obtains the required eligibility (e.g. a skills eligibility), click <b>Convert to permanent</b>. The employee keeps the same item and the same date of appointment; only the status becomes Permanent.</p>
          <div className="tablewrap"><table>
            <thead><tr><th>Employee</th><th>Position</th><th>Temporary appointment</th><th>Ends on</th><th>Status</th><th></th></tr></thead>
            <tbody>{a.tempAll.map((x) => (
              <tr key={x.emp.id}>
                <td>{name(x.emp)}</td><td>{x.emp.position}</td><td className="nowrap">{hr.fmtDate(x.start) || '—'}</td><td className="nowrap">{hr.fmtDate(x.expiry) || '—'}</td>
                <td><span className={'pill ' + (x.order === 1 ? 'bad' : x.order <= 3 ? 'warn' : 'ok')}>{x.state}</span></td>
                <td><button className="sm primary" onClick={() => setConvert(x.emp)}>Convert to permanent…</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {convert && <ConvertTemporary emp={convert} onClose={() => setConvert(null)} />}
      <BudgetSection year={year} setYear={setBudgetYear} asOf={asOf} budget={budget} name={name} />
      <div className="grid g2">
        {sections.map(([title, note, head, rows, empty]) => (
          <Section key={title} title={title} note={note} head={head} empty={empty} rows={rows.map((r) => [name(r[0]), ...r.slice(1)])} />
        ))}
      </div>
    </>
  );
}

// Budget preparation: step increments and loyalty awards falling in the budget year
function BudgetSection({ year, setYear, asOf, budget, name }) {
  const thisYear = Number(asOf.slice(0, 4));
  function download() {
    downloadXlsx(`Budget ${year} - Step Increments and Loyalty Awards.xlsx`, [
      { name: `Step increments ${year}`, rows: [
        [`STEP INCREMENTS DUE IN CY ${year} (for inclusion in the CY ${year} budget)`], [],
        ['No.', 'Employee', 'Position', 'Office', 'SG', 'Current step', 'New step', 'Date due', 'Annual salary (current)', 'Basis'],
        ...budget.step.map((x, i) => [i + 1, x.emp.name, x.emp.position || '', x.emp.office || '', x.emp.sg || '', x.fromStep, x.toStep, hr.fmtDate(x.due), x.emp.actualSalary ? Number(String(x.emp.actualSalary).replace(/,/g, '')) : '', x.basisLabel]),
      ] },
      { name: `Loyalty awards ${year}`, rows: [
        [`LOYALTY AWARDS DUE IN CY ${year} (for inclusion in the CY ${year} budget)`], [],
        ['No.', 'Employee', 'Position', 'Office', 'Date of employment', 'Milestone (years)', 'Date reached', 'Years covered'],
        ...budget.loyalty.map((x, i) => [i + 1, x.emp.name, x.emp.position || '', x.emp.office || '', hr.fmtDate(x.emp.doe), x.milestone, hr.fmtDate(x.due), x.yearsCovered]),
      ] },
    ]);
  }
  return (
    <div className="card">
      <div className="cardhead">
        <h2 style={{ margin: 0 }}>Budget preparation: step increments and loyalty awards for CY {year}</h2>
        <div className="row">
          <label className="row small">Budget year
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ width: 100 }}>
              {[thisYear, thisYear + 1, thisYear + 2].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <button onClick={download}>Download for the budget office (.xlsx)</button>
        </div>
      </div>
      <p className="small muted">Employees whose step increment or loyalty award falls within CY {year}, to be included in that year&rsquo;s budget. Step increments follow the 3-year rule (from the later of last promotion/appointment and permanent appointment). Loyalty awards are at 10 years of service, then every 5 years.</p>
      <div className="grid g2" style={{ marginBottom: 12 }}>
        <div className="stat"><div className="v">{budget.step.length}</div><div className="l">Step increments due in {year}</div></div>
        <div className="stat"><div className="v">{budget.loyalty.length}</div><div className="l">Loyalty awards due in {year}</div></div>
      </div>
      <div className="grid g2">
        <div className="tablewrap" style={{ maxHeight: 380 }}>
          <table>
            <thead><tr><th>Employee</th><th>Office</th><th className="num">SG</th><th>Step</th><th>Due</th></tr></thead>
            <tbody>
              {budget.step.length === 0 && <tr><td colSpan={5} className="muted">No step increments fall in {year}.</td></tr>}
              {budget.step.map((x) => <tr key={x.emp.id}><td>{name(x.emp)}<div className="small muted">{x.emp.position}</div></td><td>{x.emp.office}</td><td className="num">{x.emp.sg}</td><td className="nowrap">{x.fromStep ? `${x.fromStep} → ${x.toStep}` : 'next step'}</td><td className="nowrap">{hr.fmtDate(x.due)}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="tablewrap" style={{ maxHeight: 380 }}>
          <table>
            <thead><tr><th>Employee</th><th>Office</th><th>Milestone</th><th>Date reached</th></tr></thead>
            <tbody>
              {budget.loyalty.length === 0 && <tr><td colSpan={4} className="muted">No loyalty awards fall in {year}.</td></tr>}
              {budget.loyalty.map((x) => <tr key={x.emp.id}><td>{name(x.emp)}<div className="small muted">{x.emp.position}</div></td><td>{x.emp.office}</td><td>{x.milestone} years</td><td className="nowrap">{hr.fmtDate(x.due)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
