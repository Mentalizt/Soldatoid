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

export function raycastPolys(
  ax: number, ay: number,
  bx: number, by: number,
  polys: MapPoly[],
  forBullets: boolean,
  ownerTeam = 0,
  hasFlag = false
): SegmentHit | null {
  let closest: SegmentHit | null = null;
  let bestT = 1.0001;

  for (let p = 0; p < polys.length; p++) {
    const poly = polys[p];
    if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, hasFlag)) {
      continue;
    }

    const pts = poly.points;
    for (let i = 0; i < pts.length; i++) {
      const c = pts[i];
      const d = pts[(i + 1) % pts.length];
      const hit = segmentIntersect(ax, ay, bx, by, c.x, c.y, d.x, d.y);
      if (hit && hit.t < bestT) {
        bestT = hit.t;
        const ex = d.x - c.x;
        const ey = d.y - c.y;
        const len = Math.hypot(ex, ey) || 1;
        let nx = -ey / len;
        let ny = ex / len;
        // Make sure normal opposes incoming ray
        const rdx = bx - ax;
        const rdy = by - ay;
        if (nx * rdx + ny * rdy > 0) {
          nx = -nx;
          ny = -ny;
        }
        closest = { t: hit.t, x: hit.x, y: hit.y, nx, ny, poly };
      }
    }
  }

  return closest;
}

/**
 * Exact OpenSoldat PolyMap.pas:675-698 RayCast(Player=False, Flag=False, Bullet=False) poly filter.
 */
export function polyBlocksSight(poly: MapPoly): boolean {
  switch (poly.type) {
    case 'background':
    case 'backgroundWall':
    case 'backgroundTransition':
    case 'onlyBullets':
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
    default:
      return true;
  }
}

/**
 * Exact OpenSoldat PolyMap.pas:640-710 RayCast(a, b, dist, 1001, False, False, False) negated:
 * returns true if (ax, ay) has unobstructed sight to (bx, by) within maxDist.
 */
export function hasLineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  polys: MapPoly[],
  maxDist = 1001
): boolean {
  if (Math.hypot(bx - ax, by - ay) > maxDist) return false;
  for (let p = 0; p < polys.length; p++) {
    const poly = polys[p];
    if (!polyBlocksSight(poly)) continue;
    if (pointInPoly(ax, ay, poly.points)) return false;
    const pts = poly.points;
    for (let i = 0; i < pts.length; i++) {
      const c = pts[i];
      const d = pts[(i + 1) % pts.length];
      if (segmentIntersect(ax, ay, bx, by, c.x, c.y, d.x, d.y)) {
        return false;
      }
    }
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
  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    if (forBullets ? !polyBlocksBullet(poly, ownerTeam) : !polyBlocksPlayer(poly, ownerTeam, false)) continue;
    if (pointInPoly(x, y, poly.points)) return poly;
  }
  return null;
}

export function findGroundY(x: number, startY: number, polys: MapPoly[], maxDrop = 900): number {
  const hit = raycastPolys(x, startY, x, startY + maxDrop, polys, false);
  return hit ? hit.y : startY + maxDrop;
}
