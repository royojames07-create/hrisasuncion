// The HRMO logo (public/hrmo-logo.png). Shown on a white circle wherever it is used.
export default function BrandMark({ size = 40 }) {
  return <img src="/hrmo-logo.png" width={size} height={size} alt="Human Resource Management Office – Municipality of Asuncion" style={{ display: 'block', objectFit: 'contain' }} />;
}
