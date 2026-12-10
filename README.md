# SignSpeak AI

**Real-Time Trilingual Sign Language Interpreter & Speech-to-Sign Assistant**

SignSpeak AI translates hand gestures from your webcam into natural sentences and spoken audio across **English**, **Kannada (ಕನ್ನಡ)**, and **Hindi (हिन्दी)** in real time. Powered by **MediaPipe Hand Landmarker** (21-point 3D hand tracking), **TensorFlow.js** custom neural classification, and **Gemini Neural Text-to-Speech** with resilient browser fallback, it bridges sign and spoken communication directly in the browser.

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![TensorFlow.js](https://img.shields.io/badge/TensorFlow.js-4.22-FF6F00?style=flat-square&logo=tensorflow&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks_Vision-0097A7?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=flat-square&logo=nodedotjs&logoColor=white)

---

## Key Features

- **Real-Time Webcam Hand Tracking**: Detects up to 2 hands at 21 landmarks per hand using MediaPipe Hand Landmarker with live skeleton overlays, mirror toggle, pause/resume, and automatic **Video Stream / Frame Capture** fallback.
- **Strict Gesture Classification & Unknown Gesture Protection**: Evaluates normalized 73-feature landmark vectors and per-finger extension/spread/tilt geometry with strict consistency penalties—ensuring unsupported hand poses cleanly report **Unknown Gesture** instead of misclassifying as greetings.
- **Instant Trilingual Sentence Composition**: Builds natural multi-word sentences in **English**, **Kannada (ಕನ್ನಡ)**, and **Hindi (हिन्दी)** with 2-sign and 3-sign grammar refinements (e.g., *"Hello, how are you? I am fine"*, *"Please give me water"*, *"Two glasses of water, please"*) and an always-visible full Kannada translation card.
- **Native Kannada & Multilingual Speech Output**:
  - **Auto-Speak on Recognition** speaks signs immediately upon recognition.
  - **Server-Side Neural TTS (`/api/tts`)** generates native Kannada (`kn-IN`), Hindi (`hi-IN`), and English WAV audio with automatic model failover (`gemini-3.8-flash-lite-tts` → `gemini-3.8-flash-tts`), in-memory + disk caching, and client Cache API persistence.
  - **Zero-Interruption Fallback**: Automatically switches to browser Web Speech synthesis with a custom Kannada syllable-to-phonetic mapper whenever offline or when free-tier API quotas are reached.
- **Custom TensorFlow.js Sign Trainer**: Capture 12-frame landmark bursts from your webcam, label signs in English, Kannada, and Hindi, and train a local neural MLP (`64 → Dropout 0.15 → 32 → Softmax`) persisted in `localStorage`.
- **Bidirectional Speech-to-Sign**: Speak (via browser Speech Recognition) or type in English, Kannada, or Hindi to convert spoken phrases into visual sign cards with animated hand posture guides.
- **Interactive Learning Lab & Live Practice**: Searchable sign dictionary across all 3 languages (including Romanized pronunciations) with an interactive webcam practice modal that scores posture accuracy.
- **Analytics, History & Custom Settings**: Tracks recognition accuracy, unknown/low-confidence ratios, top signs, active practice time, saved session replay, 3 themes (**Deep Navy**, **Obsidian**, **Light**), confidence thresholds, stability frames, and speech voice presets.

---

## Supported Sign Vocabulary

| Sign | Hand Posture | English | Kannada (ಕನ್ನಡ) | Hindi (हिन्दी) |
| :--- | :--- | :--- | :--- | :--- |
| **Hello, How are You?** | Open 5-finger palm, upright & spread | Hello, how are you? | ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಾ? | नमस्ते, आप कैसे हैं? |
| **I Am Fine** | Thumbs Up (4 fingers curled, thumb straight up) | I am fine | ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ | मैं ठीक हूँ |
| **Thank You** | Flat open hand, fingers pressed together | Thank you | ಧನ್ಯವಾದಗಳು | धन्यवाद |
| **Please** | 4 fingers open flat, thumb folded inward | Please | ದಯವಿಟ್ಟು | कृपया |
| **Sorry** | Relaxed tilted fist with thumb across fingers | Sorry | ಕ್ಷಮಿಸಿ | माफ़ कीजिए |
| **Yes** | Firm upright closed fist | Yes | ಹೌದು | हाँ |
| **No** | Index & middle pointed outward together | No | ಇಲ್ಲ | नहीं |
| **Bad** | Thumbs Down | Bad | ಚೆನ್ನಾಗಿಲ್ಲ | बुरा |
| **I Love You** | Thumb, index, and pinky extended | I love you | ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ | मैं तुमसे प्यार करता हूँ |
| **Peace** | Index & middle raised in a V shape | Peace | ಶಾಂತಿ | शांति |
| **Okay** | Thumb-index pinch ring, 3 fingers open | Okay | ಸರಿ | ठीक है |
| **Help** *(2 hands)* | Thumbs-up fist resting on opposite open palm | Help | ಸಹಾಯ ಮಾಡಿ | मदद |
| **Stop** *(2 hands)* | Flat hand edge brought down onto open palm | Stop | ದಯವಿಟ್ಟು ನಿಲ್ಲಿಸಿ | रुको |
| **Water** | Index, middle, and ring extended (W shape) | Water | ನೀರು | पानी |
| **Call** | Thumb & pinky extended outward (angled Y shape) | Call me | ನನಗೆ ಕರೆ ಮಾಡಿ | कॉल करें |
| **I / Me** | Index finger pointing upright | I | ನಾನು | मैं |
| **One – Four (1–4)** | Standard ASL finger counts 1 through 4 | One – Four | ಒಂದು – ನಾಲ್ಕು | एक – चार |
| **Letters A, L, C, Y** | Standard ASL fingerspelling poses | A, L, C, Y | ಎ, ಎಲ್, ಸಿ, ವೈ | ए, एल, सी, वाई |

> **Plus**: Train unlimited custom signs directly inside **Live Translation → Train Custom Sign**.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Computer Vision & ML**: `@mediapipe/tasks-vision` (Hand Landmarker), `@tensorflow/tfjs` (Client-side MLP + feature geometry scoring)
- **Backend & Speech**: Node.js 22+, Express, `@google/genai` (`gemini-3.8-flash-lite-tts` & `gemini-3.8-flash-tts` via `/api/tts`), Web Speech API (`speechSynthesis` & `SpeechRecognition`), Browser Cache API

---

## Project Structure

```text
.
├── index.html                  # HTML entry point & metadata
├── metadata.json               # App permissions & capabilities
├── package.json                # Dependencies and dev/build/start scripts
├── server.ts                   # Express server + Vite middleware + /api/tts neural TTS route
├── tsconfig.json               # TypeScript configuration
├── vite.config.ts              # Vite + Tailwind v4 configuration
├── public/                     # Static public assets
└── src/
    ├── App.tsx                 # App shell, navigation & local state orchestration
    ├── index.css               # Global Tailwind v4 styles
    ├── main.tsx                # React DOM root
    ├── components/
    │   ├── AnalyticsDashboard.tsx   # Accuracy, sign frequency & session metrics
    │   ├── HistoryModule.tsx        # Saved trilingual translation log & replay
    │   ├── HomeDashboard.tsx        # Status overview & module quick-launch
    │   ├── LearningModule.tsx       # Searchable dictionary & live camera practice modal
    │   ├── LiveInterpreter.tsx      # Real-time webcam recognition, HUD, trainer & composer
    │   ├── ReverseSpeechModule.tsx  # Speech/text-to-sign translator
    │   ├── SettingsModule.tsx       # Camera, thresholds, Kannada/English/Hindi voices & themes
    │   └── SignPoseSVG.tsx          # Dynamic SVG hand posture illustrations
    ├── data/
    │   └── vocabulary.ts       # Core 22 trilingual sign definitions & keywords
    ├── types/
    │   └── signspeak.ts        # Shared TypeScript interfaces
    ├── utils/
    │   ├── camera.ts           # Resilient webcam acquisition & error formatting
    │   ├── speech.ts           # Neural TTS client, Cache API, cooldown & Kannada phonetics
    │   ├── storage.ts          # localStorage persistence for settings, history & custom signs
    │   └── translator.ts       # Multi-sign grammar refinements & speech-to-sign matcher
    └── vision/
        ├── gestureClassifier.ts # 73-feature extractor, strict gates & TF.js custom MLP
        └── handTracker.ts       # MediaPipe Hand Landmarker wrapper & canvas overlay renderer
```

---

## Getting Started

### Prerequisites

- **Node.js 22+**
- **npm** (or `bun`)
- A **Gemini API key** (optional for basic browser fallback, required for server-side native Kannada/Hindi neural speech synthesis)

### Installation

```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
npm install
```

### Environment Variables

Create a `.env` file in the root directory based on `.env.example`:

```env
GEMINI_API_KEY="your_gemini_api_key_here"
PORT=3000
```

> **Note**: Keep `GEMINI_API_KEY` server-side only—never expose it in client code.

### Running Locally

Start the development server (Express API + Vite frontend on port `3000`):

```bash
npm run dev
```

Open `http://localhost:3000` in Chrome or Edge for full webcam and Web Speech support.

### Production Build & Start

```bash
npm run build
npm start
```

### Type Checking

```bash
npm run lint
```

---

## Privacy & Resilience

- **On-Device Vision**: Webcam frames are processed locally in your browser via MediaPipe and TensorFlow.js—video frames are never uploaded to any server.
- **Local Persistence**: Saved translation sessions, analytics, custom trained signs, and user preferences are stored locally in `localStorage`.
- **Quota-Safe Speech Caching**: Synthesized speech clips are deduplicated in flight and cached on server disk (`/tmp/signspeak-tts-cache`), server memory, and browser Cache API (`signspeak-tts-v1`), with automatic per-model cooldown and browser speech fallback if API limits are reached.
