import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

import { useDeauthStream } from './hooks/useDeauthStream';
import { useSimulator } from './hooks/useSimulator';
import { usePipelineStats } from './hooks/usePipelineStats';

import { Header } from './components/Header';
import { StatCards } from './components/StatCards';
import { RateChart } from './components/RateChart';
import { AttackFeed } from './components/AttackFeed';
import { NetworkMap } from './components/NetworkMap';
import { N8nStatus } from './components/N8nStatus';

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

export default function App() {
  const { events, connected, mode, addEvent } = useDeauthStream();

  // Start simulator when in sim mode
  useSimulator(mode, addEvent);

  // Derived pipeline stats
  const stats = usePipelineStats(events);

  // ── Attack Burst Detection ──────────────────────────────
  const [burst, setBurst] = useState(null);
  const burstTimerRef = useRef(null);

  useEffect(() => {
    const now = Date.now();
    const recentCrits = events.filter(
      (e) => e.severity === 'CRITICAL' && now - e._ts < 5000
    );

    if (recentCrits.length >= 3 && !burst) {
      // Find the most common source MAC
      const macCounts = {};
      for (const ev of recentCrits) {
        macCounts[ev.source] = (macCounts[ev.source] || 0) + 1;
      }
      const topMac = Object.entries(macCounts).sort(
        (a, b) => b[1] - a[1]
      )[0]?.[0];

      setBurst({ count: recentCrits.length, source: topMac });

      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
      burstTimerRef.current = setTimeout(() => setBurst(null), 6000);
    }
  }, [events]);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        background:
          'radial-gradient(ellipse 80% 50% at 75% -10%, rgba(55,138,221,0.04) 0%, transparent 60%), var(--bg-base)',
      }}
    >
      {/* Header */}
      <Header mode={mode} connected={connected} />

      {/* Attack burst banner */}
      <AnimatePresence>
        {burst && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 28, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            style={{
              background: 'rgba(226,75,74,0.1)',
              borderBottom: '0.5px solid rgba(226,75,74,0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <div
              className="burst-blink"
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: '#e24b4a',
              }}
            />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 10,
                color: '#e24b4a',
                letterSpacing: '0.06em',
              }}
            >
              ATTACK BURST DETECTED — {burst.count} CRITICAL EVENTS IN 5
              SECONDS — SOURCE: {burst.source}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main grid */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(12, 1fr)',
          gridTemplateRows: 'auto 1fr 1fr',
          gap: 10,
          padding: '10px 14px',
          overflow: 'hidden',
          minHeight: 0,
        }}
      >
        {/* ── Row 1: Stat Cards ── */}
        <div
          style={{
            gridColumn: '1 / -1',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
          }}
        >
          <StatCards stats={stats} />
        </div>

        {/* ── Row 2: Rate Chart + Attack Feed ── */}
        <motion.div
          variants={panelVariants}
          style={{ gridColumn: '1 / 9', minHeight: 0 }}
        >
          <RateChart events={events} />
        </motion.div>

        <div style={{ gridColumn: '9 / 13', gridRow: '2 / 4', minHeight: 0 }}>
          <AttackFeed events={events} />
        </div>

        {/* ── Row 3: Network Map ── */}
        <div style={{ gridColumn: '1 / 9', minHeight: 0 }}>
          <NetworkMap events={events} />
        </div>
      </motion.div>

      {/* N8n Status Footer */}
      <N8nStatus connected={connected} />
    </div>
  );
}
