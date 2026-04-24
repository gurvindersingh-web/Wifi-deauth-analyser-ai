import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { N8N_NODES, N8N_WEBHOOK_URL } from '../constants';

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

const HEALTH_CHECK_INTERVAL = 30000; // 30 seconds

export function N8nStatus({ connected }) {
  const [nodeStatuses, setNodeStatuses] = useState(() =>
    N8N_NODES.reduce((acc, node) => {
      acc[node.id] = 'online';
      return acc;
    }, {})
  );

  const [lastPing, setLastPing] = useState(null);
  const degradedTimerRef = useRef(null);

  // Real health check against n8n webhook
  useEffect(() => {
    let cancelled = false;

    async function checkWebhook() {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        const res = await fetch(N8N_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'health_check', timestamp: new Date().toISOString() }),
          signal: controller.signal,
          mode: 'no-cors', // n8n may not send CORS headers
        });

        clearTimeout(timeout);

        if (!cancelled) {
          // With no-cors, response is opaque (status 0), but a successful fetch means reachable
          setNodeStatuses(prev => ({ ...prev, webhook: 'online' }));
          setLastPing(Date.now());
        }
      } catch {
        if (!cancelled) {
          setNodeStatuses(prev => ({ ...prev, webhook: 'offline' }));
          setLastPing(Date.now());
        }
      }
    }

    // Run immediately and then on interval
    checkWebhook();
    const interval = setInterval(checkWebhook, HEALTH_CHECK_INTERVAL);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Also reflect local bridge connection in the webhook status
  useEffect(() => {
    if (!connected) {
      setNodeStatuses(prev => ({
        ...prev,
        webhook: prev.webhook === 'online' ? 'degraded' : prev.webhook,
      }));
    }
  }, [connected]);

  // Simulate transient glitches every ~45s for non-webhook nodes
  useEffect(() => {
    const interval = setInterval(() => {
      const nonWebhook = N8N_NODES.filter((n) => n.id !== 'webhook');
      const target =
        nonWebhook[Math.floor(Math.random() * nonWebhook.length)];

      setNodeStatuses((prev) => ({
        ...prev,
        [target.id]: 'degraded',
      }));

      degradedTimerRef.current = setTimeout(() => {
        setNodeStatuses((prev) => ({
          ...prev,
          [target.id]: 'online',
        }));
      }, 8000);
    }, 45000);

    return () => {
      clearInterval(interval);
      if (degradedTimerRef.current) clearTimeout(degradedTimerRef.current);
    };
  }, []);

  const statusColors = {
    online: 'var(--teal)',
    degraded: 'var(--amber)',
    offline: 'var(--red)',
  };

  return (
    <motion.div
      variants={panelVariants}
      style={{
        background: 'var(--bg-panel)',
        borderTop: '0.5px solid var(--border-subtle)',
        padding: '10px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        overflowX: 'auto',
        flexShrink: 0,
      }}
    >
      {/* Label */}
      <span
        style={{
          fontFamily: 'var(--font-sans)',
          fontSize: 9,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: 'var(--text-muted)',
          marginRight: 10,
          flexShrink: 0,
        }}
      >
        N8N PIPELINE
      </span>

      {/* Nodes */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          flex: 1,
        }}
      >
        {N8N_NODES.map((node, index) => {
          const status = nodeStatuses[node.id] || 'online';
          const dotColor = statusColors[status];

          return (
            <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  background:
                    status === 'offline'
                      ? 'rgba(226,75,74,0.06)'
                      : status === 'degraded'
                        ? 'rgba(239,159,39,0.06)'
                        : 'transparent',
                  borderRadius: 'var(--radius-sm)',
                  border:
                    status !== 'online'
                      ? `0.5px solid ${dotColor}33`
                      : '0.5px solid transparent',
                  transition: 'all 0.3s ease',
                }}
              >
                {/* Status dot */}
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: dotColor,
                    flexShrink: 0,
                    transition: 'background 0.3s ease',
                  }}
                />

                {/* Label + desc */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-sans)',
                      fontSize: 11,
                      fontWeight: 500,
                      color: 'var(--text-primary)',
                      whiteSpace: 'nowrap',
                      lineHeight: 1.2,
                    }}
                  >
                    {node.label}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 9,
                      color: 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                      lineHeight: 1.2,
                    }}
                  >
                    {node.id === 'webhook' && lastPing
                      ? `${node.desc} · ${Math.round((Date.now() - lastPing) / 1000)}s ago`
                      : node.desc}
                  </span>
                </div>
              </div>

              {/* Arrow connector */}
              {index < N8N_NODES.length - 1 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 2px',
                  }}
                >
                  <svg width="16" height="8" viewBox="0 0 16 8">
                    <line
                      x1="0"
                      y1="4"
                      x2="12"
                      y2="4"
                      stroke="rgba(140,160,175,0.2)"
                      strokeWidth="1"
                      strokeDasharray="3,2"
                    />
                    <polygon
                      points="11,1.5 16,4 11,6.5"
                      fill="rgba(140,160,175,0.2)"
                    />
                  </svg>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
