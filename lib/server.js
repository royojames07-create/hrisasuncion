import 'server-only';
import { cookies } from 'next/headers';
import { USER_COOKIE, COOKIE, BOOTSTRAP_USER, readSession } from './auth';
import * as store from './store';

export const COLLECTIONS = ['employees', 'plantilla', 'ipcr', 'trainings', 'service', 'photos', 'settings', 'changelog', 'salaryschedules', 'payroll', 'payrollperiods', 'payrollemps', 'srp'];

export function currentUser() {
  try { return decodeURIComponent(cookies().get(USER_COOKIE)?.value || '') || 'HRMO staff'; } catch { return 'HRMO staff'; }
}

// The signed-in account, checked against the user list so a disabled account stops working at once
export async function activeSession() {
  const s = await readSession(cookies().get(COOKIE)?.value);
  if (!s) return null;
  if (s.id === BOOTSTRAP_USER) return s;
  const u = await store.get('users', s.id);
  return u && u.status === 'active' && u.role === s.role ? s : null;
}

export function newId(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function stamp() {
  return new Date().toLocaleString('en-US', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export async function log(action, where, subject, oldValue, newValue) {
  const id = new Date().toISOString() + '-' + Math.random().toString(36).slice(2, 6);
  await store.put('changelog', id, {
    at: stamp(), user: currentUser(), action, where, subject: subject || '',
    oldValue: oldValue == null ? '' : String(oldValue).slice(0, 4000),
    newValue: newValue == null ? '' : String(newValue).slice(0, 4000),
  });
}

const LABEL = { employees: 'Employee Records', plantilla: 'Plantilla Items', ipcr: 'IPCR Ratings', trainings: 'Trainings', service: 'Service History', photos: 'Photos', settings: 'Settings' };

export function subjectOf(collection, d) {
  if (!d) return '';
  if (collection === 'employees') return d.name || '';
  if (collection === 'plantilla') return `${d.type || ''} item ${d.itemOld || d.itemNew || ''} – ${d.position || ''}`;
  return d.employee || d.name || '';
}

export function diff(oldD = {}, newD = {}) {
  const keys = new Set([...Object.keys(oldD), ...Object.keys(newD)]);
  const out = [];
  for (const k of keys) {
    if (k === 'id' || k === 'updatedAt') continue;
    const a = oldD[k] ?? '', b = newD[k] ?? '';
    if (String(a) !== String(b)) out.push(`${k}: "${a}" → "${b}"`);
  }
  return out.join('; ');
}

export async function logChange(collection, before, after) {
  if (collection === 'changelog') return;
  const where = LABEL[collection] || collection;
  if (!before) return log('Added', where, subjectOf(collection, after), '', collection === 'photos' ? 'photo uploaded' : diff({}, after).slice(0, 1500));
  if (!after) return log('Deleted', where, subjectOf(collection, before), collection === 'photos' ? 'photo' : diff(before, {}).slice(0, 1500), '');
  const d = collection === 'photos' ? 'photo replaced' : diff(before, after);
  if (d) return log('Corrected', where, subjectOf(collection, after), '', d);
}

// Several change-log lines written in one database call
export async function logMany(entries) {
  const at = stamp(), user = currentUser(), base = new Date().toISOString();
  const items = entries.map((e, i) => ({
    id: `${base}-${String(i).padStart(4, '0')}-${Math.random().toString(36).slice(2, 5)}`,
    at, user, action: e.action, where: e.where, subject: e.subject || '',
    oldValue: e.oldValue == null ? '' : String(e.oldValue).slice(0, 4000), newValue: e.newValue == null ? '' : String(e.newValue).slice(0, 4000),
  }));
  if (items.length) await store.bulk('changelog', items, false);
}
