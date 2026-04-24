import { useMemo } from 'react';

export function usePipelineStats(events) {
  return useMemo(() => {
    const now = Date.now();
    const last60 = events.filter(
      (e) => now - new Date(e.timestamp).getTime() < 3_600_000
    );
    return {
      activeThreats: last60.filter(
        (e) => e.severity === 'CRITICAL' || e.severity === 'HIGH'
      ).length,
      alertsPerHr: last60.length,
      blocked: last60.filter((e) => e.blocked).length,
      currentRate: events[0]?.packet_rate ?? 0,
      critCount: events.filter((e) => e.severity === 'CRITICAL').length,
      highCount: events.filter((e) => e.severity === 'HIGH').length,
    };
  }, [events]);
}
