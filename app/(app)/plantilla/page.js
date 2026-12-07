'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useHR, useCollection, api } from '@/lib/client';
import { PageHead, Loading, DataTable, Modal, EmpPicker, attempt, toast } from '@/components/ui';
import { downloadXlsx } from '@/lib/importer';
import { buildSrp, srpFor, nirText, nirSgText } from '@/lib/srp';
import * as hr from '@/lib/hr';
import { titleMismatches, clearWrongIncumbent, wrongIncumbents, PLANTILLA_TYPE, vacateItem, fundItem, positionHistory, historyText, occupantOf, isDeclaredVacant, awaitingDeclaration } from '@/lib/occupancy';

const FIELDS = [
  ['type', 'Type', ['Permanent', 'Casual', 'Unfunded']], ['officePlantilla', 'Office (as in the plantilla)'], ['office', 'Office code'],
  ['itemOld', 'Item No. (old)'], ['itemNew', 'Item No. (new)'], ['position', 'Position title'], ['incumbent', 'Incumbent (changes only through appointments and declared vacancies)'],
  ['sg26', 'SG CY 2026'], ['step26', 'Step CY 2026'], ['rate26', 'Rate/annum CY 2026'], ['sg27', 'SG CY 2027'], ['step27', 'Step CY 2027'], ['rate27', 'Rate/annum CY 2027'],
  ['fileStatus', 'Status in plantilla file'],
];

