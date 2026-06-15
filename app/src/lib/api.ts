import type {
  BuildCacheResponse,
  ConnectRequest,
  ConnectionStatusResponse,
  IndexedFieldsResponse,
  PageResponse,
  StreamEnd,
  StreamMeta,
} from "./types";
import type { StoredDoc } from "./db";

/**
 * Thrown by the client API helpers when a request fails. Carries a
 * user-friendly message and the HTTP status for UI handling.
 */
export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Network request failed";
    throw new ApiRequestError(message, 0);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const message =
      (data && typeof data === "object" && "message" in data
        ? String((data as { message: unknown }).message)
        : typeof data === "string" && data
          ? data
          : `Request failed with status ${res.status}`) ||
      `Request failed with status ${res.status}`;
    throw new ApiRequestError(message, res.status);
  }

  return data as T;
}

export function getConnectionStatus(): Promise<ConnectionStatusResponse> {
  return request<ConnectionStatusResponse>("/api/connection/status");
}

export function connect(
  payload: ConnectRequest,
): Promise<ConnectionStatusResponse> {
  return request<ConnectionStatusResponse>("/api/connect", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getIndexedFields(): Promise<IndexedFieldsResponse> {
  return request<IndexedFieldsResponse>("/api/indexes/data");
}

export function buildCache(
  filters: Record<string, string>,
): Promise<BuildCacheResponse> {
  return request<BuildCacheResponse>("/api/cache/build", {
    method: "POST",
    body: JSON.stringify({ filters }),
  });
}

export function getPage(params: {
  page: number;
  pageSize: number;
  sortField: string;
  ascending: boolean;
}): Promise<PageResponse> {
  const search = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    sortField: params.sortField,
    ascending: String(params.ascending),
  });
  return request<PageResponse>(`/api/get/page?${search.toString()}`);
}

export interface StreamHandlers {
  onMeta?: (meta: StreamMeta) => void;
  onBatch: (docs: StoredDoc[]) => void | Promise<void>;
  onEnd?: (end: StreamEnd) => void;
  signal?: AbortSignal;
  batchSize?: number;
}

/**
 * Streams matching documents from the backend as NDJSON. Documents are buffered
 * into batches and handed to {@code onBatch} so the caller can persist them to
 * IndexedDB and render the visible rows before the full result set arrives.
 */
export async function streamDocuments(
  filters: Record<string, string>,
  handlers: StreamHandlers,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/stream/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filters }),
      signal: handlers.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    const message =
      err instanceof Error ? err.message : "Network request failed";
    throw new ApiRequestError(message, 0);
  }

  if (!res.ok || !res.body) {
    const text = await res.text();
    let message = `Request failed with status ${res.status}`;
    try {
      const data = JSON.parse(text);
      if (data && typeof data === "object" && "message" in data) {
        message = String((data as { message: unknown }).message);
      }
    } catch {
      if (text) message = text;
    }
    throw new ApiRequestError(message, res.status);
  }

  const batchSize = handlers.batchSize ?? 200;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let batch: StoredDoc[] = [];

  const flush = async () => {
    if (batch.length === 0) return;
    const pending = batch;
    batch = [];
    await handlers.onBatch(pending);
  };

  const handleLine = async (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const msg = JSON.parse(trimmed);
    if (msg.type === "meta") {
      handlers.onMeta?.({
        total: msg.total ?? 0,
        indexedFields: msg.indexedFields ?? [],
      });
    } else if (msg.type === "doc") {
      batch.push({ id: msg.id, data: msg.document ?? {} });
      if (batch.length >= batchSize) await flush();
    } else if (msg.type === "end") {
      await flush();
      handlers.onEnd?.({ streamed: msg.streamed ?? 0, metrics: msg.metrics });
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newlineIndex: number;
    while ((newlineIndex = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 1);
      await handleLine(line);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) await handleLine(buffer);
  await flush();
}
