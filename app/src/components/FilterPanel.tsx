"use client";

import { Spinner } from "./ui/Spinner";
import { ErrorBanner } from "./ui/ErrorBanner";

export function FilterPanel({
  fields,
  values,
  loading,
  error,
  disabled,
  onChange,
  onClear,
  onRetry,
}: {
  fields: string[];
  values: Record<string, string>;
  loading: boolean;
  error: string;
  disabled: boolean;
  onChange: (field: string, value: string) => void;
  onClear: () => void;
  onRetry: () => void;
}) {
  const activeCount = Object.values(values).filter((v) => v.trim()).length;

  return (
    <section className="flex flex-col rounded-lg border border-slate-800 bg-slate-900/40">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <svg
            className="h-4 w-4 text-indigo-300"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 4h18l-7 8v6l-4 2v-8z" />
          </svg>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
            Filters
          </h2>
        </div>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-medium text-slate-400 transition hover:text-slate-200"
          >
            Clear ({activeCount})
          </button>
        )}
      </div>

      <div className="max-h-[calc(100vh-22rem)] space-y-2.5 overflow-y-auto px-3 py-3 scroll-thin">
        {disabled ? (
          <p className="text-xs text-slate-500">
            Connect to Couchbase to load indexed fields.
          </p>
        ) : loading ? (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Spinner /> Loading indexed fields…
          </div>
        ) : error ? (
          <div className="space-y-2">
            <ErrorBanner message={error} />
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:text-slate-100"
            >
              Retry
            </button>
          </div>
        ) : fields.length === 0 ? (
          <p className="text-xs text-slate-500">
            No indexed fields found on the data collection.
          </p>
        ) : (
          fields.map((field) => (
            <label key={field} className="flex flex-col gap-1">
              <span className="truncate text-[11px] font-medium text-slate-400">
                {field}
              </span>
              <input
                value={values[field] ?? ""}
                onChange={(e) => onChange(field, e.target.value)}
                placeholder={`Filter by ${field}`}
                className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50"
              />
            </label>
          ))
        )}
      </div>
    </section>
  );
}
