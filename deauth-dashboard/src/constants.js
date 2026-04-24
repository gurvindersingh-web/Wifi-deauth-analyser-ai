export const N8N_WEBHOOK_URL = 'https://thunder098.app.n8n.cloud/webhook-test/8a37cb06-dc42-46e7-946a-0521f48f7ca8';

export const SEV = {
  CRITICAL: { color: '#e24b4a', bg: 'rgba(226,75,74,0.12)', border: 'rgba(226,75,74,0.3)', label: 'CRIT', glow: '0 0 12px rgba(226,75,74,0.25)' },
  HIGH:     { color: '#ef9f27', bg: 'rgba(239,159,39,0.12)', border: 'rgba(239,159,39,0.3)', label: 'HIGH', glow: '0 0 12px rgba(239,159,39,0.2)' },
  MEDIUM:   { color: '#fac775', bg: 'rgba(250,199,117,0.08)', border: 'rgba(250,199,117,0.2)', label: 'MED',  glow: 'none' },
  LOW:      { color: '#1d9e75', bg: 'rgba(29,158,117,0.08)',  border: 'rgba(29,158,117,0.2)',  label: 'LOW',  glow: 'none' },
};

export const MOCK_MACS = [
  'DE:AD:BE:EF:00:01',
  'CA:FE:BA:BE:00:02',
  'F0:0D:CA:FE:00:03',
  'BE:EF:CA:FE:00:04',
  'AA:BB:CC:DD:EE:FF',
  '11:22:33:44:55:66',
];

export const MOCK_TARGETS = [
  'HomeNet_5G',
  'CorpWiFi',
  'GuestAP',
  'IoT_Hub',
  'Broadcast',
  'Router_Admin',
];

export const MOCK_ATTACKS = [
  'Deauth Flood',
  'Disassoc Burst',
  'Auth DoS',
  'Beacon Flood',
  'PMKID Attack',
  'Deauth+Disassoc Combined',
];

export const N8N_NODES = [
  { id: 'webhook',   label: 'Webhook Intake',  desc: 'POST receiver' },
  { id: 'dedup',     label: 'Dedup Engine',    desc: '1-min window' },
  { id: 'classify',  label: 'Quick Classify',  desc: 'threshold rules' },
  { id: 'ai',        label: 'AI Analyzer',     desc: 'GPT-4o-mini' },
  { id: 'correlate', label: 'Correlator',      desc: 'incident merge' },
  { id: 'ssh',       label: 'SSH Blocker',     desc: 'iptables exec' },
  { id: 'telegram',  label: 'Telegram Alert',  desc: 'push notify' },
  { id: 'cron',      label: 'Cron Monitor',    desc: '1-min heartbeat' },
];
