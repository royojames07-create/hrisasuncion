import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { activeSession, log } from '@/lib/server';

export const dynamic = 'force-dynamic';
const OK = ['admin', 'records'];
const SERIES = { 'Service Record': 'SR', 'Certificate of Employment': 'COE', 'Certificate of Employment with Compensation': 'COEC', 'Certification of Net Take-Home Pay': 'NTHP', Payslip: 'PS' };

// Released documents (certificates, service records): each release gets the next control number of the year.
export async function GET() {
  const s = await activeSession();
  if (!s || !OK.includes(s.role)) return NextResponse.json({ error: 'Your account does not have access to this.' }, { status: 403 });
  const rows = await store.list('releases');
  rows.sort((a, b) => String(b.releasedAt).localeCompare(String(a.releasedAt)));
  return NextResponse.json(rows);
}

export async function POST(req) {
  const s = await activeSession();
  if (!s || !OK.includes(s.role)) return NextResponse.json({ error: 'Your account does not have access to this.' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (!b.type || !b.employee) return NextResponse.json({ error: 'Missing document type or employee.' }, { status: 400 });
  const year = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Manila' }).slice(0, 4);
  const code = SERIES[b.type] || 'DOC'; // each document type has its own series
  const prefix = `HRMO-${code}-${year}-`;
  const ids = await store.listIds('releases');
  let n = ids.filter((id) => id.startsWith(prefix)).map((id) => parseInt(id.slice(prefix.length), 10) || 0).reduce((a, x) => Math.max(a, x), 0);
  const seq = (await store.get('releaseseq', `${code}-${year}`)) || {}; // numbers of deleted logs are never given again
  n = Math.max(n, +seq.last || 0);
  let controlNo = '';
  for (let tries = 0; tries < 5; tries++) { // another release saved at the same moment takes the number: use the next one
    n++; controlNo = prefix + String(n).padStart(5, '0');
    if (!(await store.get('releases', controlNo))) break;
  }
  const rec = {
    controlNo, type: String(b.type).slice(0, 80), employeeId: String(b.employeeId || ''), employee: String(b.employee).slice(0, 120),
    orNo: String(b.orNo || '').slice(0, 40), orDate: String(b.orDate || '').slice(0, 10), purpose: String(b.purpose || '').slice(0, 200),
    issuedOn: String(b.issuedOn || '').slice(0, 10), format: String(b.format || '').slice(0, 30), signatory: String(b.signatory || '').slice(0, 120),
    releasedAt: new Date().toISOString(), releasedBy: s.name,
  };
  await store.put('releases', controlNo, rec);
  await store.put('releaseseq', `${code}-${year}`, { last: n });
  await log('Released', 'Released documents', `${rec.type} – ${rec.employee}`, '', `Control No. ${controlNo}${rec.orNo ? `, O.R. No. ${rec.orNo}` : ''}`);
  return NextResponse.json(rec);
}

// Administrators can delete a log entry of a document released by mistake (recorded in the Change Log)
export async function DELETE(req) {
  const s = await activeSession();
  if (!s || s.role !== 'admin') return NextResponse.json({ error: 'Only an administrator can delete a release log.' }, { status: 403 });
  const url = new URL(req.url);
  const id = url.searchParams.get('id') || '';
  const reason = (url.searchParams.get('reason') || '').slice(0, 200);
  const r = await store.get('releases', id);
  if (!r) return NextResponse.json({ error: 'No such release.' }, { status: 404 });
  await store.remove('releases', id);
  const [, code, year, num] = id.match(/^HRMO-(?:([A-Z]+)-)?(\d{4})-(\d+)$/) || [];
  const key = code ? `${code}-${year}` : year;
  if (year) { const seq = (await store.get('releaseseq', key)) || {}; await store.put('releaseseq', key, { last: Math.max(+seq.last || 0, +num) }); } // never give this number again
  await log('Deleted', 'Released documents', `${r.type} – ${r.employee}`, `Control No. ${id}${r.orNo ? `, O.R. No. ${r.orNo}` : ''}, released ${r.releasedAt} by ${r.releasedBy}`, `deleted${reason ? `: ${reason}` : ''}`);
  return NextResponse.json({ ok: true });
}
