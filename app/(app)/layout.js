import { Suspense } from 'react';
import { cookies } from 'next/headers';
import Shell from '@/components/Shell';
import { USER_COOKIE } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default function AppLayout({ children }) {
  let user = 'HRMO staff';
  try { user = decodeURIComponent(cookies().get(USER_COOKIE)?.value || '') || user; } catch {}
  return (
    <Shell user={user}>
      <Suspense fallback={<p className="muted">Loading…</p>}>{children}</Suspense>
    </Shell>
  );
}
