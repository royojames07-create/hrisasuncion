'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useHR, useCollection, api } from '@/lib/client';
import { Modal, EmpPicker, Input, attempt, toast } from '@/components/ui';
import { parsePdsFile } from '@/lib/pds';
import { EMPLOYMENT_STATUSES, SEXES, CIVIL_STATUSES, HIGHEST_EDUC } from '@/lib/fields';
import * as hr from '@/lib/hr';
import { PLANTILLA_TYPE, vacantItems, fieldsFromItem, occupyItem, itemNo } from '@/lib/occupancy';
import { statusChangeLines } from '@/lib/servicerecord';

const RAW_SKIP = ['age', 'yearsLgu', 'yearsPerm', 'officeFull', 'stationFull', 'id'];
// Employee fields filled from the PDS: [field, label, input type, options]
const MAP = [
  ['name', 'Name of the Employee'], ['cscLast', 'Surname'], ['cscFirst', 'First name (with Jr./Sr.)'], ['cscMiddle', 'Middle name (full)'],
  ['birthdate', 'Birthdate', 'date'], ['placeOfBirth', 'Place of birth'], ['sex', 'Sex', 'select', SEXES], ['civilStatus', 'Civil status', 'select', CIVIL_STATUSES],
  ['gsis', 'GSIS BP / UMID number'], ['pagibig', 'Pag-IBIG MID number'], ['philhealth', 'PhilHealth number'], ['sss', 'SSS number'], ['tin', 'TIN'],
  ['address', 'Residential address'], ['contact', 'Contact number'], ['email', 'Email address'],
  ['bachelor', "Bachelor's degree"], ['master', "Master's degree"], ['doctor', "Doctor's degree"], ['highestEduc', 'Highest educational attainment (if no college degree)', 'select', HIGHEST_EDUC],
  ['eligibility', 'Eligibility'],
];
const fromPds = (p) => ({
  name: p.name, cscLast: (p.surname || '').toUpperCase(), cscFirst: [p.first, p.ext].filter(Boolean).join(' ').toUpperCase(), cscMiddle: (p.middle || '').toUpperCase(),
  birthdate: p.birthdate, placeOfBirth: p.placeOfBirth, sex: p.sex, civilStatus: p.civilStatus, gsis: p.gsis, pagibig: p.pagibig, philhealth: p.philhealth,
  sss: p.sss, tin: p.tin, address: p.address, contact: p.contact, email: p.email, bachelor: p.bachelor, master: p.master, doctor: p.doctor, highestEduc: p.highestEduc, eligibility: p.eligibility,
});
const same = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim().toUpperCase() === String(b ?? '').replace(/\s+/g, ' ').trim().toUpperCase();

