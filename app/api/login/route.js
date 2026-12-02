import { NextResponse } from 'next/server';
import { COOKIE, USER_COOKIE, appPassword, sessionToken } from '@/lib/auth';

export async function POST(req) {
  const { password, name } = await req.json().catch(() => ({}));
  const expected = appPassword();
  if (!expected) return NextResponse.json({ error: 'APP_PASSWORD is not set on the server yet.' }, { status: 500 });
  if (!password || password !== expected) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  const opts = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 12 };
  res.cookies.set(COOKIE, await sessionToken(), opts);
  res.cookies.set(USER_COOKIE, encodeURIComponent(String(name || '').trim().slice(0, 60) || 'HRMO staff'), opts);
  return res;
}
