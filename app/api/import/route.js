import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { COLLECTIONS, log, activeSession } from '@/lib/server';
import { canWrite } from '@/lib/roles';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Body: { collection, items, replace } — called once per collection by the import page.
export async function POST(req) {
  const me = await activeSession();
  if (!me) return NextResponse.json({ error: 'Your session has ended or your account is not active. Sign in again.' }, { status: 401 });
  const { collection, items, replace } = await req.json();
  if (!COLLECTIONS.includes(collection) || !Array.isArray(items)) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  if (!canWrite(me.role, collection)) return NextResponse.json({ error: 'Your account does not have access to this.' }, { status: 403 });
  const n = await store.bulk(collection, items, !!replace);
  if (collection !== 'changelog') await log(replace ? 'Imported (replaced)' : 'Imported (added)', 'Import / Backup', collection, '', `${n} record(s)`);
  return NextResponse.json({ ok: true, count: n });
}
