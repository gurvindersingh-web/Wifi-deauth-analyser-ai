"""
Layer 3: Machine Learning Models
Anomaly detection, threat classification, and pattern prediction
"""

import numpy as np
import torch
import torch.nn as nn
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.preprocessing import StandardScaler
import joblib
import logging
from pathlib import Path

logger = logging.getLogger(__name__)


class LSTMPredictor(nn.Module):
    """LSTM network for attack pattern prediction"""
    
    def __init__(self, input_size=19, hidden_size=128, num_layers=2, output_size=1):
        super(LSTMPredictor, self).__init__()
        
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, output_size)
        self.sigmoid = nn.Sigmoid()
        
    def forward(self, x):
        # x shape: (batch, sequence, features)
        h0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        c0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        
        out, _ = self.lstm(x, (h0, c0))
        out = self.fc(out[:, -1, :])  # Take last timestep
        out = self.sigmoid(out)
        return out


class MLPipeline:
    """Complete ML pipeline for deauth attack detection"""
    
    def __init__(self, model_dir='models'):
        """
        Initialize ML pipeline
        
        Args:
            model_dir: Directory to save/load models
        """
        self.model_dir = Path(model_dir)
        self.model_dir.mkdir(exist_ok=True)
        
        # Initialize models
        self.isolation_forest = None
        self.random_forest = None
        self.lstm_model = None
        self.scaler = StandardScaler()
        
        # LSTM parameters
        self.sequence_length = 10  # Number of packets to consider
        self.feature_buffer = []
        
        logger.info('ML Pipeline initialized')
        
    def train_isolation_forest(self, X_normal, contamination=0.01):
        """
        Train unsupervised anomaly detection model
        
        Args:
            X_normal: Normal traffic features (numpy array)
            contamination: Expected proportion of anomalies
        """
        logger.info('Training Isolation Forest...')
        
        # Normalize features
        X_scaled = self.scaler.fit_transform(X_normal)
        
        # Train model
        self.isolation_forest = IsolationForest(
            contamination=contamination,
            n_estimators=100,
            max_samples=256,
            random_state=42,
            n_jobs=-1
        )
        self.isolation_forest.fit(X_scaled)
        
        logger.info('Isolation Forest training complete')
        
    def train_random_forest(self, X_train, y_train):
        """
        Train supervised threat classification model
        
        Args:
            X_train: Training features
            y_train: Labels (0=Low, 1=Medium, 2=High, 3=Critical)
        """
        logger.info('Training Random Forest Classifier...')
        
        # Normalize features
        X_scaled = self.scaler.transform(X_train)
        
        # Train model
        self.random_forest = RandomForestClassifier(
            n_estimators=100,
            max_depth=20,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1
        )
        self.random_forest.fit(X_scaled, y_train)
        
        logger.info('Random Forest training complete')
        
    def train_lstm(self, X_sequences, y_sequences, epochs=50, batch_size=32):
        """
        Train LSTM for pattern prediction
        
        Args:
            X_sequences: Sequence data (batch, sequence_length, features)
            y_sequences: Target labels
            epochs: Training epochs
            batch_size: Batch size
        """
        logger.info('Training LSTM model...')
        
        # Initialize model
        input_size = X_sequences.shape[2]
        self.lstm_model = LSTMPredictor(input_size=input_size)
        
        # Prepare data
        X_tensor = torch.FloatTensor(X_sequences)
        y_tensor = torch.FloatTensor(y_sequences)
        
        dataset = torch.utils.data.TensorDataset(X_tensor, y_tensor)
        dataloader = torch.utils.data.DataLoader(dataset, batch_size=batch_size, shuffle=True)
        
        # Training setup
        criterion = nn.BCELoss()
        optimizer = torch.optim.Adam(self.lstm_model.parameters(), lr=0.001)
        
        # Training loop
        self.lstm_model.train()
        for epoch in range(epochs):
            total_loss = 0
            for X_batch, y_batch in dataloader:
                optimizer.zero_grad()
                outputs = self.lstm_model(X_batch)
                loss = criterion(outputs, y_batch.unsqueeze(1))
                loss.backward()
                optimizer.step()
                total_loss += loss.item()
                
            if (epoch + 1) % 10 == 0:
                logger.info(f'Epoch [{epoch+1}/{epochs}], Loss: {total_loss/len(dataloader):.4f}')
                
        logger.info('LSTM training complete')
        
    def detect_anomaly(self, features):
        """
        Stage 1: Detect if packet is anomalous
        
        Args:
            features: Feature vector (numpy array)
            
        Returns:
            is_anomaly (bool), anomaly_score (float)
        """
        if self.isolation_forest is None:
            logger.warning('Isolation Forest not trained')
            return False, 0.0
            
        # Normalize and predict
        features_scaled = self.scaler.transform(features.reshape(1, -1))
        prediction = self.isolation_forest.predict(features_scaled)[0]
        score = self.isolation_forest.score_samples(features_scaled)[0]
        
        is_anomaly = (prediction == -1)
        anomaly_score = -score  # Higher = more anomalous
        
        return is_anomaly, anomaly_score
        
    def classify_threat(self, features):
        """
        Stage 2: Classify threat level
        
        Args:
            features: Feature vector (numpy array)
            
        Returns:
            threat_level (str), confidence (float)
        """
        if self.random_forest is None:
            logger.warning('Random Forest not trained')
            return 'Unknown', 0.0
            
        # Normalize and predict
        features_scaled = self.scaler.transform(features.reshape(1, -1))
        prediction = self.random_forest.predict(features_scaled)[0]
        probabilities = self.random_forest.predict_proba(features_scaled)[0]
        
        threat_levels = ['Low', 'Medium', 'High', 'Critical']
        threat_level = threat_levels[prediction]
        confidence = probabilities[prediction]
        
        return threat_level, confidence
        
    def predict_pattern(self, features):
        """
        Stage 3: Predict attack continuation using LSTM
        
        Args:
            features: Feature vector (numpy array)
            
        Returns:
            continuation_probability (float)
        """
        if self.lstm_model is None:
            logger.warning('LSTM model not trained')
            return 0.5
            
        # Add to buffer
        self.feature_buffer.append(features)
        
        # Keep only recent sequence
        if len(self.feature_buffer) > self.sequence_length:
            self.feature_buffer = self.feature_buffer[-self.sequence_length:]
            
        # Need full sequence
        if len(self.feature_buffer) < self.sequence_length:
            return 0.5
            
        # Prepare sequence
        sequence = np.array(self.feature_buffer)
        sequence_tensor = torch.FloatTensor(sequence).unsqueeze(0)
        
        # Predict
        self.lstm_model.eval()
        with torch.no_grad():
            output = self.lstm_model(sequence_tensor)
            probability = output.item()
            
        return probability
        
    def analyze_attack(self, features):
        """
        Complete 3-stage analysis pipeline
        
        Args:
            features: Feature vector (numpy array)
            
        Returns:
            dict with analysis results
        """
        result = {
            'is_anomaly': False,
            'anomaly_score': 0.0,
            'threat_level': 'None',
            'threat_confidence': 0.0,
            'continuation_probability': 0.0
        }
        
        # Stage 1: Anomaly detection
        is_anomaly, anomaly_score = self.detect_anomaly(features)
        result['is_anomaly'] = is_anomaly
        result['anomaly_score'] = anomaly_score
        
        # Stage 2: Only classify if anomaly detected
        if is_anomaly:
            threat_level, confidence = self.classify_threat(features)
            result['threat_level'] = threat_level
            result['threat_confidence'] = confidence
            
            # Stage 3: Pattern prediction
            continuation_prob = self.predict_pattern(features)
            result['continuation_probability'] = continuation_prob
            
        return result
        
    def save_models(self):
        """Save all trained models to disk"""
        if self.isolation_forest:
            joblib.dump(self.isolation_forest, self.model_dir / 'isolation_forest.pkl')
            logger.info('Saved Isolation Forest')
            
        if self.random_forest:
            joblib.dump(self.random_forest, self.model_dir / 'random_forest.pkl')
            logger.info('Saved Random Forest')
            
        if self.scaler:
            joblib.dump(self.scaler, self.model_dir / 'scaler.pkl')
            logger.info('Saved Scaler')
            
        if self.lstm_model:
            torch.save(self.lstm_model.state_dict(), self.model_dir / 'lstm_model.pt')
            logger.info('Saved LSTM model')
            
    def load_models(self):
        """Load trained models from disk"""
        try:
            self.isolation_forest = joblib.load(self.model_dir / 'isolation_forest.pkl')
            logger.info('Loaded Isolation Forest')
        except:
            logger.warning('Could not load Isolation Forest')
            
        try:
            self.random_forest = joblib.load(self.model_dir / 'random_forest.pkl')
            logger.info('Loaded Random Forest')
        except:
            logger.warning('Could not load Random Forest')
            
        try:
            self.scaler = joblib.load(self.model_dir / 'scaler.pkl')
            logger.info('Loaded Scaler')
        except:
            logger.warning('Could not load Scaler')
            
        try:
            input_size = 19  # Must match training
            self.lstm_model = LSTMPredictor(input_size=input_size)
            self.lstm_model.load_state_dict(torch.load(self.model_dir / 'lstm_model.pt'))
            self.lstm_model.eval()
            logger.info('Loaded LSTM model')
        except:
            logger.warning('Could not load LSTM model')


