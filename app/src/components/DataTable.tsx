"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  type ColumnDef,
  type SortingState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { StoredDoc } from "@/lib/db";
import { Spinner } from "./ui/Spinner";

const ROW_HEIGHT = 33;

/** Row type fed to TanStack Table; columns are display-only and rendered manually. */
type RowData = StoredDoc | undefined;

const EMPTY_DATA: RowData[] = [];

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
  columns,
  viewIds,
  loadRows,
  sortField,
  ascending,
  loading,
  streaming,
  hasSearched,
  searchEpoch,
  onSort,
}: {
  columns: string[];
  /** Ordered document ids for the current page / virtual window. */
  viewIds: string[];
  /** Lazily fetches the given documents from IndexedDB. */
  loadRows: (ids: string[]) => Promise<StoredDoc[]>;
  sortField: string;
  ascending: boolean;
  loading: boolean;
  streaming: boolean;
  hasSearched: boolean;
  /** Bumped on each new search so the row cache can be invalidated. */
  searchEpoch: number;
  onSort: (field: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rowCache, setRowCache] = useState<Map<string, StoredDoc>>(new Map());

  // A new search clears the underlying documents, so drop any cached rows.
  useEffect(() => {
    setRowCache(new Map());
  }, [searchEpoch]);

  const columnDefs = useMemo<ColumnDef<RowData>[]>(
    () => columns.map((col) => ({ id: col, header: col })),
    [columns],
  );

  const sorting = useMemo<SortingState>(
    () => (sortField ? [{ id: sortField, desc: !ascending }] : []),
    [sortField, ascending],
  );

  const table = useReactTable<RowData>({
    data: EMPTY_DATA,
    columns: columnDefs,
    state: { sorting },
    manualSorting: true,
    getCoreRowModel: getCoreRowModel(),
  });

  const leafColumns = table.getAllLeafColumns();

  const rowVirtualizer = useVirtualizer({
    count: viewIds.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  // Lazily load the documents for the rows currently in (or near) the viewport.
  useEffect(() => {
    const needed: string[] = [];
    for (const item of virtualItems) {
      const id = viewIds[item.index];
      if (id && !rowCache.has(id)) needed.push(id);
    }
    if (needed.length === 0) return;
    let cancelled = false;
    loadRows(needed).then((docs) => {
      if (cancelled || docs.length === 0) return;
      setRowCache((prev) => {
        const next = new Map(prev);
        for (const doc of docs) next.set(doc.id, doc);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [virtualItems, viewIds, rowCache, loadRows]);

  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? totalSize - virtualItems[virtualItems.length - 1].end
      : 0;

  const showEmpty = hasSearched && !streaming && viewIds.length === 0;

  return (
    <div ref={containerRef} className="relative flex-1 overflow-auto scroll-thin">
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px]">
          <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900/90 px-4 py-2 text-sm text-slate-200">
            <Spinner /> {streaming ? "Streaming documents…" : "Loading data…"}
          </div>
        </div>
      )}

      {columns.length === 0 ? (
        <div className="flex h-full min-h-48 items-center justify-center p-8 text-center text-sm text-slate-500">
          {hasSearched
            ? "No records to display. Adjust your filters and search again."
            : "Run a search to stream records into the browser and display them."}
        </div>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="bg-slate-800/95 backdrop-blur">
                {headerGroup.headers.map((header) => {
                  const active = header.column.id === sortField;
                  return (
                    <th
                      key={header.id}
                      onClick={() => onSort(header.column.id)}
                      title={`Sort by ${header.column.id}`}
                      className={`cursor-pointer select-none whitespace-nowrap border-b border-slate-700 px-2.5 py-2 text-left font-semibold transition hover:bg-slate-700/60 ${
                        active ? "text-indigo-200" : "text-slate-300"
                      }`}
                    >
                      <span className="inline-flex items-center">
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        <SortIcon
                          direction={
                            active ? (ascending ? "asc" : "desc") : null
                          }
                        />
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {showEmpty ? (
              <tr>
                <td
                  colSpan={leafColumns.length}
                  className="px-3 py-8 text-center text-sm text-slate-500"
                >
                  No records match the current filters.
                </td>
              </tr>
            ) : (
              <>
                {paddingTop > 0 && (
                  <tr>
                    <td colSpan={leafColumns.length} style={{ height: paddingTop }} />
                  </tr>
                )}
                {virtualItems.map((item) => {
                  const id = viewIds[item.index];
                  const doc = id ? rowCache.get(id) : undefined;
                  return (
                    <tr
                      key={id ?? item.index}
                      style={{ height: ROW_HEIGHT }}
                      className="border-b border-slate-800/70 odd:bg-slate-900/30 hover:bg-slate-800/40"
                    >
                      {leafColumns.map((col) => {
                        if (!doc) {
                          return (
                            <td
                              key={col.id}
                              className="max-w-[20rem] truncate whitespace-nowrap px-2.5 py-1.5 text-slate-600"
                            >
                              …
                            </td>
                          );
                        }
                        const text = formatCell(doc.data[col.id]);
                        return (
                          <td
                            key={col.id}
                            title={text}
                            className="max-w-[20rem] truncate whitespace-nowrap px-2.5 py-1.5 text-slate-300"
                          >
                            {text}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {paddingBottom > 0 && (
                  <tr>
                    <td
                      colSpan={leafColumns.length}
                      style={{ height: paddingBottom }}
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
