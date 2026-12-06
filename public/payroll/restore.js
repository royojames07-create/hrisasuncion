/* Restore a backup of the earlier stand-alone payroll page ("Download backup (.json)", or a file with every
   period): setup, deduction types, office heads, each employee's payroll data (matched to HRIS employees by
   name) and the payroll period(s) in the file. */
(function () {
  'use strict';
  const PAYROLL_KEYS = ['seq', 'section', 'pera', 'recurring', 'overrides', 'schedule', 'claims', 'active'];
  // Names in the old page may be "JUAN D. DELA CRUZ" or "DELA CRUZ, JUAN D."; HRIS names are "DELA CRUZ, JUAN DIAZ".
  const clean = (n) => String(n || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const toks = (n) => clean(n).replace(/[^A-Z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !/^(JR|SR|II|III|IV|MA)$/.test(w));
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : 99); return d[a.length][b.length]; }; // swapped letters count as one (LIEZEL ~ LEIZEL)
  const near = (x, w) => x === w || (x.length >= 5 && w.length >= 5 && lev(x, w) <= 1); // ESTEMOS ~ ESTREMOS, JUSTINE ~ JUSTIN
  function findHris(name, list) {
    const words = toks(name), joined = words.join('');
    const t = { has: (w) => words.some((x) => near(x, w)) || (w.length >= 6 && joined.includes(w)) };
    let best = null, bestScore = 0, tie = false;
    for (const e of list) {
      const parts = clean(e.name).split(',');
      const L = toks(parts[0]), F = toks(parts.slice(1).join(' '));
      const first = F.length > 1 && !t.has(F[0]) && t.has(F[0] + F[1]) ? F[0] + F[1] : F[0]; // FLOR VIE ~ FLORVIE
      if (!L.length || !F.length || !L.every((w) => t.has(w)) || !(t.has(first) || t.has(F[0]))) continue;
      const score = L.length + F.filter((w) => t.has(w)).length;
      if (score > bestScore) { best = e; bestScore = score; tie = false; } else if (score === bestScore) tie = true;
    }
    return tie ? null : best;
  }

  window.__restorePayroll = async function (file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { toast('That file is not a payroll backup (.json).'); return; }
    if (!data || (!data.settings && !data.employees)) { toast('That file is not a payroll backup.'); return; }
    const hrisList = Object.values(S.emps);
    const old = Object.values(data.employees || {});
    const map = {}, missed = [], taken = new Set();
    old.forEach((o) => { const h = findHris(o.name, hrisList); if (h && !taken.has(h.id)) { map[o.id] = h.id; taken.add(h.id); } else missed.push(o.name); });
    const periods = data.periods || (data.period ? [data.period] : []);
    if (!confirm(`Restore the payroll backup${data.exportedAt ? ' of ' + String(data.exportedAt).slice(0, 10) : ''}?\n\nSetup and deduction types will be replaced. ${Object.keys(map).length} of ${old.length} employee(s) match HRIS employees${missed.length ? `; ${missed.length} do not, so their standing deductions are not carried over` : ''}.${periods.length ? `\nPayroll period(s): ${periods.map((p) => p.label).join(', ')}.` : ''}`)) return;
    if (data.settings) await write('config/settings', data.settings, 'set');
    if (data.catalog) await write('config/catalog', data.catalog, 'set');
    if (data.departments) await write('config/departments', { list: data.departments }, 'set');
    for (const o of old) {
      const id = map[o.id]; if (!id) continue;
      const x = {}; PAYROLL_KEYS.forEach((k) => { if (o[k] !== undefined) x[k] = o[k]; });
      await write('employees/' + id, x, 'set');
    }
    if (periods.length) {
      const list = (S.periodsIdx || []).filter((x) => !periods.some((p) => p.id === x.id)).map(({ id, label, status }) => ({ id, label, status }));
      for (const src of periods) {
        if (!src || !src.id) continue;
        const p = JSON.parse(JSON.stringify(src)), entries = {};
        for (const [oid, e] of Object.entries(p.entries || {})) {
          const id = map[oid];
          // amounts stay as prepared; name, position and office follow the HRIS record
          entries[id || oid] = id && S.emps[id] ? { ...e, name: S.emps[id].name, position: S.emps[id].position, dept: S.emps[id].dept || e.dept } : e;
        }
        p.entries = entries;
        await write('periods/' + p.id, p, 'set');
        list.push({ id: p.id, label: p.label, status: p.status || 'draft' });
      }
      await write('config/periods', { list }, 'set');
      selectPeriod(periods.map((p) => p.id).sort().pop());
    }
    window.__lastRestore = { matched: Object.keys(map).length, missed };
    toast(`Backup restored. ${missed.length ? missed.length + ' employee(s) not found in the HRIS: ' + missed.slice(0, 4).join('; ') + (missed.length > 4 ? '…' : '') : 'All employees matched.'}`);
    render();
  };
})();
