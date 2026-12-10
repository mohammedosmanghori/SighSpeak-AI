import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  RefreshCw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../data/vocabulary';
import {
  AppSettings,
  GroundTruthTrial,
  RecognitionPrediction,
  SignCategory,
  SignDefinition,
  SpeechLanguage,
} from '../types/signspeak';
import { speakText } from '../utils/speech';
import { drawHandLandmarksOverlay, MediaPipeHandTracker } from '../vision/handTracker';
import { TFJSGestureClassifier } from '../vision/gestureClassifier';
import {
  acquireWebcamStream,
  attachStreamToVideo,
  formatCameraErrorMessage,
} from '../utils/camera';
import { SignPoseSVG } from './SignPoseSVG';

interface LearningModuleProps {
  vocabulary: SignDefinition[];
  tracker: MediaPipeHandTracker;
  classifier: TFJSGestureClassifier;
  settings: AppSettings;
  onRecordGroundTruth: (trial: GroundTruthTrial) => void;
}

export const LearningModule: React.FC<LearningModuleProps> = ({
  vocabulary,
  tracker,
  classifier,
  settings,
  onRecordGroundTruth,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | SignCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [practiceSign, setPracticeSign] = useState<SignDefinition | null>(null);

  // Practice camera modal state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastEvalRef = useRef<number>(0);

  const [practiceState, setPracticeState] = useState<'loading' | 'active' | 'matched' | 'error'>('loading');
  const [practiceError, setPracticeError] = useState<string | null>(null);
  const [livePred, setLivePred] = useState<RecognitionPrediction | null>(null);
  const [holdCount, setHoldCount] = useState(0);

  const filteredSigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vocabulary.filter((s) => {
      if (selectedCategory !== 'all' && s.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.translations.en.toLowerCase().includes(q) ||
        s.translations.kn.toLowerCase().includes(q) ||
        s.translations.knRoman.toLowerCase().includes(q) ||
        s.translations.hi.toLowerCase().includes(q) ||
        s.translations.hiRoman.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.keywords.en.some((k) => k.toLowerCase().includes(q)) ||
        s.keywords.kn.some((k) => k.toLowerCase().includes(q)) ||
        s.keywords.hi.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [vocabulary, selectedCategory, searchQuery]);

  const stopPracticeCamera = () => {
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
  };

  useEffect(() => {
    if (!practiceSign) {
      stopPracticeCamera();
      return;
    }

    let cancelled = false;
    setPracticeState('loading');
    setPracticeError(null);
    setLivePred(null);
    setHoldCount(0);

    const startPractice = async () => {
      try {
        const stream = await acquireWebcamStream(settings.selectedDeviceId);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          await attachStreamToVideo(videoRef.current, stream);
        }

        await tracker.initialize();
        if (cancelled) return;

        setPracticeState('active');

        let streak = 0;
        let lastFrame = 0;
        let recordedThisRound = false;

        const loop = async (now: number) => {
          if (cancelled) return;
          if (now - lastFrame >= 50) {
            lastFrame = now;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v && c && v.readyState >= 2 && v.videoWidth > 0) {
              try {
                const out = await tracker.detect(v);
                if (cancelled) return;
                drawHandLandmarksOverlay(c, v, out.landmarks, out.handedness, settings.mirrorVideo);
                const pred = classifier.classify(
                  out.landmarks,
                  out.handedness,
                  vocabulary,
                  settings.confidenceThreshold
                );
                setLivePred(pred);

                if (pred.signId === practiceSign.id && pred.status === 'recognized') {
                  streak += 1;
                  setHoldCount(streak);
                  if (streak >= 4 && !recordedThisRound) {
                    recordedThisRound = true;
                    setPracticeState('matched');
                    onRecordGroundTruth({
                      targetSignId: practiceSign.id,
                      predictedSignId: pred.signId,
                      correct: true,
                      confidence: pred.confidence,
                      timestamp: Date.now(),
                    });
                  }
                } else {
                  streak = 0;
                  setHoldCount(0);
                  // Log an evaluation miss only after user holds a different recognized sign steadily
                  if (
                    pred.status === 'recognized' &&
                    pred.signId &&
                    pred.signId !== practiceSign.id &&
                    !recordedThisRound &&
                    now - lastEvalRef.current > 2500
                  ) {
                    lastEvalRef.current = now;
                    onRecordGroundTruth({
                      targetSignId: practiceSign.id,
                      predictedSignId: pred.signId,
                      correct: false,
                      confidence: pred.confidence,
                      timestamp: Date.now(),
                    });
                  }
                }
              } catch {
                // ignore transient frame read error
              }
            }
          }
          if (!cancelled) {
            rafRef.current = requestAnimationFrame(loop);
          }
        };

        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        if (!cancelled) {
          setPracticeState('error');
          setPracticeError(formatCameraErrorMessage(err));
        }
      }
    };

    startPractice();
    return () => {
      cancelled = true;
      stopPracticeCamera();
    };
  }, [practiceSign, tracker, classifier, vocabulary, settings.confidenceThreshold, settings.mirrorVideo, settings.selectedDeviceId, onRecordGroundTruth]);

  const speakLesson = (sign: SignDefinition, lang: SpeechLanguage) => {
    const text =
      lang === 'kn' ? sign.translations.kn : lang === 'hi' ? sign.translations.hi : sign.translations.en;
    const phonetic =
      lang === 'kn'
        ? sign.translations.knRoman
        : lang === 'hi'
        ? sign.translations.hiRoman
        : undefined;
    speakText({
      text,
      fallbackPhoneticText: phonetic,
      language: lang,
      rate: settings.speechRate,
      volume: settings.speechVolume,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Sign Language Learning Lab
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Learn supported signs across English, Kannada, and Hindi and verify your hand posture with live camera feedback.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search English, ಕನ್ನಡ, हिन्दी..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          All ({vocabulary.length})
        </button>
        {(Object.keys(CATEGORY_LABELS) as SignCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategory === cat
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Vocabulary Grid */}
      {filteredSigns.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 p-12 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No matching signs found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try clearing your search filter or choosing another category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSigns.map((sign) => (
            <article
              key={sign.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="shrink-0 rounded-xl bg-slate-950 border border-slate-800 p-2">
                  <SignPoseSVG visual={sign.visual} label={sign.name} className="w-20 h-20" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[sign.category]} · {sign.handRequirement === 'two-hand' ? 'Two Hands' : 'One Hand'}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {sign.name}
                  </h2>
                  <div className="text-xs space-y-0.5">
                    <p className="text-blue-600 dark:text-blue-300">
                      ಕನ್ನಡ: {sign.translations.kn} ({sign.translations.knRoman})
                    </p>
                    <p className="text-violet-600 dark:text-violet-300">
                      हिन्दी: {sign.translations.hi} ({sign.translations.hiRoman})
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {sign.description}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1">
                  {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => speakLesson(sign, lang)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500/50 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3 text-blue-400" />
                      <span>{lang.toUpperCase()}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPracticeSign(sign)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Practice</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Interactive Practice Modal */}
      {practiceSign && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900 text-slate-100 overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Practice Sign: {practiceSign.name}</h3>
                <p className="text-xs text-slate-400">
                  {practiceSign.translations.kn} · {practiceSign.translations.hi}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPracticeSign(null)}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close practice modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Target Posture Card */}
              <div className="md:col-span-4 rounded-xl border border-slate-800 bg-slate-950 p-4 flex flex-col items-center text-center space-y-3">
                <SignPoseSVG visual={practiceSign.visual} label={practiceSign.name} className="w-28 h-28" />
                <p className="text-xs text-slate-300 leading-relaxed">{practiceSign.description}</p>
              </div>

              {/* Live Practice Webcam */}
              <div className="md:col-span-8 space-y-3">
                <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-contain ${settings.mirrorVideo ? '-scale-x-100' : ''}`}
                  />
                  <canvas
                    ref={canvasRef}
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  />

                  {practiceState === 'loading' && (
                    <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 text-blue-400 animate-spin" />
                      <p className="text-xs text-slate-300">Starting camera & hand tracker...</p>
                    </div>
                  )}

                  {practiceState === 'error' && (
                    <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 text-center gap-2">
                      <AlertCircle className="w-6 h-6 text-rose-400" />
                      <p className="text-xs text-rose-300">{practiceError}</p>
                    </div>
                  )}

                  {practiceState === 'matched' && (
                    <div className="absolute top-3 left-3 right-3 rounded-xl border border-emerald-500/50 bg-emerald-500/20 backdrop-blur-md px-4 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Matched "{practiceSign.name}"! Ground-truth trial recorded.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPracticeState('active');
                          setHoldCount(0);
                        }}
                        className="text-xs font-medium text-white underline cursor-pointer"
                      >
                        Try Again
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Feedback Bar */}
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs">
                  <span className="text-slate-400">
                    Live Feedback:{' '}
                    <strong className="text-slate-100">
                      {practiceState === 'matched'
                        ? `Success (${practiceSign.name})`
                        : !livePred || livePred.handCount === 0
                        ? 'Show your hand to camera'
                        : livePred.signId === practiceSign.id
                        ? `Good! Hold steady (${holdCount}/4)...`
                        : `Detected: ${livePred.label}`}
                    </strong>
                  </span>
                  <span className="font-mono tabular-nums text-blue-300">
                    {livePred && livePred.handCount > 0
                      ? `${Math.round(livePred.confidence * 100)}%`
                      : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
