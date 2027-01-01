import JSZip from 'jszip';
import { sound } from './audio';
import { parseBotFile, type ParsedBotProfile } from './botParser';
import { clearCustomMaps, MAPS, registerCustomMap, reorderMapsByList } from './maps';
import { parsePmsFile } from './pmsParser';
import { parsePoaFile, type PoaAnimation } from './poaParser';
import { parsePoFile, type PoObject } from './poParser';
import { decodeTgaToCanvas, type TgaColorKey } from './tgaDecoder';
import type { MapDef, WeaponDef, WeaponId } from './types';
import { clearWeaponIniOverrides, parseWeaponNamesTxt, setWeaponDisplayNames, setWeaponIniOverrides } from './weapons';

export interface AnimatedFrame {
  canvas: HTMLCanvasElement;
  delayCs: number; // centiseconds (1/100s), matching Gfx.pas FDelays[i] div 10
}

export interface AnimatedScenery {
  frames: AnimatedFrame[];
  totalDelayCs: number;
  width: number;
  height: number;
}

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
  | 'po'
  | 'mapsList'
  | 'weaponsIni'
  | 'weaponsRealisticIni'
  | 'weaponNames'
  | 'modIni';

interface StoredAssetRecord {
  path: string;
  name: string;
  category: AssetCategory;
  data: ArrayBuffer;
  size: number;
  order?: number;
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
  poCount: number;
  hasWeaponsIni: boolean;
  hasWeaponsRealisticIni: boolean;
  hasWeaponNames: boolean;
  hasModIni: boolean;
  scaleOverrideCount: number;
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

// Exact OpenSoldat root directories from client/GameRendering.pas:287-326
const KNOWN_ROOT_DIRS = [
  'current_map/',
  'custom-interfaces/',
  'gostek-gfx/',
  'weapons-gfx/',
  'scenery-gfx/',
  'sparks-gfx/',
  'interface-gfx/',
  'objects-gfx/',
  'textures/',
  'objects/',
  'anims/',
  'sfx/',
  'bots/',
  'maps/',
  'configs/',
  'txt/',
];

// Exact FF000000 (black) color-keyed assets from shared/gfx.inc.in
const BLACK_KEY_PATHS = new Set<string>([
  'gostek-gfx/para-rope',
  'weapons-gfx/smudge',
  'sparks-gfx/bigsmoke',
  'sparks-gfx/spawnspark',
  'sparks-gfx/minismoke',
  'sparks-gfx/bigsmoke2',
  'sparks-gfx/explosion/smoke1',
  'sparks-gfx/explosion/smoke2',
  'sparks-gfx/explosion/smoke3',
  'sparks-gfx/explosion/smoke4',
  'sparks-gfx/explosion/smoke5',
  'sparks-gfx/explosion/smoke6',
  'sparks-gfx/explosion/smoke7',
  'sparks-gfx/explosion/smoke8',
  'sparks-gfx/explosion/smoke9',
]);

// Path-indexed image store preserving exact OpenSoldat subdirectory structure
// (so gostek-gfx/team2/*, gostek-gfx/ranny/*, interface-gfx/guns/*, objects-gfx/*,
// textures/objects/*, sparks-gfx/explosion/* never collide).
interface CachedSpriteEntry {
  img: HTMLImageElement | HTMLCanvasElement;
  isPng: boolean;
}
const PATH_IMAGE_CACHE = new Map<string, CachedSpriteEntry>();

const TEXTURE_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const PATTERN_CACHE = new Map<string, CanvasPattern | null>();
const SCENERY_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const SCENERY_ANIM_CACHE = new Map<string, AnimatedScenery>();
const WEAPON_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const GOSTEK_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const INTERFACE_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const SPARKS_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const OBJECTS_GFX_CACHE = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const POA_CACHE = new Map<string, PoaAnimation>();
const PO_CACHE = new Map<string, PoObject>();
const BOT_PROFILES: ParsedBotProfile[] = [];
const IMPORTED_MAPS: { id: string; name: string; fileName: string; polys: number }[] = [];
const SOUND_KEYS = new Set<string>();
const OBJECT_URLS: string[] = [];

const GOSTEK_CENTER_ROOT = new Map<string, { cx?: number; cy?: number }>();
const GOSTEK_CENTER_MOD = new Map<string, { cx?: number; cy?: number }>();
const SCALE_OVERRIDES_ROOT = new Map<string, number>();
const SCALE_OVERRIDES_MODS: Array<{ dir: string; scales: Map<string, number> }> = [];
const SCALE_OVERRIDES_UI = new Map<string, number>();
const IMAGE_REL_PATH = new WeakMap<HTMLImageElement | HTMLCanvasElement, string>();
const IMAGE_RAW_PATH = new WeakMap<HTMLImageElement | HTMLCanvasElement, string>();

let activeCustomInterface: string | null = null;
let mapsListOrder: string[] = [];
let hasWeaponsIni = false;
let hasWeaponsRealisticIni = false;
let hasWeaponNames = false;
let hasModIni = false;
let nextImportOrder = 0;
const ASSET_SIZES = new Map<string, number>();
let totalBytes = 0;
let listeners: Array<() => void> = [];
let restorePromise: Promise<AssetPackSummary> | null = null;
let lastRestoreProgress: ImportProgress | null = null;
const restoreProgressListeners = new Set<(p: ImportProgress) => void>();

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

async function dbPutMany(records: StoredAssetRecord[]): Promise<string | null> {
  if (records.length === 0) return null;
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
    return null;
  } catch (err) {
    const msg = `Storage save failed: ${err instanceof Error ? err.message : 'IndexedDB quota exceeded'}`;
    console.warn('[AssetPack]', msg);
    return msg;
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

function findDirSegmentIndex(norm: string, dir: string): number {
  let start = 0;
  while (start < norm.length) {
    const idx = norm.indexOf(dir, start);
    if (idx === -1) return -1;
    if (idx === 0 || norm[idx - 1] === '/') return idx;
    start = idx + 1;
  }
  return -1;
}

function hasDirSegment(norm: string, dir: string): boolean {
  return findDirSegmentIndex(norm, dir) !== -1;
}

/**
 * Normalizes any archive/folder path so it starts at the canonical OpenSoldat
 * subdirectory (e.g. "opensoldat/gostek-gfx/team2/klata.bmp" -> "gostek-gfx/team2/klata.bmp").
 */
function normalizeAssetRelPath(rawPath: string): string {
  const norm = rawPath.replace(/\\/g, '/').toLowerCase().replace(/^(\.\/|\/)+/, '');
  for (const dir of KNOWN_ROOT_DIRS) {
    const idx = findDirSegmentIndex(norm, dir);
    if (idx !== -1) {
      return norm.slice(idx);
    }
  }
  return norm;
}

function classifyPath(rawPath: string): AssetCategory | null {
  const norm = rawPath.replace(/\\/g, '/').toLowerCase();
  const name = baseName(norm);
  if (!name || name.startsWith('.') || hasDirSegment(norm, '__macosx/')) return null;

  if (name.endsWith('.pms')) return 'map';
  if (name.endsWith('.bot')) return 'bot';
  if (name.endsWith('.poa')) return 'poa';
  if (name.endsWith('.po')) return 'po';
  if (name === 'mapslist.txt') return 'mapsList';
  if (name === 'weapons_realistic.ini') return 'weaponsRealisticIni';
  if (name === 'weapons.ini') return 'weaponsIni';
  if (name === 'weaponnames.txt' && hasDirSegment(norm, 'txt/')) return 'weaponNames';
  if (name === 'mod.ini') return 'modIni';

  // Exact client/Sound.pas:392-403: sounds come from sfx/ (also allow bare root-level filenames for direct web uploads)
  if (/\.(wav|ogg|mp3)$/.test(name)) {
    if (hasDirSegment(norm, 'sfx/') || !norm.includes('/')) return 'sound';
    return null;
  }

  if (/\.(png|bmp|tga|jpg|jpeg|webp|gif)$/.test(name)) {
    if (hasDirSegment(norm, 'gostek-gfx/')) return 'gostekGfx';
    if (hasDirSegment(norm, 'weapons-gfx/')) return 'weaponGfx';
    if (hasDirSegment(norm, 'scenery-gfx/')) return 'scenery';
    if (hasDirSegment(norm, 'sparks-gfx/')) return 'interfaceGfx';
    if (hasDirSegment(norm, 'interface-gfx/') || hasDirSegment(norm, 'custom-interfaces/')) return 'interfaceGfx';
    if (hasDirSegment(norm, 'objects-gfx/') || hasDirSegment(norm, 'textures/objects/')) return 'interfaceGfx';
    if (hasDirSegment(norm, 'textures/')) return 'texture';
    return null;
  }

  return null;
}

/**
 * Exact OpenSoldat ColorKey lookup per shared/gfx.inc.in & client/MapGraphics.pas:317,394.
 */
function getColorKeyForPath(relPath: string, category: AssetCategory): TgaColorKey {
  const effectivePath = relPath.startsWith('current_map/')
    ? relPath.slice('current_map/'.length)
    : relPath;
  const stemPath = stripExt(effectivePath);
  if (BLACK_KEY_PATHS.has(stemPath)) return 'black';
  if (category === 'texture') {
    if (stemPath.startsWith('textures/edges/') || stemPath.startsWith('textures/objects/')) {
      return 'lime';
    }
    return 'none';
  }
  return 'lime';
}

function normalizeScaleKey(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .toLowerCase()
    .replace(/^(\.\/|\/)+/, '')
    .replace(/\/+$/, '');
}

function setPathImage(
  relPath: string,
  img: HTMLImageElement | HTMLCanvasElement,
  isPng: boolean,
  rawPath?: string
): void {
  const stemPath = stripExt(relPath);
  const existing = PATH_IMAGE_CACHE.get(stemPath);
  // Exact client/GameRendering.pas:347-352 FindImagePath: .png overrides .bmp/.tga
  if (existing && existing.isPng && !isPng) return;
  PATH_IMAGE_CACHE.set(stemPath, { img, isPng });
  PATH_IMAGE_CACHE.set(relPath, { img, isPng });
  IMAGE_REL_PATH.set(img, relPath);
  if (rawPath) {
    IMAGE_RAW_PATH.set(img, normalizeScaleKey(rawPath));
  }
}

export function getImageRelPath(img: HTMLImageElement | HTMLCanvasElement): string | undefined {
  return IMAGE_REL_PATH.get(img);
}

function setCacheWithPngPriority(
  cache: Map<string, HTMLImageElement | HTMLCanvasElement>,
  key: string,
  img: HTMLImageElement | HTMLCanvasElement,
  isPng: boolean,
  fullStemPath: string
): void {
  const existing = PATH_IMAGE_CACHE.get(fullStemPath);
  if (existing && existing.isPng && !isPng) return;
  cache.set(key, img);
}

function loadImageWithKeying(
  data: ArrayBuffer,
  name: string,
  colorKey: TgaColorKey
): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  const lower = name.toLowerCase();
  const keyMode: 'none' | 'lime' | 'black' =
    colorKey === true ? 'lime' : colorKey === false ? 'none' : colorKey;
  if (lower.endsWith('.tga')) {
    return Promise.resolve(decodeTgaToCanvas(data, keyMode));
  }
  return new Promise((resolve) => {
    const mime = lower.endsWith('.bmp')
      ? 'image/bmp'
      : lower.endsWith('.gif')
        ? 'image/gif'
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
      // Exact client/Gfx.pas:2329-2342,2369 ApplyColorKey for single-frame images of any format
      if (keyMode !== 'none' && img.naturalWidth > 0 && img.naturalHeight > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const d = imgData.data;
            let changed = false;
            if (keyMode === 'lime') {
              for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] === 255 && d[i] === 0 && d[i + 1] === 255 && d[i + 2] === 0) {
                  d[i + 3] = 0;
                  changed = true;
                }
              }
            } else if (keyMode === 'black') {
              for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] === 255 && d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 0) {
                  d[i + 3] = 0;
                  changed = true;
                }
              }
            }
            if (changed) {
              ctx.putImageData(imgData, 0, 0);
              resolve(canvas);
              return;
            }
          }
        } catch {
          // fallback to raw image
        }
      }
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => resolve(img));
      } else {
        resolve(img);
      }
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
  let inInfoSection = false;
  let hasInfoSection = false;
  let infoName = '';
  let infoVersion = '';

  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith(';')) continue;
    const line = trimmed;

    if (line.startsWith('[') && line.endsWith(']')) {
      const section = line.slice(1, -1).trim().toLowerCase();
      if (section === 'info') {
        inInfoSection = true;
        hasInfoSection = true;
        currentId = null;
      } else {
        inInfoSection = false;
        currentId = INI_SECTION_MAP[section] ?? null;
      }
      continue;
    }

    if (inInfoSection) {
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim().toLowerCase();
      const valStr = line.slice(eqIdx + 1).trim();
      if (key === 'name') infoName = valStr;
      else if (key === 'version') infoVersion = valStr;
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

  // SharedConfig.pas:264-271 strictly requires [Info] section with non-empty Name and Version
  if (!hasInfoSection) {
    throw new Error('Section "[Info]" not found');
  }
  if (!infoName) {
    throw new Error('Value "Name" not found');
  }
  if (!infoVersion) {
    throw new Error('Value "Version" not found');
  }

  return result;
}

