"""
Layer 2: Feature Extraction and Processing
Extracts features from deauth packets for ML models
"""

import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from collections import defaultdict, deque
import logging

logger = logging.getLogger(__name__)


class FeatureExtractor:
    def __init__(self, window_size=60):
        """
        Initialize feature extractor
        
        Args:
            window_size: Time window in seconds for aggregating packets
        """
        self.window_size = window_size
        
        # Tracking structures
        self.mac_history = defaultdict(lambda: deque(maxlen=1000))
        self.packet_timestamps = defaultdict(lambda: deque(maxlen=1000))
        self.target_counts = defaultdict(lambda: defaultdict(int))
        
        # OUI database (simplified - expand with real database)
        self.oui_db = {
            '00:0C:41': 'Cisco',
            '00:1A:2B': 'Ubiquiti',
            '00:1B:63': 'Netgear',
            'DC:A6:32': 'Raspberry Pi',
            # Add more as needed
        }
        
    def extract_features(self, packet_data):
        """
        Extract complete feature vector from packet
        
        Args:
            packet_data: Dictionary from Layer 1 containing packet info
            
        Returns:
            Dictionary of extracted features
        """
        features = {}
        
        # Basic packet info
        src = packet_data['src']
        dst = packet_data['dst']
        timestamp = packet_data['timestamp']
        
        # 1. TEMPORAL FEATURES
        features.update(self._extract_temporal_features(src, timestamp))
        
        # 2. MAC ADDRESS FEATURES
        features.update(self._extract_mac_features(src, dst))
        
        # 3. SIGNAL FEATURES
        features.update(self._extract_signal_features(packet_data))
        
        # 4. PROTOCOL FEATURES
        features.update(self._extract_protocol_features(packet_data))
        
        # Add metadata
        features['src_mac'] = src
        features['dst_mac'] = dst
        features['timestamp'] = timestamp
        
        return features
        
    def _extract_temporal_features(self, src_mac, timestamp):
        """Extract time-based features"""
        features = {}
        
        # Get packet history for this MAC
        history = self.packet_timestamps[src_mac]
        history.append(timestamp)
        
        if len(history) < 2:
            # Not enough history yet
            features['packet_frequency'] = 0.0
            features['inter_arrival_time_mean'] = 0.0
            features['inter_arrival_time_std'] = 0.0
            features['burst_detected'] = 0
            features['packets_in_window'] = 1
        else:
            # Calculate time deltas
            deltas = []
            for i in range(len(history) - 1):
                delta = (history[i+1] - history[i]).total_seconds()
                deltas.append(delta)
            
            # Packet frequency (packets per second)
            window_packets = sum(1 for ts in history 
                               if (timestamp - ts).total_seconds() <= self.window_size)
            features['packets_in_window'] = window_packets
            features['packet_frequency'] = window_packets / self.window_size
            
            # Inter-arrival time statistics
            features['inter_arrival_time_mean'] = np.mean(deltas[-100:])
            features['inter_arrival_time_std'] = np.std(deltas[-100:])
            
            # Burst detection (sudden spike in packet rate)
            recent_rate = len([d for d in deltas[-10:] if d < 0.1])
            features['burst_detected'] = 1 if recent_rate > 5 else 0
            
        # Time of day (normalized 0-1)
        features['hour_of_day'] = timestamp.hour / 24.0
        
        return features
        
    def _extract_mac_features(self, src_mac, dst_mac):
        """Extract MAC address-based features"""
        features = {}
        
        # Check if source is randomized (locally administered bit)
        try:
            first_octet = int(src_mac.split(':')[0], 16)
            features['src_randomized'] = 1 if (first_octet & 0x02) else 0
        except:
            features['src_randomized'] = 0
            
        # Check if destination is broadcast
        features['dst_is_broadcast'] = 1 if dst_mac == 'ff:ff:ff:ff:ff:ff' else 0
        
        # Vendor/OUI analysis
        src_oui = ':'.join(src_mac.split(':')[:3]).upper()
        features['src_vendor_known'] = 1 if src_oui in self.oui_db else 0
        
        # Track unique targets per source
        self.target_counts[src_mac][dst_mac] += 1
        features['unique_targets'] = len(self.target_counts[src_mac])
        features['target_diversity'] = len(self.target_counts[src_mac]) / max(1, sum(self.target_counts[src_mac].values()))
        
        return features
        
    def _extract_signal_features(self, packet_data):
        """Extract signal strength features"""
        features = {}
        
        rssi = packet_data.get('rssi')
        src_mac = packet_data['src']
        
        if rssi is not None:
            features['rssi'] = rssi
            
            # Track RSSI history for variance
            history = self.mac_history[src_mac]
            rssi_values = [p.get('rssi') for p in history if p.get('rssi') is not None]
            
            if len(rssi_values) > 1:
                features['rssi_variance'] = np.var(rssi_values)
                features['rssi_mean'] = np.mean(rssi_values)
            else:
                features['rssi_variance'] = 0.0
                features['rssi_mean'] = rssi if rssi else -70.0
                
            # Proximity estimation (closer = stronger signal)
            features['proximity_estimate'] = self._rssi_to_distance(rssi)
        else:
            features['rssi'] = -70.0  # Default value
            features['rssi_variance'] = 0.0
            features['rssi_mean'] = -70.0
            features['proximity_estimate'] = 10.0
            
        # Store in history
        self.mac_history[src_mac].append(packet_data)
        
        return features
        
    def _extract_protocol_features(self, packet_data):
        """Extract 802.11 protocol features"""
        features = {}
        
        # Reason code (0x07 is most common for attacks)
        reason = packet_data.get('reason_code', 0)
        features['reason_code'] = reason
        features['reason_is_0x07'] = 1 if reason == 7 else 0
        
        # Sequence number
        seq = packet_data.get('seq_num', 0)
        features['sequence_number'] = seq
        
        # Frame type
        features['is_deauth'] = 1 if packet_data.get('type') == 'deauth' else 0
        
        return features
        
    def _rssi_to_distance(self, rssi, tx_power=20, path_loss_exponent=2.5):
        """
        Estimate distance from RSSI using log-distance path loss model
        
        Args:
            rssi: Received signal strength
            tx_power: Transmit power in dBm (default 20)
            path_loss_exponent: Environment-dependent (2-4)
            
        Returns:
            Estimated distance in meters
        """
        if rssi is None:
            return 10.0
            
        path_loss = tx_power - rssi
        distance = 10 ** ((path_loss - 40) / (10 * path_loss_exponent))
        return distance
        
    def get_feature_vector(self, features):
        """
        Convert feature dict to numpy array for ML models
        
        Args:
            features: Dictionary of extracted features
            
        Returns:
            Numpy array of feature values
        """
        # Define feature order (must match training)
        feature_names = [
            'packet_frequency',
            'inter_arrival_time_mean',
            'inter_arrival_time_std',
            'burst_detected',
            'packets_in_window',
            'hour_of_day',
            'src_randomized',
            'dst_is_broadcast',
            'src_vendor_known',
            'unique_targets',
            'target_diversity',
            'rssi',
            'rssi_variance',
            'rssi_mean',
            'proximity_estimate',
            'reason_code',
            'reason_is_0x07',
            'sequence_number',
            'is_deauth'
        ]
        
        # Extract values in order
        vector = [features.get(name, 0.0) for name in feature_names]
        return np.array(vector, dtype=np.float32)
        
    def get_feature_dataframe(self, feature_list):
        """
        Convert list of feature dicts to pandas DataFrame
        
        Args:
            feature_list: List of feature dictionaries
            
        Returns:
            pandas DataFrame
        """
        return pd.DataFrame(feature_list)
        
    def reset(self):
        """Clear all tracking history"""
        self.mac_history.clear()
        self.packet_timestamps.clear()
        self.target_counts.clear()
        logger.info('Feature extractor reset')


# Example usage / test
if __name__ == "__main__":
    from layer1_capture import PacketCapture
    import time
    
    # Initialize
    extractor = FeatureExtractor(window_size=60)
    
    # Test with mock packet data
    mock_packet = {
        'timestamp': datetime.now(),
        'src': '00:11:22:33:44:55',
        'dst': 'ff:ff:ff:ff:ff:ff',
        'bssid': '00:11:22:33:44:66',
        'type': 'deauth',
        'rssi': -65,
        'reason_code': 7,
        'seq_num': 1234
    }
    
    # Extract features
    features = extractor.extract_features(mock_packet)
    
    print("\n=== Extracted Features ===")
    for key, value in features.items():
        if key not in ['timestamp', 'src_mac', 'dst_mac']:
            print(f"{key}: {value}")
    
    # Get as numpy vector
    vector = extractor.get_feature_vector(features)
    print(f"\nFeature vector shape: {vector.shape}")
    print(f"Feature vector: {vector}")
