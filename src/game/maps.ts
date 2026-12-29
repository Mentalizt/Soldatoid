import type { GameMode, MapDef } from './types';

/**
 * Pure map registry — starts empty until the user loads authentic .PMS maps
 * (from an OpenSoldat folder, .smod/.zip archive, or individual .pms files).
 */
export const MAPS: MapDef[] = [];

export const EMPTY_MAP: MapDef = {
  id: '',
  name: 'No Map Loaded',
  subtitle: 'Upload .PMS files to play',
  modes: ['dm', 'pm', 'tm', 'ctf', 'rambo', 'inf', 'htf'],
  width: 0,
  height: 0,
  minX: 0,
  minY: 0,
  maxX: 0,
  maxY: 0,
  killY: 0,
  theme: {
    skyTop: '#0d1013',
    skyBottom: '#0d1013',
    weather: 'none',
  },
  polys: [],
  spawns: [],
  flagSpawns: {},
  pickups: [],
};

export function registerCustomMap(map: MapDef): void {
  const customMap: MapDef = { ...map, isCustom: true };
  const idx = MAPS.findIndex((m) => m.id === customMap.id);
  if (idx >= 0) {
    MAPS[idx] = customMap;
  } else {
    MAPS.push(customMap);
  }
}

function normalizeMapOrderKey(value: string): string {
  return value.trim().toLowerCase().replace(/\.pms$/i, '').replace(/[^a-z0-9]/g, '_');
}

export function reorderMapsByList(names: string[]): void {
  if (names.length === 0 || MAPS.length <= 1) return;
  const order = new Map<string, number>();
  names.forEach((n, idx) => {
    const raw = n.trim().toLowerCase().replace(/\.pms$/i, '');
    if (!raw) return;
    if (!order.has(raw)) order.set(raw, idx);
    const norm = normalizeMapOrderKey(raw);
    if (norm && !order.has(norm)) order.set(norm, idx);
  });
  const getRank = (m: MapDef): number => {
    const nameKey = m.name.toLowerCase();
    const idStem = m.id.replace(/^pms_/, '').replace(/_pms$/i, '').toLowerCase();
    return (
      order.get(nameKey) ??
      order.get(normalizeMapOrderKey(nameKey)) ??
      order.get(idStem) ??
      order.get(normalizeMapOrderKey(idStem)) ??
      99999
    );
  };
  MAPS.sort((a, b) => getRank(a) - getRank(b));
}

export function clearCustomMaps(): void {
  MAPS.length = 0;
}

export function getMapById(id: string): MapDef {
  if (MAPS.length === 0) return EMPTY_MAP;
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

/**
 * Exact opensoldat/launcher LocalGame/Page.tsx:52-72 game-mode -> default map search filter.
 */
export function getDefaultMapFilterForMode(mode: GameMode): string {
  switch (mode) {
    case 'ctf':
      return 'ctf_';
    case 'htf':
      return 'htf_';
    case 'inf':
      return 'inf_';
    default:
      return '';
  }
}

/**
 * Exact opensoldat/launcher stores/maps.ts:79-83 case-insensitive substring filter
 * against map title or .pms filename stem.
 */
export function filterMapsBySearch(maps: MapDef[], searchTerm: string): MapDef[] {
  const q = searchTerm.toLowerCase();
  if (!q) return maps;
  return maps.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      (m.fileName ? m.fileName.toLowerCase().includes(q) : false)
  );
}

/**
 * Picks a valid map for the active game mode:
 * - For ctf/htf/inf, prefers maps matching the mode prefix ('ctf_', 'htf_', 'inf_'),
 *   keeping currentMapId if it already matches.
 * - For dm/pm/tm/rambo, keeps currentMapId if loaded, otherwise picks the first loaded map.
 */
export function pickPreferredMapForMode(
  maps: MapDef[],
  mode: GameMode,
  currentMapId?: string
): MapDef | undefined {
  if (maps.length === 0) return undefined;
  const prefix = getDefaultMapFilterForMode(mode);
  if (prefix) {
    const matching = filterMapsBySearch(maps, prefix);
    if (matching.length > 0) {
      const currentMatching = currentMapId ? matching.find((m) => m.id === currentMapId) : undefined;
      return currentMatching ?? matching[0];
    }
  }
  const current = currentMapId ? maps.find((m) => m.id === currentMapId) : undefined;
  return current ?? maps[0];
}
