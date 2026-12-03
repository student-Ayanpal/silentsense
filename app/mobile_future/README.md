# Future Enhancement: Mobile App (Android / Flutter + TFLite)

Following our **Web-App-First** validation strategy, the mobile application will be developed as a future enhancement once the continuous ISL + emotion models are trained and validated on the Web App.

## Planned Mobile Targets (from Synopsis)
- **Framework:** Flutter + native Android Kotlin MediaPipe Tasks channel
- **On-Device Models:** Quantised TFLite (`float16` / `int8`, total ≤ 30 MB)
- **Latency Target:** ≤ 500 ms per update on a mid-range Android phone (≥ 4 GB RAM)
- **Offline Support:** Full offline sign recognition, emotion detection, template sentences, and TTS
