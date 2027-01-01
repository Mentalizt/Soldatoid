import { getPoaAnimation, getPoObject } from './assetPack';
import { scalePoPoints } from './poParser';
import {
  BACKGROUND_NORMAL,
  BACKGROUND_POLY_NONE,
  BACKGROUND_POLY_UNKNOWN,
  BACKGROUND_TRANSITION,
  BOTS_DIFFICULTY,
  CROUCHMOVESURFACECOEFX,
  CROUCHMOVESURFACECOEFY,
  CROUCHRUNSPEED,
  FLAG_GRAVITY_MULT,
  FLAG_HOLDING_FORCEUP,
  FLAG_SCALE,
  FLAG_STAND_FORCEUP,
  FLAG_VDAMPING,
  FLYSPEED,
  GOSTEK_GRAVITY_MULT,
  GOSTEK_SCALE,
  GOSTEK_VDAMPING,
  GRAVITY,
  JETSPEED,
  JUMPDIRSPEED,
  JUMPSPEED,
  KIT_SCALE,
  MAX_VELOCITY,
  MINMOVEDELTA,
  PARA_GRAVITY_MULT,
  PARA_SCALE,
  PARA_SPEED,
  PARA_VDAMPING,
  PRONESPEED,
  ROLLSPEED,
  STAT_GRAVITY_MULT,
  STAT_SCALE,
  STAT_VDAMPING,
  RUNSPEED,
  RUNSPEEDUP,
  SLIDELIMIT,
  SPRITE_COL_RADIUS,
  SPRITE_DAMPING,
  SPRITE_VERTICES_RADIUS,
  STANDSURFACECOEFX,
  STANDSURFACECOEFY,
  SURFACECOEFX,
  SURFACECOEFY,
  WEAPON_DEAD_VEL_1,
  WEAPON_DEAD_VEL_2,
  WEAPON_THROWN_VEL_1,
  WEAPON_THROWN_VEL_2,
} from './constants';
import {
  closestPerpendicular,
  dist,
  getPolyInNormals,
  pointInPoly,
  pointInPolyEdges,
  pointLineDistance,
  polyBlocksBullet,
  polyBlocksPlayer,
  queryPolyIndicesAABB,
  teamCollides,
} from './geometry';

const POLY_CAND_SCRATCH: number[] = [];
const BG_CAND_SCRATCH: number[] = [];
import type {
  MapPoly,
  ParticleSystemState,
  PolyType,
  TeamId,
  Vec2,
  WeaponId,
} from './types';

// Exact OpenSoldat Anims.pas IDs (0..43)
export const ANIM_ID = {
  STAND: 0,
  RUN: 1,
  RUN_BACK: 2,
  JUMP: 3,
  JUMP_SIDE: 4,
  FALL: 5,
  CROUCH: 6,
  CROUCH_RUN: 7,
  RELOAD: 8,
  THROW: 9,
  RECOIL: 10,
  SMALL_RECOIL: 11,
  SHOTGUN: 12,
  CLIP_OUT: 13,
  CLIP_IN: 14,
  SLIDE_BACK: 15,
  CHANGE: 16,
  THROW_WEAPON: 17,
  WEAPON_NONE: 18,
  PUNCH: 19,
  RELOAD_BOW: 20,
  BARRET: 21,
  ROLL: 22,
  ROLL_BACK: 23,
  CROUCH_RUN_BACK: 24,
  CIGAR: 25,
  MATCH: 26,
  SMOKE: 27,
  WIPE: 28,
  GROIN: 29,
  PISS: 30,
  MERCY: 31,
  MERCY2: 32,
  TAKE_OFF: 33,
  PRONE: 34,
  VICTORY: 35,
  AIM: 36,
  HANDS_UP_AIM: 37,
  PRONE_MOVE: 38,
  GET_UP: 39,
  AIM_RECOIL: 40,
  HANDS_UP_RECOIL: 41,
  MELEE: 42,
  OWN: 43,
} as const;

export interface AnimMeta {
  id: number;
  poaName: string;
  speed: number;
  loop: boolean;
  numFrames: number;
}

// Exact Speed, Loop flags from shared/Anims.pas and exact frame counts from opensoldat/base shared/anims/*.poa
export const ANIM_META: Record<number, AnimMeta> = {
  [ANIM_ID.STAND]: { id: ANIM_ID.STAND, poaName: 'stoi', speed: 3, loop: true, numFrames: 17 },
  [ANIM_ID.RUN]: { id: ANIM_ID.RUN, poaName: 'biega', speed: 1, loop: true, numFrames: 38 },
  [ANIM_ID.RUN_BACK]: { id: ANIM_ID.RUN_BACK, poaName: 'biegatyl', speed: 1, loop: true, numFrames: 33 },
  [ANIM_ID.JUMP]: { id: ANIM_ID.JUMP, poaName: 'skok', speed: 1, loop: false, numFrames: 37 },
  [ANIM_ID.JUMP_SIDE]: { id: ANIM_ID.JUMP_SIDE, poaName: 'skokwbok', speed: 1, loop: false, numFrames: 34 },
  [ANIM_ID.FALL]: { id: ANIM_ID.FALL, poaName: 'spada', speed: 1, loop: false, numFrames: 7 },
  [ANIM_ID.CROUCH]: { id: ANIM_ID.CROUCH, poaName: 'kuca', speed: 1, loop: false, numFrames: 15 },
  [ANIM_ID.CROUCH_RUN]: { id: ANIM_ID.CROUCH_RUN, poaName: 'kucaidzie', speed: 2, loop: true, numFrames: 28 },
  [ANIM_ID.RELOAD]: { id: ANIM_ID.RELOAD, poaName: 'laduje', speed: 2, loop: false, numFrames: 14 },
  [ANIM_ID.THROW]: { id: ANIM_ID.THROW, poaName: 'rzuca', speed: 1, loop: false, numFrames: 40 },
  [ANIM_ID.RECOIL]: { id: ANIM_ID.RECOIL, poaName: 'odrzut', speed: 1, loop: false, numFrames: 21 },
  [ANIM_ID.SMALL_RECOIL]: { id: ANIM_ID.SMALL_RECOIL, poaName: 'odrzut2', speed: 1, loop: false, numFrames: 7 },
  [ANIM_ID.SHOTGUN]: { id: ANIM_ID.SHOTGUN, poaName: 'shotgun', speed: 1, loop: false, numFrames: 25 },
  [ANIM_ID.CLIP_OUT]: { id: ANIM_ID.CLIP_OUT, poaName: 'clipout', speed: 3, loop: false, numFrames: 35 },
  [ANIM_ID.CLIP_IN]: { id: ANIM_ID.CLIP_IN, poaName: 'clipin', speed: 3, loop: false, numFrames: 23 },
  [ANIM_ID.SLIDE_BACK]: { id: ANIM_ID.SLIDE_BACK, poaName: 'slideback', speed: 2, loop: true, numFrames: 24 },
  [ANIM_ID.CHANGE]: { id: ANIM_ID.CHANGE, poaName: 'change', speed: 1, loop: false, numFrames: 40 },
  [ANIM_ID.THROW_WEAPON]: { id: ANIM_ID.THROW_WEAPON, poaName: 'wyrzuca', speed: 1, loop: false, numFrames: 26 },
  [ANIM_ID.WEAPON_NONE]: { id: ANIM_ID.WEAPON_NONE, poaName: 'bezbroni', speed: 3, loop: false, numFrames: 11 },
  [ANIM_ID.PUNCH]: { id: ANIM_ID.PUNCH, poaName: 'bije', speed: 1, loop: false, numFrames: 18 },
  [ANIM_ID.RELOAD_BOW]: { id: ANIM_ID.RELOAD_BOW, poaName: 'strzala', speed: 1, loop: false, numFrames: 31 },
  [ANIM_ID.BARRET]: { id: ANIM_ID.BARRET, poaName: 'barret', speed: 9, loop: false, numFrames: 29 },
  [ANIM_ID.ROLL]: { id: ANIM_ID.ROLL, poaName: 'skokdolobrot', speed: 1, loop: false, numFrames: 34 },
  [ANIM_ID.ROLL_BACK]: { id: ANIM_ID.ROLL_BACK, poaName: 'skokdolobrottyl', speed: 1, loop: false, numFrames: 32 },
  [ANIM_ID.CROUCH_RUN_BACK]: { id: ANIM_ID.CROUCH_RUN_BACK, poaName: 'kucaidzietyl', speed: 2, loop: true, numFrames: 28 },
  [ANIM_ID.CIGAR]: { id: ANIM_ID.CIGAR, poaName: 'cigar', speed: 3, loop: false, numFrames: 39 },
  [ANIM_ID.MATCH]: { id: ANIM_ID.MATCH, poaName: 'match', speed: 3, loop: false, numFrames: 30 },
  [ANIM_ID.SMOKE]: { id: ANIM_ID.SMOKE, poaName: 'smoke', speed: 4, loop: false, numFrames: 39 },
  [ANIM_ID.WIPE]: { id: ANIM_ID.WIPE, poaName: 'wipe', speed: 4, loop: false, numFrames: 37 },
  [ANIM_ID.GROIN]: { id: ANIM_ID.GROIN, poaName: 'krocze', speed: 2, loop: false, numFrames: 26 },
  [ANIM_ID.PISS]: { id: ANIM_ID.PISS, poaName: 'szcza', speed: 8, loop: false, numFrames: 37 },
  [ANIM_ID.MERCY]: { id: ANIM_ID.MERCY, poaName: 'samo', speed: 3, loop: false, numFrames: 29 },
  [ANIM_ID.MERCY2]: { id: ANIM_ID.MERCY2, poaName: 'samo2', speed: 3, loop: false, numFrames: 22 },
  [ANIM_ID.TAKE_OFF]: { id: ANIM_ID.TAKE_OFF, poaName: 'takeoff', speed: 2, loop: false, numFrames: 33 },
  [ANIM_ID.PRONE]: { id: ANIM_ID.PRONE, poaName: 'lezy', speed: 1, loop: false, numFrames: 27 },
  [ANIM_ID.VICTORY]: { id: ANIM_ID.VICTORY, poaName: 'cieszy', speed: 3, loop: false, numFrames: 36 },
  [ANIM_ID.AIM]: { id: ANIM_ID.AIM, poaName: 'celuje', speed: 2, loop: false, numFrames: 7 },
  [ANIM_ID.HANDS_UP_AIM]: { id: ANIM_ID.HANDS_UP_AIM, poaName: 'gora', speed: 2, loop: false, numFrames: 11 },
  [ANIM_ID.PRONE_MOVE]: { id: ANIM_ID.PRONE_MOVE, poaName: 'lezyidzie', speed: 2, loop: true, numFrames: 28 },
  [ANIM_ID.GET_UP]: { id: ANIM_ID.GET_UP, poaName: 'wstaje', speed: 1, loop: false, numFrames: 25 },
  [ANIM_ID.AIM_RECOIL]: { id: ANIM_ID.AIM_RECOIL, poaName: 'celujeodrzut', speed: 1, loop: false, numFrames: 6 },
  [ANIM_ID.HANDS_UP_RECOIL]: { id: ANIM_ID.HANDS_UP_RECOIL, poaName: 'goraodrzut', speed: 1, loop: false, numFrames: 11 },
  [ANIM_ID.MELEE]: { id: ANIM_ID.MELEE, poaName: 'kolba', speed: 1, loop: false, numFrames: 21 },
  [ANIM_ID.OWN]: { id: ANIM_ID.OWN, poaName: 'rucha', speed: 3, loop: false, numFrames: 26 },
};

