import type { MapPoly, Vec2 } from './types';

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function pointInPoly(px: number, py: number, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const yi = pts[i].y;
    const xj = pts[j].x;
    const yj = pts[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-10) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function closestPointOnSegment(
  px: number, py: number,
  ax: number, ay: number,
  bx: number, by: number
): { x: number; y: number; distSq: number; nx: number; ny: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = 0;
  if (lenSq > 1e-8) {
    t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  const dSq = dx * dx + dy * dy;
  const d = Math.sqrt(dSq);
  let nx = 0;
  let ny = -1;
  if (d > 1e-6) {
    nx = dx / d;
    ny = dy / d;
  } else {
    // Fallback outward edge normal
    const len = Math.sqrt(lenSq) || 1;
    nx = aby / len;
    ny = -abx / len;
  }
  return { x: cx, y: cy, distSq: dSq, nx, ny };
}

export interface CirclePolyHit {
  hit: boolean;
  nx: number;
  ny: number;
  depth: number;
  cx: number;
  cy: number;
  poly: MapPoly;
}

export function testCirclePoly(px: number, py: number, radius: number, poly: MapPoly): CirclePolyHit | null {
  const pts = poly.points;
  const inside = pointInPoly(px, py, pts);

  let minDSq = Infinity;
  let best = { x: px, y: py, nx: 0, ny: -1 };

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const res = closestPointOnSegment(px, py, a.x, a.y, b.x, b.y);
    if (res.distSq < minDSq) {
      minDSq = res.distSq;
      best = { x: res.x, y: res.y, nx: res.nx, ny: res.ny };
    }
  }

  const d = Math.sqrt(minDSq);
  if (inside) {
    // Point is inside polygon; push out opposite to closest edge vector
    return {
      hit: true,
      nx: -best.nx,
      ny: -best.ny,
      depth: radius + d,
      cx: best.x,
      cy: best.y,
      poly,
    };
  }

  if (d < radius) {
    return {
      hit: true,
      nx: best.nx,
      ny: best.ny,
      depth: radius - d,
      cx: best.x,
      cy: best.y,
      poly,
    };
  }

  return null;
}

export interface SegmentHit {
  t: number; // 0..1
  x: number;
  y: number;
  nx: number;
  ny: number;
  poly: MapPoly;
}

export function segmentIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number
): { t: number; u: number; x: number; y: number } | null {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-8) return null;

  const t = ((cx - ax) * sY - (cy - ay) * sX) / denom;
  const u = ((cx - ax) * rY - (cy - ay) * rX) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { t, u, x: ax + t * rX, y: ay + t * rY };
  }
  return null;
}

export function polyBlocksPlayer(poly: MapPoly, team = 0, hasFlag = false, bgInTransition = false): boolean {
  switch (poly.type) {
    case 'background':
    case 'backgroundTransition':
    case 'onlyBullets':
    case 'alphaBullets':
    case 'bravoBullets':
    case 'yellowBullets':
    case 'greenBullets':
      return false;
    case 'backgroundWall':
      return !bgInTransition;
    case 'alphaPlayers':
      return team === 1;
    case 'bravoPlayers':
      return team === 2;
    case 'yellowPlayers':
      return team === 3;
    case 'greenPlayers':
      return team === 4;
    case 'flaggerCollides':
      return hasFlag;
    case 'nonFlaggerCollides':
      return !hasFlag;
    case 'nonFlaggerCollides23':
      return false;
    default:
      return true;
  }
}

export function polyBlocksBullet(poly: MapPoly, ownerTeam = 0): boolean {
  switch (poly.type) {
    case 'background':
    case 'backgroundWall':
    case 'backgroundTransition':
    case 'onlyPlayers':
    case 'alphaPlayers':
    case 'bravoPlayers':
    case 'yellowPlayers':
    case 'greenPlayers':
    case 'flaggerCollides':
    case 'nonFlaggerCollides':
    case 'nonFlaggerCollides23':
      return false;
    case 'alphaBullets':
      return ownerTeam === 1;
    case 'bravoBullets':
      return ownerTeam === 2;
    case 'yellowBullets':
      return ownerTeam === 3;
    case 'greenBullets':
      return ownerTeam === 4;
    default:
      return true;
  }
}

/**
 * Exact OpenSoldat Sprites.pas:423-478 TeamCollides filter.
 */
