# SilentSense

**A real-time, two-way communication bridge between Deaf and hearing people — using Indian Sign Language (ISL) recognition and facial emotion analysis.**

![Phase](https://img.shields.io/badge/Phase%201-Web%20App%20(Deaf%20%E2%86%92%20Hearing)-0D9488?style=for-the-badge)
![Future](https://img.shields.io/badge/Future%20Enhancement-Flutter%20%2B%20TFLite%20Mobile%20App-4F46E5?style=for-the-badge)
![Stack](https://img.shields.io/badge/Tech-React%20%7C%20TypeScript%20%7C%20MediaPipe-1E293B?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

---

## Overview

SilentSense bridges the communication gap between Deaf and hearing individuals without requiring a human interpreter. Our development strategy follows a **Web-App-First** approach to validate the real-time AI pipeline on laptops/browsers, followed by a **Mobile App (Android / Flutter + TFLite)** as a future enhancement.

### Development Roadmap
| Phase | Deliverable | Status |
| :--- | :--- | :--- |
| **Phase 1 (Current)** | **Web App — Deaf → Hearing:** Live webcam MediaPipe landmarks (hands, pose, face), real-time facial emotion detection (`neutral`, `positive`, `distressed`), interactive Quick Phrase Trainer + live DTW sign matching, confidence `"unsure"` safety rule, Daily & Hospital/Emergency modes, and Web Speech TTS. | **Active** |
| **Phase 2** | **ML & Continuous ISL + Two-Way Web:** Python BiGRU/CTC continuous ISL model trained on INCLUDE + custom signer-split datasets, Whisper STT + visual sign clips for **Hearing → Deaf**. | Planned |
| **Future Enhancement** | **Mobile App (Android):** Quantised TFLite models (≤ 30 MB, ≤ 500 ms latency) packaged in Flutter with offline-first Android support. | Planned |

---

## System Architecture (Phase 1: Deaf → Hearing)

```mermaid
flowchart LR
    A[Webcam Feed] --> B[MediaPipe Vision<br/>Hands + Pose + Face]
    B --> C[Sign Sequence Matcher<br/>Normalised Landmarks + DTW]
    B --> D[Facial Emotion Classifier<br/>Neutral / Positive / Distressed]
    C --> E[Late Fusion &<br/>Confidence Gate]
    D --> E
    E -->|Low Confidence| F["Unsure" Safety Fallback]
    E -->|High Confidence| G[Sentence Maker<br/>Daily / Hospital Templates]
    G --> H[Voice Output TTS +<br/>Live Caption UI]
```

---

## Repository Structure

```text
silentsense/
├── app/
│   ├── web/                  # Phase 1: React + Vite + TypeScript + MediaPipe Web App
│   └── mobile_future/        # Future Enhancement: Flutter + TFLite Android app plan
├── data/                     # Landmarks & labels (raw_videos/ excluded via .gitignore)
├── extract/                  # Phase 2 Python MediaPipe extraction & normalisation scripts
├── models/                   # Phase 2 BiGRU / CTC / Emotion MLP training scripts
├── fusion/                   # Late fusion, confidence thresholds & sentence templates
├── eval/                     # Signer-wise split, WER & latency evaluation tools
├── docs/
│   ├── FORMAT.md             # Frozen landmark array shapes & module handshakes
│   └── silentsense.pdf       # Full Project Synopsis & Prototype Plan
├── .gitignore
├── LICENSE
└── README.md
```

---

## Quick Start (Run Phase 1 Web App Locally)

### Prerequisites
- **Node.js** v18+ (tested on v24)
- **Chrome** or **Microsoft Edge** with webcam access

### Steps
```bash
cd app/web
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser and allow camera permissions.

### How to Demo to a Mentor
1. Click **Start Camera** to verify real-time MediaPipe tracking (Hands + Pose + Face skeleton overlay & live FPS).
2. Test **Facial Emotion Detection** by showing neutral, smiling (`positive`), or worried/frowning (`distressed`) expressions.
3. Open the **Quick Phrase Trainer**, record 2–3 quick samples for starter phrases (e.g., *"Hello"*, *"I need help"*, *"I have pain"*, *"Thank you"*), and perform them live to hear the fused sentence spoken aloud.
4. Toggle **Hospital / Emergency Mode** to highlight priority medical phrases and test the **`"unsure"`** safety fallback on unclear gestures.
5. *(Backup)* Use the **Demo Simulator** buttons to trigger any phrase + emotion combination instantaneously during presentations.

---

## Team CodeBlooded

**B.Tech (AI & ML) · Batch 2027**  
**St. Thomas' College of Engineering & Technology, Kolkata (MAKAUT)**

- **Member 1:** Sign Language & ML Research (`data/`, `models/sign_*`)
- **Member 2:** Computer Vision & Emotion (`extract/`, `models/emotion_*`, `fusion/fuse.py`)
- **Member 3:** Application & Two-Way Communication (`app/web/`, `app/mobile_future/`)
- **Member 4:** Backend, Deployment & Planning (`fusion/sentence_*`, `eval/`, `docs/`)