export function decodeIniText(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/^\uFEFF/, '');
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2)).replace(/^\uFEFF/, '');
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3)).replace(/^\uFEFF/, '');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    try {
      return new TextDecoder('windows-1252').decode(bytes).replace(/^\uFEFF/, '');
    } catch {
      return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
    }
  }
}

function getOrCreateModScaleMap(dir: string): Map<string, number> {
  const existing = SCALE_OVERRIDES_MODS.find((m) => m.dir === dir);
  if (existing) return existing.scales;
  const scales = new Map<string, number>();
  SCALE_OVERRIDES_MODS.push({ dir, scales });
  return scales;
}

function getCustomInterfaceTheme(relPath: string): string | null {
  const m = /^custom-interfaces\/([^/]+)\//.exec(relPath);
  return m ? m[1] : null;
}

function registerModIniData(rawPath: string, text: string): boolean {
  const parsed = parseModIni(text);
  const rawNorm = rawPath.replace(/\\/g, '/').toLowerCase().replace(/^(\.\/|\/)+/, '');
  let targetScaleMap: Map<string, number>;
  let isRoot = false;
  let isUi = false;
  if (hasDirSegment(rawNorm, 'custom-interfaces/')) {
    const uiRel = normalizeAssetRelPath(rawNorm);
    const theme = getCustomInterfaceTheme(uiRel);
    if (theme) {
      if (activeCustomInterface === null) activeCustomInterface = theme;
      else if (activeCustomInterface !== theme) return false;
    }
    targetScaleMap = SCALE_OVERRIDES_UI;
    isUi = true;
  } else if (
    rawNorm === 'mod.ini' ||
    rawNorm === 'base/mod.ini' ||
    rawNorm.endsWith('/base/mod.ini')
  ) {
    targetScaleMap = SCALE_OVERRIDES_ROOT;
    isRoot = true;
  } else if (rawNorm.endsWith('/mod.ini')) {
    const dir = rawNorm.slice(0, -'mod.ini'.length);
    targetScaleMap = getOrCreateModScaleMap(dir);
  } else {
    targetScaleMap = SCALE_OVERRIDES_ROOT;
    isRoot = true;
  }

  // Exact client/GameRendering.pas:183-195: root [GOSTEK] centers form the base; active mod overrides them
  if (!isUi) {
    const targetGostek = isRoot ? GOSTEK_CENTER_ROOT : GOSTEK_CENTER_MOD;
    for (const [k, v] of Object.entries(parsed.gostekCenters)) {
      targetGostek.set(k, { ...(targetGostek.get(k) ?? {}), ...v });
    }
  }
  for (const [k, v] of Object.entries(parsed.scales)) {
    targetScaleMap.set(k, v);
  }
  hasModIni = true;
  return true;
}

export function parseModIni(text: string): {
  gostekCenters: Record<string, { cx?: number; cy?: number }>;
  scales: Record<string, number>;
} {
  const gostekCenters: Record<string, { cx?: number; cy?: number }> = {};
  const scales: Record<string, number> = {};
  let section = '';

  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim().toLowerCase();
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const rawKey = line.slice(0, eqIdx).trim();
    const rawVal = line.slice(eqIdx + 1).trim();
    const numVal = parseFloat(rawVal.replace(',', '.'));
    if (!Number.isFinite(numVal)) continue;

    if (section === 'gostek') {
      const lowerKey = rawKey.toLowerCase();
      if (lowerKey.endsWith('_centerx')) {
        const id = lowerKey.slice(0, -'_centerx'.length);
        gostekCenters[id] = { ...(gostekCenters[id] ?? {}), cx: numVal };
      } else if (lowerKey.endsWith('_centery')) {
        const id = lowerKey.slice(0, -'_centery'.length);
        gostekCenters[id] = { ...(gostekCenters[id] ?? {}), cy: numVal };
      }
    } else if (section === 'scale') {
      const normKey = normalizeScaleKey(rawKey);
      if (normKey && numVal > 0) {
        scales[normKey] = numVal;
      }
    }
  }

  return { gostekCenters, scales };
}

