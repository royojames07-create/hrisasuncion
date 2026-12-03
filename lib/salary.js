// Salaries and rates: monthly salary by SG/step (salary schedule tranches) for plantilla statuses,
// daily rate for JO/COS, monthly rate for Honorarium.
import { money, num, isJoCos } from './hr';

export const SALARIED = ['REGULAR - PERMANENT', 'CASUAL', 'TEMPORARY', 'ELECTIVE', 'COTERMINOUS'];
export const payKind = (e) => (SALARIED.includes(e.employmentStatus) ? 'monthly' : isJoCos(e) ? 'daily' : e.employmentStatus === 'HONORARIUM' ? 'honorarium' : '');
export const PAY_LABEL = { monthly: 'Monthly salary (SG/step)', daily: 'Daily rate (JO/COS)', honorarium: 'Monthly rate (Honorarium)' };

const clean = (v) => String(v ?? '').replace(/[₱,\s]/g, '');
export const amt = (v) => { const s = clean(v); return /^\d+(\.\d+)?$/.test(s) ? String(Number(s)) : ''; };
export const monthlyOf = (e) => (num(e.actualSalary) ? Math.round((num(e.actualSalary) / 12) * 100) / 100 : 0);

// The current pay of an employee, as the editable values of the rates table
export function payOf(e) {
  const k = payKind(e);
  if (k === 'monthly') return { sg: String(e.sg || ''), step: String(e.step || ''), monthly: monthlyOf(e) ? String(monthlyOf(e)) : '' };
  if (k === 'daily') return { daily: amt(e.dailyRate) };
  if (k === 'honorarium') return { honorarium: amt(e.monthlyRate) };
  return {};
}

// Employee fields from edited pay values (monthly salary is kept as the actual annual salary)
export function fieldsFromPay(e, p, schedule) {
  const k = payKind(e);
  if (k === 'monthly') {
    const out = { sg: p.sg, step: p.step };
    if (p.monthly !== undefined && amt(p.monthly)) out.actualSalary = String(Math.round(num(p.monthly) * 12 * 100) / 100);
    const auth = schedule && rateFor(schedule, p.sg, 1);
    if (auth) out.authSalary = String(Math.round(auth * 12 * 100) / 100);
    return out;
  }
  if (k === 'daily') return { dailyRate: amt(p.daily) };
  if (k === 'honorarium') return { monthlyRate: amt(p.honorarium) };
  return {};
}

export const salaryText = (e) => {
  const k = payKind(e);
  if (k === 'daily') return e.dailyRate ? `${money(e.dailyRate)}/day` : '';
  if (k === 'honorarium') return e.monthlyRate ? `${money(e.monthlyRate)}/m` : '';
  return monthlyOf(e) ? `${money(monthlyOf(e))}/m` : '';
};

// Salary schedule: { name, effective, rates: { '1': [step1 … step8], … } } (monthly amounts)
export function rateFor(schedule, sg, step) {
  const row = schedule && schedule.rates && schedule.rates[String(parseInt(sg, 10))];
  const v = row && row[(parseInt(step, 10) || 1) - 1];
  return v ? num(v) : 0;
}

// Reads a salary schedule from a sheet: one row per salary grade, steps 1–8 across (headers optional)
export function parseSchedule(grid) {
  const rates = {};
  for (const r of grid) {
    const cells = r.map((c) => String(c ?? '').trim());
    const sgCell = cells.findIndex((c) => /^(SG\s*)?\d{1,2}$/i.test(c));
    if (sgCell < 0) continue;
    const sg = parseInt(cells[sgCell].replace(/\D/g, ''), 10);
    const steps = cells.slice(sgCell + 1).map((c) => clean(c)).filter((c) => /^\d+(\.\d+)?$/.test(c)).slice(0, 8).map(Number);
    if (sg >= 1 && sg <= 33 && steps.length >= 1 && steps[0] >= 1000) rates[String(sg)] = steps;
  }
  return rates;
}
