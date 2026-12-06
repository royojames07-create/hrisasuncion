import { NextResponse } from 'next/server';
import * as store from '@/lib/store';
import { activeSession, log } from '@/lib/server';
import { hashPassword, passwordProblem, publicUser } from '@/lib/passwords';
import { ROLES } from '@/lib/roles';

async function admin() { const s = await activeSession(); return s && s.role === 'admin' ? s : null; }

export async function GET() {
  if (!(await admin())) return NextResponse.json({ error: 'Administrators only.' }, { status: 403 });
  const users = (await store.list('users')).map(publicUser).sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || a.name.localeCompare(b.name));
  return NextResponse.json(users);
}

// { username, action: 'approve' | 'reject' | 'disable' | 'enable' | 'role' | 'reset' | 'delete', role, password }
export async function POST(req) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: 'Administrators only.' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const u = await store.get('users', String(b.username || ''));
  if (!u) return NextResponse.json({ error: 'No such account.' }, { status: 404 });
  const id = u.id;
  delete u.id;
  const at = new Date().toISOString();
  if (id === me.id && ['disable', 'reject', 'delete', 'role'].includes(b.action)) return NextResponse.json({ error: 'You cannot do that to your own account.' }, { status: 400 });
  let what = '';
  if (b.action === 'approve') { if (b.role && ROLES[b.role]) u.role = b.role; Object.assign(u, { status: 'active', approvedBy: me.name, approvedAt: at }); what = `approved as ${ROLES[u.role]}`; }
  else if (b.action === 'reject') { Object.assign(u, { status: 'rejected', decidedBy: me.name, decidedAt: at }); what = 'request rejected'; }
  else if (b.action === 'disable') { u.status = 'disabled'; what = 'disabled'; }
  else if (b.action === 'enable') { u.status = 'active'; what = 'enabled'; }
  else if (b.action === 'role') { if (!ROLES[b.role]) return NextResponse.json({ error: 'Unknown role.' }, { status: 400 }); u.role = b.role; what = `role changed to ${ROLES[b.role]}`; }
  else if (b.action === 'reset') { const p = passwordProblem(b.password); if (p) return NextResponse.json({ error: p }, { status: 400 }); u.password = hashPassword(b.password); what = 'password reset'; }
  else if (b.action === 'delete') { await store.remove('users', id); await log('Deleted', 'User accounts', `${u.name} (${id})`, '', 'account deleted'); return NextResponse.json({ ok: true }); }
  else return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
  await store.put('users', id, u);
  await log('Corrected', 'User accounts', `${u.name} (${id})`, '', what);
  return NextResponse.json({ ok: true, user: publicUser({ ...u, id }) });
}
