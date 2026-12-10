import React from 'react';
import { Activity, CheckCircle2, Clock, HelpCircle, Target } from 'lucide-react';
import { AnalyticsState, SignDefinition } from '../types/signspeak';

interface AnalyticsDashboardProps {
  analytics: AnalyticsState;
  vocabulary: SignDefinition[];
  onResetAnalytics: () => void;
}

function formatDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  analytics,
  vocabulary,
  onResetAnalytics,
}) => {
  const signMap = new Map(vocabulary.map((s) => [s.id, s]));

  const topSigns = Object.entries(analytics.signCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCount = Math.max(1, ...topSigns.map(([, c]) => c));

  const totalGroundTruth = analytics.groundTruthTrials.length;
  const correctGroundTruth = analytics.groundTruthTrials.filter((t) => t.correct).length;
  const evaluatedAccuracy =
    totalGroundTruth > 0 ? Math.round((correctGroundTruth / totalGroundTruth) * 100) : null;

  const totalOutcomes =
    analytics.successfulRecognitions +
    analytics.unknownGestures +
    analytics.lowConfidenceEvents;

  const recognizedPct =
    totalOutcomes > 0 ? Math.round((analytics.successfulRecognitions / totalOutcomes) * 100) : 0;
  const lowConfPct =
    totalOutcomes > 0 ? Math.round((analytics.lowConfidenceEvents / totalOutcomes) * 100) : 0;
  const unknownPct =
    totalOutcomes > 0 ? Math.max(0, 100 - recognizedPct - lowConfPct) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Recognition Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Live session statistics recorded from actual webcam detections and labeled Practice evaluations.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetAnalytics}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 self-start cursor-pointer"
        >
          Reset Metrics
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Gestures Detected</span>
            <Activity className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {analytics.totalHandsDetected}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Successful</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {analytics.successfulRecognitions}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Unknown Gestures</span>
            <HelpCircle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {analytics.unknownGestures}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Evaluated Accuracy</span>
            <Target className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {evaluatedAccuracy !== null ? `${evaluatedAccuracy}%` : 'No Trials'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {totalGroundTruth > 0
              ? `${correctGroundTruth}/${totalGroundTruth} ground-truth checks`
              : 'Measured via Sign Learning Practice'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Session Time</span>
            <Clock className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatDuration(analytics.totalActiveSeconds)}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Recognized Signs Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Most Frequently Recognized Signs
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {topSigns.length} active classes
            </span>
          </div>

          {topSigns.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              No signs recognized yet. Open Live Recognition and sign in front of your webcam to populate frequency data.
            </div>
          ) : (
            <div className="space-y-3">
              {topSigns.map(([signId, count]) => {
                const def = signMap.get(signId);
                const widthPct = Math.round((count / maxCount) * 100);
                return (
                  <div key={signId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {def ? `${def.name} (${def.translations.kn} · ${def.translations.hi})` : signId}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {count}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Outcome Distribution Breakdown */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Detection Outcome Breakdown
          </h2>

          {totalOutcomes === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Waiting for detection events.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Segmented SVG/CSS Proportional Bar */}
              <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-800">
                {recognizedPct > 0 && (
                  <div className="bg-emerald-500 h-full" style={{ width: `${recognizedPct}%` }} />
                )}
                {lowConfPct > 0 && (
                  <div className="bg-amber-400 h-full" style={{ width: `${lowConfPct}%` }} />
                )}
                {unknownPct > 0 && (
                  <div className="bg-rose-500 h-full" style={{ width: `${unknownPct}%` }} />
                )}
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Recognized above threshold
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.successfulRecognitions} ({recognizedPct}%)
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-amber-600 dark:text-amber-300 font-medium">
                    Low confidence predictions
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.lowConfidenceEvents} ({lowConfPct}%)
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    Unknown unsupported gestures
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.unknownGestures} ({unknownPct}%)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Recognition Event Log */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/55 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Detection Log
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Last {analytics.recentEvents.length} events
          </span>
        </div>

        {analytics.recentEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No detection events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-5 py-3 font-medium">Detected Label</th>
                  <th className="px-5 py-3 font-medium">Outcome</th>
                  <th className="px-5 py-3 font-medium text-right">Model Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {analytics.recentEvents.slice(0, 12).map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-2.5 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      {ev.label}
                    </td>
                    <td className="px-5 py-2.5">
                      <span
                        className={
                          ev.outcome === 'recognized'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : ev.outcome === 'low_confidence'
                            ? 'text-amber-600 dark:text-amber-300 font-medium'
                            : 'text-rose-600 dark:text-rose-400 font-medium'
                        }
                      >
                        {ev.outcome === 'recognized'
                          ? 'Recognized'
                          : ev.outcome === 'low_confidence'
                          ? 'Low Confidence'
                          : 'Unknown Gesture'}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {Math.round(ev.confidence * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
