'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, EmpPicker, attempt } from '@/components/ui';
import { resizeImage } from '@/lib/photo';
import * as hr from '@/lib/hr';
import { statusHistory, srDate, srSalary } from "@/lib/servicerecord";
import { positionHistory, historyText } from '@/lib/occupancy';
import ConvertTemporary from '@/components/ConvertTemporary';

const dash = (v) => (v === null || v === undefined || v === '' ? '—' : v);

function KV({ rows }) {
  return <div className="kv">{rows.map(([k, v]) => [<div key={k + 'k'}>{k}</div>, <div key={k + 'v'}>{dash(v)}</div>])}</div>;
}

export default function Search() {
  const { employees, settings, asOf, loading, error } = useHR();
  const plantilla = useCollection('plantilla');
  const ipcr = useCollection('ipcr');
  const trainings = useCollection('trainings');
  const service = useCollection('service');
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id');
  const e = employees.find((x) => x.id === id);
  const [photo, setPhoto] = useState(null);
  const [convert, setConvert] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    setPhoto(null);
    if (!id) return;
    let alive = true;
    api.get('photos', id).then((p) => alive && setPhoto(p.src || null)).catch(() => alive && setPhoto(''));
    return () => { alive = false; };
  }, [id]);

  const extra = useMemo(() => {
    if (!e) return null;
    const matched = hr.matchPlantilla(plantilla.rows || [], employees);
    const item = matched.find((p) => p.empId === e.id);
    const myIpcr = (ipcr.rows || []).filter((r) => r.employeeId === e.id).sort((a, b) => `${b.year}${b.period}`.localeCompare(`${a.year}${a.period}`));
    const myTr = (trainings.rows || []).filter((r) => r.employeeId === e.id).sort((a, b) => String(b.from).localeCompare(String(a.from)));
    const mySh = (service.rows || []).filter((r) => r.employeeId === e.id).sort((a, b) => String(a.from).localeCompare(String(b.from)));
    return { item, myIpcr, myTr, mySh };
  }, [e, plantilla.rows, ipcr.rows, trainings.rows, service.rows, employees]);

  async function upload(f) {
    if (!f) return;
    await attempt(async () => {
      const src = await resizeImage(f);
      await api.update('photos', e.id, { src, employee: e.name });
      setPhoto(src);
    }, 'Photo saved.');
  }
  async function removePhoto() {
    if (!confirm('Remove this photo?')) return;
    await attempt(async () => { await api.remove('photos', e.id); setPhoto(''); }, 'Photo removed.');
  }

  if (loading || error) return <Loading error={error} />;

  const notApplicable = 'Not applicable (active Regular/Permanent and Coterminous only)';
  const salary = e && hr.isJoCos(e)
    ? (e.dailyRate ? `₱${hr.money(e.dailyRate)} / day` : '—')
    : e && e.employmentStatus === 'HONORARIUM' ? (e.monthlyRate ? `₱${hr.money(e.monthlyRate)} / month` : '—')
    : e ? [e.sg && `SG ${e.sg}`, e.step && `Step ${e.step}`].filter(Boolean).join(' · ') || '—' : '';

  return (
    <>
      <PageHead title="Employee Search" sub="Type the employee's full or partial name (surname or first name) and pick from the list.">
        <EmpPicker employees={employees} value={id} onPick={(x) => router.push(`/search?id=${x.id}`)} autoFocus={!id} style={{ width: 340 }} />
      </PageHead>

      {!e && <div className="note">{id ? 'That employee could not be found. They may have been deleted.' : 'Pick an employee above to see their profile.'}</div>}

      {e && extra && (
        <>
          <div className="card">
            <div className="profile-top">
              <div>
                <div className="photo">{photo ? <img src={photo} alt={e.name} /> : photo === null ? 'Loading…' : <span>No photo yet.</span>}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <button className="sm" onClick={() => fileRef.current?.click()}>{photo ? 'Replace photo' : 'Upload photo'}</button>
                  {photo && <button className="sm danger" onClick={removePhoto}>Remove</button>}
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={(ev) => { upload(ev.target.files[0]); ev.target.value = ''; }} />
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 240 }}>
                <h1 style={{ fontSize: 24 }}>{e.name}</h1>
                <div className="muted">{dash(e.position)} · {dash(e.officeFull)}</div>
                <div className="row" style={{ margin: '8px 0 14px' }}>
                  <span className={'pill ' + (hr.isActive(e) ? 'ok' : 'bad')}>{(e.status || 'Active').toUpperCase()}</span>
                  <span className="pill brand">{dash(e.employmentStatus)}</span>
                  {e.designation && <span className="pill">{e.designation}</span>}
                </div>
                <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
                  <div className="stat"><div className="v" style={{ fontSize: 20 }}>{e.age ?? '—'}{e.age != null ? ' yrs' : ''}</div><div className="l">Age</div></div>
                  <div className="stat"><div className="v" style={{ fontSize: 20 }}>{e.yearsLgu ?? '—'}{e.yearsLgu != null ? (e.yearsLgu === 1 ? ' yr' : ' yrs') : ''}</div><div className="l">Years in the LGU</div></div>
                  <div className="stat"><div className="v" style={{ fontSize: 20 }}>{e.yearsPerm ?? '—'}{e.yearsPerm != null ? (e.yearsPerm === 1 ? ' yr' : ' yrs') : ''}</div><div className="l">Years in the Government</div></div>
                  <div className="stat"><div className="v" style={{ fontSize: 20 }}>{salary}</div><div className="l">Salary grade / daily rate</div></div>
                  <div className="stat"><div className="v" style={{ fontSize: 20 }}>{dash(e.sex)}</div><div className="l">Sex</div></div>
                </div>
                <div className="row noprint" style={{ marginTop: 12 }}>
                  <Link className="btn primary sm" href={`/encode?id=${e.id}`}>Edit record</Link>
                  {e.employmentStatus === 'TEMPORARY' && hr.isActive(e) && <button className="sm" onClick={() => setConvert(e)}>Convert to permanent…</button>}
                  {convert && <ConvertTemporary emp={convert} onClose={() => setConvert(null)} />}
                  <Link className="btn sm" href={`/certificates?id=${e.id}`}>Certificate / Service Record</Link>
                  <Link className="btn sm" href={`/ipcr?emp=${e.id}`}>IPCR</Link>
                  <Link className="btn sm" href={`/trainings?emp=${e.id}`}>Trainings</Link>
                  <Link className="btn sm" href={`/service?emp=${e.id}`}>Service history</Link>
                </div>
              </div>
            </div>
          </div>

          <div className="grid g2">
            <div className="card"><h3>Personal information</h3>
              <KV rows={[['Birthdate', hr.longDate(e.birthdate)], ['Age', e.age], ['Sex', e.sex], ['Civil status', e.civilStatus], ['Eligibility', e.eligibility]]} />
            </div>
            <div className="card"><h3>Employment details</h3>
              <KV rows={[['Employment status', e.employmentStatus], ['Salary grade', e.sg], ['Daily rate (if COS/JO)', e.dailyRate && `₱${hr.money(e.dailyRate)}`], ['Annual salary', e.actualSalary && `₱${hr.money(e.actualSalary)}`], ['Date of employment', hr.longDate(e.doe)], ['Date of original appointment', hr.longDate(e.doePerm)], ['Date of last promotion/appointment', hr.longDate(e.lastPromotion)], ['Years in the LGU (from the first day, JO/COS included)', e.yearsLgu], ['Years in the Government (from the original appointment)', e.yearsPerm]]} />
            </div>
            <div className="card"><h3>Education</h3>
              <KV rows={[["Bachelor's degree", e.bachelor], ["Master's degree", e.master], ["Doctor's degree", e.doctor], ['Highest educational attainment (if no college degree)', e.highestEduc]]} />
            </div>
            <div className="card"><h3>Present assignment</h3>
              <KV rows={[['Present office assignment', e.officeFull], ['Official station', e.stationFull], ['Designation/s', e.designation]]} />
            </div>
            <div className="card"><h3>Government ID numbers</h3>
              <KV rows={[['GSIS BP number', e.gsis], ['PhilHealth number', e.philhealth], ['Pag-IBIG (HDMF) MID number', e.pagibig], ['SSS number', e.sss], ['TIN', e.tin]]} />
            </div>
            <div className="card"><h3>Personal and contact details</h3>
              <KV rows={[['Residential address', e.address], ['Contact number', e.contact], ['Email address', e.email], ['Emergency contact', [e.emergencyName, e.emergencyContact].filter(Boolean).join(' · ')]]} />
            </div>
          </div>

          <div className="card"><h3>Contract, reminders, training and performance</h3>
            <div className="grid g2">
              <KV rows={[
                ['Current contract (JO/COS/Casual)', e.contractStart || e.contractEnd ? `${hr.fmtDate(e.contractStart) || '?'} to ${hr.fmtDate(e.contractEnd) || '?'}` : ''],
                ['Next step increment', hr.nextStepIncrement(e, asOf) || notApplicable],
                ['Retirement dates', hr.retirementDates(e) || notApplicable],
                ['Trainings (total)', extra.myTr.length ? `${extra.myTr.length} training(s), ${extra.myTr.reduce((s, t) => s + hr.num(t.hours), 0)} hours` : 'No trainings recorded'],
              ]} />
              <KV rows={[
                ['Plantilla item', extra.item ? `${extra.item.type} · Item ${extra.item.itemNew || extra.item.itemOld} · ${extra.item.position}` : 'Not in the Plantilla of Personnel'],
                ['Next loyalty award', hr.nextLoyalty(e, asOf) || notApplicable],
                ['Latest IPCR rating', extra.myIpcr[0] ? `${extra.myIpcr[0].rating}  ${hr.adjectival(extra.myIpcr[0].rating)}  (${extra.myIpcr[0].period} ${extra.myIpcr[0].year})` : 'No rating recorded'],
                ['Latest training', extra.myTr[0] ? `${extra.myTr[0].title} (${hr.fmtDate(extra.myTr[0].from)})` : ''],
              ]} />
            </div>
          </div>

          {extra.myIpcr.length > 0 && (
            <div className="card"><h3>IPCR ratings</h3>
              <table><thead><tr><th>Period</th><th>Year</th><th className="num">Rating</th><th>Adjectival</th><th>Remarks</th></tr></thead>
                <tbody>{extra.myIpcr.map((r) => <tr key={r.id}><td>{r.period}</td><td>{r.year}</td><td className="num">{r.rating}</td><td>{hr.adjectival(r.rating)}</td><td>{r.remarks}</td></tr>)}</tbody></table>
            </div>
          )}
          {extra.item && positionHistory(extra.item, extra.item).length > 0 && (
            <div className="card">
              <div className="cardhead"><h3 style={{ margin: 0 }}>History of the position: {extra.item.position}, Item {extra.item.itemNew || extra.item.itemOld}</h3><Link className="small" href="/plantilla">Plantilla Items →</Link></div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>{positionHistory(extra.item, extra.item).map((h, i) => <li key={i} className="small">{historyText(h)}{h.reason && !h.inferred ? ` — ${h.reason}` : ''}</li>)}</ul>
            </div>
          )}
          {extra.mySh.length > 0 && (
            <div className="card">
              <div className="cardhead"><h3 style={{ margin: 0 }}>Employment status history</h3><Link className="small" href={`/service?emp=${e.id}`}>Open Service History →</Link></div>
              <div className="row" style={{ gap: 8, alignItems: 'stretch' }}>
                {statusHistory(extra.mySh).map((h, i, arr) => (
                  <div key={i} className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                    <div className="stat" style={{ padding: '8px 12px', minWidth: 150 }}>
                      <div style={{ fontWeight: 700 }}>{h.status}</div>
                      <div className="small muted">{srDate(h.from, h.fromText) || '?'} – {srDate(h.to, h.toText) || 'Present'}</div>
                    </div>
                    {i < arr.length - 1 && <span className="muted">→</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {extra.mySh.length > 0 && (
            <div className="card"><h3>Service history</h3>
              <table><thead><tr><th>From</th><th>To</th><th>Designation</th><th>Status</th><th className="num">Salary</th><th>Station</th></tr></thead>
                <tbody>{extra.mySh.map((r) => <tr key={r.id}><td>{srDate(r.from, r.fromText)}</td><td>{srDate(r.to, r.toText) || 'Present'}</td><td>{r.designation}{r.remarks && <div className="small muted">{r.remarks}</div>}</td><td>{r.status}</td><td className="num">{srSalary(r.salary)}</td><td>{r.station}</td></tr>)}</tbody></table>
            </div>
          )}

          <div className="card"><h3>Status and separation</h3>
            <KV rows={[['Employee status', e.status || 'Active'], ['Date of separation', hr.longDate(e.separationDate)], ['Remarks', e.remarks]]} />
          </div>
        </>
      )}
    </>
  );
}
