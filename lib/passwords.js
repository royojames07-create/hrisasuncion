import 'server-only';
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto';

export function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(String(pw), salt, 64).toString('hex')}`;
}
export function checkPassword(pw, stored) {
  const [kind, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = scryptSync(String(pw), salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const passwordProblem = (pw) => (String(pw || '').length < 8 ? 'Use a password of at least 8 characters.' : !/[A-Za-z]/.test(pw) || !/\d/.test(pw) ? 'Use both letters and numbers in the password.' : '');
export const cleanUsername = (u) => String(u || '').trim().toLowerCase();
export const publicUser = ({ password, ...u }) => u;
