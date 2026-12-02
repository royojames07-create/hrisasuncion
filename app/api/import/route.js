import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { COLLECTIONS, log } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Body: { collection, items, replace } — called once per collection by the import page.
export async function POST(req) {
  const { collection, items, replace } = await req.json();
  if (!COLLECTIONS.includes(collection) || !Array.isArray(items)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  const n = await store.bulk(collection, items, !!replace);
  if (collection !== 'changelog') await log(replace ? 'Imported (replaced)' : 'Imported (added)', 'Import / Backup', collection, '', `${n} record(s)`);
  return NextResponse.json({ ok: true, count: n });
}
