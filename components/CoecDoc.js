'use client';
// Certificate of Employment with Compensation (HRMO template: Arial, compensation table on the letterhead).
import { LetterheadPage, ControlNo, OrLine } from '@/components/ui';
import * as hr from '@/lib/hr';
import { coeName } from '@/components/CoeDoc';

// Rows of the compensation table: [key, label, monthly?] — yearly-only items have no monthly rate
export const COMP_ROWS = [
  ['basic', 'Basic Salary', true], ['pera', 'Personnel Economic Relief Allowance (PERA)', true],
  ['rata', 'Representation and Transportation Allowance (RATA)', true], ['magna', 'Magna Carta Benefits for Health Professionals (R.A. No. 7305)', true],
  ['mobile', 'Mobile Allowance', true], ['midyear', 'Mid-Year Bonus', false], ['yearend', 'Year-End Bonus', false],
  ['cashgift', 'Cash Gift', false], ['clothing', 'Clothing Allowance', false],
];

// Starting amounts from the employee record (the user can change or leave out any row)
export function defaultComp(e) {
  const basic = Math.round((hr.num(e.actualSalary) / 12) * 100) / 100;
  const plantilla = ['REGULAR - PERMANENT', 'TEMPORARY', 'COTERMINOUS', 'ELECTIVE', 'CASUAL'].includes(e.employmentStatus);
  const v = { basic, pera: plantilla ? 2000 : 0, rata: hr.num(e.rata), magna: hr.num(e.magnaCarta), mobile: hr.num(e.mobileAllowance), midyear: plantilla ? basic : 0, yearend: plantilla ? basic : 0, cashgift: plantilla ? 5000 : 0, clothing: plantilla ? 7000 : 0 };
  return Object.fromEntries(COMP_ROWS.map(([k, , m]) => [k, { amount: v[k] ? String(v[k]) : '', on: !!v[k] || k === 'basic' }]));
}

function ordinalParts(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return [n, s[(v - 20) % 10] || s[v] || s[0]]; }

export default function CoecDoc({ e, o, settings, controlNo }) {
  const male = /^m/i.test(e.sex || '');
  const He = male ? 'He' : 'She', he = male ? 'he' : 'she';
  const active = hr.isActive(e);
  const sp = hr.splitName(e.name);
  const surname = (e.cscLast || sp.last).toUpperCase();
  const lgu = `Local Government Unit of ${settings.lguName.replace(/^Municipality of /, '')}`;
  const place = `${settings.lguName.replace(/^Municipality of /, '')}, ${settings.province.replace(/^Province of /, '')}`;
  const since = o.from || e.doe || e.doePerm;
  const status = (e.employmentStatus === 'REGULAR - PERMANENT' ? 'PERMANENT' : e.employmentStatus || '').toUpperCase();
  const comp = o.comp || {};
  const rows = COMP_ROWS.filter(([k]) => comp[k] && comp[k].on).map(([k, label, monthly]) => {
    const a = hr.num(comp[k].amount);
    return { k, label, monthly: monthly ? a : null, annual: monthly ? a * 12 : a };
  });
  const totM = rows.reduce((s, r) => s + (r.monthly || 0), 0), totA = rows.reduce((s, r) => s + r.annual, 0);
  const year = (o.date || hr.todayISO()).slice(0, 4);
  const [d, suf] = ordinalParts(Number((o.date || '').slice(8, 10)) || 1);
  const month = o.date ? new Date(Date.UTC(+o.date.slice(0, 4), +o.date.slice(5, 7) - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }) : '';
  const m = (n) => (n ? hr.money(n) : '');
  return (
    <LetterheadPage paper={o.paper}>
      <div className="coec">
        <ControlNo no={controlNo} />
        <div className="coec-title">CERTIFICATE OF EMPLOYMENT<br />WITH COMPENSATION</div>
        <p><b>TO WHOM IT MAY CONCERN:</b></p>
        <p>
          This is to certify that <b>{male ? 'MR.' : 'MS.'} {coeName(e)}</b> {active ? 'has been employed' : 'was employed'} with the {lgu}, {settings.province.replace(/^Province of /, '')} since <b>{hr.longDate(since) || '—'}</b> {active ? 'up to the present' : <>until <b>{hr.longDate(e.separationDate) || '—'}</b></>}.
          {' '}{He} {active ? 'currently holds' : 'held'} the position of <b>{String(e.position || '—').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').toUpperCase()}</b>{e.sg ? <>, Salary Grade <b>{e.sg}</b></> : null}{e.step ? <>, Step <b>{e.step}</b></> : null}, under <b>{status}</b> status, and {active ? 'is' : 'was'} assigned at the <b>{String(e.officeFull || e.office || '—').toUpperCase()}</b>.
        </p>
        <p>This is to further certify that, based on the records of this Office, {he} {active ? 'receives' : 'received'} the following compensation and benefits for Calendar Year <b>{year}</b>:</p>
        <table className="coec-table">
          <colgroup><col style={{ width: '50%' }} /><col style={{ width: '25%' }} /><col style={{ width: '25%' }} /></colgroup>
          <thead><tr><th>Compensation / Benefit</th><th>Monthly Rate (₱)</th><th>Annual Amount (₱)</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.k}><td>{r.label}</td><td className="r">{r.monthly === null ? '—' : m(r.monthly)}</td><td className="r">{m(r.annual)}</td></tr>)}
            <tr className="tot"><td>TOTAL</td><td className="r">{m(totM)}</td><td className="r">{m(totA)}</td></tr>
          </tbody>
        </table>
        <p>This certification is issued upon the request of <b>{male ? 'MR.' : 'MS.'} {surname}</b> for {o.purpose}.</p>
        <p>Issued this <b>{d}<sup>{suf}</sup></b> day of <b>{month} {year}</b> at the Municipal Hall, {settings.hallAddress || 'Cambanogoy'}, {place}, Philippines.</p>
        <div className="coec-sign"><b>{o.sigName}</b><span>{o.sigPos}</span><span>{lgu}</span></div>
        <OrLine orNo={o.orNo} orDate={o.orDate} />
      </div>
    </LetterheadPage>
  );
}
