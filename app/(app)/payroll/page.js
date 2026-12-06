'use client';
// Payroll: the payroll app runs in its own frame (its own layout and print formats) and reads the HRIS
// employees, offices and settings handed over here; its data is kept in the HRIS database.
import { useEffect, useState } from 'react';
import { useHR } from '@/lib/client';
import { Loading } from '@/components/ui';

export default function Payroll() {
  const { employees, settings, loading, error } = useHR();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (loading || error) return;
    window.__HRIS__ = { employees, settings };
    setReady(true);
  }, [employees, settings, loading, error]);
  if (!ready) return <Loading error={error} />;
  return (
    <iframe title="Payroll" src="/payroll/index.html" style={{ display: 'block', width: '100%', height: 'calc(100vh - 32px)', border: '1px solid var(--line)', borderRadius: 12, background: '#fff' }} />
  );
}
