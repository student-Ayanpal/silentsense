# Landmark Format & Module Handshakes (`FORMAT.md`)

This document freezes the data shapes and module interfaces across SilentSense (matching the Project Synopsis).

## 1. Landmark Feature Vector (Per Frame)
- **Left Hand:** 21 landmarks × `(x, y, z)` = 63 values
- **Right Hand:** 21 landmarks × `(x, y, z)` = 63 values
- **Upper-Body Pose:** Selected upper-body joints (shoulders, elbows, wrists) normalised relative to shoulder midpoint and scaled by shoulder width.
- **Face Emotion Features:** Selected brow, eye openness, mouth width/openness, mouth corners, and head-tilt ratios.

## 2. Module Handshakes
| From → To | Interface | Output |
| :--- | :--- | :--- |
| Vision → Sign | `extract_landmarks(frame)` | Normalised hand + pose feature vector |
| Sign → Fusion | `predict_sign(window)` | `(phrase_id, confidence)` |
| Emotion → Fusion | `predict_emotion(face)` | `(emotion_label, confidence)` in `{neutral, positive, distressed}` |
| Fusion → UI/TTS | `fuse(sign, emotion, mode)` | `{ sentence, rawPhrase, emotion, isUnsure, priority }` |

## 3. Safety Rule
If `sign.confidence < threshold` (default `0.55`), `fuse()` returns `"unsure"` instead of guessing, preventing false positives in **Hospital / Emergency** mode.
