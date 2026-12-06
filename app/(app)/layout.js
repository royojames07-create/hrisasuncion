import { Suspense } from 'react';
import { cookies } from 'next/headers';
import Shell from '@/components/Shell';
import { COOKIE, readSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const s = (await readSession(cookies().get(COOKIE)?.value)) || { name: 'HRMO staff', role: 'records', id: '' };
  return (
    <Shell user={s.name} role={s.role} account={s.id}>
      <Suspense fallback={<p className="muted">Loading…</p>}>{children}</Suspense>
    </Shell>
  );
}
