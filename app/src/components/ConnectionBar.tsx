"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiRequestError, connect, getConnectionStatus } from "@/lib/api";
import type {
  ConnectRequest,
  ConnectionState,
  ConnectionStatusResponse,
} from "@/lib/types";
import {
  INITIAL_CONNECTION_FORM,
  clearConnectionForm,
  loadConnectionForm,
  saveConnectionForm,
  type ConnectionFormState,
} from "@/lib/session";
import { Spinner } from "./ui/Spinner";
import { ErrorBanner } from "./ui/ErrorBanner";

const STATUS_META: Record<
  ConnectionState,
  { label: string; dot: string; text: string; ring: string }
> = {
  CONNECTED: {
    label: "Connected",
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    ring: "ring-emerald-400/30",
  },
  CONNECTING: {
    label: "Connecting",
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
    ring: "ring-amber-400/30",
  },
  FAILED: {
    label: "Failed",
    dot: "bg-red-400",
    text: "text-red-300",
    ring: "ring-red-400/30",
  },
  DISCONNECTED: {
    label: "Disconnected",
    dot: "bg-slate-500",
    text: "text-slate-400",
    ring: "ring-slate-500/30",
  },
};

type FormState = ConnectionFormState;

const INITIAL_FORM: FormState = INITIAL_CONNECTION_FORM;

function StatusBadge({ state }: { state: ConnectionState }) {
  const meta = STATUS_META[state] ?? STATUS_META.DISCONNECTED;
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full bg-slate-800/80 px-3 py-1 text-xs font-medium ring-1 ${meta.ring} ${meta.text}`}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </span>
      <input
        {...props}
        className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50"
      />
    </label>
  );
}

export function ConnectionBar({
  onStatusChange,
}: {
  onStatusChange: (status: ConnectionStatusResponse) => void;
}) {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [status, setStatus] = useState<ConnectionStatusResponse>({
    state: "DISCONNECTED",
    connectionString: null,
    dataCollection: null,
    cacheCollection: null,
    connectedAt: null,
    message: null,
  });
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(true);
  const statusRef = useRef(status);
  statusRef.current = status;

  const applyStatus = useCallback(
    (next: ConnectionStatusResponse) => {
      setStatus(next);
      onStatusChange(next);
    },
    [onStatusChange],
  );

  const connectWith = useCallback(
    async (current: FormState) => {
      setError("");
      setConnecting(true);
      applyStatus({
        ...statusRef.current,
        state: "CONNECTING",
        message: "Connecting",
      });
      const dataCollection = {
        bucket: current.dataBucket.trim(),
        scope: current.dataScope.trim(),
        collection: current.dataCollection.trim(),
      };
      const payload: ConnectRequest = {
        connectionString: current.connectionString.trim(),
        username: current.username.trim(),
        password: current.password,
        sslEnabled: current.sslEnabled,
        trustCertificate: current.trustCertificate.trim() || null,
        dataCollection,
        // The cache collection is no longer used by the UI, but the backend
        // contract still requires it; mirror the data collection to satisfy it.
        cacheCollection: dataCollection,
      };
      try {
        const next = await connect(payload);
        applyStatus(next);
        if (next.state === "CONNECTED") {
          setExpanded(false);
          saveConnectionForm(current);
        }
        if (next.state === "FAILED") {
          setError(next.message ?? "Connection failed");
        }
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.message
            : "Unexpected error while connecting";
        setError(message);
        applyStatus({ ...statusRef.current, state: "FAILED", message });
      } finally {
        setConnecting(false);
      }
    },
    [applyStatus],
  );

  // Rehydrate the saved session, then auto-reconnect if the backend isn't
  // already holding a live connection.
  useEffect(() => {
    const saved = loadConnectionForm();
    if (saved) setForm(saved);
    let active = true;
    (async () => {
      try {
        const current = await getConnectionStatus();
        if (!active) return;
        applyStatus(current);
        if (current.state === "CONNECTED") {
          setExpanded(false);
          return;
        }
        if (saved && saved.dataBucket.trim()) {
          await connectWith(saved);
        }
      } catch {
        if (active && saved && saved.dataBucket.trim()) {
          await connectWith(saved);
        }
      }
    })();
    return () => {
      active = false;
    };
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the backend status endpoint so the indicator stays accurate.
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const next = await getConnectionStatus();
        if (active) applyStatus(next);
      } catch {
        // Silent: polling failures shouldn't spam the UI; the badge stays as-is.
      }
    };
    const id = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [applyStatus]);

  const update = (key: keyof FormState, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    await connectWith(form);
  };

  const handleForget = () => {
    clearConnectionForm();
    setForm(INITIAL_FORM);
  };

  const connected = status.state === "CONNECTED";

  return (
    <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur">
      <div className="flex items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <ellipse cx="12" cy="6" rx="8" ry="3" />
              <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
              <path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-100">
              Couchbase Data Viewer
            </h1>
            <p className="text-xs text-slate-500">
              {connected && status.dataCollection
                ? `${status.dataCollection.bucket}.${status.dataCollection.scope}.${status.dataCollection.collection}`
                : "Not connected"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <StatusBadge state={status.state} />
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          >
            {expanded ? "Hide" : "Connection"}
          </button>
        </div>
      </div>

      {expanded && (
        <form
          onSubmit={handleConnect}
          className="space-y-4 border-t border-slate-800 px-5 py-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label="Connection String"
              value={form.connectionString}
              onChange={(e) => update("connectionString", e.target.value)}
              placeholder="couchbase://localhost"
              required
            />
            <Field
              label="Username"
              value={form.username}
              onChange={(e) => update("username", e.target.value)}
              required
            />
            <Field
              label="Password"
              type="password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              required
            />
            <label className="flex items-end gap-2 pb-1.5">
              <input
                type="checkbox"
                checked={form.sslEnabled}
                onChange={(e) => update("sslEnabled", e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500/50"
              />
              <span className="text-sm text-slate-300">Enable TLS / SSL</span>
            </label>
          </div>

          <fieldset className="rounded-lg border border-slate-800 p-3">
            <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Data Collection
            </legend>
            <div className="grid grid-cols-3 gap-2">
              <Field
                label="Bucket"
                value={form.dataBucket}
                onChange={(e) => update("dataBucket", e.target.value)}
                required
              />
              <Field
                label="Scope"
                value={form.dataScope}
                onChange={(e) => update("dataScope", e.target.value)}
                required
              />
              <Field
                label="Collection"
                value={form.dataCollection}
                onChange={(e) => update("dataCollection", e.target.value)}
                required
              />
            </div>
          </fieldset>

          {form.sslEnabled && (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                Trust Certificate (PEM, optional)
              </span>
              <textarea
                value={form.trustCertificate}
                onChange={(e) => update("trustCertificate", e.target.value)}
                rows={3}
                placeholder="-----BEGIN CERTIFICATE-----"
                className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50"
              />
            </label>
          )}

          {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

          <div className="flex items-center justify-end gap-3">
            {status.connectedAt && connected && (
              <span className="text-xs text-slate-500">
                Connected at {new Date(status.connectedAt).toLocaleString()}
              </span>
            )}
            <button
              type="button"
              onClick={handleForget}
              className="rounded-md border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
            >
              Forget session
            </button>
            <button
              type="submit"
              disabled={connecting}
              className="inline-flex items-center gap-2 rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {connecting && <Spinner />}
              {connecting ? "Connecting…" : connected ? "Reconnect" : "Connect"}
            </button>
          </div>
        </form>
      )}
    </header>
  );
}
