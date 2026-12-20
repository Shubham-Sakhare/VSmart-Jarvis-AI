// Browser-local IndexedDB persistence for user-uploaded custom 3D .glb/.gltf hologram library

const DB_NAME = 'vsmart_3d_hologram_db';
const DB_VERSION = 2;
const LEGACY_STORE_NAME = 'models';
const LEGACY_MODEL_KEY = 'active_custom_glb';
const LIBRARY_STORE_NAME = 'library';

export interface StoredCustomGlb {
  fileName: string;
  buffer: ArrayBuffer;
  savedAt: string;
}

export interface StoredCustomGlbMeta {
  id: string;
  fileName: string;
  savedAt: string;
  sizeBytes: number;
}

export interface StoredCustomGlbRecord extends StoredCustomGlbMeta {
  buffer: ArrayBuffer;
}

function createGlbId(): string {
  return `glb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function openModelDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.createObjectStore(LEGACY_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(LIBRARY_STORE_NAME)) {
        db.createObjectStore(LIBRARY_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open 3D model DB'));
  });
}

async function migrateLegacyModelIfNeeded(db: IDBDatabase): Promise<void> {
  try {
    const hasLib = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(LIBRARY_STORE_NAME, 'readonly');
      const req = tx.objectStore(LIBRARY_STORE_NAME).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => reject(req.error);
    });
    if (hasLib > 0) return;

    const legacy = await new Promise<StoredCustomGlb | null>((resolve, reject) => {
      const tx = db.transaction(LEGACY_STORE_NAME, 'readonly');
      const req = tx.objectStore(LEGACY_STORE_NAME).get(LEGACY_MODEL_KEY);
      req.onsuccess = () => {
        const val = req.result as StoredCustomGlb | undefined;
        resolve(val && val.buffer instanceof ArrayBuffer ? val : null);
      };
      req.onerror = () => reject(req.error);
    });
    if (!legacy) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LIBRARY_STORE_NAME, 'readwrite');
      const rec: StoredCustomGlbRecord = {
        id: createGlbId(),
        fileName: legacy.fileName,
        buffer: legacy.buffer,
        savedAt: legacy.savedAt || new Date().toISOString(),
        sizeBytes: legacy.buffer.byteLength,
      };
      tx.objectStore(LIBRARY_STORE_NAME).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal migration error
  }
}

export async function addCustomGlbModel(
  fileName: string,
  buffer: ArrayBuffer
): Promise<StoredCustomGlbMeta> {
  const db = await openModelDb();
  try {
    const record: StoredCustomGlbRecord = {
      id: createGlbId(),
      fileName,
      buffer,
      savedAt: new Date().toISOString(),
      sizeBytes: buffer.byteLength,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LIBRARY_STORE_NAME, 'readwrite');
      tx.objectStore(LIBRARY_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save GLB model'));
    });
    return {
      id: record.id,
      fileName: record.fileName,
      savedAt: record.savedAt,
      sizeBytes: record.sizeBytes,
    };
  } finally {
    db.close();
  }
}

export async function listCustomGlbModels(): Promise<StoredCustomGlbMeta[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openModelDb();
    try {
      await migrateLegacyModelIfNeeded(db);
      return await new Promise<StoredCustomGlbMeta[]>((resolve, reject) => {
        const tx = db.transaction(LIBRARY_STORE_NAME, 'readonly');
        const req = tx.objectStore(LIBRARY_STORE_NAME).getAll();
        req.onsuccess = () => {
          const raw = (req.result as StoredCustomGlbRecord[]) ?? [];
          const list = raw
            .filter((item) => item && typeof item.id === 'string' && typeof item.fileName === 'string')
            .map((item) => ({
              id: item.id,
              fileName: item.fileName,
              savedAt: item.savedAt || '',
              sizeBytes: item.sizeBytes ?? (item.buffer instanceof ArrayBuffer ? item.buffer.byteLength : 0),
            }))
            .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
          resolve(list);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to list GLB models'));
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function getCustomGlbModelById(id: string): Promise<StoredCustomGlbRecord | null> {
  if (typeof indexedDB === 'undefined' || !id) return null;
  try {
    const db = await openModelDb();
    try {
      return await new Promise<StoredCustomGlbRecord | null>((resolve, reject) => {
        const tx = db.transaction(LIBRARY_STORE_NAME, 'readonly');
        const req = tx.objectStore(LIBRARY_STORE_NAME).get(id);
        req.onsuccess = () => {
          const val = req.result as StoredCustomGlbRecord | undefined;
          resolve(val && val.buffer instanceof ArrayBuffer ? val : null);
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to load GLB model'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function deleteCustomGlbModel(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined' || !id) return;
  try {
    const db = await openModelDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LIBRARY_STORE_NAME, 'readwrite');
        tx.objectStore(LIBRARY_STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to delete GLB model'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}

// Legacy single-slot helpers kept for compatibility
export async function saveCustomGlbModel(fileName: string, buffer: ArrayBuffer): Promise<void> {
  await addCustomGlbModel(fileName, buffer);
}

export async function loadCustomGlbModel(): Promise<StoredCustomGlb | null> {
  const list = await listCustomGlbModels();
  if (list.length === 0) return null;
  const latest = await getCustomGlbModelById(list[0].id);
  if (!latest) return null;
  return { fileName: latest.fileName, buffer: latest.buffer, savedAt: latest.savedAt };
}

export async function clearCustomGlbModel(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openModelDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(LEGACY_STORE_NAME, 'readwrite');
        tx.objectStore(LEGACY_STORE_NAME).delete(LEGACY_MODEL_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear GLB model'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}