export function teamCollides(poly: MapPoly, team = 0, isBullet = false): boolean {
  let result = true;
  if (isBullet) {
    if (poly.type === 'alphaBullets' || poly.type === 'alphaPlayers') {
      result = team === 1 && poly.type === 'alphaBullets';
    } else if (poly.type === 'bravoBullets' || poly.type === 'bravoPlayers') {
      result = team === 2 && poly.type === 'bravoBullets';
    } else if (poly.type === 'yellowBullets' || poly.type === 'yellowPlayers') {
      result = team === 3 && poly.type === 'yellowBullets';
    } else if (poly.type === 'greenBullets' || poly.type === 'greenPlayers') {
      result = team === 4 && poly.type === 'greenBullets';
    }
  } else {
    if (
      (poly.type === 'alphaBullets' && team === 1) ||
      ((poly.type === 'alphaBullets' || poly.type === 'alphaPlayers') && team !== 1)
    ) {
      result = false;
    } else if (
      (poly.type === 'bravoBullets' && team === 2) ||
      ((poly.type === 'bravoBullets' || poly.type === 'bravoPlayers') && team !== 2)
    ) {
      result = false;
    } else if (
      (poly.type === 'yellowBullets' && team === 3) ||
      ((poly.type === 'yellowBullets' || poly.type === 'yellowPlayers') && team !== 3)
    ) {
      result = false;
    } else if (
      (poly.type === 'greenBullets' && team === 4) ||
      ((poly.type === 'greenBullets' || poly.type === 'greenPlayers') && team !== 4)
    ) {
      result = false;
    }
  }
  if (poly.type === 'nonFlaggerCollides23') {
    result = false;
  }
  return result;
}

/**
 * Exact OpenSoldat Calc.pas:206 PointLineDistance (infinite line perpendicular distance).
 */
export function pointLineDistance(p1: Vec2, p2: Vec2, p3: Vec2): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const denom = Math.max(1e-12, dx * dx + dy * dy);
  const u = ((p3.x - p1.x) * dx + (p3.y - p1.y) * dy) / denom;
  const ix = p1.x + u * dx;
  const iy = p1.y + u * dy;
  return Math.hypot(ix - p3.x, iy - p3.y);
}

const POLY_NORMALS_CACHE = new WeakMap<MapPoly, Vec2[]>();

/**
 * Computes or returns cached unit inward edge perpendiculars for a convex polygon
 * (matching OpenSoldat PolyMap.pas Perp[i][1..3] sign convention: dot(Perp, P - V[k]) >= 0 inside).
 */
export function getPolyInNormals(poly: MapPoly): Vec2[] {
  const cached = POLY_NORMALS_CACHE.get(poly);
  if (cached) return cached;

  const pts = poly.points;
  const n = pts.length;
  if (n < 3) return [];

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += pts[i].x;
    cy += pts[i].y;
  }
  cx /= n;
  cy /= n;

  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    let nx = 0;
    let ny = 0;
    const raw = poly.normals?.[i];
    if (raw) {
      const rl = Math.hypot(raw.x, raw.y);
      if (rl > 1e-6) {
        nx = raw.x / rl;
        ny = raw.y / rl;
      }
    }
    if (nx === 0 && ny === 0) {
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const el = Math.hypot(ex, ey) || 1;
      nx = -ey / el;
      ny = ex / el;
    }
    // Ensure inward orientation toward polygon centroid
    if ((cx - a.x) * nx + (cy - a.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    out.push({ x: nx, y: ny });
  }

  POLY_NORMALS_CACHE.set(poly, out);
  return out;
}

/**
 * Exact OpenSoldat PolyMap.pas:617 PointInPolyEdges using inward edge normals.
 * Supports triangles (1:1 PMS) as well as general convex polygons (e.g. rects).
 */
export function pointInPolyEdges(x: number, y: number, poly: MapPoly): boolean {
  const pts = poly.points;
  if (pts.length < 3) return false;
  const normals = getPolyInNormals(poly);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const perp = normals[i];
    if ((x - p.x) * perp.x + (y - p.y) * perp.y < 0) {
      return false;
    }
  }
  return true;
}

/**
 * Exact OpenSoldat PolyMap.pas:503 ClosestPerpendicular.
 * Returns the inward unit normal (`perp`), orthogonal distance (`d`), and edge index (`edgeIdx`).
 */
