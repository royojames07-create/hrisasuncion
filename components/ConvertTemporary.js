'use client';
// Temporary → Permanent: once the temporary appointee obtains the required eligibility (usually a skills
// eligibility), the status becomes permanent on the same plantilla item. As the CSC rules provide, the date of
// the permanent appointment stays the date of the temporary appointment: the service record line from that date
// simply changes to Permanent, with the eligibility noted; nothing is split or added.
import { useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { Modal, attempt, toast } from '@/components/ui';
import * as hr from '@/lib/hr';
import { statusChangeLines } from '@/lib/servicerecord';

const ELIGIBILITIES = ['Skills Eligibility – Category I (CSC MC No. 11, s. 1996, as amended)', 'Skills Eligibility – Category II (CSC MC No. 11, s. 1996, as amended)', 'Other eligibility'];

export default function ConvertTemporary({ emp, onClose, onDone }) {
  const { settings } = useHR();
  const service = useCollection('service');
  const apptDate = emp.tempApptDate || emp.lastPromotion || '';
  const [f, setF] = useState({ date: apptDate, elig: ELIGIBILITIES[1], other: '', eligDate: '', ref: '' });
  const [busy, setBusy] = useState(false);
  const elig = f.elig === 'Other eligibility' ? f.other.trim() : f.elig;

  async function save() {
    if (!f.date) { alert('Enter the date of the temporary appointment.'); return; }
    if (!f.eligDate) { alert('Enter the date the eligibility was obtained.'); return; }
    if (!elig) { alert('Enter the eligibility obtained.'); return; }
    if (service.loading) { alert('The service record is still loading. Try again in a moment.'); return; }
    setBusy(true);
    const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...before } = emp;
    const had = String(before.eligibility || '').trim();
    const eligibility = !had || /^NONE$/i.test(had) ? elig : had.toUpperCase().includes(elig.toUpperCase()) ? had : `${had}; ${elig}`;
    const skills = /^Skills/i.test(elig);
    const after = {
      ...before, employmentStatus: 'REGULAR - PERMANENT', apptStatus: '', eligibility,
      ...(skills ? { csEligUsed: 'Yes - Skills Eligibility (Category I and Category II)' } : {}),
      tempApptDate: f.date, lastPromotion: f.date, doePerm: before.doePerm || f.date,
    };
    const note = `Status converted from Temporary to Permanent upon obtaining ${elig} on ${hr.fmtDate(f.eligDate)}${f.ref ? `; ${f.ref}` : ''}`;
    const ok = await attempt(async () => {
      await api.update('employees', id, after);
      const existing = (service.rows || []).filter((r) => r.employeeId === id);
      // the line(s) of the temporary appointment: from the appointment date onward, still Temporary
      const temp = existing.filter((r) => /^temp/i.test(String(r.status || '')) && (!r.from || r.from >= f.date));
      if (temp.length) {
        for (const r of temp) { const { id: rid, ...row } = r; await api.update('service', rid, { ...row, status: 'Permanent', remarks: [row.remarks, note].filter(Boolean).join('; ') }); }
      } else {
        const { closes, adds } = statusChangeLines({ before, after: { ...after, id }, date: f.date, existing, settings, remarks: note });
        for (const c of closes) { const { id: rid, ...row } = c.row; await api.update('service', rid, { ...row, to: c.to, toText: '' }); }
        await api.bulkAdd('service', adds.map((l) => ({ ...l, employeeId: id, employee: emp.name })), `Temporary to Permanent: ${emp.name}, appointment dated ${hr.fmtDate(f.date)} (${elig})`);
      }
      return true;
    });
    setBusy(false);
    if (ok) { toast(`${emp.name} is now Permanent (appointment dated ${hr.fmtDate(f.date)}). Noted in the Service Record.`); onDone && onDone(); onClose(); }
  }

  return (
    <Modal title="Convert temporary appointment to permanent" onClose={onClose}>
      <p style={{ marginTop: 0 }}><b>{emp.name}</b> · {emp.position || 'no position'}{emp.itemNo ? ` · Item ${emp.itemNo}` : ''}<br />
        <span className="small muted">Temporary appointment {apptDate ? `dated ${hr.fmtDate(apptDate)}` : '(date not encoded — enter it below)'}. The employee keeps the same plantilla item.</span></p>
      <div className="fields">
        <label className="f"><span>Date of appointment (same as the temporary appointment)</span><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} readOnly={!!apptDate} style={apptDate ? { background: 'var(--soft)' } : undefined} /></label>
        <label className="f"><span>Date the eligibility was obtained</span><input type="date" value={f.eligDate} onChange={(e) => setF({ ...f, eligDate: e.target.value })} /></label>
        <label className="f" style={{ gridColumn: '1 / -1' }}><span>Eligibility obtained</span>
          <select value={f.elig} onChange={(e) => setF({ ...f, elig: e.target.value })}>{ELIGIBILITIES.map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        {f.elig === 'Other eligibility' && <label className="f" style={{ gridColumn: '1 / -1' }}><span>Type the eligibility</span><input value={f.other} onChange={(e) => setF({ ...f, other: e.target.value })} placeholder="e.g. CSE-PPT Sub-Professional" /></label>}
        <label className="f" style={{ gridColumn: '1 / -1' }}><span>Reference (optional)</span><input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} placeholder="e.g. Appointment / CSC action, date" /></label>
      </div>
      <p className="small muted">On saving: the employment status becomes Regular – Permanent with the same date of appointment as the temporary appointment (CSC rules), the eligibility is added to the record, and the service record line from that date changes from Temporary to Permanent with a note on the eligibility. The temporary-appointment reminders stop.</p>
      <div className="row"><button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Convert to permanent'}</button><button onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
