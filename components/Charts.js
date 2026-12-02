'use client';
import { useState } from 'react';

// Validated categorical palette (fixed order; colour follows the category, never its rank)
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const NEUTRAL = '#a8b3c2';

const pctText = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%');

function arcPath(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`;
}

// items: [{ label, count, color? }] in the order the legend should show. Zero counts are skipped.
// maxSlices: anything beyond is folded into "Others".
export function Donut({ items, centerLabel = 'Total', maxSlices = 6, size = 180, empty = 'No data yet' }) {
  const [hover, setHover] = useState(null);
  let data = items.filter((d) => d.count > 0).map((d, i) => ({ ...d, color: d.color || SERIES[i % SERIES.length] }));
  if (data.length > maxSlices) {
    const keep = data.slice(0, maxSlices - 1);
    const rest = data.slice(maxSlices - 1).reduce((s, d) => s + d.count, 0);
    data = [...keep, { label: 'Others', count: rest, color: NEUTRAL }];
  }
  const total = data.reduce((s, d) => s + d.count, 0);
  const c = size / 2, r1 = size / 2 - 4, r0 = r1 * 0.64;
  let a = 0;
  const segs = data.map((d) => {
    const sweep = total ? (d.count / total) * Math.PI * 2 : 0;
    const seg = { ...d, a0: a, a1: a + sweep };
    a += sweep;
    return seg;
  });
  const h = hover != null ? segs[hover] : null;

  return (
    <div className="donut">
      <div className="donut-fig" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerLabel}: ${data.map((d) => `${d.label} ${d.count}`).join(', ')}`}>
          {total === 0 && <circle cx={c} cy={c} r={(r0 + r1) / 2} fill="none" stroke="#e2e8f0" strokeWidth={r1 - r0} />}
          {segs.length === 1 && <circle cx={c} cy={c} r={(r0 + r1) / 2} fill="none" stroke={segs[0].color} strokeWidth={r1 - r0} onMouseEnter={() => setHover(0)} onMouseLeave={() => setHover(null)} />}
          {segs.length > 1 && segs.map((s, i) => (
            <path key={s.label} d={arcPath(c, c, r0, hover === i ? r1 + 3 : r1, s.a0, s.a1)} fill={s.color} stroke="#fff" strokeWidth="2" strokeLinejoin="round"
              opacity={hover == null || hover === i ? 1 : 0.45} style={{ transition: 'opacity .15s', cursor: 'default' }}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
          ))}
        </svg>
        <div className="donut-center">
          {total === 0 ? <span className="muted small">{empty}</span> : h ? (
            <><b>{h.count}</b><span>{pctText(h.count, total)}</span><small>{h.label}</small></>
          ) : (
            <><b>{total}</b><small>{centerLabel}</small></>
          )}
        </div>
      </div>
      <ul className="legend">
        {segs.map((s, i) => (
          <li key={s.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover === i ? 'on' : ''}>
            <i style={{ background: s.color }} />
            <span className="lg-label">{s.label}</span>
            <span className="lg-val">{s.count}</span>
            <span className="lg-pct">{pctText(s.count, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Horizontal bars for ordered groups or rankings. One hue; value labels at the bar end.
export function HBars({ items, total, color = SERIES[0], limit, onMore }) {
  const [hover, setHover] = useState(null);
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(1, ...items.map((d) => d.count));
  return (
    <div className="hbars">
      {shown.map((d, i) => (
        <div key={d.label} className={'hbar' + (hover === i ? ' on' : '')} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
          title={`${d.label}: ${d.count}${total ? ` (${pctText(d.count, total)})` : ''}`}>
          <span className="hb-label">{d.label}</span>
          <span className="hb-track"><span className="hb-fill" style={{ width: `${(d.count / max) * 100}%`, background: d.color || color }} /></span>
          <span className="hb-val">{d.count}{total ? <small> · {pctText(d.count, total)}</small> : null}</span>
        </div>
      ))}
      {limit && items.length > limit && onMore && <button className="link sm" onClick={onMore}>Show all {items.length}</button>}
    </div>
  );
}
