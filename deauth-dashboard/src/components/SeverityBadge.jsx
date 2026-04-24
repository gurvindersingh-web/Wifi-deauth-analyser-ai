import { SEV } from '../constants';

export function SeverityBadge({ sev }) {
  const s = SEV[sev] ?? SEV.LOW;
  return (
    <span style={{
      fontFamily: 'var(--font-mono)',
      fontSize: '8px',
      fontWeight: 500,
      letterSpacing: '0.08em',
      background: s.bg,
      color: s.color,
      border: `0.5px solid ${s.border}`,
      borderRadius: '3px',
      padding: '2px 5px',
      flexShrink: 0,
      boxShadow: s.glow,
      display: 'inline-block',
      lineHeight: '1.4',
    }}>
      {s.label}
    </span>
  );
}
