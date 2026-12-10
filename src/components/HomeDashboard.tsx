import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Camera,
  Clock,
  History,
  Languages,
  Mic,
  Settings,
  Volume2,
} from 'lucide-react';
import {
  AnalyticsState,
  NavModule,
  SignDefinition,
  TranslationSession,
} from '../types/signspeak';

interface HomeDashboardProps {
  onNavigate: (module: NavModule) => void;
  cameraConnected: boolean;
  aiModelReady: boolean;
  analytics: AnalyticsState;
  history: TranslationSession[];
  vocabulary: SignDefinition[];
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  onNavigate,
  cameraConnected,
  aiModelReady,
  analytics,
  history,
  vocabulary,
}) => {
  const modules: Array<{
    id: NavModule;
    title: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'live',
      title: 'Live Recognition',
      description: 'Real-time MediaPipe landmark tracking and English, Kannada, and Hindi translation.',
      icon: <Camera className="w-5 h-5 text-blue-400" />,
    },
    {
      id: 'reverse',
      title: 'Speech to Sign',
      description: 'Speak in English, Kannada, or Hindi to render matching sign pose guides.',
      icon: <Mic className="w-5 h-5 text-violet-400" />,
    },
    {
      id: 'learn',
      title: 'Sign Learning Lab',
      description: 'Practice alphabet, numbers, greetings, and everyday phrases with live camera feedback.',
      icon: <BookOpen className="w-5 h-5 text-blue-400" />,
    },
    {
      id: 'analytics',
      title: 'Recognition Analytics',
      description: 'Inspect real session detections, unknown gesture counts, and evaluation accuracy.',
      icon: <Activity className="w-5 h-5 text-violet-400" />,
    },
    {
      id: 'history',
      title: 'Session History',
      description: 'Replay spoken translations, export transcripts, and manage saved sessions.',
      icon: <History className="w-5 h-5 text-blue-400" />,
    },
    {
      id: 'settings',
      title: 'System Settings',
      description: 'Configure webcam source, confidence threshold, speech voices, and theme.',
      icon: <Settings className="w-5 h-5 text-violet-400" />,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero Focal Section */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/60 backdrop-blur-md p-6 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gradient-to-br from-blue-600/20 to-violet-600/20 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>SignSpeak AI</span>
              <span aria-hidden="true">·</span>
              <span>MediaPipe Vision + TensorFlow.js</span>
              <span aria-hidden="true">·</span>
              <span>English · ಕನ್ನಡ · हिन्दी</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.15]">
              Breaking Communication Barriers with AI.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Translate hand gestures into readable sentences and spoken audio across English, Kannada, and Hindi in real time—or reverse-translate spoken phrases into visual sign guides.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-sm font-semibold shadow-lg shadow-blue-600/20 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Start Live Translation</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reverse')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/60 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-violet-500 dark:text-violet-400" />
                <span>Speech to Sign Mode</span>
              </button>
            </div>
          </div>

          {/* Language Bridge Preview */}
          <div className="w-full lg:w-[360px] shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 p-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-blue-400" />
                Trilingual Speech Output
              </span>
              <span className="font-mono tabular-nums">{vocabulary.length} Signs</span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">English</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">Hello, thank you</span>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Kannada</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">ನಮಸ್ಕಾರ, ಧನ್ಯವಾದಗಳು</span>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400">Hindi</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">नमस्ते, धन्यवाद</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Operational Status & Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Camera Connection</p>
          <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {cameraConnected ? 'Connected' : 'Standby'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {cameraConnected ? 'Live video stream active' : 'Opens in Live Recognition'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">AI Recognition Engine</p>
          <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {aiModelReady ? 'Ready (CPU Runtime)' : 'On-Demand Init'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            21-point MediaPipe + TF.js
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Gestures Recognized</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.successfulRecognitions}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.unknownGestures} unknown filtered
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 backdrop-blur-sm p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Saved Sessions</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {history.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Stored locally in browser
          </p>
        </div>
      </section>

      {/* Quick Access Modules & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <section className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Platform Modules
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">6 integrated workspaces</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {modules.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="group text-left rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 hover:border-blue-500/50 dark:hover:border-blue-500/50 hover:bg-slate-50 dark:hover:bg-slate-900/80 p-5 transition-all duration-150 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                    {mod.icon}
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-transform" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {mod.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {mod.description}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Translations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {history.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <Clock className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No translation sessions yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start the live camera to recognize signs and build sentences.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Open Live Interpreter
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {history.slice(0, 5).map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.sentenceEn || '—'}
                  </p>
                  {item.sentenceKn && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {item.sentenceKn}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.gestureCount} gestures</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
