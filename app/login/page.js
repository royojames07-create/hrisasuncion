'use client';
import { useState, useEffect } from 'react';
import BrandMark from '@/components/BrandMark';
import { APP_NAME } from '@/lib/brand';

const UserIcon = () => (
  <svg className="login-field-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
);
const LockIcon = () => (
  <svg className="login-field-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
);

const ROLE_OPTIONS = [['records', 'Records in-charge'], ['payroll', 'Payroll in-charge'], ['performance', 'Performance Management in-charge'], ['admin', 'Administrator']];

function Field({ id, label, children }) {
  return (
    <div className="login-field-group">
      <label className="login-field-label" htmlFor={id}>{label} <span className="req">*</span></label>
      <div className="login-input-wrapper">{children}</div>
    </div>
  );
}

export default function Login() {
  const [mode, setMode] = useState('login'); // login | signup
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);
  const [su, setSu] = useState({ name: '', username: '', office: '', role: 'records', password: '', confirm: '' });

  useEffect(() => { try { setUsername(localStorage.getItem('hris_username') || ''); } catch {} }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try { localStorage.setItem('hris_username', username); } catch {}
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const d = await res.json().catch(() => ({}));
    if (res.ok) { window.location.href = d.home || '/'; return; }
    setError(d.error || 'Could not sign in.');
    setBusy(false);
  }

  async function signup(e) {
    e.preventDefault();
    setError(''); setNotice('');
    if (su.password !== su.confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    const res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(su) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(d.error || 'Could not create the account.'); return; }
    setUsername(su.username); setPassword('');
    setSu({ name: '', username: '', office: '', role: 'records', password: '', confirm: '' });
    setMode('login'); setNotice(d.message);
  }

  return (
    <div className="login-page-wrapper">
      <div className="login-card">
        <div className="login-card-left">
          <div className="login-header">
            <div className="login-brand-logo"><BrandMark size={38} /></div>
            <span className="login-brand-text">{APP_NAME}</span>
          </div>

          {mode === 'login' ? (
            <form className="login-form-wrapper" onSubmit={submit}>
              <h2 className="login-form-title">Login</h2>
              {notice && <div className="login-alert success">{notice}</div>}
              {error && <div className="login-alert error">{error}</div>}
              <Field id="username" label="Username">
                <input id="username" className="login-input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Your username" autoComplete="username" required autoFocus={!username} />
                <UserIcon />
              </Field>
              <Field id="pw" label="Password">
                <input id="pw" className="login-input" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" autoComplete="current-password" required autoFocus={!!username} />
                <LockIcon />
                <button type="button" className="login-show-pw-btn" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
              </Field>
              <button className="login-btn" disabled={busy}>{busy ? <span className="login-spinner" /> : 'Sign In'}</button>
              <div style={{ textAlign: 'center', marginTop: 14 }}>
                <button type="button" className="forgot-pw-link" onClick={() => setHelp(!help)}>Forgot your password?</button>
              </div>
              {help && <p className="login-hint">Ask the HRIS administrator to reset it. You can change it yourself after signing in.</p>}
            </form>
          ) : (
            <form className="login-form-wrapper" onSubmit={signup}>
              <h2 className="login-form-title">Create an account</h2>
              {error && <div className="login-alert error">{error}</div>}
              <Field id="su-name" label="Full name">
                <input id="su-name" className="login-input" value={su.name} onChange={(e) => setSu({ ...su, name: e.target.value })} placeholder="e.g. Maria D. Santos" autoComplete="name" required autoFocus />
                <UserIcon />
              </Field>
              <Field id="su-office" label="Office">
                <input id="su-office" className="login-input" value={su.office} onChange={(e) => setSu({ ...su, office: e.target.value })} placeholder="e.g. MHRMO" required />
              </Field>
              <Field id="su-role" label="Role">
                <select id="su-role" className="login-input" value={su.role} onChange={(e) => setSu({ ...su, role: e.target.value })}>{ROLE_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </Field>
              <Field id="su-user" label="Username">
                <input id="su-user" className="login-input" value={su.username} onChange={(e) => setSu({ ...su, username: e.target.value.toLowerCase().replace(/\s/g, '') })} placeholder="e.g. msantos" autoComplete="username" required />
              </Field>
              <Field id="su-pw" label="Password">
                <input id="su-pw" className="login-input" type={show ? 'text' : 'password'} value={su.password} onChange={(e) => setSu({ ...su, password: e.target.value })} placeholder="At least 8 characters, letters and numbers" autoComplete="new-password" required />
                <LockIcon />
                <button type="button" className="login-show-pw-btn" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
              </Field>
              <Field id="su-pw2" label="Repeat the password">
                <input id="su-pw2" className="login-input" type={show ? 'text' : 'password'} value={su.confirm} onChange={(e) => setSu({ ...su, confirm: e.target.value })} autoComplete="new-password" required />
                <LockIcon />
              </Field>
              <button className="login-btn" disabled={busy}>{busy ? <span className="login-spinner" /> : 'Request account'}</button>
              <p className="login-hint">The administrator approves your account and role before you can sign in.</p>
            </form>
          )}

          <div className="login-form-wrapper">
            <div className="login-divider">or</div>
            <div className="login-no-account">
              {mode === 'login'
                ? <p>No account yet? <button type="button" className="forgot-pw-link" onClick={() => { setMode('signup'); setError(''); setNotice(''); }}>Create an account</button></p>
                : <p>Already have an account? <button type="button" className="forgot-pw-link" onClick={() => { setMode('login'); setError(''); }}>Sign in</button></p>}
              <span className="login-chip"><img src="/seal.png" alt="" width={18} height={18} style={{ borderRadius: '50%', background: '#fff' }} /> HRMO · LGU-Asuncion</span>
            </div>
          </div>
        </div>

        <div className="login-card-right" aria-hidden="true">
          <div className="right-bg-shape" />
          <div className="right-bg-watermark" />
          <div className="right-main-image"><BrandMark size={222} /></div>
        </div>
      </div>
    </div>
  );
}
