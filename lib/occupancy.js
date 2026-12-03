// Plantilla occupancy: which employee holds which item, vacancies, and the history of each position.
// An item is assignable only when it has been declared vacant (incumbent written as VACANT, no occupant).
import { addDays, fmtDate, isActive } from './hr';

// Employment statuses that must hold a plantilla item, and the type of item they hold
export const PLANTILLA_TYPE = { 'REGULAR - PERMANENT': 'Permanent', TEMPORARY: 'Permanent', COTERMINOUS: 'Permanent', CASUAL: 'Casual' };
export const needsItem = (status) => !!PLANTILLA_TYPE[status];

export const occupantOf = (it) => it.occupantId || it.linkedEmpId || '';
export const isDeclaredVacant = (it) => it.type !== 'Unfunded' && !occupantOf(it) && (!String(it.incumbent || '').trim() || /^VACANT/i.test(String(it.incumbent).trim()));
export const itemNo = (it) => it.itemNew || it.itemOld || '';
export const itemLabel = (it) => `${it.position || '(no title)'} · Item ${itemNo(it) || '—'}${it.office ? ` · ${it.office}` : ''}`;

export function vacantItems(items, type) {
  return items.filter((it) => isDeclaredVacant(it) && (!type || it.type === type))
    .sort((a, b) => String(a.position).localeCompare(String(b.position)) || String(itemNo(a)).localeCompare(String(itemNo(b)), undefined, { numeric: true }));
}

// The item an employee holds: from the matched plantilla (link or name match)
export function itemOfEmployee(matched, empId) {
  return matched.find((r) => r.empId === empId && r.effectiveStatus !== 'Vacant') || null;
}

// Employee fields filled from the item they are appointed to
export function fieldsFromItem(it) {
  const sg = it.sg26 || it.sg27 || '';
  const rate = it.rate26 || it.rate27 || '';
  return { position: it.position || '', itemNo: itemNo(it), ...(sg ? { sg: String(sg) } : {}), ...(it.office ? { office: it.office } : {}), ...(rate ? { authSalary: String(rate) } : {}) };
}

const strip = (it) => { const { empId, empName, empPosition, empStatus, empEmpStatus, match, checks, doneChecks, effectiveStatus, ...data } = it; return data; };

// End the current occupant's period on `date` and declare the item vacant
export function vacateItem(item, { date, reason, emp }) {
  const data = strip(item);
  const history = [...(data.history || [])];
  const occId = occupantOf(data) || (emp && emp.id) || '';
  const open = history.find((h) => !h.to && (!occId || h.empId === occId));
  if (open) { open.to = date; open.reason = reason; }
  else if (occId || String(data.incumbent || '').trim()) {
    history.push({ empId: occId, name: (emp && emp.name) || data.incumbent || '', from: emp ? (emp.doePerm || emp.lastPromotion || emp.doe || '') : '', to: date, reason });
  }
  return { ...data, history, occupantId: '', linkedEmpId: '', incumbent: 'VACANT', vacantSince: date, vacancyReason: reason, reviewedChecks: [] };
}

// Put an employee into a declared-vacant item from `date`
export function occupyItem(item, { emp, date, reason }) {
  const data = strip(item);
  const history = [...(data.history || [])];
  if (data.vacantSince && !history.some((h) => h.vacant && h.from === data.vacantSince)) history.push({ vacant: true, from: data.vacantSince, to: addDays(date, -1), reason: data.vacancyReason || '' });
  history.push({ empId: emp.id, name: emp.name, from: date, to: '', reason: reason || 'Appointment' });
  return { ...data, history, occupantId: emp.id, linkedEmpId: '', incumbent: emp.name, vacantSince: '', vacancyReason: '', reviewedChecks: [] };
}

