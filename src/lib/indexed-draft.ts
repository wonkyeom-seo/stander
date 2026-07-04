import type { ProjectDocument } from "./types";

interface DraftRecord {
  document: ProjectDocument;
  savedAt: number;
}

const DB_NAME = "standrer";
const STORE_NAME = "drafts";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDraft(document: ProjectDocument): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(
      {
        document,
        savedAt: Date.now(),
      } satisfies DraftRecord,
      document.id,
    );
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function loadDraft(
  projectId: string,
): Promise<DraftRecord | null> {
  if (typeof indexedDB === "undefined") return null;
  const database = await openDatabase();
  const value = await new Promise<DraftRecord | undefined>((resolve, reject) => {
    const request = database
      .transaction(STORE_NAME, "readonly")
      .objectStore(STORE_NAME)
      .get(projectId);
    request.onsuccess = () => resolve(request.result as DraftRecord | undefined);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return value ?? null;
}

export async function removeDraft(projectId: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(projectId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}
