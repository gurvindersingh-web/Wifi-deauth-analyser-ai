import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SeverityBadge } from './SeverityBadge';
import { SEV } from '../constants';

function timeAgo(ts) {
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 5) return 'now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

export function AttackFeed({ events }) {
  const [, setTick] = useState(0);
  const listRef = useRef(null);

  // Update relative timestamps every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(interval);
  }, []);

  const displayed = events.slice(0, 40);

  return (
    <motion.div
      variants={panelVariants}
      style={{
        background: 'var(--bg-panel)',
        border: '0.5px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        backdropFilter: 'blur(12px)',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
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

      {/* Header */}
      <div
        style={{
          padding: '12px 14px 8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '0.5px solid var(--border-subtle)',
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
          ATTACK FEED — LIVE
        </span>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            color: 'var(--text-muted)',
          }}
        >
          {events.length} events
        </span>
      </div>

      {/* Column headers */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '42px 1fr 70px',
          gap: 8,
          padding: '8px 14px 6px',
          borderBottom: '0.5px solid var(--border-subtle)',
        }}
      >
        <span className="section-label">SEV</span>
        <span className="section-label">SOURCE → TARGET</span>
        <span className="section-label" style={{ textAlign: 'right' }}>
          RATE
        </span>
      </div>

      {/* Scrollable list */}
      <div
        ref={listRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 0',
        }}
      >
        <AnimatePresence initial={false}>
          {displayed.map((ev, index) => {
            const sevObj = SEV[ev.severity] ?? SEV.LOW;
            const opacity = Math.max(0.3, 1 - index * 0.035);
            const isHighSev =
              ev.severity === 'CRITICAL' || ev.severity === 'HIGH';

            return (
              <motion.div
                key={ev._id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '42px 1fr 70px',
                  gap: 8,
                  padding: '6px 14px',
                  alignItems: 'center',
                  opacity,
                  borderBottom: '0.5px solid rgba(255,255,255,0.02)',
                  cursor: 'default',
                  transition: 'background 0.15s ease',
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = 'var(--bg-panel-hover)')
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = 'transparent')
                }
              >
                {/* Severity badge */}
                <SeverityBadge sev={ev.severity} />

                {/* Source → Target + Attack type */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span
                      style={{
                        color: isHighSev ? sevObj.color : 'var(--text-muted)',
                      }}
                    >
                      {ev.source}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 8 }}>
                      →
                    </span>
                    <span style={{ color: 'var(--blue)' }}>{ev.target}</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-sans)',
                        fontSize: 9,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {ev.attack}
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 8,
                        color: 'var(--text-muted)',
                      }}
                    >
                      {timeAgo(ev.timestamp)}
                    </span>
                  </div>
                </div>

                {/* Rate */}
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 10,
                    color: sevObj.color,
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {ev.packet_rate} <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>pkt/s</span>
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