export function closestPerpendicular(
  poly: MapPoly,
  pos: Vec2
): { perp: Vec2; d: number; edgeIdx: number; p1: Vec2; p2: Vec2 } {
  const pts = poly.points;
  const normals = getPolyInNormals(poly);
  if (pts.length < 3) {
    return { perp: { x: 0, y: 1 }, d: 0, edgeIdx: 0, p1: pos, p2: pos };
  }

  let bestEdge = 0;
  let bestD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = pointLineDistance(a, b, pos);
    if (d < bestD) {
      bestD = d;
      bestEdge = i;
    }
  }
  return {
    perp: normals[bestEdge],
    d: Number.isFinite(bestD) ? bestD : 0,
    edgeIdx: bestEdge,
    p1: pts[bestEdge],
    p2: pts[(bestEdge + 1) % pts.length],
  };
}

// =============================================================================
// Spatial Sector Grid Index (mirrors OpenSoldat PolyMap.pas Sectors grid)
// =============================================================================

const GRID_CELL_SIZE = 128;
const GRID_MAX_POLY_SPAN = 12; // Polys spanning >12 cells in X or Y go to `oversized`

export interface PolyBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface PolySpatialIndex {
  length: number;
  cellSize: number;
  minCx: number;
  minCy: number;
  cols: number;
  rows: number;
  cells: (number[] | null)[];
  oversized: number[];
  bounds: PolyBounds[];
  stamps: Uint32Array;
  stamp: number;
}

const POLY_INDEX_CACHE = new WeakMap<MapPoly[], PolySpatialIndex>();

