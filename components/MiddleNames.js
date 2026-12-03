'use client';
// Employee names with the middle name in full (SURNAME, FIRST MIDDLE) wherever the full middle name is known.
import { useMemo, useState } from 'react';
import { useHR, api } from '@/lib/client';
import { attempt, toast } from '@/components/ui';
import * as hr from '@/lib/hr';

export default function MiddleNames() {
  const { employees } = useHR();
  const [busy, setBusy] = useState('');
  // records whose name still uses the initial although the full middle name is in the record
  const todo = useMemo(() => employees.map((e) => {
    const sp = hr.splitName(e.name);
    const last = e.cscLast || sp.last, first = e.cscFirst || [sp.first, sp.ext].filter(Boolean).join(' ');
    const name = hr.formatName(last, first, e.cscMiddle, e.name);
    return hr.fullMiddle(e.cscMiddle) && name !== e.name ? { e, name, last, first } : null;
  }).filter(Boolean), [employees]);
  const noMiddle = employees.filter((e) => !hr.fullMiddle(e.cscMiddle)).length;

  async function run() {
    if (!confirm(`Write the middle name in full in ${todo.length} employee name(s)?`)) return;
    let n = 0;
    for (const { e, name, last, first } of todo) {
      setBusy(`Updating ${n + 1} of ${todo.length}: ${name}`);
      const { id, age, yearsLgu, yearsPerm, officeFull, stationFull, ...raw } = e;
      if ((await attempt(() => api.update('employees', id, { ...raw, name, cscLast: last.toUpperCase(), cscFirst: first.toUpperCase() }))) === undefined) break;
      n++;
    }
    setBusy(''); toast(`${n} name(s) now use the full middle name.`);
  }

  return (
    <div className="card">
      <h2>Employee names: full middle name</h2>
      <p className="muted">Names are written SURNAME, FIRST NAME MIDDLE NAME. The middle initial is used only when the full middle name is not in the record (Middle Name field in Encoding, the PDS, the IGHR or an Excel file with a Middle Name column).</p>
      <div className="row">
        <button className="primary" disabled={!todo.length || !!busy} onClick={run}>{todo.length ? `Write the middle name in full (${todo.length} names)` : 'All names with a known middle name already use it'}</button>
        <span className="small muted">{noMiddle} employee(s) have no full middle name in the record yet, so they keep the initial.</span>
      </div>
      {todo.length > 0 && <details style={{ marginTop: 6 }}><summary className="small">Show the names that will change</summary><ul className="small" style={{ margin: '4px 0', paddingLeft: 18 }}>{todo.slice(0, 300).map((t) => <li key={t.e.id}>{t.e.name} → <b>{t.name}</b></li>)}</ul></details>}
      {busy && <div className="note warn" style={{ marginTop: 8 }}>{busy}</div>}
    </div>
  );
}
