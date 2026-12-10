import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Trash2, Volume2 } from 'lucide-react';
import { AppSettings, InterfaceTheme, SignDefinition, SpeechLanguage } from '../types/signspeak';
import {
  formatVoiceOptionLabel,
  getVoicePresetLanguage,
  hasNativeVoiceForLanguage,
  isSpeechSynthesisSupported,
  sortSpeechVoices,
  speakText,
  VOICE_PRESET_EN,
  VOICE_PRESET_HI,
  VOICE_PRESET_KN,
} from '../utils/speech';
import { LANGUAGE_META } from '../utils/translator';

interface SettingsModuleProps {
  settings: AppSettings;
  customSigns: SignDefinition[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRemoveCustomSign: (signId: string) => void;
  onClearAllLocalData: () => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  settings,
  customSigns,
  onUpdateSettings,
  onRemoveCustomSign,
  onClearAllLocalData,
}) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [speechFeedback, setSpeechFeedback] = useState<string | null>(null);

  const sortedVoices = useMemo(() => sortSpeechVoices(voices), [voices]);
  const hasNativeKn = useMemo(() => hasNativeVoiceForLanguage(voices, 'kn'), [voices]);
  const hasNativeEn = useMemo(() => hasNativeVoiceForLanguage(voices, 'en'), [voices]);
  const hasNativeHi = useMemo(() => hasNativeVoiceForLanguage(voices, 'hi'), [voices]);

  const loadDevices = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'videoinput'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadDevices();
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
      if (isSpeechSynthesisSupported()) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      }
    };
  }, []);

  const testVoice = (lang: SpeechLanguage) => {
    const sample =
      lang === 'kn'
        ? 'ನಮಸ್ಕಾರ, ಸೈನ್ ಸ್ಪೀಕ್ ಎಐ ಸಿದ್ಧವಾಗಿದೆ.'
        : lang === 'hi'
        ? 'नमस्ते, साइन स्पीक एआई तैयार है।'
        : 'Hello, SignSpeak AI speech output is ready.';

    const phonetic =
      lang === 'kn'
        ? 'Namaskaara, SignSpeak AI siddhavaagide.'
        : lang === 'hi'
        ? 'Namaste, SignSpeak AI taiyaar hai.'
        : undefined;

    setSpeechFeedback(`Speaking ${LANGUAGE_META[lang].label} sample...`);
    speakText({
      text: sample,
      fallbackPhoneticText: phonetic,
      language: lang,
      voiceUri: settings.speechVoiceUri,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      onInfo: (msg) => setSpeechFeedback(msg),
      onError: (err) => setSpeechFeedback(err),
      onEnd: () => setSpeechFeedback((prev) => (prev?.startsWith('Speaking') ? null : prev)),
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
          System Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure camera hardware, gesture confidence thresholds, trilingual speech voices, and visual theme.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Camera & Recognition Engine */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Camera & Recognition
          </h2>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Webcam Device
              </label>
              <button
                type="button"
                onClick={loadDevices}
                className="inline-flex items-center gap-1 text-xs text-blue-500 hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>
            <select
              value={settings.selectedDeviceId}
              onChange={(e) => onUpdateSettings({ selectedDeviceId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Default System Camera</option>
              {devices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Confidence Threshold
              </span>
              <span className="font-mono tabular-nums text-blue-500 dark:text-blue-300">
                {Math.round(settings.confidenceThreshold * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="0.95"
              step="0.01"
              value={settings.confidenceThreshold}
              onChange={(e) =>
                onUpdateSettings({ confidenceThreshold: parseFloat(e.target.value) })
              }
              className="w-full accent-blue-500 cursor-pointer"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Predictions below this threshold report Unknown Gesture instead of false words.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Stability Hold Frames
              </span>
              <span className="font-mono tabular-nums text-blue-500 dark:text-blue-300">
                {settings.stabilityFrames} frames
              </span>
            </div>
            <input
              type="range"
              min="2"
              max="10"
              step="1"
              value={settings.stabilityFrames}
              onChange={(e) =>
                onUpdateSettings({ stabilityFrames: parseInt(e.target.value, 10) })
              }
              className="w-full accent-violet-500 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Duplicate Sign Cooldown
              </span>
              <span className="font-mono tabular-nums text-blue-500 dark:text-blue-300">
                {(settings.duplicateCooldownMs / 1000).toFixed(1)}s
              </span>
            </div>
            <input
              type="range"
              min="800"
              max="3500"
              step="100"
              value={settings.duplicateCooldownMs}
              onChange={(e) =>
                onUpdateSettings({ duplicateCooldownMs: parseInt(e.target.value, 10) })
              }
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>
        </section>

        {/* Speech & Language */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Speech & Translation
          </h2>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Default Output Language
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onUpdateSettings({ outputLanguage: lang })}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    settings.outputLanguage === lang
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {LANGUAGE_META[lang].nativeLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-1">
            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Auto-Speak on Recognition
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Speak each sign aloud immediately when recognized
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ autoSpeak: !settings.autoSpeak })}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                settings.autoSpeak
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400'
              }`}
            >
              {settings.autoSpeak ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="space-y-1.5">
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
                  return;
                }
                const matched = voices.find((v) => v.voiceURI === nextUri);
                const matchedLang = matched?.lang.toLowerCase();
                if (matchedLang?.startsWith('kn')) {
                  onUpdateSettings({ speechVoiceUri: nextUri, outputLanguage: 'kn' });
                } else if (matchedLang?.startsWith('hi')) {
                  onUpdateSettings({ speechVoiceUri: nextUri, outputLanguage: 'hi' });
                } else {
                  onUpdateSettings({ speechVoiceUri: nextUri });
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Auto-match language voice (Recommended)</option>
              <optgroup label="Language Voices (Kannada · English · Hindi)">
                <option value={VOICE_PRESET_KN}>
                  Kannada — ಕನ್ನಡ (kn-IN{hasNativeKn ? ' · Native' : ' · Native Neural'})
                </option>
                <option value={VOICE_PRESET_EN}>
                  English — (en-US / en-IN{hasNativeEn ? ' · Native' : ''})
                </option>
                <option value={VOICE_PRESET_HI}>
                  Hindi — हिन्दी (hi-IN{hasNativeHi ? ' · Native' : ' · Native Neural'})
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">Speech Speed</span>
              <span className="font-mono tabular-nums text-blue-500 dark:text-blue-300">
                {settings.speechRate.toFixed(1)}x
              </span>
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

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => testVoice(lang)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500/50 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                <span>Test {LANGUAGE_META[lang].label}</span>
              </button>
            ))}
          </div>

          {speechFeedback && (
            <p className="text-xs text-blue-600 dark:text-blue-300 leading-relaxed">
              {speechFeedback}
            </p>
          )}
        </section>

        {/* Interface Theme */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Interface Theme
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'navy', label: 'Deep Navy' },
                { id: 'obsidian', label: 'Obsidian' },
                { id: 'light', label: 'Light' },
              ] as Array<{ id: InterfaceTheme; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: t.id })}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  settings.theme === t.id
                    ? 'border-blue-500 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {/* Custom Vocabulary & Local Storage */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Custom Signs & Local Data
          </h2>

          {customSigns.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                User-trained TensorFlow.js signs:
              </p>
              <div className="flex flex-wrap gap-2">
                {customSigns.map((cs) => (
                  <div
                    key={cs.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  >
                    <span>{cs.name}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomSign(cs.id)}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No custom trained signs saved yet. Train new signs inside Live Recognition.
            </p>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-500 dark:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Local Data</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllLocalData();
                    setConfirmReset(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Full Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
