"""Layer 3: stream feature engineering."""

from __future__ import annotations

import statistics
from collections import defaultdict, deque
from dataclasses import asdict, dataclass
from typing import Deque, Dict, Optional, Set

from preprocess import PreprocessedFrame


@dataclass(slots=True)
class FeatureRecord:
    timestamp: float
    src_mac: str
    dst_mac: str
    bssid: str
    frame_subtype: str
    rssi: Optional[int]
    packet_rate_per_src: float
    unique_destination_count: int
    signal_strength_variance: float
    burst_detected: bool
    frame_frequency_window: float

    def to_dict(self) -> dict:
        return asdict(self)


class FeatureEngineer:
    """Maintains rolling state for per-source stream features."""

    def __init__(
        self,
        short_window_seconds: float = 1.0,
        long_window_seconds: float = 10.0,
        rssi_window_size: int = 50,
        burst_multiplier: float = 3.0,
        min_burst_absolute_rate: float = 8.0,
    ) -> None:
        self.short_window_seconds = short_window_seconds
        self.long_window_seconds = long_window_seconds
        self.rssi_window_size = rssi_window_size
        self.burst_multiplier = burst_multiplier
        self.min_burst_absolute_rate = min_burst_absolute_rate

        self.src_timestamps: Dict[str, Deque[float]] = defaultdict(deque)
        self.src_rssi: Dict[str, Deque[int]] = defaultdict(lambda: deque(maxlen=self.rssi_window_size))
        self.src_destinations: Dict[str, Set[str]] = defaultdict(set)
        self.src_baseline_rate: Dict[str, float] = defaultdict(float)

    def update(self, frame: PreprocessedFrame) -> FeatureRecord:
        src = frame.src_mac
        now = frame.timestamp

        self.src_timestamps[src].append(now)
        self._evict_old_timestamps(src, now)

        if frame.rssi is not None:
            self.src_rssi[src].append(frame.rssi)

        self.src_destinations[src].add(frame.dst_mac)

        short_count = self._count_in_window(self.src_timestamps[src], now, self.short_window_seconds)
        short_rate = short_count / self.short_window_seconds

        long_count = self._count_in_window(self.src_timestamps[src], now, self.long_window_seconds)
        long_rate = long_count / self.long_window_seconds

        baseline = self.src_baseline_rate[src]
        if baseline == 0.0:
            baseline = short_rate
        else:
            baseline = (0.9 * baseline) + (0.1 * short_rate)
        self.src_baseline_rate[src] = baseline

        burst_detected = short_rate >= max(self.min_burst_absolute_rate, baseline * self.burst_multiplier)

        rssi_values = list(self.src_rssi[src])
        signal_variance = statistics.pvariance(rssi_values) if len(rssi_values) > 1 else 0.0

        return FeatureRecord(
            timestamp=frame.timestamp,
            src_mac=frame.src_mac,
            dst_mac=frame.dst_mac,
            bssid=frame.bssid,
            frame_subtype=frame.frame_subtype,
            rssi=frame.rssi,
            packet_rate_per_src=short_rate,
            unique_destination_count=len(self.src_destinations[src]),
            signal_strength_variance=signal_variance,
            burst_detected=burst_detected,
            frame_frequency_window=long_rate,
        )

    def _evict_old_timestamps(self, src: str, now: float) -> None:
        timestamps = self.src_timestamps[src]
        cutoff = now - self.long_window_seconds
        while timestamps and timestamps[0] < cutoff:
            timestamps.popleft()

    @staticmethod
    def _count_in_window(values: Deque[float], now: float, window: float) -> int:
        cutoff = now - window
        count = 0
        for ts in reversed(values):
            if ts >= cutoff:
                count += 1
            else:
                break
        return count
