'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHR, useCollection, api } from '@/lib/client';
import { statusChangeLines, datesForNewStatus, titleStatus } from '@/lib/servicerecord';
import { PLANTILLA_TYPE, needsItem, vacantItems, itemOfEmployee, fieldsFromItem, vacateItem, occupyItem, itemLabel, itemNo } from '@/lib/occupancy';
import { PageHead, Loading, EmpPicker, Input, Modal, attempt, toast } from '@/components/ui';
import PdsUpload from '@/components/PdsUpload';
import ConvertTemporary from '@/components/ConvertTemporary';
import { EMPLOYEE_FIELDS, requiredFor } from '@/lib/fields';
import * as hr from '@/lib/hr';

// One "Employee information" card (main and CSC fields merged); fields worked out from others are not asked again:
// the name is built from Last/First/Middle name, the CSC appointment code comes from the Employment Status,
// JO/COS years and year first engaged come from the Date of Employment, and the nature of work (specify) is the Position Title.
const NAME_PARTS = ['cscLast', 'cscFirst', 'cscMiddle'];
const NOT_ASKED = new Set(['name', 'workStatus', 'apptStatus', 'yearsCasual', 'yearFirstJo', 'natureOfWorkSpecify']);
const byKey = Object.fromEntries(EMPLOYEE_FIELDS.map((f) => [f[0], f]));
const GROUPS = [
  ['main', 'Employee information', [...NAME_PARTS.map((k) => byKey[k]), ...EMPLOYEE_FIELDS.filter((f) => (f[2] === 'main' || f[2] === 'csc') && !NAME_PARTS.includes(f[0]) && !NOT_ASKED.has(f[0]) && f[0] !== 'lastPromotion').flatMap((f) => (f[0] === 'doePerm' ? [f, byKey.lastPromotion] : [f]))]],
  ['personal', 'Government IDs, personal data, contract and step increment', EMPLOYEE_FIELDS.filter((f) => f[2] === 'personal')],
];
const JOCOS = ['JOB ORDER', 'CONTRACT OF SERVICE', 'JOB ORDER/CONTRACT OF SERVICE'];
// SURNAME, FIRST NAME M.I. from the name parts (the middle initial is kept from the old name when no middle name is given)
function composeName(f, prev) {
  const last = String(f.cscLast || '').trim().toUpperCase();
  const first = String(f.cscFirst || '').trim().toUpperCase().replace(/\b(JR|SR)\b\.?/g, '$1.');
  if (!last) return prev || '';
  const mi = f.cscMiddle ? String(f.cscMiddle).trim().charAt(0).toUpperCase() : hr.splitName(prev || '').middleInitial;
  return `${last}, ${first}${mi ? ` ${mi}.` : ''}`.replace(/\s+/g, ' ').trim();
}
const HINTS = {
  cscLast: 'Saved in capital letters.', cscFirst: 'e.g. JUAN JR.', sg: 'Type N/A for JO/COS', eligibility: 'Type NONE if none',
  status: 'Change only when the employee leaves', separationDate: 'Required if status is not Active', remarks: 'e.g., Office Order or reference no.',
  cscMiddle: 'Complete middle name, not the initial.',
  posClass: 'Blank = 1 if SG 1-10, 2 if SG 11 and up.', lastPromotion: 'Step increments are counted every 3 years from this date or the Date of Original Appointment, whichever is later.',
  doePerm: 'Also used for step increments when it is later than the Date of Last Promotion.',
  tempApptDate: 'For Temporary appointees: the one-year appointment ends a year after this date; the eligibility reminder starts 3 months before.',
  csLevel: 'Blank = estimated from Eligibility (check it).', cscEducLevel: 'As of first/original appointment. Blank = from the degrees encoded.',
  jocosc6: 'Plantilla positions only. Choose "No" if none.', 
  contractEnd: 'Used for the contract-expiry alerts.', lastStepIncrement: 'For reference only.',
};
const LIST_NAMES = { plantilla: 'IGHR Plantilla', casual: 'IGHR Casual-Contractual', jocos: 'IGHR JO-COS' };

