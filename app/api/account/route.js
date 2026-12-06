import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { activeSession } from '@/lib/server';
import { checkPassword, hashPassword, passwordProblem } from '@/lib/passwords';
import { BOOTSTRAP_USER } from '@/lib/auth';

// Change my own password
export async function POST(req) {
  const s = await activeSession();
  if (!s) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  if (s.id === BOOTSTRAP_USER) return NextResponse.json({ error: 'The built-in admin password is APP_PASSWORD in Vercel. Create your own account to have a password of your own.' }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const u = await store.get('users', s.id);
  if (!u || !checkPassword(b.current, u.password)) return NextResponse.json({ error: 'Your current password is wrong.' }, { status: 400 });
  const p = passwordProblem(b.password);
  if (p) return NextResponse.json({ error: p }, { status: 400 });
  const { id, ...rest } = u;
  await store.put('users', id, { ...rest, password: hashPassword(b.password) });
  return NextResponse.json({ ok: true });
}
