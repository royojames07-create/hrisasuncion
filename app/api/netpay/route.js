import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { activeSession } from '@/lib/server';

export const dynamic = 'force-dynamic';
const r2 = (x) => Math.round((+x || 0) * 100) / 100;

// One employee's pay in a payroll period, for the Certification of Net Take-Home Pay and the payslip (records staff cannot open
// the payroll itself, so only this employee's lines are returned).
export async function GET(req) {
  const s = await activeSession();
  if (!s || !['admin', 'records'].includes(s.role)) return NextResponse.json({ error: 'Your account does not have access to this.' }, { status: 403 });
  const url = new URL(req.url);
  const empId = url.searchParams.get('employeeId') || '';
  const want = url.searchParams.get('period') || '';
  const idx = (await store.get('payroll', 'periods')) || { list: [] };
  const catalog = (await store.get('payroll', 'catalog')) || {};
  const pset = (await store.get('payroll', 'settings')) || {};
  const periods = [];
  for (const p of [...(idx.list || [])].sort((a, b) => String(b.id).localeCompare(String(a.id)))) {
    const doc = await store.get('payrollperiods', p.id);
    if (doc && doc.entries && doc.entries[empId]) periods.push({ id: p.id, label: doc.label || p.label, status: doc.status || p.status, doc });
    if (periods.length >= 24) break;
  }
  if (!periods.length) return NextResponse.json({ periods: [], entry: null });
  const pick = periods.find((p) => p.id === want) || periods[0];
  const e = pick.doc.entries[empId];
  const ded = Object.fromEntries((catalog.deductions || []).map((d) => [d.code, d]));
  const earn = Object.fromEntries((catalog.earnings || []).map((d) => [d.code, d]));
  const lines = { earnings: [], deductions: [] };
  lines.earnings.push({ label: 'Basic Salary', amount: r2(e.rate) });
  if (+e.pera) lines.earnings.push({ label: 'Personnel Economic Relief Allowance (PERA)', amount: r2(e.pera) });
  for (const [k, v] of Object.entries(e.claims || {})) if (+v) lines.earnings.push({ label: (earn[k] && earn[k].name) || k, amount: r2(v) });
  for (const [k, v] of Object.entries(e.adj || {})) if (+v) { const sign = (earn[k] && earn[k].sign) || 1; lines.earnings.push({ label: ((earn[k] && earn[k].name) || k) + (sign < 0 ? ' (deduction)' : ''), amount: r2(sign * v) }); }
  const order = (c) => (ded[c] && ded[c].order) || 999;
  for (const [k, v] of Object.entries(e.ded || {}).sort((a, b) => order(a[0]) - order(b[0]))) if (+v) lines.deductions.push({ label: (ded[k] && ded[k].name) || k, amount: r2(v) });
  const gross = r2(lines.earnings.reduce((t, x) => t + x.amount, 0));
  const totalDed = r2(lines.deductions.reduce((t, x) => t + x.amount, 0));
  const net = r2(gross - totalDed);
  // the two payouts, split the way the payroll splits them
  const h2 = pset.split === 'half' ? Math.floor(net * 50) / 100 : Math.floor(net / 2);
  const emp = { position: e.position || '', dept: e.dept || '', sg: e.sg || '', step: e.step || '' };
  // what the payroll's own payslip prints (Payroll > Print payroll & payslips > Payslips)
  const slip = {
    entry: { name: e.name, position: e.position, dept: e.dept, rate: +e.rate || 0, pera: +e.pera || 0, claims: e.claims || {}, adj: e.adj || {}, ded: e.ded || {}, gov: e.gov || {}, remarks: e.remarks || '' },
    earnings: catalog.earnings || [], deductions: (catalog.deductions || []).map((d) => ({ code: d.code, name: d.name, short: d.short, order: d.order })),
    settings: { lgu: pset.lgu || '', province: pset.province || '', preparedBy: pset.preparedBy || '', preparedByTitle: pset.preparedByTitle || '', notedBy: pset.notedBy || '', notedByTitle: pset.notedByTitle || '' },
  };
  return NextResponse.json({ slip, emp, payouts: [{ label: pick.doc.half1 || '1st payout', amount: r2(net - h2) }, { label: pick.doc.half2 || '2nd payout', amount: r2(h2) }], periods: periods.map(({ id, label, status }) => ({ id, label, status })), period: { id: pick.id, label: pick.label, status: pick.status, half1: pick.doc.half1, half2: pick.doc.half2 }, lines, gross, totalDeductions: totalDed, net });
}
