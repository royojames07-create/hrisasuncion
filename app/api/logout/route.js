import { NextResponse } from 'next/server';
import { COOKIE, USER_COOKIE } from '@/lib/auth';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  res.cookies.delete(USER_COOKIE);
  return res;
}
