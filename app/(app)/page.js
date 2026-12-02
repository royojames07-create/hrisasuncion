'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useHR, useCollection } from '@/lib/client';
import { PageHead, Loading, CountTable, pct } from '@/components/ui';
import * as hr from '@/lib/hr';
import { EMPLOYMENT_STATUSES } from '@/lib/fields';

const real = (x) => x && !['N/A', 'NONE', '-', '—'].includes(String(x).trim().toUpperCase());

export default function Dashboard() {
  const { employees, settings, asOf, loading, error } = useHR();
  const plantilla = useCollection('plantilla');

  const d = useMemo(() => {
    if (loading) return null;
    const active = employees.filter(hr.isActive);
    const sep = employees.filter((e) => !hr.isActive(e));
    const matched = hr.matchPlantilla(plantilla.rows || [], employees);
    const ps = hr.plantillaSummary(matched);
    const sexOf = (e) => e.sex || 'Sex not yet encoded';
    const yearOf = (e) => {
      if (!e.separationDate) return 'No separation date encoded';
      const y = Number(e.separationDate.slice(0, 4)), now = Number(asOf.slice(0, 4));
      return y <= now - 5 ? 'Earlier years' : String(y);
    };
    const nowY = Number(asOf.slice(0, 4));
    const yearOrder = [0, 1, 2, 3, 4].map((k) => String(nowY - k)).concat(['Earlier years', 'No separation date encoded']);
    return {
      active, sep, ps,
      byStatus: hr.countBy(active, (e) => e.employmentStatus || '(not encoded)', EMPLOYMENT_STATUSES),
      sepStatus: hr.countBy(sep, (e) => e.employmentStatus || '(not encoded)', EMPLOYMENT_STATUSES),
      bySex: hr.countBy(active, sexOf, ['Male', 'Female', 'Sex not yet encoded']),
      sepSex: hr.countBy(sep, sexOf, ['Male', 'Female', 'Sex not yet encoded']),
      byAge: hr.countBy(active, (e) => hr.ageGroup(e.age), hr.AGE_GROUPS),
      byYears: hr.countBy(active, (e) => hr.yearsGroup(e.yearsLgu), hr.YEARS_GROUPS),
      byOffice: hr.countBy(active, (e) => e.officeFull || '(no office)'),
      sepReason: hr.countBy(sep, (e) => e.status, hr.REASONS),
      sepYear: hr.countBy(sep, yearOf, yearOrder),
      sepOffice: hr.countBy(sep, (e) => e.officeFull || '(no office)'),
      educ: [
        { label: "With doctor's degree", count: active.filter((e) => real(e.doctor)).length },
        { label: "With master's degree", count: active.filter((e) => real(e.master)).length },
        { label: "With bachelor's degree", count: active.filter((e) => real(e.bachelor)).length },
        { label: 'With civil service or other eligibility', count: active.filter((e) => real(e.eligibility)).length },
      ],
      reminders: [
        ['Step increments due (next 90 days)', hr.stepIncrements(employees, asOf).length, '/alerts'],
        ['Loyalty awards (next 12 months)', hr.loyaltyAwards(employees, asOf).length, '/alerts'],
        ['Retirement (next 12 months, or already 65)', hr.retirements(employees, asOf).length, '/alerts'],
        ['Pre-Retirement Program (Regular & Casual, age 60+)', hr.preRetirement(employees, asOf).length, '/alerts'],
        ['Contracts ending (next 30 days)', hr.contractsEnding(employees, asOf).length, '/alerts'],
        ['Birthdays this month', hr.birthdaysThisMonth(employees, asOf).length, '/alerts'],
        ['Employees with records needing attention', hr.dataChecks(employees, matched).rows.length, '/checks'],
        ['Vacant plantilla items (permanent)', ps.permanent.vacant, '/plantilla'],
        ['Plantilla rows to check', ps.toCheck, '/plantilla'],
      ],
    };
  }, [employees, plantilla.rows, asOf, loading]);

  if (loading || error || !d) return <Loading error={error} />;
  const nA = d.active.length, nS = d.sep.length, total = employees.length;

  if (!total) {
    return (
      <>
        <PageHead title="Employee Dashboard" />
        <div className="note">No employee records yet. Go to <Link href="/settings">Settings &amp; Import</Link> to import the Employees Directory workbook (.xlsx), or add employees one by one on the <Link href="/encode">Encoding</Link> page.</div>
      </>
    );
  }

  return (
    <>
      <PageHead title="Employee Dashboard" sub={`As of ${hr.longDate(asOf)}. Figures update automatically from the employee records.`} />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat brand"><div className="v">{total}</div><div className="l">Total employees on record</div></div>
        <div className="stat"><div className="v">{nA}</div><div className="l">Active</div></div>
        <div className="stat"><div className="v">{nS}</div><div className="l">Separated</div></div>
        <div className="stat"><div className="v">{pct(nA, total)}</div><div className="l">Active share</div></div>
      </div>

      <div className="split wide-side">
        <div>
          <div className="card">
            <h2>Active employees</h2>
            <div className="grid g2">
              <CountTable title="By employment status" rows={d.byStatus} total={nA} />
              <div>
                <CountTable title="By sex" rows={d.bySex} total={nA} />
                <div style={{ height: 14 }} />
                <h3>Education and eligibility</h3>
                <table><tbody>{d.educ.map((r) => <tr key={r.label}><td>{r.label}</td><td className="num">{r.count}</td><td className="num">{pct(r.count, nA)}</td></tr>)}</tbody></table>
                <p className="small muted" style={{ marginTop: 6 }}>One employee can count in several rows.</p>
              </div>
              <CountTable title="By age group" rows={d.byAge} total={nA} />
              <CountTable title="By years in the LGU" rows={d.byYears} total={nA} />
            </div>
            <div style={{ height: 16 }} />
            <CountTable title="By present office assignment (largest first)" label="Office" rows={d.byOffice} total={nA} />
          </div>
          <div className="card">
            <h2>Separated employees <span className="muted small">(resigned, transferred out, retired, deceased)</span></h2>
            {nS === 0 ? <p className="muted">No separated employees on record.</p> : (
              <div className="grid g2">
                <CountTable title="By employment status" rows={d.sepStatus} total={nS} />
                <CountTable title="By reason for separation" rows={d.sepReason} total={nS} />
                <CountTable title="By sex" rows={d.sepSex} total={nS} />
                <CountTable title="By year of separation" rows={d.sepYear} total={nS} />
                <div style={{ gridColumn: '1 / -1' }}><CountTable title="By office" label="Office" rows={d.sepOffice} total={nS} /></div>
              </div>
            )}
          </div>
        </div>
        <div className="card stick" style={{ position: 'sticky', top: 16 }}>
          <h2>Reminders and checks</h2>
          {d.reminders.map(([label, n, href]) => (
            <div className="reminder" key={label}>
              <Link href={href} style={{ color: 'inherit' }}>{label}</Link>
              <b className={n ? '' : 'muted'}>{n}</b>
            </div>
          ))}
          <div className="row" style={{ marginTop: 12 }}>
            <Link className="btn sm" href="/alerts">Alerts →</Link>
            <Link className="btn sm" href="/checks">Data Check →</Link>
            <Link className="btn sm" href="/plantilla">Plantilla →</Link>
          </div>
        </div>
      </div>
    </>
  );
}
