'use client';
import { useState } from 'react';
import { Modal, toast } from './ui';

export default function ChangePassword({ onClose }) {
  const [f, setF] = useState({ current: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  async function save() {
    if (f.password !== f.confirm) { setErr('The new passwords do not match.'); return; }
    const r = await fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(d.error || 'Could not change the password.'); return; }
    toast('Password changed.'); onClose();
  }
  return (
    <Modal title="Change my password" onClose={onClose}>
      {err && <div className="note warn">{err}</div>}
      <div className="fields">
        <label className="f" style={{ gridColumn: '1 / -1' }}><span>Current password</span><input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" /></label>
        <label className="f"><span>New password</span><input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></label>
        <label className="f"><span>Repeat the new password</span><input type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" /></label>
      </div>
      <p className="small muted">At least 8 characters, with letters and numbers.</p>
      <div className="row"><button className="primary" onClick={save}>Save</button><button onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
