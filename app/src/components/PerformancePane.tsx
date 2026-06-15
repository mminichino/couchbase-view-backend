"use client";

import type { PerformanceMetrics } from "@/lib/types";

export interface PerfStat {
  label: string;
  value: string;
}

export interface PerfEntry {
  label: string;
  metrics: PerformanceMetrics;
  /** Non-duration stats (counts, throughput, etc.) rendered alongside timings. */
  stats?: PerfStat[];
}

function formatMs(ms: number) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function PerformancePane({ entries }: { entries: PerfEntry[] }) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/40">
      <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2">
        <svg
          className="h-4 w-4 text-indigo-300"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />
        </svg>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          Performance
        </h2>
      </div>
      <div className="max-h-56 space-y-3 overflow-y-auto px-3 py-3 scroll-thin">
        {entries.length === 0 ? (
          <p className="text-xs text-slate-500">
            No metrics yet. Run a search or page through data to see timings.
          </p>
        ) : (
          entries.map((entry, idx) => (
            <div key={`${entry.label}-${idx}`} className="text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-200">{entry.label}</span>
                <span className="font-mono text-indigo-300">
                  {formatMs(entry.metrics.totalDurationMs)}
                </span>
              </div>
              <div className="mt-1 space-y-0.5">
                {Object.entries(entry.metrics.operationDurationsMs ?? {}).map(
                  ([op, ms]) => (
                    <div
                      key={op}
                      className="flex items-center justify-between text-slate-400"
                    >
                      <span className="truncate">{op}</span>
                      <span className="font-mono">{formatMs(ms)}</span>
                    </div>
                  ),
                )}
              </div>
              {entry.stats && entry.stats.length > 0 && (
                <div className="mt-1 space-y-0.5 border-t border-slate-800/70 pt-1">
                  {entry.stats.map((stat) => (
                    <div
                      key={stat.label}
                      className="flex items-center justify-between text-slate-500"
                    >
                      <span className="truncate">{stat.label}</span>
                      <span className="font-mono text-slate-300">
                        {stat.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
