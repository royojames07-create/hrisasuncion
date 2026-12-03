'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection, api } from '@/lib/client';
import { statusChangeLines, datesForNewStatus, titleStatus } from '@/lib/servicerecord';
import { PageHead, Loading, EmpPicker, Input, Modal, attempt, toast } from '@/components/ui';
import PdsUpload from '@/components/PdsUpload';
import { EMPLOYEE_FIELDS, REQUIRED } from '@/lib/fields';
import * as hr from '@/lib/hr';

const GROUPS = [
  ['main', 'Employee information'],
  ['csc', 'CSC / IGHR information (for the CSC Inventory of Government Human Resources)'],
  ['personal', 'Government IDs, personal data, contract and step increment'],
];
const HINTS = {
  name: 'SURNAME, FIRST NAME M.I. (saved in capital letters)', sg: 'Type N/A for JO/COS', eligibility: 'Type NONE if none',
  status: 'Change only when the employee leaves', separationDate: 'Required if status is not Active', remarks: 'e.g., Office Order or reference no.',
  cscLast: 'Blank = taken from Name of Employee.', cscFirst: 'e.g. JUAN JR. Blank = taken from Name of Employee.', cscMiddle: 'Complete middle name, not the initial.',
  posClass: 'Blank = 1 if SG 1-10, 2 if SG 11 and up.', apptStatus: 'Blank = from Employment Status.', lastPromotion: 'Step increments are counted every 3 years from this date or the Date of Employment (Permanent/Regular), whichever is later.',
  doePerm: 'Also used for step increments when it is later than the Date of Last Promotion.',
  tempApptDate: 'For Temporary appointees: the one-year appointment ends a year after this date; the eligibility reminder starts 3 months before.',
  csLevel: 'Blank = estimated from Eligibility (check it).', cscEducLevel: 'As of first/original appointment. Blank = from the degrees encoded.',
  jocosc6: 'Plantilla positions only. Choose "No" if none.', natureOfWorkSpecify: 'e.g. Driver, Janitor. Blank = position title.',
  yearsCasual: 'Whole years. Blank = counted from Date of Employment.', yearFirstJo: 'YYYY. Blank = year of Date of Employment.',
  contractEnd: 'Used for the contract-expiry alerts.', lastStepIncrement: 'For reference only.',
};
const LIST_NAMES = { plantilla: 'IGHR Plantilla', casual: 'IGHR Casual-Contractual', jocos: 'IGHR JO-COS' };

