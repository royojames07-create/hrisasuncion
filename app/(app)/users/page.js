'use client';
// User accounts (administrators only): approve account requests, set roles, disable accounts, reset passwords.
import { useEffect, useState } from 'react';
import { PageHead, Loading, Modal, toast } from '@/components/ui';
import { ROLES } from '@/lib/roles';

const ACCESS = {
  admin: 'Everything, including user accounts.',
  records: 'Records management: employees, plantilla, IGHR, certificates, reports, service records, salaries, alerts, settings and imports. Not Payroll, IPCR or Trainings.',
  payroll: 'Payroll only.',
  performance: 'IPCR Ratings and Trainings only.',
};
const STATUS = { pending: ['warn', 'Waiting for approval'], active: ['ok', 'Active'], disabled: ['bad', 'Disabled'], rejected: ['bad', 'Rejected'] };
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function Users() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [reset, setReset] = useState(null);
  const [roleOf, setRoleOf] = useState({});

  const load = () => fetch('/api/users').then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setList(d); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function act(u, action, extra = {}) {
    if (action === 'delete' && !confirm(`Delete the account of ${u.name} (${u.username})? This cannot be undone.`)) return;
    if (action === 'disable' && !confirm(`Disable ${u.name}'s account? They will be signed out of the system.`)) return;
    const r = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u.username || u.id, action, ...extra }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast(d.error || 'Could not save.', true); return false; }
    toast('Saved.'); load(); return true;
  }

  if (!list) return <Loading error={err} />;
  const pending = list.filter((u) => u.status === 'pending');
  const others = list.filter((u) => u.status !== 'pending');
  return (
    <>
      <PageHead title="User Accounts" sub="People ask for an account on the sign-in page, choosing their role and their own password. They can sign in only after an administrator approves the request." />
      <div className="card">
        <h2>Requests waiting for approval ({pending.length})</h2>
        {pending.length === 0 ? <p className="muted">No requests waiting.</p> : (
          <div className="tablewrap"><table>
            <thead><tr><th>Name</th><th>Username</th><th>Office</th><th>Requested</th><th style={{ width: 260 }}>Role to give</th><th></th></tr></thead>
            <tbody>{pending.map((u) => (
              <tr key={u.id}>
                <td><b>{u.name}</b></td><td>{u.username}</td><td>{u.office || '—'}</td><td className="small">{when(u.requestedAt)}</td>
                <td><select value={roleOf[u.id] || u.role} onChange={(e) => setRoleOf({ ...roleOf, [u.id]: e.target.value })}>{Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <div className="small muted">{ACCESS[roleOf[u.id] || u.role]}{(roleOf[u.id] || u.role) !== u.role ? ` (asked for ${ROLES[u.role]})` : ''}</div></td>
                <td className="nowrap"><button className="sm primary" onClick={() => act(u, 'approve', { role: roleOf[u.id] || u.role })}>Approve</button> <button className="sm danger" onClick={() => act(u, 'reject')}>Reject</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <div className="card">
        <h2>Accounts ({others.length})</h2>
        <div className="tablewrap"><table>
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Approved</th><th></th></tr></thead>
          <tbody>
            {others.length === 0 && <tr><td colSpan={6} className="muted">No accounts yet.</td></tr>}
            {others.map((u) => (
              <tr key={u.id}>
                <td><b>{u.name}</b><div className="small muted">{u.office}</div></td><td>{u.username}</td>
                <td><select value={u.role} onChange={(e) => act(u, 'role', { role: e.target.value })} disabled={u.status === 'rejected'}>{Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
                <td><span className={'pill ' + STATUS[u.status][0]}>{STATUS[u.status][1]}</span></td>
                <td className="small">{u.approvedBy ? `${u.approvedBy}, ${when(u.approvedAt)}` : '—'}</td>
                <td className="nowrap">
                  {u.status === 'active' && <button className="sm" onClick={() => act(u, 'disable')}>Disable</button>}
                  {(u.status === 'disabled' || u.status === 'rejected') && <button className="sm" onClick={() => act(u, u.status === 'rejected' ? 'approve' : 'enable')}>{u.status === 'rejected' ? 'Approve' : 'Enable'}</button>}
                  {' '}<button className="sm" onClick={() => setReset({ u, password: '' })}>Reset password</button>
                  {' '}<button className="sm danger" onClick={() => act(u, 'delete')}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <h2>What each role can open</h2>
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{Object.entries(ROLES).map(([k, l]) => <li key={k}><b>{l}:</b> {ACCESS[k]}</li>)}</ul>
        <p className="small muted">The built-in <b>admin</b> sign-in (username <code>admin</code>, password = APP_PASSWORD in Vercel) is for the first set-up and emergencies. Once your own administrator account is approved, change APP_PASSWORD in Vercel to a long secret only you know.</p>
      </div>
      {reset && (
        <Modal title={`Reset the password of ${reset.u.name}`} onClose={() => setReset(null)}>
          <label className="f"><span>New password (tell it to the user; they can change it after signing in)</span><input value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} /></label>
          <p className="small muted">At least 8 characters, with letters and numbers.</p>
          <div className="row"><button className="primary" onClick={async () => { if (await act(reset.u, 'reset', { password: reset.password })) setReset(null); }}>Reset password</button><button onClick={() => setReset(null)}>Cancel</button></div>
        </Modal>
      )}
    </>
  );
}