function computePolyBounds(poly: MapPoly): PolyBounds {
  const pts = poly.points;
  if (pts.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  let minX = pts[0].x;
  let maxX = pts[0].x;
  let minY = pts[0].y;
  let maxY = pts[0].y;
  for (let i = 1; i < pts.length; i++) {
    const px = pts[i].x;
    const py = pts[i].y;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return { minX, minY, maxX, maxY };
}

function buildPolySpatialIndex(polys: MapPoly[]): PolySpatialIndex {
  const n = polys.length;
  const bounds: PolyBounds[] = new Array(n);
  let worldMinX = Infinity;
  let worldMinY = Infinity;
  let worldMaxX = -Infinity;
  let worldMaxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const b = computePolyBounds(polys[i]);
    bounds[i] = b;
    if (b.minX < worldMinX) worldMinX = b.minX;
    if (b.minY < worldMinY) worldMinY = b.minY;
    if (b.maxX > worldMaxX) worldMaxX = b.maxX;
    if (b.maxY > worldMaxY) worldMaxY = b.maxY;
  }

  if (!Number.isFinite(worldMinX)) {
    return {
      length: n,
      cellSize: GRID_CELL_SIZE,
      minCx: 0,
      minCy: 0,
      cols: 0,
      rows: 0,
      cells: [],
      oversized: [],
      bounds,
      stamps: new Uint32Array(n),
      stamp: 1,
    };
  }

  const invCell = 1 / GRID_CELL_SIZE;
  const minCx = Math.floor(worldMinX * invCell);
  const minCy = Math.floor(worldMinY * invCell);
  const maxCx = Math.floor(worldMaxX * invCell);
  const maxCy = Math.floor(worldMaxY * invCell);
  let cols = maxCx - minCx + 1;
  let rows = maxCy - minCy + 1;

  // Safety cap for degenerate maps spanning huge coordinate ranges
  let cellSize = GRID_CELL_SIZE;
  if (cols * rows > 16384) {
    const maxSpan = Math.max(worldMaxX - worldMinX, worldMaxY - worldMinY, 1);
    cellSize = Math.ceil(maxSpan / 64);
    const inv = 1 / cellSize;
    const adjMinCx = Math.floor(worldMinX * inv);
    const adjMinCy = Math.floor(worldMinY * inv);
    cols = Math.floor(worldMaxX * inv) - adjMinCx + 1;
    rows = Math.floor(worldMaxY * inv) - adjMinCy + 1;
    const cells: (number[] | null)[] = new Array(cols * rows).fill(null);
    const oversized: number[] = [];
    for (let i = 0; i < n; i++) {
      const b = bounds[i];
      if (polys[i].points.length < 3) continue;
      const x0 = Math.floor(b.minX * inv) - adjMinCx;
      const x1 = Math.floor(b.maxX * inv) - adjMinCx;
      const y0 = Math.floor(b.minY * inv) - adjMinCy;
      const y1 = Math.floor(b.maxY * inv) - adjMinCy;
      if (x1 - x0 > GRID_MAX_POLY_SPAN || y1 - y0 > GRID_MAX_POLY_SPAN) {
        oversized.push(i);
        continue;
      }
      for (let cy = y0; cy <= y1; cy++) {
        const rowOff = cy * cols;
        for (let cx = x0; cx <= x1; cx++) {
          const ci = rowOff + cx;
          let bucket = cells[ci];
          if (!bucket) {
            bucket = [];
            cells[ci] = bucket;
          }
          bucket.push(i);
        }
      }
    }
    return {
      length: n,
      cellSize,
      minCx: adjMinCx,
      minCy: adjMinCy,
      cols,
      rows,
      cells,
      oversized,
      bounds,
      stamps: new Uint32Array(n),
      stamp: 1,
    };
  }

  const cells: (number[] | null)[] = new Array(cols * rows).fill(null);
  const oversized: number[] = [];
  for (let i = 0; i < n; i++) {
    const b = bounds[i];
    if (polys[i].points.length < 3) continue;
    const x0 = Math.floor(b.minX * invCell) - minCx;
    const x1 = Math.floor(b.maxX * invCell) - minCx;
    const y0 = Math.floor(b.minY * invCell) - minCy;
    const y1 = Math.floor(b.maxY * invCell) - minCy;
    if (x1 - x0 > GRID_MAX_POLY_SPAN || y1 - y0 > GRID_MAX_POLY_SPAN) {
      oversized.push(i);
      continue;
    }
    for (let cy = y0; cy <= y1; cy++) {
      const rowOff = cy * cols;
      for (let cx = x0; cx <= x1; cx++) {
        const ci = rowOff + cx;
        let bucket = cells[ci];
        if (!bucket) {
          bucket = [];
          cells[ci] = bucket;
        }
        bucket.push(i);
      }
    }
  }

  return {
    length: n,
    cellSize,
    minCx,
    minCy,
    cols,
    rows,
    cells,
    oversized,
    bounds,
    stamps: new Uint32Array(n),
    stamp: 1,
  };
}

export function getPolySpatialIndex(polys: MapPoly[]): PolySpatialIndex | null {
  if (polys.length <= 16) return null;
  let idx = POLY_INDEX_CACHE.get(polys);
  if (!idx || idx.length !== polys.length) {
    idx = buildPolySpatialIndex(polys);
    POLY_INDEX_CACHE.set(polys, idx);
  }
  return idx;
}

function nextStamp(idx: PolySpatialIndex): number {
  idx.stamp = (idx.stamp + 1) >>> 0;
  if (idx.stamp === 0) {
    idx.stamps.fill(0);
    idx.stamp = 1;
  }
  return idx.stamp;
}

function sortSmallIntArray(out: number[]): void {
  const len = out.length;
  for (let i = 1; i < len; i++) {
    const key = out[i];
    let j = i - 1;
    while (j >= 0 && out[j] > key) {
      out[j + 1] = out[j];
      j--;
    }
    out[j + 1] = key;
  }
}

/**
 * Queries candidate polygon indices whose AABB may overlap [minX..maxX, minY..maxY].
 * Writes ascending-sorted unique polygon indices into `out` and returns `out.length`.
 */
export function queryPolyIndicesAABB(
  polys: MapPoly[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  out: number[]
): number {
  out.length = 0;
  const idx = getPolySpatialIndex(polys);
  if (!idx) {
    for (let i = 0; i < polys.length; i++) out.push(i);
    return out.length;
  }

  const stamp = nextStamp(idx);
  const stamps = idx.stamps;
  const bounds = idx.bounds;

  const over = idx.oversized;
  for (let i = 0; i < over.length; i++) {
    const pi = over[i];
    const b = bounds[pi];
    if (b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY) {
      stamps[pi] = stamp;
      out.push(pi);
    }
  }

  if (idx.cols > 0 && idx.rows > 0) {
    const inv = 1 / idx.cellSize;
    let x0 = Math.floor(minX * inv) - idx.minCx;
    let x1 = Math.floor(maxX * inv) - idx.minCx;
    let y0 = Math.floor(minY * inv) - idx.minCy;
    let y1 = Math.floor(maxY * inv) - idx.minCy;
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 >= idx.cols) x1 = idx.cols - 1;
    if (y1 >= idx.rows) y1 = idx.rows - 1;

    for (let cy = y0; cy <= y1; cy++) {
      const rowOff = cy * idx.cols;
      for (let cx = x0; cx <= x1; cx++) {
        const bucket = idx.cells[rowOff + cx];
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const pi = bucket[k];
          if (stamps[pi] === stamp) continue;
          const b = bounds[pi];
          if (b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY) {
            stamps[pi] = stamp;
            out.push(pi);
          }
        }
      }
    }
  }

  if (out.length > 1) sortSmallIntArray(out);
  return out.length;
}

