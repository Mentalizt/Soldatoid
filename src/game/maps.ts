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

export function reorderMapsByList(names: string[]): void {
  if (names.length === 0 || MAPS.length <= 1) return;
  const order = new Map<string, number>();
  names.forEach((n, idx) => order.set(n.trim().toLowerCase(), idx));
  MAPS.sort((a, b) => {
    const ai = order.get(a.name.toLowerCase()) ?? order.get(a.id.replace(/^pms_/, '').toLowerCase()) ?? 99999;
    const bi = order.get(b.name.toLowerCase()) ?? order.get(b.id.replace(/^pms_/, '').toLowerCase()) ?? 99999;
    return ai - bi;
  });
}

export function clearCustomMaps(): void {
  MAPS.length = 0;
}

export function getMapById(id: string): MapDef {
  if (MAPS.length === 0) return EMPTY_MAP;
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}
