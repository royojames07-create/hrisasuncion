import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { COLLECTIONS, logChange } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  if (!COLLECTIONS.includes(params.collection)) return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  const r = await store.get(params.collection, params.id);
  return r ? NextResponse.json(r) : NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export async function PUT(req, { params }) {
  const c = params.collection;
  if (!COLLECTIONS.includes(c) || c === 'changelog') return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  const body = await req.json();
  const before = await store.get(c, params.id);
  const saved = await store.put(c, params.id, body.data || {});
  // payroll periods are saved on every cell edit: logging each save would flood the Change Log
  if (!c.startsWith('payroll')) await logChange(c, before, saved);
  return NextResponse.json(saved);
}

export async function DELETE(_req, { params }) {
  const c = params.collection;
  if (!COLLECTIONS.includes(c) || c === 'changelog') return NextResponse.json({ error: 'Unknown collection' }, { status: 404 });
  const before = await store.get(c, params.id);
  await store.remove(c, params.id);
  if (before) await logChange(c, before, null);
  return NextResponse.json({ ok: true });
}