export interface AnimCursor {
  id: number;
  currFrame: number;
  count: number;
  speed?: number;
}

export function getAnimNumFrames(animId: number): number {
  const meta = ANIM_META[animId] ?? ANIM_META[ANIM_ID.STAND];
  const poa = getPoaAnimation(meta.poaName);
  if (poa && poa.frames.length > 0) return poa.frames.length;
  return meta.numFrames;
}

/**
 * Exact OpenSoldat Anims.pas:57-73 TAnimation.DoAnimation.
 */
export function stepAnimation(anim: AnimCursor): void {
  const meta = ANIM_META[anim.id] ?? ANIM_META[ANIM_ID.STAND];
  const numFrames = getAnimNumFrames(anim.id);
  const speed = anim.speed ?? meta.speed;
  anim.count++;
  if (anim.count >= speed) {
    anim.count = 0;
    anim.currFrame++;
    if (anim.currFrame > numFrames) {
      anim.currFrame = meta.loop ? 1 : numFrames;
    }
  }
}

export function applyAnimation(anim: AnimCursor, nextId: number, frame: number): void {
  if (anim.id === nextId && frame === 1) return;
  anim.id = nextId;
  anim.currFrame = Math.max(1, Math.min(getAnimNumFrames(nextId), frame));
  anim.count = 0;
  delete anim.speed;
}

// =============================================================================
// Exact OpenSoldat Parts.pas ParticleSystem (1-based indices matching Pascal)
// =============================================================================

export function createParticleSystem(
  count: number,
  gravityMultiplier: number,
  eDamping: number,
  vDamping: number,
  timeStep = 1
): ParticleSystemState {
  const len = count + 1; // index 0 unused so Pascal 1..count maps 1:1
  const active = new Array<boolean>(len).fill(false);
  const pos: Vec2[] = Array.from({ length: len }, () => ({ x: 0, y: 0 }));
  const oldPos: Vec2[] = Array.from({ length: len }, () => ({ x: 0, y: 0 }));
  const velocity: Vec2[] = Array.from({ length: len }, () => ({ x: 0, y: 0 }));
  const forces: Vec2[] = Array.from({ length: len }, () => ({ x: 0, y: 0 }));
  const oneOverMass = new Array<number>(len).fill(1);
  for (let i = 1; i <= count; i++) active[i] = true;
  return {
    count,
    active,
    pos,
    oldPos,
    velocity,
    forces,
    oneOverMass,
    constraints: [],
    timeStep,
    gravityMultiplier,
    eDamping,
    vDamping,
  };
}

export function cloneParticleSystem(src: ParticleSystemState): ParticleSystemState {
  const cloned: ParticleSystemState = {
    count: src.count,
    active: [...src.active],
    pos: src.pos.map((p) => ({ x: p.x, y: p.y })),
    oldPos: src.oldPos.map((p) => ({ x: p.x, y: p.y })),
    velocity: src.velocity.map((v) => ({ x: v.x, y: v.y })),
    forces: src.forces.map((f) => ({ x: f.x, y: f.y })),
    oneOverMass: [...src.oneOverMass],
    constraints: src.constraints.map((c) => ({ ...c })),
    timeStep: src.timeStep,
    gravityMultiplier: src.gravityMultiplier,
    eDamping: src.eDamping,
    vDamping: src.vDamping,
  };
  const origin = LAST_GOSTEK_ORIGIN.get(src);
  if (origin) LAST_GOSTEK_ORIGIN.set(cloned, { ...origin });
  return cloned;
}

export function makeConstraint(ps: ParticleSystemState, partA: number, partB: number, restLength?: number): void {
  const len = restLength ?? Math.hypot(ps.pos[partB].x - ps.pos[partA].x, ps.pos[partB].y - ps.pos[partA].y);
  ps.constraints.push({
    active: true,
    partA,
    partB,
    restLength: Math.max(0.01, len),
  });
}

/**
 * Exact Parts.pas:118-136 Euler integration step for one particle.
 */
export function doEulerStepFor(ps: ParticleSystemState, i: number): void {
  if (!ps.active[i]) return;
  const tempX = ps.pos[i].x;
  const tempY = ps.pos[i].y;
  ps.forces[i].y += ps.gravityMultiplier * GRAVITY;

  const ts2 = ps.timeStep * ps.timeStep;
  const oom = ps.oneOverMass[i];
  const sx = ps.forces[i].x * oom * ts2;
  const sy = ps.forces[i].y * oom * ts2;

  ps.velocity[i].x += sx;
  ps.velocity[i].y += sy;
  ps.pos[i].x += ps.velocity[i].x;
  ps.pos[i].y += ps.velocity[i].y;

  ps.velocity[i].x *= ps.eDamping;
  ps.velocity[i].y *= ps.eDamping;

  ps.oldPos[i].x = tempX;
  ps.oldPos[i].y = tempY;
  ps.forces[i].x = 0;
  ps.forces[i].y = 0;
}

/**
 * Exact Parts.pas:151-178 Verlet integration step for one particle.
 */
export function doVerletStepFor(ps: ParticleSystemState, i: number): void {
  if (!ps.active[i]) return;
  const tempX = ps.pos[i].x;
  const tempY = ps.pos[i].y;
  ps.forces[i].y += ps.gravityMultiplier * GRAVITY;

  const ts2 = ps.timeStep * ps.timeStep;
  const oom = ps.oneOverMass[i];
  const vd = ps.vDamping;
  ps.pos[i].x = ps.pos[i].x * (1 + vd) - ps.oldPos[i].x * vd + ps.forces[i].x * oom * ts2;
  ps.pos[i].y = ps.pos[i].y * (1 + vd) - ps.oldPos[i].y * vd + ps.forces[i].y * oom * ts2;

  ps.oldPos[i].x = tempX;
  ps.oldPos[i].y = tempY;
  ps.forces[i].x = 0;
  ps.forces[i].y = 0;
}

/**
 * Exact Parts.pas:180-200 SatisfyConstraintFor.
 */
export function satisfyConstraintFor(ps: ParticleSystemState, cIdx: number): void {
  const c = ps.constraints[cIdx];
  if (!c || !c.active) return;
  const pa = ps.pos[c.partA];
  const pb = ps.pos[c.partB];
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const diff = (d - c.restLength) / d;
  if (ps.oneOverMass[c.partA] > 0) {
    pa.x += 0.5 * diff * dx;
    pa.y += 0.5 * diff * dy;
  }
  if (ps.oneOverMass[c.partB] > 0) {
    pb.x -= 0.5 * diff * dx;
    pb.y -= 0.5 * diff * dy;
  }
}

export function doVerletStep(ps: ParticleSystemState): void {
  for (let i = 1; i <= ps.count; i++) {
    if (ps.active[i]) doVerletStepFor(ps, i);
  }
  for (let i = 0; i < ps.constraints.length; i++) {
    satisfyConstraintFor(ps, i);
  }
}

const LAST_GOSTEK_ORIGIN = new WeakMap<ParticleSystemState, { x: number; y: number }>();

export function moveSkeleton(ps: ParticleSystemState, x: number, y: number, fromZero: boolean): void {
  for (let i = 1; i <= ps.count; i++) {
    if (!ps.active[i]) continue;
    if (fromZero) {
      ps.pos[i].x = x;
      ps.pos[i].y = y;
    } else {
      ps.pos[i].x += x;
      ps.pos[i].y += y;
    }
    ps.oldPos[i].x = ps.pos[i].x;
    ps.oldPos[i].y = ps.pos[i].y;
  }
  const prevOrigin = LAST_GOSTEK_ORIGIN.get(ps);
  if (prevOrigin) {
    LAST_GOSTEK_ORIGIN.set(ps, fromZero ? { x, y } : { x: prevOrigin.x + x, y: prevOrigin.y + y });
  }
}

// =============================================================================
// OpenSoldat Object Skeletons (Anims.pas:387-423, Sprites.pas:359-363, Things.pas)
// =============================================================================

export function createGostekSkeleton(x: number, y: number, facing: 1 | -1 = 1): ParticleSystemState {
  const customPo = getPoObject('gostek');
  const scaledPo = customPo && customPo.pointCount >= 24 ? scalePoPoints(customPo, 3) : null;
  const ps = createParticleSystem(24, GOSTEK_GRAVITY_MULT, 0.99, GOSTEK_VDAMPING, 1);
  // Inactive constraint padded at index 0 so Pascal constraint indices 1..30 match 1:1
  ps.constraints.push({ active: false, partA: 1, partB: 1, restLength: 1 });
  for (let i = 1; i <= 24; i++) {
    const pt = scaledPo?.[i];
    ps.pos[i] = pt ? { x: x + facing * pt.x, y: y + pt.y } : { x, y };
    ps.oldPos[i] = { x: ps.pos[i].x, y: ps.pos[i].y };
  }
  // Sprites.pas:551,554 writes Pos[25] inside the fixed particle array
  ps.pos[25] = { ...ps.pos[5] };
  ps.oldPos[25] = { ...ps.oldPos[5] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 24 && c.b >= 1 && c.b <= 24) {
        const da = scaledPo[c.a];
        const db = scaledPo[c.b];
        if (da && db) {
          makeConstraint(ps, c.a, c.b, Math.hypot(db.x - da.x, db.y - da.y));
        }
      }
    }
  }
  LAST_GOSTEK_ORIGIN.set(ps, { x, y });
  return ps;
}

export function createFlagSkeleton(x: number, y: number, team: TeamId): ParticleSystemState {
  const customPo = getPoObject('flag');
  const scaledPo = customPo && customPo.pointCount >= 4 ? scalePoPoints(customPo, FLAG_SCALE) : null;
  const ps = createParticleSystem(4, FLAG_GRAVITY_MULT, 0.99, FLAG_VDAMPING, 1);
  // Exact LoadPOObject('objects/flag.po', 4.0): P.X = -X * 4 / 1.2, P.Y = -Z * 4
  ps.pos[1] = scaledPo?.[1] ? { ...scaledPo[1] } : { x: 0, y: 3 * FLAG_SCALE };
  ps.pos[2] = scaledPo?.[2] ? { ...scaledPo[2] } : { x: 0, y: -3 * FLAG_SCALE };
  ps.pos[3] = scaledPo?.[3] ? { ...scaledPo[3] } : { x: (-3 * FLAG_SCALE) / 1.2, y: -3 * FLAG_SCALE };
  ps.pos[4] = scaledPo?.[4] ? { ...scaledPo[4] } : { x: (-3 * FLAG_SCALE) / 1.2, y: 0 };
  if (team === 1) {
    // Things.pas:196-201: Alpha and Bravo flags face each other
    ps.pos[3].x = 12;
    ps.pos[4].x = 12;
  }
  for (let i = 1; i <= 4; i++) ps.oldPos[i] = { ...ps.pos[i] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 4 && c.b >= 1 && c.b <= 4) makeConstraint(ps, c.a, c.b);
    }
  } else {
    makeConstraint(ps, 1, 2);
    makeConstraint(ps, 2, 3);
    makeConstraint(ps, 3, 4);
    makeConstraint(ps, 4, 1);
  }
  moveSkeleton(ps, x, y, false);
  return ps;
}

