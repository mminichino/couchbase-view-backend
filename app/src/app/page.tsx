"use client";

import { useCallback, useEffect, useState } from "react";
import { ConnectionBar } from "@/components/ConnectionBar";
import { FilterPanel } from "@/components/FilterPanel";
import { PerformancePane, type PerfEntry } from "@/components/PerformancePane";
import { DataTable } from "@/components/DataTable";
import { Pagination } from "@/components/Pagination";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Spinner } from "@/components/ui/Spinner";
import {
  ApiRequestError,
  buildCache,
  getIndexedFields,
  getPage,
} from "@/lib/api";
import type {
  ConnectionStatusResponse,
  DocumentRecord,
} from "@/lib/types";

const MAX_PERF_ENTRIES = 8;

function mergeColumns(base: string[], docs: DocumentRecord[]): string[] {
  const seen = new Set(base);
  const merged = [...base];
  for (const doc of docs) {
    for (const key of Object.keys(doc)) {
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(key);
      }
    }
  }
  return merged;
}

export default function Home() {
  const [status, setStatus] = useState<ConnectionStatusResponse | null>(null);
  const connected = status?.state === "CONNECTED";

  // Indexed fields for the filter panel.
  const [fields, setFields] = useState<string[]>([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [fieldsError, setFieldsError] = useState("");

  // Filter values keyed by field name.
  const [filters, setFilters] = useState<Record<string, string>>({});

  // Table / paging state.
  const [columns, setColumns] = useState<string[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalDocuments, setTotalDocuments] = useState(0);
  const [sortField, setSortField] = useState("");
  const [ascending, setAscending] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);

  // Async UI state.
  const [searching, setSearching] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const [tableError, setTableError] = useState("");
  const [perfEntries, setPerfEntries] = useState<PerfEntry[]>([]);

  const pushPerf = useCallback((entry: PerfEntry) => {
    setPerfEntries((prev) => [entry, ...prev].slice(0, MAX_PERF_ENTRIES));
  }, []);

  const loadFields = useCallback(async () => {
    setFieldsLoading(true);
    setFieldsError("");
    try {
      const res = await getIndexedFields();
      setFields(res.fields ?? []);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : "Failed to load indexed fields";
      setFieldsError(message);
      setFields([]);
    } finally {
      setFieldsLoading(false);
    }
  }, []);

  // Load indexed fields whenever a connection is established.
  useEffect(() => {
    if (connected) {
      loadFields();
    } else {
      setFields([]);
      setFieldsError("");
      setFilters({});
    }
  }, [connected, loadFields]);

  const handleStatusChange = useCallback(
    (next: ConnectionStatusResponse) => setStatus(next),
    [],
  );

  const fetchPage = useCallback(
    async (opts: {
      page: number;
      pageSize: number;
      sortField: string;
      ascending: boolean;
    }) => {
      setPageLoading(true);
      setTableError("");
      try {
        const res = await getPage(opts);
        setDocuments(res.documents ?? []);
        setTotalDocuments(res.totalDocuments ?? 0);
        setPage(res.page);
        setPageSize(res.pageSize);
        setSortField(res.sortField);
        setAscending(res.ascending);
        setColumns((prev) => mergeColumns(prev, res.documents ?? []));
        pushPerf({ label: `Page ${res.page}`, metrics: res.metrics });
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.message
            : "Failed to fetch page data";
        setTableError(message);
      } finally {
        setPageLoading(false);
      }
    },
    [pushPerf],
  );

  const handleSearch = useCallback(async () => {
    const activeFilters = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v.trim() !== ""),
    );
    if (Object.keys(activeFilters).length === 0) {
      setTableError(
        "Enter at least one filter value before searching to build the cache.",
      );
      return;
    }

    setSearching(true);
    setTableError("");
    try {
      const build = await buildCache(activeFilters);
      pushPerf({ label: "Build cache", metrics: build.metrics });

      const baseColumns = build.indexedFields ?? [];
      setColumns(baseColumns);

      // Choose a valid sort field for the first page.
      const nextSort =
        sortField && baseColumns.includes(sortField)
          ? sortField
          : (baseColumns[0] ?? Object.keys(activeFilters)[0]);

      setHasSearched(true);
      await fetchPage({
        page: 1,
        pageSize,
        sortField: nextSort,
        ascending: true,
      });
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : "Failed to build cache";
      setTableError(message);
      setHasSearched(true);
    } finally {
      setSearching(false);
    }
  }, [filters, sortField, pageSize, fetchPage, pushPerf]);

  const handleSort = useCallback(
    (field: string) => {
      if (!hasSearched) return;
      const nextAscending = field === sortField ? !ascending : true;
      fetchPage({ page: 1, pageSize, sortField: field, ascending: nextAscending });
    },
    [hasSearched, sortField, ascending, pageSize, fetchPage],
  );

  const handlePageChange = useCallback(
    (nextPage: number) => {
      if (!hasSearched || !sortField) return;
      fetchPage({ page: nextPage, pageSize, sortField, ascending });
    },
    [hasSearched, sortField, pageSize, ascending, fetchPage],
  );

  const handlePageSizeChange = useCallback(
    (size: number) => {
      if (!hasSearched || !sortField) return;
      fetchPage({ page: 1, pageSize: size, sortField, ascending });
    },
    [hasSearched, sortField, ascending, fetchPage],
  );

  return (
    <div className="flex h-screen flex-col">
      <ConnectionBar onStatusChange={handleStatusChange} />

      <main className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left column: filters, performance, search */}
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto scroll-thin">
          <FilterPanel
            fields={fields}
            values={filters}
            loading={fieldsLoading}
            error={fieldsError}
            disabled={!connected}
            onChange={(field, value) =>
              setFilters((prev) => ({ ...prev, [field]: value }))
            }
            onClear={() => setFilters({})}
            onRetry={loadFields}
          />

          <PerformancePane entries={perfEntries} />

          <button
            type="button"
            onClick={handleSearch}
            disabled={!connected || searching}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {searching ? (
              <>
                <Spinner /> Building cache…
              </>
            ) : (
              <>
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                Search
              </>
            )}
          </button>
        </div>

        {/* Right column: data table + pagination */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-800 bg-slate-900/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">
              Records
            </h2>
            {pageLoading && (
              <span className="flex items-center gap-1.5 text-xs text-slate-400">
                <Spinner className="h-3 w-3" /> Loading
              </span>
            )}
          </div>

          {tableError && (
            <div className="px-3 pt-3">
              <ErrorBanner
                message={tableError}
                onDismiss={() => setTableError("")}
              />
            </div>
          )}

          <DataTable
            documents={documents}
            columns={columns}
            sortField={sortField}
            ascending={ascending}
            loading={pageLoading || searching}
            hasSearched={hasSearched}
            onSort={handleSort}
          />

          <Pagination
            page={page}
            pageSize={pageSize}
            totalDocuments={totalDocuments}
            disabled={!hasSearched || pageLoading || searching}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      </main>
    </div>
  );
}
