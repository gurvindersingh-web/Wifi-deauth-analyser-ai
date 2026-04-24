"""Layer 1: real-time 802.11 packet capture."""

from __future__ import annotations

import logging
import os
import queue
import subprocess
import time
from dataclasses import dataclass
from typing import Optional

from scapy.all import Dot11, Packet, sniff  # type: ignore

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class CaptureEvent:
    timestamp: float
    packet: Packet
    raw: bytes


class PacketCapture:
    """Captures management frames with low-latency queue handoff."""

    def __init__(
        self,
        interface: str,
        output_queue: "queue.Queue[CaptureEvent]",
        channel: Optional[int] = None,
    ) -> None:
        self.interface = interface
        self.channel = channel
        self.output_queue = output_queue
        self.running = False
        self.stats = {
            "captured_total": 0,
            "captured_mgmt": 0,
            "dropped": 0,
        }

    def start(self) -> None:
        self.running = True
        if self.channel is not None:
            self._set_channel(self.channel)

        logger.info("Starting capture on interface=%s channel=%s", self.interface, self.channel or "all")

        sniff(
            iface=self.interface,
            store=False,
            lfilter=self._is_management_frame,
            prn=self._on_packet,
            stop_filter=lambda _: not self.running,
        )

    def stop(self) -> None:
        self.running = False

    def _set_channel(self, channel: int) -> None:
        try:
            subprocess.run(
                ["iw", "dev", self.interface, "set", "channel", str(channel)],
                check=True,
                capture_output=True,
                text=True,
            )
        except (OSError, subprocess.SubprocessError):
            logger.warning("Failed to set channel with iw for interface %s", self.interface)

    @staticmethod
    def _is_management_frame(packet: Packet) -> bool:
        if not packet.haslayer(Dot11):
            return False
        dot11 = packet[Dot11]
        return int(getattr(dot11, "type", -1)) == 0

    def _on_packet(self, packet: Packet) -> None:
        self.stats["captured_total"] += 1
        self.stats["captured_mgmt"] += 1

        event = CaptureEvent(
            timestamp=time.time(),
            packet=packet,
            raw=getattr(packet, "original", None) or bytes(packet),
        )

        try:
            self.output_queue.put_nowait(event)
        except queue.Full:
            self.stats["dropped"] += 1
