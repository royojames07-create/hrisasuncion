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
const InfoIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
);

export default function Login() {
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => { try { setName(localStorage.getItem('hris_name') || ''); } catch {} }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { localStorage.setItem('hris_name', name); } catch {}
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, name }) });
    if (res.ok) { window.location.href = '/'; return; }
    const d = await res.json().catch(() => ({}));
    setError(d.error || 'Could not sign in.');
    setBusy(false);
  }

  return (
    <div className="login-page-wrapper">
      <div className="login-card">
        <div className="login-card-left">
          <div className="login-header">
            <div className="login-brand-logo"><BrandMark size={34} /></div>
            <span className="login-brand-text">{APP_NAME}</span>
          </div>

          <form className="login-form-wrapper" onSubmit={submit}>
            <h2 className="login-form-title">Login</h2>
            {error && <div className="login-alert error">{error}</div>}
            <div className="login-field-group">
              <label className="login-field-label" htmlFor="name">Your Name <span className="req">*</span></label>
              <div className="login-input-wrapper">
                <input id="name" className="login-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maria Santos" autoComplete="name" required />
                <UserIcon />
              </div>
            </div>
            <div className="login-field-group">
              <label className="login-field-label" htmlFor="pw">Office Password <span className="req">*</span></label>
              <div className="login-input-wrapper">
                <input id="pw" className="login-input" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter the HRMO password" autoComplete="current-password" required autoFocus />
                <LockIcon />
                <button type="button" className="login-show-pw-btn" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
              </div>
            </div>
            <button className="login-btn" disabled={busy}>{busy ? <span className="login-spinner" /> : 'Sign In'}</button>
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button type="button" className="forgot-pw-link" onClick={() => setHelp(!help)}>Forgot the password?</button>
            </div>
            {help && <p className="login-hint">The password is shared by the HRMO staff. Ask the HRMO head or the system administrator; it is set in Vercel as APP_PASSWORD.</p>}
          </form>

          <div className="login-form-wrapper">
            <div className="login-divider">or</div>
            <div className="login-no-account">
              <p>Your name is recorded with every change you make.</p>
              <span className="login-chip"><InfoIcon /> HRMO · LGU-Asuncion</span>
            </div>
          </div>
        </div>

        <div className="login-card-right" aria-hidden="true">
          <div className="right-bg-shape" />
          <div className="right-bg-watermark" />
          <div className="right-main-image"><BrandMark size={150} /></div>
        </div>
      </div>
    </div>
  );
}
