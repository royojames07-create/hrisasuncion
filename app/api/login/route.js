import { NextResponse } from 'next/server';
import { COOKIE, USER_COOKIE, BOOTSTRAP_USER, appPassword, makeSession, cookieOptions } from '@/lib/auth';
import { checkPassword, cleanUsername } from '@/lib/passwords';
import { homeOf } from '@/lib/roles';
import * as store from '@/lib/store';
import { log } from '@/lib/server';

const slow = () => new Promise((r) => setTimeout(r, 700));

export async function POST(req) {
  const { username, password } = await req.json().catch(() => ({}));
  const uname = cleanUsername(username);
  let user = null;
  if (uname === BOOTSTRAP_USER) {
    const expected = appPassword();
    if (!expected) return NextResponse.json({ error: 'APP_PASSWORD is not set on the server yet.' }, { status: 500 });
    if (password === expected) user = { id: BOOTSTRAP_USER, name: 'Administrator', role: 'admin' };
  } else if (uname) {
    const u = await store.get('users', uname);
    if (u && checkPassword(password, u.password)) {
      if (u.status === 'pending') { await slow(); return NextResponse.json({ error: 'Your account is waiting for the administrator’s approval.' }, { status: 403 }); }
      if (u.status !== 'active') { await slow(); return NextResponse.json({ error: 'Your account is not active. Ask the administrator.' }, { status: 403 }); }
      user = { id: u.id, name: u.name, role: u.role };
    }
  }
  if (!user) { await slow(); return NextResponse.json({ error: 'Wrong username or password.' }, { status: 401 }); }
  const res = NextResponse.json({ ok: true, home: homeOf(user.role) });
  res.cookies.set(COOKIE, await makeSession(user), cookieOptions());
  res.cookies.set(USER_COOKIE, encodeURIComponent(user.name), cookieOptions());
  return res;
}
