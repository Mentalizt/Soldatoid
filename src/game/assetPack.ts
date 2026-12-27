import JSZip from 'jszip';
import { sound } from './audio';
import { parseBotFile, type ParsedBotProfile } from './botParser';
import { clearCustomMaps, registerCustomMap, reorderMapsByList } from './maps';
import { parsePmsFile } from './pmsParser';
import { parsePoaFile, type PoaAnimation } from './poaParser';
import { decodeTgaToCanvas } from './tgaDecoder';
import type { MapDef, WeaponDef, WeaponId } from './types';
import { clearWeaponIniOverrides, setWeaponIniOverrides } from './weapons';

export type AssetCategory =
  | 'map'
  | 'texture'
  | 'scenery'
  | 'weaponGfx'
  | 'gostekGfx'
  | 'interfaceGfx'
  | 'sound'
  | 'bot'
  | 'poa'
  | 'mapsList'
  | 'weaponsIni'
  | 'weaponsRealisticIni';

interface StoredAssetRecord {
  path: string;
  name: string;
  category: AssetCategory;
  data: ArrayBuffer;
  size: number;
}

export interface AssetPackSummary {
  totalFiles: number;
  maps: { id: string; name: string; fileName: string; polys: number }[];
  textureCount: number;
  sceneryCount: number;
  weaponGfxCount: number;
  gostekGfxCount: number;
  interfaceGfxCount: number;
  soundCount: number;
  botCount: number;
  poaCount: number;
  hasWeaponsIni: boolean;
  hasWeaponsRealisticIni: boolean;
  totalBytes: number;
}

export interface ImportProgress {
  done: number;
  total: number;
  current: string;
}

const DB_NAME = 'opensoldat_asset_pack_v1';
const DB_VERSION = 1;
const STORE_NAME = 'files';

const TEXTURE_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const PATTERN_CACHE = new Map<string, CanvasPattern | null>();
const SCENERY_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const WEAPON_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const GOSTEK_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const INTERFACE_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const POA_CACHE = new Map<string, PoaAnimation>();
const BOT_PROFILES: ParsedBotProfile[] = [];
const IMPORTED_MAPS: { id: string; name: string; fileName: string; polys: number }[] = [];
const SOUND_KEYS = new Set<string>();
const OBJECT_URLS: string[] = [];

let mapsListOrder: string[] = [];
let hasWeaponsIni = false;
let hasWeaponsRealisticIni = false;
let totalBytes = 0;
let listeners: Array<() => void> = [];
let restoredOnce = false;

function notify(): void {
  PATTERN_CACHE.clear();
  for (const fn of listeners) fn();
}

export function onAssetPackChange(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((x) => x !== fn);
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'path' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

async function dbPutMany(records: StoredAssetRecord[]): Promise<void> {
  if (records.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const r of records) store.put(r);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Quota errors ignored; session memory still works
  }
}

