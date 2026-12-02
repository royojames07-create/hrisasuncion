// Shared-password session. The cookie holds an HMAC that only this server can produce.
export const COOKIE = 'hris_session';
export const USER_COOKIE = 'hris_user';

export function appPassword() {
  if (process.env.APP_PASSWORD) return process.env.APP_PASSWORD;
  return process.env.NODE_ENV === 'production' ? '' : 'hrmo';
}

export async function sessionToken() {
  const secret = (process.env.SESSION_SECRET || 'lgu-asuncion-hris') + '|' + appPassword();
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('hris-session-v1'));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
