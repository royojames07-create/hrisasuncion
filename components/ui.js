'use client';
import { useState, useEffect, useMemo, useRef } from 'react';

export function PageHead({ title, sub, children }) {
  return (
    <div className="pagehead noprint">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function Loading({ error }) {
  if (error) return <div className="note bad">Could not load data: {error}</div>;
  return <p className="muted">Loading…</p>;
}

export function Empty({ children }) {
  return <div className="note">{children}</div>;
}

// ---------- toast ----------
export function toast(message, bad = false) {
  window.dispatchEvent(new CustomEvent('hris-toast', { detail: { message, bad } }));
}
export function Toaster() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let timer;
    const fn = (e) => { setT(e.detail); clearTimeout(timer); timer = setTimeout(() => setT(null), e.detail.bad ? 7000 : 3500); };
    window.addEventListener('hris-toast', fn);
    return () => window.removeEventListener('hris-toast', fn);
  }, []);
  if (!t) return null;
  return <div className={'toast' + (t.bad ? ' bad' : '')} onClick={() => setT(null)}>{t.message}</div>;
}

// Run an async action with toast feedback.
export async function attempt(fn, okMessage) {
  try { const r = await fn(); if (okMessage) toast(okMessage); return r; }
  catch (e) { toast(e.message || String(e), true); return undefined; }
}

// ---------- employee picker ----------
export function EmpPicker({ employees, value, onPick, placeholder = 'Type a surname or first name…', autoFocus, style }) {
  const current = employees.find((e) => e.id === value);
  const [q, setQ] = useState(current ? current.name : '');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  useEffect(() => { setQ(current ? current.name : ''); }, [current?.id]); // eslint-disable-line
  useEffect(() => {
    const fn = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);
  const matches = useMemo(() => {
    const words = q.toUpperCase().replace(/[.,]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return []; // the list opens only once something is typed
    return employees.filter((e) => { const n = e.name.replace(/[.,]/g, ' '); return words.every((w) => n.includes(w)); }).slice(0, 30);
  }, [q, employees]);
  const pick = (e) => { setQ(e.name); setOpen(false); onPick(e); };
  return (
    <div className="picker" ref={box} style={style}>
      <input value={q} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(e.target.value.trim().length > 0); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { setHi((h) => Math.min(h + 1, matches.length - 1)); e.preventDefault(); }
          else if (e.key === 'ArrowUp') { setHi((h) => Math.max(h - 1, 0)); e.preventDefault(); }
          else if (e.key === 'Enter' && matches[hi]) { pick(matches[hi]); e.preventDefault(); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && matches.length > 0 && (
        <div className="opts">
          {matches.map((e, i) => (
            <div key={e.id} className={i === hi ? 'hi' : ''} onMouseDown={(ev) => { ev.preventDefault(); pick(e); }}>
              {e.name}<small>{e.position}{e.status && e.status !== 'Active' ? ` · ${e.status}` : ''}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- generic field ----------
export function Input({ type = 'text', value, onChange, options, offices, className, placeholder, list }) {
  const v = value ?? '';
  if (type === 'select') {
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)} className={className}>
        <option value="">—</option>
        {(options || []).map((o) => <option key={o} value={o}>{o}</option>)}
        {v && !(options || []).includes(v) && <option value={v}>{v}</option>}
      </select>
    );
  }
  if (type === 'office') {
    const codes = (offices || []).map((o) => o.code);
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)} className={className}>
        <option value="">—</option>
        {(offices || []).map((o) => <option key={o.code} value={o.code}>{o.code} – {o.name}</option>)}
        {v && !codes.includes(v) && <option value={v}>{v} (not in office list)</option>}
      </select>
    );
  }
  if (type === 'textarea') return <textarea value={v} onChange={(e) => onChange(e.target.value)} className={className} rows={3} placeholder={placeholder} />;
  return <input type={type} value={v} onChange={(e) => onChange(e.target.value)} className={className} placeholder={placeholder} list={list} />;
}

// ---------- table ----------
// columns: [{ key, label, render?(row), num?, sort?(row) }]
export function DataTable({ columns, rows, onRowClick, empty = 'Nothing to show.', tall = true, foot, initialSort }) {
  const [sort, setSort] = useState(initialSort || null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const val = (r) => (col.sort ? col.sort(r) : r[col.key]);
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return 0;
      if (x === null || x === undefined || x === '') return 1;
      if (y === null || y === undefined || y === '') return -1;
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return sort.dir === 'desc' ? -r : r;
    });
  }, [rows, sort, columns]);
  return (
    <div className={'tablewrap' + (tall ? ' tall' : '')}>
      <table>
        <thead>
          <tr>{columns.map((c) => (
            <th key={c.key} className={'sortable' + (c.num ? ' num' : '')}
              onClick={() => setSort((s) => (s && s.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }))}>
              {c.label}{sort && sort.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
            </th>
          ))}</tr>
        </thead>
        <tbody>
          {sorted.length === 0 && <tr><td colSpan={columns.length} className="muted">{empty}</td></tr>}
          {sorted.map((r, i) => (
            <tr key={r.id || i} className={onRowClick ? 'clickable' : ''} onClick={onRowClick ? () => onRowClick(r) : undefined}>
              {columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(r, i) : r[c.key] ?? ''}</td>)}
            </tr>
          ))}
        </tbody>
        {foot}
      </table>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const fn = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { width: 'min(980px, 100%)' } : undefined}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="sm" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- documents ----------
