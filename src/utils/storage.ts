import {
  AnalyticsState,
  AppSettings,
  CustomGestureSample,
  SignDefinition,
  TranslationSession,
} from '../types/signspeak';

const KEYS = {
  HISTORY: 'signspeak_history_v1',
  ANALYTICS: 'signspeak_analytics_v1',
  SETTINGS: 'signspeak_settings_v1',
  CUSTOM_SIGNS: 'signspeak_custom_signs_v1',
  CUSTOM_SAMPLES: 'signspeak_custom_samples_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  selectedDeviceId: '',
  confidenceThreshold: 0.66,
  stabilityFrames: 3,
  duplicateCooldownMs: 1300,
  mirrorVideo: true,
  outputLanguage: 'en',
  autoSpeak: true,
  speechVoiceUri: '',
  speechRate: 1.0,
  speechVolume: 1.0,
  theme: 'navy',
};

export const DEFAULT_ANALYTICS: AnalyticsState = {
  totalHandsDetected: 0,
  successfulRecognitions: 0,
  unknownGestures: 0,
  lowConfidenceEvents: 0,
  signCounts: {},
  recentEvents: [],
  groundTruthTrials: [],
  totalActiveSeconds: 0,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota exceeded or restricted
  }
}

export function loadHistory(): TranslationSession[] {
  return safeRead<TranslationSession[]>(KEYS.HISTORY, []);
}

export function saveHistory(sessions: TranslationSession[]): void {
  safeWrite(KEYS.HISTORY, sessions.slice(0, 100));
}

export function loadAnalytics(): AnalyticsState {
  return { ...DEFAULT_ANALYTICS, ...safeRead<Partial<AnalyticsState>>(KEYS.ANALYTICS, {}) };
}

export function saveAnalytics(state: AnalyticsState): void {
  safeWrite(KEYS.ANALYTICS, {
    ...state,
    recentEvents: state.recentEvents.slice(0, 40),
    groundTruthTrials: state.groundTruthTrials.slice(0, 200),
  });
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...safeRead<Partial<AppSettings>>(KEYS.SETTINGS, {}) };
}

export function saveSettings(settings: AppSettings): void {
  safeWrite(KEYS.SETTINGS, settings);
}

export function loadCustomSigns(): SignDefinition[] {
  return safeRead<SignDefinition[]>(KEYS.CUSTOM_SIGNS, []);
}

export function saveCustomSigns(signs: SignDefinition[]): void {
  safeWrite(KEYS.CUSTOM_SIGNS, signs);
}

export function loadCustomSamples(): CustomGestureSample[] {
  return safeRead<CustomGestureSample[]>(KEYS.CUSTOM_SAMPLES, []);
}

export function saveCustomSamples(samples: CustomGestureSample[]): void {
  safeWrite(KEYS.CUSTOM_SAMPLES, samples);
}

export function clearAllLocalData(): void {
  Object.values(KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}
