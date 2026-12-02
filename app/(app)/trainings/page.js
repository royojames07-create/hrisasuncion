'use client';
import { useState } from 'react';
import RecordsPage from '@/components/RecordsPage';
import TrainingUpload from '@/components/TrainingUpload';
import { TRAINING_TYPES } from '@/lib/fields';
import * as hr from '@/lib/hr';

const FIELDS = [
  { key: 'title', label: 'Title of training / L&D intervention', required: true, wide: true },
  { key: 'from', label: 'From', type: 'date', required: true },
  { key: 'to', label: 'To', type: 'date' },
  { key: 'hours', label: 'No. of hours', type: 'number' },
  { key: 'ldType', label: 'Type of L&D', type: 'select', options: TRAINING_TYPES },
  { key: 'sponsor', label: 'Conducted / sponsored by', wide: true },
  { key: 'remarks', label: 'Remarks', wide: true },
];

const sortRows = (r) => [...r].sort((a, b) => String(b.from).localeCompare(String(a.from)) || String(a.employee).localeCompare(String(b.employee)));

export default function Trainings() {
  const [up, setUp] = useState(false);
  return (
    <>
      <RecordsPage collection="trainings" title="Trainings" exportName="Learning and Development"
        sub="Learning and development: one row per training, seminar or workshop attended. Totals per employee show on Employee Search."
        fields={FIELDS} sortRows={sortRows}
        toolbar={<button onClick={() => setUp(true)}>Upload .xlsx / .csv</button>}
        columns={[
          { key: 'title', label: 'Title' },
          { key: 'from', label: 'From', render: (r) => hr.fmtDate(r.from) },
          { key: 'to', label: 'To', render: (r) => hr.fmtDate(r.to) },
          { key: 'hours', label: 'Hours', num: true, sort: (r) => hr.num(r.hours) },
          { key: 'ldType', label: 'Type' },
          { key: 'sponsor', label: 'Conducted by' },
        ]} />
      {up && <TrainingUpload onClose={() => setUp(false)} />}
    </>
  );
}