async function dbGetAll(): Promise<StoredAssetRecord[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<StoredAssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredAssetRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

async function dbClear(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

function classifyPath(rawPath: string): AssetCategory | null {
  const norm = rawPath.replace(/\\/g, '/').toLowerCase();
  const name = baseName(norm);
  if (!name || name.startsWith('.') || norm.includes('__macosx/')) return null;

  if (name.endsWith('.pms')) return 'map';
  if (name.endsWith('.bot')) return 'bot';
  if (name.endsWith('.poa')) return 'poa';
  if (name === 'mapslist.txt') return 'mapsList';
  if (name === 'weapons_realistic.ini') return 'weaponsRealisticIni';
  if (name === 'weapons.ini') return 'weaponsIni';

  if (/\.(wav|ogg|mp3)$/.test(name)) return 'sound';

  if (/\.(png|bmp|tga|jpg|jpeg|webp)$/.test(name)) {
    if (norm.includes('gostek-gfx/') || norm.includes('/gostek/')) return 'gostekGfx';
    if (norm.includes('weapons-gfx/') || norm.includes('/weapons/')) return 'weaponGfx';
    if (norm.includes('scenery-gfx/') || norm.includes('/scenery/')) return 'scenery';
    if (norm.includes('interface-gfx/') || norm.includes('/interface/') || norm.includes('sparks-gfx/')) return 'interfaceGfx';
    if (norm.includes('textures/') || norm.includes('/texture/')) return 'texture';
    if (/^(ak74|mp5|hkmp5|colt|eagle|deserteagle|spas|ruger|barret|m79|minimi|m249|minigun|law|knife|chainsaw|bow|flamer|m2)/.test(name)) {
      return 'weaponGfx';
    }
    return 'texture';
  }

  return null;
}

function loadImageWithKeying(
  data: ArrayBuffer,
  name: string,
  applyColorKey: boolean
): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  const lower = name.toLowerCase();
  if (lower.endsWith('.tga')) {
    return Promise.resolve(decodeTgaToCanvas(data, applyColorKey));
  }
  return new Promise((resolve) => {
    const mime = lower.endsWith('.bmp')
      ? 'image/bmp'
      : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
        ? 'image/jpeg'
        : lower.endsWith('.webp')
          ? 'image/webp'
          : 'image/png';
    const blob = new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    OBJECT_URLS.push(url);

    const img = new Image();
    img.onload = () => {
      if (applyColorKey && lower.endsWith('.bmp') && img.naturalWidth > 0 && img.naturalHeight > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              if (d[i] < 14 && d[i + 1] > 240 && d[i + 2] < 14) {
                d[i + 3] = 0;
              }
            }
            ctx.putImageData(imgData, 0, 0);
            resolve(canvas);
            return;
          }
        } catch {
          // fallback to raw image
        }
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// Exact OpenSoldat Gun.IniName sections from shared/Weapons.pas:220-462 (SharedConfig.pas:279-302)
const INI_SECTION_MAP: Record<string, WeaponId> = {
  'desert eagles': 'eagle',
  'hk mp5': 'mp5',
  'ak-74': 'ak74',
  'steyr aug': 'steyr',
  'spas-12': 'spas12',
  'ruger 77': 'ruger',
  'm79': 'm79',
  'barret m82a1': 'barrett',
  'fn minimi': 'm249',
  'xm214 minigun': 'minigun',
  'ussocom': 'colt',
  'combat knife': 'knife',
  'chainsaw': 'chainsaw',
  'm72 law': 'law',
  'flamed arrows': 'bow2',
  'rambo bow': 'bow',
  'flamer': 'flamer',
  'stationary gun': 'm2',
  'punch': 'noweapon',
  'grenade': 'fragnade',
};

const SPEED_SCALE = 1.0;

export function parseWeaponsIni(text: string): Partial<Record<WeaponId, Partial<WeaponDef>>> {
  const result: Partial<Record<WeaponId, Partial<WeaponDef>>> = {};
  let currentId: WeaponId | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#') || line.startsWith('//')) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      const section = line.slice(1, -1).trim().toLowerCase();
      currentId = INI_SECTION_MAP[section] ?? null;
      continue;
    }

    if (!currentId) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const valStr = line.slice(eqIdx + 1).trim();
    const val = parseFloat(valStr.replace(',', '.'));
    if (!Number.isFinite(val)) continue;

    const patch: Partial<WeaponDef> = result[currentId] ?? {};
    switch (key) {
      case 'damage':
        patch.hitMultiply = val;
        break;
      case 'fireinterval':
        patch.fireInterval = Math.max(0, Math.round(val));
        break;
      case 'ammo':
        patch.ammo = Math.max(0, Math.round(val));
        break;
      case 'reloadtime':
        patch.reloadTime = Math.max(0, Math.round(val));
        break;
      case 'speed':
        patch.speed = Math.max(0, val * SPEED_SCALE);
        break;
      case 'startuptime':
        patch.startUpTime = Math.max(0, Math.round(val));
        break;
      case 'bink':
        patch.bink = Math.round(val);
        break;
      case 'movementacc':
        patch.movementAcc = val;
        break;
      case 'bulletspread':
        patch.bulletSpread = val;
        break;
      case 'recoil':
        patch.recoil = val;
        break;
      case 'push':
        patch.push = val;
        break;
      case 'inheritedvelocity':
        patch.inheritedVelocity = val;
        break;
      case 'modifierhead':
        patch.modHead = val;
        break;
      case 'modifierchest':
        patch.modChest = val;
        break;
      case 'modifierlegs':
        patch.modLegs = val;
        break;
      case 'bulletstyle': {
        const styleById: Record<number, WeaponDef['bulletStyle']> = {
          1: 'plain', 2: 'fragnade', 3: 'shotgun', 4: 'm79', 5: 'flame', 6: 'punch', 7: 'arrow',
          8: 'flamearrow', 9: 'clusternade', 10: 'cluster', 11: 'knife', 12: 'law', 13: 'thrownknife', 14: 'm2',
        };
        const st = styleById[Math.round(val)];
        if (st) patch.bulletStyle = st;
        break;
      }
      case 'nocollision':
        patch.noCollision = Math.max(0, Math.round(val));
        break;
      default:
        break;
    }
    result[currentId] = patch;
  }

  return result;
}

async function applyRecord(rec: StoredAssetRecord): Promise<MapDef | null> {
  const stem = stripExt(rec.name).toLowerCase();

  switch (rec.category) {
    case 'map': {
      try {
        const res = parsePmsFile(rec.data.slice(0), rec.name);
        registerCustomMap(res.map);
        const existingIdx = IMPORTED_MAPS.findIndex((m) => m.id === res.map.id);
        const meta = { id: res.map.id, name: res.map.name, fileName: rec.name, polys: res.polygonCount };
        if (existingIdx >= 0) IMPORTED_MAPS[existingIdx] = meta;
        else IMPORTED_MAPS.push(meta);
        return res.map;
      } catch {
        return null;
      }
    }
    case 'texture': {
      const img = await loadImageWithKeying(rec.data, rec.name, false);
      if (img) {
        TEXTURE_CACHE.set(rec.name.toLowerCase(), img);
        TEXTURE_CACHE.set(stem, img);
      }
      return null;
    }
    case 'scenery': {
      const img = await loadImageWithKeying(rec.data, rec.name, true);
      if (img) {
        SCENERY_CACHE.set(rec.name.toLowerCase(), img);
        SCENERY_CACHE.set(stem, img);
      }
      return null;
    }
    case 'weaponGfx': {
      const img = await loadImageWithKeying(rec.data, rec.name, true);
      if (img) {
        WEAPON_GFX_CACHE.set(rec.name.toLowerCase(), img);
        WEAPON_GFX_CACHE.set(stem, img);
      }
      return null;
    }
    case 'gostekGfx': {
      const img = await loadImageWithKeying(rec.data, rec.name, true);
      if (img) {
        GOSTEK_GFX_CACHE.set(rec.name.toLowerCase(), img);
        GOSTEK_GFX_CACHE.set(stem, img);
      }
      return null;
    }
    case 'interfaceGfx': {
      const img = await loadImageWithKeying(rec.data, rec.name, true);
      if (img) {
        INTERFACE_GFX_CACHE.set(rec.name.toLowerCase(), img);
        INTERFACE_GFX_CACHE.set(stem, img);
      }
      return null;
    }
    case 'sound': {
      sound.registerCustomSound(stem, rec.data);
      SOUND_KEYS.add(stem);
      return null;
    }
    case 'bot': {
      const text = new TextDecoder().decode(rec.data);
      const profile = parseBotFile(text, rec.name);
      const idx = BOT_PROFILES.findIndex((b) => b.name.toLowerCase() === profile.name.toLowerCase());
      if (idx >= 0) BOT_PROFILES[idx] = profile;
      else BOT_PROFILES.push(profile);
      return null;
    }
    case 'poa': {
      const text = new TextDecoder().decode(rec.data);
      const anim = parsePoaFile(text, rec.name);
      if (anim) POA_CACHE.set(anim.name, anim);
      return null;
    }
    case 'mapsList': {
      const text = new TextDecoder().decode(rec.data);
      mapsListOrder = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith(';'));
      return null;
    }
    case 'weaponsIni': {
      const text = new TextDecoder().decode(rec.data);
      const parsed = parseWeaponsIni(text);
      if (Object.keys(parsed).length > 0) {
        setWeaponIniOverrides(parsed, undefined);
        hasWeaponsIni = true;
      }
      return null;
    }
    case 'weaponsRealisticIni': {
      const text = new TextDecoder().decode(rec.data);
      const parsed = parseWeaponsIni(text);
      if (Object.keys(parsed).length > 0) {
        setWeaponIniOverrides(undefined, parsed);
        hasWeaponsRealisticIni = true;
      }
      return null;
    }
  }
}