/**
 * Allocation-free segment-segment intersection returning parametric t along (ax,ay)->(bx,by),
 * or -1 if no intersection.
 */
function segmentIntersectT(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): number {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (denom > -1e-8 && denom < 1e-8) return -1;
  const invDenom = 1 / denom;
  const acX = cx - ax;
  const acY = cy - ay;
  const t = (acX * sY - acY * sX) * invDenom;
  if (t < 0 || t > 1) return -1;
  const u = (acX * rY - acY * rX) * invDenom;
  if (u < 0 || u > 1) return -1;
  return t;
}

function testPolyRaycast(
  poly: MapPoly,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rdx: number,
  rdy: number,
  bestT: number,
  hitOut: SegmentHit
): number {
  const pts = poly.points;
  let curBest = bestT;
  const len = pts.length;
  for (let i = 0; i < len; i++) {
    const c = pts[i];
    const d = pts[i + 1 === len ? 0 : i + 1];
    const t = segmentIntersectT(ax, ay, bx, by, c.x, c.y, d.x, d.y);
    if (t >= 0 && t < curBest) {
      curBest = t;
      const ex = d.x - c.x;
      const ey = d.y - c.y;
      const elen = Math.hypot(ex, ey) || 1;
      let nx = -ey / elen;
      let ny = ex / elen;
      if (nx * rdx + ny * rdy > 0) {
        nx = -nx;
        ny = -ny;
      }
      hitOut.t = t;
      hitOut.x = ax + t * rdx;
      hitOut.y = ay + t * rdy;
      hitOut.nx = nx;
      hitOut.ny = ny;
      hitOut.poly = poly;
    }
  }
  return curBest;
}

