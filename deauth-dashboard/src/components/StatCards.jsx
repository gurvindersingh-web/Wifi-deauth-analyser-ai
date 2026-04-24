import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

function StatCard({ label, value, unit, sub, color, trend }) {
  const [flashing, setFlashing] = useState(false);
  const prevValueRef = useRef(value);
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const prev = prevValueRef.current;
    prevValueRef.current = value;
    if (prev !== 0 && Math.abs(value - prev) / Math.max(prev, 1) > 0.2) {
      setFlashing(true);
      const timer = setTimeout(() => {
        setFlashing(false);
        forceUpdate((n) => n + 1);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [value]);

  const trendPositive = trend > 0;
  const trendDisplay = trend !== undefined && trend !== 0;

  return (
    <motion.div
      variants={panelVariants}
      style={{
        background: 'var(--bg-panel)',
        border: `0.5px solid ${flashing ? color : 'var(--border-subtle)'}`,
        borderRadius: 'var(--radius-lg)',
        backdropFilter: 'blur(12px)',
        position: 'relative',
        overflow: 'hidden',
        padding: '16px 20px',
        transition: 'border-color 0.8s ease',
      }}
    >
      {/* Top shimmer */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: '10%',
          right: '10%',
          height: '0.5px',
          background:
            'linear-gradient(90deg, transparent, rgba(255,255,255,0.08), transparent)',
        }}
      />

      {/* Header row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 9,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: 'var(--text-muted)',
          }}
        >
          {label}
        </span>
        {trendDisplay && (
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              color: trendPositive ? 'var(--red)' : 'var(--teal)',
              background: trendPositive ? 'var(--red-dim)' : 'var(--teal-dim)',
              padding: '1px 5px',
              borderRadius: 3,
            }}
          >
            {trendPositive ? '↑' : '↓'}
            {Math.abs(trend)}%
          </span>
        )}
      </div>

      {/* Value row */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 26,
            fontWeight: 500,
            color: color,
            transition: 'all 0.4s ease',
            lineHeight: 1,
          }}
        >
          {typeof value === 'number' ? value.toLocaleString() : value}
        </span>
        {unit && (
          <span
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            {unit}
          </span>
        )}
      </div>

      {/* Sub label */}
      {sub && (
        <span
          style={{
            fontFamily: 'var(--font-sans)',
            fontSize: 9,
            color: 'var(--text-muted)',
            marginTop: 8,
            display: 'block',
          }}
        >
          {sub}
        </span>
      )}

      {/* Bottom accent line */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 1,
          background: `linear-gradient(90deg, transparent, ${color}22, transparent)`,
        }}
      />
    </motion.div>
  );
}

export function StatCards({ stats }) {
  const rateColor =
    stats.currentRate > 600
      ? 'var(--red)'
      : stats.currentRate > 300
        ? 'var(--amber)'
        : 'var(--teal)';

  const cards = [
    {
      label: 'Active Threats',
      value: stats.activeThreats,
      unit: null,
      sub: `${stats.critCount} critical · ${stats.highCount} high`,
      color: 'var(--red)',
      trend: stats.activeThreats > 10 ? Math.round(Math.random() * 15 + 5) : 0,
    },
    {
      label: 'Alerts / Hr',
      value: stats.alertsPerHr,
      unit: '/hr',
      sub: 'rolling 60-min window',
      color: 'var(--amber)',
      trend: stats.alertsPerHr > 50 ? Math.round(Math.random() * 10 + 2) : 0,
    },
    {
      label: 'IPs Blocked',
      value: stats.blocked,
      unit: null,
      sub: 'via SSH iptables',
      color: 'var(--blue)',
      trend: 0,
    },
    {
      label: 'Current Rate',
      value: stats.currentRate,
      unit: 'pkt/s',
      sub:
        stats.currentRate > 600
          ? '⚠ critical threshold exceeded'
          : stats.currentRate > 300
            ? '⚠ elevated activity'
            : 'nominal',
      color: rateColor,
      trend:
        stats.currentRate > 600
          ? Math.round(Math.random() * 25 + 10)
          : stats.currentRate > 300
            ? Math.round(Math.random() * 8 + 2)
            : 0,
    },
  ];

  return (
    <>
      {cards.map((card) => (
        <StatCard key={card.label} {...card} />
      ))}
    </>
  );
}
