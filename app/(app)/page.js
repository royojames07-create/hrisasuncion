'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users, UserCheck, UserMinus, ClipboardList, TrendingUp, Award, Gift, Hourglass, CalendarClock, Cake,
  ShieldCheck, AlertTriangle, ChevronRight, FileClock, Wallet,
} from 'lucide-react';
import JocosNotice from '@/components/JocosNotice';
import { useHR, useCollection } from '@/lib/client';
import { useUser } from '@/components/Shell';
import { PageHead, Loading, CountTable, pct } from '@/components/ui';
import { Donut, HBars, SERIES, NEUTRAL } from '@/components/Charts';
import * as hr from '@/lib/hr';
import { EMPLOYMENT_STATUSES } from '@/lib/fields';

const real = (x) => x && !['N/A', 'NONE', '-', '—'].includes(String(x).trim().toUpperCase());
// Colour follows the category (same colour on every chart and after filtering)
const STATUS_COLOR = Object.fromEntries(EMPLOYMENT_STATUSES.map((s, i) => [s, SERIES[i]]));
const SEX_COLOR = { Male: SERIES[0], Female: SERIES[1] };
const SHORT = { 'REGULAR - PERMANENT': 'Regular / Permanent', TEMPORARY: 'Temporary', 'JOB ORDER': 'Job Order', 'CONTRACT OF SERVICE': 'Contract of Service', CASUAL: 'Casual', COTERMINOUS: 'Coterminous', ELECTIVE: 'Elective', HONORARIUM: 'Honorarium' };

function useClock() {
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return now;
}