export function applyModIniForTest(text: string, modPath = 'mod.ini'): void {
  registerModIniData(modPath, text);
}

export function clearModIniOverrides(): void {
  GOSTEK_CENTER_ROOT.clear();
  GOSTEK_CENTER_MOD.clear();
  SCALE_OVERRIDES_ROOT.clear();
  SCALE_OVERRIDES_MODS.length = 0;
  SCALE_OVERRIDES_UI.clear();
  activeCustomInterface = null;
  hasModIni = false;
}

export function getGostekCenterOverride(id: string): { cx?: number; cy?: number } | undefined {
  const key = id.toLowerCase();
  const base = GOSTEK_CENTER_ROOT.get(key);
  const mod = GOSTEK_CENTER_MOD.get(key);
  if (!base && !mod) return undefined;
  return { ...(base ?? {}), ...(mod ?? {}) };
}

function lookupScaleKeyOrDir(map: Map<string, number>, norm: string): number | undefined {
  if (map.size === 0 || !norm) return undefined;
  const exact = map.get(norm);
  if (exact !== undefined) return exact;

  const hasExt = /\.[a-z0-9]+$/.test(norm);
  if (hasExt) {
    const stem = stripExt(norm);
    const stemHit = map.get(stem);
    if (stemHit !== undefined) return stemHit;
    for (const ext of ['.png', '.bmp', '.tga']) {
      const candidate = stem + ext;
      if (candidate === norm) continue;
      const hit = map.get(candidate);
      if (hit !== undefined) return hit;
    }
  } else {
    for (const ext of ['.png', '.bmp', '.tga']) {
      const hit = map.get(norm + ext);
      if (hit !== undefined) return hit;
    }
  }

  // Exact GameRendering.pas:260: check ExtractFileDir(Path), then parent dir
  // for team2/ranny/explosion/flames/guns subdirectories
  let search = norm;
  while (true) {
    const lastSlash = search.lastIndexOf('/');
    if (lastSlash <= 0) break;
    const dir = search.slice(0, lastSlash);
    const dirHit = map.get(dir);
    if (dirHit !== undefined) return dirHit;
    search = dir;
  }

  return undefined;
}

/**
 * Exact client/GameRendering.pas:233-268 GetImageScale lookup with strict layer scoping
 * (custom-interfaces for interface-gfx/, per-directory mod.ini only for files inside that mod,
 * then root/base mod.ini), cross-extension matching, parent dir inheritance, and DefaultScale.
 */
