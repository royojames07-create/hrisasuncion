'use client';
import { LetterheadPage, ControlNo, OrLine } from '@/components/ui';
import { srDate, srName, sortRows } from '@/lib/servicerecord';
import { longDate } from '@/lib/hr';

// The Service Record as printed: HRMO letterhead + the layout of the HRMO template
export default function ServiceRecordDoc({ emp, rows, date, sigName, sigPos, controlNo, orNo, orDate, paper }) {
  const n = srName(emp);
  const lines = sortRows(rows);
  return (
    <LetterheadPage paper={paper}>
      <div className="sr-doc">
        <ControlNo no={controlNo} />
        <div className="title" style={{ marginBottom: 0 }}>Service Record</div>
        <div className="sr-sub">(To be accomplished by the employer)</div>

        <div className="sr-name">
          <div><b>{n.surname}</b><span>Surname</span></div>
          <div><b>{n.given}</b><span>Given name</span></div>
          <div><b>{n.middle}</b><span>Middle name</span></div>
          <div><b>{n.maiden || ' '}</b><span>Maiden name if married</span></div>
        </div>
        <div className="sr-birth">
          <div><b>{emp.birthdate ? longDate(emp.birthdate) : ' '}</b><span>Birthday</span></div>
          <div><b>{emp.placeOfBirth || ' '}</b><span>Place of birth</span></div>
          <p className="sr-note">Data herein should be checked from Birth or Baptismal Certificate or some other reliable document.</p>
        </div>

        <p className="sr-cert">This is to certify that the employee named above actually rendered service in this office as shown by the service record below, each line of which is supported by appointment and other papers actually issued by this office and approved by the authorities concerned.</p>

        <table className="sr-table">
          <colgroup>
            <col style={{ width: '8.5%' }} /><col style={{ width: '8.5%' }} /><col style={{ width: '19%' }} /><col style={{ width: '10%' }} />
            <col style={{ width: '10%' }} /><col style={{ width: '16%' }} /><col style={{ width: '7%' }} /><col style={{ width: '6.5%' }} />
            <col style={{ width: '7%' }} /><col style={{ width: '7.5%' }} />
          </colgroup>
          <thead>
            <tr><th colSpan={2}>SERVICE</th><th colSpan={3}>RECORD OF APPOINTMENT</th><th colSpan={2}>OFFICE/ENTITY/DIVISION</th><th>LEAVE OF</th><th colSpan={2}>SEPARATION</th></tr>
            <tr><th colSpan={2}>INCLUSIVE DATES</th><th rowSpan={2}>DESIGNATION</th><th rowSpan={2}>STATUS</th><th rowSpan={2}>SALARY</th><th colSpan={2}>STATION/PLACE</th><th>ABSENCE</th><th rowSpan={2}>Date</th><th rowSpan={2}>Cause</th></tr>
            <tr><th>FROM</th><th>TO</th><th>ASSIGNMENT</th><th>BRANCH</th><th>W/OUT PAY</th></tr>
          </thead>
          <tbody>
            {lines.length === 0 && <tr><td colSpan={10} style={{ textAlign: 'center' }}>No service history recorded.</td></tr>}
            {lines.map((x, i) => (
              <tr key={x.id || i}>
                <td className="c">{srDate(x.from, x.fromText)}</td>
                <td className="c">{srDate(x.to, x.toText)}</td>
                <td>{x.designation}{x.remarks && <div className="sr-rem">{x.remarks}</div>}</td>
                <td className="c">{x.status}</td>
                <td className="r">{x.salary}</td>
                <td>{x.station}</td>
                <td className="c">{x.branch}</td>
                <td className="c">{x.lwop}</td>
                <td className="c">{srDate(x.sepDate, x.sepDateText) || (x.sepCause ? '' : '-')}</td>
                <td className={x.sepCause && x.sepCause.length > 40 ? 'small-cause' : ''}>{x.sepCause || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="sr-cert" style={{ marginTop: 12 }}>Issued in compliance with Executive Order No. 54 dated August 10, 1954 and in accordance with Circular No. 58, dated August 10, 1954 of the System.</p>

        <div className="sr-sign">
          <div className="sr-date"><b>{date ? longDate(date).toUpperCase() : ' '}</b><span>Date</span></div>
          <div className="sr-signer">
            <div className="lbl">CERTIFIED CORRECT:</div>
            <b>{sigName || ' '}</b><span>{sigPos}</span>
          </div>
        </div>
        <OrLine orNo={orNo} orDate={orDate} />
      </div>
    </LetterheadPage>
  );
}
