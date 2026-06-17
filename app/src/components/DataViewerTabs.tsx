"use client";

import { useCallback, useState } from "react";
import { DataViewerTab } from "@/components/DataViewerTab";
import { releaseDocumentStore } from "@/lib/db";

interface ViewerTab {
  id: string;
  label: string;
}

let nextTabNumber = 1;

function createTab(): ViewerTab {
  const n = nextTabNumber++;
  return { id: crypto.randomUUID(), label: `Tab ${n}` };
}

let sharedInitial: { tabs: ViewerTab[]; activeId: string } | null = null;

function getInitialTabs(): { tabs: ViewerTab[]; activeId: string } {
  if (!sharedInitial) {
    const tab = createTab();
    sharedInitial = { tabs: [tab], activeId: tab.id };
  }
  return sharedInitial;
}

export function DataViewerTabs({
  connected,
  fields,
  fieldsLoading,
  fieldsError,
  onRetryLoadFields,
}: {
  connected: boolean;
  fields: string[];
  fieldsLoading: boolean;
  fieldsError: string;
  onRetryLoadFields: () => void;
}) {
  const [tabs, setTabs] = useState<ViewerTab[]>(() => getInitialTabs().tabs);
  const [activeTabId, setActiveTabId] = useState<string>(
    () => getInitialTabs().activeId,
  );

  const addTab = useCallback(() => {
    const tab = createTab();
    setTabs((prev) => [...prev, tab]);
    setActiveTabId(tab.id);
  }, []);

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          setActiveTabId(next[0].id);
        }
        releaseDocumentStore(tabId);
        return next;
      });
    },
    [activeTabId],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-1 border-b border-slate-800 bg-slate-900/40 px-2">
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              className={`group flex items-center gap-1 border-b-2 px-3 py-2 text-xs font-medium transition ${
                active
                  ? "border-indigo-500 text-indigo-200"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTabId(tab.id)}
                className="truncate max-w-[8rem]"
              >
                {tab.label}
              </button>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => closeTab(tab.id)}
                  title="Close tab"
                  className="rounded p-0.5 text-slate-500 opacity-0 transition hover:bg-slate-800 hover:text-slate-200 group-hover:opacity-100"
                >
                  <svg
                    className="h-3 w-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={addTab}
          title="New tab"
          className="ml-1 rounded-md px-2 py-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
        {tabs.map((tab) => (
          <DataViewerTab
            key={tab.id}
            tabId={tab.id}
            connected={connected}
            fields={fields}
            fieldsLoading={fieldsLoading}
            fieldsError={fieldsError}
            onRetryLoadFields={onRetryLoadFields}
            hidden={tab.id !== activeTabId}
          />
        ))}
      </div>
    </div>
  );
}