export function raycastPolys(
  ax: number, ay: number,
  bx: number, by: number,
  polys: MapPoly[],
  forBullets: boolean,
  ownerTeam = 0,
  hasFlag = false
): SegmentHit | null {
  const rdx = bx - ax;
  const rdy = by - ay;
  const segMinX = ax < bx ? ax : bx;
  const segMaxX = ax > bx ? ax : bx;
  const segMinY = ay < by ? ay : by;
  const segMaxY = ay > by ? ay : by;

  let bestT = 1.0001;
  let hasHit = false;
  const hitOut: SegmentHit = { t: bestT, x: 0, y: 0, nx: 0, ny: 0, poly: polys[0] };

  const idx = getPolySpatialIndex(polys);
  if (!idx) {
    for (let p = 0; p < polys.length; p++) {
      const poly = polys[p];
      if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, hasFlag)) {
        continue;
      }
      const nextT = testPolyRaycast(poly, ax, ay, bx, by, rdx, rdy, bestT, hitOut);
      if (nextT < bestT) {
        bestT = nextT;
        hasHit = true;
      }
    }
    return hasHit ? hitOut : null;
  }

  const stamp = nextStamp(idx);
  const stamps = idx.stamps;
  const bounds = idx.bounds;

  // Test oversized polygons first so early-exit during DDA cannot miss them
  const over = idx.oversized;
  for (let i = 0; i < over.length; i++) {
    const pi = over[i];
    const b = bounds[pi];
    if (b.maxX < segMinX || b.minX > segMaxX || b.maxY < segMinY || b.minY > segMaxY) continue;
    const poly = polys[pi];
    if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, hasFlag)) continue;
    const nextT = testPolyRaycast(poly, ax, ay, bx, by, rdx, rdy, bestT, hitOut);
    if (nextT < bestT) {
      bestT = nextT;
      hasHit = true;
    }
  }

  if (idx.cols === 0 || idx.rows === 0) {
    return hasHit ? hitOut : null;
  }

  const cs = idx.cellSize;
  const inv = 1 / cs;
  const cols = idx.cols;
  const rows = idx.rows;
  const minCx = idx.minCx;
  const minCy = idx.minCy;

  let cx = Math.floor(ax * inv) - minCx;
  let cy = Math.floor(ay * inv) - minCy;
  const endCx = Math.floor(bx * inv) - minCx;
  const endCy = Math.floor(by * inv) - minCy;

  const stepX = rdx > 0 ? 1 : rdx < 0 ? -1 : 0;
  const stepY = rdy > 0 ? 1 : rdy < 0 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? Math.abs(cs / rdx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(cs / rdy) : Infinity;
  let tMaxX =
    stepX > 0
      ? ((cx + minCx + 1) * cs - ax) / rdx
      : stepX < 0
        ? ((cx + minCx) * cs - ax) / rdx
        : Infinity;
  let tMaxY =
    stepY > 0
      ? ((cy + minCy + 1) * cs - ay) / rdy
      : stepY < 0
        ? ((cy + minCy) * cs - ay) / rdy
        : Infinity;

  const maxSteps = Math.abs(endCx - cx) + Math.abs(endCy - cy) + 2;
  for (let s = 0; s < maxSteps; s++) {
    if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
      const bucket = idx.cells[cy * cols + cx];
      if (bucket) {
        for (let k = 0; k < bucket.length; k++) {
          const pi = bucket[k];
          if (stamps[pi] === stamp) continue;
          stamps[pi] = stamp;
          const b = bounds[pi];
          if (b.maxX < segMinX || b.minX > segMaxX || b.maxY < segMinY || b.minY > segMaxY) continue;
          const poly = polys[pi];
          if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, hasFlag)) {
            continue;
          }
          const nextT = testPolyRaycast(poly, ax, ay, bx, by, rdx, rdy, bestT, hitOut);
          if (nextT < bestT) {
            bestT = nextT;
            hasHit = true;
          }
        }
      }
    }

    const cellExitT = tMaxX < tMaxY ? tMaxX : tMaxY;
    if (hasHit && bestT <= cellExitT) break;
    if (cx === endCx && cy === endCy) break;
    if (cellExitT > 1.0001) break;

    if (tMaxX < tMaxY) {
      cx += stepX;
      tMaxX += tDeltaX;
    } else {
      cy += stepY;
      tMaxY += tDeltaY;
    }
  }

  return hasHit ? hitOut : null;
}

/**
 * Exact OpenSoldat PolyMap.pas:675-698 RayCast(Player=False, Flag=False, Bullet=False) poly filter.
 */
export function polyBlocksSight(poly: MapPoly, bulletBlocks = false): boolean {
  switch (poly.type) {
    case 'background':
    case 'backgroundWall':
    case 'backgroundTransition':
    case 'onlyPlayers':
    case 'alphaBullets':
    case 'alphaPlayers':
    case 'bravoBullets':
    case 'bravoPlayers':
    case 'yellowBullets':
    case 'yellowPlayers':
    case 'greenBullets':
    case 'greenPlayers':
    case 'flaggerCollides':
    case 'nonFlaggerCollides':
    case 'nonFlaggerCollides23':
      return false;
    case 'onlyBullets':
      return bulletBlocks;
    default:
      return true;
  }
}

function polyBlocksSegmentSight(
  poly: MapPoly,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  const pts = poly.points;
  const len = pts.length;
  for (let i = 0; i < len; i++) {
    const c = pts[i];
    const d = pts[i + 1 === len ? 0 : i + 1];
    if (segmentIntersectT(ax, ay, bx, by, c.x, c.y, d.x, d.y) >= 0) {
      return true;
    }
  }
  return false;
}

