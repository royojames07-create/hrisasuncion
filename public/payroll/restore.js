/* Restore a backup made with "Download backup (.json)" of the earlier stand-alone payroll page:
   setup, deduction types, office heads, each employee's payroll data (matched to HRIS employees by name)
   and the payroll period in the file. */
(function () {
  'use strict';
  const words = (n) => String(n || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z,\s]/g, ' ');
  const keyOf = (n) => { const [last, rest = ''] = words(n).split(','); const first = rest.trim().split(/\s+/).filter((w) => w.length > 1 && !/^(JR|SR|II|III|IV)$/.test(w))[0] || ''; return last.replace(/\s+/g, '') + '|' + first; };
  const PAYROLL_KEYS = ['seq', 'section', 'pera', 'recurring', 'overrides', 'schedule', 'claims', 'active'];

  window.__restorePayroll = async function (file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { toast('That file is not a payroll backup (.json).'); return; }
    if (!data || (!data.settings && !data.employees)) { toast('That file is not a payroll backup.'); return; }
    const hris = {};
    Object.values(S.emps).forEach((e) => { hris[keyOf(e.name)] = e; });
    const old = Object.values(data.employees || {});
    const map = {}, missed = [];
    old.forEach((o) => { const h = hris[keyOf(o.name)]; if (h) map[o.id] = h.id; else missed.push(o.name); });
    if (!confirm(`Restore the payroll backup from ${String(data.exportedAt || '').slice(0, 10) || 'the file'}?\n\nSetup and deduction types will be replaced. ${Object.keys(map).length} of ${old.length} employee(s) match HRIS employees${missed.length ? `; ${missed.length} do not and will be left out` : ''}.${data.period ? `\nThe ${data.period.label} payroll will be restored too.` : ''}`)) return;
    if (data.settings) await write('config/settings', data.settings, 'set');
    if (data.catalog) await write('config/catalog', data.catalog, 'set');
    if (data.departments) await write('config/departments', { list: data.departments }, 'set');
    for (const o of old) {
      const id = map[o.id]; if (!id) continue;
      const x = {}; PAYROLL_KEYS.forEach((k) => { if (o[k] !== undefined) x[k] = o[k]; });
      await write('employees/' + id, x, 'set');
    }
    if (data.period && data.period.id) {
      const p = JSON.parse(JSON.stringify(data.period)), entries = {};
      for (const [oid, e] of Object.entries(p.entries || {})) entries[map[oid] || oid] = e;
      p.entries = entries;
      await write('periods/' + p.id, p, 'set');
      const list = (S.periodsIdx || []).filter((x) => x.id !== p.id).map(({ id, label, status }) => ({ id, label, status }));
      list.push({ id: p.id, label: p.label, status: p.status || 'draft' });
      await write('config/periods', { list }, 'set');
      selectPeriod(p.id);
    }
    toast(`Backup restored. ${missed.length ? missed.length + ' employee(s) not found in the HRIS: ' + missed.slice(0, 4).join('; ') + (missed.length > 4 ? '…' : '') : 'All employees matched.'}`);
    render();
  };
})();