// An unfunded item that has been funded becomes a declared vacancy of the chosen type
export function fundItem(item, { date, type, reference }) {
  const data = strip(item);
  const reason = `Funded${reference ? ` (${reference})` : ''}`;
  const history = [...(data.history || []), { funded: true, from: date, to: '', reason }];
  return { ...data, history, type: type || 'Permanent', fileStatus: 'Vacant', occupantId: '', linkedEmpId: '', incumbent: 'VACANT', vacantSince: date, vacancyReason: reason, fundedOn: date, fundingReference: reference || '', reviewedChecks: [] };
}

// The incumbent was put on this item by mistake (e.g. a COS employee listed on a casual item before any
// appointment): the item goes back to vacant with no trace of that person in its history.
export function clearWrongIncumbent(item, empId) {
  const data = strip(item);
  const history = (data.history || []).filter((h) => !(empId && h.empId === empId)).map((h) => ({ ...h }));
  const last = history[history.length - 1];
  if (last && last.vacant) last.to = ''; // the vacancy before the mistaken entry continues
  const since = last && (last.vacant || last.funded) ? last.from : '';
  return { ...data, history, occupantId: '', linkedEmpId: '', incumbent: 'VACANT', vacantSince: since, vacancyReason: since ? last.reason || '' : '', reviewedChecks: [] };
}

// Items whose listed incumbent is an employee whose status does not belong on that kind of item
// (e.g. still Contract of Service on a casual item)
export const wrongIncumbents = (matched) => matched.filter((r) => r.empId && r.type !== 'Unfunded' && r.empEmpStatus === 'Active' && r.effectiveStatus !== 'Vacant' && PLANTILLA_TYPE[r.empStatus] !== r.type && r.empStatus !== 'ELECTIVE');

// Permanent and casual employees take their position title (and item number) from the plantilla item they hold,
// so reports use the same titles everywhere. Lists the records that differ from their item.
const normTitle = (v) => String(v || '').replace(/\s+/g, ' ').trim().toUpperCase();
export function titleMismatches(matched, employees) {
  const byId = new Map(employees.map((e) => [e.id, e]));
  const out = [];
  for (const r of matched) {
    const emp = r.empId && byId.get(r.empId);
    if (!emp || r.effectiveStatus !== 'Filled' || !isActive(emp) || PLANTILLA_TYPE[emp.employmentStatus] !== r.type) continue;
    const fields = {};
    if (r.position && normTitle(r.position) !== normTitle(emp.position)) fields.position = String(r.position).replace(/\s+/g, ' ').trim();
    const no = itemNo(r);
    if (no && normTitle(no) !== normTitle(emp.itemNo)) fields.itemNo = no;
    if (Object.keys(fields).length) out.push({ emp, item: r, fields });
  }
  return out;
}

// History lines for display: past occupants, vacancies, and the current occupant
export function positionHistory(item, matchedRow) {
  const rows = (item.history || []).map((h) => ({ ...h }));
  const occ = matchedRow && matchedRow.empId;
  if (occ && !rows.some((h) => h.empId === occ && !h.to)) rows.push({ empId: occ, name: matchedRow.empName, from: '', to: '', reason: 'Current incumbent (from the plantilla file)', inferred: true });
  if (isDeclaredVacant(item) && item.vacantSince && !rows.some((h) => h.vacant && h.from === item.vacantSince)) rows.push({ vacant: true, from: item.vacantSince, to: '', reason: item.vacancyReason || '' });
  return rows;
}

export const historyText = (h) => (h.funded ? `Funded on ${fmtDate(h.from) || '?'}` : h.vacant ? `Vacant from ${fmtDate(h.from) || '?'}${h.to ? ` to ${fmtDate(h.to)}` : ''}` : `${h.name}: ${fmtDate(h.from) || '?'} – ${h.to ? fmtDate(h.to) : 'Present'}`);

// Items whose occupant has separated but which have not been declared vacant yet
export const awaitingDeclaration = (matched) => matched.filter((r) => r.empId && r.effectiveStatus === 'Vacant' && r.type !== 'Unfunded');
export { isActive };