const label = (k, form = {}) => (k === 'doe' && [...JOCOS, 'HONORARIUM'].includes(form.employmentStatus) ? 'Date of Employment (JO/COS)' : byKey[k][1]);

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
  const [convertOpen, setConvertOpen] = useState(false);
  const [change, setChange] = useState(null); // employment status change waiting for its date of appointment
  const service = useCollection('service');
  const plantilla = useCollection('plantilla');
  const [assign, setAssign] = useState(null); // vacant item chosen for this employee: { item, date, reason }
  const [assignOpen, setAssignOpen] = useState(false);
  const matched = useMemo(() => hr.matchPlantilla(plantilla.rows || [], employees), [plantilla.rows, employees]);
  const heldItem = form.id ? itemOfEmployee(matched, form.id) : null;
  const itemType = PLANTILLA_TYPE[form.employmentStatus] || null;

  useEffect(() => {
    if (current) {
      const { age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = current;
      const sp = hr.splitName(raw.name);
      setForm({ ...raw, cscLast: raw.cscLast || sp.last, cscFirst: raw.cscFirst || [sp.first, sp.ext].filter(Boolean).join(' ') });
    } else if (!id) setForm({ status: 'Active' });
    setTried(false); setAssign(null);
  }, [current?.id, id]); // eslint-disable-line

  const set = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v };
    if (NAME_PARTS.includes(k)) next.name = composeName(next, f.name);
    if (k === 'doePerm' && v && (!f.lastPromotion || f.lastPromotion === f.doePerm)) next.lastPromotion = v; // no promotion yet: the original appointment is the latest appointment
    return next;
  });
  const preview = useMemo(() => hr.ighrRow({ ...form, name: (form.name || '').toUpperCase() }, settings, asOf), [form, settings, asOf]);

  const problems = useMemo(() => {
    const p = [];
    const REQUIRED = requiredFor(form.employmentStatus);
    for (const k of REQUIRED) {
      if (k === 'name') { if (!String(form.cscLast || '').trim()) p.push('Last Name is required.'); if (!String(form.cscFirst || '').trim()) p.push('First Name is required.'); continue; }
      if (!String(form[k] || '').trim()) p.push(`${label(k)} is required.`);
    }
    if (form.status && form.status !== 'Active' && !form.separationDate) p.push('Date of Separation is required when the Employee Status is not Active.');
    const dup = form.name && employees.find((e) => e.id !== form.id && hr.nameKey(e.name) === hr.nameKey(form.name));
    if (dup) p.push(`Another record has the same name: ${dup.name} (${dup.position || 'no position'}).`);
    return p;
  }, [form, employees]);
  const blocking = problems.filter((p) => !p.startsWith('Another record') && !p.startsWith('Name should'));

  async function save() {
    setTried(true);
    if (blocking.length) { toast('Please fill in the required fields first.', true); return; }
    // plantilla positions come only from items declared vacant
    if (itemType && !assign && !(heldItem && heldItem.type === itemType)) {
      toast(`${titleStatus(form.employmentStatus)} employees must hold a ${itemType} plantilla item. Click “Choose from vacant items” beside Position.`, true);
      return;
    }
    const statusChanged = form.id && current && current.employmentStatus && form.employmentStatus && current.employmentStatus !== form.employmentStatus;
    // a change of employment status needs its date of appointment, and goes into the service record
    if (statusChanged && !assign) {
      setChange({ from: current.employmentStatus, to: form.employmentStatus, date: '', record: true });
      return;
    }
    if (statusChanged && assign) { await doSave({ from: current.employmentStatus, to: form.employmentStatus, date: assign.date, record: true }); return; }
    await doSave(null);
  }

  async function doSave(ch) {
    setBusy(true);
    const { id: fid, ...data } = form;
    const asg = assign;
    if (asg) {
      Object.assign(data, fieldsFromItem(asg.item));
      if (!fid && !data.doe) data.doe = asg.date;
      if (data.employmentStatus === 'REGULAR - PERMANENT' && (!fid || asg.reason !== 'Original appointment')) Object.assign(data, fid ? { lastPromotion: asg.date } : { doePerm: data.doePerm || asg.date });
      if (data.employmentStatus === 'TEMPORARY') data.tempApptDate = asg.date;
    }
    // Permanent/casual: the position title and item number are those of the plantilla item held
    if (!asg && heldItem && heldItem.type === itemType) Object.assign(data, { position: String(heldItem.position || data.position).replace(/\s+/g, ' ').trim(), itemNo: itemNo(heldItem) || data.itemNo });
    if (ch) { Object.assign(data, datesForNewStatus(ch.to, ch.date, data)); data.apptStatus = ''; data.workStatus = ''; } // CSC code follows the new status
    if (!data.name) data.name = composeName(data, '');
    for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].trim();
    data.name = data.name.toUpperCase().replace(/\s+/g, ' ');
    if (data.status === 'Active') data.separationDate = data.separationDate || '';
    const saved = await attempt(() => (fid ? api.update('employees', fid, data) : api.create('employees', data)), ch || asg ? null : fid ? `Saved correction: ${data.name}` : `Added: ${data.name}`);
    const empId = fid || (saved && saved.id);
    // plantilla items: the new item is occupied, the item left behind is declared vacant
    if (saved && empId) {
      const me = { id: empId, name: data.name, doe: data.doe, doePerm: data.doePerm, lastPromotion: data.lastPromotion };
      if (asg) {
        if (heldItem && heldItem.id !== asg.item.id) await attempt(() => api.update('plantilla', heldItem.id, vacateItem(heldItem, { date: asg.date, reason: `${asg.reason} of ${data.name} to Item ${itemNo(asg.item)}`, emp: current })));
        await attempt(() => api.update('plantilla', asg.item.id, occupyItem(asg.item, { emp: me, date: asg.date, reason: asg.reason })));
      } else if (heldItem && ch && !needsItem(ch.to)) {
        await attempt(() => api.update('plantilla', heldItem.id, vacateItem(heldItem, { date: ch.date, reason: `Change of employment status of ${data.name} to ${titleStatus(ch.to)}`, emp: current })));
      }
      const separated = current && hr.isActive(current) && data.status && data.status !== 'Active';
      if (separated && heldItem && !asg && confirm(`${data.name} holds ${itemLabel(heldItem)}. Declare this item vacant effective ${hr.fmtDate(data.separationDate)} (${data.status})?`)) {
        await attempt(() => api.update('plantilla', heldItem.id, vacateItem(heldItem, { date: data.separationDate, reason: `${data.status} – ${data.name}`, emp: current })), 'Item declared vacant.');
      }
      // a new appointment to an item without a change of status still goes into the service record
      if (asg && !ch && fid) {
        const { age, yearsLgu, yearsPerm, officeFull, stationFull, ...before } = current;
        const existing = (service.rows || []).filter((r) => r.employeeId === fid);
        const { closes, adds } = statusChangeLines({ before, after: { ...data, id: fid }, date: asg.date, existing, settings, remarks: `${asg.reason}: ${asg.item.position}, Item ${itemNo(asg.item)}` });
        for (const c of closes) { const { id: rid, ...row } = c.row; await attempt(() => api.update('service', rid, { ...row, to: c.to, toText: '' })); }
        await attempt(() => api.bulkAdd('service', adds.map((l) => ({ ...l, employeeId: fid, employee: data.name })), `${asg.reason} of ${data.name} to Item ${itemNo(asg.item)} effective ${hr.fmtDate(asg.date)}`));
      }
      if (asg && !fid) {
        const { adds } = statusChangeLines({ before: data, after: data, date: asg.date, existing: [{ id: 'x', seq: -1, to: '1900-01-01' }], settings, remarks: `${asg.reason}: ${asg.item.position}, Item ${itemNo(asg.item)}` });
        await attempt(() => api.bulkAdd('service', adds.map((l) => ({ ...l, seq: 0, employeeId: empId, employee: data.name })), `Original appointment of ${data.name} to Item ${itemNo(asg.item)}`));
      }
      if (asg) toast(`Saved. ${data.name} assumed ${asg.item.position} (Item ${itemNo(asg.item)}) on ${hr.fmtDate(asg.date)}.`);
    }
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
    setAssign(null);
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
          {editing && current && current.employmentStatus === 'TEMPORARY' && <button className="sm primary" onClick={() => setConvertOpen(true)}>Convert to permanent…</button>}
        </div>
      </div>

      <div className="split">
        <div>
          {GROUPS.map(([g, title, fields]) => (
            <div className="card" key={g}>
              <h2>{title}</h2>
              <div className="fields">
                {g === 'main' && <div className="small muted" style={{ gridColumn: '1 / -1', marginTop: -4 }}>Name in the records: <b>{form.name || '—'}</b></div>}
                {fields.map(([k, , , type, options]) => {
                  const lbl = label(k, form);
                  const REQUIRED = requiredFor(form.employmentStatus);
                  const req = REQUIRED.includes(k) || (['cscLast', 'cscFirst'].includes(k) && REQUIRED.includes('name'));
                  const miss = (tried && req && !String(form[k] || '').trim()) || (k === 'separationDate' && tried && form.status !== 'Active' && !form.separationDate);
                  if (itemType && (k === 'position' || k === 'itemNo')) {
                    const held = heldItem && heldItem.type === itemType ? heldItem : null;
                    const shown = assign ? (k === 'position' ? assign.item.position : itemNo(assign.item)) : held ? (k === 'position' ? held.position : itemNo(held)) : form[k];
                    return (
                      <label className="f" key={k} style={k === 'position' ? { gridColumn: '1 / -1' } : undefined}>
                        <span>{lbl}{req && <em> *</em>}</span>
                        {k === 'position' ? (
                          <div className="row">
                            <input value={shown || ''} readOnly className={tried && !assign && !(heldItem && heldItem.type === itemType) ? 'missing' : ''} style={{ background: 'var(--soft)', flex: '1 1 220px', width: 'auto' }} placeholder={`Choose a vacant ${itemType} item`} />
                            <button type="button" onClick={() => setAssignOpen(true)}>Choose from vacant items…</button>
                          </div>
                        ) : <input value={shown || ''} readOnly style={{ background: 'var(--soft)' }} />}
                        {k === 'position' && <small>{assign ? `New: ${itemLabel(assign.item)} · from ${hr.fmtDate(assign.date)} (${assign.reason}) — click Save` : heldItem ? `Holds ${heldItem.type} ${itemLabel(heldItem)}. A change of position needs an item declared vacant.` : `Not yet on a plantilla item. ${itemType} positions are chosen from items declared vacant.`}</small>}
                      </label>
                    );
                  }
                  return (
                    <label className="f" key={k} style={k === 'doePerm' ? { gridColumnStart: 1 } : undefined}>
                      <span>{lbl}{req && <em> *</em>}</span>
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
      {convertOpen && current && <ConvertTemporary emp={current} onClose={() => setConvertOpen(false)} />}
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
          <p className="small muted">The date is also saved as the {change.to === 'REGULAR - PERMANENT' ? 'Date of Original Appointment' : change.to === 'TEMPORARY' ? 'Date of Temporary Appointment' : ['CASUAL', 'JOB ORDER', 'CONTRACT OF SERVICE'].includes(change.to) ? 'Contract Start' : 'Date of Last Promotion/Appointment'}.</p>
          <div className="row">
            <button className="primary" disabled={!change.date || busy} onClick={() => doSave(change)}>{busy ? 'Saving…' : 'Save the change'}</button>
            <button onClick={() => setChange(null)}>Cancel</button>
          </div>
        </Modal>
      )}
      {assignOpen && <AssignItem type={itemType} items={plantilla.rows || []} isNew={!form.id} defaultDate={form.id ? '' : form.doe} onClose={() => setAssignOpen(false)} onPick={(a) => { setAssign(a); setAssignOpen(false); }} />}
    </>
  );
}

// Choose a plantilla item declared vacant, with the date the employee assumes it
function AssignItem({ type, items, isNew, defaultDate, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [pick, setPick] = useState(null);
  const [date, setDate] = useState(defaultDate || '');
  const [reason, setReason] = useState(isNew ? 'Original appointment' : 'Promotion');
  const list = vacantItems(items, type).filter((it) => !q || `${it.position} ${itemNo(it)} ${it.office} ${it.officePlantilla}`.toUpperCase().includes(q.toUpperCase()));
  return (
    <Modal title={`Vacant ${type} plantilla items`} onClose={onClose} wide>
      <p className="small muted">Only items declared vacant can be filled. To fill an item that still has an incumbent, first declare it vacant on the Plantilla Items page (or record the incumbent&rsquo;s separation).</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search position, item no. or office" style={{ marginBottom: 8 }} autoFocus />
      <div className="tablewrap" style={{ maxHeight: 320 }}>
        <table>
          <thead><tr><th></th><th>Item no.</th><th>Position title</th><th>Office</th><th className="num">SG</th><th>Vacant since</th></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="muted">No {type} item is declared vacant{q ? ' for this search' : ''}.</td></tr>}
            {list.map((it) => (
              <tr key={it.id} className="clickable" onClick={() => setPick(it)} style={pick?.id === it.id ? { background: 'var(--brand-soft)' } : undefined}>
                <td><input type="radio" checked={pick?.id === it.id} readOnly /></td><td>{itemNo(it)}</td><td>{it.position}</td><td>{it.office || it.officePlantilla}</td><td className="num">{it.sg26 || it.sg27}</td><td>{hr.fmtDate(it.vacantSince) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="fields" style={{ marginTop: 10 }}>
        <label className="f"><span>Date of assumption <em>*</em></span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="f"><span>Nature of appointment</span><select value={reason} onChange={(e) => setReason(e.target.value)}>{['Original appointment', 'Promotion', 'Transfer', 'Reappointment', 'Reemployment', 'Reclassification'].map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>
      <div className="row"><button className="primary" disabled={!pick || !date} onClick={() => onPick({ item: pick, date, reason })}>Use this item</button><button onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
