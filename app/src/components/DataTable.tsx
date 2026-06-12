"use client";

import { useMemo } from "react";
import type { DocumentRecord } from "@/lib/types";
import { Spinner } from "./ui/Spinner";

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

function SortIcon({ direction }: { direction: "asc" | "desc" | null }) {
  return (
    <span className="ml-1 inline-flex flex-col leading-none">
      <svg
        className={`h-2 w-2 ${
          direction === "asc" ? "text-indigo-300" : "text-slate-600"
        }`}
        viewBox="0 0 8 5"
        fill="currentColor"
      >
        <path d="M4 0 8 5H0z" />
      </svg>
      <svg
        className={`h-2 w-2 ${
          direction === "desc" ? "text-indigo-300" : "text-slate-600"
        }`}
        viewBox="0 0 8 5"
        fill="currentColor"
      >
        <path d="M4 5 0 0h8z" />
      </svg>
    </span>
  );
}

export function DataTable({
  documents,
  columns: providedColumns,
  sortField,
  ascending,
  loading,
  hasSearched,
  onSort,
}: {
  documents: DocumentRecord[];
  columns: string[];
  sortField: string;
  ascending: boolean;
  loading: boolean;
  hasSearched: boolean;
  onSort: (field: string) => void;
}) {
  // Prefer explicit columns (from indexed fields / prior pages); otherwise
  // derive the union of keys across the current page's documents.
  const columns = useMemo(() => {
    if (providedColumns.length > 0) return providedColumns;
    const keys = new Set<string>();
    for (const doc of documents) {
      Object.keys(doc).forEach((k) => keys.add(k));
    }
    return [...keys];
  }, [providedColumns, documents]);

  return (
    <div className="relative flex-1 overflow-auto scroll-thin">
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900/90 px-4 py-2 text-sm text-slate-200">
            <Spinner /> Loading data…
          </div>
        </div>
      )}

      {columns.length === 0 ? (
        <div className="flex h-full min-h-48 items-center justify-center p-8 text-center text-sm text-slate-500">
          {hasSearched
            ? "No records to display. Adjust your filters and search again."
            : "Run a search to populate the cache and display records."}
        </div>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-800/95 backdrop-blur">
              {columns.map((col) => {
                const active = col === sortField;
                return (
                  <th
                    key={col}
                    onClick={() => onSort(col)}
                    title={`Sort by ${col}`}
                    className={`cursor-pointer select-none whitespace-nowrap border-b border-slate-700 px-2.5 py-2 text-left font-semibold transition hover:bg-slate-700/60 ${
                      active ? "text-indigo-200" : "text-slate-300"
                    }`}
                  >
                    <span className="inline-flex items-center">
                      {col}
                      <SortIcon
                        direction={active ? (ascending ? "asc" : "desc") : null}
                      />
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {documents.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-8 text-center text-sm text-slate-500"
                >
                  {hasSearched
                    ? "No records on this page."
                    : "Run a search to display records."}
                </td>
              </tr>
            ) : (
              documents.map((doc, rowIdx) => (
                <tr
                  key={rowIdx}
                  className="border-b border-slate-800/70 odd:bg-slate-900/30 hover:bg-slate-800/40"
                >
                  {columns.map((col) => {
                    const text = formatCell(doc[col]);
                    return (
                      <td
                        key={col}
                        title={text}
                        className="max-w-[20rem] truncate whitespace-nowrap px-2.5 py-1.5 text-slate-300"
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
