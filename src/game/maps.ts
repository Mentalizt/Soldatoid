import type { MapDef } from './types';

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
  width: 1280,
  height: 720,
  killY: 820,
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
