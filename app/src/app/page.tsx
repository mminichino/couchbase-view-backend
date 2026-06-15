"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConnectionBar } from "@/components/ConnectionBar";
import { FilterPanel } from "@/components/FilterPanel";
import { PerformancePane, type PerfEntry } from "@/components/PerformancePane";
import { DataTable } from "@/components/DataTable";
import { Pagination } from "@/components/Pagination";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { Spinner } from "@/components/ui/Spinner";
import { ApiRequestError, getIndexedFields, streamDocuments } from "@/lib/api";
import { getDocumentStore } from "@/lib/db";
import type {
  ConnectionStatusResponse,
  PageSizeOption,
  PerformanceMetrics,
} from "@/lib/types";

const MAX_PERF_ENTRIES = 8;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

export default function Home() {
  const store = getDocumentStore();

  const [status, setStatus] = useState<ConnectionStatusResponse | null>(null);
  const connected = status?.state === "CONNECTED";

  // Indexed fields for the filter panel.
  const [fields, setFields] = useState<string[]>([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [fieldsError, setFieldsError] = useState("");

  // Filter values keyed by field name.
  const [filters, setFilters] = useState<Record<string, string>>({});

  // Table state. Documents live in IndexedDB; only ordered ids + the visible
  // window are held in memory.
  const [columns, setColumns] = useState<string[]>([]);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>("All");
  const [sortField, setSortField] = useState("");
  const [ascending, setAscending] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchEpoch, setSearchEpoch] = useState(0);
  const [matchedCount, setMatchedCount] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);

  // Async UI state.
  const [streaming, setStreaming] = useState(false);
  const [tableBusy, setTableBusy] = useState(false);
  const [tableError, setTableError] = useState("");
  const [perfEntries, setPerfEntries] = useState<PerfEntry[]>([]);

  const abortRef = useRef<AbortController | null>(null);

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

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleStatusChange = useCallback(
    (next: ConnectionStatusResponse) => setStatus(next),
    [],
  );

  const loadRows = useCallback(
    (ids: string[]) => store.getByIds(ids),
    [store],
  );

  const handleSearch = useCallback(async () => {
    const activeFilters = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v.trim() !== ""),
    );
    if (Object.keys(activeFilters).length === 0) {
      setTableError("Enter at least one filter value before searching.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setHasSearched(true);
    setTableError("");
    setColumns([]);
    setOrderedIds([]);
    setMatchedCount(0);
    setLoadedCount(0);
    setPage(1);
    setSearchEpoch((n) => n + 1);

    const arrivalIds: string[] = [];
    const columnSet = new Set<string>();
    let baseColumns: string[] = [];
    let endMetrics: PerformanceMetrics | undefined;
    let streamed = 0;
    let firstRowMs = 0;
    let writeMs = 0;
    const started = performance.now();

    try {
      await store.clear();

      await streamDocuments(activeFilters, {
        signal: controller.signal,
        onMeta: (meta) => {
          baseColumns = meta.indexedFields;
          for (const field of meta.indexedFields) columnSet.add(field);
          setColumns([...columnSet]);
          setMatchedCount(meta.total);
        },
        onBatch: async (docs) => {
          const writeStart = performance.now();
          await store.putBatch(docs);
          writeMs += performance.now() - writeStart;
          if (firstRowMs === 0) firstRowMs = performance.now() - started;
          for (const doc of docs) {
            arrivalIds.push(doc.id);
            for (const key of Object.keys(doc.data)) columnSet.add(key);
          }
          setColumns([...columnSet]);
          setLoadedCount(arrivalIds.length);
          setOrderedIds([...arrivalIds]);
        },
        onEnd: (end) => {
          endMetrics = end.metrics;
          streamed = end.streamed;
        },
      });

      // Apply the default sort now that every document is in IndexedDB.
      const nextSort =
        sortField && columnSet.has(sortField)
          ? sortField
          : (baseColumns[0] ?? "");
      setSortField(nextSort);
      setAscending(true);

      const sortStart = performance.now();
      const ordered = await store.orderedIds(nextSort, true);
      const sortMs = performance.now() - sortStart;
      setOrderedIds(ordered);

      const totalMs = performance.now() - started;
      const throughput =
        totalMs > 0 ? Math.round((streamed / totalMs) * 1000) : 0;

      pushPerf({
        label: "Stream → IndexedDB",
        metrics: {
          totalDurationMs: Math.round(totalMs),
          operationDurationsMs: {
            ...(endMetrics?.operationDurationsMs ?? {}),
            timeToFirstRow: Math.round(firstRowMs),
            writeIndexedDB: Math.round(writeMs),
            sortIndexedDB: Math.round(sortMs),
          },
        },
        stats: [
          { label: "Documents", value: streamed.toLocaleString() },
          { label: "Throughput", value: `${throughput.toLocaleString()} docs/s` },
        ],
      });
    } catch (err) {
      if (isAbortError(err)) return;
      const message =
        err instanceof ApiRequestError
          ? err.message
          : "Failed to stream documents";
      setTableError(message);
    } finally {
      if (abortRef.current === controller) {
        setStreaming(false);
        abortRef.current = null;
      }
    }
  }, [filters, sortField, store, pushPerf]);

  const handleSort = useCallback(
    async (field: string) => {
      if (!hasSearched || streaming) return;
      const nextAscending = field === sortField ? !ascending : true;
      setTableBusy(true);
      try {
        const sortStart = performance.now();
        const ordered = await store.orderedIds(field, nextAscending);
        const sortMs = performance.now() - sortStart;
        setSortField(field);
        setAscending(nextAscending);
        setOrderedIds(ordered);
        setPage(1);
        pushPerf({
          label: `Sort: ${field}`,
          metrics: {
            totalDurationMs: Math.round(sortMs),
            operationDurationsMs: { sortIndexedDB: Math.round(sortMs) },
          },
          stats: [{ label: "Rows", value: ordered.length.toLocaleString() }],
        });
      } finally {
        setTableBusy(false);
      }
    },
    [hasSearched, streaming, sortField, ascending, store, pushPerf],
  );

  const handlePageChange = useCallback(
    async (nextPage: number) => {
      if (!hasSearched || streaming || pageSize === "All") return;
      setTableBusy(true);
      try {
        const offset = (nextPage - 1) * pageSize;
        const ids = orderedIds.slice(offset, offset + pageSize);
        const queryStart = performance.now();
        await store.getByIds(ids);
        const queryMs = performance.now() - queryStart;
        setPage(nextPage);
        pushPerf({
          label: `Page ${nextPage}`,
          metrics: {
            totalDurationMs: Math.round(queryMs),
            operationDurationsMs: { queryIndexedDB: Math.round(queryMs) },
          },
          stats: [{ label: "Rows", value: ids.length.toLocaleString() }],
        });
      } finally {
        setTableBusy(false);
      }
    },
    [hasSearched, streaming, pageSize, orderedIds, store, pushPerf],
  );

  const handlePageSizeChange = useCallback(
    (size: PageSizeOption) => {
      setPageSize(size);
      setPage(1);
    },
    [],
  );

  const viewIds = useMemo(() => {
    if (pageSize === "All") return orderedIds;
    const offset = (page - 1) * pageSize;
    return orderedIds.slice(offset, offset + pageSize);
  }, [orderedIds, page, pageSize]);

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
            disabled={!connected || streaming}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {streaming ? (
              <>
                <Spinner /> Streaming…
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
            {streaming && (
              <span className="flex items-center gap-1.5 text-xs text-slate-400">
                <Spinner className="h-3 w-3" /> Streaming{" "}
                {loadedCount.toLocaleString()}
                {matchedCount > 0 ? ` / ${matchedCount.toLocaleString()}` : ""}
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
            columns={columns}
            viewIds={viewIds}
            loadRows={loadRows}
            sortField={sortField}
            ascending={ascending}
            loading={tableBusy}
            streaming={streaming}
            hasSearched={hasSearched}
            searchEpoch={searchEpoch}
            onSort={handleSort}
          />

          <Pagination
            page={page}
            pageSize={pageSize}
            totalDocuments={orderedIds.length}
            disabled={!hasSearched || streaming}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      </main>
    </div>
  );
}
