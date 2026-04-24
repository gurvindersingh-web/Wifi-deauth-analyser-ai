import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ComposedChart,
  Area,
  ReferenceLine,
  ReferenceArea,
  YAxis,
  ResponsiveContainer,
} from 'recharts';

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

const BUFFER_SIZE = 60;

export function RateChart({ events }) {
  const bufferRef = useRef(
    Array.from({ length: BUFFER_SIZE }, (_, i) => ({ idx: i, rate: 0 }))
  );
  const [data, setData] = useState(bufferRef.current);
  const [spikeRange, setSpikeRange] = useState(null);
  const counterRef = useRef(BUFFER_SIZE);
  const lastRateRef = useRef(0);

  useEffect(() => {
    const interval = setInterval(() => {
      const currentRate = events[0]?.packet_rate ?? lastRateRef.current;
      lastRateRef.current = currentRate;
      const idx = counterRef.current++;

      const prevRate = bufferRef.current[bufferRef.current.length - 1]?.rate ?? 0;
      const newPoint = { idx, rate: currentRate };
      bufferRef.current = [...bufferRef.current.slice(1), newPoint];

      // Spike detection
      if (currentRate - prevRate > 100) {
        setSpikeRange({ x1: idx - 1, x2: idx });
        setTimeout(() => setSpikeRange(null), 3000);
      }

      setData([...bufferRef.current]);
    }, 1000);

    return () => clearInterval(interval);
  }, [events]);

  const currentRate = data[data.length - 1]?.rate ?? 0;
  const rateColor =
    currentRate > 600
      ? 'var(--red)'
      : currentRate > 300
        ? 'var(--amber)'
        : 'var(--teal)';
  const gradientId = 'rateGradient';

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
        padding: '14px 18px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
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

      {/* Chart header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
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
          PACKET RATE — LIVE
        </span>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 13,
            fontWeight: 500,
            color: rateColor,
            transition: 'color 0.3s ease',
          }}
        >
          {currentRate} <span style={{ fontSize: 9, color: 'var(--text-muted)' }}>pkt/s</span>
        </span>
      </div>

      {/* Chart */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 4, right: 4, bottom: 0, left: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={
                    currentRate > 600
                      ? '#e24b4a'
                      : currentRate > 300
                        ? '#ef9f27'
                        : '#1d9e75'
                  }
                  stopOpacity={0.3}
                />
                <stop
                  offset="100%"
                  stopColor={
                    currentRate > 600
                      ? '#e24b4a'
                      : currentRate > 300
                        ? '#ef9f27'
                        : '#1d9e75'
                  }
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>

            <YAxis
              orientation="right"
              axisLine={false}
              tickLine={false}
              tick={{
                fontFamily: 'var(--font-mono)',
                fontSize: 9,
                fill: 'rgba(140,160,175,0.45)',
              }}
              tickCount={4}
              domain={[0, 'auto']}
              width={36}
            />

            <ReferenceLine
              y={300}
              stroke="var(--amber)"
              strokeDasharray="6 4"
              strokeOpacity={0.4}
              label={{
                value: 'warn',
                position: 'left',
                style: {
                  fontFamily: 'var(--font-mono)',
                  fontSize: 8,
                  fill: 'var(--amber)',
                  fillOpacity: 0.5,
                },
              }}
            />
            <ReferenceLine
              y={600}
              stroke="var(--red)"
              strokeDasharray="6 4"
              strokeOpacity={0.4}
              label={{
                value: 'critical',
                position: 'left',
                style: {
                  fontFamily: 'var(--font-mono)',
                  fontSize: 8,
                  fill: 'var(--red)',
                  fillOpacity: 0.5,
                },
              }}
            />

            {spikeRange && (
              <ReferenceArea
                x1={spikeRange.x1}
                x2={spikeRange.x2}
                fill="rgba(226,75,74,0.1)"
                fillOpacity={1}
              />
            )}

            <Area
              type="monotone"
              dataKey="rate"
              stroke={
                currentRate > 600
                  ? '#e24b4a'
                  : currentRate > 300
                    ? '#ef9f27'
                    : '#1d9e75'
              }
              strokeWidth={1.5}
              fill={`url(#${gradientId})`}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  );
}
