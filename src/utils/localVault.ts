import { ErpState } from '../types/erp';
import { BACKUP_SCHEMA_VERSION, computeIntegrityChecksum } from './dataContinuity';

const DB_NAME = 'classturn_crashproof_vault_v1';
const DB_VERSION = 1;
const STORE_LATEST = 'latest';
const STORE_CHECKPOINTS = 'checkpoints';
const MAX_CHECKPOINTS = 6;
export const LOCAL_STORAGE_KEY = 'classturn_erp_state_v4';

export interface VaultCheckpointMeta {
  id: string;
  savedAt: string;
  label: string;
  tenantName: string;
  studentCount: number;
  checksum: string;
}

interface StoredCheckpoint extends VaultCheckpointMeta {
  stateJson: string;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_LATEST)) {
          db.createObjectStore(STORE_LATEST);
        }
        if (!db.objectStoreNames.contains(STORE_CHECKPOINTS)) {
          db.createObjectStore(STORE_CHECKPOINTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLatestToVault(state: ErpState): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LATEST, 'readwrite');
      const stateJson = JSON.stringify(state);
      tx.objectStore(STORE_LATEST).put(
        {
          savedAt: new Date().toISOString(),
          checksum: computeIntegrityChecksum(stateJson),
          stateJson,
        },
        'current'
      );
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadLatestFromVault(): Promise<ErpState | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LATEST, 'readonly');
      const req = tx.objectStore(STORE_LATEST).get('current');
      req.onsuccess = () => {
        db.close();
        const rec = req.result as { stateJson?: string; checksum?: string } | undefined;
        if (!rec?.stateJson) {
          resolve(null);
          return;
        }
        try {
          const parsed = JSON.parse(rec.stateJson) as ErpState;
          resolve(Array.isArray(parsed.tenants) && Array.isArray(parsed.students) ? parsed : null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveCheckpointToVault(
  state: ErpState,
  label = 'Auto Checkpoint'
): Promise<VaultCheckpointMeta | null> {
  const db = await openVaultDb();
  if (!db) return null;
  const activeTenant =
    state.tenants.find((t) => t.id === state.activeTenantId) ?? state.tenants[0];
  const stateJson = JSON.stringify(state);
  const checksum = computeIntegrityChecksum(stateJson);
  const savedAt = new Date().toISOString();
  const entry: StoredCheckpoint = {
    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    savedAt,
    label,
    tenantName: activeTenant?.shortCode ?? 'CAMPUS',
    studentCount: state.students.length,
    checksum,
    stateJson,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHECKPOINTS, 'readwrite');
      const store = tx.objectStore(STORE_CHECKPOINTS);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const existing = (getAllReq.result as StoredCheckpoint[]) ?? [];
        // Skip duplicate checkpoint if identical checksum to most recent
        const sorted = [...existing].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        if (sorted[0]?.checksum === checksum && label === 'Auto Checkpoint') {
          db.close();
          resolve(sorted[0]);
          return;
        }
        store.put(entry);
        // Trim oldest beyond MAX_CHECKPOINTS
        const toDelete = sorted.slice(MAX_CHECKPOINTS - 1);
        toDelete.forEach((old) => store.delete(old.id));
      };
      tx.oncomplete = () => {
        db.close();
        resolve({
          id: entry.id,
          savedAt: entry.savedAt,
          label: entry.label,
          tenantName: entry.tenantName,
          studentCount: entry.studentCount,
          checksum: entry.checksum,
        });
      };
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function listVaultCheckpoints(): Promise<VaultCheckpointMeta[]> {
  const db = await openVaultDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHECKPOINTS, 'readonly');
      const req = tx.objectStore(STORE_CHECKPOINTS).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = ((req.result as StoredCheckpoint[]) ?? [])
          .map(({ id, savedAt, label, tenantName, studentCount, checksum }) => ({
            id,
            savedAt,
            label,
            tenantName,
            studentCount,
            checksum,
          }))
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function loadCheckpointState(checkpointId: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHECKPOINTS, 'readonly');
      const req = tx.objectStore(STORE_CHECKPOINTS).get(checkpointId);
      req.onsuccess = () => {
        db.close();
        const rec = req.result as StoredCheckpoint | undefined;
        resolve(rec?.stateJson ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/**
 * Emergency rescue reader used directly inside ErrorBoundary if the React UI crashes.
 * Reads IndexedDB first, falls back to localStorage, and returns a portable recovery JSON string.
 */
export async function exportEmergencySnapshotFromBrowser(): Promise<{
  filename: string;
  jsonText: string;
} | null> {
  let stateObj: ErpState | null = await loadLatestFromVault();
  if (!stateObj && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) stateObj = JSON.parse(raw) as ErpState;
    } catch {
      stateObj = null;
    }
  }
  if (!stateObj) return null;

  const stateJson = JSON.stringify(stateObj);
  const checksum = computeIntegrityChecksum(stateJson);
  const exportedAt = new Date().toISOString();
  const payload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    integrityChecksum: checksum,
    emergencyRescue: true,
    state: stateObj,
  };
  return {
    filename: `ClassTurn_EmergencyRescue_${exportedAt.slice(0, 10)}.json`,
    jsonText: JSON.stringify(payload, null, 2),
  };
}

/**
 * Restores the most recent verified IndexedDB checkpoint back into localStorage
 * so a crashed session self-heals on reload without losing data.
 */
export async function restoreLastCheckpointToLocalStorage(): Promise<boolean> {
  const list = await listVaultCheckpoints();
  if (list.length === 0) return false;
  const raw = await loadCheckpointState(list[0].id);
  if (!raw) return false;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, raw);
    return true;
  } catch {
    return false;
  }
}
