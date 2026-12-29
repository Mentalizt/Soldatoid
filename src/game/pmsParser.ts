import type { GameMode, MapDef, MapPoly, MapSceneryItem, MapWaypoint, PickupSpawn, PolyType, SpawnPoint, TeamId, Vec2 } from './types';

function readShortString(view: DataView, offset: number, maxLen: number): { value: string; next: number } {
  const rawLen = view.getUint8(offset);
  const len = Math.min(rawLen, maxLen);
  let value = '';
  for (let i = 0; i < len; i++) {
    const ch = view.getUint8(offset + 1 + i);
    if (ch >= 32 && ch <= 126) {
      value += String.fromCharCode(ch);
    }
  }
  return { value: value.trim(), next: offset + 1 + maxLen };
}

function bgraToCss(bgra: number, forceAlpha?: number): string {
  const b = bgra & 0xff;
  const g = (bgra >>> 8) & 0xff;
  const r = (bgra >>> 16) & 0xff;
  const a = forceAlpha !== undefined ? forceAlpha : ((bgra >>> 24) & 0xff) / 255;
  if (a >= 0.99) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

function averageColor(c1: number, c2: number, c3: number): string {
  const r = Math.round((((c1 >>> 16) & 0xff) + ((c2 >>> 16) & 0xff) + ((c3 >>> 16) & 0xff)) / 3);
  const g = Math.round((((c1 >>> 8) & 0xff) + ((c2 >>> 8) & 0xff) + ((c3 >>> 8) & 0xff)) / 3);
  const b = Math.round(((c1 & 0xff) + (c2 & 0xff) + (c3 & 0xff)) / 3);
  const a = (((c1 >>> 24) & 0xff) + ((c2 >>> 24) & 0xff) + ((c3 >>> 24) & 0xff)) / (3 * 255);
  if (a >= 0.99) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

// Exact shared/PolyMap.pas:20-29 & shared/Waypoints.pas limits
const MAX_POLYS = 5000;
const MAX_SECTOR = 25;
const MAX_PROPS = 500;
const MAX_SPAWNPOINTS = 255;
const MAX_COLLIDERS = 128;
const MAX_WAYPOINTS = 5000;

function mapPolyType(code: number): PolyType {
  switch (code) {
    case 0:
      return 'normal';
    case 1:
      return 'onlyBullets';
    case 2:
      return 'onlyPlayers';
    case 14:
      return 'yellowBullets';
    case 15:
      return 'yellowPlayers';
    case 16:
      return 'greenBullets';
    case 17:
      return 'greenPlayers';
    case 3:
      return 'background';
    case 24:
      return 'backgroundWall';
    case 25:
      return 'backgroundTransition';
    case 4:
      return 'ice';
    case 5:
      return 'deadly';
    case 6:
      return 'bloodyDeadly';
    case 7:
      return 'hurts';
    case 9:
      return 'lava';
    case 8:
      return 'regenerates';
    case 10:
      return 'alphaBullets';
    case 11:
      return 'alphaPlayers';
    case 12:
      return 'bravoBullets';
    case 13:
      return 'bravoPlayers';
    case 18:
      return 'bouncy';
    case 19:
      return 'explosive';
    case 20:
      return 'hurtFlaggers';
    case 21:
      return 'flaggerCollides';
    case 22:
      return 'nonFlaggerCollides';
    case 23:
      return 'nonFlaggerCollides23';
    default:
      return 'normal';
  }
}

export interface PmsParseResult {
  map: MapDef;
  polygonCount: number;
  spawnCount: number;
  stationaryGunCount: number;
  warning?: string;
}

/**
 * Parses an authentic OpenSoldat / Soldat binary .PMS (v11) map file
 * completely client-side using ArrayBuffer + DataView (little-endian).
 */
export function parsePmsFile(buffer: ArrayBuffer, fileName: string): PmsParseResult {
  if (buffer.byteLength < 92) {
    throw new Error('File is too small to be a valid Soldat .PMS map.');
  }

  const view = new DataView(buffer);
  let off = 0;

  // 1. Header & PMS_OPTIONS (88 bytes)
  const version = view.getInt32(off, true);
  off += 4;
  if (version < 9 || version > 15) {
    throw new Error(`Unsupported .PMS format version (${version}). Expected version 11.`);
  }

  const mapNameRec = readShortString(view, off, 38);
  off = mapNameRec.next;
  const texRec = readShortString(view, off, 24);
  off = texRec.next;
  const textureName = texRec.value || undefined;

  const bgColorTop = view.getUint32(off, true);
  off += 4;
  const bgColorBottom = view.getUint32(off, true);
  off += 4;
  const jetAmount = view.getInt32(off, true);
  off += 4;
  const grenades = view.getUint8(off);
  off += 1;
  const medikits = view.getUint8(off);
  off += 1;
  const weatherCode = view.getUint8(off);
  off += 1;
  const stepsCode = view.getUint8(off);
  off += 1;
  const randID = view.getInt32(off, true);
  off += 4;
  // Exact PolyMap.pas:166,201-203: StartJet := 119 * MapFile.StartJet div 100; preserve GrenadePacks/Medikits box counts
  const mapJetAmount = Math.trunc((119 * Math.max(0, jetAmount)) / 100);
  void randID;

  // 2. Polygons (TMapPolygon = 3*28 + 3*12 + 1 = 121 bytes each)
  const polyCount = view.getInt32(off, true);
  off += 4;
  if (polyCount < 0 || polyCount > MAX_POLYS || off + polyCount * 121 > buffer.byteLength) {
    throw new Error('Corrupt or truncated polygon section in .PMS file.');
  }

  interface RawPoly {
    pts: Vec2[];
    normals: Vec2[];
    uvs: [Vec2, Vec2, Vec2];
    type: PolyType;
    fill: string;
    vertexColors: [string, string, string];
    bounciness?: number;
  }

  const rawPolys: RawPoly[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < polyCount; i++) {
    const pts: Vec2[] = [];
    const uvs: Vec2[] = [];
    const colors: number[] = [];

    for (let v = 0; v < 3; v++) {
      const vx = view.getFloat32(off, true);
      const vy = view.getFloat32(off + 4, true);
      const color = view.getUint32(off + 16, true);
      const tu = view.getFloat32(off + 20, true);
      const tv = view.getFloat32(off + 24, true);
      off += 28; // x, y, z, rhw, color, tu, tv
      pts.push({ x: vx, y: vy });
      uvs.push({ x: Number.isFinite(tu) ? tu : 0, y: Number.isFinite(tv) ? tv : 0 });
      colors.push(color);
      if (Number.isFinite(vx) && Number.isFinite(vy)) {
        if (vx < minX) minX = vx;
        if (vx > maxX) maxX = vx;
        if (vy < minY) minY = vy;
        if (vy > maxY) maxY = vy;
      }
    }

    // Perpendiculars (Perp[1..3], 3 * 12 = 36 bytes); PolyMap.pas:236 Bounciness[i] := Vec2Length(Perp[i][3])
    const normals: Vec2[] = [];
    let p3Len = 0;
    for (let e = 0; e < 3; e++) {
      const px = view.getFloat32(off + e * 12, true);
      const py = view.getFloat32(off + e * 12 + 4, true);
      const plen = Math.hypot(px, py);
      if (e === 2) p3Len = plen;
      if (Number.isFinite(px) && Number.isFinite(py) && plen > 1e-6) {
        normals.push({ x: px / plen, y: py / plen });
      } else {
        normals.push({ x: 0, y: -1 });
      }
    }
    off += 36;

    const polyTypeCode = view.getUint8(off);
    off += 1;

    const pType = mapPolyType(polyTypeCode);
    const fill = averageColor(colors[0], colors[1], colors[2]);

    rawPolys.push({
      pts,
      normals,
      uvs: [uvs[0], uvs[1], uvs[2]],
      type: pType,
      fill,
      vertexColors: [
        bgraToCss(colors[0]),
        bgraToCss(colors[1]),
        bgraToCss(colors[2]),
      ],
      bounciness: pType === 'bouncy' ? (Number.isFinite(p3Len) ? p3Len : 0) : undefined,
    });
  }

  // 3. Sectors (skip cleanly)
  let warning: string | undefined;
  const rawSpawns: { x: number; y: number; team: number }[] = [];
  const rawColliders: { x: number; y: number; r: number }[] = [];
  const rawScenery: MapSceneryItem[] = [];
  const rawWaypoints: MapWaypoint[] = [];

  let sectorDivision = 0;
  let numSectors = 0;
  try {
    if (off + 8 <= buffer.byteLength) {
      sectorDivision = view.getInt32(off, true);
      off += 4;
      numSectors = view.getInt32(off, true);
      off += 4;
      const totalSectors = (numSectors * 2 + 1) * (numSectors * 2 + 1);
      if (numSectors >= 0 && numSectors <= MAX_SECTOR && totalSectors <= 30000) {
        for (let s = 0; s < totalSectors; s++) {
          if (off + 2 > buffer.byteLength) break;
          const cnt = view.getUint16(off, true);
          if (cnt > MAX_POLYS) break;
          off += 2 + cnt * 2;
        }
      }
    }

    // 4. Props (TMapProp = 44 bytes each)
    interface RawProp {
      style: number;
      width: number;
      height: number;
      x: number;
      y: number;
      rotation: number;
      scaleX: number;
      scaleY: number;
      alpha: number;
      color: string;
      level: number;
    }
    const rawProps: RawProp[] = [];
    if (off + 4 <= buffer.byteLength) {
      const propCount = view.getInt32(off, true);
      off += 4;
      if (propCount >= 0 && propCount <= MAX_PROPS) {
        for (let p = 0; p < propCount; p++) {
          if (off + 44 > buffer.byteLength) break;
          const active = view.getUint8(off) !== 0;
          const style = view.getUint16(off + 2, true);
          const pWidth = view.getInt32(off + 4, true);
          const pHeight = view.getInt32(off + 8, true);
          const px = view.getFloat32(off + 12, true);
          const py = view.getFloat32(off + 16, true);
          const rot = view.getFloat32(off + 20, true);
          const sx = view.getFloat32(off + 24, true);
          const sy = view.getFloat32(off + 28, true);
          const alphaByte = view.getUint8(off + 32);
          const colVal = view.getUint32(off + 36, true);
          const level = view.getUint8(off + 40);
          off += 44;
          if (active && style >= 1 && level <= 2) {
            rawProps.push({
              style,
              width: pWidth,
              height: pHeight,
              x: px,
              y: py,
              rotation: rot,
              scaleX: Number.isFinite(sx) && sx !== 0 ? sx : 1,
              scaleY: Number.isFinite(sy) && sy !== 0 ? sy : 1,
              alpha: Math.max(0, Math.min(1, alphaByte / 255)),
              color: bgraToCss(colVal, 1),
              level,
            });
          }
        }
      }
    }

    // 5. Scenery filenames (TMapScenery = 55 bytes each: ShortString(50) + uint32 timestamp)
    const sceneryNames: string[] = [];
    if (off + 4 <= buffer.byteLength) {
      const sceneryCount = view.getInt32(off, true);
      off += 4;
      if (sceneryCount >= 0 && sceneryCount <= MAX_PROPS) {
        for (let sc = 0; sc < sceneryCount; sc++) {
          if (off + 55 > buffer.byteLength) break;
          const rec = readShortString(view, off, 50);
          sceneryNames.push(rec.value);
          off += 55;
        }
      }
    }

    for (const rp of rawProps) {
      const sName = sceneryNames[rp.style - 1];
      if (sName) {
        rawScenery.push({
          name: sName,
          x: rp.x,
          y: rp.y,
          width: rp.width,
          height: rp.height,
          scaleX: rp.scaleX,
          scaleY: rp.scaleY,
          rotation: rp.rotation,
          color: rp.color,
          alpha: rp.alpha,
          level: rp.level,
        });
      }
    }

    // 6. Colliders (16 bytes each: active:1, filler:3, x:4, y:4, radius:4)
    if (off + 4 <= buffer.byteLength) {
      const colliderCount = view.getInt32(off, true);
      off += 4;
      if (colliderCount >= 0 && colliderCount <= MAX_COLLIDERS) {
        for (let c = 0; c < colliderCount; c++) {
          if (off + 16 > buffer.byteLength) break;
          const active = view.getUint8(off) !== 0;
          const cx = view.getFloat32(off + 4, true);
          const cy = view.getFloat32(off + 8, true);
          const cr = view.getFloat32(off + 12, true);
          off += 16;
          if (active && cr > 0) {
            rawColliders.push({ x: cx, y: cy, r: cr });
          }
        }
      }
    }

    // 7. Spawnpoints (16 bytes each: active:1, filler:3, x:int32, y:int32, team:uint32)
    if (off + 4 <= buffer.byteLength) {
      const spawnCount = view.getInt32(off, true);
      off += 4;
      if (spawnCount >= 0 && spawnCount <= MAX_SPAWNPOINTS) {
        for (let sp = 0; sp < spawnCount; sp++) {
          if (off + 16 > buffer.byteLength) break;
          const active = view.getUint8(off) !== 0;
          const sx = view.getInt32(off + 4, true);
          const sy = view.getInt32(off + 8, true);
          const team = view.getUint32(off + 12, true);
          off += 16;
          if (active && Math.abs(sx) < 2000000 && Math.abs(sy) < 2000000) {
            rawSpawns.push({ x: sx, y: sy, team });
            if (sx < minX) minX = sx;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }
        }
      }
    }

    // 8. Waypoints (TMapWaypoint = 112 bytes each)
    if (off + 4 <= buffer.byteLength) {
      const wpCount = view.getInt32(off, true);
      off += 4;
      if (wpCount > 0 && wpCount <= MAX_WAYPOINTS && off + wpCount * 112 <= buffer.byteLength) {
        for (let w = 0; w < wpCount; w++) {
          const active = view.getUint8(off) !== 0;
          const id = view.getInt32(off + 4, true);
          const wx = view.getInt32(off + 8, true);
          const wy = view.getInt32(off + 12, true);
          const left = view.getUint8(off + 16) !== 0;
          const right = view.getUint8(off + 17) !== 0;
          const up = view.getUint8(off + 18) !== 0;
          const down = view.getUint8(off + 19) !== 0;
          const jet = view.getUint8(off + 20) !== 0;
          const pathNum = view.getUint8(off + 21);
          const action = view.getUint8(off + 22);
          const connCount = view.getInt32(off + 28, true);
          const connections: number[] = [];
          const safeConn = Math.max(0, Math.min(20, connCount));
          for (let c = 0; c < safeConn; c++) {
            const targetId = view.getInt32(off + 32 + c * 4, true);
            if (targetId > 0) connections.push(targetId);
          }
          off += 112;
          if (active && Number.isFinite(wx) && Number.isFinite(wy) && Math.abs(wx) < 2000000 && Math.abs(wy) < 2000000) {
            rawWaypoints.push({ id, x: wx, y: wy, left, right, up, down, jet, pathNum, action, connections });
          }
        }
      }
    }
  } catch {
    warning = 'Some trailing .PMS sections could not be read; geometry loaded.';
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    throw new Error('No valid geometry found in .PMS file.');
  }

  // Normalize map coordinates to positive canvas world space with comfortable margins
  const pad = 120;
  const shiftX = pad - minX;
  const shiftY = pad - minY;
  const width = Math.max(800, Math.ceil(maxX - minX + pad * 2));
  const height = Math.max(600, Math.ceil(maxY - minY + pad * 2));

  const polys: MapPoly[] = rawPolys.map((rp) => ({
    points: rp.pts.map((p) => ({ x: p.x + shiftX, y: p.y + shiftY })),
    normals: rp.normals,
    type: rp.type,
    fill: rp.fill,
    vertexColors: rp.vertexColors,
    uvs: rp.uvs,
    bounciness: rp.bounciness,
  }));

  const colliders = rawColliders.map((col) => ({
    x: col.x + shiftX,
    y: col.y + shiftY,
    r: col.r,
  }));

  // Map spawnpoints, flags, pickups, and stationary M2 guns
  const spawns: SpawnPoint[] = [];
  const pickups: PickupSpawn[] = [];
  const stationaryGuns: { x: number; y: number }[] = [];
  let alphaFlag: { x: number; y: number } | undefined;
  let bravoFlag: { x: number; y: number } | undefined;
  let yellowFlag: { x: number; y: number } | undefined;
  let ramboBow: { x: number; y: number } | undefined;

  for (const s of rawSpawns) {
    const x = s.x + shiftX;
    const y = s.y + shiftY;
    switch (s.team) {
      case 0:
        spawns.push({ x, y, team: 0 });
        break;
      case 1:
        spawns.push({ x, y, team: 1 });
        break;
      case 2:
        spawns.push({ x, y, team: 2 });
        break;
      case 3:
        spawns.push({ x, y, team: 3 });
        break;
      case 4:
        spawns.push({ x, y, team: 4 });
        break;
      case 5:
        if (!alphaFlag) alphaFlag = { x, y };
        break;
      case 6:
        if (!bravoFlag) bravoFlag = { x, y };
        break;
      case 7:
        pickups.push({ x, y, kind: 'grenades' });
        break;
      case 8:
        pickups.push({ x, y, kind: 'medkit' });
        break;
      case 9:
        pickups.push({ x, y, kind: 'clusters' });
        break;
      case 10:
        pickups.push({ x, y, kind: 'vest' });
        break;
      case 11:
        pickups.push({ x, y, kind: 'flamegod' });
        break;
      case 12:
        pickups.push({ x, y, kind: 'berserker' });
        break;
      case 13:
        pickups.push({ x, y, kind: 'predator' });
        break;
      case 14:
        yellowFlag = { x, y };
        break;
      case 15:
        ramboBow = { x, y };
        break;
      case 16:
        stationaryGuns.push({ x, y });
        break;
      default:
        break;
    }
  }

  const modes: GameMode[] = ['dm', 'pm', 'tm', 'rambo', 'htf'];
  if (alphaFlag && bravoFlag) {
    modes.push('ctf', 'inf');
  }

  const weather: MapDef['theme']['weather'] =
    weatherCode === 1 ? 'rain' : weatherCode === 2 ? 'sandstorm' : weatherCode === 3 ? 'snow' : 'none';

  const cleanTitle = mapNameRec.value || fileName.replace(/\.pms$/i, '') || 'Custom Map';
  const cleanFileStem = fileName.replace(/\.pms$/i, '');
  const id = `pms_${fileName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`;

  const skyTop = bgraToCss(bgColorTop, 1);
  const skyBottom = bgraToCss(bgColorBottom, 1);

  const map: MapDef = {
    id,
    name: cleanTitle,
    fileName: cleanFileStem,
    subtitle: `Imported .PMS (v${version}) · ${polyCount} polys`,
    modes,
    width,
    height,
    killY: height + 100,
    theme: {
      skyTop,
      skyBottom,
      weather,
    },
    polys,
    spawns,
    flagSpawns: {
      ...(alphaFlag ? { alpha: alphaFlag } : {}),
      ...(bravoFlag ? { bravo: bravoFlag } : {}),
      ...(ramboBow ? { rambo: ramboBow } : {}),
      ...(yellowFlag ? { center: yellowFlag } : {}),
    },
    stationaryGuns,
    colliders: colliders.length > 0 ? colliders : undefined,
    pickups,
    jetAmount: mapJetAmount,
    steps: stepsCode,
    ...(numSectors > 0 && sectorDivision > 0
      ? { sectorBound: numSectors * sectorDivision - 50, offsetX: shiftX, offsetY: shiftY }
      : {}),
    grenadePacks: grenades,
    medikits,
    textureName,
    scenery: rawScenery.length > 0 ? rawScenery.map((s) => ({ ...s, x: s.x + shiftX, y: s.y + shiftY })) : undefined,
    waypoints: rawWaypoints.length > 0 ? rawWaypoints.map((w) => ({ ...w, x: w.x + shiftX, y: w.y + shiftY })) : undefined,
    isCustom: true,
  };

  return {
    map,
    polygonCount: polyCount,
    spawnCount: spawns.length,
    stationaryGunCount: stationaryGuns.length,
    warning,
  };
}
