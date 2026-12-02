import { APP_SHORT } from '@/lib/brand';

// Two-line monogram (e.g. "HR" over "IS") in the system blues. Scales with its container.
export default function BrandMark({ size = 40 }) {
  const t = APP_SHORT.toUpperCase();
  const top = t.slice(0, Math.ceil(t.length / 2));
  const bottom = t.slice(Math.ceil(t.length / 2));
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={APP_SHORT}>
      <defs>
        <linearGradient id="bm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d70b8" />
          <stop offset="1" stopColor="#4da7db" />
        </linearGradient>
      </defs>
      <text x="50" y={bottom ? 47 : 64} textAnchor="middle" fontFamily="Poppins, Segoe UI, Arial, sans-serif" fontWeight="800" fontSize={bottom ? 38 : 44} letterSpacing="-1" fill="#0f385c">{top}</text>
      {bottom && <text x="50" y="82" textAnchor="middle" fontFamily="Poppins, Segoe UI, Arial, sans-serif" fontWeight="800" fontSize="38" letterSpacing="-1" fill="url(#bm-g)">{bottom}</text>}
      {bottom && <rect x="22" y="53" width="56" height="4" rx="2" fill="#1d70b8" opacity=".35" />}
    </svg>
  );
}
