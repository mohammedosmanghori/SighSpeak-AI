export type SpeechLanguage = 'en' | 'kn' | 'hi';

export type NavModule =
  | 'dashboard'
  | 'live'
  | 'reverse'
  | 'learn'
  | 'analytics'
  | 'history'
  | 'settings';

export type SignCategory =
  | 'greetings'
  | 'everyday'
  | 'expressions'
  | 'alphabet'
  | 'numbers';

export type FingerState = 'open' | 'half' | 'closed';

export interface HandPoseVisual {
  thumb: FingerState;
  index: FingerState;
  middle: FingerState;
  ring: FingerState;
  pinky: FingerState;
  palm: 'front' | 'side' | 'down' | 'fist';
  motion?: 'wave' | 'forward' | 'circle' | 'tap' | 'down' | 'none';
  twoHands?: boolean;
  spread?: boolean;
  thumbDirection?: 'up' | 'down' | 'side' | 'in';
}

export interface SignTranslationSet {
  en: string;
  kn: string;
  knRoman: string;
  hi: string;
  hiRoman: string;
}

export interface SignDefinition {
  id: string;
  name: string;
  category: SignCategory;
  translations: SignTranslationSet;
  description: string;
  handRequirement: 'one-hand' | 'two-hand';
  visual: HandPoseVisual;
  keywords: {
    en: string[];
    kn: string[];
    hi: string[];
  };
  isCustom?: boolean;
}

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export type RecognitionStatus =
  | 'idle'
  | 'loading_model'
  | 'no_hand'
  | 'detecting'
  | 'recognized'
  | 'low_confidence'
  | 'unknown_gesture'
  | 'paused'
  | 'error';

export interface RecognitionPrediction {
  signId: string | null;
  label: string;
  confidence: number; // 0 to 1
  status: RecognitionStatus;
  topCandidateName: string | null;
  topCandidateConfidence: number;
  handCount: number;
  handedness: string[];
  classifierSource: 'tfjs-neural' | 'geometric-tfjs' | 'none';
}

export interface RecognizedToken {
  uid: string;
  signId: string;
  wordEn: string;
  wordKn: string;
  wordHi: string;
  confidence: number;
  timestamp: number;
  isPunctuation?: boolean;
}

export interface TranslationSession {
  id: string;
  timestamp: number;
  tokens: RecognizedToken[];
  sentenceEn: string;
  sentenceKn: string;
  sentenceHi: string;
  gestureCount: number;
  avgConfidence: number;
  durationSec: number;
  primaryLanguage: SpeechLanguage;
}

export interface CustomGestureSample {
  id: string;
  signId: string;
  features: number[];
  createdAt: number;
}

export interface GroundTruthTrial {
  targetSignId: string;
  predictedSignId: string | null;
  correct: boolean;
  confidence: number;
  timestamp: number;
}

export interface AnalyticsState {
  totalHandsDetected: number;
  successfulRecognitions: number;
  unknownGestures: number;
  lowConfidenceEvents: number;
  signCounts: Record<string, number>;
  recentEvents: Array<{
    id: string;
    label: string;
    confidence: number;
    outcome: 'recognized' | 'unknown' | 'low_confidence';
    timestamp: number;
  }>;
  groundTruthTrials: GroundTruthTrial[];
  totalActiveSeconds: number;
}

export type InterfaceTheme = 'navy' | 'obsidian' | 'light';

export interface AppSettings {
  selectedDeviceId: string;
  confidenceThreshold: number; // 0.50 to 0.95
  stabilityFrames: number; // 2 to 10
  duplicateCooldownMs: number; // 800 to 3500
  mirrorVideo: boolean;
  outputLanguage: SpeechLanguage;
  autoSpeak: boolean;
  speechVoiceUri: string;
  speechRate: number; // 0.5 to 2.0
  speechVolume: number; // 0 to 1
  theme: InterfaceTheme;
}