export function getImageScale(imagePath: string, rawPath?: string): number {
  if (
    SCALE_OVERRIDES_ROOT.size === 0 &&
    SCALE_OVERRIDES_MODS.length === 0 &&
    SCALE_OVERRIDES_UI.size === 0
  ) {
    return 1;
  }
  const norm = normalizeScaleKey(imagePath);
  const rawNorm = rawPath ? normalizeScaleKey(rawPath) : '';

  if (
    SCALE_OVERRIDES_UI.size > 0 &&
    (norm.startsWith('interface-gfx/') || norm.startsWith('custom-interfaces/'))
  ) {
    const subNorm = norm.startsWith('interface-gfx/')
      ? norm.slice('interface-gfx/'.length)
      : norm.replace(/^custom-interfaces\/[^/]+\//, '').replace(/^interface-gfx\//, '');
    const uiHit =
      lookupScaleKeyOrDir(SCALE_OVERRIDES_UI, norm) ??
      lookupScaleKeyOrDir(SCALE_OVERRIDES_UI, `interface-gfx/${subNorm}`) ??
      lookupScaleKeyOrDir(SCALE_OVERRIDES_UI, subNorm) ??
      SCALE_OVERRIDES_UI.get('defaultscale');
    if (uiHit !== undefined) return uiHit;
  }

  if (rawNorm && SCALE_OVERRIDES_MODS.length > 0) {
    let bestMod: { dir: string; scales: Map<string, number> } | undefined;
    for (const entry of SCALE_OVERRIDES_MODS) {
      if (rawNorm.startsWith(entry.dir)) {
        if (!bestMod || entry.dir.length > bestMod.dir.length) {
          bestMod = entry;
        }
      }
    }
    if (bestMod) {
      const modHit =
        lookupScaleKeyOrDir(bestMod.scales, norm) ??
        bestMod.scales.get('defaultscale');
      if (modHit !== undefined) return modHit;
    }
  }

  const rootHit =
    lookupScaleKeyOrDir(SCALE_OVERRIDES_ROOT, norm) ??
    SCALE_OVERRIDES_ROOT.get('defaultscale');
  if (rootHit !== undefined) return rootHit;

  // If user selected a single root/nested wrapper folder (e.g. "OpenSoldat/mod.ini" or
  // "opensoldat/client/mod.ini") without an explicit root or base/mod.ini, let un-prefixed assets inherit its scales.
  if (SCALE_OVERRIDES_ROOT.size === 0 && SCALE_OVERRIDES_MODS.length === 1) {
    const solo = SCALE_OVERRIDES_MODS[0];
    const slashCount = solo.dir.split('/').length - 1;
    const inModsDir = solo.dir.startsWith('mods/') || solo.dir.includes('/mods/');
    if (slashCount >= 1 && !inModsDir) {
      const soloHit =
        lookupScaleKeyOrDir(solo.scales, norm) ??
        solo.scales.get('defaultscale');
      if (soloHit !== undefined) return soloHit;
    }
  }

  return 1;
}

export function getImageScaleForSprite(
  img: HTMLImageElement | HTMLCanvasElement,
  fallbackPath: string
): number {
  const relPath = IMAGE_REL_PATH.get(img);
  const rawPath = IMAGE_RAW_PATH.get(img);
  return getImageScale(relPath ?? fallbackPath, rawPath);
}

function getSoundRelKey(relPath: string, fallbackStem: string): string {
  if (relPath.startsWith('sfx/')) {
    return stripExt(relPath.slice('sfx/'.length));
  }
  return fallbackStem;
}

async function applyRecord(
  rec: StoredAssetRecord
): Promise<{ applied: boolean; map?: MapDef | null; error?: string }> {
  const relPath = normalizeAssetRelPath(rec.path);
  const stemPath = stripExt(relPath);
  const stem = stripExt(rec.name).toLowerCase();
  const isPng = rec.name.toLowerCase().endsWith('.png');

  switch (rec.category) {
    case 'map': {
      try {
        const res = parsePmsFile(rec.data.slice(0), rec.name);
        registerCustomMap(res.map);
        const existingIdx = IMPORTED_MAPS.findIndex((m) => m.id === res.map.id);
        const meta = { id: res.map.id, name: res.map.name, fileName: rec.name, polys: res.polygonCount };
        if (existingIdx >= 0) IMPORTED_MAPS[existingIdx] = meta;
        else IMPORTED_MAPS.push(meta);
        return { applied: true, map: res.map };
      } catch (err) {
        return {
          applied: false,
          error: `${rec.name}: ${err instanceof Error ? err.message : 'Invalid .pms map'}`,
        };
      }
    }
    case 'texture': {
      const colorKey = getColorKeyForPath(relPath, 'texture');
      const img = await loadImageWithKeying(rec.data, rec.name, colorKey);
      if (!img) return { applied: false, error: `${rec.name}: Failed to decode texture image` };
      // Never let lime-keyed textures/edges/* strips or current_map/* overwrite global map textures
      if (!relPath.startsWith('textures/edges/') && !relPath.startsWith('current_map/')) {
        setCacheWithPngPriority(TEXTURE_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
        setCacheWithPngPriority(TEXTURE_CACHE, stem, img, isPng, stemPath);
      }
      setPathImage(relPath, img, isPng, rec.path);
      return { applied: true };
    }
    case 'scenery': {
      const isCurrentMap = relPath.startsWith('current_map/');
      const lowerName = rec.name.toLowerCase();
      if (lowerName.endsWith('.gif') || lowerName.endsWith('.webp') || lowerName.endsWith('.png')) {
        const anim = await decodeAnimatedScenery(rec.data, lowerName);
        if (anim && anim.frames.length > 1) {
          if (isCurrentMap) {
            SCENERY_ANIM_CACHE.set(`current_map/scenery-gfx/${lowerName}`, anim);
            SCENERY_ANIM_CACHE.set(`current_map/scenery-gfx/${stem}`, anim);
          } else {
            SCENERY_ANIM_CACHE.set(lowerName, anim);
            SCENERY_ANIM_CACHE.set(stem, anim);
            setCacheWithPngPriority(SCENERY_CACHE, lowerName, anim.frames[0].canvas, isPng, stemPath);
            setCacheWithPngPriority(SCENERY_CACHE, stem, anim.frames[0].canvas, isPng, stemPath);
          }
          setPathImage(relPath, anim.frames[0].canvas, isPng, rec.path);
          return { applied: true };
        }
      }
      const img = await loadImageWithKeying(rec.data, rec.name, 'lime');
      if (!img) return { applied: false, error: `${rec.name}: Failed to decode scenery image` };
      if (!isCurrentMap) {
        setCacheWithPngPriority(SCENERY_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
        setCacheWithPngPriority(SCENERY_CACHE, stem, img, isPng, stemPath);
      }
      setPathImage(relPath, img, isPng, rec.path);
      return { applied: true };
    }
    case 'weaponGfx': {
      const colorKey = getColorKeyForPath(relPath, 'weaponGfx');
      const img = await loadImageWithKeying(rec.data, rec.name, colorKey);
      if (!img) return { applied: false, error: `${rec.name}: Failed to decode weapon image` };
      setCacheWithPngPriority(WEAPON_GFX_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
      setCacheWithPngPriority(WEAPON_GFX_CACHE, stem, img, isPng, stemPath);
      setPathImage(relPath, img, isPng, rec.path);
      return { applied: true };
    }
    case 'gostekGfx': {
      const colorKey = getColorKeyForPath(relPath, 'gostekGfx');
      const img = await loadImageWithKeying(rec.data, rec.name, colorKey);
      if (!img) return { applied: false, error: `${rec.name}: Failed to decode character image` };
      // Keep base gostek-gfx/ sprites separate from team2/ and ranny/ subdirectories
      const isBaseGostek = !stemPath.includes('/team2/') && !stemPath.includes('/ranny/');
      if (isBaseGostek) {
        setCacheWithPngPriority(GOSTEK_GFX_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
        setCacheWithPngPriority(GOSTEK_GFX_CACHE, stem, img, isPng, stemPath);
      }
      setPathImage(relPath, img, isPng, rec.path);
      return { applied: true };
    }
    case 'interfaceGfx': {
      const colorKey = getColorKeyForPath(relPath, 'interfaceGfx');
      const img = await loadImageWithKeying(rec.data, rec.name, colorKey);
      if (!img) return { applied: false, error: `${rec.name}: Failed to decode interface image` };
      if (relPath.startsWith('sparks-gfx/')) {
        setCacheWithPngPriority(SPARKS_GFX_CACHE, stemPath.replace(/^sparks-gfx\//, ''), img, isPng, stemPath);
      } else if (relPath.startsWith('objects-gfx/') || relPath.startsWith('textures/objects/')) {
        setCacheWithPngPriority(OBJECTS_GFX_CACHE, stemPath, img, isPng, stemPath);
      } else if (relPath.startsWith('custom-interfaces/')) {
        // Exact client/GameRendering.pas:427-432: load only one active custom interface theme
        const theme = getCustomInterfaceTheme(relPath);
        if (theme) {
          if (activeCustomInterface === null) activeCustomInterface = theme;
          else if (activeCustomInterface !== theme) {
            return { applied: false };
          }
        }
        const subPath = relPath
          .replace(/^custom-interfaces\/[^/]+\//, '')
          .replace(/^interface-gfx\//, '');
        const subStem = stripExt(subPath);
        if (subStem) {
          setCacheWithPngPriority(INTERFACE_GFX_CACHE, subStem, img, isPng, stemPath);
        }
        if (!subStem.includes('/')) {
          setCacheWithPngPriority(INTERFACE_GFX_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
          setCacheWithPngPriority(INTERFACE_GFX_CACHE, stem, img, isPng, stemPath);
        }
      } else if (relPath.startsWith('interface-gfx/guns/')) {
        setCacheWithPngPriority(INTERFACE_GFX_CACHE, `guns/${stem}`, img, isPng, stemPath);
      } else {
        setCacheWithPngPriority(INTERFACE_GFX_CACHE, rec.name.toLowerCase(), img, isPng, stemPath);
        setCacheWithPngPriority(INTERFACE_GFX_CACHE, stem, img, isPng, stemPath);
      }
      setPathImage(relPath, img, isPng, rec.path);
      return { applied: true };
    }
    case 'sound': {
      if (rec.data.byteLength === 0) return { applied: false, error: `${rec.name}: Empty audio file` };
      const sfxKey = getSoundRelKey(relPath, stem);
      sound.registerCustomSound(sfxKey, rec.data);
      SOUND_KEYS.add(sfxKey);
      return { applied: true };
    }
    case 'bot': {
      try {
        const text = decodeIniText(rec.data);
        const profile = parseBotFile(text, rec.name);
        const idx = BOT_PROFILES.findIndex((b) => b.name.toLowerCase() === profile.name.toLowerCase());
        if (idx >= 0) BOT_PROFILES[idx] = profile;
        else BOT_PROFILES.push(profile);
        return { applied: true };
      } catch (err) {
        return {
          applied: false,
          error: `${rec.name}: ${err instanceof Error ? err.message : 'Invalid .bot file'}`,
        };
      }
    }
    case 'poa': {
      const text = decodeIniText(rec.data);
      const anim = parsePoaFile(text, rec.name);
      if (!anim) return { applied: false, error: `${rec.name}: Invalid .poa animation` };
      POA_CACHE.set(anim.name, anim);
      return { applied: true };
    }
    case 'po': {
      const text = decodeIniText(rec.data);
      const obj = parsePoFile(text, rec.name);
      if (!obj) return { applied: false, error: `${rec.name}: Invalid .po object` };
      PO_CACHE.set(obj.name, obj);
      return { applied: true };
    }
    case 'mapsList': {
      const text = decodeIniText(rec.data);
      mapsListOrder = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith(';') && !l.startsWith('//'))
        .map((l) => l.replace(/\.pms$/i, '').trim())
        .filter((l) => l.length > 0);
      return { applied: mapsListOrder.length > 0 };
    }
    case 'weaponsIni': {
      try {
        const text = decodeIniText(rec.data);
        const parsed = parseWeaponsIni(text);
        if (Object.keys(parsed).length === 0) return { applied: false, error: `${rec.name}: No weapon overrides found` };
        setWeaponIniOverrides(parsed, undefined);
        hasWeaponsIni = true;
        return { applied: true };
      } catch (err) {
        return {
          applied: false,
          error: `${rec.name}: ${err instanceof Error ? err.message : 'Invalid weapons.ini'}`,
        };
      }
    }
    case 'weaponsRealisticIni': {
      try {
        const text = decodeIniText(rec.data);
        const parsed = parseWeaponsIni(text);
        if (Object.keys(parsed).length === 0) return { applied: false, error: `${rec.name}: No weapon overrides found` };
        setWeaponIniOverrides(undefined, parsed);
        hasWeaponsRealisticIni = true;
        return { applied: true };
      } catch (err) {
        return {
          applied: false,
          error: `${rec.name}: ${err instanceof Error ? err.message : 'Invalid weapons_realistic.ini'}`,
        };
      }
    }
    case 'weaponNames': {
      try {
        const text = decodeIniText(rec.data);
        const parsed = parseWeaponNamesTxt(text);
        if (Object.keys(parsed).length === 0) return { applied: false, error: `${rec.name}: Empty weaponnames.txt` };
        setWeaponDisplayNames(parsed);
        hasWeaponNames = true;
        return { applied: true };
      } catch (err) {
        return {
          applied: false,
          error: `${rec.name}: ${err instanceof Error ? err.message : 'Invalid weaponnames.txt'}`,
        };
      }
    }
    case 'modIni': {
      const text = decodeIniText(rec.data);
      const applied = registerModIniData(rec.path, text);
      return { applied };
    }
    default:
      return { applied: false };
  }
}

function recordAssetSize(pathKey: string, size: number): void {
  const prev = ASSET_SIZES.get(pathKey) ?? 0;
  ASSET_SIZES.set(pathKey, size);
  totalBytes += size - prev;
}

function getEntryPriority(rawPath: string): number {
  return hasDirSegment(rawPath.replace(/\\/g, '/').toLowerCase(), 'custom-interfaces/') ? 1 : 0;
}

function syncImportedMapsOrder(): void {
  if (IMPORTED_MAPS.length <= 1 || MAPS.length <= 1) return;
  const rank = new Map<string, number>();
  MAPS.forEach((m, idx) => rank.set(m.id, idx));
  IMPORTED_MAPS.sort((a, b) => (rank.get(a.id) ?? 99999) - (rank.get(b.id) ?? 99999));
}

export function restoreAssetPack(
  onProgress?: (p: ImportProgress) => void
): Promise<AssetPackSummary> {
  if (onProgress) {
    restoreProgressListeners.add(onProgress);
    if (lastRestoreProgress && restorePromise) {
      onProgress(lastRestoreProgress);
    }
  }
  if (restorePromise) {
    return restorePromise.finally(() => {
      if (onProgress) restoreProgressListeners.delete(onProgress);
    });
  }

  const emitProgress = (p: ImportProgress) => {
    lastRestoreProgress = p;
    for (const fn of restoreProgressListeners) {
      fn(p);
    }
  };

  restorePromise = (async () => {
    const rows = await dbGetAll();
    let maxOrder = -1;
    for (const r of rows) {
      if (typeof r.order === 'number' && r.order > maxOrder) maxOrder = r.order;
    }
    nextImportOrder = maxOrder + 1;
    rows.sort((a, b) => {
      const prioDiff = getEntryPriority(a.path) - getEntryPriority(b.path);
      if (prioDiff !== 0) return prioDiff;
      const ao = typeof a.order === 'number' ? a.order : -1;
      const bo = typeof b.order === 'number' ? b.order : -1;
      if (ao !== bo) return ao - bo;
      return a.path.localeCompare(b.path);
    });
    ASSET_SIZES.clear();
    totalBytes = 0;
    const total = rows.length;
    const soundTotal = rows.filter((r) => r.category === 'sound').length;
    const grandTotal = total + soundTotal;
    if (grandTotal > 0) {
      emitProgress({ done: 0, total: grandTotal, current: '' });
    }
    const batchSize = 20;
    for (let i = 0; i < total; i++) {
      const rec = rows[i];
      if (!rec) continue;
      const res = await applyRecord(rec);
      if (res?.applied) {
        const normPath = rec.path.replace(/\\/g, '/').toLowerCase();
        recordAssetSize(normPath, rec.size);
      } else if (res?.error) {
        console.warn('[AssetPack]', res.error);
      }
      if (i + 1 === total || (i + 1) % batchSize === 0) {
        emitProgress({ done: i + 1, total: grandTotal, current: '' });
        if (i + 1 < total) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
    }
    if (soundTotal > 0) {
      await sound.decodeAll((done, _sTotal, key) => {
        if (done === _sTotal || done % batchSize === 0) {
          emitProgress({ done: Math.min(grandTotal, total + done), total: grandTotal, current: key });
        }
      });
      emitProgress({ done: grandTotal, total: grandTotal, current: '' });
    }
    if (mapsListOrder.length > 0) {
      reorderMapsByList(mapsListOrder);
      syncImportedMapsOrder();
    }
    if (rows.length > 0) notify();
    return getAssetSummary();
  })().finally(() => {
    lastRestoreProgress = null;
    restoreProgressListeners.clear();
  });

  return restorePromise.finally(() => {
    if (onProgress) restoreProgressListeners.delete(onProgress);
  });
}

export async function importGameFiles(
  fileList: FileList | File[],
  onProgress?: (p: ImportProgress) => void
): Promise<{ imported: number; firstMapId?: string; skipped: number; errors: string[] }> {
  const files = Array.from(fileList);
  const recordsToSave: StoredAssetRecord[] = [];
  const errors: string[] = [];
  let imported = 0;
  let skipped = 0;
  let firstMapId: string | undefined;

  const entries: { path: string; name: string; read: () => Promise<ArrayBuffer> }[] = [];

  for (const f of files) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.smod') || lower.endsWith('.zip')) {
      onProgress?.({ done: 0, total: files.length, current: `Extracting ${f.name}...` });
      try {
        const buf = await f.arrayBuffer();
        const sig = new Uint8Array(buf, 0, Math.min(6, buf.byteLength));
        if (
          sig.length === 6 &&
          sig[0] === 0x37 &&
          sig[1] === 0x7a &&
          sig[2] === 0xbc &&
          sig[3] === 0xaf &&
          sig[4] === 0x27 &&
          sig[5] === 0x1c
        ) {
          throw new Error(
            `${f.name} is a 7-Zip (.7z) archive. Please extract its contents and upload as a .smod / .zip (ZIP format) archive or folder.`
          );
        }
        const zip = await JSZip.loadAsync(buf);
        zip.forEach((zipPath, entry) => {
          if (entry.dir) return;
          const cat = classifyPath(zipPath);
          if (!cat) {
            const normZip = zipPath.replace(/\\/g, '/').toLowerCase();
            const entryName = baseName(normZip);
            if (entryName && !entryName.startsWith('.') && !hasDirSegment(normZip, '__macosx/')) {
              skipped++;
            }
            return;
          }
          entries.push({
            path: zipPath,
            name: baseName(zipPath),
            read: () => entry.async('arraybuffer'),
          });
        });
      } catch (err) {
        if (err instanceof Error && err.message.includes('7-Zip')) {
          throw err;
        }
        const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
        throw new Error(
          `${f.name} could not be read${detail}. Make sure the file is a valid .smod / .zip (ZIP format) archive.`
        );
      }
    } else if (lower.endsWith('.7z')) {
      throw new Error(
        `${f.name} is a 7-Zip (.7z) archive. Please extract its contents and upload as a .smod / .zip (ZIP format) archive or folder.`
      );
    } else {
      const cat = classifyPath(rel);
      if (!cat) {
        // Android WebView/SAF can strip or alter custom extensions like .smod; sniff ZIP/7z magic bytes.
        let handledAsArchive = false;
        try {
          const buf = await f.arrayBuffer();
          const sig = new Uint8Array(buf, 0, Math.min(6, buf.byteLength));
          const is7z =
            sig.length === 6 &&
            sig[0] === 0x37 &&
            sig[1] === 0x7a &&
            sig[2] === 0xbc &&
            sig[3] === 0xaf &&
            sig[4] === 0x27 &&
            sig[5] === 0x1c;
          if (is7z) {
            throw new Error(
              `${f.name} is a 7-Zip (.7z) archive. Please extract its contents and upload as a .smod / .zip (ZIP format) archive or folder.`
            );
          }
          const isZip =
            sig.length >= 4 &&
            sig[0] === 0x50 &&
            sig[1] === 0x4b &&
            ((sig[2] === 0x03 && sig[3] === 0x04) ||
              (sig[2] === 0x05 && sig[3] === 0x06) ||
              (sig[2] === 0x07 && sig[3] === 0x08));
          if (isZip) {
            const zip = await JSZip.loadAsync(buf);
            zip.forEach((zipPath, entry) => {
              if (entry.dir) return;
              const entryCat = classifyPath(zipPath);
              if (!entryCat) {
                const normZip = zipPath.replace(/\\/g, '/').toLowerCase();
                const entryName = baseName(normZip);
                if (entryName && !entryName.startsWith('.') && !hasDirSegment(normZip, '__macosx/')) {
                  skipped++;
                }
                return;
              }
              entries.push({
                path: zipPath,
                name: baseName(zipPath),
                read: () => entry.async('arraybuffer'),
              });
            });
            handledAsArchive = true;
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes('7-Zip')) {
            throw err;
          }
        }
        if (!handledAsArchive) {
          skipped++;
        }
        continue;
      }
      entries.push({
        path: rel,
        name: f.name,
        read: () => f.arrayBuffer(),
      });
    }
  }

  // Apply default interface-gfx before custom-interfaces so UI themes always override defaults
  entries.sort((a, b) => getEntryPriority(a.path) - getEntryPriority(b.path));

  const seenPaths = new Map<string, number>();
  const total = entries.length;
  const soundTotal = entries.filter((e) => classifyPath(e.path) === 'sound').length;
  const grandTotal = total + soundTotal;
  for (let i = 0; i < total; i++) {
    const entry = entries[i];
    const cat = classifyPath(entry.path);
    if (!cat) {
      skipped++;
      continue;
    }
    onProgress?.({ done: i + 1, total: grandTotal, current: entry.name });
    try {
      const data = await entry.read();
      const normPath = entry.path.replace(/\\/g, '/').toLowerCase();
      const rec: StoredAssetRecord = {
        path: normPath,
        name: entry.name,
        category: cat,
        data,
        size: data.byteLength,
        order: nextImportOrder++,
      };
      const res = await applyRecord(rec);
      if (!res.applied) {
        if (res.error) errors.push(res.error);
        skipped++;
        continue;
      }
      if (res.map && !firstMapId) firstMapId = res.map.id;
      const prevIdx = seenPaths.get(normPath);
      if (prevIdx !== undefined) {
        recordsToSave[prevIdx] = rec;
      } else {
        seenPaths.set(normPath, recordsToSave.length);
        recordsToSave.push(rec);
      }
      recordAssetSize(normPath, rec.size);
      imported++;
    } catch (err) {
      errors.push(`${entry.name}: ${err instanceof Error ? err.message : 'Failed to read file'}`);
      skipped++;
    }
  }

  if (mapsListOrder.length > 0) {
    reorderMapsByList(mapsListOrder);
    syncImportedMapsOrder();
    if (firstMapId && MAPS.length > 0) {
      firstMapId = MAPS[0].id;
    }
  }

  if (recordsToSave.length > 0) {
    const saveError = await dbPutMany(recordsToSave);
    if (saveError) errors.push(saveError);
    if (soundTotal > 0) {
      await sound.decodeAll((done, _sTotal, key) => {
        onProgress?.({ done: Math.min(grandTotal, total + done), total: grandTotal, current: key });
      });
      onProgress?.({ done: grandTotal, total: grandTotal, current: '' });
    }
    notify();
  }

  return { imported, firstMapId, skipped, errors };
}

export async function clearAssetPack(): Promise<void> {
  PATH_IMAGE_CACHE.clear();
  TEXTURE_CACHE.clear();
  PATTERN_CACHE.clear();
  SCENERY_CACHE.clear();
  SCENERY_ANIM_CACHE.clear();
  WEAPON_GFX_CACHE.clear();
  GOSTEK_GFX_CACHE.clear();
  INTERFACE_GFX_CACHE.clear();
  SPARKS_GFX_CACHE.clear();
  OBJECTS_GFX_CACHE.clear();
  POA_CACHE.clear();
  PO_CACHE.clear();
  BOT_PROFILES.length = 0;
  IMPORTED_MAPS.length = 0;
  SOUND_KEYS.clear();
  GOSTEK_CENTER_ROOT.clear();
  GOSTEK_CENTER_MOD.clear();
  SCALE_OVERRIDES_ROOT.clear();
  SCALE_OVERRIDES_MODS.length = 0;
  SCALE_OVERRIDES_UI.clear();
  activeCustomInterface = null;
  mapsListOrder = [];
  hasWeaponsIni = false;
  hasWeaponsRealisticIni = false;
  hasWeaponNames = false;
  hasModIni = false;
  nextImportOrder = 0;
  ASSET_SIZES.clear();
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
  const uniqueTexSet = new Set<object>(TEXTURE_CACHE.values());
  for (const [k, v] of PATH_IMAGE_CACHE.entries()) {
    if (k.startsWith('textures/edges/')) uniqueTexSet.add(v.img);
  }
  const uniqueTex = uniqueTexSet.size;
  const uniqueScenery = new Set<object>(SCENERY_CACHE.values()).size;
  const uniqueWep = new Set<object>(WEAPON_GFX_CACHE.values()).size;
  const uniqueGostekSet = new Set<object>();
  for (const [k, v] of PATH_IMAGE_CACHE.entries()) {
    if (k.startsWith('gostek-gfx/')) uniqueGostekSet.add(v.img);
  }
  const uniqueGostek = uniqueGostekSet.size || new Set<object>(GOSTEK_GFX_CACHE.values()).size;
  const uniqueUiSet = new Set<object>([
    ...INTERFACE_GFX_CACHE.values(),
    ...SPARKS_GFX_CACHE.values(),
    ...OBJECTS_GFX_CACHE.values(),
  ]);
  const uniqueUi = uniqueUiSet.size;
  const scaleOverrideCount =
    SCALE_OVERRIDES_ROOT.size +
    SCALE_OVERRIDES_UI.size +
    SCALE_OVERRIDES_MODS.reduce((acc, m) => acc + m.scales.size, 0);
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
      PO_CACHE.size +
      (hasWeaponsIni ? 1 : 0) +
      (hasWeaponsRealisticIni ? 1 : 0) +
      (hasWeaponNames ? 1 : 0) +
      (hasModIni ? 1 : 0),
    maps: [...IMPORTED_MAPS],
    textureCount: uniqueTex,
    sceneryCount: uniqueScenery,
    weaponGfxCount: uniqueWep,
    gostekGfxCount: uniqueGostek,
    interfaceGfxCount: uniqueUi,
    soundCount: SOUND_KEYS.size,
    botCount: BOT_PROFILES.length,
    poaCount: POA_CACHE.size,
    poCount: PO_CACHE.size,
    hasWeaponsIni,
    hasWeaponsRealisticIni,
    hasWeaponNames,
    hasModIni,
    scaleOverrideCount,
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

export function setPoaAnimationForTest(anim: PoaAnimation): void {
  POA_CACHE.set(anim.name.toLowerCase(), anim);
}

export function clearPoaAnimationsForTest(): void {
  POA_CACHE.clear();
}

export function getPoObject(name: string): PoObject | null {
  const key = name.replace(/\.po$/i, '').toLowerCase();
  return PO_CACHE.get(key) ?? null;
}

export function setPoObjectForTest(obj: PoObject): void {
  PO_CACHE.set(obj.name.toLowerCase(), obj);
}

export function clearPoObjectsForTest(): void {
  PO_CACHE.clear();
}

export function getTextureImage(name?: string): HTMLImageElement | HTMLCanvasElement | null {
  if (!name || (TEXTURE_CACHE.size === 0 && PATH_IMAGE_CACHE.size === 0)) return null;
  const key = name.replace(/\\/g, '/').toLowerCase();
  const base = baseName(key);
  const stem = stripExt(base);
  // Exact client/MapGraphics.pas:88: check current_map/textures/ before root textures/
  return (
    PATH_IMAGE_CACHE.get(`current_map/textures/${stem}`)?.img ??
    PATH_IMAGE_CACHE.get(`current_map/textures/${base}`)?.img ??
    TEXTURE_CACHE.get(key) ??
    TEXTURE_CACHE.get(stripExt(key)) ??
    TEXTURE_CACHE.get(base) ??
    TEXTURE_CACHE.get(stem) ??
    null
  );
}

export function getEdgeTextureImage(name?: string): HTMLImageElement | HTMLCanvasElement | null {
  if (!name || PATH_IMAGE_CACHE.size === 0) return null;
  const key = name.replace(/\\/g, '/').toLowerCase();
  const base = baseName(key);
  const stem = stripExt(base);
  return (
    PATH_IMAGE_CACHE.get(`current_map/textures/edges/${stem}`)?.img ??
    PATH_IMAGE_CACHE.get(`current_map/textures/edges/${base}`)?.img ??
    PATH_IMAGE_CACHE.get(`textures/edges/${stem}`)?.img ??
    PATH_IMAGE_CACHE.get(`textures/edges/${base}`)?.img ??
    null
  );
}

export function getTexturePattern(
  ctx: CanvasRenderingContext2D,
  name?: string
): CanvasPattern | null {
  if (!name || (TEXTURE_CACHE.size === 0 && PATH_IMAGE_CACHE.size === 0)) return null;
  const key = baseName(name.replace(/\\/g, '/').toLowerCase());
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
  if (!name || (SCENERY_CACHE.size === 0 && PATH_IMAGE_CACHE.size === 0)) return null;
  const key = name.replace(/\\/g, '/').toLowerCase();
  const base = baseName(key);
  const stem = stripExt(base);
  // Exact client/MapGraphics.pas:401: check current_map/scenery-gfx/ before root scenery-gfx/
  return (
    PATH_IMAGE_CACHE.get(`current_map/scenery-gfx/${stem}`)?.img ??
    PATH_IMAGE_CACHE.get(`current_map/scenery-gfx/${base}`)?.img ??
    SCENERY_CACHE.get(key) ??
    SCENERY_CACHE.get(stripExt(key)) ??
    SCENERY_CACHE.get(base) ??
    SCENERY_CACHE.get(stem) ??
    null
  );
}

/**
 * Decodes multi-frame animated scenery (GIF/WebP/APNG) via the browser ImageDecoder API,
 * storing centisecond frame delays matching client/Gfx.pas:2359-2366 (FDelays[i] div 10).
 */
async function decodeAnimatedScenery(data: ArrayBuffer, lowerName: string): Promise<AnimatedScenery | null> {
  const DecoderCtor = (globalThis as unknown as {
    ImageDecoder?: new (init: { data: ArrayBuffer | Uint8Array; type: string }) => {
      tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
      decode: (opts: { frameIndex: number }) => Promise<{
        image: CanvasImageSource & { displayWidth?: number; displayHeight?: number; duration?: number | null; close: () => void };
      }>;
      close: () => void;
    };
  }).ImageDecoder;
  if (!DecoderCtor || typeof document === 'undefined') return null;

  const mime = lowerName.endsWith('.gif')
    ? 'image/gif'
    : lowerName.endsWith('.webp')
      ? 'image/webp'
      : 'image/png';

  let decoder: InstanceType<typeof DecoderCtor> | null = null;
  try {
    decoder = new DecoderCtor({ data: new Uint8Array(data.slice(0)), type: mime });
    await decoder.tracks.ready;
    const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 0;
    if (frameCount <= 1) return null;

    const frames: AnimatedFrame[] = [];
    let totalDelayCs = 0;
    let width = 0;
    let height = 0;
    const maxFrames = Math.min(frameCount, 256);

    for (let i = 0; i < maxFrames; i++) {
      const res = await decoder.decode({ frameIndex: i });
      const vf = res.image;
      const w = vf.displayWidth ?? 0;
      const h = vf.displayHeight ?? 0;
      if (w <= 0 || h <= 0) {
        vf.close();
        continue;
      }
      if (width === 0) width = w;
      if (height === 0) height = h;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(vf, 0, 0, w, h);
      }
      // duration is in microseconds -> convert to centiseconds (1/100s)
      const rawDelayCs = vf.duration && vf.duration > 0 ? Math.trunc(vf.duration / 10000) : 10;
      const delayCs = Math.max(1, rawDelayCs);
      vf.close();
      frames.push({ canvas, delayCs });
      totalDelayCs += delayCs;
    }

    if (frames.length <= 1 || totalDelayCs <= 0) return null;
    return { frames, totalDelayCs, width, height };
  } catch {
    return null;
  } finally {
    try {
      decoder?.close();
    } catch {}
  }
}

export function getSceneryAnimation(name: string): AnimatedScenery | null {
  if (!name || SCENERY_ANIM_CACHE.size === 0) return null;
  const key = name.replace(/\\/g, '/').toLowerCase();
  const base = baseName(key);
  const stem = stripExt(base);
  return (
    SCENERY_ANIM_CACHE.get(`current_map/scenery-gfx/${base}`) ??
    SCENERY_ANIM_CACHE.get(`current_map/scenery-gfx/${stem}`) ??
    SCENERY_ANIM_CACHE.get(key) ??
    SCENERY_ANIM_CACHE.get(stripExt(key)) ??
    SCENERY_ANIM_CACHE.get(base) ??
    SCENERY_ANIM_CACHE.get(stem) ??
    null
  );
}

/**
 * Exact client/MapGraphics.pas:892-904 UpdateProps frame selection formula.
 */
export function pickAnimatedSceneryFrame(
  anim: AnimatedScenery,
  timeSec: number,
  enabled: boolean
): { frame: HTMLCanvasElement; frameIndex: number } {
  if (!enabled || anim.frames.length <= 1 || anim.totalDelayCs <= 0) {
    return { frame: anim.frames[0].canvas, frameIndex: 0 };
  }
  const durationSec = anim.totalDelayCs / 100;
  const animTimeCs = Math.trunc(100 * (timeSec - durationSec * Math.trunc(timeSec / durationSec)));
  let accum = 0;
  let idx = 0;
  while (idx < anim.frames.length - 1 && accum + anim.frames[idx].delayCs < animTimeCs) {
    accum += anim.frames[idx].delayCs;
    idx++;
  }
  return { frame: anim.frames[idx].canvas, frameIndex: idx };
}

export function setSceneryAnimationForTest(name: string, anim: AnimatedScenery | null): void {
  const key = name.replace(/\\/g, '/').toLowerCase();
  if (!anim) {
    SCENERY_ANIM_CACHE.delete(key);
    SCENERY_ANIM_CACHE.delete(stripExt(key));
  } else {
    SCENERY_ANIM_CACHE.set(key, anim);
    SCENERY_ANIM_CACHE.set(stripExt(key), anim);
  }
}

// Gostek sprites with no left-facing '2' variant in shared/gfx.inc.in
const GOSTEK_NO_LEFT_VARIANT = new Set(['lancuch', 'zlotylancuch', 'dred']);

/**
 * Exact OpenSoldat gostek-gfx lookup supporting team2/, ranny/, and left-facing '2' filenames
 * (client/GostekGraphics.pas:422-460, shared/gfx.inc.in:13-133).
 */
export function getGostekSpriteWithVariant(
  keys: string[],
  opts?: { team2?: boolean; damaged?: boolean; left?: boolean }
): { img: HTMLImageElement | HTMLCanvasElement; usedLeftVariant: boolean } | null {
  if (PATH_IMAGE_CACHE.size === 0 && GOSTEK_GFX_CACHE.size === 0) return null;
  const prefixes: string[] = [];
  if (opts?.team2 && opts?.damaged) prefixes.push('gostek-gfx/team2/ranny/');
  if (opts?.team2) prefixes.push('gostek-gfx/team2/');
  if (opts?.damaged) prefixes.push('gostek-gfx/ranny/');
  prefixes.push('gostek-gfx/');

  for (const k of keys) {
    const clean = stripExt(k.toLowerCase());
    const wantLeft = Boolean(opts?.left && !GOSTEK_NO_LEFT_VARIANT.has(clean));
    const candidates = wantLeft ? [`${clean}2`, clean] : [clean];
    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      const usedLeftVariant = wantLeft && ci === 0;
      for (const prefix of prefixes) {
        const hit = PATH_IMAGE_CACHE.get(prefix + c);
        if (hit) return { img: hit.img, usedLeftVariant };
      }
      const flat = GOSTEK_GFX_CACHE.get(c);
      if (flat) return { img: flat, usedLeftVariant };
    }
  }
  return null;
}

export function getGostekSprite(
  keys: string[],
  opts?: { team2?: boolean; damaged?: boolean; left?: boolean }
): HTMLImageElement | HTMLCanvasElement | null {
  return getGostekSpriteWithVariant(keys, opts)?.img ?? null;
}

/**
 * Returns only the blood overlay sprite from gostek-gfx/team2/ranny/ or
 * gostek-gfx/ranny/ (never falling back to the base sprite), so it can be
 * composited with ALPHA_BLOOD per client/GostekGraphics.pas:246-274.
 */
export function getGostekDamageOverlayWithVariant(
  keys: string[],
  opts?: { team2?: boolean; left?: boolean }
): { img: HTMLImageElement | HTMLCanvasElement; usedLeftVariant: boolean } | null {
  if (PATH_IMAGE_CACHE.size === 0) return null;
  const prefixes: string[] = [];
  if (opts?.team2) prefixes.push('gostek-gfx/team2/ranny/');
  prefixes.push('gostek-gfx/ranny/');
  for (const k of keys) {
    const clean = stripExt(k.toLowerCase());
    const wantLeft = Boolean(opts?.left && !GOSTEK_NO_LEFT_VARIANT.has(clean));
    const candidates = wantLeft ? [`${clean}2`, clean] : [clean];
    for (let ci = 0; ci < candidates.length; ci++) {
      const c = candidates[ci];
      const usedLeftVariant = wantLeft && ci === 0;
      for (const prefix of prefixes) {
        const hit = PATH_IMAGE_CACHE.get(prefix + c);
        if (hit) return { img: hit.img, usedLeftVariant };
      }
    }
  }
  return null;
}

export function getInterfaceSprite(keys: string[]): HTMLImageElement | HTMLCanvasElement | null {
  if (INTERFACE_GFX_CACHE.size === 0) return null;
  for (const k of keys) {
    const key = k.toLowerCase();
    const found =
      INTERFACE_GFX_CACHE.get(key) ??
      INTERFACE_GFX_CACHE.get(stripExt(key));
    if (found) return found;
  }
  return null;
}

/**
 * Exact OpenSoldat objects lookup (shared/gfx.inc.in:384-394):
 * checks textures/objects/<name> and objects-gfx/<name>.
 */
export function getObjectSprite(keys: string[]): HTMLImageElement | HTMLCanvasElement | null {
  if (OBJECTS_GFX_CACHE.size === 0) return null;
  for (const k of keys) {
    const clean = stripExt(k.toLowerCase());
    const hit =
      OBJECTS_GFX_CACHE.get(`textures/objects/${clean}`) ??
      OBJECTS_GFX_CACHE.get(`objects-gfx/${clean}`);
    if (hit) return hit;
  }
  return null;
}

export function getObjectsGfxSprite(key: string): HTMLImageElement | HTMLCanvasElement | null {
  if (OBJECTS_GFX_CACHE.size === 0) return null;
  const clean = stripExt(key.toLowerCase().replace(/^objects-gfx\//, ''));
  return OBJECTS_GFX_CACHE.get(`objects-gfx/${clean}`) ?? null;
}

/**
 * Exact OpenSoldat sparks-gfx lookup (shared/gfx.inc.in:259-325):
 * accepts relative keys like "explosion/explode1", "explosion/smoke1",
 * "flames/explode1", "jetfire", "blood", "lilblood", "lilfire".
 */
export function getSparkSprite(key: string): HTMLImageElement | HTMLCanvasElement | null {
  if (SPARKS_GFX_CACHE.size === 0) return null;
  const clean = stripExt(key.toLowerCase().replace(/^sparks-gfx\//, ''));
  return SPARKS_GFX_CACHE.get(clean) ?? null;
}

// Exact OpenSoldat weapons-gfx filenames from shared/gfx.inc.in:146-250
const WEAPON_GFX_KEYS: Record<WeaponId, string[]> = {
  eagle: ['deserteagle'],
  mp5: ['mp5'],
  ak74: ['ak74'],
  steyr: ['steyraug'],
  spas12: ['spas12'],
  ruger: ['ruger77'],
  m79: ['m79'],
  barrett: ['barretm82'],
  m249: ['m249'],
  minigun: ['minigun'],
  colt: ['colt1911'],
  knife: ['knife'],
  chainsaw: ['chainsaw'],
  law: ['law'],
  bow: ['bow'],
  bow2: ['bow'],
  flamer: ['flamer'],
  m2: ['m2'],
  noweapon: [],
  fragnade: ['frag-grenade'],
  clusternade: ['cluster-grenade'],
  cluster: ['cluster'],
  thrownknife: ['knife'],
};

// Exact OpenSoldat interface-gfx/guns/ filenames from shared/gfx.inc.in:332-349
const INTERFACE_GUN_GFX_KEYS: Record<WeaponId, string> = {
  eagle: '1',
  mp5: '2',
  ak74: '3',
  steyr: '4',
  spas12: '5',
  ruger: '6',
  m79: '7',
  barrett: '8',
  m249: '9',
  minigun: '0',
  colt: '10',
  knife: 'knife',
  chainsaw: 'chainsaw',
  law: 'law',
  flamer: 'flamer',
  bow: 'bow',
  bow2: 'bow',
  noweapon: 'fist',
  m2: 'm2',
  fragnade: '',
  clusternade: '',
  cluster: '',
  thrownknife: 'knife',
};

// Exact OpenSoldat weapons-gfx left-facing stem lookup (shared/gfx.inc.in:146-250):
// All use '-2' EXCEPT knife2 and chainsaw2 (no hyphen).
const WEAPON_LEFT_NO_HYPHEN = new Set(['knife', 'chainsaw']);

// Exact OpenSoldat weapons-gfx/*-clip filenames (shared/gfx.inc.in:146-250)
const WEAPON_CLIP_KEYS: Partial<Record<WeaponId, string>> = {
  eagle: 'deserteagle-clip',
  mp5: 'mp5-clip',
  ak74: 'ak74-clip',
  steyr: 'steyraug-clip',
  m79: 'm79-clip',
  barrett: 'barretm82-clip',
  m249: 'm249-clip',
  minigun: 'minigun-clip',
  colt: 'colt1911-clip',
};

export function getWeaponSpriteKeyForFacing(id: WeaponId, facing: 1 | -1): string[] {
  const base = WEAPON_GFX_KEYS[id] ?? [];
  if (facing === 1) return base;
  const out: string[] = [];
  for (const key of base) {
    if (key === 'frag-grenade' || key === 'cluster-grenade' || key === 'cluster') {
      out.push(key);
    } else if (WEAPON_LEFT_NO_HYPHEN.has(key)) {
      out.push(`${key}2`, key);
    } else {
      out.push(`${key}-2`, key);
    }
  }
  return out;
}

export function getGostekSpriteKeyForFacing(stem: string, left: boolean): string[] {
  const clean = stripExt(stem.toLowerCase());
  if (!left || GOSTEK_NO_LEFT_VARIANT.has(clean)) return [clean];
  return [`${clean}2`, clean];
}

export function getWeaponSpriteByName(names: string[]): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  for (const n of names) {
    const clean = stripExt(n.toLowerCase());
    const found = WEAPON_GFX_CACHE.get(clean);
    if (found) return found;
  }
  return null;
}

export function getWeaponSprite(id: WeaponId): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  for (const key of WEAPON_GFX_KEYS[id] ?? []) {
    const found = WEAPON_GFX_CACHE.get(key);
    if (found) return found;
  }
  return null;
}

export function getWeaponSpriteForFacing(id: WeaponId, facing: 1 | -1): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  for (const key of getWeaponSpriteKeyForFacing(id, facing)) {
    const found = WEAPON_GFX_CACHE.get(key);
    if (found) return found;
  }
  return null;
}

export function getWeaponClipSprite(id: WeaponId, facing: 1 | -1): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  const stem = WEAPON_CLIP_KEYS[id];
  if (!stem) return null;
  const candidates = facing === -1 ? [`${stem}2`, `${stem}-2`, stem] : [stem];
  for (const k of candidates) {
    const found = WEAPON_GFX_CACHE.get(k);
    if (found) return found;
  }
  return null;
}

// Exact OpenSoldat BulletImageStyle mappings from shared/Weapons.pas:232-352
const WEAPON_BULLET_KEYS: Partial<Record<WeaponId, string>> = {
  eagle: 'eagles-bullet',
  mp5: 'mp5-bullet',
  ak74: 'ak74-bullet',
  steyr: 'steyraug-bullet',
  spas12: 'spas12-bullet',
  ruger: 'ruger77-bullet',
  m79: 'm79-bullet',
  barrett: 'barretm82-bullet',
  m249: 'm249-bullet',
  minigun: 'minigun-bullet',
  colt: 'colt-bullet',
};

// Exact OpenSoldat shell sprite mappings from shared/mechanics/Sparks.pas:378-379, 441-449
const WEAPON_SHELL_KEYS: Partial<Record<WeaponId, string>> = {
  eagle: 'eagles-shell',
  mp5: 'mp5-shell',
  ak74: 'ak74-shell',
  steyr: 'steyraug-shell',
  spas12: 'spas12-shell',
  ruger: 'ruger77-shell',
  m79: 'm79-shell',
  barrett: 'barretm82-shell',
  m249: 'm249-shell',
  minigun: 'minigun-shell',
  colt: 'colt-shell',
};

export function getWeaponBulletStem(id: WeaponId): string {
  const stem = WEAPON_BULLET_KEYS[id];
  if (stem && WEAPON_GFX_CACHE.has(stem)) return `weapons-gfx/${stem}`;
  if (WEAPON_GFX_CACHE.has('colt-bullet')) return 'weapons-gfx/colt-bullet';
  return 'weapons-gfx/bullet';
}

export function getWeaponBulletSprite(id: WeaponId): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  const stem = WEAPON_BULLET_KEYS[id];
  if (stem) {
    const hit = WEAPON_GFX_CACHE.get(stem);
    if (hit) return hit;
  }
  return WEAPON_GFX_CACHE.get('colt-bullet') ?? WEAPON_GFX_CACHE.get('bullet') ?? null;
}

export function getWeaponClipStem(id?: WeaponId): string {
  const key = id ? WEAPON_CLIP_KEYS[id] : undefined;
  return key ? `weapons-gfx/${key}` : 'weapons-gfx/ak74-clip';
}

export function getWeaponShellStem(id?: WeaponId): string {
  const key = id ? WEAPON_SHELL_KEYS[id] : undefined;
  return key && WEAPON_GFX_CACHE.has(key) ? `weapons-gfx/${key}` : 'weapons-gfx/shell';
}

export function getWeaponShellSprite(id?: WeaponId): HTMLImageElement | HTMLCanvasElement | null {
  if (WEAPON_GFX_CACHE.size === 0) return null;
  if (id) {
    const stem = WEAPON_SHELL_KEYS[id];
    if (stem) {
      const hit = WEAPON_GFX_CACHE.get(stem);
      if (hit) return hit;
    }
  }
  return WEAPON_GFX_CACHE.get('shell') ?? null;
}

export function setWeaponSpriteForTest(key: string, img: HTMLImageElement | HTMLCanvasElement): void {
  WEAPON_GFX_CACHE.set(key.toLowerCase(), img);
}

export function clearWeaponSpritesForTest(): void {
  WEAPON_GFX_CACHE.clear();
}

export function classifyAssetPathForTest(rawPath: string): AssetCategory | null {
  return classifyPath(rawPath);
}

export function normalizeAssetRelPathForTest(rawPath: string): string {
  return normalizeAssetRelPath(rawPath);
}

export function getInterfaceGunSprite(id: WeaponId): HTMLImageElement | HTMLCanvasElement | null {
  const key = INTERFACE_GUN_GFX_KEYS[id];
  if (!key) return getWeaponSprite(id);
  const hit =
    INTERFACE_GFX_CACHE.get(`guns/${key}`) ??
    PATH_IMAGE_CACHE.get(`interface-gfx/guns/${key}`)?.img;
  return hit ?? getWeaponSprite(id);
}
