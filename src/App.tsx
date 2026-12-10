import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Camera,
  History,
  Home,
  Menu,
  Mic,
  Settings,
  X,
} from 'lucide-react';
import { CORE_SIGN_VOCABULARY } from './data/vocabulary';
import {
  AnalyticsState,
  AppSettings,
  CustomGestureSample,
  GroundTruthTrial,
  NavModule,
  SignDefinition,
  TranslationSession,
} from './types/signspeak';
import {
  clearAllLocalData,
  DEFAULT_ANALYTICS,
  DEFAULT_SETTINGS,
  loadAnalytics,
  loadCustomSamples,
  loadCustomSigns,
  loadHistory,
  loadSettings,
  saveAnalytics,
  saveCustomSamples,
  saveCustomSigns,
  saveHistory,
  saveSettings,
} from './utils/storage';
import { MediaPipeHandTracker } from './vision/handTracker';
import { TFJSGestureClassifier } from './vision/gestureClassifier';
import { HomeDashboard } from './components/HomeDashboard';
import { LiveInterpreter } from './components/LiveInterpreter';
import { ReverseSpeechModule } from './components/ReverseSpeechModule';
import { LearningModule } from './components/LearningModule';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { HistoryModule } from './components/HistoryModule';
import { SettingsModule } from './components/SettingsModule';

