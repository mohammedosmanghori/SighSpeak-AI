import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Check,
  Copy,
  Download,
  FlipHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  SwitchCamera,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import {
  AppSettings,
  CustomGestureSample,
  NormalizedLandmark,
  RecognitionPrediction,
  RecognizedToken,
  SignDefinition,
  SpeechLanguage,
  TranslationSession,
} from '../types/signspeak';
import { composeTrilingualSentence, LANGUAGE_META } from '../utils/translator';
import {
  formatVoiceOptionLabel,
  getVoicePresetLanguage,
  hasNativeVoiceForLanguage,
  isSpeechSynthesisSupported,
  pauseSpeech,
  resumeSpeech,
  sortSpeechVoices,
  speakText,
  speakTrilingualSequence,
  stopSpeech,
  VOICE_PRESET_EN,
  VOICE_PRESET_HI,
  VOICE_PRESET_KN,
} from '../utils/speech';
import { drawHandLandmarksOverlay, MediaPipeHandTracker } from '../vision/handTracker';
import { extractFeatureVector, TFJSGestureClassifier } from '../vision/gestureClassifier';
import {
  acquireWebcamStream,
  attachStreamToVideo,
  formatCameraErrorMessage,
} from '../utils/camera';

interface LiveInterpreterProps {
  tracker: MediaPipeHandTracker;
  classifier: TFJSGestureClassifier;
  vocabulary: SignDefinition[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onCameraStateChange: (active: boolean, ready: boolean) => void;
  onRecordAnalytics: (outcome: 'recognized' | 'unknown' | 'low_confidence', label: string, confidence: number, signId?: string) => void;
  onAddActiveSeconds: (sec: number) => void;
  onSaveSession: (session: TranslationSession) => void;
  onAddCustomSign: (sign: SignDefinition, samples: CustomGestureSample[]) => Promise<void>;
}

const EMPTY_PREDICTION: RecognitionPrediction = {
  signId: null,
  label: 'Camera Standby',
  confidence: 0,
  status: 'idle',
  topCandidateName: null,
  topCandidateConfidence: 0,
  handCount: 0,
  handedness: [],
  classifierSource: 'none',
};

export const LiveInterpreter: React.FC<LiveInterpreterProps> = ({
  tracker,
  classifier,
  vocabulary,
  settings,
  onUpdateSettings,
  onCameraStateChange,
  onRecordAnalytics,
  onAddActiveSeconds,
  onSaveSession,
  onAddCustomSign,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  // Stabilization & duplicate suppression refs
  const streakRef = useRef<{ signId: string | null; count: number; missedFrames: number }>({
    signId: null,
    count: 0,
    missedFrames: 0,
  });
  const lastCommittedRef = useRef<{ signId: string | null; timestamp: number }>({
    signId: null,
    timestamp: 0,
  });
  const lastAnalyticsTickRef = useRef<number>(0);
  const latestLandmarksRef = useRef<NormalizedLandmark[][]>([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [modelReady, setModelReady] = useState(() => tracker.isReady());
  const [paused, setPaused] = useState(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelStatusText, setModelStatusText] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [prediction, setPrediction] = useState<RecognitionPrediction>(EMPTY_PREDICTION);
  const [runtimeMode, setRuntimeMode] = useState<'IMAGE' | 'VIDEO'>('IMAGE');
  const [visionWarning, setVisionWarning] = useState<string | null>(null);
  const consecutiveDetectErrsRef = useRef(0);

  // Text conversion state
  const [tokens, setTokens] = useState<RecognizedToken[]>([]);
  const [viewMode, setViewMode] = useState<SpeechLanguage | 'all'>(settings.outputLanguage);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const sessionStartRef = useRef<number | null>(null);

  // Speech output state
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechInfo, setSpeechInfo] = useState<string | null>(null);
  const [lastSpokenText, setLastSpokenText] = useState<{
    text: string;
    lang: SpeechLanguage;
    phonetic?: string;
  } | null>(null);

  const sortedVoices = useMemo(() => sortSpeechVoices(voices), [voices]);
  const hasNativeKn = useMemo(() => hasNativeVoiceForLanguage(voices, 'kn'), [voices]);
  const hasNativeEn = useMemo(() => hasNativeVoiceForLanguage(voices, 'en'), [voices]);
  const hasNativeHi = useMemo(() => hasNativeVoiceForLanguage(voices, 'hi'), [voices]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;

  // Custom sign trainer state
  const [showTrainer, setShowTrainer] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customKn, setCustomKn] = useState('');
  const [customHi, setCustomHi] = useState('');
  const [recordedSamples, setRecordedSamples] = useState<number[][]>([]);
  const [recordingSample, setRecordingSample] = useState(false);
  const [trainingBusy, setTrainingBusy] = useState(false);
  const [trainerMessage, setTrainerMessage] = useState<string | null>(null);

  const sentences = useMemo(() => composeTrilingualSentence(tokens, vocabulary), [tokens, vocabulary]);

  // Enumerate cameras and speech voices
  useEffect(() => {
    const refreshDevices = async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === 'videoinput'));
      } catch {
        // ignore
      }
    };
    refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices);

