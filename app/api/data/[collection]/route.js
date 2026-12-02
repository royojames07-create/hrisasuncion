import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { COLLECTIONS, newId, logChange } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const c = params.collection;
  if (!COLLECTIONS.includes(c)) return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  if (c === 'photos') return NextResponse.json((await store.listIds(c)).map((id) => ({ id })));
  return NextResponse.json(await store.list(c));
}

// Create one record ({ data }) or many ({ items: [...] }).
export async function POST(req, { params }) {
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