export default function Encode() {
  const { employees, settings, asOf, loading, error } = useHR();
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get('id');
  const current = employees.find((e) => e.id === id);
  const [form, setForm] = useState({ status: 'Active' });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [pdsOpen, setPdsOpen] = useState(false);
  const [change, setChange] = useState(null); // employment status change waiting for its date of appointment
  const service = useCollection('service');

  useEffect(() => {
    if (current) {
      const { age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = current;
      setForm(raw);
    } else if (!id) setForm({ status: 'Active' });
    setTried(false);
  }, [current?.id, id]); // eslint-disable-line

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const preview = useMemo(() => hr.ighrRow({ ...form, name: (form.name || '').toUpperCase() }, settings, asOf), [form, settings, asOf]);

  const problems = useMemo(() => {
    const p = [];
    for (const k of REQUIRED) if (!String(form[k] || '').trim()) p.push(`${EMPLOYEE_FIELDS.find((f) => f[0] === k)[1]} is required.`);
    if (form.name && !hr.nameFormatOk(form.name.toUpperCase())) p.push('Name should be written SURNAME, FIRST NAME M.I.');
    if (form.status && form.status !== 'Active' && !form.separationDate) p.push('Date of Separation is required when the Employee Status is not Active.');
    const dup = form.name && employees.find((e) => e.id !== form.id && hr.nameKey(e.name) === hr.nameKey(form.name));
    if (dup) p.push(`Another record has the same name: ${dup.name} (${dup.position || 'no position'}).`);
    return p;
  }, [form, employees]);
  const blocking = problems.filter((p) => !p.startsWith('Another record') && !p.startsWith('Name should'));

  async function save() {
    setTried(true);
    if (blocking.length) { toast('Please fill in the required fields first.', true); return; }
    // a change of employment status needs its date of appointment, and goes into the service record
    if (form.id && current && current.employmentStatus && form.employmentStatus && current.employmentStatus !== form.employmentStatus) {
      setChange({ from: current.employmentStatus, to: form.employmentStatus, date: '', record: true });
      return;
    }
    await doSave(null);
  }

  async function doSave(ch) {
    setBusy(true);
    const { id: fid, ...data } = form;
    if (ch) Object.assign(data, datesForNewStatus(ch.to, ch.date, data));
    for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].trim();
    data.name = data.name.toUpperCase().replace(/\s+/g, ' ');
    if (data.status === 'Active') data.separationDate = data.separationDate || '';
    const saved = await attempt(() => (fid ? api.update('employees', fid, data) : api.create('employees', data)), ch ? null : fid ? `Saved correction: ${data.name}` : `Added: ${data.name}`);
    if (saved && ch && ch.record) {
      const { age, yearsLgu, yearsPerm, officeFull, stationFull, ...before } = current;
      const existing = (service.rows || []).filter((r) => r.employeeId === fid);
      const { closes, adds } = statusChangeLines({ before, after: { ...data, id: fid }, date: ch.date, existing, settings });
      for (const c of closes) { const { id, ...row } = c.row; await attempt(() => api.update('service', id, { ...row, to: c.to, toText: '' })); }
      const items = adds.map((l) => ({ ...l, employeeId: fid, employee: data.name }));
      const ok = await attempt(() => api.bulkAdd('service', items, `Change of employment status of ${data.name}: ${titleStatus(ch.from)} to ${titleStatus(ch.to)}, appointment dated ${hr.fmtDate(ch.date)}`));
      if (ok !== undefined) toast(`Saved. ${data.name}: ${titleStatus(ch.from)} → ${titleStatus(ch.to)} from ${hr.fmtDate(ch.date)}, recorded in the Service Record.`);
    } else if (saved && ch) toast(`Saved correction: ${data.name}`);
    setChange(null);
    setBusy(false);
    if (saved && !fid) { setForm({ status: 'Active' }); setTried(false); }
  }

  async function remove() {
    if (!form.id) return;
    if (!confirm(`Delete the record of ${form.name}? This cannot be undone. (To record a resignation or retirement, change the Employee Status instead.)`)) return;
    const ok = await attempt(() => api.remove('employees', form.id), 'Record deleted.');
    if (ok !== undefined) router.push('/encode');
  }

  function loadNextIncomplete() {
    const lists = hr.ighrLists(employees, settings, asOf);
    const queue = [...lists.plantilla, ...lists.casual, ...lists.jocos].filter((r) => r.missing.length);
    if (!queue.length) { toast('No employee has missing IGHR information.'); return; }
    const at = queue.findIndex((r) => r.emp.id === id);
    const next = queue[(at + 1) % queue.length];
    router.push(`/encode?id=${next.emp.id}`);
  }

  if (loading || error) return <Loading error={error} />;
  const editing = !!form.id;

  return (
    <>
      <PageHead title="Employee Encoding Form" sub="Fill in the fields, then click Save. Fields marked * are required. The CSC / IGHR panel shows what will go into the CSC file.">
        <button className="primary" onClick={() => setPdsOpen(true)}>Upload PDS</button>
        <button onClick={loadNextIncomplete}>Load next employee with missing info</button>
        <Link className="btn" href="/encode">New employee</Link>
      </PageHead>

      <div className="card noprint">
        <div className="row">
          <b>Find an employee to correct:</b>
          <EmpPicker employees={employees} value={id} onPick={(x) => router.push(`/encode?id=${x.id}`)} style={{ flex: '1 1 300px' }} />
          <span className={'pill ' + (editing ? 'warn' : 'ok')}>{editing ? 'Editing' : 'New employee'}</span>
          {editing && <Link href={`/search?id=${form.id}`} className="small">Open profile →</Link>}
        </div>
      </div>

      <div className="split">
        <div>
          {GROUPS.map(([g, title]) => (
            <div className="card" key={g}>
              <h2>{title}</h2>
              <div className="fields">
                {EMPLOYEE_FIELDS.filter((f) => f[2] === g).map(([k, label, , type, options]) => {
                  const req = REQUIRED.includes(k);
                  const miss = (tried && req && !String(form[k] || '').trim()) || (k === 'separationDate' && tried && form.status !== 'Active' && !form.separationDate);
                  return (
                    <label className="f" key={k} style={k === 'name' ? { gridColumn: '1 / -1' } : undefined}>
                      <span>{label}{req && <em> *</em>}</span>
                      <Input type={type} value={form[k]} onChange={set(k)} options={options} offices={settings.offices} className={miss ? 'missing' : ''} />
                      {HINTS[k] && <small>{HINTS[k]}</small>}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="card row" style={{ position: 'sticky', bottom: 0, zIndex: 5 }}>
            <button className="primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : editing ? 'Save correction' : 'Save new employee'}</button>
            <button onClick={() => { if (editing) router.push('/encode'); else setForm({ status: 'Active' }); setTried(false); }}>Clear form</button>
            {editing && <button className="danger" onClick={remove}>Delete record</button>}
            {tried && blocking.length > 0 && <span className="small" style={{ color: 'var(--bad)' }}>{blocking.length} required field(s) missing</span>}
          </div>
        </div>

        <div className="stick" style={{ position: 'sticky', top: 16 }}>
          <div className="card">
            <h2>Still to complete</h2>
            {problems.length === 0 && preview.missing.length === 0 ? <p className="muted">Nothing missing.</p> : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {problems.map((p) => <li key={p}>{p}</li>)}
                {preview.missing.map((m) => <li key={m} className="muted">IGHR: {m}</li>)}
              </ul>
            )}
          </div>
          <div className="card">
            <h2>Now in the IGHR file</h2>
            {!preview.list ? <p className="muted">Choose an Employment Status to see which CSC list this employee goes to (Elective officials and Honorarium go to the lists as the CSC instructs).</p> : (
              <>
                <p className="small muted">Goes to <b>{LIST_NAMES[preview.list]}</b>. Values in grey are filled in by the system when the field is left blank.</p>
                <div className="tablewrap" style={{ maxHeight: 420 }}>
                  <table><tbody>
                    {hr.IGHR_HEADERS[preview.list].map((h, i) => {
                      const v = preview.values[i];
                      if (preview.list !== 'plantilla' && i === 0) return null;
                      return <tr key={h}><td className="small muted" style={{ width: '55%' }}>{h.replace(/\s*\(\d+\)\s*$/, '')}</td><td className="small">{v === '' || v == null ? <span className="pill warn">blank</span> : String(v)}</td></tr>;
                    })}
                  </tbody></table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {pdsOpen && <PdsUpload onClose={() => setPdsOpen(false)} />}
      {change && (
        <Modal title="Change of employment status" onClose={() => setChange(null)}>
          <p><b>{form.name}</b>: <span className="pill">{titleStatus(change.from)}</span> → <span className="pill brand">{titleStatus(change.to)}</span></p>
          <label className="f"><span>Date of appointment (effectivity of the new status) <em>*</em></span>
            <input type="date" value={change.date} onChange={(e) => setChange({ ...change, date: e.target.value })} autoFocus />
          </label>
          <label className="row" style={{ marginBottom: 6 }}><input type="checkbox" checked={change.record} onChange={(e) => setChange({ ...change, record: e.target.checked })} /> Record it in the Service Record</label>
          {change.record && change.date && (
            <p className="small muted">The current line of the service record will end on <b>{hr.fmtDate(hr.addDays(change.date, -1))}</b>, and a new line will start on <b>{hr.fmtDate(change.date)}</b>: {form.position || '(position)'}, {titleStatus(change.to)}. {(service.rows || []).some((r) => r.employeeId === form.id) ? '' : `Since there is no service record yet, the previous appointment (${titleStatus(change.from)}) is added first.`}</p>
          )}
          <p className="small muted">The date is also saved as the {change.to === 'REGULAR - PERMANENT' ? 'Date of Employment (Permanent/Regular)' : change.to === 'TEMPORARY' ? 'Date of Temporary Appointment' : ['CASUAL', 'JOB ORDER', 'CONTRACT OF SERVICE'].includes(change.to) ? 'Contract Start' : 'Date of Last Promotion/Appointment'}.</p>
          <div className="row">
            <button className="primary" disabled={!change.date || busy} onClick={() => doSave(change)}>{busy ? 'Saving…' : 'Save the change'}</button>
            <button onClick={() => setChange(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  );
}