export default function App() {
  const [activeModule, setActiveModule] = useState<NavModule>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<TranslationSession[]>(() => loadHistory());
  const [analytics, setAnalytics] = useState<AnalyticsState>(() => loadAnalytics());
  const [customSigns, setCustomSigns] = useState<SignDefinition[]>(() => loadCustomSigns());
  const [customSamples, setCustomSamples] = useState<CustomGestureSample[]>(() => loadCustomSamples());

  const [cameraConnected, setCameraConnected] = useState(false);
  const [aiModelReady, setAiModelReady] = useState(false);

  const trackerRef = useRef<MediaPipeHandTracker | null>(null);
  if (!trackerRef.current) {
    trackerRef.current = new MediaPipeHandTracker();
  }

  const classifierRef = useRef<TFJSGestureClassifier | null>(null);
  if (!classifierRef.current) {
    classifierRef.current = new TFJSGestureClassifier();
  }

  const vocabulary = useMemo(
    () => [...CORE_SIGN_VOCABULARY, ...customSigns],
    [customSigns]
  );

  // Train custom TF.js neural model on startup if saved custom samples exist
  useEffect(() => {
    if (customSamples.length >= 4 && classifierRef.current) {
      classifierRef.current.trainCustomModel(customSamples).catch(() => {
        // ignore startup retrain error
      });
    }
  }, [customSamples]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [settings.theme]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleRecordAnalytics = useCallback(
    (
      outcome: 'recognized' | 'unknown' | 'low_confidence',
      label: string,
      confidence: number,
      signId?: string
    ) => {
      setAnalytics((prev) => {
        const nextCounts = { ...prev.signCounts };
        if (outcome === 'recognized' && signId) {
          nextCounts[signId] = (nextCounts[signId] ?? 0) + 1;
        }
        const next: AnalyticsState = {
          ...prev,
          totalHandsDetected: prev.totalHandsDetected + 1,
          successfulRecognitions:
            prev.successfulRecognitions + (outcome === 'recognized' ? 1 : 0),
          unknownGestures: prev.unknownGestures + (outcome === 'unknown' ? 1 : 0),
          lowConfidenceEvents:
            prev.lowConfidenceEvents + (outcome === 'low_confidence' ? 1 : 0),
          signCounts: nextCounts,
          recentEvents: [
            {
              id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              label,
              confidence,
              outcome,
              timestamp: Date.now(),
            },
            ...prev.recentEvents,
          ].slice(0, 40),
        };
        saveAnalytics(next);
        return next;
      });
    },
    []
  );

  const handleAddActiveSeconds = useCallback((sec: number) => {
    setAnalytics((prev) => {
      const next = { ...prev, totalActiveSeconds: prev.totalActiveSeconds + sec };
      saveAnalytics(next);
      return next;
    });
  }, []);

  const handleRecordGroundTruth = useCallback((trial: GroundTruthTrial) => {
    setAnalytics((prev) => {
      const next = {
        ...prev,
        groundTruthTrials: [trial, ...prev.groundTruthTrials].slice(0, 200),
      };
      saveAnalytics(next);
      return next;
    });
  }, []);

  const handleSaveSession = useCallback((session: TranslationSession) => {
    setHistory((prev) => {
      const next = [session, ...prev].slice(0, 100);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleDeleteSession = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const handleAddCustomSign = useCallback(
    async (sign: SignDefinition, samples: CustomGestureSample[]) => {
      const nextSigns = [...customSigns, sign];
      const nextSamples = [...customSamples, ...samples];
      setCustomSigns(nextSigns);
      setCustomSamples(nextSamples);
      saveCustomSigns(nextSigns);
      saveCustomSamples(nextSamples);
      if (classifierRef.current) {
        await classifierRef.current.trainCustomModel(nextSamples);
      }
    },
    [customSigns, customSamples]
  );

  const handleRemoveCustomSign = useCallback(
    (signId: string) => {
      const nextSigns = customSigns.filter((s) => s.id !== signId);
      const nextSamples = customSamples.filter((s) => s.signId !== signId);
      setCustomSigns(nextSigns);
      setCustomSamples(nextSamples);
      saveCustomSigns(nextSigns);
      saveCustomSamples(nextSamples);
      if (classifierRef.current) {
        if (nextSamples.length >= 4) {
          classifierRef.current.trainCustomModel(nextSamples).catch(() => {});
        } else {
          classifierRef.current.disposeCustomModel();
        }
      }
    },
    [customSigns, customSamples]
  );

  const handleResetAnalytics = useCallback(() => {
    setAnalytics(DEFAULT_ANALYTICS);
    saveAnalytics(DEFAULT_ANALYTICS);
  }, []);

  const handleClearAllLocalData = useCallback(() => {
    clearAllLocalData();
    classifierRef.current?.disposeCustomModel();
    setHistory([]);
    setAnalytics(DEFAULT_ANALYTICS);
    setCustomSigns([]);
    setCustomSamples([]);
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const handleCameraStateChange = useCallback((active: boolean, ready: boolean) => {
    setCameraConnected(active);
    setAiModelReady(ready);
  }, []);

  const navItems: Array<{ id: NavModule; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Home className="w-4 h-4" /> },
    { id: 'live', label: 'Live Translation', icon: <Camera className="w-4 h-4" /> },
    { id: 'reverse', label: 'Speech to Sign', icon: <Mic className="w-4 h-4" /> },
    { id: 'learn', label: 'Learn Signs', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <Activity className="w-4 h-4" /> },
    { id: 'history', label: 'History', icon: <History className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const shellBg =
    settings.theme === 'light'
      ? 'bg-slate-50 text-slate-900'
      : settings.theme === 'obsidian'
      ? 'bg-[#030408] text-slate-100'
      : 'bg-[#060914] text-slate-100';

  const navigateTo = (mod: NavModule) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
  };

  return (
    <div className={`min-h-screen flex flex-col ${shellBg} transition-colors duration-150`}>
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              SignSpeak AI
            </button>
          </div>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeModule === 'dashboard' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigateTo('live')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeModule === 'live' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Live Sign
            </button>
            <button
              type="button"
              onClick={() => navigateTo('reverse')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeModule === 'reverse' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Speech to Sign
            </button>
            <button
              type="button"
              onClick={() => navigateTo('learn')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeModule === 'learn' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Learn
            </button>
            <button
              type="button"
              onClick={() => navigateTo('analytics')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeModule === 'analytics' ? 'text-blue-600 dark:text-blue-400 font-semibold' : ''
              }`}
            >
              Analytics
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('live')}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Live Camera
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeModule === item.id
                  ? 'bg-blue-600/15 text-blue-600 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Workspace Body: Sidebar + Main Viewport */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex">
        <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-slate-200 dark:border-slate-800/80 p-4 gap-1">
          {navItems.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer text-left ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/15 to-violet-600/15 text-blue-600 dark:text-blue-300 border border-blue-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900/60 border border-transparent'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {activeModule === 'dashboard' && (
            <HomeDashboard
              onNavigate={navigateTo}
              cameraConnected={cameraConnected}
              aiModelReady={aiModelReady}
              analytics={analytics}
              history={history}
              vocabulary={vocabulary}
            />
          )}

          {activeModule === 'live' && (
            <LiveInterpreter
              tracker={trackerRef.current}
              classifier={classifierRef.current}
              vocabulary={vocabulary}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onCameraStateChange={handleCameraStateChange}
              onRecordAnalytics={handleRecordAnalytics}
              onAddActiveSeconds={handleAddActiveSeconds}
              onSaveSession={handleSaveSession}
              onAddCustomSign={handleAddCustomSign}
            />
          )}

          {activeModule === 'reverse' && (
            <ReverseSpeechModule vocabulary={vocabulary} settings={settings} />
          )}

          {activeModule === 'learn' && (
            <LearningModule
              vocabulary={vocabulary}
              tracker={trackerRef.current}
              classifier={classifierRef.current}
              settings={settings}
              onRecordGroundTruth={handleRecordGroundTruth}
            />
          )}

          {activeModule === 'analytics' && (
            <AnalyticsDashboard
              analytics={analytics}
              vocabulary={vocabulary}
              onResetAnalytics={handleResetAnalytics}
            />
          )}

          {activeModule === 'history' && (
            <HistoryModule
              history={history}
              settings={settings}
              onDeleteSession={handleDeleteSession}
              onClearHistory={handleClearHistory}
            />
          )}

          {activeModule === 'settings' && (
            <SettingsModule
              settings={settings}
              customSigns={customSigns}
              onUpdateSettings={handleUpdateSettings}
              onRemoveCustomSign={handleRemoveCustomSign}
              onClearAllLocalData={handleClearAllLocalData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
