import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { logMany } from '@/lib/server';

export const dynamic = 'force-dynamic';
const LEGACY = 'JOB ORDER/CONTRACT OF SERVICE';

// How many employees still carry the former combined JO/COS status
export async function GET() {
  const emps = await store.list('employees');
  return NextResponse.json({ count: emps.filter((e) => e.employmentStatus === LEGACY).length });
}

// Tag every employee with the former combined status as Contract of Service (COS)
export async function POST() {
  const emps = await store.list('employees');
  const todo = emps.filter((e) => e.employmentStatus === LEGACY);
  const items = todo.map((e) => ({ ...e, employmentStatus: 'CONTRACT OF SERVICE', workStatus: 'COS' }));
  if (items.length) {
    await store.bulk('employees', items, false);
    await logMany(todo.map((e) => ({
      action: 'Corrected', where: 'Employee Records', subject: e.name,
      oldValue: '', newValue: `employmentStatus: "${LEGACY}" → "CONTRACT OF SERVICE"${e.workStatus !== 'COS' ? `; workStatus: "${e.workStatus || ''}" → "COS"` : ''}`,
    })));
  }
  return NextResponse.json({ updated: items.length });
}