export default function PdsUpload({ onClose }) {
  const router = useRouter();
  const { employees, settings } = useHR();
  const trainings = useCollection('trainings');
  const service = useCollection('service');
  const plantilla = useCollection('plantilla');
  const [pds, setPds] = useState(null);
  const [file, setFile] = useState('');
  const [mode, setMode] = useState('update');
  const [empId, setEmpId] = useState('');
  const [match, setMatch] = useState(null);
  const [vals, setVals] = useState({});
  const [apply, setApply] = useState({});
  const [job, setJob] = useState({ position: '', employmentStatus: '', office: '', doe: '', sg: '', dailyRate: '', status: 'Active' });
  const [addTr, setAddTr] = useState(true);
  const [addSvc, setAddSvc] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  const emp = employees.find((e) => e.id === empId);

  function setDefaults(v, e) {
    const a = {};
    for (const [k] of MAP) {
      if (!v[k]) { a[k] = false; continue; }
      if (!e) { a[k] = true; continue; }
      if (k === 'name') { a[k] = hr.nameKey(e.name) !== hr.nameKey(v.name); continue; } // only spelling changes, not format
      a[k] = !same(e[k], v[k]);
    }
    setApply(a);
  }

  async function read(f) {
    setErr(''); setBusy('Reading the PDS…'); setFile(f.name);
    try {
      const p = await parsePdsFile(f);
      const v = fromPds(p);
      const m = hr.bestMatch(p.name, employees);
      const sameBirth = m.emp && p.birthdate && m.emp.birthdate === p.birthdate;
      const ok = m.emp && (m.score >= 0.97 || (m.score >= 0.84 && (sameBirth || !p.birthdate || !m.emp.birthdate)));
      setPds(p); setVals(v);
      setMatch({ ...m, sameBirth, ok });
      setMode(ok ? 'update' : 'new');
      setEmpId(ok ? m.emp.id : '');
      setDefaults(v, ok ? m.emp : null);
    } catch (e) { setErr(e.message); setPds(null); }
    setBusy('');
  }

  const newTrainings = useMemo(() => {
    if (!pds) return [];
    const have = new Set((trainings.rows || []).filter((t) => t.employeeId === empId).map((t) => `${String(t.title || '').toUpperCase().trim()}|${t.from}`));
    return pds.trainings.filter((t) => !have.has(`${t.title.toUpperCase().trim()}|${t.from}`));
  }, [pds, trainings.rows, empId]);
  const govtWork = useMemo(() => {
    if (!pds) return [];
    const have = new Set((service.rows || []).filter((s) => s.employeeId === empId).map((s) => `${s.from}|${String(s.designation).toUpperCase().trim()}`));
    return pds.work.filter((w) => w.govt && !have.has(`${w.from}|${w.position.toUpperCase().trim()}`));
  }, [pds, service.rows, empId]);

  async function save() {
    const patch = {};
    for (const [k] of MAP) if (apply[k] && vals[k]) patch[k] = typeof vals[k] === 'string' ? vals[k].trim() : vals[k];
    let id = empId;
    if (mode === 'new') {
      const itemType = PLANTILLA_TYPE[job.employmentStatus];
      const item = itemType ? (plantilla.rows || []).find((it) => it.id === job.itemId) : null;
      const missing = [itemType ? ['itemId', `Vacant ${itemType} plantilla item`] : ['position', 'Position'], ['employmentStatus', 'Employment status'], ['office', 'Office'], ['doe', 'Date of employment']].filter(([k]) => !job[k] && !(k === 'office' && item && item.office)).map(([, l]) => l);
      if (!patch.name) missing.unshift('Name');
      if (!patch.birthdate) missing.push('Birthdate');
      if (!patch.sex) missing.push('Sex');
      if (missing.length) { alert(`Please fill in: ${missing.join(', ')}`); return; }
      const dup = employees.find((e) => hr.nameKey(e.name) === hr.nameKey(patch.name));
      if (dup && !confirm(`${dup.name} is already in the records. Enroll as a new, separate employee anyway?`)) return;
      setBusy('Saving…');
      const { itemId, ...jobFields } = job;
      const data = { ...patch, ...Object.fromEntries(Object.entries(jobFields).filter(([, v]) => v !== '')), ...(item ? fieldsFromItem(item) : {}) };
      if (data.employmentStatus === 'REGULAR - PERMANENT' && !data.doePerm) data.doePerm = data.doe;
      const r = await attempt(() => api.create('employees', data));
      if (!r) { setBusy(''); return; }
      id = r.id;
      if (item) {
        await attempt(() => api.update('plantilla', item.id, occupyItem(item, { emp: { id, name: data.name }, date: data.doe, reason: 'Original appointment' })));
        const { adds } = statusChangeLines({ before: data, after: data, date: data.doe, existing: [{ id: 'x', seq: -1, to: '1900-01-01' }], settings, remarks: `Original appointment: ${item.position}, Item ${itemNo(item)}` });
        await attempt(() => api.bulkAdd('service', adds.map((l) => ({ ...l, seq: 0, employeeId: id, employee: data.name })), `Original appointment of ${data.name} to Item ${itemNo(item)}`));
      }
    } else {
      if (!emp) { alert('Pick the employee to update.'); return; }
      setBusy('Saving…');
      if (Object.keys(patch).length) {
        const raw = Object.fromEntries(Object.entries(emp).filter(([k]) => !RAW_SKIP.includes(k)));
        const r = await attempt(() => api.update('employees', emp.id, { ...raw, ...patch }));
        if (r === undefined) { setBusy(''); return; }
      }
    }
    const e2 = { id, name: patch.name || emp?.name };
    let nT = 0, nS = 0;
    if (addTr && newTrainings.length) {
      const items = newTrainings.map((t) => ({ ...t, employeeId: id, employee: e2.name, remarks: 'From PDS' }));
      if (await attempt(() => api.bulkAdd('trainings', items, `PDS upload (${file}): ${items.length} training(s) for ${e2.name}`)) !== undefined) nT = items.length;
    }
    if (addSvc && govtWork.length) {
      const items = govtWork.map((w, i) => ({ seq: 1000 + i, from: w.from, fromText: w.fromText, to: w.to, toText: w.toText, designation: w.position, status: w.status, salary: w.salary, station: w.agency, branch: '', lwop: '', employeeId: id, employee: e2.name, remarks: w.grade && !/^N\/?A$/i.test(w.grade) ? `SG/Step ${w.grade}` : '', source: `PDS ${file}` }));
      if (await attempt(() => api.bulkAdd('service', items, `PDS upload (${file}): ${items.length} service line(s) for ${e2.name}`)) !== undefined) nS = items.length;
    }
    setBusy('');
    toast(`${mode === 'new' ? 'Enrolled' : 'Updated'} ${e2.name}${nT ? ` · ${nT} training(s) added` : ''}${nS ? ` · ${nS} service line(s) added` : ''}.`);
    onClose();
    router.push(`/search?id=${id}`);
  }

  const changed = MAP.filter(([k]) => apply[k]).length;

  return (
    <Modal title="Upload Personal Data Sheet (PDS)" onClose={onClose} wide>
      <p className="small muted">Choose a filled CSC Personal Data Sheet (CS Form No. 212) saved as Excel (.xlsx). Its personal information, government IDs, education and eligibility are compared with the employee record; you choose what to update. A PDS saved as PDF or scanned cannot be read — open the Excel copy instead.</p>
      <label className="btn primary" style={{ marginBottom: 10 }}>{pds ? 'Choose another PDS…' : 'Choose PDS file…'}
        <input type="file" accept=".xlsx,.xls,.xlsm" hidden onChange={(e) => { e.target.files[0] && read(e.target.files[0]); e.target.value = ''; }} />
      </label>
      {busy && <p className="muted">{busy}</p>}
      {err && <div className="note bad">{err}</div>}

      {pds && (
        <>
          <div className="card" style={{ marginBottom: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div><b>{pds.name || '(no name found)'}</b> <span className="small muted">· born {pds.birthdate ? hr.longDate(pds.birthdate) : '—'} · {file}</span></div>
              {match?.ok ? <span className="pill ok">found in the records{match.sameBirth ? ' (same birthdate)' : ''}</span> : <span className="pill warn">not found in the records</span>}
            </div>
            <div className="row" style={{ marginTop: 10, gap: 18 }}>
              <label className="row"><input type="radio" checked={mode === 'update'} onChange={() => { setMode('update'); setDefaults(vals, emp); }} /> Update an existing employee</label>
              <label className="row"><input type="radio" checked={mode === 'new'} onChange={() => { setMode('new'); setDefaults(vals, null); }} /> Enroll as a new employee</label>
            </div>
            {mode === 'update' && (
              <label className="f" style={{ marginTop: 8 }}><span>Employee to update</span>
                <EmpPicker employees={employees} value={empId} onPick={(e) => { setEmpId(e.id); setDefaults(vals, e); }} placeholder={match?.emp ? `Nearest: ${match.emp.name}` : 'Pick employee'} />
                {emp && pds.birthdate && emp.birthdate && emp.birthdate !== pds.birthdate && <small style={{ color: 'var(--bad)' }}>Birthdate differs: {hr.fmtDate(emp.birthdate)} in records vs {hr.fmtDate(pds.birthdate)} in the PDS — make sure this is the same person.</small>}
              </label>
            )}
          </div>

          {mode === 'new' && (
            <div className="card" style={{ marginBottom: 10 }}>
              <h3>Job details (not in the PDS)</h3>
              <div className="fields">
                {PLANTILLA_TYPE[job.employmentStatus] ? (
                  <label className="f" style={{ gridColumn: 'span 2' }}><span>Position: vacant {PLANTILLA_TYPE[job.employmentStatus]} plantilla item <em>*</em></span>
                    <select value={job.itemId || ''} onChange={(e) => { const it = (plantilla.rows || []).find((x) => x.id === e.target.value); setJob({ ...job, itemId: e.target.value, office: it?.office || job.office, sg: it?.sg26 || it?.sg27 || job.sg }); }}>
                      <option value="">— choose an item declared vacant —</option>
                      {vacantItems(plantilla.rows || [], PLANTILLA_TYPE[job.employmentStatus]).map((it) => <option key={it.id} value={it.id}>{it.position} · Item {itemNo(it)} · {it.office || it.officePlantilla} · SG {it.sg26 || it.sg27}</option>)}
                    </select>
                    <small>Only items declared vacant can be filled. The Date of employment is the date of assumption.</small>
                  </label>
                ) : (
                  <label className="f"><span>Position <em>*</em></span><input value={job.position} onChange={(e) => setJob({ ...job, position: e.target.value })} /></label>
                )}
                <label className="f"><span>Employment status <em>*</em></span><Input type="select" options={EMPLOYMENT_STATUSES} value={job.employmentStatus} onChange={(v) => setJob({ ...job, employmentStatus: v })} /></label>
                <label className="f"><span>Present office assignment <em>*</em></span><Input type="office" offices={settings.offices} value={job.office} onChange={(v) => setJob({ ...job, office: v })} /></label>
                <label className="f"><span>Date of employment <em>*</em></span><input type="date" value={job.doe} onChange={(e) => setJob({ ...job, doe: e.target.value })} /></label>
                <label className="f"><span>Salary grade</span><input value={job.sg} onChange={(e) => setJob({ ...job, sg: e.target.value })} /></label>
                <label className="f"><span>Daily rate (JO/COS)</span><input value={job.dailyRate} onChange={(e) => setJob({ ...job, dailyRate: e.target.value })} /></label>
              </div>
              <p className="small muted" style={{ margin: 0 }}>Other job details (item number, appointment, CSC fields) can be completed afterwards on the Encoding page.</p>
            </div>
          )}

          <div className="tablewrap" style={{ maxHeight: 380 }}>
            <table>
              <thead><tr><th style={{ width: 34 }}>Use</th><th>Field</th>{mode === 'update' && <th>In the records now</th>}<th>From the PDS (you can correct it)</th></tr></thead>
              <tbody>{MAP.map(([k, label, type, options]) => {
                const cur = emp ? emp[k] : '';
                const diff = mode === 'update' && vals[k] && !same(cur, vals[k]);
                return (
                  <tr key={k} style={apply[k] && diff && cur ? { background: 'var(--warn-soft)' } : undefined}>
                    <td><input type="checkbox" checked={!!apply[k]} disabled={!vals[k]} onChange={(e) => setApply({ ...apply, [k]: e.target.checked })} /></td>
                    <td className="small">{label}</td>
                    {mode === 'update' && <td className="small">{type === 'date' ? hr.fmtDate(cur) : cur || <span className="muted">—</span>}</td>}
                    <td style={{ minWidth: 260 }}>
                      <Input type={type || 'text'} options={options} value={vals[k]} onChange={(v) => { setVals({ ...vals, [k]: v }); setApply({ ...apply, [k]: !!v }); }} />
                      {k === 'sex' && !pds.sex && <small className="muted">The PDS checkboxes could not be read — choose here.</small>}
                      {k === 'civilStatus' && !pds.civilStatus && <small className="muted">Not readable from the PDS — choose here if needed.</small>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>

          <div className="card" style={{ marginTop: 10 }}>
            <label className="row"><input type="checkbox" checked={addTr} disabled={!newTrainings.length} onChange={(e) => setAddTr(e.target.checked)} />
              Add {newTrainings.length} training(s) from the PDS (Learning and Development) to Trainings{pds.trainings.length > newTrainings.length ? ` — ${pds.trainings.length - newTrainings.length} already recorded` : ''}</label>
            <label className="row" style={{ marginTop: 6 }}><input type="checkbox" checked={addSvc} disabled={!govtWork.length} onChange={(e) => setAddSvc(e.target.checked)} />
              Add {govtWork.length} government work experience line(s) from the PDS to Service History <span className="small muted">(off by default: the official Service Record should come from appointments)</span></label>
            {pds.eligibilities.length > 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>Eligibilities in the PDS: {pds.eligibilities.map((e) => `${e.name}${e.rating ? ` (${e.rating})` : ''}${e.date ? `, ${hr.fmtDate(e.date)}` : ''}`).join('; ')}</p>}
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" disabled={!!busy || (mode === 'update' && !emp)} onClick={save}>{mode === 'new' ? 'Enroll new employee' : `Update ${changed} field(s)`}</button>
            <span className="small muted">Every change is recorded in the Change Log.</span>
          </div>
        </>
      )}
    </Modal>
  );
}
