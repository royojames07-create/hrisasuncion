// Sessions: the cookie holds the signed-in user (id, name, role, expiry) with an HMAC that only this server
// can produce. Works in the middleware (edge) and in the API routes.
export const COOKIE = 'hris_session';
export const USER_COOKIE = 'hris_user';
export const SESSION_HOURS = 12;
export const BOOTSTRAP_USER = 'admin'; // signs in with APP_PASSWORD, for the first set-up and emergencies

export function appPassword() {
  if (process.env.APP_PASSWORD) return process.env.APP_PASSWORD;
  return process.env.NODE_ENV === 'production' ? '' : 'hrmo';
}

const enc = new TextEncoder();
const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

async function hmac(text) {
  const secret = (process.env.SESSION_SECRET || 'lgu-asuncion-hris') + '|' + appPassword();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('hris-session-v2|' + text));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function makeSession({ id, name, role }) {
  const payload = b64u(JSON.stringify({ u: id, n: name, r: role, x: Date.now() + SESSION_HOURS * 3600e3 }));
  return payload + '.' + (await hmac(payload));
}

// -> { id, name, role } or null
export async function readSession(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const [payload, sig] = token.split('.');
  if (!sig || sig !== (await hmac(payload))) return null;
  try {
    const d = JSON.parse(unb64u(payload));
    if (!d.x || d.x < Date.now()) return null;
    return { id: d.u, name: d.n, role: d.r };
  } catch { return null; }
}

export const cookieOptions = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: SESSION_HOURS * 3600 });
