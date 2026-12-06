// User roles and what each may open and change. Used by the middleware (pages and API), the API routes and
// the menu, so the rules live in one place.
export const ROLES = {
  admin: 'Administrator',
  records: 'Records in-charge',
  payroll: 'Payroll in-charge',
  performance: 'Performance Management in-charge',
};
export const SIGNUP_ROLES = ['records', 'payroll', 'performance', 'admin'];

const PERF_PAGES = ['/ipcr', '/trainings'];
const PAYROLL_PAGES = ['/payroll'];
const ADMIN_PAGES = ['/users'];

// Pages: admin everything; payroll only Payroll; performance only IPCR and Trainings;
// records every records-management page (not Payroll, IPCR, Trainings or user accounts).
export function canOpen(role, path) {
  if (role === 'admin') return true;
  const under = (list) => list.some((p) => path === p || path.startsWith(p + '/'));
  if (path === '/account') return true;
  if (role === 'payroll') return under(PAYROLL_PAGES);
  if (role === 'performance') return under(PERF_PAGES);
  if (role === 'records') return !under(PAYROLL_PAGES) && !under(PERF_PAGES) && !under(ADMIN_PAGES);
  return false;
}
export const homeOf = (role) => (role === 'payroll' ? '/payroll' : role === 'performance' ? '/ipcr' : '/');

const isPayroll = (c) => c.startsWith('payroll');
// Data: what each role may read and change through the API
export function canRead(role, c) {
  if (role === 'admin') return true;
  if (role === 'records') return !isPayroll(c);
  if (role === 'payroll') return isPayroll(c) || ['employees', 'settings', 'salaryschedules'].includes(c);
  if (role === 'performance') return ['employees', 'settings', 'ipcr', 'trainings', 'photos'].includes(c);
  return false;
}
export function canWrite(role, c) {
  if (role === 'admin') return true;
  if (role === 'records') return !isPayroll(c) && !['ipcr', 'trainings'].includes(c);
  if (role === 'payroll') return isPayroll(c);
  if (role === 'performance') return ['ipcr', 'trainings'].includes(c);
  return false;
}
