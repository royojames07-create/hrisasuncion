'use client';
// Certificate of Employment, worded like the HRMO certification (Verdana 12 pt on the HRMO letterhead).
import { LetterheadPage, ControlNo } from '@/components/ui';
import * as hr from '@/lib/hr';
import { pesosInWords } from '@/lib/words';

const PLANTILLA = ['REGULAR - PERMANENT', 'TEMPORARY', 'COTERMINOUS', 'ELECTIVE', 'CASUAL'];
const money = (n) => `Php${hr.money(n)}`;
const amount = (n) => `${pesosInWords(n)} (${money(n)})`;
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function issuedLine(iso) { const [y, m, d] = iso.split('-').map(Number); return `${ordinal(d)} day of ${new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })} ${y}`; }

// MS. MA. ANABIE S. RESCO / MR. EFREN L. AURELIO, JR.
export function coeName(e) {
  const s = hr.splitName(e.name);
  let first = e.cscFirst && e.cscLast ? e.cscFirst : s.first;
  let ext = s.ext || '';
  const m = first.match(/\s+(JR\.?|SR\.?|II|III|IV|V)$/i);
  if (m) { ext = m[1]; first = first.slice(0, m.index); }
  const mid = e.cscMiddle ? String(e.cscMiddle).replace(/\./g, '').charAt(0) : s.middleInitial;
  const last = e.cscLast || s.last;
  const ext2 = ext ? `, ${ext.toUpperCase().replace(/^(JR|SR)$/, '$1.')}` : '';
  return `${first}${mid ? ` ${mid}.` : ''} ${last}${ext2}`.replace(/\s+/g, ' ').trim().toUpperCase();
}

export default function CoeDoc({ e, o, settings, controlNo }) {
  const male = /^m/i.test(e.sex || '');
  const he = male ? 'he' : 'she', He = male ? 'He' : 'She', him = male ? 'him' : 'her';
  const active = hr.isActive(e);
  const st = e.employmentStatus || '';
  const plantilla = PLANTILLA.includes(st);
  const jocos = hr.isJoCos(e) || st === 'HONORARIUM';
  const tag = jocos ? ` (${st === 'HONORARIUM' ? 'Honorarium' : hr.joOrCos(e) === 'JO' ? 'Job Order' : 'Contract of Service'})` : st === 'CASUAL' ? ' (Casual)' : '';
  const relation = !active ? 'was formerly connected with' : st === 'REGULAR - PERMANENT' ? 'is a permanent employee with' : st === 'TEMPORARY' ? 'is a temporary employee with' : 'is presently connected with';
  const office = e.officeFull ? `${e.officeFull}${e.office && e.office !== e.officeFull ? ` (${e.office})` : ''}` : e.office || '—';
  const place = `${settings.lguName.replace(/^Municipality of /, '')}, ${settings.province.replace(/^Province of /, '')}`;
  const monthly = hr.num(o.monthly) || (st === 'HONORARIUM' ? hr.num(e.monthlyRate) : jocos ? hr.num(e.dailyRate) * 22 : hr.num(e.actualSalary) / 12);
  const from = o.from || (plantilla ? e.doePerm || e.doe : e.doe);
  const until = active ? 'present' : hr.longDate(e.separationDate) || '—';
  const rate = plantilla ? 'a Monthly Rate of' : 'a monthly salary of';
  const extras = [];
  if (plantilla && o.allowances === 'Yes') {
    extras.push(`Personnel Economic Relief Assistance of Two Thousand Pesos, (PhP2,000.00)`);
    const rata = hr.num(o.rata), mobile = hr.num(o.mobile), magna = hr.num(o.magna); // encoded for this request
    if (rata) extras.push(`Monthly Representation and Transportation Allowance (RATA) of ${pesosInWords(rata).replace(/ ONLY$/, '')} (PhP${hr.money(rata)})`);
    if (mobile) extras.push(`Monthly Mobile Allowance of ${pesosInWords(mobile).replace(/ ONLY$/, '')} (PhP${hr.money(mobile)})`);
    if (magna) extras.push(`Magna Carta of ${pesosInWords(magna).replace(/ ONLY$/, '')} (PhP${hr.money(magna)})`);
  }
  const pay = o.salary === 'Yes' && monthly
    ? <> and {he} {active ? 'is' : 'was'} receiving {rate} {amount(monthly)}{extras.length ? `, ${extras.join(', ')},` : ''}</>
    : null;

  return (
    <LetterheadPage paper={o.paper}>
      <div className="coe">
        <ControlNo no={controlNo} />
        <div className="coe-title">CERTIFICATION</div>
        <p>TO WHOM IT MAY CONCERN:</p>
        <p className="ind">
          This is to certify that <b>{male ? 'MR.' : 'MS.'} {coeName(e)}</b> {relation} this <b>LOCAL GOVERNMENT UNIT</b> as <b>{String(e.position || '—').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').toUpperCase()}</b>{tag} assigned at {office}, {place}{pay} from {hr.longDate(from) || '—'} until {until}.
        </p>
        {o.character === 'Yes' && (
          <p className="ind">This is to certify further, that the above-named employee is known to be of good moral character and law-abiding citizen. {He} has never been accused nor charged of any criminal offense nor has a pending administrative case been filed against {him}.</p>
        )}
        <p className="ind">This certification is being issued to the above-named person for {o.purpose}.</p>
        <p className="ind">Issued this {issuedLine(o.date)} at the {settings.lguName}, {settings.province.replace(/^Province of /, '')}, Philippines.</p>
        <div className="coe-sign">
          <b>{o.sigName}</b>
          <span>{o.sigPos}</span>
        </div>
        <div className="coe-ctrl">
          <div>CTRL NO. {controlNo || ''}</div>
          <div>OR. NO: {o.orNo || ''}{o.orDate ? ` (${hr.fmtDate(o.orDate)})` : ''}</div>
        </div>
      </div>
    </LetterheadPage>
  );
}
