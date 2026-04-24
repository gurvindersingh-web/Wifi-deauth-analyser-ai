# WiFi Deauthentication Analyzer (Layers 1-4)

Modular real-time system for WiFi deauth/disassoc monitoring:

- Layer 1: `capture.py` (Scapy monitor-mode capture of 802.11 management frames)
- Layer 2: `preprocess.py` (structured parsing + deauth/disassoc filtering)
- Layer 3: `features.py` (stream feature engineering)
- Layer 4: `detector.py` (threshold rules + optional Isolation Forest)
- Runtime: `main.py` (stream pipeline, terminal alerts, JSONL logging)

## Features implemented

- Real-time packet capture with non-blocking queue handoff
- Parsed fields:
  - timestamp
  - source MAC
  - destination MAC
  - BSSID
  - frame subtype
  - RSSI (if available)
- Filtering to only deauthentication/disassociation frames
- Stream features:
  - packet rate per source MAC (1-second window)
  - unique destination count per source
  - signal strength variance
  - burst detection
  - frame frequency over sliding window
- Detection output:
  - `is_attack` (bool)
  - `severity` (0-1)
  - `reason`
- Optional webhook push for every attack alert (`--webhook-url`)

## Requirements

- Linux
- Python 3.10+
- WiFi adapter that supports monitor mode
- Root/sudo permissions for capture

Install Python dependencies:

```bash
pip install -r requirements.txt
```

## Monitor mode setup (example)

```bash
sudo airmon-ng check kill
sudo airmon-ng start wlan0
```

This usually creates `wlan0mon`.

## Run

Basic:

```bash
sudo python3 main.py -i wlan0mon
```

With custom thresholds and optional Isolation Forest:

```bash
sudo python3 main.py -i wlan0mon --threshold 20 --window 15 --enable-iforest --iforest-warmup 300

With webhook alert delivery:

```bash
sudo python3 main.py -i wlan0mon --webhook-url "https://thunder0123.app.n8n.cloud/webhook-test/8a37cb06-dc42-46e7-946a-0521f48f7ca8"
```
```

Fixed channel:

```bash
sudo python3 main.py -i wlan0mon -c 6
```

## Output

- Terminal alerts:

```text
[ALERT] src=aa:bb:cc:dd:ee:ff subtype=deauthentication severity=0.87 reason=packet rate 22.00/s exceeds threshold 15.00/s
```

- JSONL event logs written to `logs/events.jsonl` by default, with frame data, computed features, and detection result.
- If `--webhook-url` is set, each `is_attack=true` event is sent as JSON via HTTP POST.

## Notes

- Only monitor networks you own or are authorized to assess.
- The code is designed to be extensible: add new detector classes in `detector.py` and chain them in `main.py`.
