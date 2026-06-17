"use client";

import { useCallback, useEffect, useState } from "react";
import { ConnectionBar } from "@/components/ConnectionBar";
import { DataViewerTabs } from "@/components/DataViewerTabs";
import { ApiRequestError, getIndexedFields } from "@/lib/api";
import type { ConnectionStatusResponse } from "@/lib/types";

export default function Home() {
  const [status, setStatus] = useState<ConnectionStatusResponse | null>(null);
  const connected = status?.state === "CONNECTED";

  const [fields, setFields] = useState<string[]>([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [fieldsError, setFieldsError] = useState("");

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

  useEffect(() => {
    if (connected) {
      loadFields();
    } else {
      setFields([]);
      setFieldsError("");
    }
  }, [connected, loadFields]);

  const handleStatusChange = useCallback(
    (next: ConnectionStatusResponse) => setStatus(next),
    [],
  );

  return (
    <div className="flex h-screen flex-col">
      <ConnectionBar onStatusChange={handleStatusChange} />

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <DataViewerTabs
          connected={connected}
          fields={fields}
          fieldsLoading={fieldsLoading}
          fieldsError={fieldsError}
          onRetryLoadFields={loadFields}
        />
      </main>
    </div>
  );
}
