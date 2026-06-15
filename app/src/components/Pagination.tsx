"use client";

import { useMemo } from "react";
import type { PageSizeOption } from "@/lib/types";

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [10, 25, 50, 100, "All"];

function pageList(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  pageSize,
  totalDocuments,
  disabled,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: PageSizeOption;
  totalDocuments: number;
  disabled: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
}) {
  const showAll = pageSize === "All";
  const effectiveSize = showAll ? Math.max(totalDocuments, 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalDocuments / effectiveSize));
  const pages = useMemo(() => pageList(page, totalPages), [page, totalPages]);

  const from = totalDocuments === 0 ? 0 : showAll ? 1 : (page - 1) * pageSize + 1;
  const to = showAll
    ? totalDocuments
    : Math.min(page * pageSize, totalDocuments);

  const btn =
    "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-slate-700 bg-slate-800/60 px-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/60 px-3 py-2">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span>
          {showAll ? (
            <>Showing all {totalDocuments.toLocaleString()}</>
          ) : (
            <>
              {from}–{to} of {totalDocuments.toLocaleString()}
            </>
          )}
        </span>
        <span className="text-slate-600">|</span>
        <label className="flex items-center gap-1.5">
          Rows
          <select
            value={String(pageSize)}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value;
              onPageSizeChange(v === "All" ? "All" : Number(v));
            }}
            className="rounded-md border border-slate-700 bg-slate-800/60 px-1.5 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500 disabled:opacity-40"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={String(opt)} value={String(opt)}>
                {opt}
              </option>
            ))}
          </select>
        </label>
        {showAll && (
          <span className="text-[11px] text-slate-500">
            (virtual scroll)
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          className={btn}
          disabled={disabled || showAll || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Prev
        </button>
        {!showAll &&
          pages.map((p, idx) =>
            p === "..." ? (
              <span key={`gap-${idx}`} className="px-1 text-xs text-slate-600">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                disabled={disabled}
                onClick={() => onPageChange(p)}
                className={`${btn} ${
                  p === page
                    ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                    : ""
                }`}
              >
                {p}
              </button>
            ),
          )}
        <button
          type="button"
          className={btn}
          disabled={disabled || showAll || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
