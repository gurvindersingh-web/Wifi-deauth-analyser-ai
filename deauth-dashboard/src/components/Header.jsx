import { useState, useEffect } from 'react';

function formatUptime(seconds) {
  const h = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function formatDateTime(date) {
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function Header({ mode, connected }) {
  const [uptime, setUptime] = useState(0);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setUptime((prev) => prev + 1);
      setNow(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isLive = mode === 'live';
  const statusColor = isLive ? 'var(--teal)' : 'var(--amber)';
  const statusLabel = isLive ? 'LIVE' : mode === 'connecting' ? 'CONNECTING' : 'SIMULATION';

  return (
    <header
      style={{
        height: 48,
        borderBottom: '0.5px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        background: 'var(--bg-panel)',
        position: 'relative',
        zIndex: 50,
        flexShrink: 0,
      }}
    >
      {/* Left side */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {/* Logo */}
        <div
          style={{
            fontFamily: 'var(--font-sans)',
            fontWeight: 500,
            fontSize: 16,
            letterSpacing: '0.06em',
            display: 'flex',
            alignItems: 'center',
            gap: 0,
          }}
        >
          <span style={{ color: 'var(--text-primary)' }}>DEAUTH</span>
          <span style={{ color: 'var(--text-muted)' }}>//</span>
          <span style={{ color: 'var(--text-primary)' }}>SHIELD</span>
        </div>

        {/* Divider */}
        <div
          style={{
            width: 1,
            height: 20,
            background: 'var(--border-subtle)',
          }}
        />

        {/* Status dot + label */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ position: 'relative', width: 7, height: 7 }}>
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: statusColor,
              }}
            />
            {isLive && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: statusColor,
                  animation: 'ping 2s cubic-bezier(0,0,0.2,1) infinite',
                }}
              />
            )}
          </div>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: statusColor,
              fontWeight: 500,
            }}
          >
            {statusLabel}
          </span>
        </div>

        {/* Interface info */}
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'var(--text-muted)',
          }}
        >
          wlan0mon · ch6
        </span>
      </div>

      {/* Right side */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        {/* Uptime */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 9,
              color: 'var(--text-muted)',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            UPTIME
          </span>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-secondary)',
            }}
          >
            {formatUptime(uptime)}
          </span>
        </div>

        {/* Date/time */}
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            color: 'var(--text-secondary)',
          }}
        >
          {formatDateTime(now)}
        </span>

        {/* Divider */}
        <div
          style={{
            width: 1,
            height: 20,
            background: 'var(--border-subtle)',
          }}
        />

        {/* n8n status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div
            style={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              background: connected ? 'var(--teal)' : 'var(--amber)',
            }}
          />
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-muted)',
            }}
          >
            n8n
          </span>
        </div>

        {/* Pipeline status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: 'var(--text-muted)',
            }}
          >
            pipeline
          </span>
          <div
            style={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              background: connected ? 'var(--teal)' : 'var(--red)',
            }}
          />
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              color: connected ? 'var(--teal)' : 'var(--red)',
            }}
          >
            {connected ? 'online' : 'offline'}
          </span>
        </div>
      </div>
    </header>
  );
}
