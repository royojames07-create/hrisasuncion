'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Toaster } from './ui';
import BrandMark from './BrandMark';
import { APP_NAME } from '@/lib/brand';

const NAV = [
  ['Records', [
    ['/', 'Dashboard'],
    ['/search', 'Employee Search'],
    ['/encode', 'Encoding'],
    ['/master', 'Master List'],
    ['/alerts', 'Alerts'],
    ['/checks', 'Data Check'],
  ]],
  ['Plantilla & CSC', [
    ['/plantilla', 'Plantilla Items'],
    ['/ighr', 'IGHR (CSC)'],
  ]],
  ['Documents', [
    ['/certificates', 'Certificates'],
    ['/reports', 'Report Builder'],
  ]],
  ['Performance & L&D', [
    ['/ipcr', 'IPCR Ratings'],
    ['/trainings', 'Trainings'],
    ['/service', 'Service History'],
    ['/photos', 'Photo Import'],
  ]],
  ['System', [
    ['/changelog', 'Change Log'],
    ['/settings', 'Settings & Import'],
  ]],
];

export default function Shell({ user, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <div className="shell">
      <div className="topbar">
        <button onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
        <b>{APP_NAME}</b>
      </div>
      <nav className={'side' + (open ? ' open' : '')}>
        <div className="brand">
          <div className="seal"><BrandMark size={32} /></div>
          <div><b>{APP_NAME}</b><span>LGU-Asuncion · HRMO</span></div>
        </div>
        {NAV.map(([grp, items]) => (
          <div key={grp}>
            <div className="grp">{grp}</div>
            {items.map(([href, label]) => (
              <Link key={href} href={href} className={(href === '/' ? path === '/' : path.startsWith(href)) ? 'on' : ''}>{label}</Link>
            ))}
          </div>
        ))}
        <div className="who">
          Signed in as <b style={{ color: '#fff' }}>{user}</b>
          <div><button className="sm" onClick={logout}>Sign out</button></div>
        </div>
      </nav>
      <main className="main">{children}</main>
      <Toaster />
    </div>
  );
}
