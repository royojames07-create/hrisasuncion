import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import * as store from '@/lib/store';
import { COLLECTIONS, newId, logChange, activeSession } from '@/lib/server';

export const dynamic = 'force-dynamic';

// Empty fields are left out to keep the download small (employee records are mostly blank optional fields).
// An ETag lets the browser reuse what it already has when nothing changed (HTTP 304, nothing re-sent).
function compact(rows) {
  return rows.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) if (v !== '' && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)) o[k] = v;
    return o;
  });
}
export async function GET(req, { params }) {
  if (!(await activeSession())) return NextResponse.json({ error: 'Your session has ended or your account is not active. Sign in again.' }, { status: 401 });
  const c = params.collection;
  if (!COLLECTIONS.includes(c)) return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  const data = c === 'photos' ? (await store.listIds(c)).map((id) => ({ id })) : compact(await store.list(c));
  const body = JSON.stringify(data);
  const etag = '"' + createHash('sha1').update(body).digest('base64url') + '"';
  const headers = { 'Cache-Control': 'private, no-cache', ETag: etag, Vary: 'Cookie' };
  if (req.headers.get('if-none-match') === etag) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(body, { status: 200, headers: { ...headers, 'Content-Type': 'application/json' } });
}

// Create one record ({ data }) or many ({ items: [...] }).
export async function POST(req, { params }) {
  if (!(await activeSession())) return NextResponse.json({ error: 'Your session has ended or your account is not active. Sign in again.' }, { status: 401 });
  const c = params.collection;
  if (!COLLECTIONS.includes(c) || c === 'changelog') return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  const body = await req.json();
  if (Array.isArray(body.items)) {
    // replaceEmployeeIds: remove those employees' existing records first (used by the Service Record upload)
    if (Array.isArray(body.replaceEmployeeIds) && body.replaceEmployeeIds.length) await store.removeWhere(c, 'employeeId', body.replaceEmployeeIds.map(String));
    const items = body.items.map((it) => ({ ...it, id: it.id || newId() }));
    await store.bulk(c, items, false);
    const { log } = await import('@/lib/server');
    await log(body.action || 'Added in bulk', c, '', '', body.summary || `${items.length} record(s)`);
    return NextResponse.json({ ok: true, count: items.length });
  }
  const id = body.id || newId(c === 'employees' ? 'e' : '');
  const saved = await store.put(c, id, body.data || {});
  await logChange(c, null, saved);
  return NextResponse.json(saved);
}
