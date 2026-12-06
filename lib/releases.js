'use client';
import { useState } from 'react';

// Released documents: each print or download is recorded and given the next control number. Printing the
// same document again (same key) keeps its number.
export function useRelease(key) {
  const [rel, setRel] = useState(null);
  const controlNo = rel && rel.key === key ? rel.controlNo : '';
  async function release(body) {
    if (controlNo) return controlNo;
    const r = await fetch('/api/releases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not record the release.');
    setRel({ key, controlNo: d.controlNo });
    return d.controlNo;
  }
  return { controlNo, release };
}