    const loadVoices = () => {
      if (isSpeechSynthesisSupported()) {
        setVoices(window.speechSynthesis.getVoices());
      }
    };
    loadVoices();
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
      if (isSpeechSynthesisSupported()) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      }
    };
  }, []);

  // Track active camera session seconds for Analytics
  useEffect(() => {
    if (!cameraActive || paused) return;
    const interval = window.setInterval(() => {
      onAddActiveSeconds(1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [cameraActive, paused, onAddActiveSeconds]);

  const onCameraStateChangeRef = useRef(onCameraStateChange);
  onCameraStateChangeRef.current = onCameraStateChange;

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    latestLandmarksRef.current = [];
    setCameraActive(false);
    setCameraStarting(false);
    setPaused(false);
    setPrediction(EMPTY_PREDICTION);
    onCameraStateChangeRef.current(false, tracker.isReady());
  }, [tracker]);

  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;

  useEffect(() => {
    return () => {
      stopCameraRef.current();
      stopSpeech();
    };
  }, []);

  const startCamera = useCallback(
    async (deviceIdOverride?: string) => {
      setCameraError(null);
      setVisionWarning(null);
      stopCamera();
      setCameraStarting(true);

      try {
        // 1. Open webcam immediately
        const targetDeviceId = deviceIdOverride ?? settings.selectedDeviceId;
        const stream = await acquireWebcamStream(targetDeviceId);
        streamRef.current = stream;

        setCameraActive(true);
        setCameraStarting(false);

        if (videoRef.current) {
          await attachStreamToVideo(videoRef.current, stream);
        }

        // Refresh device list after permission is granted
        try {
          const updatedList = await navigator.mediaDevices.enumerateDevices();
          setDevices(updatedList.filter((d) => d.kind === 'videoinput'));
        } catch {
          // ignore enumerate errors
        }

        if (!sessionStartRef.current) {
          sessionStartRef.current = Date.now();
        }

        onCameraStateChangeRef.current(true, tracker.isReady());

        // 2. Initialize MediaPipe HandLandmarker while live video is already visible
        if (!tracker.isReady()) {
          setModelLoading(true);
          setPrediction({
            ...EMPTY_PREDICTION,
            status: 'loading_model',
            label: 'Loading Vision Engine',
          });
          try {
            await tracker.initialize((msg) => setModelStatusText(msg));
            setModelReady(true);
            setModelStatusText('');
            onCameraStateChangeRef.current(true, true);
          } catch (visionErr) {
            setVisionWarning(
              visionErr instanceof Error
                ? `Vision model failed to load: ${visionErr.message}`
                : 'Vision model failed to load.'
            );
          } finally {
            setModelLoading(false);
          }
        } else {
          setModelReady(true);
        }
      } catch (err) {
        setCameraStarting(false);
        setCameraActive(false);
        setModelLoading(false);
        onCameraStateChangeRef.current(false, tracker.isReady());
        setCameraError(formatCameraErrorMessage(err));
        setPrediction({
          ...EMPTY_PREDICTION,
          status: 'error',
          label: 'Camera Error',
        });
      }
    },
    [settings.selectedDeviceId, stopCamera, tracker]
  );

  // Auto-open camera when navigating to Live Sign Recognition
  useEffect(() => {
    void startCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time detection loop
  useEffect(() => {
    if (!cameraActive || paused || !modelReady) {
      if (paused && canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      return;
    }

    let cancelled = false;

    const runLoop = async (now: number) => {
      if (cancelled) return;

      // Target ~20-24 FPS processing to keep CPU smooth and responsive
      if (now - lastFrameTimeRef.current >= 42) {
        lastFrameTimeRef.current = now;
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
          try {
            const output = await tracker.detect(video);
            if (cancelled) return;

            consecutiveDetectErrsRef.current = 0;
            setVisionWarning(null);
            setRuntimeMode(output.runtimeMode);
            latestLandmarksRef.current = output.landmarks;

            drawHandLandmarksOverlay(
              canvas,
              video,
              output.landmarks,
              output.handedness,
              settings.mirrorVideo
            );

            const pred = classifier.classify(
              output.landmarks,
              output.handedness,
              vocabulary,
              settings.confidenceThreshold
            );

            setPrediction(pred);

            // Analytics logging throttled to ~1.2s per event so metrics reflect genuine gestures, not raw FPS spam
            if (pred.handCount > 0 && now - lastAnalyticsTickRef.current >= 1200) {
              if (pred.status === 'unknown_gesture') {
                lastAnalyticsTickRef.current = now;
                onRecordAnalytics('unknown', 'Unknown Gesture', pred.confidence);
              } else if (pred.status === 'low_confidence') {
                lastAnalyticsTickRef.current = now;
                onRecordAnalytics('low_confidence', pred.topCandidateName || 'Low Confidence', pred.confidence);
              }
            }

            // Temporal stability + frame-hold tolerance (1 missed frame doesn't reset streak)
            if (pred.status === 'recognized' && pred.signId) {
              if (streakRef.current.signId === pred.signId) {
                streakRef.current.count += 1;
                streakRef.current.missedFrames = 0;
              } else {
                streakRef.current = { signId: pred.signId, count: 1, missedFrames: 0 };
              }

              if (streakRef.current.count >= settings.stabilityFrames) {
                const timeSinceCommit = now - lastCommittedRef.current.timestamp;
                const sameAsLast = lastCommittedRef.current.signId === pred.signId;

                if (!sameAsLast || timeSinceCommit >= settings.duplicateCooldownMs) {
                  const matchedDef = vocabulary.find((v) => v.id === pred.signId);
                  if (matchedDef) {
                    lastCommittedRef.current = { signId: pred.signId, timestamp: now };
                    lastAnalyticsTickRef.current = now;
                    onRecordAnalytics('recognized', matchedDef.name, pred.confidence, matchedDef.id);

                    setTokens((prev) => [
                      ...prev,
                      {
                        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                        signId: matchedDef.id,
                        wordEn: matchedDef.translations.en,
                        wordKn: matchedDef.translations.kn,
                        wordHi: matchedDef.translations.hi,
                        confidence: pred.confidence,
                        timestamp: Date.now(),
                      },
                    ]);

                    // Immediately speak the recognized gesture aloud when Auto-Speak is enabled
                    const curSettings = settingsRef.current;
                    if (curSettings.autoSpeak) {
                      const targetLang: SpeechLanguage =
                        viewModeRef.current === 'all'
                          ? curSettings.outputLanguage
                          : viewModeRef.current;
                      const spokenWord =
                        targetLang === 'kn'
                          ? matchedDef.translations.kn
                          : targetLang === 'hi'
                          ? matchedDef.translations.hi
                          : matchedDef.translations.en;
                      const phoneticWord =
                        targetLang === 'kn'
                          ? matchedDef.translations.knRoman
                          : targetLang === 'hi'
                          ? matchedDef.translations.hiRoman
                          : undefined;

                      setLastSpokenText({
                        text: spokenWord,
                        lang: targetLang,
                        phonetic: phoneticWord,
                      });
                      setSpeechError(null);
                      setSpeechInfo(null);
                      speakText({
                        text: spokenWord,
                        fallbackPhoneticText: phoneticWord,
                        language: targetLang,
                        voiceUri: curSettings.speechVoiceUri,
                        rate: curSettings.speechRate,
                        volume: curSettings.speechVolume,
                        onStart: () => {
                          setSpeaking(true);
                          setSpeechPaused(false);
                        },
                        onEnd: () => {
                          setSpeaking(false);
                          setSpeechPaused(false);
                        },
                        onInfo: (info) => setSpeechInfo(info),
                        onError: (msg) => {
                          setSpeechError(msg);
                          setSpeaking(false);
                          setSpeechPaused(false);
                        },
                      });
                    }
                  }
                }
              }
            } else {
              streakRef.current.missedFrames += 1;
              if (streakRef.current.missedFrames > 2) {
                streakRef.current = { signId: null, count: 0, missedFrames: 0 };
              }
            }
          } catch (err) {
            consecutiveDetectErrsRef.current += 1;
            if (consecutiveDetectErrsRef.current >= 5) {
              setVisionWarning(
                err instanceof Error
                  ? `Hand detection warning: ${err.message}`
                  : 'Frame processing encountered an error.'
              );
            }
          }
        }
      }

      if (!cancelled) {
        rafRef.current = requestAnimationFrame(runLoop);
      }
    };

    rafRef.current = requestAnimationFrame(runLoop);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    cameraActive,
    paused,
    modelReady,
    tracker,
    classifier,
    vocabulary,
    settings.confidenceThreshold,
    settings.stabilityFrames,
    settings.duplicateCooldownMs,
    settings.mirrorVideo,
    onRecordAnalytics,
  ]);

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIdx = devices.findIndex((d) => d.deviceId === settings.selectedDeviceId);
    const nextIdx = (currentIdx + 1) % devices.length;
    const nextId = devices[nextIdx].deviceId;
    onUpdateSettings({ selectedDeviceId: nextId });
    if (cameraActive) {
      startCamera(nextId);
    }
  };

  const addPunctuation = (mark: '.' | ',' | '?' | '!') => {
    if (tokens.length === 0) return;
    setTokens((prev) => [
      ...prev,
      {
        uid: `punc-${Date.now()}`,
        signId: `punc_${mark}`,
        wordEn: mark,
        wordKn: mark,
        wordHi: mark,
        confidence: 1,
        timestamp: Date.now(),
        isPunctuation: true,
      },
    ]);
  };

  const handleUndo = () => {
    setTokens((prev) => prev.slice(0, -1));
  };

  const handleClearSentence = () => {
    setTokens([]);
    lastCommittedRef.current = { signId: null, timestamp: 0 };
  };

  const activeTextForSpeech = (lang: SpeechLanguage): string => {
    if (lang === 'kn') return sentences.kn;
    if (lang === 'hi') return sentences.hi;
    return sentences.en;
  };

  const handleCopy = async () => {
    const content =
      viewMode === 'all'
        ? `English: ${sentences.en}\nKannada: ${sentences.kn}\nHindi: ${sentences.hi}`
        : activeTextForSpeech(viewMode);
    if (!content.trim()) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadTxt = () => {
    if (!sentences.en) return;
    const body = [
      'SignSpeak AI — Translation Transcript',
      `Timestamp: ${new Date().toLocaleString()}`,
      `Gestures Recognized: ${tokens.filter((t) => !t.isPunctuation).length}`,
      '',
      `English: ${sentences.en}`,
      `Kannada (ಕನ್ನಡ): ${sentences.kn}`,
      `Hindi (हिन्दी): ${sentences.hi}`,
    ].join('\n');

    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signspeak-translation-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCurrentSession = () => {
    const gestureTokens = tokens.filter((t) => !t.isPunctuation);
    if (gestureTokens.length === 0) return;

    const avgConf =
      gestureTokens.reduce((acc, t) => acc + t.confidence, 0) / gestureTokens.length;
    const durationSec = sessionStartRef.current
      ? Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000))
      : gestureTokens.length * 2;

    onSaveSession({
      id: `sess-${Date.now()}`,
      timestamp: Date.now(),
      tokens,
      sentenceEn: sentences.en,
      sentenceKn: sentences.kn,
      sentenceHi: sentences.hi,
      gestureCount: gestureTokens.length,
      avgConfidence: avgConf,
      durationSec,
      primaryLanguage: viewMode === 'all' ? settings.outputLanguage : viewMode,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const triggerSpeak = (lang: SpeechLanguage, customText?: string) => {
    const text = customText ?? activeTextForSpeech(lang);
    const fallbackPhonetic =
      lang === 'kn' ? sentences.knRoman : lang === 'hi' ? sentences.hiRoman : undefined;

    setSpeechError(null);
    setSpeechInfo(null);
    if (!text.trim()) {
      setSpeechError('Recognize at least one sign before speaking.');
      return;
    }

    setLastSpokenText({
      text,
      lang,
      phonetic: customText ? lastSpokenText?.phonetic : fallbackPhonetic,
    });
    speakText({
      text,
      fallbackPhoneticText: customText ? lastSpokenText?.phonetic : fallbackPhonetic,
      language: lang,
      voiceUri: settings.speechVoiceUri,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      onStart: () => {
        setSpeaking(true);
        setSpeechPaused(false);
      },
      onEnd: () => {
        setSpeaking(false);
        setSpeechPaused(false);
      },
      onInfo: (info) => setSpeechInfo(info),
      onError: (msg) => {
        setSpeechError(msg);
        setSpeaking(false);
        setSpeechPaused(false);
      },
    });
  };

  const triggerSpeakAll = () => {
    setSpeechError(null);
    setSpeechInfo(null);
    if (!sentences.en.trim()) {
      setSpeechError('Recognize at least one sign before speaking.');
      return;
    }
    speakTrilingualSequence(
      [
        { text: sentences.en, language: 'en' },
        { text: sentences.kn, fallbackPhoneticText: sentences.knRoman, language: 'kn' },
        { text: sentences.hi, fallbackPhoneticText: sentences.hiRoman, language: 'hi' },
      ],
      {
        voiceUri: settings.speechVoiceUri,
        rate: settings.speechRate,
        volume: settings.speechVolume,
        onStart: () => {
          setSpeaking(true);
          setSpeechPaused(false);
        },
        onEnd: () => {
          setSpeaking(false);
          setSpeechPaused(false);
        },
        onInfo: (info) => setSpeechInfo(info),
        onError: (msg) => {
          setSpeechError(msg);
          setSpeaking(false);
          setSpeechPaused(false);
        },
      }
    );
  };

  // Custom sign sample capture
  const handleRecordSampleBurst = () => {
    if (!cameraActive || latestLandmarksRef.current.length === 0) {
      setTrainerMessage('Show your hand clearly in front of the live camera first.');
      return;
    }
    setTrainerMessage(null);
    setRecordingSample(true);
    const collected: number[][] = [];
    let count = 0;

    const timer = window.setInterval(() => {
      if (latestLandmarksRef.current.length > 0) {
        collected.push(extractFeatureVector(latestLandmarksRef.current[0]));
        count += 1;
      }
      if (count >= 12) {
        window.clearInterval(timer);
        setRecordedSamples((prev) => [...prev, ...collected]);
        setRecordingSample(false);
      }
    }, 90);
  };

  const handleTrainCustomSign = async () => {
    const cleanName = customName.trim();
    if (!cleanName || recordedSamples.length < 10) {
      setTrainerMessage('Enter a sign name and capture at least 10 landmark samples.');
      return;
    }
    setTrainingBusy(true);
    setTrainerMessage('Training TensorFlow.js neural layer...');
    try {
      const signId = `custom_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`;
      const newSign: SignDefinition = {
        id: signId,
        name: cleanName,
        category: 'everyday',
        translations: {
          en: cleanName,
          kn: customKn.trim() || cleanName,
          knRoman: customKn.trim() || cleanName,
          hi: customHi.trim() || cleanName,
          hiRoman: customHi.trim() || cleanName,
        },
        description: `Custom trained gesture (${recordedSamples.length} landmark samples).`,
        handRequirement: 'one-hand',
        visual: {
          thumb: 'open',
          index: 'open',
          middle: 'open',
          ring: 'open',
          pinky: 'open',
          palm: 'front',
          motion: 'none',
        },
        keywords: {
          en: [cleanName.toLowerCase()],
          kn: customKn.trim() ? [customKn.trim()] : [],
          hi: customHi.trim() ? [customHi.trim()] : [],
        },
        isCustom: true,
      };

      const sampleObjs: CustomGestureSample[] = recordedSamples.map((features, i) => ({
        id: `${signId}-${i}`,
        signId,
        features,
        createdAt: Date.now(),
      }));

      await onAddCustomSign(newSign, sampleObjs);
      setCustomName('');
      setCustomKn('');
      setCustomHi('');
      setRecordedSamples([]);
      setTrainerMessage(`Trained "${cleanName}" in TensorFlow.js. Try signing it now!`);
    } catch (err) {
      setTrainerMessage(err instanceof Error ? err.message : 'Training failed.');
    } finally {
      setTrainingBusy(false);
    }
  };

  const activeSignDef = useMemo(
    () => (prediction.signId ? vocabulary.find((v) => v.id === prediction.signId) : null),
    [prediction.signId, vocabulary]
  );

  const statusTone =
    prediction.status === 'recognized'
      ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
      : prediction.status === 'unknown_gesture'
      ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
      : prediction.status === 'low_confidence'
      ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
      : prediction.status === 'error'
      ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
      : 'text-slate-300 border-slate-700 bg-slate-800/80';

  const speechTargetLang: SpeechLanguage = viewMode === 'all' ? settings.outputLanguage : viewMode;

  return (
    <div className="space-y-6">
      {/* Top Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Live Sign Recognition
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Real-time webcam landmark tracking with trilingual English, Kannada, and Hindi translation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              settings.autoSpeak
                ? 'border-blue-500/50 bg-blue-600/15 text-blue-600 dark:text-blue-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Auto-Speak: {settings.autoSpeak ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTrainer((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span>{showTrainer ? 'Hide Custom Trainer' : 'Train Custom Sign'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Camera Feed (Left) + Trilingual Text & Speech (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Live Webcam Viewport */}
        <div className="xl:col-span-8 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
            {/* Video + Canvas Container */}
            <div className="relative aspect-[4/3] min-h-[360px] sm:min-h-[440px] lg:min-h-[500px] xl:min-h-[540px] w-full bg-slate-950 flex items-center justify-center overflow-hidden">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-contain transition-opacity duration-200 ${
                  cameraActive ? 'opacity-100' : 'opacity-0'
                } ${settings.mirrorVideo ? '-scale-x-100' : ''}`}
              />
              <canvas
                ref={canvasRef}
                className="pointer-events-none absolute inset-0 w-full h-full"
              />

              {/* Standby Overlay */}
              {!cameraActive && !cameraStarting && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                    <Camera className="w-7 h-7 text-blue-400" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <p className="text-base font-semibold text-slate-100">
                      Webcam Ready for Sign Detection
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Start the camera to initialize MediaPipe 21-point hand tracking and TensorFlow.js gesture classification.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold transition-all cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Start Camera</span>
                  </button>
                </div>
              )}

              {/* Requesting Camera Access Overlay */}
              {cameraStarting && !cameraActive && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
                  <p className="text-sm font-medium text-slate-100">
                    Opening Webcam...
                  </p>
                  <p className="text-xs text-slate-400">
                    Allow camera access if prompted by your browser
                  </p>
                </div>
              )}

              {/* Non-blocking Model Loading Pill over Live Camera */}
              {modelLoading && cameraActive && (
                <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
                  <p className="text-sm font-medium text-slate-100">
                    {modelStatusText || 'Loading MediaPipe Hand Landmarker...'}
                  </p>
                  <p className="text-xs text-slate-300">
                    Webcam is open — initializing CPU hand-tracking model
                  </p>
                </div>
              )}

              {/* Camera / Model Error State */}
              {cameraError && (
                <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-rose-400" />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <p className="text-sm font-semibold text-rose-300">Camera or Vision Error</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Camera</span>
                  </button>
                </div>
              )}

              {/* Top HUD Bar */}
              {cameraActive && (
                <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                  <div className={`px-3 py-1.5 rounded-lg border backdrop-blur-md text-xs font-medium ${statusTone}`}>
                    {paused
                      ? 'Recognition Paused'
                      : prediction.status === 'recognized'
                      ? `Recognized · ${prediction.label}`
                      : prediction.status === 'unknown_gesture'
                      ? `Unknown Gesture${prediction.topCandidateName ? ` (Nearest: ${prediction.topCandidateName})` : ''}`
                      : prediction.status === 'low_confidence'
                      ? `Low Confidence (${prediction.topCandidateName ?? 'Uncertain'})`
                      : 'No Hand Detected'}
                  </div>

                  <div className="px-3 py-1.5 rounded-lg border border-slate-700/80 bg-slate-950/75 backdrop-blur-md text-xs text-slate-200 font-mono tabular-nums">
                    {prediction.handCount === 0
                      ? '0 Hands'
                      : `${prediction.handCount} ${prediction.handCount === 1 ? 'Hand' : 'Hands'} (${prediction.handedness.join(' + ')})`}
                    {' · '}
                    {runtimeMode === 'IMAGE' ? 'Frame Capture' : 'Video Stream'}
                  </div>
                </div>
              )}

              {/* Bottom Scrim Prediction Readout */}
              {cameraActive && (
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent p-4 pt-10 flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="text-xs text-slate-400">Detected Gesture & Trilingual Preview</p>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span className="text-xl font-bold text-white">
                        {paused
                          ? 'Paused'
                          : prediction.signId && activeSignDef
                          ? activeSignDef.name
                          : prediction.label}
                      </span>
                      {activeSignDef && !paused && (
                        <span className="text-sm text-blue-300">
                          {activeSignDef.translations.kn} · {activeSignDef.translations.hi}
                        </span>
                      )}
                      {!paused && prediction.status === 'unknown_gesture' && (
                        <span className="text-xs text-amber-300/90">
                          Unsupported hand pose — try a supported sign or Train Custom Sign
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-400">Confidence</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-white">
                      {prediction.handCount > 0 && !paused
                        ? `${Math.round(prediction.confidence * 100)}%`
                        : '—'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {visionWarning && (
              <div className="px-4 py-2 bg-amber-500/15 border-t border-amber-500/30 text-xs text-amber-300">
                {visionWarning}
              </div>
            )}

            {/* Camera Control Toolbar */}
            <div className="px-4 py-3 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    disabled={modelLoading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Start Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    <span>Stop Camera</span>
                  </button>
                )}

                {cameraActive && (
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{paused ? 'Resume' : 'Pause'}</span>
                  </button>
                )}

                {devices.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SwitchCamera className="w-3.5 h-3.5 text-blue-400" />
                    <span>Switch Camera</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {cameraActive && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = runtimeMode === 'IMAGE' ? 'VIDEO' : 'IMAGE';
                      await tracker.setPreferredMode(next);
                      setRuntimeMode(next);
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
                    title="Switch between Frame Capture (IMAGE) and Video Stream (VIDEO) MediaPipe runtime"
                  >
                    Mode: {runtimeMode === 'IMAGE' ? 'Frame Capture' : 'Video Stream'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ mirrorVideo: !settings.mirrorVideo })}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    settings.mirrorVideo
                      ? 'border-blue-500/50 bg-blue-500/15 text-blue-300'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Mirror</span>
                </button>
              </div>
            </div>
          </div>

          {/* Custom TensorFlow.js Sign Trainer Drawer */}
          {showTrainer && (
            <div className="rounded-2xl border border-violet-500/30 bg-white/90 dark:bg-slate-900/75 backdrop-blur-md p-5 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Train Custom Sign (TensorFlow.js MLP)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Capture live hand landmark samples from your webcam and train a custom neural classifier layer.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-violet-500 dark:text-violet-400">
                  {recordedSamples.length} samples captured
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="English word (e.g. Friend)"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={customKn}
                  onChange={(e) => setCustomKn(e.target.value)}
                  placeholder="Kannada (e.g. ಸ್ನೇಹಿತ)"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={customHi}
                  onChange={(e) => setCustomHi(e.target.value)}
                  placeholder="Hindi (e.g. दोस्त)"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleRecordSampleBurst}
                  disabled={!cameraActive || recordingSample}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-blue-400" />
                  <span>{recordingSample ? 'Capturing 12 frames...' : 'Capture 12 Hand Frames'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTrainCustomSign}
                  disabled={trainingBusy || recordedSamples.length < 10 || !customName.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{trainingBusy ? 'Training TF.js...' : 'Train & Save Sign'}</span>
                </button>
                {recordedSamples.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecordedSamples([])}
                    className="text-xs text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    Clear samples
                  </button>
                )}
              </div>

              {trainerMessage && (
                <p className="text-xs text-blue-600 dark:text-blue-300">{trainerMessage}</p>
              )}
            </div>
          )}

          {/* Quick Supported Vocabulary Strip */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium">Supported Live Signs (hold steady for ~0.2s to commit)</span>
              <span className="font-mono tabular-nums">Threshold {Math.round(settings.confidenceThreshold * 100)}%</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {vocabulary.map((sign) => (
                <button
                  key={sign.id}
                  type="button"
                  onClick={() =>
                    setTokens((prev) => [
                      ...prev,
                      {
                        uid: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        signId: sign.id,
                        wordEn: sign.translations.en,
                        wordKn: sign.translations.kn,
                        wordHi: sign.translations.hi,
                        confidence: 1,
                        timestamp: Date.now(),
                      },
                    ])
                  }
                  title={`Click to test adding "${sign.name}" (${sign.translations.kn} / ${sign.translations.hi})`}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                    prediction.signId === sign.id
                      ? 'border-blue-500 bg-blue-500/20 text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 hover:border-blue-500/40'
                  }`}
                >
                  {sign.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Sentence Builder & English/Kannada/Hindi Speech Output */}
        <div className="xl:col-span-4 space-y-4">
          {/* Translation Sentence Panel */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 backdrop-blur-md p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Translated Sentence
              </h2>

              {/* Language Mode Segmented Control */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {(['en', 'kn', 'hi', 'all'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setViewMode(mode);
                      if (mode !== 'all') {
                        onUpdateSettings({ outputLanguage: mode });
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      viewMode === mode
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {mode === 'en'
                      ? 'English'
                      : mode === 'kn'
                      ? 'ಕನ್ನಡ'
                      : mode === 'hi'
                      ? 'हिन्दी'
                      : 'All 3'}
                  </button>
                ))}
              </div>
            </div>

            {/* Large Readable Sentence Display */}
            <div className="min-h-[150px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 p-4 flex flex-col justify-between gap-4">
              {tokens.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 my-auto">
                  Recognized signs will build your sentence here automatically. You can also click any sign label on the left to test sentence composition and speech output.
                </p>
              ) : viewMode === 'all' ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">English</p>
                    <p className="text-xl font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                      {sentences.en}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Kannada (ಕನ್ನಡ)</p>
                    <p className="text-xl font-semibold text-blue-700 dark:text-blue-300 leading-snug">
                      {sentences.kn}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {sentences.knRoman}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Hindi (हिन्दी)</p>
                    <p className="text-xl font-semibold text-violet-700 dark:text-violet-300 leading-snug">
                      {sentences.hi}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {sentences.hiRoman}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {LANGUAGE_META[viewMode].label} ({LANGUAGE_META[viewMode].nativeLabel})
                    </p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 leading-snug">
                      {viewMode === 'kn' ? sentences.kn : viewMode === 'hi' ? sentences.hi : sentences.en}
                    </p>
                    {viewMode !== 'en' && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pronunciation: {viewMode === 'kn' ? sentences.knRoman : sentences.hiRoman} · English: {sentences.en}
                      </p>
                    )}
                  </div>

                  {viewMode !== 'kn' && (
                    <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-0.5">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Full Kannada Translation (ಕನ್ನಡ)
                      </p>
                      <p className="text-base font-semibold text-blue-700 dark:text-blue-300 leading-snug">
                        {sentences.kn}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {sentences.knRoman}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Recognized word sequence metadata */}
              {tokens.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                  <span>{tokens.filter((t) => !t.isPunctuation).length} signs</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    {tokens
                      .map((t) => (viewMode === 'kn' ? t.wordKn : viewMode === 'hi' ? t.wordHi : t.wordEn))
                      .join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {/* Punctuation & Edit Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(['.', ',', '?', '!'] as const).map((mark) => (
                  <button
                    key={mark}
                    type="button"
                    onClick={() => addPunctuation(mark)}
                    disabled={tokens.length === 0}
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-sm font-mono font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    {mark}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={tokens.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearSentence}
                  disabled={tokens.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {/* Export & Save Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopy}
                disabled={tokens.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                disabled={tokens.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .TXT</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCurrentSession}
                disabled={tokens.filter((t) => !t.isPunctuation).length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600/15 border border-blue-500/40 hover:bg-blue-600/25 disabled:opacity-40 text-xs font-semibold text-blue-600 dark:text-blue-300 cursor-pointer ml-auto"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savedNotice ? 'Saved to History' : 'Save Session'}</span>
              </button>
            </div>
          </div>

          {/* Text-to-Speech Module */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/60 backdrop-blur-md p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Speech Output (TTS)
              </h2>
              <button
                type="button"
                onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  settings.autoSpeak
                    ? 'border-blue-500/40 bg-blue-500/15 text-blue-600 dark:text-blue-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                Auto-Speak {settings.autoSpeak ? 'On' : 'Off'}
              </button>
            </div>

            {/* Direct Speak Buttons in All 3 Languages */}
            <div className="grid grid-cols-3 gap-2">
              {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => triggerSpeak(lang)}
                  disabled={tokens.length === 0}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                    speechTargetLang === lang
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-500/40'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Speak {LANGUAGE_META[lang].nativeLabel}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={triggerSpeakAll}
              disabled={tokens.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 disabled:opacity-40 text-xs font-semibold text-blue-600 dark:text-blue-300 transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Speak All 3 Languages (English · ಕನ್ನಡ · हिन्दी)</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Voice packs:</span>
              <span>EN {hasNativeVoiceForLanguage(voices, 'en') ? 'Native' : 'Default'}</span>
              <span aria-hidden="true">·</span>
              <span>KN {hasNativeVoiceForLanguage(voices, 'kn') ? 'Native kn-IN' : 'Phonetic Audio'}</span>
              <span aria-hidden="true">·</span>
              <span>HI {hasNativeVoiceForLanguage(voices, 'hi') ? 'Native hi-IN' : 'Phonetic Audio'}</span>
            </div>

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {speaking && !speechPaused && (
                <button
                  type="button"
                  onClick={() => {
                    pauseSpeech();
                    setSpeechPaused(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              )}
              {speaking && speechPaused && (
                <button
                  type="button"
                  onClick={() => {
                    resumeSpeech();
                    setSpeechPaused(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              )}
              {speaking && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setSpeaking(false);
                    setSpeechPaused(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs font-medium text-rose-400 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  lastSpokenText
                    ? triggerSpeak(lastSpokenText.lang, lastSpokenText.text)
                    : triggerSpeak(speechTargetLang)
                }
                disabled={tokens.length === 0 && !lastSpokenText}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repeat Last</span>
              </button>
            </div>

            {/* Voice, Speed & Volume Controls */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Browser Speech Voice ({voices.length} available · Kannada &amp; English included)
                </label>
                <select
                  value={settings.speechVoiceUri}
                  onChange={(e) => {
                    const nextUri = e.target.value;
                    const presetLang = getVoicePresetLanguage(nextUri);
                    if (presetLang) {
                      onUpdateSettings({ speechVoiceUri: nextUri, outputLanguage: presetLang });
                      if (viewMode !== 'all') setViewMode(presetLang);
                      return;
                    }
                    const matched = voices.find((v) => v.voiceURI === nextUri);
                    const matchedLang = matched?.lang.toLowerCase();
                    if (matchedLang?.startsWith('kn')) {
                      onUpdateSettings({ speechVoiceUri: nextUri, outputLanguage: 'kn' });
                      if (viewMode !== 'all') setViewMode('kn');
                    } else if (matchedLang?.startsWith('hi')) {
                      onUpdateSettings({ speechVoiceUri: nextUri, outputLanguage: 'hi' });
                      if (viewMode !== 'all') setViewMode('hi');
                    } else {
                      onUpdateSettings({ speechVoiceUri: nextUri });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">Auto-match voice by output language (Recommended)</option>
                  <optgroup label="Language Voices (Kannada · English · Hindi)">
                    <option value={VOICE_PRESET_KN}>
                      Kannada — ಕನ್ನಡ (kn-IN{hasNativeKn ? ' · Native' : ' · Phonetic'})
                    </option>
                    <option value={VOICE_PRESET_EN}>
                      English — (en-US / en-IN{hasNativeEn ? ' · Native' : ''})
                    </option>
                    <option value={VOICE_PRESET_HI}>
                      Hindi — हिन्दी (hi-IN{hasNativeHi ? ' · Native' : ' · Phonetic'})
                    </option>
                  </optgroup>
                  {sortedVoices.length > 0 && (
                    <optgroup label={`Browser / OS Voices (${sortedVoices.length} available)`}>
                      {sortedVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {formatVoiceOptionLabel(v)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Speed</span>
                    <span className="font-mono tabular-nums">{settings.speechRate.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={settings.speechRate}
                    onChange={(e) => onUpdateSettings({ speechRate: parseFloat(e.target.value) })}
                    className="w-full accent-blue-500 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Volume</span>
                    <span className="font-mono tabular-nums">{Math.round(settings.speechVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.speechVolume}
                    onChange={(e) => onUpdateSettings({ speechVolume: parseFloat(e.target.value) })}
                    className="w-full accent-violet-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {speechInfo && (
              <p className="text-xs text-blue-600 dark:text-blue-300 leading-relaxed">
                {speechInfo}
              </p>
            )}
            {speechError && (
              <p className="text-xs text-amber-500 dark:text-amber-300 leading-relaxed">
                {speechError}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