/**
 * Exact OpenSoldat PolyMap.pas:640-710 RayCast(a, b, dist, 1001, False, False, Bullet) negated:
 * returns true if (ax, ay) has unobstructed sight to (bx, by) within maxDist.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  polys: MapPoly[],
  maxDist = 1001,
  bulletBlocks = false
): boolean {
  const rdx = bx - ax;
  const rdy = by - ay;
  if (rdx * rdx + rdy * rdy > maxDist * maxDist) return false;

  const idx = getPolySpatialIndex(polys);
  if (!idx) {
    for (let p = 0; p < polys.length; p++) {
      const poly = polys[p];
      if (!polyBlocksSight(poly, bulletBlocks)) continue;
      if (pointInPoly(ax, ay, poly.points)) return false;
      if (polyBlocksSegmentSight(poly, ax, ay, bx, by)) return false;
    }
    return true;
  }

  const segMinX = ax < bx ? ax : bx;
  const segMaxX = ax > bx ? ax : bx;
  const segMinY = ay < by ? ay : by;
  const segMaxY = ay > by ? ay : by;
  const bounds = idx.bounds;

  // Check oversized polygons first
  const over = idx.oversized;
  for (let i = 0; i < over.length; i++) {
    const pi = over[i];
    const b = bounds[pi];
    if (b.maxX < segMinX || b.minX > segMaxX || b.maxY < segMinY || b.minY > segMaxY) continue;
    const poly = polys[pi];
    if (!polyBlocksSight(poly, bulletBlocks)) continue;
    if (ax >= b.minX && ax <= b.maxX && ay >= b.minY && ay <= b.maxY && pointInPoly(ax, ay, poly.points)) {
      return false;
    }
    if (polyBlocksSegmentSight(poly, ax, ay, bx, by)) return false;
  }

  if (idx.cols === 0 || idx.rows === 0) return true;

  const cs = idx.cellSize;
  const inv = 1 / cs;
  const cols = idx.cols;
  const rows = idx.rows;
  const minCx = idx.minCx;
  const minCy = idx.minCy;
  const stamp = nextStamp(idx);
  const stamps = idx.stamps;

  let cx = Math.floor(ax * inv) - minCx;
  let cy = Math.floor(ay * inv) - minCy;
  const endCx = Math.floor(bx * inv) - minCx;
  const endCy = Math.floor(by * inv) - minCy;

  // Check if start point (ax, ay) is inside any blocking poly in start cell
  if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
    const startBucket = idx.cells[cy * cols + cx];
    if (startBucket) {
      for (let k = 0; k < startBucket.length; k++) {
        const pi = startBucket[k];
        stamps[pi] = stamp;
        const b = bounds[pi];
        if (b.maxX < segMinX || b.minX > segMaxX || b.maxY < segMinY || b.minY > segMaxY) continue;
        const poly = polys[pi];
        if (!polyBlocksSight(poly, bulletBlocks)) continue;
        if (ax >= b.minX && ax <= b.maxX && ay >= b.minY && ay <= b.maxY && pointInPoly(ax, ay, poly.points)) {
          return false;
        }
        if (polyBlocksSegmentSight(poly, ax, ay, bx, by)) return false;
      }
    }
  }

  if (cx === endCx && cy === endCy) return true;

  const stepX = rdx > 0 ? 1 : rdx < 0 ? -1 : 0;
  const stepY = rdy > 0 ? 1 : rdy < 0 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? Math.abs(cs / rdx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(cs / rdy) : Infinity;
  let tMaxX =
    stepX > 0
      ? ((cx + minCx + 1) * cs - ax) / rdx
      : stepX < 0
        ? ((cx + minCx) * cs - ax) / rdx
        : Infinity;
  let tMaxY =
    stepY > 0
      ? ((cy + minCy + 1) * cs - ay) / rdy
      : stepY < 0
        ? ((cy + minCy) * cs - ay) / rdy
        : Infinity;

  const maxSteps = Math.abs(endCx - cx) + Math.abs(endCy - cy) + 2;
  for (let s = 0; s < maxSteps; s++) {
    const cellExitT = tMaxX < tMaxY ? tMaxX : tMaxY;
    if (cellExitT > 1.0001) break;
    if (tMaxX < tMaxY) {
      cx += stepX;
      tMaxX += tDeltaX;
    } else {
      cy += stepY;
      tMaxY += tDeltaY;
    }
    if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
      const bucket = idx.cells[cy * cols + cx];
      if (bucket) {
        for (let k = 0; k < bucket.length; k++) {
          const pi = bucket[k];
          if (stamps[pi] === stamp) continue;
          stamps[pi] = stamp;
          const b = bounds[pi];
          if (b.maxX < segMinX || b.minX > segMaxX || b.maxY < segMinY || b.minY > segMaxY) continue;
          const poly = polys[pi];
          if (!polyBlocksSight(poly, bulletBlocks)) continue;
          if (polyBlocksSegmentSight(poly, ax, ay, bx, by)) return false;
        }
      }
    }
    if (cx === endCx && cy === endCy) break;
  }

  return true;
}

export function segmentCircleHit(
  ax: number, ay: number,
  bx: number, by: number,
  cx: number, cy: number,
  r: number
): { hit: boolean; t: number; x: number; y: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-8) {
    t = clamp(((cx - ax) * dx + (cy - ay) * dy) / lenSq, 0, 1);
  }
  const hx = ax + dx * t;
  const hy = ay + dy * t;
  const dSq = (hx - cx) * (hx - cx) + (hy - cy) * (hy - cy);
  return { hit: dSq <= r * r, t, x: hx, y: hy };
}

export function isPointSolid(x: number, y: number, polys: MapPoly[], forBullets = true, ownerTeam = 0): MapPoly | null {
  const idx = getPolySpatialIndex(polys);
  if (!idx) {
    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, false)) continue;
      if (pointInPoly(x, y, poly.points)) return poly;
    }
    return null;
  }

  const bounds = idx.bounds;
  const over = idx.oversized;
  for (let i = 0; i < over.length; i++) {
    const pi = over[i];
    const b = bounds[pi];
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    const poly = polys[pi];
    if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, false)) continue;
    if (pointInPoly(x, y, poly.points)) return poly;
  }

  if (idx.cols > 0 && idx.rows > 0) {
    const inv = 1 / idx.cellSize;
    const cx = Math.floor(x * inv) - idx.minCx;
    const cy = Math.floor(y * inv) - idx.minCy;
    if (cx >= 0 && cx < idx.cols && cy >= 0 && cy < idx.rows) {
      const bucket = idx.cells[cy * idx.cols + cx];
      if (bucket) {
        for (let k = 0; k < bucket.length; k++) {
          const pi = bucket[k];
          const b = bounds[pi];
          if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
          const poly = polys[pi];
          if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, false)) continue;
          if (pointInPoly(x, y, poly.points)) return poly;
        }
      }
    }
  }
  return null;
}

export function findGroundY(x: number, startY: number, polys: MapPoly[], maxDrop = 900): number {
  const hit = raycastPolys(x, startY, x, startY + maxDrop, polys, false);
  return hit ? hit.y : startY + maxDrop;
}

/**
 * Downward-only ground lookup for CTF/INF/PM/HTF flag spawns starting strictly at the map spawn Y
 * (never above a ceiling/roof like y - 40). Includes nonFlaggerCollides23 to match OpenSoldat
 * Things.pas:1383-1387 and keeps onlyPlayers floors solid so maps like ctf_Scorpion do not drop
 * their home flag into the void at spawn.
 */
