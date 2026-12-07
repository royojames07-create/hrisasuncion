'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect, createContext, useContext } from 'react';
import {
  LayoutDashboard, Search, UserPlus, Users, BellRing, ShieldCheck, ClipboardList, Landmark,
  FileBadge, FileBarChart, Award, GraduationCap, History, ImagePlus, ScrollText, Settings,
  LogOut, ChevronLeft, ChevronRight, Menu, Wallet, Banknote, UserCog, KeyRound, FileCheck2, ListOrdered } from 'lucide-react';
import { Toaster } from './ui';
import BrandMark from './BrandMark';
import { APP_NAME } from '@/lib/brand';
import { prefetchCommon } from '@/lib/client';
import { canOpen, canRead, ROLES } from '@/lib/roles';
import ChangePassword from './ChangePassword';

const NAV = [
  ['Records', [
    ['/', 'Dashboard', LayoutDashboard],
    ['/search', 'Employee Search', Search],
    ['/encode', 'Encoding', UserPlus],
    ['/master', 'Master List', Users],
    ['/alerts', 'Alerts', BellRing],
    ['/checks', 'Data Check', ShieldCheck],
  ]],
  ['Plantilla & CSC', [
    ['/plantilla', 'Plantilla Items', ClipboardList],
    ['/srp', 'Ranking of Positions', ListOrdered],
    ['/ighr', 'IGHR (CSC)', Landmark],
  ]],
  ['Documents', [
    ['/certificates', 'Certificates', FileBadge],
    ['/reports', 'Report Builder', FileBarChart],
    ['/releases', 'Released Documents', FileCheck2],
  ]],
  ['Performance & L&D', [
    ['/ipcr', 'IPCR Ratings', Award],
    ['/trainings', 'Trainings', GraduationCap],
    ['/service', 'Service History', History],
  ]],
  ['Salaries & Payroll', [
    ['/salary', 'Salaries & Rates', Wallet],
    ['/payroll', 'Payroll', Banknote],
  ]],
  ['System', [
    ['/photos', 'Photo Import', ImagePlus],
    ['/changelog', 'Change Log', ScrollText],
    ['/settings', 'Settings & Import', Settings],
    ['/users', 'User Accounts', UserCog],
  ]],
];

const UserContext = createContext('HRMO staff');
export const useUser = () => useContext(UserContext);
const RoleContext = createContext('records');
export const useRole = () => useContext(RoleContext);

function initials(name) {
  return String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'HR';
}

export default function Shell({ user, role = 'records', account = '', children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { try { setMini(localStorage.getItem('hris_nav_mini') === '1'); } catch {} }, []);
  useEffect(() => { prefetchCommon((c) => canRead(role, c)); }, [role]);
  const [pending, setPending] = useState(0);
  const [pwOpen, setPwOpen] = useState(false);
  useEffect(() => { if (role === 'admin') fetch('/api/users').then((r) => (r.ok ? r.json() : [])).then((l) => setPending(l.filter((u) => u.status === 'pending').length)).catch(() => {}); }, [role, path]);
  const nav = NAV.map(([g, items]) => [g, items.filter(([href]) => canOpen(role, href))]).filter(([, items]) => items.length);
  const toggleMini = () => { const v = !mini; setMini(v); try { localStorage.setItem('hris_nav_mini', v ? '1' : '0'); } catch {} };

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <div className={'shell' + (mini ? ' mini' : '')}>
      <div className="topbar">
        <button onClick={() => setOpen(!open)} aria-label="Menu"><Menu size={18} /></button>
        <b>{APP_NAME}</b>
      </div>
      <nav className={'side' + (open ? ' open' : '')}>
        <div className="brand">
          <div className="seal"><BrandMark size={42} /></div>
          <div className="brand-text"><b>{APP_NAME}</b><span>Municipality of Asuncion</span></div>
          <button className="collapse" onClick={toggleMini} aria-label={mini ? 'Expand menu' : 'Collapse menu'} title={mini ? 'Expand menu' : 'Collapse menu'}>
            {mini ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        {nav.map(([grp, items]) => (
          <div key={grp}>
            <div className="grp">{grp}</div>
            {items.map(([href, label, Icon]) => {
              const on = href === '/' ? path === '/' : path.startsWith(href);
              return (
                <Link key={href} href={href} className={'nav-item' + (on ? ' on' : '')} title={mini ? label : undefined}>
                  <span className="nav-ico"><Icon size={18} strokeWidth={1.8} /></span>
                  <span className="nav-label">{label}</span>
                  {href === '/users' && pending > 0 && <span className="pill bad" style={{ marginLeft: 'auto' }} title="Accounts waiting for approval">{pending}</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="who">
          <div className="who-card">
            <span className="avatar">{initials(user)}</span>
            <span className="who-text"><b>{user}</b><small>{ROLES[role] || 'HRMO'}</small></span>
          </div>
          {account && account !== 'admin' && <button className="signout" onClick={() => setPwOpen(true)} title="Change my password"><span className="nav-ico"><KeyRound size={18} strokeWidth={1.8} /></span><span className="nav-label">Change Password</span></button>}
          <button className="signout" onClick={logout} title="Sign out"><span className="nav-ico"><LogOut size={18} strokeWidth={1.8} /></span><span className="nav-label">Sign Out</span></button>
        </div>
      </nav>
      <main className="main"><UserContext.Provider value={user}><RoleContext.Provider value={role}>{children}</RoleContext.Provider></UserContext.Provider></main>
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
      <Toaster />
    </div>
  );
}