export function createBoxSkeleton(
  x: number,
  y: number,
  kind: 'medkit' | 'grenades' | 'clusters' | 'vest' | 'berserker' | 'predator' | 'flamegod'
): ParticleSystemState {
  // Exact Things.pas:395-470 & opensoldat/base shared/objects/kit.po scaled by KIT_SCALE (2.15)
  // kit.po: P1(0,0,0), P2(5,0,0), P3(5,0,4), P4(0,0,4); constraints (4,3),(3,2),(2,1),(1,4),(4,2),(3,1)
  const customPo = getPoObject('kit');
  const scaledPo = customPo && customPo.pointCount >= 4 ? scalePoPoints(customPo, KIT_SCALE) : null;
  const grav =
    kind === 'medkit' ? 1.05 : kind === 'grenades' || kind === 'clusters' ? 1.07 : 1.17;
  const ps = createParticleSystem(4, grav, 0.99, 0.989, 1);
  const w = (-5 * KIT_SCALE) / 1.2;
  const h = -4 * KIT_SCALE;
  ps.pos[1] = scaledPo?.[1] ? { ...scaledPo[1] } : { x: 0, y: 0 };
  ps.pos[2] = scaledPo?.[2] ? { ...scaledPo[2] } : { x: w, y: 0 };
  ps.pos[3] = scaledPo?.[3] ? { ...scaledPo[3] } : { x: w, y: h };
  ps.pos[4] = scaledPo?.[4] ? { ...scaledPo[4] } : { x: 0, y: h };
  for (let i = 1; i <= 4; i++) ps.oldPos[i] = { ...ps.pos[i] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 4 && c.b >= 1 && c.b <= 4) makeConstraint(ps, c.a, c.b);
    }
  } else {
    makeConstraint(ps, 4, 3);
    makeConstraint(ps, 3, 2);
    makeConstraint(ps, 2, 1);
    makeConstraint(ps, 1, 4);
    makeConstraint(ps, 4, 2);
    makeConstraint(ps, 3, 1);
  }
  moveSkeleton(ps, x, y, false);
  return ps;
}

/**
 * Exact Anims.pas:407 & Things.pas:476-485 ParaSkeleton loaded from objects/para.po (Scale=5.0).
 * para.po: P1(0,0,5), P2(6,0,5), P3(-6,0,5), P4(0,0,0)
 * constraints: (3,4),(4,2),(2,1),(3,1),(3,2),(1,4)
 */
export function createParachuteSkeleton(x: number, y: number): ParticleSystemState {
  const customPo = getPoObject('para');
  const scaledPo = customPo && customPo.pointCount >= 4 ? scalePoPoints(customPo, PARA_SCALE) : null;
  const ps = createParticleSystem(4, PARA_GRAVITY_MULT, 0.99, PARA_VDAMPING, 1);
  ps.pos[1] = scaledPo?.[1] ? { ...scaledPo[1] } : { x: 0, y: -5 * PARA_SCALE };
  ps.pos[2] = scaledPo?.[2] ? { ...scaledPo[2] } : { x: (-6 * PARA_SCALE) / 1.2, y: -5 * PARA_SCALE };
  ps.pos[3] = scaledPo?.[3] ? { ...scaledPo[3] } : { x: (6 * PARA_SCALE) / 1.2, y: -5 * PARA_SCALE };
  ps.pos[4] = scaledPo?.[4] ? { ...scaledPo[4] } : { x: 0, y: 0 };
  for (let i = 1; i <= 4; i++) ps.oldPos[i] = { ...ps.pos[i] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 4 && c.b >= 1 && c.b <= 4) makeConstraint(ps, c.a, c.b);
    }
  } else {
    makeConstraint(ps, 3, 4);
    makeConstraint(ps, 4, 2);
    makeConstraint(ps, 2, 1);
    makeConstraint(ps, 3, 1);
    makeConstraint(ps, 3, 2);
    makeConstraint(ps, 1, 4);
  }
  moveSkeleton(ps, x, y, false);
  return ps;
}

/**
 * Exact Things.pas:1020-1035 parachute Verlet update attached to player head (Skeleton.Pos[12]).
 */
export function stepParachuteSkeleton(
  skeleton: ParticleSystemState,
  headPos: Vec2,
  ownerVy: number
): void {
  skeleton.pos[4].x = headPos.x;
  skeleton.pos[4].y = headPos.y;
  skeleton.forces[1].y += -ownerVy;
  doVerletStep(skeleton);
  skeleton.pos[4].x = headPos.x;
  skeleton.pos[4].y = headPos.y;
  if (skeleton.pos[3].x < skeleton.pos[4].x) {
    const tmp = { ...skeleton.pos[4] };
    skeleton.pos[4] = { ...skeleton.pos[3] };
    skeleton.oldPos[4] = { ...skeleton.pos[3] };
    skeleton.pos[3] = { ...tmp };
    skeleton.oldPos[3] = { ...tmp };
  }
}

/**
 * Exact Anims.pas:409 & Things.pas:539-550 StatSkeleton loaded from objects/stat.po (Scale=4.0).
 * stat.po: P1(0,0,2), P2(-4,0,0), P3(4,0,0), P4(3,0,2)
 * constraints: (3,2),(2,1),(1,3),(1,4)
 */
export function createStationaryGunSkeleton(x: number, y: number): ParticleSystemState {
  const customPo = getPoObject('stat');
  const scaledPo = customPo && customPo.pointCount >= 4 ? scalePoPoints(customPo, STAT_SCALE) : null;
  const ps = createParticleSystem(4, STAT_GRAVITY_MULT, 0.99, STAT_VDAMPING, 1);
  ps.pos[1] = scaledPo?.[1] ? { ...scaledPo[1] } : { x: 0, y: -2 * STAT_SCALE };
  ps.pos[2] = scaledPo?.[2] ? { ...scaledPo[2] } : { x: (4 * STAT_SCALE) / 1.2, y: 0 };
  ps.pos[3] = scaledPo?.[3] ? { ...scaledPo[3] } : { x: (-4 * STAT_SCALE) / 1.2, y: 0 };
  ps.pos[4] = scaledPo?.[4] ? { ...scaledPo[4] } : { x: (-3 * STAT_SCALE) / 1.2, y: -2 * STAT_SCALE };
  for (let i = 1; i <= 4; i++) ps.oldPos[i] = { ...ps.pos[i] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 4 && c.b >= 1 && c.b <= 4) makeConstraint(ps, c.a, c.b);
    }
  } else {
    makeConstraint(ps, 3, 2);
    makeConstraint(ps, 2, 1);
    makeConstraint(ps, 1, 3);
    makeConstraint(ps, 1, 4);
  }
  moveSkeleton(ps, x, y, false);
  return ps;
}

// Exact Things.pas:223-535 RifleSkeleton entries (OBJECT_STATIONARY_GUN uses StatSkeleton in createStaticGunSkeleton)
const WEAPON_SKELETON_SPEC: Partial<Record<WeaponId, { scale: number; vDamp: number; grav: number }>> = {
  colt: { scale: 1.0, vDamp: 0.994, grav: 1.05 },
  eagle: { scale: 1.1, vDamp: 0.996, grav: 1.09 },
  mp5: { scale: 2.2, vDamp: 0.995, grav: 1.11 },
  ak74: { scale: 3.7, vDamp: 0.994, grav: 1.16 },
  steyr: { scale: 3.7, vDamp: 0.994, grav: 1.16 },
  spas12: { scale: 3.6, vDamp: 0.993, grav: 1.15 },
  ruger: { scale: 3.6, vDamp: 0.993, grav: 1.13 },
  m79: { scale: 2.8, vDamp: 0.994, grav: 1.15 },
  barrett: { scale: 4.3, vDamp: 0.993, grav: 1.18 },
  m249: { scale: 3.9, vDamp: 0.993, grav: 1.2 },
  minigun: { scale: 5.5, vDamp: 0.991, grav: 1.4 },
  bow: { scale: 5.0, vDamp: 0.996, grav: 0.65 },
  knife: { scale: 1.8, vDamp: 0.994, grav: 1.15 },
  chainsaw: { scale: 2.8, vDamp: 0.994, grav: 1.15 },
  law: { scale: 2.8, vDamp: 0.994, grav: 1.15 },
};

export function createRifleSkeleton(
  x: number,
  y: number,
  weaponId: WeaponId,
  ownerVx = 0,
  ownerVy = 0,
  aimX = 1,
  aimY = 0,
  deadMeat = false
): ParticleSystemState {
  const spec = WEAPON_SKELETON_SPEC[weaponId];
  if (!spec) {
    throw new Error(`No RifleSkeleton defined in Things.pas for weapon: ${weaponId}`);
  }
  const customPo = getPoObject('karabin');
  const scaledPo = customPo && customPo.pointCount >= 2 ? scalePoPoints(customPo, spec.scale) : null;
  const ps = createParticleSystem(2, spec.grav, 0.99, spec.vDamp, 1);
  // Exact LoadPOObject('objects/karabin.po', Scale): P1=(0, 2*Scale), P2=(0, -2*Scale), 1 constraint (P2-P1)
  const half = 2 * spec.scale;
  ps.pos[1] = scaledPo?.[1] ? { ...scaledPo[1] } : { x: 0, y: half };
  ps.pos[2] = scaledPo?.[2] ? { ...scaledPo[2] } : { x: 0, y: -half };
  if (weaponId === 'knife') {
    // Exact Things.pas:493-501: swap Pos[1] and Pos[2] then add random X jitter
    const tmp = ps.pos[2];
    ps.pos[2] = ps.pos[1];
    ps.pos[1] = tmp;
    ps.pos[1].x += Math.random();
    ps.pos[2].x -= Math.random();
  }
  for (let i = 1; i <= 2; i++) ps.oldPos[i] = { ...ps.pos[i] };
  if (customPo && scaledPo && customPo.constraints.length > 0) {
    for (const c of customPo.constraints) {
      if (c.a >= 1 && c.a <= 2 && c.b >= 1 && c.b <= 2) makeConstraint(ps, c.a, c.b);
    }
  } else {
    makeConstraint(ps, 2, 1);
  }
  moveSkeleton(ps, x, y, false);

  // Exact Things.pas:561-589: only sStyle in 4..15, CHAINSAW (25), and LAW (26) receive owner/throw velocity (not OBJECT_COMBAT_KNIFE = 24)
  if (weaponId !== 'knife') {
    const s1 = deadMeat ? WEAPON_DEAD_VEL_1 : WEAPON_THROWN_VEL_1;
    const s2 = deadMeat ? WEAPON_DEAD_VEL_2 : WEAPON_THROWN_VEL_2;
    ps.pos[1].x += ownerVx + aimX * s1;
    ps.pos[1].y += ownerVy + aimY * s1;
    ps.pos[2].x += ownerVx + aimX * s2;
    ps.pos[2].y += ownerVy + aimY * s2;
  }
  return ps;
}

// =============================================================================
// Exact OpenSoldat TBackgroundState (Sprites.pas:3177-3250)
// =============================================================================

export interface BackgroundState {
  status: number;
  polyIdx: number;
  testResult: boolean;
}

export function bgTestPrepare(bg: BackgroundState): void {
  bg.testResult = false;
}

