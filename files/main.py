"""WiFi Deauthentication Analyzer (Layers 1-4)."""

from __future__ import annotations

import argparse
import json
import logging
import os
import queue
import signal
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from capture import PacketCapture
from detector import AttackDetector
from features import FeatureEngineer
from preprocess import PacketPreprocessor


def setup_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s :: %(message)s",
    )


class JsonEventLogger:
    def __init__(self, output_path: Path) -> None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        self._fp = output_path.open("a", encoding="utf-8")
        self._lock = threading.Lock()

    def log(self, event: dict) -> None:
        with self._lock:
            self._fp.write(json.dumps(event, separators=(",", ":")) + "\n")
            self._fp.flush()

    def close(self) -> None:
        with self._lock:
            self._fp.close()


class WebhookNotifier:
    def __init__(self, webhook_url: str | None, timeout_seconds: float = 2.0) -> None:
        self.webhook_url = webhook_url
        self.timeout_seconds = timeout_seconds
        self._logger = logging.getLogger("webhook")

    def notify(self, payload: dict) -> None:
        if not self.webhook_url:
            return

        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            self.webhook_url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_seconds) as response:
                if response.status >= 400:
                    self._logger.warning("Webhook returned status=%s", response.status)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            self._logger.warning("Webhook send failed: %s", exc)


def run_pipeline(args: argparse.Namespace) -> None:
    if os.geteuid() != 0:
        raise PermissionError("Run as root/sudo to capture WiFi frames in monitor mode")

    packet_queue: "queue.Queue" = queue.Queue(maxsize=args.queue_size)
    capture = PacketCapture(interface=args.interface, output_queue=packet_queue, channel=args.channel)
    preprocessor = PacketPreprocessor()
    features = FeatureEngineer(long_window_seconds=args.window)
    detector = AttackDetector(
        deauth_threshold_per_sec=args.threshold,
        enable_isolation_forest=args.enable_iforest,
        iforest_warmup_samples=args.iforest_warmup,
    )
    event_logger = JsonEventLogger(Path(args.log_file))
    webhook = WebhookNotifier(args.webhook_url, timeout_seconds=args.webhook_timeout)

    running = True
    logger = logging.getLogger("pipeline")
    stats = {
        "processed": 0,
        "alerts": 0,
    }

    def _stop_handler(_sig, _frame) -> None:
        nonlocal running
        running = False
        capture.stop()

    signal.signal(signal.SIGINT, _stop_handler)
    signal.signal(signal.SIGTERM, _stop_handler)

    capture_thread = threading.Thread(target=capture.start, daemon=True)
    capture_thread.start()
    logger.info("Pipeline started on %s", args.interface)

    last_stat_time = time.time()

    try:
        while running:
            try:
                event = packet_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            processed = preprocessor.preprocess(event)
            if processed is None:
                continue

            feature_record = features.update(processed)
            detection = detector.detect(feature_record)
            event_payload = {
                "timestamp": feature_record.timestamp,
                "frame": processed.to_dict(),
                "features": feature_record.to_dict(),
                "detection": detection.to_dict(),
                "raw_len": len(event.raw),
            }

            stats["processed"] += 1
            if detection.is_attack:
                stats["alerts"] += 1
                print(
                    "[ALERT]"
                    f" src={feature_record.src_mac}"
                    f" subtype={feature_record.frame_subtype}"
                    f" severity={detection.severity:.2f}"
                    f" reason={detection.reason}"
                )
                webhook.notify(event_payload)

            event_logger.log(event_payload)

            now = time.time()
            if now - last_stat_time >= args.stats_interval:
                logger.info(
                    "stats processed=%d alerts=%d queue=%d dropped=%d",
                    stats["processed"],
                    stats["alerts"],
                    packet_queue.qsize(),
                    capture.stats["dropped"],
                )
                last_stat_time = now
    finally:
        running = False
        capture.stop()
        event_logger.close()
        logger.info("Shutdown complete")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="WiFi Deauthentication Analyzer (Layers 1-4)")
    parser.add_argument("-i", "--interface", default="wlan0mon", help="Monitor mode interface")
    parser.add_argument("-c", "--channel", type=int, default=None, help="Optional fixed WiFi channel")
    parser.add_argument("--threshold", type=float, default=15.0, help="Deauth/disassoc rate threshold per second")
    parser.add_argument("--window", type=float, default=10.0, help="Sliding window for frequency feature (seconds)")
    parser.add_argument("--enable-iforest", action="store_true", help="Enable optional Isolation Forest detector")
    parser.add_argument("--iforest-warmup", type=int, default=200, help="Warmup samples before fitting Isolation Forest")
    parser.add_argument("--queue-size", type=int, default=8000, help="Capture queue max size")
    parser.add_argument("--log-file", default="logs/events.jsonl", help="JSONL event log output path")
    parser.add_argument("--webhook-url", default="https://thunder098.app.n8n.cloud/webhook-test/8a37cb06-dc42-46e7-946a-0521f48f7ca8", help="n8n webhook URL for attack alerts")
    parser.add_argument("--webhook-timeout", type=float, default=2.0, help="Webhook POST timeout in seconds")
    parser.add_argument("--stats-interval", type=int, default=10, help="Seconds between runtime stats output")
    return parser


def main() -> None:
    setup_logging()
    args = build_parser().parse_args()
    run_pipeline(args)


if __name__ == "__main__":
    main()
