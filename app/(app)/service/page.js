'use client';
import RecordsPage from '@/components/RecordsPage';
import { EMPLOYMENT_STATUSES } from '@/lib/fields';
import * as hr from '@/lib/hr';

const FIELDS = [
  { key: 'from', label: 'From', type: 'date', required: true },
  { key: 'to', label: 'To (blank = Present)', type: 'date' },
  { key: 'designation', label: 'Designation (position)', required: true, wide: true },
  { key: 'status', label: 'Status', type: 'select', options: EMPLOYMENT_STATUSES },
  { key: 'salary', label: 'Salary (annual)' },
  { key: 'station', label: 'Station / place of assignment', wide: true },
  { key: 'branch', label: 'Branch', hint: 'e.g. LGU, National' },
  { key: 'lwop', label: 'Leave without pay' },
  { key: 'sepDate', label: 'Separation date', type: 'date' },
  { key: 'sepCause', label: 'Separation cause' },
  { key: 'remarks', label: 'Remarks', wide: true },
];

const sortRows = (r) => [...r].sort((a, b) => String(a.emp?.name || a.employee).localeCompare(String(b.emp?.name || b.employee)) || String(a.from).localeCompare(String(b.from)));

export default function Service() {
  return (
    <RecordsPage collection="service" title="Service History"
      sub="One row per appointment, promotion, salary change, transfer or separation. The Certificates page prints the Service Record from these rows."
      fields={FIELDS} sortRows={sortRows} defaults={() => ({ branch: 'LGU' })}
      columns={[
        { key: 'from', label: 'From', render: (r) => hr.fmtDate(r.from) },
        { key: 'to', label: 'To', render: (r) => hr.fmtDate(r.to) || 'Present' },
        { key: 'designation', label: 'Designation' },
        { key: 'status', label: 'Status' },
        { key: 'salary', label: 'Salary', num: true, sort: (r) => hr.num(r.salary), render: (r) => hr.money(r.salary) },
        { key: 'station', label: 'Station' },
        { key: 'sepCause', label: 'Separation' },
      ]} />
  );
}
