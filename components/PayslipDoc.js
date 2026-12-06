'use client';
// Payslip in the payroll's own format (Payroll > Print payroll & payslips > Payslips), on plain paper
// (no letterhead), with the control number and O.R. number of released documents.
const fmt = (n) => (+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtB = (n) => (Math.abs(+n || 0) < 0.005 ? '' : fmt(n));
const MAND = ['GSIS_PS', 'HDMF_PS', 'PHIC_PS'];
const longDate = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '');

function Li({ l, v, sub }) { return <div className={'li' + (sub ? ' sub' : '')}><span>{l}</span><span className="n">{v}</span></div>; }

export default function PayslipDoc({ o, controlNo, pay }) {
  const folio = o.paper === 'folio';
  const page = (inner) => (
    <div className={'ps-sheet' + (folio ? ' folio' : '')}>
      <style>{`@media print { @page { size: ${folio ? '8.5in 13in' : 'A4 portrait'}; margin: 0; } }`}</style>
      {inner}
    </div>
  );
  if (!pay || !pay.period || !pay.slip) return page(<p className="noprint" style={{ color: '#a33' }}>This employee is not in any payroll period yet.</p>);
  const { entry: e, earnings, deductions, settings: st } = pay.slip;
  const dmp = Object.fromEntries(deductions.map((d) => [d.code, d]));
  const em = Object.fromEntries(earnings.map((d) => [d.code, d]));
  let claims = 0, adj = 0, ded = 0;
  for (const k in e.claims) claims += +e.claims[k] || 0;
  for (const k in e.adj) adj += ((em[k] && em[k].sign) ?? 1) * (+e.adj[k] || 0);
  for (const k in e.ded) ded += +e.ded[k] || 0;
  const gross = e.rate + e.pera + claims + adj;
  const adjTypes = earnings.filter((x) => x.kind === 'adj');
  const ot = adjTypes.filter((x) => /^OT/.test(x.code)), abs = adjTypes.filter((x) => x.sign < 0), oth = adjTypes.filter((x) => x.sign > 0 && !/^OT/.test(x.code) && +e.adj[x.code]);
  const av = (x) => { const v = +e.adj[x.code] || 0; return v ? (x.sign < 0 ? `(${fmt(v)})` : fmt(v)) : ''; };
  const ord = (c) => (dmp[c] && dmp[c].order) || 999;
  const others = Object.keys(e.ded).filter((c) => !MAND.includes(c) && c !== 'WTAX' && +e.ded[c]).sort((a, b) => ord(a) - ord(b));
  const [p1, p2] = pay.payouts || [];
  return page(
    <div className="slip">
      <div className="ps-ctrl">Control No.: <b>{controlNo || '(given when printed)'}</b></div>
      <div className="h"><b>{st.lgu || 'MUNICIPALITY OF ASUNCION'}</b><span>{st.province || 'Province of DAVAO DEL NORTE'}</span><div className="t">PAY SLIP</div></div>
      <div className="who"><span>Name of Employee:</span><b>{e.name}</b><span>Department:</span><b>{e.dept}</b><span>Position:</span><b>{e.position}</b><span>Period Covered:</span><b>{pay.period.label}</b></div>
      <div className="cols">
        <div><div className="ch">CLAIMS</div><Li l="BASIC SALARY" v={fmt(e.rate)} /><Li l="PERA" v={fmtB(e.pera)} />
          {earnings.filter((x) => x.kind === 'claim' && +e.claims[x.code]).map((x) => <Li key={x.code} l={x.name} v={fmt(e.claims[x.code])} />)}</div>
        <div><div className="ch">ADJUSTMENTS - ADD (DEDUCT)</div><div className="grp">OVERTIME</div>{ot.map((x) => <Li key={x.code} sub l={x.name.replace(/^Overtime – /, '')} v={av(x)} />)}
          {oth.length > 0 && <><div className="grp">OTHERS</div>{oth.map((x) => <Li key={x.code} sub l={x.name} v={av(x)} />)}</>}
          <div className="grp">ABSENCES</div>{abs.map((x) => <Li key={x.code} sub l={x.name} v={av(x)} />)}</div>
        <div><div className="ch">DEDUCTIONS</div><div className="grp">GOVERNMENT CONTRIBUTIONS</div>
          <Li sub l="GSIS" v={fmtB(e.ded.GSIS_PS)} /><Li sub l="HDMF" v={fmtB(e.ded.HDMF_PS)} /><Li sub l="PHIC" v={fmtB(e.ded.PHIC_PS)} /><Li sub l="Withholding Tax" v={fmtB(e.ded.WTAX)} />
          <div className="grp">LOANS / ADVANCES</div>{others.length ? others.map((c) => <Li key={c} sub l={(dmp[c] && dmp[c].short) || c} v={fmt(e.ded[c])} />) : <Li sub l="None" v="" />}</div>
        <div className="net"><div className="ch" style={{ margin: '0 -5pt' }}>NET PAY</div><div className="big"><span>PhP</span><span className="n">{fmt(pay.net)}</span></div>
          {p1 && <div className="li" style={{ padding: 0 }}><span>{p1.label}</span><span className="n">{fmt(p1.amount)}</span></div>}
          {p2 && <div className="li" style={{ padding: 0 }}><span>{p2.label}</span><span className="n">{fmt(p2.amount)}</span></div>}</div>
      </div>
      <div className="tot"><div><span>Total Claims</span><span className="n">{fmt(gross - adj)}</span></div><div><span>Net Adjustments</span><span className="n">{adj ? fmt(adj) : '-'}</span></div><div><span>Total Deductions</span><span className="n">{fmt(ded)}</span></div><div><span>PhP</span><span className="n">{fmt(pay.net)}</span></div></div>
      {e.remarks && <div className="note"><b>Remarks:</b> {e.remarks}</div>}
      <div className="note">Employer share (not deducted): GSIS {fmt(e.gov.GSIS_GS)} · ECC {fmt(e.gov.GSIS_ECC)} · Pag-IBIG {fmt(e.gov.HDMF_GS)} · PhilHealth {fmt(e.gov.PHIC_GS)}</div>
      <div className="foot"><div className="s">Prepared by:<b>{st.preparedBy}</b>{st.preparedByTitle}</div><div className="s">Noted by:<b>{st.notedBy}</b>{st.notedByTitle}</div><div className="rcv">Received by:<div>(Signature Over Printed Name)</div></div></div>
      <div className="ps-or">O.R. No.: <b>{o.orNo || '__________'}</b> &nbsp; Date: <b>{o.orDate ? longDate(o.orDate) : '__________'}</b></div>
    </div>
  );
}