export async function restoreAssetPack(): Promise<AssetPackSummary> {
  if (restoredOnce) return getAssetSummary();
  restoredOnce = true;
  const rows = await dbGetAll();
  totalBytes = 0;
  for (const rec of rows) {
    totalBytes += rec.size;
    await applyRecord(rec);
  }
  if (mapsListOrder.length > 0) {
    reorderMapsByList(mapsListOrder);
  }
  if (rows.length > 0) notify();
  return getAssetSummary();
}

export async function importGameFiles(
  fileList: FileList | File[],
  onProgress?: (p: ImportProgress) => void
): Promise<{ imported: number; firstMapId?: string; skipped: number }> {
  const files = Array.from(fileList);
  const recordsToSave: StoredAssetRecord[] = [];
  let imported = 0;
  let skipped = 0;
  let firstMapId: string | undefined;

  const entries: { path: string; name: string; read: () => Promise<ArrayBuffer> }[] = [];

  for (const f of files) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.smod') || lower.endsWith('.zip')) {
      onProgress?.({ done: 0, total: files.length, current: `${f.name} açılıyor...` });
      try {
        const zip = await JSZip.loadAsync(await f.arrayBuffer());
        zip.forEach((zipPath, entry) => {
          if (entry.dir) return;
          const cat = classifyPath(zipPath);
          if (!cat) return;
          entries.push({
            path: zipPath,
            name: baseName(zipPath),
            read: () => entry.async('arraybuffer'),
          });
        });
      } catch {
        skipped++;
      }
    } else {
      const cat = classifyPath(rel);
      if (!cat) {
        skipped++;
        continue;
      }
      entries.push({
        path: rel,
        name: f.name,
        read: () => f.arrayBuffer(),
      });
    }
  }

  const total = entries.length;
  for (let i = 0; i < total; i++) {
    const entry = entries[i];
    const cat = classifyPath(entry.path);
    if (!cat) {
      skipped++;
      continue;
    }
    onProgress?.({ done: i + 1, total, current: entry.name });
    try {
      const data = await entry.read();
      const rec: StoredAssetRecord = {
        path: entry.path.replace(/\\/g, '/').toLowerCase(),
        name: entry.name,
        category: cat,
        data,
        size: data.byteLength,
      };
      const map = await applyRecord(rec);
      if (map && !firstMapId) firstMapId = map.id;
      recordsToSave.push(rec);
      totalBytes += rec.size;
      imported++;
    } catch {
      skipped++;
    }
  }

  if (mapsListOrder.length > 0) {
    reorderMapsByList(mapsListOrder);
  }

  if (recordsToSave.length > 0) {
    await dbPutMany(recordsToSave);
    notify();
  }

  return { imported, firstMapId, skipped };
}

