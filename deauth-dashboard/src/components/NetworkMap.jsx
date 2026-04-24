import { useEffect, useRef, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import * as d3 from 'd3';

const panelVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

const SEV_COLORS = {
  CRITICAL: '#e24b4a',
  HIGH: '#ef9f27',
  MEDIUM: '#fac775',
  LOW: '#1d9e75',
};

export function NetworkMap({ events }) {
  const svgRef = useRef(null);
  const containerRef = useRef(null);
  const simulationRef = useRef(null);
  const debounceRef = useRef(null);
  const [dimensions, setDimensions] = useState({ width: 400, height: 300 });

  // Observe container size
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setDimensions({ width, height });
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Derive graph nodes and links from events
  const graphData = useMemo(() => {
    const recentEvents = events.slice(0, 50);
    const nodesMap = new Map();
    const linksMap = new Map();
    const now = Date.now();

    for (const ev of recentEvents) {
      const srcId = ev.source;
      const tgtId = ev.target;

      if (!nodesMap.has(srcId)) {
        nodesMap.set(srcId, {
          id: srcId,
          type: 'attacker',
          hasCritical: false,
          lastSeen: 0,
        });
      }
      if (!nodesMap.has(tgtId)) {
        nodesMap.set(tgtId, {
          id: tgtId,
          type: 'ap',
          hasCritical: false,
          lastSeen: 0,
        });
      }

      const srcNode = nodesMap.get(srcId);
      const tgtNode = nodesMap.get(tgtId);
      const evTs = new Date(ev.timestamp).getTime();

      if (ev.severity === 'CRITICAL' && now - evTs < 10000) {
        srcNode.hasCritical = true;
      }
      srcNode.lastSeen = Math.max(srcNode.lastSeen, evTs);
      tgtNode.lastSeen = Math.max(tgtNode.lastSeen, evTs);

      const linkKey = `${srcId}→${tgtId}`;
      if (!linksMap.has(linkKey)) {
        linksMap.set(linkKey, {
          source: srcId,
          target: tgtId,
          weight: 0,
          maxSev: 'LOW',
        });
      }
      const link = linksMap.get(linkKey);
      link.weight++;

      const sevOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
      if ((sevOrder[ev.severity] || 0) > (sevOrder[link.maxSev] || 0)) {
        link.maxSev = ev.severity;
      }
    }

    return {
      nodes: Array.from(nodesMap.values()),
      links: Array.from(linksMap.values()),
    };
  }, [events]);

  // D3 force simulation
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      renderGraph();
    }, 1500);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [graphData, dimensions]);

  function renderGraph() {
    const svg = d3.select(svgRef.current);
    const { width, height } = dimensions;

    svg.selectAll('*').remove();

    if (graphData.nodes.length === 0) {
      // Empty state
      svg
        .append('text')
        .attr('x', width / 2)
        .attr('y', height / 2)
        .attr('text-anchor', 'middle')
        .attr('fill', 'rgba(140,160,175,0.3)')
        .attr('font-family', 'var(--font-mono)')
        .attr('font-size', 10)
        .text('Awaiting network data...');
      return;
    }

    // Grid lines
    const gridGroup = svg.append('g').attr('class', 'network-grid');
    for (let x = 0; x < width; x += 40) {
      gridGroup
        .append('line')
        .attr('x1', x)
        .attr('y1', 0)
        .attr('x2', x)
        .attr('y2', height);
    }
    for (let y = 0; y < height; y += 40) {
      gridGroup
        .append('line')
        .attr('x1', 0)
        .attr('y1', y)
        .attr('x2', width)
        .attr('y2', y);
    }

    // Deep copy nodes and links for D3 mutation
    const nodes = graphData.nodes.map((n) => ({ ...n }));
    const links = graphData.links.map((l) => ({ ...l }));

    const simulation = d3
      .forceSimulation(nodes)
      .force(
        'link',
        d3
          .forceLink(links)
          .id((d) => d.id)
          .distance(90)
          .strength(0.6)
      )
      .force('charge', d3.forceManyBody().strength(-180))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide(24));

    simulationRef.current = simulation;

    // Links
    const linkGroup = svg.append('g');
    const linkElements = linkGroup
      .selectAll('line')
      .data(links)
      .join('line')
      .attr('stroke', (d) => SEV_COLORS[d.maxSev] || SEV_COLORS.LOW)
      .attr('stroke-width', (d) => Math.min(3.5, Math.max(1, d.weight * 0.5)))
      .attr('stroke-dasharray', '6,4')
      .attr('class', 'network-edge')
      .attr('stroke-opacity', 0.6);

    // Node groups
    const nodeGroup = svg.append('g');
    const nodeElements = nodeGroup
      .selectAll('g')
      .data(nodes)
      .join('g')
      .style('cursor', 'pointer');

    // Pulse rings for critical nodes
    nodeElements
      .filter((d) => d.hasCritical)
      .append('circle')
      .attr('r', (d) => (d.type === 'attacker' ? 20 : 18))
      .attr('fill', 'none')
      .attr('stroke', '#e24b4a')
      .attr('stroke-width', 1)
      .attr('opacity', 0.5)
      .attr('class', 'node-pulse');

    // Main circles
    nodeElements
      .append('circle')
      .attr('r', (d) => (d.type === 'attacker' ? 14 : 12))
      .attr('fill', (d) =>
        d.type === 'attacker'
          ? 'rgba(226,75,74,0.12)'
          : 'rgba(55,138,221,0.1)'
      )
      .attr('stroke', (d) =>
        d.type === 'attacker' ? '#e24b4a' : '#378add'
      )
      .attr('stroke-width', (d) => (d.type === 'attacker' ? 1.5 : 1.2));

    // Node icon text (simple letter)
    nodeElements
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('fill', (d) =>
        d.type === 'attacker' ? '#e24b4a' : '#378add'
      )
      .attr('font-family', 'var(--font-mono)')
      .attr('font-size', 8)
      .attr('font-weight', 500)
      .text((d) => (d.type === 'attacker' ? '⚡' : '◉'));

    // Labels
    nodeElements
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', (d) => (d.type === 'attacker' ? 24 : 22))
      .attr('fill', 'rgba(140,160,175,0.45)')
      .attr('font-family', 'var(--font-mono)')
      .attr('font-size', 8)
      .text((d) => {
        if (d.type === 'attacker') {
          // Truncate to last 8 chars
          return d.id.slice(-8);
        }
        return d.id.length > 10 ? d.id.slice(0, 10) : d.id;
      });

    // Tick handler
    simulation.on('tick', () => {
      linkElements
        .attr('x1', (d) => d.source.x)
        .attr('y1', (d) => d.source.y)
        .attr('x2', (d) => d.target.x)
        .attr('y2', (d) => d.target.y);

      nodeElements.attr('transform', (d) => {
        d.x = Math.max(20, Math.min(width - 20, d.x));
        d.y = Math.max(20, Math.min(height - 20, d.y));
        return `translate(${d.x},${d.y})`;
      });
    });
  }

  return (
    <motion.div
      variants={panelVariants}
      ref={containerRef}
      style={{
        background: 'var(--bg-panel)',
        border: '0.5px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        backdropFilter: 'blur(12px)',
        position: 'relative',
        overflow: 'hidden',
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
          zIndex: 2,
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
          zIndex: 1,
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
          NETWORK TOPOLOGY
        </span>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'rgba(226,75,74,0.3)',
                border: '1px solid #e24b4a',
              }}
            />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 8,
                color: 'var(--text-muted)',
              }}
            >
              ATTACKER
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'rgba(55,138,221,0.2)',
                border: '1px solid #378add',
              }}
            />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 8,
                color: 'var(--text-muted)',
              }}
            >
              AP
            </span>
          </div>
        </div>
      </div>

      {/* SVG container */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <svg
          ref={svgRef}
          width={dimensions.width}
          height={dimensions.height}
          style={{ display: 'block', width: '100%', height: '100%' }}
        />
      </div>
    </motion.div>
  );
}
