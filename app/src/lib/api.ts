import type {
  BuildCacheResponse,
  ConnectRequest,
  ConnectionStatusResponse,
  IndexedFieldsResponse,
  PageResponse,
} from "./types";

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
