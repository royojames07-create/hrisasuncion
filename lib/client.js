'use client';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { asOfDate, enrich, settingsWithDefaults } from './hr';

const cache = {};
const listeners = {};

async function fetchJson(url, opts) {
  const res = await fetch(url, { cache: opts && opts.method ? 'no-store' : 'no-cache', ...opts, headers: { 'Content-Type': 'application/json', ...(opts?.headers || {}) } });
  if (res.status === 401) { window.location.href = '/login'; throw new Error('Not signed in'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const inflight = {};
export async function loadCollection(name, force = false) {
  if (!force && cache[name]) return cache[name];
  if (!force && inflight[name]) return inflight[name]; // share a request that is already on its way
  const p = fetchJson(`/api/data/${name}`).then((data) => {
    cache[name] = data;
    (listeners[name] || []).forEach((fn) => fn(data));
    return data;
  }).finally(() => { if (inflight[name] === p) delete inflight[name]; });
  inflight[name] = p;
  return p;
}
export function invalidate(name) { delete cache[name]; return loadCollection(name, true); }

export function useCollection(name) {
  const [rows, setRows] = useState(cache[name] || null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const fn = (d) => alive && setRows(d);
    (listeners[name] = listeners[name] || []).push(fn);
    loadCollection(name).then(fn).catch((e) => alive && setError(e.message));
    return () => { alive = false; listeners[name] = (listeners[name] || []).filter((x) => x !== fn); };
  }, [name]);
  const reload = useCallback(() => invalidate(name), [name]);
  return { rows, loading: rows === null && !error, error, reload };
}

export const api = {
  async create(collection, data, id) { const r = await fetchJson(`/api/data/${collection}`, { method: 'POST', body: JSON.stringify({ data, id }) }); await invalidate(collection); return r; },
  async update(collection, id, data) { const r = await fetchJson(`/api/data/${collection}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ data }) }); await invalidate(collection); return r; },
  async remove(collection, id) { await fetchJson(`/api/data/${collection}/${encodeURIComponent(id)}`, { method: 'DELETE' }); await invalidate(collection); return true; },
  async get(collection, id) { return fetchJson(`/api/data/${collection}/${encodeURIComponent(id)}`); },
  async bulkAdd(collection, items, summary, replaceEmployeeIds) { const r = await fetchJson(`/api/data/${collection}`, { method: 'POST', body: JSON.stringify({ items, summary, replaceEmployeeIds }) }); await invalidate(collection); return r; },
  async importCollection(collection, items, replace) {
    // send in pieces to stay under request size limits
    const size = collection === 'photos' ? 20 : 400;
    let first = true;
    for (let i = 0; i < Math.max(items.length, 1); i += size) {
      await fetchJson('/api/import', { method: 'POST', body: JSON.stringify({ collection, items: items.slice(i, i + size), replace: replace && first }) });
      first = false;
    }
    await invalidate(collection);
    return items.length;
  },
};

// Settings + employees, enriched with age / years / office names.
export function useHR() {
  const emp = useCollection('employees');
  const set = useCollection('settings');
  const settings = useMemo(() => settingsWithDefaults((set.rows || []).find((r) => r.id === 'main')), [set.rows]);
  const asOf = asOfDate(settings);
  const employees = useMemo(() => (emp.rows || []).map((e) => enrich(e, settings, asOf)).sort((a, b) => a.name.localeCompare(b.name)), [emp.rows, settings, asOf]);
  return { employees, settings, asOf, loading: emp.loading || set.loading, error: emp.error || set.error, reload: emp.reload };
}

export async function saveSettings(settings) {
  const { id, ...rest } = settings;
  return api.update('settings', 'main', rest);
}

// Load the collections most pages need as soon as the app opens, and the rest once the browser is idle,
// so moving between pages does not wait for the server.
export function prefetchCommon(allowed = () => true) {
  for (const c of ['employees', 'settings', 'plantilla']) if (allowed(c)) loadCollection(c).catch(() => {});
  const later = () => { for (const c of ['service', 'ipcr', 'trainings']) if (allowed(c)) loadCollection(c).catch(() => {}); };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) window.requestIdleCallback(later, { timeout: 4000 });
  else setTimeout(later, 2500);
}