export function bgTest(bg: BackgroundState, poly: MapPoly, polyIdx: number): boolean {
  if (poly.type === 'backgroundWall' && bg.status === BACKGROUND_TRANSITION) {
    bg.testResult = true;
    bg.polyIdx = polyIdx;
    bg.status = BACKGROUND_TRANSITION;
    return true;
  }
  if (poly.type === 'backgroundTransition') {
    bg.testResult = true;
    if (bg.status === BACKGROUND_NORMAL) {
      bg.status = BACKGROUND_TRANSITION;
    }
    return true;
  }
  return false;
}

export function bgTestBigPolyCenter(bg: BackgroundState, pos: Vec2, polys: MapPoly[]): void {
  if (bg.status !== BACKGROUND_TRANSITION) return;
  if (bg.polyIdx === BACKGROUND_POLY_UNKNOWN) {
    let found = BACKGROUND_POLY_NONE;
    const count = queryPolyIndicesAABB(polys, pos.x, pos.y, pos.x, pos.y, BG_CAND_SCRATCH);
    for (let k = 0; k < count; k++) {
      const i = BG_CAND_SCRATCH[k];
      if ((polys[i].type === 'backgroundWall' || polys[i].type === 'backgroundTransition') && pointInPoly(pos.x, pos.y, polys[i].points)) {
        found = i;
        break;
      }
    }
    bg.polyIdx = found;
    if (found !== BACKGROUND_POLY_NONE) bg.testResult = true;
  } else if (bg.polyIdx >= 0 && bg.polyIdx < polys.length && pointInPoly(pos.x, pos.y, polys[bg.polyIdx].points)) {
    bg.testResult = true;
  }
}

export function bgTestReset(bg: BackgroundState): void {
  if (!bg.testResult) {
    bg.status = BACKGROUND_NORMAL;
    bg.polyIdx = BACKGROUND_POLY_NONE;
  }
}

// =============================================================================
// Procedural / .POA Gostek Pose Updater (Sprites.pas:580-725)
// =============================================================================

function getFrameFromPoa(poaName: string, currFrame: number): Vec2[] | null {
  const poa = getPoaAnimation(poaName);
  if (!poa || poa.frames.length === 0) return null;
  const idx = Math.max(0, Math.min(poa.frames.length - 1, currFrame - 1));
  const fr = poa.frames[idx];
  if (!fr || fr.length < 20) return null;
  return fr;
}

/**
 * Computes exact Gostek joint positions [1..20] from loaded .poa animations matching
 * BodyY = 8 (stand), 9 (crouch), 14 - CurrFrame / -2 (prone), 4 / 8 (getUp).
 */
const LEG_JOINTS = new Set([1, 2, 3, 4, 5, 6, 17, 18]);

export function updateGostekJoints(
  skeleton: ParticleSystemState,
  posX: number,
  posY: number,
  velX: number,
  velY: number,
  facing: 1 | -1,
  aimX: number,
  aimY: number,
  legsAnim: AnimCursor,
  bodyAnim: AnimCursor,
  positionMode: 0 | 1 | 2
): void {
  // Exact Sprites.pas:554-576 BodyY
  let bodyY = 8;
  if (positionMode === 1) bodyY = 9;
  else if (positionMode === 2) {
    if (bodyAnim.id === ANIM_ID.PRONE) {
      bodyY = bodyAnim.currFrame > 9 ? -2 : 14 - bodyAnim.currFrame;
    } else if (bodyAnim.id === ANIM_ID.PRONE_MOVE) {
      bodyY = 0;
    } else {
      bodyY = 9;
    }
  }
  if (bodyAnim.id === ANIM_ID.GET_UP) {
    bodyY = bodyAnim.currFrame > 18 ? 8 : 4;
  }

  const legMeta = ANIM_META[legsAnim.id] ?? ANIM_META[ANIM_ID.STAND];
  const bodyMeta = ANIM_META[bodyAnim.id] ?? ANIM_META[ANIM_ID.STAND];
  const legPoa = getFrameFromPoa(legMeta.poaName, legsAnim.currFrame);
  const bodyPoa = getFrameFromPoa(bodyMeta.poaName, bodyAnim.currFrame);

  // Save OldPos[1..20] before kinematic placement (Sprites.pas:599) so death carries velocity
  for (let i = 1; i <= 20; i++) {
    skeleton.oldPos[i].x = skeleton.pos[i].x;
    skeleton.oldPos[i].y = skeleton.pos[i].y;
  }

  const prevOrigin = LAST_GOSTEK_ORIGIN.get(skeleton);
  const deltaX = prevOrigin ? posX - prevOrigin.x : 0;
  const deltaY = prevOrigin ? posY - prevOrigin.y : 0;

  for (let i = 1; i <= 20; i++) {
    if (LEG_JOINTS.has(i)) {
      const p = legPoa?.[i - 1];
      if (p) {
        skeleton.pos[i].x = posX + facing * p.x;
        skeleton.pos[i].y = posY + p.y;
      } else if (deltaX !== 0 || deltaY !== 0) {
        skeleton.pos[i].x += deltaX;
        skeleton.pos[i].y += deltaY;
      }
    }
  }

  for (let i = 1; i <= 20; i++) {
    if (!LEG_JOINTS.has(i)) {
      const p = bodyPoa?.[i - 1];
      if (p) {
        skeleton.pos[i].x = posX + facing * p.x;
        skeleton.pos[i].y = (skeleton.pos[6].y - (posY - bodyY)) + posY + p.y;
      } else if (deltaX !== 0 || deltaY !== 0) {
        skeleton.pos[i].x += deltaX;
        skeleton.pos[i].y += deltaY;
      }
    }
  }
  LAST_GOSTEK_ORIGIN.set(skeleton, { x: posX, y: posY });

  // Trailing Verlet anchor shift (Sprites.pas:549-560)
  skeleton.oldPos[21] = { ...skeleton.pos[21] };
  skeleton.oldPos[23] = { ...skeleton.pos[23] };
  skeleton.oldPos[25] = { ...skeleton.pos[25] };
  skeleton.pos[21] = { x: skeleton.pos[9].x + velX, y: skeleton.pos[9].y + velY };
  skeleton.pos[23] = { x: skeleton.pos[12].x + velX, y: skeleton.pos[12].y + velY };
  skeleton.pos[25] = { x: skeleton.pos[5].x + velX, y: skeleton.pos[5].y + velY };

  // Exact Sprites.pas:635-730 head & arm aiming overrides
  const neck = skeleton.pos[9];
  let rdx = skeleton.pos[12].x - aimX;
  let rdy = skeleton.pos[12].y - aimY;
  const rl = Math.hypot(rdx, rdy) || 1;
  rdx /= rl;
  rdy /= rl;
  skeleton.pos[12].x = neck.x - facing * rdy * 0.1;
  skeleton.pos[12].y = neck.y + facing * rdx * 0.1;
  skeleton.pos[23].x = neck.x - facing * rdy * 5;
  skeleton.pos[23].y = neck.y + facing * rdx * 5;

  const nonAimAnim =
    bodyAnim.id === ANIM_ID.RELOAD ||
    bodyAnim.id === ANIM_ID.RELOAD_BOW ||
    bodyAnim.id === ANIM_ID.CLIP_IN ||
    bodyAnim.id === ANIM_ID.CLIP_OUT ||
    bodyAnim.id === ANIM_ID.SLIDE_BACK ||
    bodyAnim.id === ANIM_ID.CHANGE ||
    bodyAnim.id === ANIM_ID.THROW_WEAPON ||
    bodyAnim.id === ANIM_ID.WEAPON_NONE ||
    bodyAnim.id === ANIM_ID.PUNCH ||
    bodyAnim.id === ANIM_ID.ROLL ||
    bodyAnim.id === ANIM_ID.ROLL_BACK ||
    bodyAnim.id === ANIM_ID.CIGAR ||
    bodyAnim.id === ANIM_ID.MATCH ||
    bodyAnim.id === ANIM_ID.SMOKE ||
    bodyAnim.id === ANIM_ID.WIPE ||
    bodyAnim.id === ANIM_ID.TAKE_OFF ||
    bodyAnim.id === ANIM_ID.GROIN ||
    bodyAnim.id === ANIM_ID.PISS ||
    bodyAnim.id === ANIM_ID.MERCY ||
    bodyAnim.id === ANIM_ID.MERCY2 ||
    bodyAnim.id === ANIM_ID.VICTORY ||
    bodyAnim.id === ANIM_ID.OWN ||
    bodyAnim.id === ANIM_ID.MELEE;

  if (!nonAimAnim) {
    const sh = skeleton.pos[16];
    const arm15 = bodyAnim.id === ANIM_ID.THROW ? -5 : -7;
    let dx15 = skeleton.pos[15].x - aimX;
    let dy15 = skeleton.pos[15].y - aimY;
    let l15 = Math.hypot(dx15, dy15);
    if (l15 < 1e-4) {
      dx15 = -facing;
      dy15 = 0;
      l15 = 1;
    }
    dx15 /= l15;
    dy15 /= l15;
    skeleton.pos[15].x = sh.x + dx15 * arm15;
    skeleton.pos[15].y = sh.y + dy15 * arm15;

    const arm19 = bodyAnim.id === ANIM_ID.THROW ? -6 : -8;
    let dx19 = skeleton.pos[19].x - aimX;
    let dy19 = skeleton.pos[19].y - aimY;
    let l19 = Math.hypot(dx19, dy19);
    if (l19 < 1e-4) {
      dx19 = -facing;
      dy19 = 0;
      l19 = 1;
    }
    dx19 /= l19;
    dy19 /= l19;
    skeleton.pos[19].x = sh.x + dx19 * arm19;
    skeleton.pos[19].y = sh.y - 4 + dy19 * arm19;
  }

  doVerletStepFor(skeleton, 22);
  doVerletStepFor(skeleton, 24);
}

/**
 * Exact OpenSoldat TSprite.GetMoveacc (shared/mechanics/Sprites.pas:4870-4907).
 */
export function getPlayerMoveAcc(
  p: {
    isBot?: boolean;
    jetting: boolean;
    jetFuel: number;
    onGroundPermanent?: boolean;
    onGround: boolean;
    crouching: boolean;
    prone: boolean;
    legsAnimId?: number;
    legsAnimFrame?: number;
  },
  moveAccVal: number,
  botDifficulty: number = BOTS_DIFFICULTY
): number {
  if (moveAccVal <= 0) return 0;
  if (p.isBot && botDifficulty < 50) return 0;
  const legsId = p.legsAnimId ?? (p.prone ? ANIM_ID.PRONE : p.crouching ? ANIM_ID.CROUCH : ANIM_ID.STAND);
  const legsFrame =
    p.legsAnimFrame ?? (p.prone ? getAnimNumFrames(ANIM_ID.PRONE) : p.crouching ? getAnimNumFrames(ANIM_ID.CROUCH) : 1);
  const onGroundPerm = p.onGroundPermanent ?? p.onGround;
  if (
    (p.jetting && p.jetFuel > 0) ||
    legsId === ANIM_ID.JUMP ||
    legsId === ANIM_ID.JUMP_SIDE ||
    legsId === ANIM_ID.RUN ||
    legsId === ANIM_ID.RUN_BACK ||
    legsId === ANIM_ID.ROLL ||
    legsId === ANIM_ID.ROLL_BACK
  ) {
    return moveAccVal * 7;
  }
  if (
    (!onGroundPerm &&
      legsId !== ANIM_ID.PRONE &&
      legsId !== ANIM_ID.PRONE_MOVE &&
      legsId !== ANIM_ID.CROUCH &&
      legsId !== ANIM_ID.CROUCH_RUN &&
      legsId !== ANIM_ID.CROUCH_RUN_BACK) ||
    legsId === ANIM_ID.GET_UP ||
    (legsId === ANIM_ID.PRONE && legsFrame < getAnimNumFrames(ANIM_ID.PRONE))
  ) {
    return moveAccVal * 3;
  }
  return 0;
}

