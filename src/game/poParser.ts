import type { Vec2 } from './types';

export interface PoPoint3D {
  x: number;
  y: number;
  z: number;
}

export interface PoConstraint {
  a: number;
  b: number;
}

export interface PoObject {
  name: string;
  /** 1-based vertices matching OpenSoldat objects/*.po (P1..Pn). Index 0 is unused. */
  points: (PoPoint3D | undefined)[];
  pointCount: number;
  constraints: PoConstraint[];
}

/**
 * Parses an authentic OpenSoldat text .PO skeleton object file
 * (shared/Anims.pas LoadPOObject):
 *   P<index>
 *   <x>
 *   <y>
 *   <z>
 *   ...
 *   CONSTRAINTS
 *   P<a>
 *   P<b>
 *   ...
 *   ENDFILE
 */
export function parsePoFile(text: string, fileName: string): PoObject | null {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim());
  const points: (PoPoint3D | undefined)[] = [undefined];
  const constraints: PoConstraint[] = [];
  let pointCount = 0;
  let inConstraints = false;
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i++];
    if (!raw) continue;
    const upper = raw.toUpperCase();
    if (upper === 'ENDFILE') break;
    if (upper === 'CONSTRAINTS') {
      inConstraints = true;
      continue;
    }

    if (!inConstraints) {
      const m = /^P(\d+)$/i.exec(raw);
      if (!m) continue;
      const idx = parseInt(m[1], 10);
      const sx = lines[i++] ?? '';
      const sy = lines[i++] ?? '';
      const sz = lines[i++] ?? '';
      const x = parseFloat(sx.replace(',', '.'));
      const y = parseFloat(sy.replace(',', '.'));
      const z = parseFloat(sz.replace(',', '.'));
      if (
        Number.isInteger(idx) &&
        idx >= 1 &&
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        Number.isFinite(z)
      ) {
        points[idx] = { x, y, z };
        if (idx > pointCount) pointCount = idx;
      }
    } else {
      const ma = /^P(\d+)$/i.exec(raw);
      if (!ma) continue;
      let rawB = '';
      while (i < lines.length && !rawB) {
        rawB = lines[i++];
      }
      if (rawB.toUpperCase() === 'ENDFILE') break;
      const mb = /^P(\d+)$/i.exec(rawB);
      if (!mb) continue;
      const a = parseInt(ma[1], 10);
      const b = parseInt(mb[1], 10);
      if (Number.isInteger(a) && Number.isInteger(b) && a >= 1 && b >= 1) {
        constraints.push({ a, b });
      }
    }
  }

  if (pointCount === 0) return null;

  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const name = base.replace(/\.po$/i, '').toLowerCase();

  return {
    name,
    points,
    pointCount,
    constraints,
  };
}

/**
 * Exact OpenSoldat LoadPOObject projection (shared/Anims.pas):
 *   P.X = -X * Scale / 1.2
 *   P.Y = -Z * Scale
 */
export function scalePoPoints(po: PoObject, scale: number): (Vec2 | undefined)[] {
  const out: (Vec2 | undefined)[] = [undefined];
  for (let i = 1; i <= po.pointCount; i++) {
    const pt = po.points[i];
    if (pt) {
      out[i] = {
        x: (-pt.x * scale) / 1.2,
        y: -pt.z * scale,
      };
    }
  }
  return out;
}
