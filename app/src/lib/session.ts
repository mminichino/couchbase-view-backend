/**
 * Persists the Couchbase connection settings in the browser so a session
 * survives page reloads and app restarts. On load the form is rehydrated and an
 * auto-reconnect is attempted. Note: this stores the password in localStorage,
 * which is acceptable for this internal data-viewer tool but not for a
 * multi-tenant deployment.
 */

const STORAGE_KEY = "couchbase-viewer:connection";

export interface ConnectionFormState {
  connectionString: string;
  username: string;
  password: string;
  sslEnabled: boolean;
  trustCertificate: string;
  dataBucket: string;
  dataScope: string;
  dataCollection: string;
}

export const INITIAL_CONNECTION_FORM: ConnectionFormState = {
  connectionString: "couchbase://localhost",
  username: "Administrator",
  password: "",
  sslEnabled: false,
  trustCertificate: "",
  dataBucket: "",
  dataScope: "_default",
  dataCollection: "_default",
};

export function loadConnectionForm(): ConnectionFormState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConnectionFormState>;
    return { ...INITIAL_CONNECTION_FORM, ...parsed };
  } catch {
    return null;
  }
}

export function saveConnectionForm(form: ConnectionFormState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  } catch {
    // Ignore quota / serialization failures; persistence is best-effort.
  }
}

export function clearConnectionForm(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}