export async function clearAssetPack(): Promise<void> {
  TEXTURE_CACHE.clear();
  PATTERN_CACHE.clear();
  SCENERY_CACHE.clear();
  WEAPON_GFX_CACHE.clear();
  GOSTEK_GFX_CACHE.clear();
  INTERFACE_GFX_CACHE.clear();
  POA_CACHE.clear();
  BOT_PROFILES.length = 0;
  IMPORTED_MAPS.length = 0;
  SOUND_KEYS.clear();
  mapsListOrder = [];
  hasWeaponsIni = false;
  hasWeaponsRealisticIni = false;
  totalBytes = 0;
  while (OBJECT_URLS.length > 0) {
    const u = OBJECT_URLS.pop();
    if (u) URL.revokeObjectURL(u);
  }
  clearCustomMaps();
  clearWeaponIniOverrides();
  sound.clearCustomSounds();
  await dbClear();
  notify();
}

export function getAssetSummary(): AssetPackSummary {
  const uniqueTex = new Set<object>(TEXTURE_CACHE.values()).size;
  const uniqueScenery = new Set<object>(SCENERY_CACHE.values()).size;
  const uniqueWep = new Set<object>(WEAPON_GFX_CACHE.values()).size;
  const uniqueGostek = new Set<object>(GOSTEK_GFX_CACHE.values()).size;
  const uniqueUi = new Set<object>(INTERFACE_GFX_CACHE.values()).size;
  return {
    totalFiles:
      IMPORTED_MAPS.length +
      uniqueTex +
      uniqueScenery +
      uniqueWep +
      uniqueGostek +
      uniqueUi +
      SOUND_KEYS.size +
      BOT_PROFILES.length +
      POA_CACHE.size +
      (hasWeaponsIni ? 1 : 0) +
      (hasWeaponsRealisticIni ? 1 : 0),
    maps: [...IMPORTED_MAPS],
    textureCount: uniqueTex,
    sceneryCount: uniqueScenery,
    weaponGfxCount: uniqueWep,
    gostekGfxCount: uniqueGostek,
    interfaceGfxCount: uniqueUi,
    soundCount: SOUND_KEYS.size,
    botCount: BOT_PROFILES.length,
    poaCount: POA_CACHE.size,
    hasWeaponsIni,
    hasWeaponsRealisticIni,
    totalBytes,
  };
}

