import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { hashPassword, passwordProblem, cleanUsername } from '@/lib/passwords';
import { BOOTSTRAP_USER } from '@/lib/auth';
import { SIGNUP_ROLES, ROLES } from '@/lib/roles';

// Anyone can ask for an account; it stays pending until an administrator approves it.
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const username = cleanUsername(b.username);
  if (!name) return NextResponse.json({ error: 'Enter your full name.' }, { status: 400 });
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || username === BOOTSTRAP_USER) return NextResponse.json({ error: 'Choose a username of 3–30 letters or numbers (dots, dashes and underscores allowed).' }, { status: 400 });
  if (!SIGNUP_ROLES.includes(b.role)) return NextResponse.json({ error: 'Choose your role.' }, { status: 400 });
  const pw = passwordProblem(b.password);
  if (pw) return NextResponse.json({ error: pw }, { status: 400 });
  if (await store.get('users', username)) return NextResponse.json({ error: 'That username is already taken.' }, { status: 409 });
  await store.put('users', username, {
    name, username, role: b.role, office: String(b.office || '').slice(0, 80), status: 'pending', password: hashPassword(b.password),
    requestedAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, message: `Account requested as ${ROLES[b.role]}. You can sign in once the administrator approves it.` });
}