// A4 page with the HRMO letterhead banner on top and the contact bar at the bottom.
// When printed, both repeat on every page (the empty header/footer rows reserve their space).
export function LetterheadPage({ landscape, paper, children }) {
  const folio = paper === 'folio';
  return (
    <div className={'lh-paper' + (landscape ? ' landscape' : '') + (folio ? ' folio' : '')}>
      <style>{`@media print { @page { size: ${folio ? (landscape ? '13in 8.5in' : '8.5in 13in') : `A4 ${landscape ? 'landscape' : 'portrait'}`}; margin: 0; } }`}</style>
      <img className="lh-head" src="/letterhead-header.png" alt="Republic of the Philippines · Province of Davao del Norte · Municipality of Asuncion · Human Resource Management Office" />
      <img className="lh-foot" src="/letterhead-footer.png" alt="HRMDO LGU-Asuncion" />
      <table className="lh-frame">
        <thead><tr><td><div className="lh-head-space" /></td></tr></thead>
        <tfoot><tr><td><div className="lh-foot-space" /></td></tr></tfoot>
        <tbody><tr><td><div className="lh-body">{children}</div></td></tr></tbody>
      </table>
    </div>
  );
}

export function Letterhead({ settings }) {
  return (
    <div className="letterhead">
      <div className="rep">Republic of the Philippines</div>
      <div className="rep">{settings.province}</div>
      <div className="lgu">{settings.lguName}</div>
      <div className="off">{settings.hrmoName}</div>
    </div>
  );
}

export function Signatures({ list }) {
  const shown = list.filter((s) => s.name);
  if (!shown.length) return null;
  return (
    <div className="sigs sig-block">
      {shown.map((s, i) => (
        <div className="sig" key={i}>
          <div className="lbl">{s.label}</div>
          <div className="nm">{s.name}</div>
          <div className="ps">{s.position}</div>
        </div>
      ))}
    </div>
  );
}

export function pct(n, total) {
  if (!total) return '0.0%';
  return ((n / total) * 100).toFixed(1) + '%';
}

export function Bar({ n, total }) {
  return <div className="bar"><i style={{ width: total ? `${(n / total) * 100}%` : 0 }} /></div>;
}

export function CountTable({ title, rows, total, label = 'Category' }) {
  return (
    <div>
      {title && <h3>{title}</h3>}
      <table>
        <thead><tr><th>{label}</th><th className="num">Count</th><th className="num">%</th><th style={{ width: '30%' }}></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}><td>{r.label}</td><td className="num">{r.count}</td><td className="num">{pct(r.count, total)}</td><td><Bar n={r.count} total={total} /></td></tr>
          ))}
        </tbody>
        <tfoot><tr><td>Total</td><td className="num">{total}</td><td className="num">{total ? '100.0%' : ''}</td><td /></tr></tfoot>
      </table>
    </div>
  );
}

// Released-document marks: control number (upper right) and O.R. number (lower left)
export function ControlNo({ no }) {
  return <div className="doc-control">Control No.: <b>{no || '(given when printed)'}</b></div>;
}
export function OrLine({ orNo, orDate }) {
  return (
    <div className="doc-or">
      <div>O.R. No.: <span className="u">{orNo || '\u00a0'}</span></div>
      <div>Date: <span className="u">{orDate ? longDateText(orDate) : '\u00a0'}</span></div>
    </div>
  );
}
const longDateText = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return y ? new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }) : ''; };
