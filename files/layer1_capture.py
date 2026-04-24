"""
Layer 1: Packet Capture Module
Captures 802.11 deauth/disassoc frames using Scapy
"""

from scapy.all import *
from queue import Queue
from datetime import datetime
import logging
import threading
import time

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class PacketCapture:
    def __init__(self, interface='wlan0mon', channel=None):
        """
        Initialize packet capture
        
        Args:
            interface: WiFi interface in monitor mode
            channel: Specific channel to monitor (None = all channels)
        """
        self.interface = interface
        self.channel = channel
        self.packet_queue = Queue(maxsize=10000)
        self.stats = {
            'total_packets': 0,
            'deauth_count': 0,
            'disassoc_count': 0,
            'dropped_packets': 0
        }
        self.running = False
        
    def set_channel(self, channel):
        """Set WiFi channel for monitoring"""
        import os
        os.system(f'iwconfig {self.interface} channel {channel}')
        logger.info(f'Set channel to {channel}')
        
    def packet_handler(self, packet):
        """
        Process each captured packet
        Filters for deauth and disassoc frames
        """
        self.stats['total_packets'] += 1
        
        # Check for deauth or disassoc frames
        if packet.haslayer(Dot11Deauth) or packet.haslayer(Dot11Disassoc):
            frame_type = 'deauth' if packet.haslayer(Dot11Deauth) else 'disassoc'
            
            if frame_type == 'deauth':
                self.stats['deauth_count'] += 1
            else:
                self.stats['disassoc_count'] += 1
            
            # Extract packet information
            packet_data = {
                'timestamp': datetime.now(),
                'packet': packet,
                'src': packet.addr2,
                'dst': packet.addr1,
                'bssid': packet.addr3,
                'type': frame_type,
                'rssi': self._get_rssi(packet),
                'reason_code': self._get_reason_code(packet),
                'seq_num': self._get_sequence_number(packet)
            }
            
            # Add to processing queue
            try:
                self.packet_queue.put_nowait(packet_data)
                logger.debug(f'{frame_type.upper()}: {packet.addr2} -> {packet.addr1}')
            except:
                self.stats['dropped_packets'] += 1
                logger.warning('Packet queue full, dropping packet')
                
    def _get_rssi(self, packet):
        """Extract RSSI (signal strength) if available"""
        if packet.haslayer(RadioTap):
            return packet[RadioTap].dBm_AntSignal
        return None
        
    def _get_reason_code(self, packet):
        """Extract reason code from deauth/disassoc frame"""
        if packet.haslayer(Dot11Deauth):
            return packet[Dot11Deauth].reason
        elif packet.haslayer(Dot11Disassoc):
            return packet[Dot11Disassoc].reason
        return None
        
    def _get_sequence_number(self, packet):
        """Extract 802.11 sequence number"""
        if packet.haslayer(Dot11):
            return packet[Dot11].SC >> 4  # Sequence number is in upper 12 bits
        return None
        
    def start_capture(self):
        """Start sniffing packets"""
        self.running = True
        
        if self.channel:
            self.set_channel(self.channel)
            
        logger.info(f'Starting capture on {self.interface}')
        logger.info(f'Monitoring channel: {self.channel if self.channel else "all"}')
        
        try:
            sniff(
                iface=self.interface,
                prn=self.packet_handler,
                store=0,
                stop_filter=lambda x: not self.running
            )
        except KeyboardInterrupt:
            logger.info('Capture stopped by user')
        except Exception as e:
            logger.error(f'Capture error: {e}')
        finally:
            self.running = False
            
    def stop_capture(self):
        """Stop packet capture"""
        self.running = False
        logger.info('Stopping capture...')
        
    def get_packet(self, timeout=1):
        """
        Get next packet from queue
        
        Args:
            timeout: Max time to wait for packet (seconds)
            
        Returns:
            Packet data dict or None if queue empty
        """
        try:
            return self.packet_queue.get(timeout=timeout)
        except:
            return None
            
    def get_stats(self):
        """Get capture statistics"""
        return self.stats.copy()
        
    def print_stats(self):
        """Print capture statistics"""
        stats = self.get_stats()
        print(f"\n=== Capture Statistics ===")
        print(f"Total packets: {stats['total_packets']}")
        print(f"Deauth frames: {stats['deauth_count']}")
        print(f"Disassoc frames: {stats['disassoc_count']}")
        print(f"Dropped packets: {stats['dropped_packets']}")
        print(f"Queue size: {self.packet_queue.qsize()}")
        print("=" * 26)


# Example usage / test
if __name__ == "__main__":
    import sys
    
    # Check if running as root
    if os.geteuid() != 0:
        print("ERROR: This script must be run as root (sudo)")
        sys.exit(1)
        
    # Initialize capture
    interface = 'wlan0mon'  # Change to your monitor interface
    channel = 6  # Change to target channel or None for all
    
    capture = PacketCapture(interface=interface, channel=channel)
    
    # Start capture in background thread
    capture_thread = threading.Thread(target=capture.start_capture, daemon=True)
    capture_thread.start()
    
    # Print stats every 5 seconds
    try:
        while True:
            time.sleep(5)
            capture.print_stats()
    except KeyboardInterrupt:
        print("\n\nShutting down...")
        capture.stop_capture()
        capture_thread.join(timeout=2)
        capture.print_stats()