export default function Plantilla() {
  const { employees, asOf, loading, error, settings } = useHR();
  const pl = useCollection('plantilla');
  const srpCfg = useCollection('srp');
  const [type, setType] = useState('');
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [sel, setSel] = useState([]);
  const [bulk, setBulk] = useState(null);

  const matched = useMemo(() => hr.matchPlantilla(pl.rows || [], employees), [pl.rows, employees]);
  const sum = hr.plantillaSummary(matched);
  // System of Ranking Positions, from these items
  const srp = useMemo(() => buildSrp(pl.rows || [], (srpCfg.rows || []).find((r) => r.id === 'main'), settings, new Date().getFullYear()), [pl.rows, srpCfg.rows, settings]);
  // open an item from a link (?item=<id>), e.g. from the System of Ranking Positions
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('item');
    const r = id && matched.find((x) => x.id === id);
    if (r) { setEdit({ ...r }); window.history.replaceState(null, '', '/plantilla'); }
  }, [matched.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const mism = useMemo(() => titleMismatches(matched, employees), [matched, employees]);
  const rows = useMemo(() => {
    const w = q.toUpperCase();
    return matched.filter((r) => (!type || r.type === type)
      && (!state || (state === 'check' ? r.type !== 'Unfunded' && r.checks.length : r.effectiveStatus === state))
      && (!w || `${r.position} ${r.incumbent} ${r.empName} ${r.itemOld} ${r.itemNew} ${r.officePlantilla} ${r.office}`.toUpperCase().includes(w)));
  }, [matched, type, state, q]);

  async function save() {
    const { id, empId, empName, empPosition, empStatus, empEmpStatus, match, checks, doneChecks, effectiveStatus, ...data } = edit;
    const ok = await attempt(() => (id ? api.update('plantilla', id, data) : api.create('plantilla', data)), 'Plantilla item saved.');
    if (ok) {
      // the occupant's position title and item number follow the item
      const occ = id && empId && employees.find((e) => e.id === empId);
      const want = occ && PLANTILLA_TYPE[occ.employmentStatus] === data.type ? titleMismatches([{ ...edit, ...data, empId, effectiveStatus }], [occ])[0] : null;
      if (want) await syncTitles([want], true);
      setEdit(null);
    }
  }
  async function syncTitles(list, quiet) {
    let n = 0;
    for (const { emp, fields } of list) {
      const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = emp;
      if ((await attempt(() => api.update('employees', id, { ...raw, ...fields }))) === undefined) break;
      n++;
    }
    if (n) toast(quiet ? `${list[0].emp.name}'s position title updated to match the item.` : `${n} employee record(s) now use the plantilla position title.`);
  }
  // Mark the current remarks of an item as checked (or show them again), saved right away
  async function setReviewed(item, list) {
    const { id, empId, empName, empPosition, empStatus, empEmpStatus, match, checks, doneChecks, effectiveStatus, ...data } = item;
    const ok = await attempt(() => api.update('plantilla', id, { ...data, reviewedChecks: list }), list.length ? 'Marked as checked.' : 'Remarks shown again.');
    if (ok) setEdit((e) => (e && e.id === id ? { ...e, reviewedChecks: list } : e));
  }
  async function remove() {
    if (!confirm('Delete this plantilla item?')) return;
    const ok = await attempt(() => api.remove('plantilla', edit.id), 'Plantilla item deleted.');
    if (ok) setEdit(null);
  }
  function exportXlsx() {
    const head = ['Type', 'Office (as in plantilla)', 'Office', 'Item No. (old)', 'Item No. (new)', 'Position Title', 'Incumbent (plantilla)', 'Matched employee', 'Match', 'SG CY 2026', 'Step CY 2026', 'Rate/annum CY 2026', 'SG CY 2027', 'Step CY 2027', 'Rate/annum CY 2027', 'Status', 'What to check'];
    downloadXlsx(`Plantilla Items ${asOf}.xlsx`, [{ name: 'Plantilla Items', rows: [head, ...rows.map((r) => [r.type, r.officePlantilla, r.office, r.itemOld, r.itemNew, r.position, r.incumbent, r.empName, r.match, r.sg26, r.step26, r.rate26, r.sg27, r.step27, r.rate27, r.type === 'Unfunded' ? 'Unfunded' : r.effectiveStatus, r.checks.join('; ')])] }]);
  }

  // Fund several unfunded items at once (e.g. all items funded by the same appropriation ordinance)
  async function fundSelected() {
    if (!bulk.date) { alert('Enter the date the funding takes effect.'); return; }
    const items = matched.filter((r) => sel.includes(r.id) && r.type === 'Unfunded');
    const ok = await attempt(async () => { for (const it of items) await api.update('plantilla', it.id, fundItem(it, bulk)); }, `${items.length} item(s) funded and declared vacant.`);
    if (ok) { setBulk(null); setSel([]); }
  }
  const unfundedShown = rows.filter((r) => r.type === 'Unfunded');
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  if (loading || error || pl.loading || srpCfg.loading) return <Loading error={error || pl.error} />;
  const statusPill = (r) => r.type === 'Unfunded' ? <span className="pill">Unfunded</span> : <span className={'pill ' + (r.effectiveStatus === 'Filled' ? 'ok' : 'warn')}>{r.effectiveStatus}</span>;

  return (
    <>
      <PageHead title="Plantilla Items" sub="Plantilla of Personnel, with each incumbent matched to the employee records. Separated incumbents are counted as vacant.">
        <button className="primary" onClick={() => setEdit({ type: 'Permanent', incumbent: 'VACANT', vacantSince: hr.todayISO(), vacancyReason: 'New item' })}>Add item</button>
        <button onClick={exportXlsx}>Download .xlsx</button>
      </PageHead>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="stat"><div className="v">{sum.permanent.filled} / {sum.permanent.total}</div><div className="l">Permanent items filled · <b>{sum.permanent.vacant} vacant</b></div></div>
        <div className="stat"><div className="v">{sum.casual.filled} / {sum.casual.total}</div><div className="l">Casual items filled · <b>{sum.casual.vacant} vacant</b></div></div>
        <div className="stat"><div className="v">{sum.unfunded}</div><div className="l">Unfunded items</div></div>
        <div className="stat" style={{ cursor: 'pointer' }} onClick={() => setState('check')}><div className="v" style={{ color: sum.toCheck ? 'var(--warn)' : undefined }}>{sum.toCheck}</div><div className="l">Rows to check</div></div>
      </div>
      {mism.length > 0 && (
        <div className="note warn">
          {mism.length} permanent/casual employee record(s) have a position title or item number different from the plantilla item they hold. Position titles are taken from the plantilla so reports are uniform.
          <details style={{ margin: '6px 0' }}><summary className="small">Show the differences</summary>
            <ul className="small" style={{ margin: '4px 0', paddingLeft: 18 }}>{mism.map((m) => <li key={m.emp.id}>{m.emp.name}: {m.fields.position ? <>“{m.emp.position || '(blank)'}” → <b>{m.fields.position}</b></> : ''}{m.fields.position && m.fields.itemNo ? '; ' : ''}{m.fields.itemNo ? <>Item {m.emp.itemNo || '(blank)'} → <b>{m.fields.itemNo}</b></> : ''}</li>)}</ul>
          </details>
          <button className="sm primary" onClick={() => confirm(`Update ${mism.length} employee record(s) to use the position title and item number of their plantilla item?`) && syncTitles(mism)}>Use the plantilla titles for all {mism.length}</button>
        </div>
      )}
      {wrongIncumbents(matched).length > 0 && (
        <div className="note warn">{wrongIncumbents(matched).length} item(s) list an employee whose status is not for that item (e.g. still Contract of Service on a casual item). If that was an encoding mistake, open the item and click <b>Remove incumbent (encoding mistake)</b>: {wrongIncumbents(matched).map((r, i) => <span key={r.id}>{i ? ', ' : ''}<button className="link sm" onClick={() => setEdit({ ...r })}>Item {r.itemNew || r.itemOld} ({r.empName}, {r.empStatus})</button></span>)}</div>
      )}
      {awaitingDeclaration(matched).length > 0 && (
        <div className="note warn">{awaitingDeclaration(matched).length} item(s) still list an incumbent who has already left the service. Open each one and click <b>Declare vacant</b> so it can be filled: {awaitingDeclaration(matched).slice(0, 8).map((r, i) => <span key={r.id}>{i ? ', ' : ''}<button className="link sm" onClick={() => setEdit({ ...r })}>Item {r.itemNew || r.itemOld} ({r.empName})</button></span>)}{awaitingDeclaration(matched).length > 8 ? '…' : ''}</div>
      )}
      <div className="card row">
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search position, incumbent, item no. or office" />
        <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 160 }}><option value="">All types</option><option>Permanent</option><option>Casual</option><option>Unfunded</option></select>
        <select value={state} onChange={(e) => setState(e.target.value)} style={{ width: 180 }}><option value="">Filled and vacant</option><option value="Filled">Filled</option><option value="Vacant">Vacant</option><option value="check">Rows to check</option></select>
        <span className="muted small">{rows.length} rows</span>
      </div>
      {type === 'Unfunded' && unfundedShown.length > 0 && (
        <div className="note row" style={{ justifyContent: 'space-between' }}>
          <span>Tick the items that have been funded, then click <b>Mark as funded</b>. They become declared vacancies, ready to be filled through appointments.</span>
          <span className="row">
            <button className="sm" onClick={() => setSel(sel.length === unfundedShown.length ? [] : unfundedShown.map((r) => r.id))}>{sel.length === unfundedShown.length ? 'Clear selection' : 'Select all shown'}</button>
            <button className="sm primary" disabled={!sel.length} onClick={() => setBulk({ date: hr.todayISO(), type: 'Permanent', reference: '' })}>Mark {sel.length || ''} as funded…</button>
          </span>
        </div>
      )}
      <div className="card tight">
        <DataTable rows={rows} onRowClick={(r) => setEdit({ ...r })} columns={[
          ...(type === 'Unfunded' ? [{ key: 'sel', label: '', sort: (r) => (sel.includes(r.id) ? 0 : 1), render: (r) => <input type="checkbox" checked={sel.includes(r.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(r.id)} style={{ width: 'auto' }} /> }] : []),
          { key: 'type', label: 'Type' },
          { key: 'office', label: 'Office', render: (r) => r.office || r.officePlantilla },
          { key: 'item', label: 'Item no.', sort: (r) => Number(r.itemNew || r.itemOld) || r.itemNew || r.itemOld, render: (r) => <span className="nowrap" title={r.itemOld && r.itemNew && r.itemOld !== r.itemNew ? `Old item no. ${r.itemOld}` : undefined}>{r.itemNew || r.itemOld}</span> },
          { key: 'position', label: 'Position title' },
          { key: 'nir', label: 'Next in rank (SRP)', sort: (r) => { const x = srpFor(r, srp); return x ? nirText(x) : '~'; }, render: (r) => { const x = srpFor(r, srp); return x ? <span className="small">{x.isNew ? <span className="pill warn">not yet ranked</span> : x.nir.length ? nirText(x) : <span className="muted">Open</span>}</span> : <span className="small muted">—</span>; } },
          { key: 'incumbent', label: 'Incumbent', sort: (r) => r.empName || r.incumbent || '', render: (r) => r.empId
            ? <span><Link href={`/search?id=${r.empId}`} onClick={(e) => e.stopPropagation()}>{r.empName}</Link>{r.match === 'Linked' ? <span className="pill brand" style={{ marginLeft: 4 }}>linked</span> : r.match && r.match !== 'Exact' && <span className="pill warn" style={{ marginLeft: 4 }} title={`Written in the plantilla as ${r.incumbent}`}>close</span>}{r.effectiveStatus === 'Vacant' && <span className="pill bad" style={{ marginLeft: 4 }}>separated</span>}</span>
            : hr.isNoAppropriation(r) ? <span className="muted">NO APPROPRIATION</span>
            : /^VACANT/i.test(String(r.incumbent || '').trim()) || !String(r.incumbent || '').trim() ? <span className="muted">{r.incumbent || 'VACANT'}</span>
            : <span>{r.incumbent} <span className="pill bad" style={{ marginLeft: 4 }}>not in records</span></span> },
          { key: 'sg27', label: 'SG', num: true, render: (r) => r.sg27 || r.sg26 },
          { key: 'step27', label: 'Step', num: true, render: (r) => r.step27 || r.step26 },
          { key: 'rate27', label: 'Rate/annum', num: true, sort: (r) => hr.num(r.rate27 || r.rate26), render: (r) => hr.money(r.rate27 || r.rate26) },
          { key: 'effectiveStatus', label: 'Status', render: statusPill },
          { key: 'checks', label: 'What to check', sort: (r) => r.checks.length, render: (r) => <span className="small"><span style={{ color: 'var(--warn)' }}>{r.checks.join('; ')}</span>{r.doneChecks?.length > 0 && <span className="muted">{r.checks.length ? ' · ' : ''}✓ {r.doneChecks.length} checked</span>}</span> },
        ]} />
      </div>

      {bulk && (
        <Modal title={`Mark ${sel.length} item(s) as funded`} onClose={() => setBulk(null)}>
          <FundFields form={bulk} setForm={setBulk} />
          <p className="small muted">Each item becomes a declared vacancy from this date and appears in the vacant items when encoding an appointment. The funding is recorded in each item&rsquo;s position history.</p>
          <div className="row"><button className="primary" onClick={fundSelected}>Mark as funded</button><button onClick={() => setBulk(null)}>Cancel</button></div>
        </Modal>
      )}

      {edit && (() => { const live = matched.find((r) => r.id === edit.id); return (
        <Modal title={edit.id ? 'Edit plantilla item' : 'Add plantilla item'} onClose={() => setEdit(null)}>
          {live && (live.checks.length > 0 || live.doneChecks.length > 0) && (
            <div className="note warn">
              {live.checks.length > 0 && <>
                <b>What to check</b>
                <ul style={{ margin: '4px 0 8px', paddingLeft: 18 }}>{live.checks.map((c) => <li key={c}>{c}</li>)}</ul>
                <div className="small" style={{ marginBottom: 8 }}>Correct the plantilla below or the employee&rsquo;s record{live.empId && <> (<Link href={`/encode?id=${live.empId}`}>open employee record</Link>)</>}. If the difference is correct as it is, mark it as checked; the remark comes back only if the data changes.</div>
                <button className="sm" onClick={() => setReviewed(live, [...(live.reviewedChecks || []), ...live.checks])}>Mark as checked</button>
              </>}
              {live.doneChecks.length > 0 && (
                <div className="small" style={{ marginTop: live.checks.length ? 10 : 0 }}>
                  ✓ Already checked: {live.doneChecks.join('; ')} <button className="sm link" onClick={() => setReviewed(live, [])}>Show again</button>
                </div>
              )}
            </div>
          )}
          {edit.id && (() => { const x = srpFor(edit, srp); return x ? (
            <div className={'note' + (x.isNew ? ' warn' : '')} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <span className="small"><b>System of Ranking Positions:</b> {x.level} level · next in rank: <b>{nirText(x)}</b>{x.nir.length ? ` (SG ${nirSgText(x)})` : ''}{x.isNew ? ' — new position, not yet ranked' : ''}</span>
              <Link className="nowrap small" href={`/srp?key=${encodeURIComponent(x.key)}`}>{x.isNew ? 'Rank it' : 'Edit in SRP'}</Link>
            </div>) : null; })()}
          {edit.id && <Occupancy item={edit} live={live} employees={employees} onDone={() => setEdit(null)} />}
          {edit.id && !edit.occupantId && String(edit.incumbent || '').trim() && !/^VACANT/i.test(String(edit.incumbent).trim()) && !hr.isNoAppropriation(edit) && (
            <label className="f"><span>Employee in records (only to correct the match when the incumbent&rsquo;s name is spelled differently)</span>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <EmpPicker employees={employees} value={edit.linkedEmpId || live?.empId || ''} onPick={(e) => setEdit({ ...edit, linkedEmpId: e.id })} style={{ flex: 1 }} />
                {edit.linkedEmpId && <button className="sm" onClick={() => setEdit({ ...edit, linkedEmpId: '' })}>Unlink</button>}
              </div>
              <small>{edit.linkedEmpId ? 'Linked by hand — click Save to keep it.' : live?.match === 'Exact' ? 'Matched automatically.' : 'Matched by closest spelling. Pick the employee and click Save to confirm.'}</small>
            </label>
          )}
          <div className="fields">
            {FIELDS.map(([k, label, opts]) => (
              <label className="f" key={k} style={k === 'incumbent' || k === 'position' ? { gridColumn: '1 / -1' } : undefined}><span>{label}</span>
                {opts ? <select value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}>{opts.map((o) => <option key={o}>{o}</option>)}</select>
                  : k === 'incumbent' ? <input value={edit[k] || 'VACANT'} readOnly style={{ background: 'var(--soft)' }} />
                  : <input value={edit[k] || ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />}
              </label>
            ))}
          </div>
          <div className="row">
            <button className="primary" onClick={save}>Save</button>
            {edit.id && <button className="danger" onClick={remove}>Delete</button>}
          </div>
        </Modal>
      ); })()}
    </>
  );
}

