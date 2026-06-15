export type ConnectionState =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "FAILED";

export interface CollectionLocation {
  bucket: string;
  scope: string;
  collection: string;
}

export interface ConnectRequest {
  connectionString: string;
  username: string;
  password: string;
  sslEnabled: boolean;
  trustCertificate?: string | null;
  dataCollection: CollectionLocation;
  cacheCollection: CollectionLocation;
}

export interface ConnectionStatusResponse {
  state: ConnectionState;
  connectionString: string | null;
  dataCollection: CollectionLocation | null;
  cacheCollection: CollectionLocation | null;
  connectedAt: string | null;
  message: string | null;
}

export interface IndexedFieldsResponse {
  fields: string[];
}

export interface CacheStatsResponse {
  documentCount: number;
}

export interface PerformanceMetrics {
  totalDurationMs: number;
  operationDurationsMs: Record<string, number>;
}

export interface BuildCacheResponse {
  documentsCopied: number;
  indexedFields: string[];
  metrics: PerformanceMetrics;
}

export type DocumentRecord = Record<string, unknown>;

/** Leading message of a document stream describing the result set. */
export interface StreamMeta {
  total: number;
  indexedFields: string[];
}

/** Terminating message of a document stream carrying backend timings. */
export interface StreamEnd {
  streamed: number;
  metrics: PerformanceMetrics;
}

/** Rows-per-page options; "All" virtualizes the entire result set. */
export type PageSizeOption = number | "All";

export interface PageResponse {
  page: number;
  pageSize: number;
  sortField: string;
  ascending: boolean;
  totalDocuments: number;
  documents: DocumentRecord[];
  metrics: PerformanceMetrics;
}

export interface ApiError {
  status: number;
  title?: string;
  detail?: string;
  message: string;
}