// =============================================================================
// Exact OpenSoldat Control.pas Sprite Movement & Stance Controller
// =============================================================================

export interface ControlInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  prone: boolean;
  jet: boolean;
  bothSides?: boolean;
}

export interface SpritePhysicsState {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  direction: 1 | -1;
  oldDirection: 1 | -1;
  onGround: boolean;
  onGroundPermanent: boolean;
  onGroundLastFrame: boolean;
  onGroundForLaw: boolean;
  onIce: boolean;
  standingPolyType: PolyType;
  positionMode: 0 | 1 | 2;
  jetsCount: number;
  maxJets: number;
  holdedThing: number;
  team: TeamId;
  legsAnim: AnimCursor;
  bodyAnim: AnimCursor;
  bgState: BackgroundState;
  prevPronePressed: boolean;
  hasParachute?: boolean;
}

export interface SpecialPolyCallbacks {
  onDeadly?: (polyType: 'deadly' | 'bloodyDeadly') => void;
  onHurt?: (amount: number, isLava: boolean, pos: Vec2, polyType?: PolyType) => void;
  onRegenerate?: () => void;
  onExplodePoly?: (pos: Vec2) => void;
  onRealisticFallDamage?: (velY: number, pos: Vec2) => void;
  onBounce?: (strength: number) => void;
  onSound?: (kind: 'jump' | 'roll' | 'crouch' | 'prone' | 'standup' | 'stop' | 'fall' | 'fallHard') => void;
}

/**
 * Exact OpenSoldat Control.pas control forces & animation state transitions.
 */