// Who holds the item, its history, and declaring it vacant
function Occupancy({ item, live, employees, onDone }) {
  const [form, setForm] = useState(null);
  const service = useCollection('service');
  const occ = live && live.empId ? employees.find((e) => e.id === live.empId) : null;
  const history = positionHistory(item, live);
  async function fund() {
    if (!form.date) { alert('Enter the date the funding takes effect.'); return; }
    const ok = await attempt(() => api.update('plantilla', item.id, fundItem(live || item, form)), 'Item funded and declared vacant.');
    if (ok) onDone();
  }
  // Lines in the service record that came from the mistaken placement: the employee's lines with this item's kind of status
  function mistakeForm() {
    const lines = occ ? (service.rows || []).filter((l) => l.employeeId === occ.id && String(l.status || '').toUpperCase().startsWith(item.type === 'Casual' ? 'CASUAL' : 'P')) : [];
    const auto = (l) => /^(Change of employment status|Original appointment|Appointment)/i.test(l.remarks || '');
    return { mistake: true, toCos: !!(occ && PLANTILLA_TYPE[occ.employmentStatus]), lines, del: lines.filter(auto).map((l) => l.id) };
  }
  async function removeMistake() {
    const name = occ ? occ.name : item.incumbent;
    if (!confirm(`Remove ${name} from Item ${item.itemNew || item.itemOld}? The item becomes vacant${form.toCos ? `, ${name} goes back to Contract of Service` : ''}${form.del.length ? `, and ${form.del.length} service record line(s) are removed` : ''}.`)) return;
    const ok = await attempt(async () => {
      await api.update('plantilla', item.id, clearWrongIncumbent(live || item, occ && occ.id));
      if (occ && form.toCos) {
        const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = occ;
        await api.update('employees', occ.id, { ...raw, employmentStatus: 'CONTRACT OF SERVICE', itemNo: '', apptStatus: '', workStatus: '' });
      }
      if (form.del.length) {
        const removed = form.lines.filter((l) => form.del.includes(l.id));
        for (const l of removed) await api.remove('service', l.id);
        const firstFrom = removed.map((l) => l.from).filter(Boolean).sort()[0];
        const rest = (service.rows || []).filter((l) => l.employeeId === occ.id && !form.del.includes(l.id));
        const prev = firstFrom && rest.find((l) => l.to === hr.addDays(firstFrom, -1));
        if (prev && !rest.some((l) => l.from > prev.from)) { const { id, ...d } = prev; await api.update('service', prev.id, { ...d, to: '', toText: 'Present' }); }
      }
      return true;
    }, `${name} removed from the item.`);
    if (ok !== undefined) onDone();
  }
  async function declare() {
    if (!form.date) { alert('Enter the date the item becomes vacant.'); return; }
    const ok = await attempt(() => api.update('plantilla', item.id, vacateItem(live || item, { date: form.date, reason: form.reason, emp: occ })), 'Item declared vacant.');
    if (ok) onDone();
  }
  return (
    <div className="card" style={{ background: '#f8fafc' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <b>{item.type === 'Unfunded' ? 'Unfunded (no appropriation yet)' : isDeclaredVacant(item) ? 'Declared vacant' : occ ? `Occupied by ${occ.name}` : 'Occupied'}</b>
          {isDeclaredVacant(item) && item.vacantSince && <span className="small muted"> · since {hr.fmtDate(item.vacantSince)}{item.vacancyReason ? ` (${item.vacancyReason})` : ''}</span>}
          {occ && !hr.isActive(occ) && <span className="pill bad" style={{ marginLeft: 6 }}>{occ.status} {hr.fmtDate(occ.separationDate)}</span>}
        </div>
        {item.type === 'Unfunded' && !form && (
          <button className="sm primary" onClick={() => setForm({ funding: true, date: hr.todayISO(), type: 'Permanent', reference: '' })}>Mark as funded…</button>
        )}
        {!isDeclaredVacant(item) && item.type !== 'Unfunded' && !form && (
          <button className="sm" onClick={() => setForm(mistakeForm())}>Remove incumbent (encoding mistake)…</button>
        )}
        {!isDeclaredVacant(item) && item.type !== 'Unfunded' && !form && (
          <button className="sm danger" onClick={() => setForm({ date: occ && !hr.isActive(occ) ? occ.separationDate || '' : '', reason: occ && !hr.isActive(occ) ? `${occ.status} – ${occ.name}` : 'Resigned' })}>Declare vacant…</button>
        )}
      </div>
      {form && form.funding && (
        <div style={{ marginTop: 10 }}>
          <FundFields form={form} setForm={setForm} />
          <div className="row"><button className="primary sm" onClick={fund}>Mark as funded</button><button className="sm" onClick={() => setForm(null)}>Cancel</button></div>
        </div>
      )}
      {form && form.mistake && (
        <div style={{ marginTop: 10 }}>
          <p className="small" style={{ marginTop: 0 }}>Use this when {occ ? <b>{occ.name}</b> : 'the listed incumbent'} was placed on this item by mistake. The item becomes vacant again with no trace of this person in its position history, and nothing is added to the service record.</p>
          {occ && PLANTILLA_TYPE[occ.employmentStatus] && (
            <label className="row small" style={{ gap: 6, marginBottom: 6 }}><input type="checkbox" checked={form.toCos} onChange={(e) => setForm({ ...form, toCos: e.target.checked })} style={{ width: 'auto' }} /> Set {occ.name} back to <b>Contract of Service</b> (now {occ.employmentStatus}), without a service record entry</label>
          )}
          {occ && !PLANTILLA_TYPE[occ.employmentStatus] && <p className="small muted">{occ.name} stays {occ.employmentStatus}.</p>}
          {form.lines.length > 0 && (
            <div className="small" style={{ marginBottom: 6 }}>
              <b>Service record lines from the mistaken entry</b> (ticked lines are removed; the line before them is reopened as Present):
              {form.lines.map((l) => (
                <label key={l.id} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><input type="checkbox" checked={form.del.includes(l.id)} onChange={(e) => setForm({ ...form, del: e.target.checked ? [...form.del, l.id] : form.del.filter((x) => x !== l.id) })} style={{ width: 'auto' }} /> {hr.fmtDate(l.from) || l.fromText} – {l.to ? hr.fmtDate(l.to) : l.toText || 'Present'} · {l.designation} · {l.status}{l.remarks ? ` · ${l.remarks}` : ''}</label>
              ))}
            </div>
          )}
          <div className="row"><button className="primary sm" onClick={removeMistake}>Remove incumbent</button><button className="sm" onClick={() => setForm(null)}>Cancel</button></div>
        </div>
      )}
      {form && !form.funding && !form.mistake && (
        <div className="fields" style={{ marginTop: 10 }}>
          <label className="f"><span>Vacant effective</span><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <label className="f" style={{ gridColumn: 'span 2' }}><span>Reason</span><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} list="vacancy-reasons" /></label>
          <datalist id="vacancy-reasons">{['Resigned', 'Retired', 'Transferred', 'Promoted', 'Deceased', 'Dropped from the rolls', 'Dismissed', 'End of temporary appointment', 'Reclassified'].map((x) => <option key={x} value={x} />)}</datalist>
          <div className="row" style={{ gridColumn: '1 / -1' }}><button className="primary sm" onClick={declare}>Declare vacant</button><button className="sm" onClick={() => setForm(null)}>Cancel</button></div>
        </div>
      )}
      <h3 style={{ margin: '12px 0 6px' }}>Position history</h3>
      {history.length === 0 ? <p className="small muted" style={{ margin: 0 }}>No changes recorded yet. From now on, every vacancy and appointment for this item is listed here.</p> : (
        <table>
          <thead><tr><th>Occupant</th><th>From</th><th>To</th><th>Remarks</th></tr></thead>
          <tbody>{history.map((h, i) => (
            <tr key={i}>
              <td>{h.funded ? <span className="pill ok">Funded</span> : h.vacant ? <span className="pill warn">Vacant</span> : h.empId ? <Link href={`/search?id=${h.empId}`}>{h.name}</Link> : h.name}</td>
              <td className="nowrap">{hr.fmtDate(h.from) || '—'}</td><td className="nowrap">{h.funded ? '—' : h.to ? hr.fmtDate(h.to) : h.vacant ? 'until filled' : 'Present'}</td>
              <td className="small">{h.reason}{h.inferred ? '' : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}

function FundFields({ form, setForm }) {
  return (
    <div className="fields">
      <label className="f"><span>Funded effective</span><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
      <label className="f"><span>Becomes a</span><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option>Permanent</option><option>Casual</option></select></label>
      <label className="f" style={{ gridColumn: '1 / -1' }}><span>Funding reference (e.g. Appropriation Ordinance No., CY budget)</span><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Appropriation Ordinance No. __, s. 2027" /></label>
    </div>
  );
}
