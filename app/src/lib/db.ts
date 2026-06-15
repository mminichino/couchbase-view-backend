import { openDB, type IDBPDatabase } from "idb";
import type { DocumentRecord } from "./types";

const DB_NAME = "couchbase-viewer";
const DB_VERSION = 1;
const STORE = "documents";

/** A document as persisted in IndexedDB: the Couchbase key plus its body. */
export interface StoredDoc {
  id: string;
  data: DocumentRecord;
}

/**
 * Compares two arbitrary JSON values for sorting. Nulls sort first, numbers
 * compare numerically, and everything else falls back to a locale-aware string
 * comparison so mixed/loosely-typed columns still produce a stable order.
 */
function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") {
    return a === b ? 0 : a ? 1 : -1;
  }
  const sa = typeof a === "object" ? JSON.stringify(a) : String(a);
  const sb = typeof b === "object" ? JSON.stringify(b) : String(b);
  return sa.localeCompare(sb, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Persistent, browser-side document store backed by IndexedDB. It replaces the
 * server-side cache collection: streamed documents are written here in batches,
 * and the table re-queries it on sort/filter/page rather than re-fetching from
 * the backend.
 */
export class DocumentStore {
  private dbPromise: Promise<IDBPDatabase> | null = null;

  private db(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: "id" });
          }
        },
      });
    }
    return this.dbPromise;
  }

  /** Removes every persisted document. Called before each new search. */
  async clear(): Promise<void> {
    const db = await this.db();
    await db.clear(STORE);
  }

  /** Bulk-inserts a batch of streamed documents in a single transaction. */
  async putBatch(docs: StoredDoc[]): Promise<void> {
    if (docs.length === 0) return;
    const db = await this.db();
    const tx = db.transaction(STORE, "readwrite");
    for (const doc of docs) {
      tx.store.put(doc);
    }
    await tx.done;
  }

  async count(): Promise<number> {
    const db = await this.db();
    return db.count(STORE);
  }

  /** Fetches documents by id, preserving the requested order. */
  async getByIds(ids: string[]): Promise<StoredDoc[]> {
    if (ids.length === 0) return [];
    const db = await this.db();
    const tx = db.transaction(STORE, "readonly");
    const results = await Promise.all(ids.map((id) => tx.store.get(id)));
    await tx.done;
    return results.filter((r): r is StoredDoc => Boolean(r));
  }

  /**
   * Scans every stored document and returns their ids ordered by the given
   * field. An empty {@code sortField} orders by document id. This is the single
   * IndexedDB read performed on a sort/filter change; paging then slices the
   * returned id list and fetches only the visible window via {@link getByIds}.
   */
  async orderedIds(sortField: string, ascending: boolean): Promise<string[]> {
    const db = await this.db();
    const entries: { id: string; value: unknown }[] = [];
    let cursor = await db.transaction(STORE, "readonly").store.openCursor();
    while (cursor) {
      const stored = cursor.value as StoredDoc;
      entries.push({
        id: stored.id,
        value: sortField ? stored.data?.[sortField] : stored.id,
      });
      cursor = await cursor.continue();
    }
    const direction = ascending ? 1 : -1;
    entries.sort((a, b) => compareValues(a.value, b.value) * direction);
    return entries.map((e) => e.id);
  }
}

/** Shared singleton store instance for the app. */
let sharedStore: DocumentStore | null = null;

export function getDocumentStore(): DocumentStore {
  if (!sharedStore) {
    sharedStore = new DocumentStore();
  }
  return sharedStore;
}