# Example usage / test
if __name__ == "__main__":
    # Initialize pipeline
    pipeline = MLPipeline(model_dir='models')
    
    # Generate synthetic training data
    print("Generating synthetic training data...")
    
    # Normal traffic (low frequency, random patterns)
    X_normal = np.random.randn(1000, 19) * 0.5
    
    # Attack traffic (high frequency, specific patterns)
    X_attack = np.random.randn(500, 19) * 2.0
    X_attack[:, 0] = np.random.uniform(10, 50, 500)  # High packet frequency
    
    # Labels: 0=Low, 1=Medium, 2=High, 3=Critical
    y_train = np.concatenate([
        np.zeros(250),      # Low threat
        np.ones(100),       # Medium
        np.ones(100) * 2,   # High
        np.ones(50) * 3     # Critical
    ])
    X_train = np.vstack([X_normal[:250], X_attack])
    
    # Train models
    print("\nTraining Isolation Forest...")
    pipeline.train_isolation_forest(X_normal)
    
    print("Training Random Forest...")
    pipeline.train_random_forest(X_train, y_train)
    
    print("Training LSTM...")
    # Create sequences for LSTM
    X_seq = np.random.randn(100, 10, 19)  # 100 sequences, length 10
    y_seq = np.random.randint(0, 2, 100)  # Binary: attack continues or not
    pipeline.train_lstm(X_seq, y_seq, epochs=20)
    
    # Save models
    print("\nSaving models...")
    pipeline.save_models()
    
    # Test inference
    print("\nTesting inference...")
    test_feature = np.random.randn(19)
    result = pipeline.analyze_attack(test_feature)
    
    print("\n=== Analysis Result ===")
    for key, value in result.items():
        print(f"{key}: {value}")
