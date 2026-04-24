import { useEffect, useRef } from 'react';
import { MOCK_MACS, MOCK_TARGETS, MOCK_ATTACKS } from '../constants';

export function useSimulator(mode, addEvent) {
  const timerRef = useRef(null);

  useEffect(() => {
    if (mode !== 'sim') return;

    let burstCountdown = Math.random() * 12000 + 8000;
    let burstActive = false;
    let burstRemaining = 0;

    const tick = () => {
      burstCountdown -= burstActive ? 400 : 1200;

      if (burstCountdown <= 0 && !burstActive) {
        burstActive = true;
        burstRemaining = Math.floor(Math.random() * 8) + 4;
        burstCountdown = Math.random() * 12000 + 8000;
      }

      const sev = burstActive
        ? ['CRITICAL', 'HIGH', 'HIGH'][Math.floor(Math.random() * 3)]
        : ['LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH'][Math.floor(Math.random() * 5)];

      const packet_rate =
        sev === 'CRITICAL' ? 600 + Math.random() * 500
        : sev === 'HIGH' ? 250 + Math.random() * 350
        : sev === 'MEDIUM' ? 80 + Math.random() * 170
        : 10 + Math.random() * 70;

      addEvent({
        attack: MOCK_ATTACKS[Math.floor(Math.random() * MOCK_ATTACKS.length)],
        source: MOCK_MACS[Math.floor(Math.random() * MOCK_MACS.length)],
        target: MOCK_TARGETS[Math.floor(Math.random() * MOCK_TARGETS.length)],
        severity: sev,
        packet_rate: Math.round(packet_rate),
        deauth_count: Math.round(packet_rate * (0.4 + Math.random() * 0.5)),
        message: `Rate threshold exceeded: ${Math.round(packet_rate)} pkt/s`,
        timestamp: new Date().toISOString(),
        reason_code: [0, 1, 3, 6, 7, 8][Math.floor(Math.random() * 6)],
        rssi: -(40 + Math.random() * 50),
      });

      if (burstActive) {
        burstRemaining--;
        if (burstRemaining <= 0) burstActive = false;
      }

      timerRef.current = setTimeout(
        tick,
        burstActive ? 300 + Math.random() * 400 : 1000 + Math.random() * 2000
      );
    };

    timerRef.current = setTimeout(tick, 800);
    return () => clearTimeout(timerRef.current);
  }, [mode, addEvent]);
}
