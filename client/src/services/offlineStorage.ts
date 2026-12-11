import type { Track } from '../types/music';

const DB_NAME = 'stillworks-music-offline';
const DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const ARTWORK_CACHE = 'stillworks-offline-artwork-v1';

export interface OfflineTrackRecord {
  trackId: string;
  track: Track;
  mimeType: string;
  sizeBytes: number;
  audioBlob: Blob;
  downloadedAt: string;
  storageBackend: 'indexeddb' | 'opfs';
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function getStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
  opfsSupported: boolean;
}> {
  const estimate = (await navigator.storage?.estimate?.()) || { usage: 0, quota: 0 };
  const persisted = (await navigator.storage?.persisted?.()) || false;
  const opfsSupported = Boolean(navigator.storage && 'getDirectory' in navigator.storage);
  return {
    usageBytes: estimate.usage || 0,
    quotaBytes: estimate.quota || 0,
    persisted,
    opfsSupported,
  };
}

export async function saveOfflineTrack(
  track: Track,
  audioBlob: Blob,
  mimeType: string
): Promise<OfflineTrackRecord> {
  // Cache artwork alongside offline track if available
  if (track.artwork && 'caches' in window) {
    try {
      const cache = await caches.open(ARTWORK_CACHE);
      await cache.add(track.artwork);
    } catch {
      // ignore cross-origin opaque artwork cache failure
    }
  }

  const record: OfflineTrackRecord = {
    trackId: track.id,
    track,
    mimeType,
    sizeBytes: audioBlob.size,
    audioBlob,
    downloadedAt: new Date().toISOString(),
    storageBackend: 'indexeddb',
  };

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function listOfflineTracks(): Promise<OfflineTrackRecord[]> {
  const db = await openOfflineDb();
  const records = await new Promise<OfflineTrackRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readonly');
    const req = tx.objectStore(STORE_TRACKS).getAll();
    req.onsuccess = () => resolve((req.result as OfflineTrackRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return records.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));
}

export async function getOfflineTrackRecord(trackId: string): Promise<OfflineTrackRecord | null> {
  const db = await openOfflineDb();
  const rec = await new Promise<OfflineTrackRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readonly');
    const req = tx.objectStore(STORE_TRACKS).get(trackId);
    req.onsuccess = () => resolve((req.result as OfflineTrackRecord) || null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rec;
}

export async function removeOfflineTrack(trackId: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
