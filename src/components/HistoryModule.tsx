import React, { useState } from 'react';
import { ChevronDown, ChevronUp, History, Trash2, Volume2 } from 'lucide-react';
import { AppSettings, SpeechLanguage, TranslationSession } from '../types/signspeak';
import { speakText } from '../utils/speech';

interface HistoryModuleProps {
  history: TranslationSession[];
  settings: AppSettings;
  onDeleteSession: (id: string) => void;
  onClearHistory: () => void;
}

export const HistoryModule: React.FC<HistoryModuleProps> = ({
  history,
  settings,
  onDeleteSession,
  onClearHistory,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const speakSession = (session: TranslationSession, lang: SpeechLanguage) => {
    const text =
      lang === 'kn' ? session.sentenceKn : lang === 'hi' ? session.sentenceHi : session.sentenceEn;
    speakText({
      text,
      language: lang,
      voiceUri: settings.speechVoiceUri,
      rate: settings.speechRate,
      volume: settings.speechVolume,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Translation History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Locally stored sign translation sessions with English, Kannada, and Hindi audio replay.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-2">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-500 dark:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All History</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm Delete All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-12 text-center space-y-2">
          <History className="w-9 h-9 text-slate-400 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No saved translation sessions
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            After recognizing gestures in Live Recognition, click "Save Session" to archive sentences here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((session) => {
            const isOpen = expandedId === session.id;
            return (
              <div
                key={session.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{new Date(session.timestamp).toLocaleString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{session.gestureCount} gestures</span>
                      <span aria-hidden="true">·</span>
                      <span>{session.durationSec}s</span>
                    </div>
                    <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {session.sentenceEn}
                    </p>
                    <p className="text-sm text-blue-600 dark:text-blue-300">
                      {session.sentenceKn} · {session.sentenceHi}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(['en', 'kn', 'hi'] as SpeechLanguage[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => speakSession(session, lang)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500/50 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                        <span>{lang.toUpperCase()}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : session.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <span>Details</span>
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Delete session"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-5 pb-4 pt-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Captured Sign Sequence
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {session.tokens.map((tok) => (
                        <div
                          key={tok.uid}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 tabular-nums"
                        >
                          {tok.wordEn}{' '}
                          {!tok.isPunctuation && (
                            <span className="text-slate-400 font-mono">
                              ({Math.round(tok.confidence * 100)}%)
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
