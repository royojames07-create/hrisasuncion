'use client';
import { EMPLOYMENT_STATUSES, SEXES } from '@/lib/fields';
import { isActive } from '@/lib/hr';

export const DEFAULT_FILTERS = { coverage: 'Active only', office: '', employmentStatus: '', sex: '', ageFrom: '', ageTo: '', text: '' };

export function applyFilters(emps, f) {
  const words = String(f.text || '').toUpperCase().split(/\s+/).filter(Boolean);
  return emps.filter((e) => {
    if (f.coverage === 'Active only' && !isActive(e)) return false;
    if (f.coverage === 'Separated only' && isActive(e)) return false;
    if (f.office && e.office !== f.office) return false;
    if (f.employmentStatus && e.employmentStatus !== f.employmentStatus) return false;
    if (f.sex && (f.sex === '(not encoded)' ? e.sex : e.sex !== f.sex)) return false;
    if (f.ageFrom !== '' && f.ageFrom != null && (e.age == null || e.age < Number(f.ageFrom))) return false;
    if (f.ageTo !== '' && f.ageTo != null && (e.age == null || e.age > Number(f.ageTo))) return false;
    if (words.length) {
      const hay = `${e.name} ${e.position} ${e.office} ${e.officeFull} ${e.designation}`.toUpperCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

export function describeFilters(f, settings) {
  const office = f.office ? (settings.offices.find((o) => o.code === f.office)?.name || f.office) : 'All offices';
  const parts = [`Coverage: ${f.coverage}`, `Office: ${office}`, `Employment status: ${f.employmentStatus || 'All'}`, `Sex: ${f.sex || 'All'}`];
  if (f.ageFrom || f.ageTo) parts.push(`Age: ${f.ageFrom || '…'} to ${f.ageTo || '…'}`);
  return parts.join('   |   ');
}

export default function Filters({ value, onChange, settings, showText = true }) {
  const set = (k) => (ev) => onChange({ ...value, [k]: ev.target.value });
  return (
    <div className="row" style={{ alignItems: 'flex-end' }}>
      {showText && <label className="f grow" style={{ marginBottom: 0 }}><span>Search</span><input value={value.text} onChange={set('text')} placeholder="Name, position or office" /></label>}
      <label className="f" style={{ marginBottom: 0 }}><span>Employee status</span>
        <select value={value.coverage} onChange={set('coverage')}>{['Active only', 'Separated only', 'All'].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="f" style={{ marginBottom: 0, maxWidth: 260 }}><span>Office / department</span>
        <select value={value.office} onChange={set('office')}><option value="">All offices</option>{settings.offices.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select></label>
      <label className="f" style={{ marginBottom: 0 }}><span>Employment status</span>
        <select value={value.employmentStatus} onChange={set('employmentStatus')}><option value="">All</option>{EMPLOYMENT_STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="f" style={{ marginBottom: 0 }}><span>Sex</span>
        <select value={value.sex} onChange={set('sex')}><option value="">All</option>{SEXES.map((x) => <option key={x}>{x}</option>)}<option>(not encoded)</option></select></label>
      <label className="f" style={{ marginBottom: 0, width: 80 }}><span>Age from</span><input type="number" value={value.ageFrom} onChange={set('ageFrom')} /></label>
      <label className="f" style={{ marginBottom: 0, width: 80 }}><span>Age to</span><input type="number" value={value.ageTo} onChange={set('ageTo')} /></label>
    </div>
  );
}
