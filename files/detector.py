"""Layer 4: basic detection (rule-based + optional Isolation Forest)."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import List, Optional

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from features import FeatureRecord


@dataclass(slots=True)
class DetectionResult:
    is_attack: bool
    severity: float
    reason: str

    def to_dict(self) -> dict:
        return asdict(self)


class AttackDetector:
    """Extensible detector with deterministic rules plus optional ML anomaly scoring."""

    def __init__(
        self,
        deauth_threshold_per_sec: float = 15.0,
        burst_bonus: float = 0.2,
        enable_isolation_forest: bool = False,
        iforest_warmup_samples: int = 200,
        contamination: float = 0.02,
        random_state: int = 42,
    ) -> None:
        self.deauth_threshold_per_sec = deauth_threshold_per_sec
        self.burst_bonus = burst_bonus
        self.enable_isolation_forest = enable_isolation_forest
        self.iforest_warmup_samples = iforest_warmup_samples
        self.contamination = contamination
        self.random_state = random_state

        self.scaler = StandardScaler()
        self.iforest: Optional[IsolationForest] = None
        self._fit_buffer: List[np.ndarray] = []
        self._is_iforest_ready = False

    def detect(self, features: FeatureRecord) -> DetectionResult:
        rule_attack, rule_severity, rule_reason = self._rule_detection(features)

        ml_attack = False
        ml_severity = 0.0
        ml_reason = ""
        if self.enable_isolation_forest:
            ml_attack, ml_severity, ml_reason = self._ml_detection(features)

        if ml_attack and rule_attack:
            severity = min(1.0, max(rule_severity, ml_severity))
            reason = f"{rule_reason}; {ml_reason}"
            return DetectionResult(True, severity, reason)

        if rule_attack:
            return DetectionResult(True, rule_severity, rule_reason)

        if ml_attack:
            return DetectionResult(True, ml_severity, ml_reason)

        return DetectionResult(False, max(rule_severity, ml_severity), "no suspicious deauth/disassoc pattern")

    def _rule_detection(self, features: FeatureRecord) -> tuple[bool, float, str]:
        rate_ratio = features.packet_rate_per_src / max(self.deauth_threshold_per_sec, 1e-6)
        rate_component = min(1.0, rate_ratio)

        unique_component = min(1.0, features.unique_destination_count / 20.0)
        variance_component = min(1.0, features.signal_strength_variance / 40.0)
        burst_component = self.burst_bonus if features.burst_detected else 0.0

        severity = min(1.0, (0.65 * rate_component) + (0.20 * unique_component) + (0.10 * variance_component) + burst_component)

        rate_hit = features.packet_rate_per_src >= self.deauth_threshold_per_sec
        burst_hit = features.burst_detected and features.packet_rate_per_src >= (self.deauth_threshold_per_sec * 0.5)

        if rate_hit:
            return True, severity, f"packet rate {features.packet_rate_per_src:.2f}/s exceeds threshold {self.deauth_threshold_per_sec:.2f}/s"
        if burst_hit:
            return True, max(0.5, severity), "burst of deauth/disassoc frames detected"

        return False, severity, "below rule thresholds"

    def _ml_detection(self, features: FeatureRecord) -> tuple[bool, float, str]:
        vector = self._to_vector(features)

        if not self._is_iforest_ready:
            self._fit_buffer.append(vector)
            if len(self._fit_buffer) >= self.iforest_warmup_samples:
                train = np.vstack(self._fit_buffer)
                self.scaler.fit(train)
                train_scaled = self.scaler.transform(train)
                self.iforest = IsolationForest(
                    contamination=self.contamination,
                    n_estimators=150,
                    random_state=self.random_state,
                )
                self.iforest.fit(train_scaled)
                self._is_iforest_ready = True
            return False, 0.0, "isolation forest warming up"

        assert self.iforest is not None
        sample = self.scaler.transform(vector.reshape(1, -1))
        pred = int(self.iforest.predict(sample)[0])
        score = float(-self.iforest.score_samples(sample)[0])

        severity = min(1.0, max(0.0, score / 0.8))
        if pred == -1:
            return True, severity, f"isolation forest anomaly score={score:.4f}"
        return False, severity, "isolation forest normal"

    @staticmethod
    def _to_vector(features: FeatureRecord) -> np.ndarray:
        return np.array(
            [
                features.packet_rate_per_src,
                float(features.unique_destination_count),
                features.signal_strength_variance,
                1.0 if features.burst_detected else 0.0,
                features.frame_frequency_window,
            ],
            dtype=np.float32,
        )
