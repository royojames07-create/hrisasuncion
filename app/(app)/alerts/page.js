'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useHR } from '@/lib/client';
import { PageHead, Loading } from '@/components/ui';
import ConvertTemporary from '@/components/ConvertTemporary';
import { downloadXlsx } from '@/lib/importer';
import * as hr from '@/lib/hr';

// Colour of each alert card: [band and marker, title text] (title colours are dark enough to read on white)
const TONES = {
  casual: ['#14a3a3', '#0b6b6b'], jocos: ['#257de0', '#1a5fb0'], temp: ['#6a4ce2', '#5537c4'], step: ['#00b894', '#007a62'],
  loyalty: ['#f2a600', '#8a5d00'], retire: ['#ec4647', '#c22a2b'], bday: ['#ee7fac', '#b8336f'], pre: ['#f47230', '#b8480f'], budget: ['#008a17', '#006b12'],
};
const tone = (k) => ({ '--tone': TONES[k][0], '--tone-ink': TONES[k][1] });
const toneOf = (title) => (/^Temporary/.test(title) ? 'temp' : /^Step/.test(title) ? 'step' : /^Loyalty/.test(title) ? 'loyalty' : /^Retirement/.test(title) ? 'retire' : /^Birthdays/.test(title) ? 'bday' : /^Pre-Retirement/.test(title) ? 'pre' : 'jocos');

function Section({ title, note, head, rows, empty }) {
  return (
    <div className="card tone" style={tone(toneOf(title))}>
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
    renew: hr.contractRenewals(employees, asOf),
    renewCasual: hr.contractRenewals(employees, asOf, 'casual'),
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
      <ContractRenewals r={a.renewCasual} name={name} />
      <ContractRenewals r={a.renew} name={name} />
      {a.tempAll.length > 0 && (
        <div className="card tone" style={tone('temp')}>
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
    <div className="card tone" style={tone('budget')}>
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

// JO/COS and Honorarium: contracts end June 30, September 30 and December 31; contracts for renewal are made
// starting 1 month before the end of the period.
function ContractRenewals({ r, name }) {
  const casual = r.kind === 'casual';
  const who = casual ? 'Casual employee' : 'JO/COS and Honorarium worker';
  const [office, setOffice] = useState('');
  const rate = (e) => (e.employmentStatus === 'HONORARIUM' ? (e.monthlyRate ? `${hr.money(e.monthlyRate)}/month` : '') : hr.isJoCos(e) ? (e.dailyRate ? `${hr.money(e.dailyRate)}/day` : '') : hr.num(e.actualSalary) ? `${hr.money(hr.num(e.actualSalary) / 12)}/month` : '');
  const period = (p) => `${hr.fmtDate(p.start)} – ${hr.fmtDate(p.end)}`;
  const offices = [...new Set(r.people.map((e) => e.office || '(no office)'))];
  const list = r.people.filter((e) => !office || (e.office || '(no office)') === office);
  async function download() {
    await downloadXlsx(`Contract renewals ${r.next.start} to ${r.next.end}.xlsx`, [{ name: 'Renewals', rows: [
      [`${casual ? 'Casual appointments' : 'JO/COS and Honorarium contracts'} for ${period(r.next)}`], [],
      ['Name', 'Employment Status', 'Position', 'Office', 'Rate', 'Current contract ends', 'New contract period', 'Renew? (Y/N)'],
      ...list.map((e) => [e.name, e.employmentStatus, e.position || '', e.office || '', rate(e), hr.fmtDate(r.current.end), period(r.next), '']),
    ] }]);
  }
  return (
    <div className="card tone" style={tone(casual ? 'casual' : 'jocos')}>
      <h2>{casual ? 'Appointment renewals: Casual' : 'Contract renewals: JO/COS and Honorarium'}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{casual ? 'Periods: January–June (ends June 30) and July–December (ends December 31). The appointments of those to be renewed are prepared starting 1 month before the period ends.' : 'Contract periods: January–June (ends June 30), July–September (ends September 30), October–December (ends December 31). The contracts of those to be renewed are prepared starting 1 month before the period ends.'}</p>
      {r.active ? (
        <div className="note warn"><b>Prepare the {casual ? 'appointments' : 'contracts'} now.</b> The current {casual ? 'appointments' : 'contracts'} end on <b>{hr.fmtDate(r.current.end)}</b> ({r.daysLeft} day{r.daysLeft === 1 ? '' : 's'} left). {r.people.length} {who}(s) need {casual ? 'an appointment' : 'a contract'} for <b>{period(r.next)}</b> if they will be renewed.</div>
      ) : (
        <div className="note">Current contracts: {period(r.current)}. The reminder to prepare the {casual ? 'appointments' : 'contracts'} for {period(r.next)} starts on <b>{hr.fmtDate(r.remindFrom)}</b>. {r.people.length} {who}(s) on record.</div>
      )}
      <div className="row" style={{ margin: '8px 0' }}>
        <select value={office} onChange={(e) => setOffice(e.target.value)} style={{ width: 240 }}><option value="">All offices ({r.people.length})</option>{offices.map((o) => <option key={o} value={o}>{o} ({r.people.filter((e) => (e.office || '(no office)') === o).length})</option>)}</select>
        <button className="sm" onClick={download}>Download the list (.xlsx)</button>
      </div>
      <details open={r.active}>
        <summary className="small">Show the {list.length} worker(s)</summary>
        <div className="tablewrap" style={{ maxHeight: 420, marginTop: 6 }}><table>
          <thead><tr><th>Employee</th><th>Status</th><th>Position</th><th>Office</th><th>Rate</th></tr></thead>
          <tbody>{list.map((e) => <tr key={e.id}><td>{name(e)}</td><td className="small">{e.employmentStatus}</td><td>{e.position}</td><td>{e.office}</td><td className="nowrap small">{rate(e) || '—'}</td></tr>)}</tbody>
        </table></div>
      </details>
    </div>
  );
}
