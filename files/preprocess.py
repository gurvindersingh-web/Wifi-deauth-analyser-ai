"""Layer 2: packet preprocessing and normalization."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Optional

from scapy.all import Dot11, Dot11Deauth, Dot11Disas, Packet, RadioTap  # type: ignore
Dot11Disassoc = Dot11Disas  # Compatibility alias for scapy 2.7.0

from capture import CaptureEvent


SUBTYPE_NAME = {
    10: "deauthentication",
    12: "disassociation",
}


@dataclass(slots=True)
class PreprocessedFrame:
    timestamp: float
    src_mac: str
    dst_mac: str
    bssid: str
    frame_subtype: str
    frame_subtype_id: int
    rssi: Optional[int]
    reason_code: Optional[int]

    def to_dict(self) -> dict:
        return asdict(self)


class PacketPreprocessor:
    """Parses Dot11 management packets and filters deauth/disassoc only."""

    @staticmethod
    def preprocess(event: CaptureEvent) -> Optional[PreprocessedFrame]:
        packet = event.packet
        if not packet.haslayer(Dot11):
            return None

        dot11: Packet = packet[Dot11]
        if int(getattr(dot11, "type", -1)) != 0:
            return None

        subtype = int(getattr(dot11, "subtype", -1))
        if subtype not in SUBTYPE_NAME:
            return None

        src_mac = getattr(dot11, "addr2", None) or "00:00:00:00:00:00"
        dst_mac = getattr(dot11, "addr1", None) or "00:00:00:00:00:00"
        bssid = getattr(dot11, "addr3", None) or "00:00:00:00:00:00"

        rssi = None
        if packet.haslayer(RadioTap):
            radiotap = packet[RadioTap]
            rssi = getattr(radiotap, "dBm_AntSignal", None)

        reason_code = None
        if packet.haslayer(Dot11Deauth):
            reason_code = int(getattr(packet[Dot11Deauth], "reason", 0))
        elif packet.haslayer(Dot11Disassoc):
            reason_code = int(getattr(packet[Dot11Disassoc], "reason", 0))

        return PreprocessedFrame(
            timestamp=event.timestamp,
            src_mac=str(src_mac).lower(),
            dst_mac=str(dst_mac).lower(),
            bssid=str(bssid).lower(),
            frame_subtype=SUBTYPE_NAME[subtype],
            frame_subtype_id=subtype,
            rssi=rssi,
            reason_code=reason_code,
        )
