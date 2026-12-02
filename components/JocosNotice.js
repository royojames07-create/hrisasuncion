'use client';
import { useState } from 'react';
import { useHR, invalidate } from '@/lib/client';
import { attempt, toast } from '@/components/ui';

// Shown while employees still carry the former combined "JOB ORDER/CONTRACT OF SERVICE" status
export default function JocosNotice() {
  const { employees } = useHR();
  const [busy, setBusy] = useState(false);
  const n = employees.filter((e) => e.employmentStatus === 'JOB ORDER/CONTRACT OF SERVICE').length;
  if (!n) return null;
  async function run() {
    if (!confirm(`Tag all ${n} employees under “JOB ORDER/CONTRACT OF SERVICE” as CONTRACT OF SERVICE (COS)? Each change is recorded in the Change Log. Job Order employees can then be changed one by one on the Encoding page.`)) return;
    setBusy(true);
    const r = await attempt(async () => {
      const res = await fetch('/api/migrate/jocos', { method: 'POST' });
      if (!res.ok) throw new Error('The update did not go through. Please try again.');
      return res.json();
    });
    if (r) { await invalidate('employees'); await invalidate('changelog').catch(() => {}); toast(`${r.updated} employee(s) tagged as Contract of Service (COS).`); }
    setBusy(false);
  }
  return (
    <div className="note warn noprint" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ flex: 1, minWidth: 240 }}>Job Order and Contract of Service are now separate employment statuses. <b>{n}</b> employee(s) are still under the former “JOB ORDER/CONTRACT OF SERVICE”.</span>
      <button className="primary" disabled={busy} onClick={run}>{busy ? 'Updating…' : `Tag all ${n} as COS`}</button>
    </div>
  );
}