export function findFlagGroundY(x: number, startY: number, polys: MapPoly[], maxDrop = 900): number {
  const endY = startY + maxDrop;
  let bestT = Infinity;
  let bestY = startY;
  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    const t = poly.type;
    if (
      t === 'onlyBullets' ||
      t === 'background' ||
      t === 'backgroundWall' ||
      t === 'backgroundTransition' ||
      t === 'flaggerCollides' ||
      t === 'nonFlaggerCollides' ||
      t === 'alphaBullets' ||
      t === 'alphaPlayers' ||
      t === 'bravoBullets' ||
      t === 'bravoPlayers' ||
      t === 'yellowBullets' ||
      t === 'yellowPlayers' ||
      t === 'greenBullets' ||
      t === 'greenPlayers'
    ) {
      continue;
    }
    const pts = poly.points;
    for (let e = 0; e < pts.length; e++) {
      const a = pts[e];
      const b = pts[(e + 1) % pts.length];
      const minX = a.x < b.x ? a.x : b.x;
      const maxX = a.x > b.x ? a.x : b.x;
      if (x < minX || x > maxX) continue;
      const ex = b.x - a.x;
      if (Math.abs(ex) < 1e-6) continue;
      const u = (x - a.x) / ex;
      if (u < 0 || u > 1) continue;
      const hy = a.y + (b.y - a.y) * u;
      if (hy < startY || hy > endY) continue;
      const rayT = (hy - startY) / maxDrop;
      if (rayT < bestT) {
        bestT = rayT;
        bestY = hy;
      }
    }
  }
  return bestT < Infinity ? bestY : startY;
}

