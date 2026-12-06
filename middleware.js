import { NextResponse } from 'next/server';
import { COOKIE, readSession } from './lib/auth';
import { canOpen, canRead, canWrite, homeOf } from './lib/roles';

const PUBLIC = ['/login', '/api/login', '/api/register'];

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();
  const s = await readSession(req.cookies.get(COOKIE)?.value);
  const api = pathname.startsWith('/api/');
  if (!s) {
    if (api) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    const url = req.nextUrl.clone(); url.pathname = '/login'; url.search = '';
    return NextResponse.redirect(url);
  }
  const deny = () => NextResponse.json({ error: 'Your account does not have access to this.' }, { status: 403 });
  if (api) {
    if (pathname === '/api/logout' || pathname === '/api/account') return NextResponse.next();
    const m = pathname.match(/^\/api\/data\/([^/]+)/);
    if (m) return (req.method === 'GET' ? canRead(s.role, m[1]) : canWrite(s.role, m[1])) ? NextResponse.next() : deny();
    if (pathname.startsWith('/api/import') || pathname.startsWith('/api/releases') || pathname.startsWith('/api/netpay')) return ['admin', 'records'].includes(s.role) ? NextResponse.next() : deny();
    return s.role === 'admin' ? NextResponse.next() : deny(); // user accounts, migrations
  }
  if (!canOpen(s.role, pathname)) {
    const url = req.nextUrl.clone(); url.pathname = homeOf(s.role); url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

// Static files (tab icons, letterhead pictures, seal) load without signing in
export const config = { matcher: ['/((?!_next/|favicon\\.ico|icon\\.svg|apple-icon\\.png|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)'] };
