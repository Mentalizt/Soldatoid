import type {
  BloodDecal,
  Bullet,
  DroppedWeapon,
  FlagState,
  GameMode,
  Particle,
  PickupItem,
  Player,
  Ragdoll,
  StationaryGun,
  TeamId,
} from './types';

export const DEMO_DB_NAME = 'opensoldat_demos_v1';
export const DEMO_STORE_NAME = 'demos';
export const DEMO_RECORD_INTERVAL_TICKS = 2; // 30 fps snapshot cadence at 60 Hz sim
export const DEMO_MAX_FRAMES = 18000; // 10 minutes max per recording
export const DEMO_MIN_FRAMES_TO_SAVE = 30; // ~1 second minimum

export interface DemoCameraState {
  x: number;
  y: number;
  zoom: number;
  actualZoom: number;
}

export interface DemoFrame {
  ticks: number;
  timeLeftTicks: number;
  alphaScore: number;
  bravoScore: number;
  charlieScore: number;
  deltaScore: number;
  survivalRound: number;
  htfTimer: number;
  camera: DemoCameraState;
  players: Player[];
  bullets: Bullet[];
  particles: Particle[];
  decals: BloodDecal[];
  ragdolls: Ragdoll[];
  droppedWeapons: DroppedWeapon[];
  pickups: PickupItem[];
  flags: FlagState[];
  stationaryGuns: StationaryGun[];
  winnerText?: string;
  winnerTeam?: TeamId;
}

export interface DemoMeta {
  id: string;
  mapId: string;
  mapName: string;
  mode: GameMode;
  realistic: boolean;
  createdAt: number;
  durationSec: number;
  frameCount: number;
  sizeBytes: number;
  myPlayerId: number;
}

export interface DemoRecord extends DemoMeta {
  frames: DemoFrame[];
}

function openDemoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DEMO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DEMO_STORE_NAME)) {
        db.createObjectStore(DEMO_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open demo database'));
  });
}

export function cloneDemoData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function saveDemoRecord(record: DemoRecord): Promise<void> {
  const db = await openDemoDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DEMO_STORE_NAME, 'readwrite');
      tx.objectStore(DEMO_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save demo'));
    });
  } finally {
    db.close();
  }
}

export async function listDemoRecords(): Promise<DemoMeta[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDemoDb();
  try {
    const items = await new Promise<DemoMeta[]>((resolve, reject) => {
      const tx = db.transaction(DEMO_STORE_NAME, 'readonly');
      const store = tx.objectStore(DEMO_STORE_NAME);
      const metas: DemoMeta[] = [];
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(metas);
          return;
        }
        const rec = cursor.value as DemoRecord;
        metas.push({
          id: rec.id,
          mapId: rec.mapId,
          mapName: rec.mapName,
          mode: rec.mode,
          realistic: rec.realistic,
          createdAt: rec.createdAt,
          durationSec: rec.durationSec,
          frameCount: rec.frameCount,
          sizeBytes: rec.sizeBytes,
          myPlayerId: rec.myPlayerId,
        });
        cursor.continue();
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to list demos'));
    });
    items.sort((a, b) => b.createdAt - a.createdAt);
    return items;
  } finally {
    db.close();
  }
}

export async function loadDemoRecord(id: string): Promise<DemoRecord | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openDemoDb();
  try {
    return await new Promise<DemoRecord | null>((resolve, reject) => {
      const tx = db.transaction(DEMO_STORE_NAME, 'readonly');
      const req = tx.objectStore(DEMO_STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as DemoRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to load demo'));
    });
  } finally {
    db.close();
  }
}

export async function deleteDemoRecord(id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openDemoDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DEMO_STORE_NAME, 'readwrite');
      tx.objectStore(DEMO_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete demo'));
    });
  } finally {
    db.close();
  }
}