export function getLoadedBots(): ParsedBotProfile[] {
  return BOT_PROFILES;
}

export function setLoadedBotsForTest(bots: ParsedBotProfile[]): void {
  BOT_PROFILES.length = 0;
  BOT_PROFILES.push(...bots);
}

export function getPoaAnimation(names: string | string[]): PoaAnimation | null {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const key = name.toLowerCase();
    const hit = POA_CACHE.get(key);
    if (hit) return hit;
  }
  return null;
}

export function getTextureImage(name?: string): HTMLImageElement | HTMLCanvasElement | null {
  if (!name || TEXTURE_CACHE.size === 0) return null;
  const key = name.toLowerCase();
  return TEXTURE_CACHE.get(key) ?? TEXTURE_CACHE.get(stripExt(key)) ?? null;
}

export function getTexturePattern(
  ctx: CanvasRenderingContext2D,
  name?: string
): CanvasPattern | null {
  if (!name || TEXTURE_CACHE.size === 0) return null;
  const key = name.toLowerCase();
  if (PATTERN_CACHE.has(key)) return PATTERN_CACHE.get(key) ?? null;

  const img = getTextureImage(name);
  if (!img) {
    PATTERN_CACHE.set(key, null);
    return null;
  }
  try {
    const pat = ctx.createPattern(img, 'repeat');
    PATTERN_CACHE.set(key, pat);
    return pat;
  } catch {
    PATTERN_CACHE.set(key, null);
    return null;
  }
}

export function getSceneryImage(name: string): HTMLImageElement | HTMLCanvasElement | null {
  if (!name || SCENERY_CACHE.size === 0) return null;
  const key = name.toLowerCase();
  return SCENERY_CACHE.get(key) ?? SCENERY_CACHE.get(stripExt(key)) ?? null;
}

export function getGostekSprite(keys: string[]): HTMLImageElement | HTMLCanvasElement | null {
  if (GOSTEK_GFX_CACHE.size === 0) return null;
  for (const k of keys) {
    const found = GOSTEK_GFX_CACHE.get(k.toLowerCase());
    if (found) return found;
  }
  return null;
}

export function getInterfaceSprite(keys: string[]): HTMLImageElement | HTMLCanvasElement | null {
  if (INTERFACE_GFX_CACHE.size === 0) return null;
  for (const k of keys) {
    const found = INTERFACE_GFX_CACHE.get(k.toLowerCase());
    if (found) return found;
  }
  return null;
}

const WEAPON_GFX_KEYS: Record<WeaponId, string[]> = {
  eagle: ['deserteagle', 'e-deserteagle', 'deagle', 'eagle'],
  mp5: ['mp5', 'hkmp5', 'e-mp5'],
  ak74: ['ak74', 'e-ak74', 'ak-74'],
  steyr: ['steyraug', 'e-steyraug', 'steyr', 'aug'],
  spas12: ['spas12', 'e-spas12', 'spas'],
  ruger: ['ruger77', 'e-ruger77', 'ruger'],
  m79: ['m79', 'e-m79'],
  barrett: ['barret', 'barrett', 'e-barret', 'barretm82'],
  m249: ['minimi', 'e-minimi', 'm249'],
  minigun: ['minigun', 'e-minigun'],
  colt: ['colt1911', 'e-colt1911', 'colt', 'socom'],
  knife: ['knife', 'e-knife'],
  chainsaw: ['chainsaw', 'e-chainsaw'],
  law: ['law', 'e-law'],
  bow: ['bow', 'rambobow'],
  bow2: ['bow2', 'bow'],
  flamer: ['flamer', 'e-flamer'],
  m2: ['m2', 'm2gun', 'stationarygun'],
  noweapon: [],
  fragnade: ['frag-grenade', 'fragnade', 'nuke', 'granat', 'grenade'],
  clusternade: ['cluster-grenade', 'clusternade', 'cluster'],
  cluster: ['cluster', 'cluster-grenade', 'clusternade'],
  thrownknife: ['knife', 'e-knife'],
};

export function getWeaponSprite(id: WeaponId): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  for (const key of WEAPON_GFX_KEYS[id] ?? []) {
    const found = WEAPON_GFX_CACHE.get(key);
    if (found) return found;
  }
  return null;
}