function Hero({ user }) {
  const now = useClock();
  const opts = { timeZone: 'Asia/Manila' };
  const hour = now ? Number(now.toLocaleString('en-US', { ...opts, hour: 'numeric', hour12: false })) : 9;
  const greet = hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,';
  return (
    <div className="hero">
      <div className="hero-id">
        <span className="hero-seal"><img src="/seal.png" alt="Official seal of the Municipality of Asuncion" /></span>
        <div>
          <div className="greet">{greet}</div>
          <h1>{user}</h1>
          <span className="chip">● HRMO</span><span className="chip">Municipality of Asuncion</span>
        </div>
      </div>
      <div className="clock">
        <small>{now ? now.toLocaleDateString('en-US', { ...opts, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''}</small>
        <b>{now ? now.toLocaleTimeString('en-US', { ...opts, hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ' '}</b>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, sub, color, href }) {
  const router = useRouter();
  return (
    <div className={'kpi' + (href ? ' link' : '')} style={{ '--kpi': color }} onClick={href ? () => router.push(href) : undefined}>
      <span className="k-ico"><Icon size={22} strokeWidth={1.8} /></span>
      <div><div className="k-lbl">{label}</div><div className="k-val">{value}</div><div className="k-sub">{sub}</div></div>
    </div>
  );
}

export default function Dashboard() {
  const user = useUser();
  const { employees, asOf, loading, error } = useHR();
  const plantilla = useCollection('plantilla');
  const [allOffices, setAllOffices] = useState(false);

  const d = useMemo(() => {
    if (loading) return null;
    const active = employees.filter(hr.isActive);
    const sep = employees.filter((e) => !hr.isActive(e));
    const matched = hr.matchPlantilla(plantilla.rows || [], employees);
    const ps = hr.plantillaSummary(matched);
    const sexOf = (e) => e.sex || 'Not encoded';
    const nowY = Number(asOf.slice(0, 4));
    const yearOf = (e) => (!e.separationDate ? 'No date encoded' : Number(e.separationDate.slice(0, 4)) <= nowY - 5 ? 'Earlier years' : e.separationDate.slice(0, 4));
    const yearOrder = [0, 1, 2, 3, 4].map((k) => String(nowY - k)).concat(['Earlier years', 'No date encoded']);
    const statusItems = (rows) => hr.countBy(rows, (e) => e.employmentStatus || '(not encoded)', EMPLOYMENT_STATUSES)
      .map((x) => ({ label: SHORT[x.label] || x.label, count: x.count, color: STATUS_COLOR[x.label] || NEUTRAL }));
    const sexItems = (rows) => hr.countBy(rows, sexOf, ['Male', 'Female', 'Not encoded']).map((x) => ({ ...x, color: SEX_COLOR[x.label] || NEUTRAL }));
    return {
      active, sep, ps, matched,
      byStatus: statusItems(active),
      bySex: sexItems(active),
      byAge: hr.countBy(active, (e) => hr.ageGroup(e.age), hr.AGE_GROUPS),
      byYears: hr.countBy(active, (e) => hr.yearsGroup(e.yearsLgu), hr.YEARS_GROUPS),
      byOffice: hr.countBy(active, (e) => e.officeFull || '(no office)'),
      sepStatus: statusItems(sep),
      sepReason: hr.countBy(sep, (e) => e.status, hr.REASONS),
      sepYear: hr.countBy(sep, yearOf, yearOrder),
      sepSex: sexItems(sep),
      sepOffice: hr.countBy(sep, (e) => e.officeFull || '(no office)'),
      educ: [
        { label: "Doctor's degree", count: active.filter((e) => real(e.doctor)).length },
        { label: "Master's degree", count: active.filter((e) => real(e.master)).length },
        { label: "Bachelor's degree", count: active.filter((e) => real(e.bachelor)).length },
        { label: 'Civil service / other eligibility', count: active.filter((e) => real(e.eligibility)).length },
      ],
      reminders: [
        [TrendingUp, 'Step increments due (next 90 days)', hr.stepIncrements(employees, asOf).length, '/alerts'],
        [Award, 'Loyalty awards (next 12 months)', hr.loyaltyAwards(employees, asOf).length, '/alerts'],
        [FileClock, 'Temporary appointments: process eligibility', hr.temporaryAlerts(employees, asOf).length, '/alerts'],
        [Wallet, `Step increments & loyalty awards for the CY ${Number(asOf.slice(0, 4)) + 1} budget`, hr.budgetStepIncrements(employees, Number(asOf.slice(0, 4)) + 1).length + hr.budgetLoyaltyAwards(employees, Number(asOf.slice(0, 4)) + 1).length, '/alerts'],
        [Hourglass, 'Retirement (next 12 months, or already 65)', hr.retirements(employees, asOf).length, '/alerts'],
        [Gift, 'Pre-Retirement Program (age 60+)', hr.preRetirement(employees, asOf).length, '/alerts'],
        ...(() => { const r = hr.contractRenewals(employees, asOf); return r.active ? [[CalendarClock, `JO/COS & Honorarium contracts to prepare (end ${hr.fmtDate(r.current.end)})`, r.people.length, '/alerts']] : []; })(),
        ...(() => { const r = hr.contractRenewals(employees, asOf, 'casual'); return r.active ? [[CalendarClock, `Casual appointments to prepare (end ${hr.fmtDate(r.current.end)})`, r.people.length, '/alerts']] : []; })(),
        [Cake, 'Birthdays this month', hr.birthdaysThisMonth(employees, asOf).length, '/alerts'],
        [ShieldCheck, 'Records needing attention', hr.dataChecks(employees, matched).rows.length, '/checks'],
        [AlertTriangle, 'Plantilla rows to check', ps.toCheck, '/plantilla'],
      ],
    };
  }, [employees, plantilla.rows, asOf, loading]);

  if (loading || error || !d) return <Loading error={error} />;
  const nA = d.active.length, nS = d.sep.length, total = employees.length;

  if (!total) {
    return (
      <>
        <Hero user={user} />
        <div className="note">No employee records yet. Go to <Link href="/settings">Settings &amp; Import</Link> to import the Employees Directory workbook (.xlsx), or add employees one by one on the <Link href="/encode">Encoding</Link> page.</div>
      </>
    );
  }

  return (
    <>
      <Hero user={user} />
      <JocosNotice />

      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon={Users} label="Total employees" value={total} sub={`On record as of ${hr.longDate(asOf)}`} color={SERIES[0]} href="/master" />
        <Kpi icon={UserCheck} label="Active" value={nA} sub={`${pct(nA, total)} of all records`} color="#0f9d7a" href="/master" />
        <Kpi icon={UserMinus} label="Separated" value={nS} sub="Resigned, retired, transferred, deceased" color={SERIES[1]} />
        <Kpi icon={ClipboardList} label="Vacant permanent items" value={d.ps.permanent.vacant} sub={`${d.ps.permanent.filled} of ${d.ps.permanent.total} filled`} color={SERIES[6]} href="/plantilla" />
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="card chart-card"><h2>Employment status</h2><div className="sub">Active employees</div><Donut items={d.byStatus} centerLabel="Active employees" /></div>
        <div className="card chart-card"><h2>Sex</h2><div className="sub">Active employees</div><Donut items={d.bySex} centerLabel="Active employees" /></div>
        <div className="card chart-card"><h2>Permanent plantilla</h2><div className="sub">Filled and vacant items (separated incumbents count as vacant)</div>
          <Donut items={[{ label: 'Filled', count: d.ps.permanent.filled, color: SERIES[0] }, { label: 'Vacant', count: d.ps.permanent.vacant, color: SERIES[1] }]} centerLabel="Permanent items" />
        </div>
      </div>

      <div className="split wide-side" style={{ marginBottom: 16 }}>
        <div className="grid g2">
          <div className="card chart-card"><h2>Age group</h2><div className="sub">Active employees</div><HBars items={d.byAge} total={nA} /></div>
          <div className="card chart-card"><h2>Years in the LGU</h2><div className="sub">Active employees</div><HBars items={d.byYears} total={nA} /></div>
          <div className="card chart-card" style={{ gridColumn: '1 / -1' }}>
            <h2>Present office assignment</h2><div className="sub">Active employees, largest first</div>
            <HBars items={d.byOffice} total={nA} limit={allOffices ? undefined : 10} onMore={() => setAllOffices(true)} />
          </div>
          <div className="card chart-card" style={{ gridColumn: '1 / -1' }}>
            <h2>Education and eligibility</h2><div className="sub">Active employees; one employee can count in several rows</div>
            <HBars items={d.educ} total={nA} color={SERIES[2]} />
          </div>
        </div>
        <div className="card stick" style={{ position: 'sticky', top: 16 }}>
          <h2>Reminders and checks</h2>
          {d.reminders.map(([Icon, label, n, href]) => (
            <Link className="rem" href={href} key={label}>
              <span className="r-ico"><Icon size={17} strokeWidth={1.8} /></span>
              <span className="r-lbl">{label}</span>
              <span className={'r-n' + (n ? '' : ' muted')}>{n}</span>
              <ChevronRight size={16} className="muted" />
            </Link>
          ))}
        </div>
      </div>

      <h2 style={{ margin: '6px 0 12px' }}>Separated employees</h2>
      {nS === 0 ? <div className="note">No separated employees on record.</div> : (
        <div className="grid g3" style={{ marginBottom: 16 }}>
          <div className="card chart-card"><h2>Reason for separation</h2><div className="sub">Separated employees</div><Donut items={d.sepReason} centerLabel="Separated" /></div>
          <div className="card chart-card"><h2>Employment status</h2><div className="sub">Separated employees</div><Donut items={d.sepStatus} centerLabel="Separated" /></div>
          <div className="card chart-card"><h2>Year of separation</h2><div className="sub">Separated employees</div><HBars items={d.sepYear.filter((x) => x.count)} total={nS} color={SERIES[1]} /></div>
        </div>
      )}

      <details className="card more">
        <summary>Show the detailed count tables</summary>
        <div className="grid g2">
          <CountTable title="Active by employment status" rows={hr.countBy(d.active, (e) => e.employmentStatus || '(not encoded)', EMPLOYMENT_STATUSES)} total={nA} />
          <CountTable title="Active by sex" rows={d.bySex} total={nA} />
          <CountTable title="Active by age group" rows={d.byAge} total={nA} />
          <CountTable title="Active by years in the LGU" rows={d.byYears} total={nA} />
          <div style={{ gridColumn: '1 / -1' }}><CountTable title="Active by office" label="Office" rows={d.byOffice} total={nA} /></div>
          {nS > 0 && <>
            <CountTable title="Separated by reason" rows={d.sepReason} total={nS} />
            <CountTable title="Separated by year" rows={d.sepYear} total={nS} />
            <CountTable title="Separated by sex" rows={d.sepSex} total={nS} />
            <CountTable title="Separated by office" label="Office" rows={d.sepOffice} total={nS} />
          </>}
        </div>
      </details>
    </>
  );
}