export function controlSpritePhysics(s: SpritePhysicsState, ctrl: ControlInput, realisticFall?: boolean, cb?: SpecialPolyCallbacks): void {
  void realisticFall;
  const rawBoth = ctrl.left && ctrl.right;
  const bothSides = Boolean(ctrl.bothSides ?? rawBoth);
  const left = rawBoth ? false : ctrl.left;
  const right = rawBoth ? false : ctrl.right;

  // Prone entry (Control.pas:862)
  const proneEdge = ctrl.prone && !s.prevPronePressed;
  if (ctrl.prone && s.legsAnim.id !== ANIM_ID.GET_UP && s.legsAnim.id !== ANIM_ID.PRONE && s.legsAnim.id !== ANIM_ID.PRONE_MOVE) {
    applyAnimation(s.legsAnim, ANIM_ID.PRONE, 1);
    if (s.bodyAnim.id !== ANIM_ID.RELOAD && s.bodyAnim.id !== ANIM_ID.CHANGE && s.bodyAnim.id !== ANIM_ID.THROW_WEAPON) {
      applyAnimation(s.bodyAnim, ANIM_ID.PRONE, 1);
    }
    s.oldDirection = s.direction;
    cb?.onSound?.('prone');
  }

  // GetUp trigger: when proned and toggle turned off / edge pressed OR direction flipped (Control.pas:885)
  if (s.positionMode === 2) {
    const wantsStand = !ctrl.prone || proneEdge || s.direction !== s.oldDirection;
    if (wantsStand) {
      if ((s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame > 23) || s.legsAnim.id === ANIM_ID.PRONE_MOVE) {
        s.legsAnim.id = ANIM_ID.GET_UP;
        s.legsAnim.currFrame = 9;
        s.legsAnim.count = 0;
        cb?.onSound?.('standup');
        if (s.bodyAnim.id !== ANIM_ID.RELOAD && s.bodyAnim.id !== ANIM_ID.CHANGE && s.bodyAnim.id !== ANIM_ID.THROW_WEAPON) {
          applyAnimation(s.bodyAnim, ANIM_ID.GET_UP, 9);
        }
      }
    }
  }
  s.prevPronePressed = ctrl.prone;

  // Unprone -> Jump / JumpSide early cancel in last 4 frames (Control.pas:907-925)
  let unprone = false;
  if (s.legsAnim.id === ANIM_ID.GET_UP && s.legsAnim.currFrame > 20 && s.onGround && ctrl.up) {
    if (right || left) {
      applyAnimation(s.legsAnim, ANIM_ID.JUMP_SIDE, s.legsAnim.currFrame - 20);
      unprone = true;
    } else {
      applyAnimation(s.legsAnim, ANIM_ID.JUMP, s.legsAnim.currFrame - 15);
      unprone = true;
    }
  }
  if (s.legsAnim.id === ANIM_ID.GET_UP && s.legsAnim.currFrame > 23 && !unprone) {
    // Exact Control.pas:928-945
    if (right || left) {
      applyAnimation(s.legsAnim, (s.direction === 1) !== left ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
    } else if (!s.onGround && ctrl.up) {
      applyAnimation(s.legsAnim, ANIM_ID.RUN, 1);
    } else {
      applyAnimation(s.legsAnim, ANIM_ID.STAND, 1);
    }
    unprone = true;
  }
  if (unprone) {
    // Exact Control.pas:947-955
    s.positionMode = 0;
    if (
      s.bodyAnim.id !== ANIM_ID.RELOAD &&
      s.bodyAnim.id !== ANIM_ID.CHANGE &&
      s.bodyAnim.id !== ANIM_ID.THROW_WEAPON
    ) {
      applyAnimation(s.bodyAnim, ANIM_ID.STAND, 1);
    }
  }

  // Jetpack & Backflip (Control.pas:350-359)
  if (
    ctrl.jet &&
    ((s.legsAnim.id === ANIM_ID.JUMP_SIDE &&
      ((s.direction === -1 && right) || (s.direction === 1 && left) || bothSides)) ||
      (s.legsAnim.id === ANIM_ID.ROLL_BACK && ctrl.up))
  ) {
    applyAnimation(s.bodyAnim, ANIM_ID.ROLL_BACK, 1);
    applyAnimation(s.legsAnim, ANIM_ID.ROLL_BACK, 1);
  } else if (ctrl.jet && s.jetsCount > 0) {
    const jSpeed = GRAVITY > 0.05 ? JETSPEED : GRAVITY * 2;
    if (s.onGround) {
      s.fy = -2.5 * jSpeed;
    } else if (s.positionMode !== 2) {
      s.fy -= jSpeed;
    } else {
      s.fx += (s.direction * jSpeed) / 2;
    }
    if (
      s.legsAnim.id !== ANIM_ID.GET_UP &&
      s.bodyAnim.id !== ANIM_ID.ROLL &&
      s.bodyAnim.id !== ANIM_ID.ROLL_BACK
    ) {
      applyAnimation(s.legsAnim, ANIM_ID.FALL, 1);
    }
  }

  // Roll / RollBack & Ground / Air locomotion (Control.pas:1615-2025)
  if (s.bodyAnim.id === ANIM_ID.ROLL || s.bodyAnim.id === ANIM_ID.ROLL_BACK) {
    if (s.legsAnim.id === ANIM_ID.ROLL) {
      s.fx = s.onGround ? s.direction * ROLLSPEED : s.direction * 2 * FLYSPEED;
    } else if (s.legsAnim.id === ANIM_ID.ROLL_BACK) {
      s.fx = s.onGround ? -s.direction * ROLLSPEED : -s.direction * 2 * FLYSPEED;
      if (s.legsAnim.currFrame > 1 && s.legsAnim.currFrame < 8 && ctrl.up) {
        s.fy -= JUMPDIRSPEED * 1.5;
        s.fx *= 0.5;
        s.vx *= 0.8;
      }
    }
  } else if (right && ctrl.down) {
    if (s.onGround) {
      const canRoll =
        s.legsAnim.id === ANIM_ID.RUN ||
        s.legsAnim.id === ANIM_ID.RUN_BACK ||
        s.legsAnim.id === ANIM_ID.FALL ||
        s.legsAnim.id === ANIM_ID.PRONE_MOVE ||
        (s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame >= 24);
      if (canRoll) {
        if (s.legsAnim.id === ANIM_ID.PRONE_MOVE || (s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame >= getAnimNumFrames(ANIM_ID.PRONE))) {
          s.positionMode = 0;
        }
        cb?.onSound?.('roll');
        const rollAnim = s.direction === 1 ? ANIM_ID.ROLL : ANIM_ID.ROLL_BACK;
        applyAnimation(s.bodyAnim, rollAnim, 1);
        applyAnimation(s.legsAnim, rollAnim, 1);
      } else {
        applyAnimation(s.legsAnim, s.direction === 1 ? ANIM_ID.CROUCH_RUN : ANIM_ID.CROUCH_RUN_BACK, 1);
      }
      if (s.legsAnim.id === ANIM_ID.CROUCH_RUN || s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK) {
        s.fx = CROUCHRUNSPEED;
      } else if (s.legsAnim.id === ANIM_ID.ROLL || s.legsAnim.id === ANIM_ID.ROLL_BACK) {
        s.fx = 2 * CROUCHRUNSPEED;
      }
    }
  } else if (left && ctrl.down) {
    if (s.onGround) {
      const canRoll =
        s.legsAnim.id === ANIM_ID.RUN ||
        s.legsAnim.id === ANIM_ID.RUN_BACK ||
        s.legsAnim.id === ANIM_ID.FALL ||
        s.legsAnim.id === ANIM_ID.PRONE_MOVE ||
        (s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame >= 24);
      if (canRoll) {
        if (s.legsAnim.id === ANIM_ID.PRONE_MOVE || (s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame >= getAnimNumFrames(ANIM_ID.PRONE))) {
          s.positionMode = 0;
        }
        cb?.onSound?.('roll');
        const rollAnim = s.direction === 1 ? ANIM_ID.ROLL_BACK : ANIM_ID.ROLL;
        applyAnimation(s.bodyAnim, rollAnim, 1);
        applyAnimation(s.legsAnim, rollAnim, 1);
      } else {
        applyAnimation(s.legsAnim, s.direction === -1 ? ANIM_ID.CROUCH_RUN : ANIM_ID.CROUCH_RUN_BACK, 1);
      }
      if (s.legsAnim.id === ANIM_ID.CROUCH_RUN || s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK) {
        s.fx = -CROUCHRUNSPEED;
      } else if (s.legsAnim.id === ANIM_ID.ROLL || s.legsAnim.id === ANIM_ID.ROLL_BACK) {
        s.fx = -2 * CROUCHRUNSPEED;
      }
    }
  } else if (
    s.legsAnim.id === ANIM_ID.PRONE ||
    s.legsAnim.id === ANIM_ID.PRONE_MOVE ||
    (s.legsAnim.id === ANIM_ID.GET_UP && s.bodyAnim.id !== ANIM_ID.THROW && s.bodyAnim.id !== ANIM_ID.PUNCH)
  ) {
    if (s.onGround) {
      if ((s.legsAnim.id === ANIM_ID.PRONE && s.legsAnim.currFrame > 25) || s.legsAnim.id === ANIM_ID.PRONE_MOVE) {
        if (left || right) {
          if (s.legsAnim.currFrame < 4 || s.legsAnim.currFrame > 14) {
            s.fx = left ? -PRONESPEED : PRONESPEED;
          }
          if (s.legsAnim.id !== ANIM_ID.PRONE_MOVE) applyAnimation(s.legsAnim, ANIM_ID.PRONE_MOVE, 1);
          if (
            s.bodyAnim.id !== ANIM_ID.CLIP_IN &&
            s.bodyAnim.id !== ANIM_ID.CLIP_OUT &&
            s.bodyAnim.id !== ANIM_ID.SLIDE_BACK &&
            s.bodyAnim.id !== ANIM_ID.RELOAD &&
            s.bodyAnim.id !== ANIM_ID.CHANGE &&
            s.bodyAnim.id !== ANIM_ID.THROW &&
            s.bodyAnim.id !== ANIM_ID.THROW_WEAPON
          ) {
            applyAnimation(s.bodyAnim, ANIM_ID.PRONE_MOVE, 1);
          }
        } else {
          s.legsAnim.id = ANIM_ID.PRONE;
          s.legsAnim.currFrame = 26;
          s.legsAnim.count = 0;
        }
      }
    }
  } else if (right && ctrl.up) {
    if (s.onGround) {
      if (
        s.legsAnim.id === ANIM_ID.RUN ||
        s.legsAnim.id === ANIM_ID.RUN_BACK ||
        s.legsAnim.id === ANIM_ID.STAND ||
        s.legsAnim.id === ANIM_ID.CROUCH ||
        s.legsAnim.id === ANIM_ID.CROUCH_RUN ||
        s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK
      ) {
        applyAnimation(s.legsAnim, ANIM_ID.JUMP_SIDE, 1);
        cb?.onSound?.('jump');
      }
      if (s.legsAnim.currFrame >= getAnimNumFrames(s.legsAnim.id)) {
        applyAnimation(s.legsAnim, ANIM_ID.RUN, 1);
      }
    } else if (s.legsAnim.id === ANIM_ID.ROLL || s.legsAnim.id === ANIM_ID.ROLL_BACK) {
      applyAnimation(s.legsAnim, s.direction === 1 ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
    }
    if (s.legsAnim.id === ANIM_ID.JUMP && s.legsAnim.currFrame < 10) {
      applyAnimation(s.legsAnim, ANIM_ID.JUMP_SIDE, 1);
    }
    if (s.legsAnim.id === ANIM_ID.JUMP_SIDE && s.legsAnim.currFrame > 3 && s.legsAnim.currFrame < 11) {
      s.fx = JUMPDIRSPEED;
      s.fy = -JUMPDIRSPEED / 1.2;
    }
  } else if (left && ctrl.up) {
    if (s.onGround) {
      if (
        s.legsAnim.id === ANIM_ID.RUN ||
        s.legsAnim.id === ANIM_ID.RUN_BACK ||
        s.legsAnim.id === ANIM_ID.STAND ||
        s.legsAnim.id === ANIM_ID.CROUCH ||
        s.legsAnim.id === ANIM_ID.CROUCH_RUN ||
        s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK
      ) {
        applyAnimation(s.legsAnim, ANIM_ID.JUMP_SIDE, 1);
        cb?.onSound?.('jump');
      }
      if (s.legsAnim.currFrame >= getAnimNumFrames(s.legsAnim.id)) {
        applyAnimation(s.legsAnim, ANIM_ID.RUN, 1);
      }
    } else if (s.legsAnim.id === ANIM_ID.ROLL || s.legsAnim.id === ANIM_ID.ROLL_BACK) {
      applyAnimation(s.legsAnim, s.direction === -1 ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
    }
    if (s.legsAnim.id === ANIM_ID.JUMP && s.legsAnim.currFrame < 10) {
      applyAnimation(s.legsAnim, ANIM_ID.JUMP_SIDE, 1);
    }
    if (s.legsAnim.id === ANIM_ID.JUMP_SIDE && s.legsAnim.currFrame > 3 && s.legsAnim.currFrame < 11) {
      s.fx = -JUMPDIRSPEED;
      s.fy = -JUMPDIRSPEED / 1.2;
    }
  } else if (ctrl.up) {
    if (s.onGround) {
      if (s.legsAnim.id !== ANIM_ID.JUMP) {
        applyAnimation(s.legsAnim, ANIM_ID.JUMP, 1);
        cb?.onSound?.('jump');
      }
      if (s.legsAnim.currFrame >= getAnimNumFrames(ANIM_ID.JUMP)) {
        applyAnimation(s.legsAnim, ANIM_ID.STAND, 1);
      }
    }
    if (s.legsAnim.id === ANIM_ID.JUMP) {
      if (s.legsAnim.currFrame > 8 && s.legsAnim.currFrame < 15) {
        s.fy = -JUMPSPEED;
      }
      if (s.legsAnim.currFrame >= getAnimNumFrames(ANIM_ID.JUMP)) {
        applyAnimation(s.legsAnim, ANIM_ID.FALL, 1);
      }
    }
  } else if (ctrl.down) {
    if (s.onGround) {
      if (
        s.legsAnim.id !== ANIM_ID.CROUCH_RUN &&
        s.legsAnim.id !== ANIM_ID.CROUCH_RUN_BACK &&
        s.legsAnim.id !== ANIM_ID.CROUCH
      ) {
        cb?.onSound?.('crouch');
      }
      applyAnimation(s.legsAnim, ANIM_ID.CROUCH, 1);
    }
  } else if (right) {
    if (!s.hasParachute) {
      applyAnimation(s.legsAnim, s.direction === 1 ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
    }
    if (s.onGround) {
      s.fx = RUNSPEED;
      s.fy = -RUNSPEEDUP;
    } else {
      s.fx = FLYSPEED;
    }
  } else if (left) {
    if (!s.hasParachute) {
      applyAnimation(s.legsAnim, s.direction === -1 ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
    }
    if (s.onGround) {
      s.fx = -RUNSPEED;
      s.fy = -RUNSPEEDUP;
    } else {
      s.fx = -FLYSPEED;
    }
  } else {
    if (s.onGround) {
      if (s.legsAnim.id !== ANIM_ID.STAND) cb?.onSound?.('stop');
      applyAnimation(s.legsAnim, ANIM_ID.STAND, 1);
    } else {
      applyAnimation(s.legsAnim, ANIM_ID.FALL, 1);
    }
  }

  // Sync Roll/RollBack body<->legs frames & graceful roll exit (Control.pas:2050-2135)
  if (s.legsAnim.id === ANIM_ID.ROLL && s.bodyAnim.id !== ANIM_ID.ROLL) applyAnimation(s.bodyAnim, ANIM_ID.ROLL, 1);
  if (s.bodyAnim.id === ANIM_ID.ROLL && s.legsAnim.id !== ANIM_ID.ROLL) applyAnimation(s.legsAnim, ANIM_ID.ROLL, 1);
  if (s.legsAnim.id === ANIM_ID.ROLL_BACK && s.bodyAnim.id !== ANIM_ID.ROLL_BACK) applyAnimation(s.bodyAnim, ANIM_ID.ROLL_BACK, 1);
  if (s.bodyAnim.id === ANIM_ID.ROLL_BACK && s.legsAnim.id !== ANIM_ID.ROLL_BACK) applyAnimation(s.legsAnim, ANIM_ID.ROLL_BACK, 1);
  if (s.bodyAnim.id === ANIM_ID.ROLL || s.bodyAnim.id === ANIM_ID.ROLL_BACK) {
    const syncF = Math.max(s.legsAnim.currFrame, s.bodyAnim.currFrame);
    s.legsAnim.currFrame = syncF;
    s.bodyAnim.currFrame = syncF;
    if (s.bodyAnim.currFrame >= getAnimNumFrames(s.bodyAnim.id)) {
      if (s.onGround) {
        if (ctrl.down) {
          if (left || right) {
            applyAnimation(s.legsAnim, s.bodyAnim.id === ANIM_ID.ROLL ? ANIM_ID.CROUCH_RUN : ANIM_ID.CROUCH_RUN_BACK, 1);
          } else {
            applyAnimation(s.legsAnim, ANIM_ID.CROUCH, 15);
          }
        }
      } else if (s.bodyAnim.id === ANIM_ID.ROLL_BACK && ctrl.up) {
        if (left || right) {
          applyAnimation(s.legsAnim, (s.direction === 1) !== left ? ANIM_ID.RUN : ANIM_ID.RUN_BACK, 1);
        } else {
          applyAnimation(s.legsAnim, ANIM_ID.FALL, 1);
        }
      } else if (ctrl.down) {
        if (left || right) {
          applyAnimation(s.legsAnim, s.bodyAnim.id === ANIM_ID.ROLL ? ANIM_ID.CROUCH_RUN : ANIM_ID.CROUCH_RUN_BACK, 1);
        } else {
          applyAnimation(s.legsAnim, ANIM_ID.CROUCH, 15);
        }
      }
      applyAnimation(s.bodyAnim, ANIM_ID.STAND, 1);
    }
  }

  // Sync positionMode (Control.pas:2181-2190)
  if (
    s.legsAnim.id === ANIM_ID.CROUCH ||
    s.legsAnim.id === ANIM_ID.CROUCH_RUN ||
    s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK
  ) {
    s.positionMode = 1;
  } else if (s.legsAnim.id === ANIM_ID.PRONE || s.legsAnim.id === ANIM_ID.PRONE_MOVE) {
    s.positionMode = 2;
  } else {
    s.positionMode = 0;
  }
}

/**
 * Exact OpenSoldat Sprites.pas:3100-3175 HandleSpecialPolyTypes.
 */
export function handleSpecialPolyTypes(
  polyType: PolyType,
  pos: Vec2,
  holdedThing: number,
  ticks: number,
  cb?: SpecialPolyCallbacks
): void {
  switch (polyType) {
    case 'deadly':
      cb?.onDeadly?.('deadly');
      break;
    case 'bloodyDeadly':
      cb?.onDeadly?.('bloodyDeadly');
      break;
    case 'hurts':
      if (Math.floor(Math.random() * 10) === 0) {
        cb?.onHurt?.(5, false, pos, polyType);
      }
      break;
    case 'lava':
      if (Math.floor(Math.random() * 10) === 0) {
        cb?.onHurt?.(5, false, pos, polyType);
      }
      if (Math.floor(Math.random() * 3) === 0) {
        cb?.onHurt?.(0, true, pos, polyType);
      }
      break;
    case 'regenerates':
      if (ticks % 12 === 0) {
        cb?.onRegenerate?.();
      }
      break;
    case 'explosive':
      cb?.onExplodePoly?.({ x: pos.x, y: pos.y - 3 });
      break;
    case 'hurtFlaggers':
      if (holdedThing > 0 && Math.floor(Math.random() * 10) === 0) {
        cb?.onHurt?.(10, false, pos, polyType);
      }
      break;
    default:
      break;
  }
}

function spritePolyAllowed(poly: MapPoly, team: TeamId, holdedThing: number): boolean {
  const t = poly.type;
  if (t === 'background' || t === 'onlyBullets') return false;
  if (!teamCollides(poly, team, false)) return false;
  if (t === 'flaggerCollides') return holdedThing !== 0;
  if (t === 'nonFlaggerCollides') return holdedThing === 0;
  if (t === 'nonFlaggerCollides23') return false;
  return true;
}

/**
 * Exact OpenSoldat Sprites.pas:2645-2890 CheckMapCollision(X, Y, Area).
 */
export function checkSpriteMapCollision(
  s: SpritePhysicsState,
  probeX: number,
  probeY: number,
  area: 0 | 1,
  polys: MapPoly[],
  ctrl: ControlInput,
  realistic: boolean,
  ticks: number,
  cb?: SpecialPolyCallbacks
): boolean {
  const pos: Vec2 = { x: probeX + s.vx, y: probeY + s.vy };
  bgTestBigPolyCenter(s.bgState, pos, polys);

  const candCount = queryPolyIndicesAABB(polys, pos.x, pos.y, pos.x, pos.y, POLY_CAND_SCRATCH);
  for (let c = 0; c < candCount; c++) {
    const w = POLY_CAND_SCRATCH[c];
    const poly = polys[w];
    if (!spritePolyAllowed(poly, s.team, s.holdedThing)) continue;

    if (pointInPoly(pos.x, pos.y, poly.points)) {
      if (bgTest(s.bgState, poly, w)) continue;

      s.standingPolyType = poly.type;
      handleSpecialPolyTypes(poly.type, pos, s.holdedThing, ticks, cb);

      if (Math.abs(s.vy) > 2.2 && Math.abs(s.vy) < 3.4 && poly.type !== 'bouncy') {
        cb?.onSound?.('fall');
      }
      if (Math.abs(s.vy) > 3.5) {
        cb?.onSound?.('fallHard');
        if (realistic && s.vy > 3.5 && poly.type !== 'bouncy') {
          cb?.onRealisticFallDamage?.(s.vy, { x: probeX, y: probeY });
          cb?.onSound?.('fall');
        }
      }

      const cp = closestPerpendicular(poly, pos);
      const step = { x: cp.perp.x, y: cp.perp.y };
      let perpX = cp.perp.x * cp.d;
      let perpY = cp.perp.y * cp.d;
      const velLen = Math.hypot(s.vx, s.vy);
      const perpLen = Math.hypot(perpX, perpY);
      if (perpLen > velLen && perpLen > 1e-8) {
        perpX = (perpX / perpLen) * velLen;
        perpY = (perpY / perpLen) * velLen;
      }

      if (area === 0 || (area === 1 && (s.vy < 0 || s.vx > SLIDELIMIT || s.vx < -SLIDELIMIT))) {
        s.oldX = s.x;
        s.oldY = s.y;
        s.x -= perpX;
        s.y -= perpY;
        if (poly.type === 'bouncy') {
          const bounceFactor = poly.bounciness ?? 0;
          const curLen = Math.hypot(perpX, perpY);
          if (curLen > 1e-8) {
            perpX = (perpX / curLen) * bounceFactor * velLen;
            perpY = (perpY / curLen) * bounceFactor * velLen;
          } else {
            perpX = step.x * bounceFactor * velLen;
            perpY = step.y * bounceFactor * velLen;
          }
          if (Math.hypot(perpX, perpY) > 1) cb?.onBounce?.(Math.hypot(perpX, perpY));
        }
        s.vx -= perpX;
        s.vy -= perpY;
      }

      if (area === 0) {
        if (
          s.legsAnim.id === ANIM_ID.STAND ||
          s.legsAnim.id === ANIM_ID.CROUCH ||
          s.legsAnim.id === ANIM_ID.PRONE ||
          s.legsAnim.id === ANIM_ID.PRONE_MOVE ||
          s.legsAnim.id === ANIM_ID.GET_UP ||
          s.legsAnim.id === ANIM_ID.FALL ||
          s.legsAnim.id === ANIM_ID.MERCY ||
          s.legsAnim.id === ANIM_ID.MERCY2 ||
          s.legsAnim.id === ANIM_ID.OWN
        ) {
          if (s.vx < SLIDELIMIT && s.vx > -SLIDELIMIT && step.y > SLIDELIMIT) {
            s.x = s.oldX;
            s.y = s.oldY;
            s.fy -= GRAVITY;
          }
          if (step.y > SLIDELIMIT && poly.type !== 'ice' && poly.type !== 'bouncy') {
            if (s.legsAnim.id === ANIM_ID.STAND || s.legsAnim.id === ANIM_ID.FALL || s.legsAnim.id === ANIM_ID.CROUCH) {
              s.vx *= STANDSURFACECOEFX;
              s.vy *= STANDSURFACECOEFY;
              s.fx -= s.vx;
            } else if (s.legsAnim.id === ANIM_ID.PRONE) {
              if (s.legsAnim.currFrame > 24) {
                if (!(ctrl.down && (ctrl.left || ctrl.right))) {
                  s.vx *= STANDSURFACECOEFX;
                  s.vy *= STANDSURFACECOEFY;
                  s.fx -= s.vx;
                }
              } else {
                s.vx *= SURFACECOEFX;
                s.vy *= SURFACECOEFY;
              }
            } else if (s.legsAnim.id === ANIM_ID.GET_UP) {
              s.vx *= SURFACECOEFX;
              s.vy *= SURFACECOEFY;
            } else if (s.legsAnim.id === ANIM_ID.PRONE_MOVE) {
              s.vx *= STANDSURFACECOEFX;
              s.vy *= STANDSURFACECOEFY;
            }
          }
        } else {
          if (s.legsAnim.id === ANIM_ID.CROUCH_RUN || s.legsAnim.id === ANIM_ID.CROUCH_RUN_BACK) {
            s.vx *= CROUCHMOVESURFACECOEFX;
            s.vy *= CROUCHMOVESURFACECOEFY;
          } else {
            s.vx *= SURFACECOEFX;
            s.vy *= SURFACECOEFY;
          }
        }
      }

      if (poly.type === 'ice') s.onIce = true;
      return true;
    }
  }
  return false;
}

/**
 * Exact OpenSoldat Sprites.pas:2510-2640 CheckRadiusMapCollision.
 */
export function checkSpriteRadiusMapCollision(
  s: SpritePhysicsState,
  x: number,
  y: number,
  hasCollided: boolean,
  polys: MapPoly[],
  ticks: number,
  cb?: SpecialPolyCallbacks
): boolean {
  const startY = y - 3;
  let sx = x;
  let sy = startY;
  const speed = Math.hypot(s.vx, s.vy);
  const detAcc = Math.min(60, Math.max(1, Math.trunc(speed)));
  const stepX = s.vx / detAcc;
  const stepY = s.vy / detAcc;

  const endX = x + s.vx;
  const endY = startY + s.vy;
  const pad = SPRITE_COL_RADIUS + 1;
  const candCount = queryPolyIndicesAABB(
    polys,
    (x < endX ? x : endX) - pad,
    (startY < endY ? startY : endY) - pad,
    (x > endX ? x : endX) + pad,
    (startY > endY ? startY : endY) + pad,
    POLY_CAND_SCRATCH
  );
  if (candCount === 0) return false;

  for (let z = 0; z < detAcc; z++) {
    sx += stepX;
    sy += stepY;
    for (let c = 0; c < candCount; c++) {
      const w = POLY_CAND_SCRATCH[c];
      const poly = polys[w];
      if (!spritePolyAllowed(poly, s.team, s.holdedThing)) continue;
      const normals = getPolyInNormals(poly);
      for (let k = 0; k < normals.length; k++) {
        const px = sx - normals[k].x * SPRITE_COL_RADIUS;
        const py = sy - normals[k].y * SPRITE_COL_RADIUS;
        if (pointInPolyEdges(px, py, poly)) {
          if (bgTest(s.bgState, poly, w)) continue;
          if (!hasCollided) {
            handleSpecialPolyTypes(poly.type, { x: px, y: py }, s.holdedThing, ticks, cb);
          }
          const cp = closestPerpendicular(poly, { x: sx, y: sy });
          const d = pointLineDistance(cp.p1, cp.p2, { x: px, y: py });
          const pushX = cp.perp.x * d;
          const pushY = cp.perp.y * d;
          s.x = s.oldX;
          s.y = s.oldY;
          s.vx = s.fx - pushX;
          s.vy = s.fy - pushY;
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Exact OpenSoldat Sprites.pas:2895-2965 CheckMapVerticesCollision.
 */
export function checkSpriteMapVerticesCollision(
  s: SpritePhysicsState,
  x: number,
  y: number,
  r: number,
  hasCollided: boolean,
  polys: MapPoly[],
  ticks: number,
  cb?: SpecialPolyCallbacks
): boolean {
  const rSq = r * r;
  const candCount = queryPolyIndicesAABB(polys, x - r, y - r, x + r, y + r, POLY_CAND_SCRATCH);
  for (let c = 0; c < candCount; c++) {
    const w = POLY_CAND_SCRATCH[c];
    const poly = polys[w];
    if (!spritePolyAllowed(poly, s.team, s.holdedThing)) continue;
    for (let i = 0; i < poly.points.length; i++) {
      const vert = poly.points[i];
      const dx = x - vert.x;
      const dy = y - vert.y;
      if (dx * dx + dy * dy < rSq) {
        if (bgTest(s.bgState, poly, w)) continue;
        if (!hasCollided) {
          handleSpecialPolyTypes(poly.type, { x, y }, s.holdedThing, ticks, cb);
        }
        const dl = Math.hypot(dx, dy) || 1;
        s.x += dx / dl;
        s.y += dy / dl;
        return true;
      }
    }
  }
  return false;
}

/**
 * Runs a full single-tick Euler + Control + Collision + Animation + OnGroundPermanent step
 * matching OpenSoldat ServerLoop.pas + Sprites.pas + Control.pas.
 */
export function stepPlayerPhysics(
  s: SpritePhysicsState,
  ctrl: ControlInput,
  polys: MapPoly[],
  realistic: boolean,
  ticks: number,
  cb?: SpecialPolyCallbacks
): void {
  // 1. SpriteParts.DoEulerTimeStepFor (ServerLoop.pas:361, Parts.pas:118-136)
  const tempX = s.x;
  const tempY = s.y;
  s.fy += GRAVITY;
  s.vx += s.fx;
  s.vy += s.fy;
  s.x += s.vx;
  s.y += s.vy;
  s.vx *= SPRITE_DAMPING;
  s.vy *= SPRITE_DAMPING;
  s.oldX = tempX;
  s.oldY = tempY;
  s.fx = 0;
  s.fy = 0;

  // 2. ControlSprite (Sprites.pas:534, Control.pas) sets forces for the next Euler step
  controlSpritePhysics(s, ctrl, realistic, cb);

  // 3. Parachute overrides vertical force after ControlSprite (Sprites.pas:1336)
  if (s.hasParachute) {
    s.fy = PARA_SPEED;
  }

  // 4. Animations advance (Sprites.pas:847)
  stepAnimation(s.bodyAnim);
  stepAnimation(s.legsAnim);

  // 4. Collisions (Sprites.pas:859-922)
  s.onGround = false;
  s.onIce = false;
  bgTestPrepare(s.bgState);

  // Head collision checks
  checkSpriteMapCollision(s, s.x - 3.5, s.y - 12, 1, polys, ctrl, realistic, ticks, cb);
  checkSpriteMapCollision(s, s.x + 3.5, s.y - 12, 1, polys, ctrl, realistic, ticks, cb);

  // Walking step probes (Sprites.pas:867-898)
  let bodyYOff = 0;
  let armSOff = 0;
  if (ctrl.left !== ctrl.right) {
    if (ctrl.left !== (s.direction === 1)) {
      armSOff = 0.25;
    } else {
      bodyYOff = 0.25;
    }
  }
  if (bodyYOff === 0 && pointSolidProbe(s.x + 2, s.y + 1.9, polys)) {
    bodyYOff = 0.25;
  }
  if (armSOff === 0 && pointSolidProbe(s.x - 2, s.y + 1.9, polys)) {
    armSOff = 0.25;
  }

  s.onGround = checkSpriteMapCollision(s, s.x + 2, s.y + 2 - bodyYOff, 0, polys, ctrl, realistic, ticks, cb);
  if (!s.onGround) {
    s.onGround = checkSpriteMapCollision(s, s.x - 2, s.y + 2 - armSOff, 0, polys, ctrl, realistic, ticks, cb);
  }

  s.onGroundForLaw = checkSpriteRadiusMapCollision(s, s.x, s.y - 1, s.onGround, polys, ticks, cb);
  s.onGround =
    checkSpriteMapVerticesCollision(
      s,
      s.x,
      s.y,
      SPRITE_VERTICES_RADIUS,
      s.onGround || s.onGroundForLaw,
      polys,
      ticks,
      cb
    ) || s.onGround;

  if (!(s.onGround !== s.onGroundLastFrame)) {
    s.onGroundPermanent = s.onGround;
  }
  s.onGroundLastFrame = s.onGround;
  bgTestReset(s.bgState);

  // Safety clamp at end of TSprite.Update (Sprites.pas:1456-1463)
  if (s.vx > MAX_VELOCITY) s.vx = MAX_VELOCITY;
  if (s.vx < -MAX_VELOCITY) s.vx = -MAX_VELOCITY;
  if (s.vy > MAX_VELOCITY) s.vy = MAX_VELOCITY;
  if (s.vy < -MAX_VELOCITY) s.vy = -MAX_VELOCITY;
}

// Sprites.pas:887,894 calls Map.RayCast(LegVector, LegVector, LegDistance, 10) with default Player=False, Bullet=True, Team=0
export function pointSolidProbe(x: number, y: number, polys: MapPoly[]): boolean {
  const candCount = queryPolyIndicesAABB(polys, x, y, x, y, POLY_CAND_SCRATCH);
  for (let c = 0; c < candCount; c++) {
    const poly = polys[POLY_CAND_SCRATCH[c]];
    if (!polyBlocksBullet(poly, 0)) continue;
    if (pointInPoly(x, y, poly.points)) return true;
  }
  return false;
}

// =============================================================================
// Exact OpenSoldat DeadMeat Ragdoll & TThing Verlet Collisions
// =============================================================================

/**
 * Exact OpenSoldat Sprites.pas:2972-3078 CheckSkeletonMapCollision for DeadMeat ragdoll joints.
 */
export function checkSkeletonMapCollision(
  skeleton: ParticleSystemState,
  i: number,
  x: number,
  y: number,
  team: TeamId,
  polys: MapPoly[],
  bgState: BackgroundState
): boolean {
  let hit = false;
  const pos: Vec2 = { x: x - 1, y: y + 4 };
  bgTestBigPolyCenter(bgState, pos, polys);

  const candCount = queryPolyIndicesAABB(polys, pos.x, pos.y, pos.x, pos.y, POLY_CAND_SCRATCH);
  for (let c = 0; c < candCount; c++) {
    const w = POLY_CAND_SCRATCH[c];
    const poly = polys[w];
    if (!spritePolyAllowed(poly, team, 0)) continue;
    if (pointInPolyEdges(pos.x, pos.y, poly)) {
      if (bgTest(bgState, poly, w)) continue;
      const cp = closestPerpendicular(poly, pos);
      const px = cp.perp.x * cp.d;
      const py = cp.perp.y * cp.d;
      skeleton.pos[i].x = skeleton.oldPos[i].x - px;
      skeleton.pos[i].y = skeleton.oldPos[i].y - py;
      hit = true;
    }
  }

  if (hit) {
    const pos2: Vec2 = { x, y: y + 1 };
    bgTestBigPolyCenter(bgState, pos2, polys);
    const candCount2 = queryPolyIndicesAABB(polys, pos2.x, pos2.y, pos2.x, pos2.y, POLY_CAND_SCRATCH);
    for (let c = 0; c < candCount2; c++) {
      const w = POLY_CAND_SCRATCH[c];
      const poly = polys[w];
      if (poly.type === 'background' || poly.type === 'onlyBullets') continue;
      if (pointInPolyEdges(pos2.x, pos2.y, poly)) {
        if (bgTest(bgState, poly, w)) continue;
        const cp = closestPerpendicular(poly, pos2);
        const px = cp.perp.x * cp.d;
        const py = cp.perp.y * cp.d;
        skeleton.pos[i].x = skeleton.oldPos[i].x - px;
        skeleton.pos[i].y = skeleton.oldPos[i].y - py;
      }
    }
  }

  return hit;
}

export function stepRagdollVerlet(
  skeleton: ParticleSystemState,
  team: TeamId,
  polys: MapPoly[],
  bgState: BackgroundState
): boolean {
  let anyGround = false;
  bgTestPrepare(bgState);
  for (let i = 1; i <= 20; i++) {
    if (!skeleton.active[i]) continue;
    // Active corpse collision joints from Sprites.pas:746: 1..6, 9..16
    if (i !== 17 && i !== 18 && i !== 19 && i !== 20 && i !== 8 && i !== 7) {
      if (checkSkeletonMapCollision(skeleton, i, skeleton.pos[i].x, skeleton.pos[i].y, team, polys, bgState)) {
        anyGround = true;
      }
    }
  }
  bgTestReset(bgState);
  doVerletStep(skeleton);
  return anyGround;
}

/**
 * Exact OpenSoldat Things.pas:1370-1470 TThing.CheckMapCollision.
 */
export function checkThingMapCollision(
  skeleton: ParticleSystemState,
  isFlag: boolean,
  i: number,
  x: number,
  y: number,
  holdingSpriteId: number,
  polys: MapPoly[],
  bgState: BackgroundState,
  ownerTeam: TeamId = 0
): boolean {
  const pos: Vec2 = { x, y };
  bgTestBigPolyCenter(bgState, pos, polys);

  const candCount = queryPolyIndicesAABB(polys, pos.x, pos.y, pos.x, pos.y, POLY_CAND_SCRATCH);
  for (let c = 0; c < candCount; c++) {
    const w = POLY_CAND_SCRATCH[c];
    const poly = polys[w];
    // Exact Things.pas:1374-1392
    if (!isFlag && ownerTeam !== 0 && !teamCollides(poly, ownerTeam, false)) {
      continue;
    }
    if (
      poly.type === 'onlyBullets' ||
      poly.type === 'onlyPlayers' ||
      poly.type === 'background' ||
      poly.type === 'flaggerCollides' ||
      poly.type === 'nonFlaggerCollides'
    ) {
      continue;
    }
    if (
      isFlag &&
      (poly.type === 'alphaBullets' ||
        poly.type === 'alphaPlayers' ||
        poly.type === 'bravoBullets' ||
        poly.type === 'bravoPlayers' ||
        poly.type === 'yellowBullets' ||
        poly.type === 'yellowPlayers' ||
        poly.type === 'greenBullets' ||
        poly.type === 'greenPlayers')
    ) {
      continue;
    }
    if (pointInPolyEdges(pos.x, pos.y, poly)) {
      if (bgTest(bgState, poly, w)) continue;
      const cp = closestPerpendicular(poly, pos);
      const px = cp.perp.x * cp.d;
      const py = cp.perp.y * cp.d;

      if (isFlag) {
        if (i === 1) {
          skeleton.pos[i].x = skeleton.oldPos[i].x;
          skeleton.pos[i].y = skeleton.oldPos[i].y;
        } else {
          const pdx = skeleton.pos[i].x - skeleton.oldPos[i].x;
          const pdy = skeleton.pos[i].y - skeleton.oldPos[i].y;
          const pdLen = Math.hypot(pdx, pdy);
          const plen = Math.hypot(px, py) || 1;
          const nx = px / plen;
          const ny = py / plen;
          skeleton.pos[i].x -= px;
          skeleton.pos[i].y -= py;
          skeleton.oldPos[i].x = skeleton.pos[i].x + nx * pdLen;
          skeleton.oldPos[i].y = skeleton.pos[i].y + ny * pdLen;
          if (i === 2 && holdingSpriteId === 0) {
            skeleton.forces[i].y -= 1;
          }
        }
      } else {
        skeleton.pos[i].x = skeleton.oldPos[i].x - px;
        skeleton.pos[i].y = skeleton.oldPos[i].y - py;
      }
      return true;
    }
  }
  return false;
}

/**
 * Exact OpenSoldat Things.pas:725-805 TThing.Update Verlet step for flags and dropped weapons.
 */
export function stepThingVerlet(
  skeleton: ParticleSystemState,
  isFlag: boolean,
  staticType: boolean,
  holdingSpriteId: number,
  polys: MapPoly[],
  bgState: BackgroundState,
  ownerTeam: TeamId = 0
): { staticType: boolean; collided: boolean } {
  if (staticType) return { staticType: true, collided: true };

  let collided = false;
  let collided2 = false;
  bgTestPrepare(bgState);

  for (let i = 1; i <= 4; i++) {
    if (!skeleton.active[i]) continue;
    if (holdingSpriteId > 0 && i !== 2) continue;

    if (isFlag) {
      if (i === 1) {
        const p = skeleton.pos[i];
        const hit =
          checkThingMapCollision(skeleton, true, i, p.x - 10, p.y - 8, holdingSpriteId, polys, bgState, ownerTeam) ||
          checkThingMapCollision(skeleton, true, i, p.x + 10, p.y - 8, holdingSpriteId, polys, bgState, ownerTeam) ||
          checkThingMapCollision(skeleton, true, i, p.x - 10, p.y, holdingSpriteId, polys, bgState, ownerTeam) ||
          checkThingMapCollision(skeleton, true, i, p.x + 10, p.y, holdingSpriteId, polys, bgState, ownerTeam);
        if (hit) {
          if (collided) collided2 = true;
          collided = true;
          skeleton.forces[2].y += FLAG_STAND_FORCEUP * GRAVITY;
        }
      } else {
        if (checkThingMapCollision(skeleton, true, i, skeleton.pos[i].x, skeleton.pos[i].y, holdingSpriteId, polys, bgState, ownerTeam)) {
          if (collided) collided2 = true;
          collided = true;
        }
      }
    } else {
      if (checkThingMapCollision(skeleton, false, i, skeleton.pos[i].x, skeleton.pos[i].y, holdingSpriteId, polys, bgState, ownerTeam)) {
        if (collided) collided2 = true;
        collided = true;
      }
    }
  }

  bgTestReset(bgState);
  doVerletStep(skeleton);

  let nextStatic: boolean = staticType;
  if (collided && collided2) {
    const d1 = Math.hypot(skeleton.pos[1].x - skeleton.oldPos[1].x, skeleton.pos[1].y - skeleton.oldPos[1].y);
    const d2 = Math.hypot(skeleton.pos[2].x - skeleton.oldPos[2].x, skeleton.pos[2].y - skeleton.oldPos[2].y);
    if ((d1 + d2) / 2 < MINMOVEDELTA) {
      nextStatic = true;
    }
  }

  if (isFlag && holdingSpriteId > 0) {
    skeleton.forces[2].y += FLAG_HOLDING_FORCEUP * GRAVITY;
  }

  return { staticType: nextStatic, collided };
}
