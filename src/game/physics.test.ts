import test from 'node:test';
import assert from 'node:assert/strict';
import { clearCustomMaps, registerCustomMap } from './maps';
import { clearPoObjectsForTest, setLoadedBotsForTest, setPoObjectForTest } from './assetPack';
import { parseBotFile } from './botParser';
import { parsePoFile } from './poParser';
import { makeBotIni, registerTestGostekFixtures } from './testFixtures';
registerTestGostekFixtures();
import {
  ARROW_RESIST,
  BACKGROUND_NORMAL,
  BACKGROUND_POLY_UNKNOWN,
  BACKGROUND_TRANSITION,
  BRUTAL_DEATH_HEALTH,
  BULLET_TIMEOUT,
  CROUCHRUNSPEED,
  DEFAULT_CONFIG,
  GRAVITY,
  JUMPDIRSPEED,
  JUMPSPEED,
  KIT_SCALE,
  M2BULLET_TIMEOUT,
  MAX_VELOCITY,
  PARA_GRAVITY_MULT,
  PARA_SCALE,
  PARA_VDAMPING,
  RUNSPEED,
  SPRITE_DAMPING,
  STANDSURFACECOEFX,
  STAT_GRAVITY_MULT,
  STAT_SCALE,
  STAT_VDAMPING,
} from './constants';
import { SoldatEngine, type InputState } from './engine';
import {
  closestPerpendicular,
  getPolyInNormals,
  pointInPolyEdges,
  pointLineDistance,
  polyBlocksBullet,
  polyBlocksPlayer,
} from './geometry';
import {
  ANIM_ID,
  ANIM_META,
  bgTest,
  bgTestBigPolyCenter,
  bgTestPrepare,
  bgTestReset,
  checkSpriteMapCollision,
  cloneParticleSystem,
  createBoxSkeleton,
  createFlagSkeleton,
  createGostekSkeleton,
  createParachuteSkeleton,
  createParticleSystem,
  createRifleSkeleton,
  createStationaryGunSkeleton,
  doEulerStepFor,
  doVerletStep,
  doVerletStepFor,
  getPlayerMoveAcc,
  makeConstraint,
  pointSolidProbe,
  stepParachuteSkeleton,
  stepPlayerPhysics,
  stepRagdollVerlet,
  stepThingVerlet,
  updateGostekJoints,
  type SpritePhysicsState,
} from './physics';
import type { MapDef, MapPoly } from './types';

function makePoly(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, type: MapPoly['type'] = 'normal', bounciness?: number): MapPoly {
  return {
    points: [{ x: x1, y: y1 }, { x: x2, y: y2 }, { x: x3, y: y3 }],
    type,
    fill: '#556',
    bounciness,
  };
}

function makeSpriteState(x: number, y: number, facing: 1 | -1 = 1): SpritePhysicsState {
  return {
    x,
    y,
    oldX: x,
    oldY: y,
    vx: 0,
    vy: 0,
    fx: 0,
    fy: 0,
    direction: facing,
    oldDirection: facing,
    onGround: false,
    onGroundPermanent: false,
    onGroundLastFrame: false,
    onGroundForLaw: false,
    onIce: false,
    standingPolyType: 'normal',
    positionMode: 0,
    jetsCount: 100,
    maxJets: 100,
    holdedThing: 0,
    team: 1,
    legsAnim: { id: ANIM_ID.STAND, currFrame: 1, count: 0 },
    bodyAnim: { id: ANIM_ID.STAND, currFrame: 1, count: 0 },
    bgState: { status: BACKGROUND_TRANSITION, polyIdx: BACKGROUND_POLY_UNKNOWN, testResult: false },
    prevPronePressed: false,
  };
}

const ZERO_CTRL = { left: false, right: false, up: false, down: false, prone: false, jet: false };

const DEFAULT_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  prone: false,
  jet: false,
  fire: false,
  fireJustPressed: false,
  grenade: false,
  grenadeJustReleased: false,
  reload: false,
  switchWeapon: false,
  dropWeapon: false,
  mouseX: 640,
  mouseY: 360,
  jumpJustPressed: false,
  twinAimActive: false,
  twinAimX: 0,
  twinAimY: 0,
};

test('Parts.pas Euler & Verlet integrators and Constraint satisfaction preserve exact OpenSoldat math', () => {
  // Euler check: GravityMultiplier=1, EDamping=0.99
  const eps = createParticleSystem(1, 1, 0.99, 0.99, 1);
  eps.pos[1] = { x: 100, y: 100 };
  eps.forces[1] = { x: 1.5, y: 0 };
  doEulerStepFor(eps, 1);
  assert.ok(Math.abs(eps.pos[1].x - 101.5) < 1e-6);
  assert.ok(Math.abs(eps.pos[1].y - (100 + GRAVITY)) < 1e-6);
  assert.ok(Math.abs(eps.velocity[1].x - 1.5 * 0.99) < 1e-6);
  assert.ok(Math.abs(eps.velocity[1].y - GRAVITY * 0.99) < 1e-6);

  // Verlet check & constraint distance maintenance
  const vps = createParticleSystem(2, 1, 0.99, 0.99, 1);
  vps.pos[1] = { x: 100, y: 100 };
  vps.oldPos[1] = { x: 100, y: 100 };
  vps.pos[2] = { x: 120, y: 100 };
  vps.oldPos[2] = { x: 120, y: 100 };
  vps.oneOverMass[1] = 0; // pin particle 1
  makeConstraint(vps, 1, 2, 20);
  vps.pos[2].x = 135; // stretch beyond restLength 20
  vps.oldPos[2].x = 135; // zero initial velocity so constraint pull is isolated
  doVerletStep(vps);
  const afterDist = Math.hypot(vps.pos[2].x - vps.pos[1].x, vps.pos[2].y - vps.pos[1].y);
  assert.ok(afterDist < 30, `Constraint must pull stretched particle back toward rest length 20, got ${afterDist}`);
});

test('PolyMap.pas PointLineDistance, PointInPolyEdges, and ClosestPerpendicular select nearest inward push vector', () => {
  const floorPoly = makePoly(0, 500, 1000, 500, 1000, 700, 'normal');
  const normals = getPolyInNormals(floorPoly);
  assert.equal(normals.length, 3);
  assert.equal(pointInPolyEdges(500, 505, floorPoly), true);
  assert.equal(pointInPolyEdges(500, 495, floorPoly), false);

  const d = pointLineDistance({ x: 0, y: 500 }, { x: 1000, y: 500 }, { x: 500, y: 504 });
  assert.ok(Math.abs(d - 4) < 1e-6);

  const cp = closestPerpendicular(floorPoly, { x: 500, y: 504 });
  assert.ok(Math.abs(cp.d) - 4 < 1e-3);
  assert.ok(Math.abs(cp.perp.y) > 0.9, 'Closest edge is the flat top floor edge (vertical normal)');
});

test('Spritest/Control SLIDELIMIT slope rest, STANDSURFACECOEF vs CROUCHMOVESURFACECOEF vs ICE vs BOUNCY', () => {
  const flatFloor = makePoly(0, 500, 1200, 500, 1200, 700, 'normal');
  const s = makeSpriteState(400, 498);

  // Settle onto floor
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(s, ZERO_CTRL, [flatFloor], false, i);
  }
  assert.equal(s.onGround, true);
  assert.equal(s.onGroundPermanent, true);
  assert.ok(Math.abs(s.vx) < 1e-4);
  assert.ok(s.y >= 495 && s.y <= 502);

  // Ice floor preserves sliding velocity much longer than normal stand surface
  const iceFloor = makePoly(0, 500, 1200, 500, 1200, 700, 'ice');
  const iceSprite = makeSpriteState(400, 498);
  iceSprite.vx = 3.0;
  for (let i = 0; i < 10; i++) {
    stepPlayerPhysics(iceSprite, ZERO_CTRL, [iceFloor], false, i);
  }
  assert.equal(iceSprite.onIce, true);
  assert.ok(iceSprite.vx > 2.2, `Ice should not apply STANDSURFACECOEFX (${STANDSURFACECOEFX}), got vx=${iceSprite.vx}`);

  // Bouncy poly reflects falling player upward cleanly
  const tramp = makePoly(0, 500, 1200, 500, 1200, 700, 'bouncy', 1.5);
  const bouncer = makeSpriteState(400, 496);
  bouncer.vy = 5.0;
  let bounced = false;
  stepPlayerPhysics(bouncer, ZERO_CTRL, [tramp], false, 0, {
    onBounce: () => {
      bounced = true;
    },
  });
  assert.equal(bounced, true);
  assert.ok(bouncer.vy < -2, `Bouncy poly must reverse vy upward, got ${bouncer.vy}`);

  // Crouch move speed vs stand run speed (SURFACECOEFX 0.97 beats CROUCHMOVESURFACECOEFX 0.85 over sustained steps)
  const runSprite = makeSpriteState(400, 498);
  const crouchSprite = makeSpriteState(400, 498);
  for (let i = 0; i < 40; i++) {
    stepPlayerPhysics(runSprite, { ...ZERO_CTRL, right: true }, [flatFloor], false, i);
    stepPlayerPhysics(crouchSprite, { ...ZERO_CTRL, right: true, down: true }, [flatFloor], false, i);
  }
  assert.ok(CROUCHRUNSPEED > RUNSPEED, 'Constants.pas defines CROUCHRUNSPEED = RUNSPEED / 0.6');
  assert.ok(runSprite.vx > crouchSprite.vx, 'Sustained running must outpace crouch-running due to surface friction');
});

test('JumpSide frames 4..10, Roll, ProneMove windows, GetUp jump cancel, and Jetpack backflip', () => {
  const flatFloor = makePoly(0, 500, 1500, 500, 1500, 700, 'normal');
  const s = makeSpriteState(400, 498, 1);
  for (let i = 0; i < 10; i++) stepPlayerPhysics(s, ZERO_CTRL, [flatFloor], false, i);

  // JumpSide: windup 3 frames, thrust frames 4..10
  for (let i = 0; i < 6; i++) {
    stepPlayerPhysics(s, { ...ZERO_CTRL, up: true, right: true }, [flatFloor], false, i);
  }
  assert.equal(s.legsAnim.id, ANIM_ID.JUMP_SIDE);
  assert.ok(s.vx > JUMPDIRSPEED * 0.5 && s.vy < -JUMPDIRSPEED * 0.5, 'JumpSide should propel horizontally and upward');

  // Jetpack + directional input opposite facing (or bothSides) during JumpSide triggers ROLL_BACK backflip!
  const forwardJet = {
    ...s,
    legsAnim: { ...s.legsAnim },
    bodyAnim: { ...s.bodyAnim },
    bgState: { ...s.bgState },
  };
  stepPlayerPhysics(forwardJet, { ...ZERO_CTRL, up: true, right: true, jet: true }, [flatFloor], false, 7);
  assert.notEqual(forwardJet.legsAnim.id, ANIM_ID.ROLL_BACK, 'Forward jet during JumpSide must not trigger ROLL_BACK');
  stepPlayerPhysics(s, { ...ZERO_CTRL, up: true, left: true, jet: true }, [flatFloor], false, 8);
  assert.equal(s.legsAnim.id, ANIM_ID.ROLL_BACK);
  assert.equal(s.bodyAnim.id, ANIM_ID.ROLL_BACK);

  // Crouch + Run -> Roll
  const roller = makeSpriteState(400, 498, 1);
  for (let i = 0; i < 10; i++) stepPlayerPhysics(roller, ZERO_CTRL, [flatFloor], false, i);
  for (let i = 0; i < 8; i++) stepPlayerPhysics(roller, { ...ZERO_CTRL, right: true }, [flatFloor], false, i);
  stepPlayerPhysics(roller, { ...ZERO_CTRL, right: true, down: true }, [flatFloor], false, 9);
  assert.equal(roller.legsAnim.id, ANIM_ID.ROLL);

  // Prone -> ProneMove -> GetUp -> early cancel Jump
  const proner = makeSpriteState(400, 498, 1);
  for (let i = 0; i < 5; i++) stepPlayerPhysics(proner, ZERO_CTRL, [flatFloor], false, i);
  for (let i = 0; i < 30; i++) stepPlayerPhysics(proner, { ...ZERO_CTRL, prone: true }, [flatFloor], false, i);
  assert.equal(proner.positionMode, 2);
  stepPlayerPhysics(proner, { ...ZERO_CTRL, prone: true, right: true }, [flatFloor], false, 31);
  assert.equal(proner.legsAnim.id, ANIM_ID.PRONE_MOVE);
  // Release prone -> GET_UP starting at frame 9
  stepPlayerPhysics(proner, ZERO_CTRL, [flatFloor], false, 32);
  assert.equal(proner.legsAnim.id, ANIM_ID.GET_UP);
  // Advance to > 20 then press up + right -> cancel directly into JUMP_SIDE
  for (let i = 0; i < 13; i++) stepPlayerPhysics(proner, ZERO_CTRL, [flatFloor], false, 33 + i);
  stepPlayerPhysics(proner, { ...ZERO_CTRL, up: true, right: true }, [flatFloor], false, 50);
  assert.equal(proner.legsAnim.id, ANIM_ID.JUMP_SIDE);
});

test('PolyMap.pas backgroundWall (24) vs backgroundTransition (25) TBackgroundState transition gate', () => {
  const bgWall = makePoly(100, 100, 300, 100, 300, 300, 'backgroundWall');
  const bgTrans = makePoly(300, 100, 500, 100, 500, 300, 'backgroundTransition');
  const polys = [bgWall, bgTrans];

  // Bullets ignore background walls & transitions, players only pass when inside transition
  assert.equal(polyBlocksBullet(bgWall, 1), false);
  assert.equal(polyBlocksBullet(bgTrans, 1), false);
  assert.equal(polyBlocksPlayer(bgWall, 1, false, false), true);
  assert.equal(polyBlocksPlayer(bgWall, 1, false, true), false);

  const bgState = { status: BACKGROUND_NORMAL, polyIdx: -1, testResult: false };
  bgTestPrepare(bgState);
  assert.equal(bgTest(bgState, bgWall, 0), false, 'Cannot enter backgroundWall without transition state');

  // Entering transition switches status to BACKGROUND_TRANSITION, unlocking bgWall
  bgTestPrepare(bgState);
  assert.equal(bgTest(bgState, bgTrans, 1), true);
  assert.equal(bgState.status, BACKGROUND_TRANSITION);
  bgTestBigPolyCenter(bgState, { x: 200, y: 200 }, polys);
  assert.equal(bgTest(bgState, bgWall, 0), true, 'Unlocked backgroundWall lets player pass');

  // Leaving both resets back to BACKGROUND_NORMAL
  bgTestPrepare(bgState);
  bgTestReset(bgState);
  assert.equal(bgState.status, BACKGROUND_NORMAL);
});

test('Realistic fall damage triggers strictly above vy > 3.5', () => {
  const floor = makePoly(0, 500, 1000, 500, 1000, 700, 'normal');
  const gentle = makeSpriteState(400, 497);
  gentle.vy = 3.0;
  let fellHardGentle = false;
  stepPlayerPhysics(gentle, ZERO_CTRL, [floor], true, 0, {
    onRealisticFallDamage: () => {
      fellHardGentle = true;
    },
  });
  assert.equal(fellHardGentle, false);

  const hard = makeSpriteState(400, 495);
  hard.vy = 6.0;
  let recordedVy = 0;
  stepPlayerPhysics(hard, ZERO_CTRL, [floor], true, 0, {
    onRealisticFallDamage: (v) => {
      recordedVy = v;
    },
  });
  assert.ok(recordedVy > 3.5, `Expected realistic fall damage callback above 3.5, got ${recordedVy}`);
});

test('Verlet Flag, DroppedWeapon, and Ragdoll severing + CheckThingCollision bullet impulse work 1:1', () => {
  clearCustomMaps();
  const botProfile = parseBotFile(
    makeBotIni({ name: 'PhysBot', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'PhysBot.bot'
  );
  setLoadedBotsForTest([botProfile]);

  const physMap: MapDef = {
    id: 'phys_test',
    name: 'Phys Test',
    subtitle: 'Test',
    modes: ['ctf', 'dm'],
    width: 1400,
    height: 800,
    theme: { skyTop: '#112', skyBottom: '#223', weather: 'none' },
    polys: [makePoly(0, 500, 1400, 500, 1400, 760, 'normal')],
    spawns: [{ x: 300, y: 496, team: 1 }, { x: 900, y: 496, team: 2 }],
    flagSpawns: { alpha: { x: 250, y: 496 }, bravo: { x: 950, y: 496 } },
    pickups: [],
  };
  registerCustomMap(physMap);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'phys_test', mode: 'ctf', playerTeam: 1, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'phys_test', mode: 'ctf', playerTeam: 1, botCount: 1 });
  const me = eng.getMyPlayer()!;
  assert.ok(me.skeleton && me.skeleton.count === 24, 'Player initialized with 24-particle Gostek skeleton');

  // Test Flag Verlet settling & bullet impulse (CheckThingCollision)
  const alphaFlag = eng.flags.find((f) => f.team === 1)!;
  assert.ok(alphaFlag.skeleton && alphaFlag.skeleton.count === 4);
  alphaFlag.staticType = false;
  eng.bullets.push({
    id: 9001,
    ownerId: me.id,
    ownerTeam: me.team,
    weaponId: 'ak74',
    style: 'plain',
    x: alphaFlag.skeleton.pos[2].x + 2,
    y: alphaFlag.skeleton.pos[2].y,
    px: alphaFlag.skeleton.pos[2].x - 10,
    py: alphaFlag.skeleton.pos[2].y,
    startX: 0,
    startY: 0,
    degradeCount: 0,
    vx: 12,
    vy: -2,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0.01376,
    bink: 0,
    baseSpeed: 12,
    drag: 0.99,
    timeout: 55,
    maxTimeout: 60,
    bounces: 0,
    trail: [],
  });
  const beforeFlagTopX = alphaFlag.skeleton.pos[2].x;
  eng.step(DEFAULT_INPUT);
  // Exact Bullets.pas:2046: (12 * 0.99) * (0.01376 * 9) ~= 1.47px (not raw vx * 9!)
  assert.ok(
    alphaFlag.skeleton.pos[2].x > beforeFlagTopX + 1.0 && alphaFlag.skeleton.pos[2].x < beforeFlagTopX + 3.0,
    `Bullet CheckThingCollision must push flag by velDiff * push * THING_PUSH_MULTIPLIER, got delta=${alphaFlag.skeleton.pos[2].x - beforeFlagTopX}`
  );
  const pushedBullet = eng.bullets.find((bul) => bul.id === 9001);
  assert.ok(
    pushedBullet?.thingCollisions?.some((tc) => tc.thingId === -(alphaFlag.team + 1) && tc.cooldownEnd > eng.ticks),
    'Per-bullet thingCollisions cooldown must activate after bullet push (Bullets.pas:2021-2040)'
  );

  // Dropped weapon Verlet spin & rest
  me.activeSlot = 'primary';
  eng.droppedWeapons = [];
  me.invulnTimer = 0;
  const dropInput = { ...DEFAULT_INPUT, mouseX: 1100, mouseY: 360 };
  for (let i = 0; i < 18; i++) eng.step({ ...dropInput, dropWeapon: true });
  assert.equal(eng.droppedWeapons.length, 0, 'Gun must not drop before ThrowWeapon frame 19');
  eng.step({ ...dropInput, dropWeapon: true });
  assert.equal(eng.droppedWeapons.length, 1);
  const dw = eng.droppedWeapons[0];
  assert.ok(dw.skeleton && dw.skeleton.count === 2);
  const startY = dw.y;
  let maxY = startY;
  for (let i = 0; i < 40; i++) {
    eng.step(dropInput);
    if (dw.y > maxY) maxY = dw.y;
  }
  assert.ok(maxY > startY + 2, `Dropped weapon should fall toward floor under Verlet gravity (startY=${startY}, maxY=${maxY}, endY=${dw.y})`);

  // Brutal death ragdoll severs [2, 4, 20, 21, 23] constraints & steps Verlet skeleton
  me.alive = true;
  me.health = 50;
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(me, 600, 0, 'm79', 'head', me.x, me.y - 25, true);
  assert.equal(me.alive, false);
  assert.ok(me.health <= BRUTAL_DEATH_HEALTH);
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.ok(rag.skeleton);
  for (const idx of [2, 4, 20, 21, 23]) {
    assert.equal(rag.skeleton.constraints[idx].active, false, `Constraint ${idx} must be severed on brutal death`);
  }
  const headPreY = rag.skeleton.pos[12].y;
  for (let i = 0; i < 15; i++) eng.step(DEFAULT_INPUT);
  assert.notEqual(rag.skeleton.pos[12].y, headPreY, 'Ragdoll skeleton must move under Verlet integration');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Direct stepRagdollVerlet, stepThingVerlet, and createRifleSkeleton stay grounded without NaNs', () => {
  const floor = [makePoly(0, 500, 1000, 500, 1000, 700, 'normal')];
  const bg = { status: BACKGROUND_TRANSITION, polyIdx: BACKGROUND_POLY_UNKNOWN, testResult: false };

  const ragSk = cloneParticleSystem(createGostekSkeleton(300, 480, 1));
  for (let i = 0; i < 30; i++) {
    stepRagdollVerlet(ragSk, 1, floor, bg);
  }
  assert.ok(Number.isFinite(ragSk.pos[8].y));
  assert.ok(ragSk.pos[8].y <= 505, 'Ragdoll must settle onto floor instead of falling through');

  const flagSk = createFlagSkeleton(300, 495, 1);
  for (let i = 0; i < 20; i++) {
    stepThingVerlet(flagSk, true, false, 0, floor, bg);
  }
  assert.ok(flagSk.pos[2].y < flagSk.pos[1].y, 'Flag pole top particle[2] must stay upright above handle particle[1]');

  const gunSk = createRifleSkeleton(300, 470, 'ak74', 2, -2, 1, 0, false);
  let state = { staticType: false, collided: false };
  for (let i = 0; i < 80; i++) {
    state = stepThingVerlet(gunSk, false, state.staticType, 0, floor, bg);
  }
  assert.ok(Number.isFinite(gunSk.pos[1].x) && Number.isFinite(gunSk.pos[1].y));
  assert.ok(gunSk.pos[1].y >= 490 && gunSk.pos[1].y <= 506);
});

test('Upstream Anims.pas skokwbok/IDs, Control.pas GetUp->Run, Sprites.pas Parachute, Things.pas exclusions, and Bullets.pas explosion impulses', () => {
  // 1. Anims.pas:192 JumpSide .poa filename & IDs 25..33, 35, 43
  assert.equal(ANIM_META[ANIM_ID.JUMP_SIDE].poaName, 'skokwbok');
  assert.equal(ANIM_META[ANIM_ID.VICTORY].poaName, 'cieszy');
  assert.equal(ANIM_META[ANIM_ID.OWN].poaName, 'rucha');
  assert.equal(ANIM_META[ANIM_ID.MERCY].speed, 3);

  // 2. Control.pas:928-955 GetUp end transitions straight to RUN/RUN_BACK when movement held
  const flatFloor = [makePoly(0, 500, 1200, 500, 1200, 700, 'normal')];
  const getter = makeSpriteState(400, 498, 1);
  getter.onGround = true;
  getter.positionMode = 2;
  getter.legsAnim = { id: ANIM_ID.GET_UP, currFrame: 24, count: 0 };
  getter.bodyAnim = { id: ANIM_ID.GET_UP, currFrame: 24, count: 0 };
  stepPlayerPhysics(getter, { ...ZERO_CTRL, right: true }, flatFloor, false, 0);
  assert.equal(getter.legsAnim.id, ANIM_ID.RUN);
  assert.equal(getter.bodyAnim.id, ANIM_ID.STAND);
  assert.equal(getter.positionMode, 0);

  // 3. Sprites.pas:1336 Parachute sets fy = PARA_SPEED after ControlSprite for next Euler tick (GRAVITY + PARA_SPEED = 0.03)
  const normalDrop = makeSpriteState(400, 100, 1);
  const paraDrop = makeSpriteState(400, 100, 1);
  paraDrop.hasParachute = true;
  stepPlayerPhysics(normalDrop, ZERO_CTRL, [], false, 0);
  stepPlayerPhysics(paraDrop, ZERO_CTRL, [], false, 0);
  stepPlayerPhysics(normalDrop, ZERO_CTRL, [], false, 1);
  stepPlayerPhysics(paraDrop, ZERO_CTRL, [], false, 1);
  const normalDelta = normalDrop.vy;
  const paraDelta = paraDrop.vy;
  assert.ok(paraDelta < normalDelta, `Parachute vy=${paraDelta} must fall slower than normal vy=${normalDelta}`);
  assert.ok(Math.abs(paraDrop.fy - (-0.03)) < 1e-6, `Parachute must hold fy = PARA_SPEED (-0.03), got ${paraDrop.fy}`);

  // 4. Things.pas:1379-1387 checkThingMapCollision skips onlyPlayers/flaggerCollides and team polys for flags
  const bg = { status: BACKGROUND_TRANSITION, polyIdx: BACKGROUND_POLY_UNKNOWN, testResult: false };
  const alphaWall = makePoly(0, 490, 600, 490, 600, 600, 'alphaPlayers');
  const onlyPlayersWall = makePoly(0, 490, 600, 490, 600, 600, 'onlyPlayers');
  const flagSk = createFlagSkeleton(300, 495, 1);
  const flagRes = stepThingVerlet(flagSk, true, false, 0, [alphaWall, onlyPlayersWall], bg);
  assert.equal(flagRes.collided, false, 'Flag must ignore alphaPlayers and onlyPlayers polygons');

  // 5. Bullets.pas:2560-2616 Explosion pushes ragdolls and things (setting staticType = false)
  clearCustomMaps();
  setLoadedBotsForTest([]);
  const arena: MapDef = {
    id: 'expl_thing_test',
    name: 'Expl Thing Test',
    subtitle: 'Test',
    modes: ['ctf'],
    width: 1200,
    height: 800,
    theme: { skyTop: '#112', skyBottom: '#223', weather: 'none' },
    polys: flatFloor,
    spawns: [{ x: 200, y: 496, team: 1 }],
    flagSpawns: { alpha: { x: 400, y: 496 }, bravo: { x: 900, y: 496 } },
    pickups: [],
  };
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'expl_thing_test', mode: 'ctf', playerTeam: 1, botCount: 0 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'expl_thing_test', mode: 'ctf', playerTeam: 1, botCount: 0 });
  const flag = eng.flags.find((f) => f.team === 1)!;
  flag.staticType = true;
  const ragSk = cloneParticleSystem(createGostekSkeleton(420, 490, 1));
  eng.ragdolls.push({
    x: 420, y: 472, vx: 0, vy: 0, rot: 0, vrot: 0, facing: 1,
    shirtColor: '#f00', pantsColor: '#00f', skinColor: '#eca', hairColor: '#000',
    headStyle: 'none', helmetOn: false, team: 1, life: 0, maxLife: 600, onGround: true,
    brutal: false, headLost: false, skeleton: ragSk,
  });
  const ragOldXBefore = ragSk.oldPos[8].x;
  const flagOldXBefore = flag.skeleton!.oldPos[1].x;
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(390, 490, 85, 1500, 0, 'fragnade', false);
  assert.equal(flag.staticType, false, 'Explosion must unpin static flag');
  assert.ok(flag.skeleton!.oldPos[1].x < flagOldXBefore, 'Flag oldPos must shift toward explosion so Verlet launches away');
  assert.ok(ragSk.oldPos[8].x < ragOldXBefore, 'Ragdoll oldPos must shift toward explosion so Verlet launches away');
  clearCustomMaps();
});

test('Upstream Control.pas Up+Right air force, Roll exit parity, Bullets.pas flame stick/split, and fragnade ExplosionHit modifiers', () => {
  // 1. Control.pas:1817-1911: holding Up+Right while airborne (not in JumpSide 4..10) does NOT apply FLYSPEED
  const air = makeSpriteState(400, 100, 1);
  air.onGround = false;
  air.legsAnim = { id: ANIM_ID.FALL, currFrame: 1, count: 0 };
  stepPlayerPhysics(air, { ...ZERO_CTRL, up: true, right: true }, [], false, 0);
  assert.equal(air.vx, 0, 'Airborne Up+Right in Fall must not inject FLYSPEED');

  // 2. Control.pas:2069-2115: Roll exit when onGround && !down resets bodyAnim to STAND without forcing legsAnim to RUN/STAND
  const flatFloor = [makePoly(0, 500, 1200, 500, 1200, 700, 'normal')];
  const roller = makeSpriteState(400, 498, 1);
  roller.onGround = true;
  const rollFrames = ANIM_META[ANIM_ID.ROLL].numFrames;
  roller.bodyAnim = { id: ANIM_ID.ROLL, currFrame: rollFrames, count: 0 };
  roller.legsAnim = { id: ANIM_ID.ROLL, currFrame: rollFrames, count: 0 };
  stepPlayerPhysics(roller, { ...ZERO_CTRL, right: true }, flatFloor, false, 0);
  assert.equal(roller.bodyAnim.id, ANIM_ID.STAND);
  assert.equal(roller.legsAnim.id, ANIM_ID.ROLL);

  // 3. Bullets.pas:1816-1849: flame sticks to target, matches velocity, splits & deals hitMultiply when timeout < 3
  clearCustomMaps();
  const botProfile = parseBotFile(
    makeBotIni({ name: 'FlameBot', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'FlameBot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const arena: MapDef = {
    id: 'flame_expl_test',
    name: 'Flame Expl Test',
    subtitle: 'Test',
    modes: ['dm'],
    width: 1200,
    height: 800,
    theme: { skyTop: '#112', skyBottom: '#223', weather: 'none' },
    polys: flatFloor,
    spawns: [{ x: 100, y: 496, team: 0 }, { x: 400, y: 496, team: 0 }],
    pickups: [],
  };
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'flame_expl_test', mode: 'dm', playerTeam: 0, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'flame_expl_test', mode: 'dm', playerTeam: 0, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.alive = true;
  bot.health = 150;
  bot.vest = 0;
  bot.invulnTimer = 0;
  bot.x = 400;
  bot.y = 496;
  bot.vx = 2.0;
  bot.vy = 0;
  eng.bullets = [
    {
      id: 9801,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'flamer',
      style: 'flame',
      x: 400,
      y: 476,
      px: 392,
      py: 476,
      startX: 350,
      startY: 476,
      degradeCount: 0,
      vx: 8,
      vy: 0,
      hitMultiply: 19,
      modHead: 1.15,
      modChest: 1.0,
      modLegs: 0.9,
      push: 0.016,
      bink: 0,
      baseSpeed: 10.5,
      drag: 0.99,
      timeout: 2, // Bullets.pas:631 checks TimeOut < 3 before Dec(TimeOut) at line 652
      maxTimeout: 32,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  const flameBullets = eng.bullets.filter((bl) => bl.style === 'flame');
  assert.equal(flameBullets.length, 2, 'Flame bullet must stick and spawn 1 child flame on hit when timeout < 3');
  const parentFlame = flameBullets.find((bl) => bl.id === 9801)!;
  assert.equal(parentFlame.bounces, 1);
  assert.equal(parentFlame.timeout, 30, 'Bullets.pas:1836 sets TimeOut:=31, then line 652 decrements to 30');
  assert.ok(Math.abs(bot.health - (150 - 19)) < 1e-6, `Flame hit must deal hitMultiply (19) damage, got health=${bot.health}`);

  // 4. Bullets.pas:2448-2462: fragnade explosion uses FRAGGRENADE modifiers (1/1/1), not M79 (1.15/1.0/0.9)
  bot.alive = true;
  bot.health = 150;
  bot.vest = 0;
  bot.invulnTimer = 0;
  bot.x = 400;
  bot.y = 496;
  const bodyParts = (eng as unknown as { getBodyParts: (pl: typeof bot) => Array<{ id: number; x: number; y: number }> }).getBodyParts(bot);
  const headPart = bodyParts.reduce((top, pt) => (pt.y < top.y ? pt : top), bodyParts[0]);
  const dHead = 20;
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(headPart.x, headPart.y - dHead, 85, 1500, me.id, 'fragnade', false);
  const expectedFragDmg = (1 / (dHead + 1)) * 1500 * 1.0;
  const actualFragDmg = 150 - bot.health;
  assert.ok(
    Math.abs(actualFragDmg - expectedFragDmg) < 0.5,
    `Fragnade must use modHead=1.0 (expected ${expectedFragDmg.toFixed(2)}), got ${actualFragDmg.toFixed(2)}`
  );

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Upstream Things.pas weapon skeletons, Bullets.pas wall-before-sprite occlusion, arrow timeout/no-pushback, and fragnade dual probe', () => {
  // 1. Exact Things.pas:223-376 & Anims.pas:411-421 skeleton constants
  const colt = createRifleSkeleton(0, 0, 'colt');
  assert.equal(colt.vDamping, 0.994);
  assert.equal(colt.gravityMultiplier, 1.05);
  assert.ok(Math.abs(colt.constraints[0].restLength - 4.0 * 1.0) < 1e-6);

  const eagle = createRifleSkeleton(0, 0, 'eagle');
  assert.equal(eagle.vDamping, 0.996);
  assert.equal(eagle.gravityMultiplier, 1.09);

  const minigun = createRifleSkeleton(0, 0, 'minigun');
  assert.equal(minigun.vDamping, 0.991);
  assert.equal(minigun.gravityMultiplier, 1.4);
  assert.ok(Math.abs(minigun.constraints[0].restLength - 4.0 * 5.5) < 1e-6);

  const bow = createRifleSkeleton(0, 0, 'bow');
  assert.equal(bow.vDamping, 0.996);
  assert.equal(bow.gravityMultiplier, 0.65);
  assert.ok(Math.abs(bow.constraints[0].restLength - 4.0 * 5.0) < 1e-6);

  const botProfile = parseBotFile(
    makeBotIni({ name: 'WallTarget', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'WallTarget.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const arena: MapDef = {
    id: 'wall_occlude_test',
    name: 'Wall Occlude',
    subtitle: 'Test',
    modes: ['dm'],
    width: 1000,
    height: 800,
    theme: { skyTop: '#222', skyBottom: '#111', weather: 'none' },
    polys: [
      { points: [{ x: 0, y: 500 }, { x: 1000, y: 500 }, { x: 1000, y: 600 }, { x: 0, y: 600 }], type: 'normal', color: '#444' },
      // Thin vertical wall between bullet spawn (350) and bot (420)
      { points: [{ x: 380, y: 400 }, { x: 392, y: 400 }, { x: 392, y: 500 }, { x: 380, y: 500 }], type: 'normal', color: '#666' },
      // Thin ledge at y=460..464 for fragnade (x, y - 2) probe check
      { points: [{ x: 540, y: 460 }, { x: 580, y: 460 }, { x: 580, y: 464 }, { x: 540, y: 464 }], type: 'normal', color: '#666' },
    ],
    spawns: [{ x: 200, y: 480, team: 0 }, { x: 420, y: 480, team: 0 }],
    pickups: [],
  };
  registerCustomMap(arena);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'wall_occlude_test', mode: 'dm', playerTeam: 0, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'wall_occlude_test', mode: 'dm', playerTeam: 0, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.alive = true;
  me.x = 200;
  me.y = 496;
  me.invulnTimer = 0;
  bot.x = 420;
  bot.y = 496;
  bot.vx = 0;
  bot.vy = 0;
  bot.health = 150;
  bot.vest = 0;
  bot.invulnTimer = 0;

  // 2. Bullets.pas:594-649: fast bullet crossing thin wall must NOT hit player behind the wall
  eng.bullets = [
    {
      id: 9901,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'barrett',
      style: 'plain',
      x: 350,
      y: 478,
      px: 350,
      py: 478,
      startX: 340,
      startY: 478,
      hitSpotX: 340,
      hitSpotY: 478,
      degradeCount: 0,
      vx: 100,
      vy: 0,
      hitMultiply: 4.5,
      modHead: 1.5,
      modChest: 1,
      modLegs: 0.75,
      push: 0.05,
      bink: 0,
      baseSpeed: 55,
      drag: 1,
      timeout: 500,
      maxTimeout: 600,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  assert.equal(bot.health, 150, 'Bullet must stop on wall before hitting player behind it');
  assert.equal(eng.bullets.some((b) => b.id === 9901), false);

  // 3. Bullets.pas:1453 & 1593-1595: expired arrow (timeout <= ARROW_RESIST) skips sprite hit; active arrow applies 0 pushback
  bot.x = 600;
  bot.y = 496;
  bot.vx = 0;
  bot.vy = 0;
  bot.health = 150;
  eng.bullets = [
    {
      id: 9902,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'bow',
      style: 'arrow',
      x: 590,
      y: 478,
      px: 590,
      py: 478,
      startX: 500,
      startY: 478,
      hitSpotX: 500,
      hitSpotY: 478,
      degradeCount: 0,
      vx: 20,
      vy: 0,
      hitMultiply: 1.2,
      modHead: 1.2,
      modChest: 1,
      modLegs: 0.9,
      push: 0.0148,
      bink: 0,
      baseSpeed: 21,
      drag: 1,
      timeout: ARROW_RESIST,
      maxTimeout: 600,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  assert.equal(bot.health, 150, 'Arrow with timeout <= ARROW_RESIST must not damage players');

  bot.vx = 0;
  bot.vy = 0;
  eng.bullets = [
    {
      id: 9903,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'bow',
      style: 'arrow',
      x: 590,
      y: 478,
      px: 590,
      py: 478,
      startX: 500,
      startY: 478,
      hitSpotX: 500,
      hitSpotY: 478,
      degradeCount: 0,
      vx: 20,
      vy: 0,
      hitMultiply: 1.2,
      modHead: 1.2,
      modChest: 1,
      modLegs: 0.9,
      push: 0.0148,
      bink: 0,
      baseSpeed: 21,
      drag: 1,
      timeout: ARROW_RESIST + 50,
      maxTimeout: 600,
      bounces: 0,
      trail: [],
    },
  ];
  (eng as unknown as { updateBullets: () => void }).updateBullets();
  assert.ok(bot.health < 150, 'Active arrow must damage player');
  assert.equal(bot.vx, 0, 'Arrow hit must not apply BulletPush knockback');

  // 4. Bullets.pas:599-600: fragnade probes (x, y - 2) for map collision
  eng.bullets = [
    {
      id: 9904,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 560,
      y: 466.5,
      px: 560,
      py: 466.5,
      startX: 560,
      startY: 466.5,
      hitSpotX: 560,
      hitSpotY: 466.5,
      degradeCount: 0,
      vx: 0,
      vy: -1.0,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 100,
      maxTimeout: 150,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  const fragAfter = eng.bullets.find((b) => b.id === 9904);
  assert.ok(fragAfter && fragAfter.bounces === 1, 'Fragnade must detect ledge at (x, y - 2) and bounce');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Zero invented physics: bouncy=0 fallback removed, jetpack Fall anim, parachute overrides jump, and exact HEADCHOP ragdoll handoff', () => {
  // 1. Sprites.pas:2792 & PolyMap.pas:236: bouncy poly without bounciness uses 0 (no invented 1.35 fallback)
  const zeroBouncePoly = makePoly(0, 500, 1000, 500, 1000, 700, 'bouncy', 0);
  const bouncer = makeSpriteState(400, 498, 1);
  bouncer.vy = 5;
  checkSpriteMapCollision(bouncer, 400, 498, 0, [zeroBouncePoly], ZERO_CTRL, false, 0);
  assert.ok(Math.abs(bouncer.vy - 5) < 1e-6, `bouncy with bounciness=0 must scale Perp by 0 (got vy=${bouncer.vy})`);

  // 2. Control.pas:377-380: jetpack switches legsAnim to FALL when not in GET_UP/ROLL/ROLL_BACK
  const jetter = makeSpriteState(400, 300, 1);
  jetter.legsAnim = { id: ANIM_ID.RUN, currFrame: 1, count: 0 };
  jetter.jetsCount = 50;
  stepPlayerPhysics(jetter, { ...ZERO_CTRL, jet: true }, [], false, 0);
  assert.equal(jetter.legsAnim.id, ANIM_ID.FALL, 'Jetpack must set legsAnim to FALL');

  // 3. Sprites.pas:1336: parachute overwrites upward fy set by ControlSprite
  const paraJet = makeSpriteState(400, 300, 1);
  paraJet.hasParachute = true;
  paraJet.jetsCount = 50;
  stepPlayerPhysics(paraJet, { ...ZERO_CTRL, jet: true }, [], false, 0);
  assert.ok(Math.abs(paraJet.fy - (-0.03)) < 1e-6, 'Parachute must overwrite jetpack fy with PARA_SPEED');

  // 4. Sprites.pas:1975-2053: HEADCHOP_DEATH on head severs only constraint 20 (not brutal 2/4/21/23) and adds zero random ragdoll kick
  const botProfile = parseBotFile(
    makeBotIni({ name: 'ChopTarget', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'ChopTarget.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const arena: MapDef = {
    id: 'headchop_parity',
    name: 'Headchop Parity',
    subtitle: 'Test',
    modes: ['dm'],
    width: 1000,
    height: 800,
    theme: { skyTop: '#222', skyBottom: '#111', weather: 'none' },
    polys: [makePoly(0, 500, 1000, 500, 1000, 700, 'normal')],
    spawns: [{ x: 200, y: 496, team: 0 }, { x: 420, y: 496, team: 0 }],
    pickups: [],
  };
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'headchop_parity', mode: 'dm', playerTeam: 0, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'headchop_parity', mode: 'dm', playerTeam: 0, botCount: 1 });
  const bot = eng.players.find((p) => p.isBot)!;
  bot.alive = true;
  bot.vest = 0;
  bot.health = 10;
  bot.invulnTimer = 0;
  bot.vx = 1.5;
  bot.vy = 0.5;
  const preHeadX = bot.skeleton!.pos[12].x;
  const preHeadOldX = bot.skeleton!.oldPos[12].x;
  // Deal 120 -> health = -110 (HEADCHOP_DEATH range: -90 >= h > -400)
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 120, 0, 'ak74', 'head', bot.x, bot.y - 25, false);
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.equal(rag.brutal, false, 'HEADCHOP_DEATH must not be marked brutal');
  assert.equal(rag.headLost, true, 'HEADCHOP_DEATH on head must mark headLost');
  assert.equal(rag.skeleton!.constraints[20].active, false, 'HEADCHOP_DEATH on head must sever constraint 20');
  for (const idx of [2, 4, 21, 23]) {
    assert.equal(rag.skeleton!.constraints[idx].active, true, `HEADCHOP_DEATH must keep constraint ${idx} intact`);
  }
  assert.equal(rag.skeleton!.pos[12].x, preHeadX, 'Ragdoll head pos must not have invented random scatter');
  assert.equal(rag.skeleton!.oldPos[12].x, preHeadOldX, 'Ragdoll head oldPos must not have invented random kick');
  assert.equal(rag.vx, 1.5);
  assert.equal(rag.vy, 0.5);

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Upstream parity audit: bouncy fall immunity, parachute legs guard, lava tick split, backflip fuel, explosion brutal, and no vx deadzone', () => {
  // 1. Sprites.pas:2682: realistic fall damage is skipped on bouncy polygons
  const bouncyFloor = makePoly(0, 500, 1000, 500, 1000, 700, 'bouncy', 0.8);
  const sFall = makeSpriteState(400, 498, 1);
  sFall.vy = 6.0;
  let fallDmgCalled = false;
  checkSpriteMapCollision(sFall, 400, 498, 0, [bouncyFloor], ZERO_CTRL, true, 0, {
    onRealisticFallDamage: () => {
      fallDmgCalled = true;
    },
  });
  assert.equal(fallDmgCalled, false, 'Realistic fall damage must not trigger on bouncy polygons');

  // 2. Control.pas:1927-1968: parachuting skips RUN/RUN_BACK legs animation
  const sPara = makeSpriteState(400, 200, 1);
  sPara.hasParachute = true;
  sPara.legsAnim = { id: ANIM_ID.FALL, currFrame: 1, count: 0 };
  stepPlayerPhysics(sPara, { ...ZERO_CTRL, right: true }, [], false, 0);
  assert.equal(sPara.legsAnim.id, ANIM_ID.FALL, 'Parachuting must not switch legsAnim to RUN');

  // 3. Sprites.pas:3108-3126: lava damage tick calls onHurt(5, false) and spark tick calls onHurt(0, true)
  const origRandom = Math.random;
  Math.random = () => 0; // force both Random(10)===0 and Random(3)===0
  const calls: Array<{ amount: number; isLava: boolean }> = [];
  const sLava = makeSpriteState(400, 498, 1);
  sLava.vy = 5;
  const lavaPoly = makePoly(0, 500, 1000, 500, 1000, 700, 'lava');
  checkSpriteMapCollision(sLava, 400, 498, 0, [lavaPoly], ZERO_CTRL, false, 0, {
    onHurt: (amount, isLava) => calls.push({ amount, isLava }),
  });
  Math.random = origRandom;
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { amount: 5, isLava: false });
  assert.deepEqual(calls[1], { amount: 0, isLava: true });

  // 4-6. Engine checks: backflip at 0 fuel, no recharge while holding jet, no vx deadzone, no forced brutal explosion
  const botProfile = parseBotFile(
    makeBotIni({ name: 'ExpTarget', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'ExpTarget.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const arena: MapDef = {
    id: 'audit_parity',
    name: 'Audit Parity',
    subtitle: 'Test',
    modes: ['dm'],
    width: 1000,
    height: 800,
    theme: { skyTop: '#222', skyBottom: '#111', weather: 'none' },
    polys: [makePoly(0, 500, 1000, 500, 1000, 700, 'normal')],
    spawns: [{ x: 200, y: 496, team: 0 }, { x: 400, y: 496, team: 0 }],
    pickups: [],
  };
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'audit_parity', mode: 'dm', playerTeam: 0, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'audit_parity', mode: 'dm', playerTeam: 0, botCount: 1 });
  const me = eng.players.find((p) => !p.isBot)!;
  const bot = eng.players.find((p) => p.isBot)!;
  me.invulnTimer = 0;
  me.x = 200;
  me.y = 300;
  me.onGround = false;
  me.jetFuel = 0;
  me.legsAnimId = ANIM_ID.JUMP_SIDE;
  me.legsAnimFrame = 5;
  me.bodyAnimId = ANIM_ID.STAND;
  eng.step({
    left: true, right: false, up: false, down: false, prone: false, jet: true,
    fire: false, grenade: false, reload: false, switchWeapon: false, dropWeapon: false,
    mouseX: 800, mouseY: 300,
  });
  assert.equal(me.legsAnimId, ANIM_ID.ROLL_BACK, 'Backflip must trigger even at 0 jet fuel');
  assert.equal(me.jetFuel, 0, 'Holding jet at 0 fuel must not recharge jetFuel');

  // Verify no invented vx < 0.01 deadzone
  me.x = 200;
  me.y = 300;
  me.onGround = false;
  me.fx = 0;
  me.fy = 0;
  me.vx = 0.005;
  me.vy = 0;
  me.legsAnimId = ANIM_ID.FALL;
  me.bodyAnimId = ANIM_ID.STAND;
  eng.step({
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, grenade: false, reload: false, switchWeapon: false, dropWeapon: false,
    mouseX: 400, mouseY: 300,
  });
  assert.ok(me.vx > 0, `Small velocity must decay naturally via SPRITE_DAMPING instead of snapping to 0 (got ${me.vx})`);

  // Verify close-range explosion does not force brutal death when live + DeadMeat damage stays above BRUTAL_DEATH_HEALTH
  bot.alive = true;
  bot.invulnTimer = 0;
  bot.vest = 0;
  bot.health = 20;
  bot.x = 400;
  bot.y = 496;
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(400, 455, 85, 500, me.id, 'fragnade', false);
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.ok(rag && bot.health > BRUTAL_DEATH_HEALTH && (rag.health ?? bot.health) > BRUTAL_DEATH_HEALTH, 'Expected explosion kill above BRUTAL_DEATH_HEALTH');
  assert.equal(rag.brutal, false, 'Explosion must not force brutal death unless HP <= BRUTAL_DEATH_HEALTH');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Deep audit parity: CheckThingCollision M2/INF, deterministic weapon drop, thrownknife skeleton, GetMoveacc, and ThrowFlag', () => {
  // 1. Sprites.pas:4883-4905 GetMoveacc animation & ground rules
  assert.ok(Math.abs(getPlayerMoveAcc({ jetting: true, jetFuel: 10, onGround: false, crouching: false, prone: false }, 0.05) - 0.35) < 1e-9);
  assert.ok(Math.abs(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: true, crouching: false, prone: false, legsAnimId: ANIM_ID.RUN, legsAnimFrame: 1 }, 0.05) - 0.35) < 1e-9);
  assert.ok(Math.abs(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: false, onGroundPermanent: false, crouching: false, prone: false, legsAnimId: ANIM_ID.FALL, legsAnimFrame: 1 }, 0.05) - 0.15) < 1e-9);
  assert.ok(Math.abs(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: true, onGroundPermanent: true, crouching: false, prone: true, legsAnimId: ANIM_ID.PRONE, legsAnimFrame: 10 }, 0.05) - 0.15) < 1e-9);
  assert.ok(Math.abs(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: true, onGroundPermanent: true, crouching: false, prone: true, legsAnimId: ANIM_ID.PRONE, legsAnimFrame: 26 }, 0.05) - 0.15) < 1e-9);
  assert.equal(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: true, onGroundPermanent: true, crouching: false, prone: true, legsAnimId: ANIM_ID.PRONE, legsAnimFrame: 27 }, 0.05), 0);
  assert.equal(getPlayerMoveAcc({ jetting: false, jetFuel: 0, onGround: true, onGroundPermanent: true, crouching: true, prone: false, legsAnimId: ANIM_ID.CROUCH_RUN, legsAnimFrame: 4 }, 0.05), 0);

  // 2. CheckThingCollision M2 timeout + INF Alpha flag skip, death weapon drop determinism, thrownknife skeleton, throwFlag
  const botProfile = parseBotFile(
    makeBotIni({ name: 'InfBot', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 40 }),
    'InfBot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const arena: MapDef = {
    id: 'deep_audit_inf',
    name: 'Deep Audit INF',
    subtitle: 'Test',
    modes: ['inf'],
    width: 1400,
    height: 800,
    theme: { skyTop: '#222', skyBottom: '#111', weather: 'none' },
    polys: [makePoly(0, 500, 1400, 500, 1400, 700, 'normal')],
    spawns: [{ x: 200, y: 496, team: 1 }, { x: 800, y: 496, team: 2 }],
    flagSpawns: { alpha: { x: 300, y: 496 }, bravo: { x: 900, y: 496 } },
    pickups: [],
  };
  registerCustomMap(arena);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'deep_audit_inf', mode: 'inf', playerTeam: 1, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'deep_audit_inf', mode: 'inf', playerTeam: 1, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;

  const bravoFlag = eng.flags.find((f) => f.team === 2)!;
  const alphaFlag = {
    team: 1 as const,
    x: 300,
    y: 496,
    homeX: 300,
    homeY: 496,
    carrierId: null,
    atHome: true,
    dropTimer: 0,
    vy: 0,
    staticType: true,
    collideCount: 0,
    skeleton: createFlagSkeleton(300, 496, 1),
  };
  eng.flags.push(alphaFlag);
  const alphaXBefore = alphaFlag.skeleton.pos[2].x;
  const bravoXBefore = bravoFlag.skeleton!.pos[2].x;

  eng.bullets = [
    {
      id: 9951,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'm2',
      style: 'm2',
      x: alphaFlag.skeleton!.pos[2].x,
      y: alphaFlag.skeleton!.pos[2].y,
      px: alphaFlag.skeleton!.pos[2].x - 12,
      py: alphaFlag.skeleton!.pos[2].y,
      startX: 0,
      startY: 0,
      degradeCount: 0,
      vx: 15,
      vy: 0,
      hitMultiply: 1.8,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0.02,
      bink: 0,
      baseSpeed: 30,
      drag: 0.996,
      timeout: M2BULLET_TIMEOUT,
      maxTimeout: M2BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
    {
      id: 9952,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'm2',
      style: 'm2',
      x: bravoFlag.skeleton!.pos[2].x,
      y: bravoFlag.skeleton!.pos[2].y,
      px: bravoFlag.skeleton!.pos[2].x - 12,
      py: bravoFlag.skeleton!.pos[2].y,
      startX: 0,
      startY: 0,
      degradeCount: 0,
      vx: 15,
      vy: 0,
      hitMultiply: 1.8,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0.02,
      bink: 0,
      baseSpeed: 30,
      drag: 0.996,
      timeout: M2BULLET_TIMEOUT,
      maxTimeout: M2BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  assert.equal(alphaFlag.skeleton!.pos[2].x, alphaXBefore, 'INF Alpha flag must ignore bullet collisions');
  assert.ok(bravoFlag.skeleton!.pos[2].x > bravoXBefore + 1, 'M2 bullet (timeout < BULLET_TIMEOUT - 1) must push Bravo flag on tick 1');

  // Thrownknife wall hit spawns skeleton knife Thing
  eng.droppedWeapons = [];
  eng.bullets = [
    {
      id: 9953,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'thrownknife',
      style: 'thrownknife',
      x: 500,
      y: 495,
      px: 500,
      py: 495,
      startX: 480,
      startY: 480,
      degradeCount: 0,
      vx: 0,
      vy: 10,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 9,
      drag: 1,
      timeout: BULLET_TIMEOUT,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(DEFAULT_INPUT);
  assert.equal(eng.droppedWeapons.length, 1);
  assert.equal(eng.droppedWeapons[0].weaponId, 'knife');
  assert.ok(eng.droppedWeapons[0].skeleton && eng.droppedWeapons[0].skeleton.count === 2, 'Wall thrownknife must create Verlet knife skeleton');

  // Deterministic death weapon drop at pos[16] with DeadMeat velocity (no Math.random scatter)
  eng.droppedWeapons = [];
  bot.alive = true;
  bot.health = 10;
  bot.vest = 0;
  bot.invulnTimer = 0;
  bot.vx = 2.0;
  bot.vy = -1.0;
  bot.aimAngle = 0;
  bot.primary = eng.makeSlot('ak74');
  bot.activeSlot = 'primary';
  const expectedOrigin = bot.skeleton!.pos[16];
  // Sprites.pas:1918 DropWeapon() runs before Sprites.pas:2348 DeadMeat := True
  const expectedSk = createRifleSkeleton(expectedOrigin.x, expectedOrigin.y, 'ak74', 2.0, -1.0, 1, 0, false);
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 100, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  const dropped = eng.droppedWeapons[0];
  assert.ok(dropped && dropped.weaponId === 'ak74');
  assert.ok(Math.abs(dropped.vx - (expectedSk.pos[1].x - expectedSk.oldPos[1].x)) < 1e-6);
  assert.ok(Math.abs(dropped.vy - (expectedSk.pos[1].y - expectedSk.oldPos[1].y)) < 1e-6);

  // ThrowFlag blocked during ROLL, succeeds when not rolling with BOffset + b
  me.alive = true;
  me.x = 500;
  me.y = 480;
  if (me.skeleton) {
    me.skeleton.pos[15] = { x: me.x, y: me.y - 16 };
  }
  me.vx = 1.0;
  me.vy = 0;
  me.aimAngle = 0;
  me.facing = 1;
  me.carryingFlag = 2;
  bravoFlag.carrierId = me.id;
  bravoFlag.skeleton!.pos[1] = { x: me.x, y: me.y - 16 };
  bravoFlag.skeleton!.pos[2] = { x: me.x, y: me.y - 32 };
  bravoFlag.skeleton!.pos[3] = { x: me.x - 12, y: me.y - 16 };
  bravoFlag.skeleton!.pos[4] = { x: me.x - 12, y: me.y - 32 };
  me.bodyAnimId = ANIM_ID.ROLL;
  eng.throwFlag(me);
  assert.equal(bravoFlag.carrierId, me.id, 'Must not throw flag while rolling');
  me.bodyAnimId = ANIM_ID.STAND;
  eng.throwFlag(me);
  assert.equal(bravoFlag.carrierId, null, 'Flag must release when clear and not rolling');
  assert.equal(me.flagGrabCooldown, 15);

  // Control.pas:545-551: startUpTimer resets immediately to 0 when fire is released
  me.invulnTimer = 0;
  me.primary = eng.makeSlot('minigun');
  me.activeSlot = 'primary';
  me.bodyAnimId = ANIM_ID.STAND;
  me.bodyAnimFrame = 1;
  me.bodyAnimCount = 0;
  for (let i = 0; i < 4; i++) eng.step({ ...DEFAULT_INPUT, fire: true, fireJustPressed: i === 0 });
  assert.ok(me.primary.startUpTimer > 0, 'Minigun must build startUpTimer while holding fire');
  eng.step(DEFAULT_INPUT);
  assert.equal(me.primary.startUpTimer, 0, 'Minigun startUpTimer must reset immediately on trigger release');

  // Sprites.pas:2235-2241: killing a flag carrier drops the flag at pos[1] without upward velocity pop
  me.alive = true;
  me.health = 10;
  me.vest = 0;
  me.invulnTimer = 0;
  me.vx = 0;
  me.vy = 0;
  me.carryingFlag = 2;
  bravoFlag.carrierId = me.id;
  bravoFlag.staticType = true;
  bravoFlag.skeleton!.pos[1] = { x: me.x, y: me.y - 16 };
  bravoFlag.skeleton!.oldPos[1] = { x: me.x, y: me.y - 16 };
  const preFlagDropY = bravoFlag.skeleton!.pos[1].y;
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(me, 100, bot.id, 'ak74', 'chest', me.x, me.y - 16, false);
  assert.equal(bravoFlag.carrierId, null);
  assert.equal(bravoFlag.staticType, false);
  assert.equal(bravoFlag.skeleton!.pos[1].y, preFlagDropY, 'Death flag drop must not pop flag upward');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat Sprites.pas:651-653 & 663-730 joint 23 aim and nonAimAnim emote skip list', () => {
  const sk = createGostekSkeleton(100, 200, 1);
  // Aim directly to the right from head
  const aimX = sk.pos[12].x + 100;
  const aimY = sk.pos[12].y;
  const neck = { ...sk.pos[9] };
  updateGostekJoints(sk, 100, 200, 0, 0, 1, aimX, aimY, { id: ANIM_ID.STAND, currFrame: 1, count: 0 }, { id: ANIM_ID.STAND, currFrame: 1, count: 0 }, 0);
  // rNorm points (-1, 0), so pos[23] = (neck.x - 0, neck.y + 1 * -1 * 5)
  assert.ok(Math.abs(sk.pos[23].x - neck.x) < 0.05, 'Joint 23 X must follow neck - facing*rdy*5');
  assert.ok(Math.abs(sk.pos[23].y - (neck.y - 5)) < 0.05, 'Joint 23 Y must follow neck + facing*rdx*5');

  // Verify emote anims (CIGAR, VICTORY, OWN) skip arm aiming override
  for (const animId of [ANIM_ID.CIGAR, ANIM_ID.VICTORY, ANIM_ID.OWN]) {
    const sk2 = createGostekSkeleton(100, 200, 1);
    const sh = { ...sk2.pos[16] };
    // Position arms far away before call; if skipped, pos[15] stays at procedural rest, not pulled to aim distance 7
    updateGostekJoints(sk2, 100, 200, 0, 0, 1, sh.x + 50, sh.y - 50, { id: ANIM_ID.STAND, currFrame: 1, count: 0 }, { id: animId, currFrame: 1, count: 0 }, 0);
    // Non-aiming procedural rest has hand horizontally near shoulder (dy ~ 0), whereas aiming at (sh+50, sh-50) puts dy ~ -4.95
    assert.ok(sk2.pos[15].y > sh.y - 2, `Anim ${animId} must skip arm aim override`);
  }
});

test('Sprites.pas:887,894 pointSolidProbe uses polyBlocksBullet(poly, 0) and ignores onlyPlayers polygons', () => {
  const onlyPlayersPoly = makePoly(100, 100, 200, 100, 150, 200, 'onlyPlayers');
  const onlyBulletsPoly = makePoly(100, 100, 200, 100, 150, 200, 'onlyBullets');
  const normalPoly = makePoly(100, 100, 200, 100, 150, 200, 'normal');

  assert.equal(pointSolidProbe(150, 130, [onlyPlayersPoly]), false, 'onlyPlayers must not block bullet step probe');
  assert.equal(pointSolidProbe(150, 130, [onlyBulletsPoly]), true, 'onlyBullets must block bullet step probe');
  assert.equal(pointSolidProbe(150, 130, [normalPoly]), true, 'normal poly must block bullet step probe');
});

test('OpenSoldat Things.pas createBoxSkeleton kit.po scaling, gravity, and fall/fallHard sound thresholds', () => {
  const medSk = createBoxSkeleton(120, 240, 'medkit');
  assert.equal(medSk.count, 4);
  assert.equal(medSk.vDamping, 0.989);
  assert.equal(medSk.gravityMultiplier, 1.05);
  assert.equal(medSk.constraints.length, 6);
  const w = (-5 * KIT_SCALE) / 1.2;
  const h = -4 * KIT_SCALE;
  assert.ok(Math.abs((medSk.pos[2].x - medSk.pos[1].x) - w) < 1e-6);
  assert.ok(Math.abs((medSk.pos[3].y - medSk.pos[1].y) - h) < 1e-6);

  const nadeSk = createBoxSkeleton(0, 0, 'grenades');
  assert.equal(nadeSk.gravityMultiplier, 1.07);
  const vestSk = createBoxSkeleton(0, 0, 'vest');
  assert.equal(vestSk.gravityMultiplier, 1.17);

  // checkSpriteMapCollision fall (>2.2 & <3.4) and fallHard (>3.5) sound thresholds
  const floor = makePoly(0, 200, 400, 200, 400, 300, 'normal');

  const soundsFall: string[] = [];
  const sFall = makeSpriteState(150, 198);
  sFall.vy = 2.8;
  checkSpriteMapCollision(sFall, sFall.x, sFall.y, 0, [floor], ZERO_CTRL, false, 1, {
    onSound: (k) => soundsFall.push(k),
  });
  assert.ok(soundsFall.includes('fall'));
  assert.ok(!soundsFall.includes('fallHard'));

  const soundsHard: string[] = [];
  const sHard = makeSpriteState(150, 198);
  sHard.vy = 4.0;
  checkSpriteMapCollision(sHard, sHard.x, sHard.y, 0, [floor], ZERO_CTRL, true, 1, {
    onSound: (k) => soundsHard.push(k),
  });
  assert.ok(soundsHard.includes('fallHard'));
  assert.ok(soundsHard.includes('fall'));
});

test('Fragnade uses exact Bullets.pas substepped PointInPolyEdges + ClosestPerpendicular reflection off walls, floors, and corners', () => {
  const testMap: MapDef = {
    id: 'test-nade-col',
    name: 'TestNadeCol',
    subtitle: 'Test',
    modes: ['dm'],
    width: 1000,
    height: 700,
    theme: { skyTop: '#000', skyBottom: '#111', weather: 'none' },
    jetAmount: 250,
    polys: [
      // Solid floor y=500..600
      { points: [{ x: 0, y: 500 }, { x: 1000, y: 500 }, { x: 1000, y: 600 }, { x: 0, y: 600 }], type: 'normal', fill: '#444' },
      // Solid vertical wall x=400..520, y=140..500
      { points: [{ x: 400, y: 140 }, { x: 520, y: 140 }, { x: 520, y: 500 }, { x: 400, y: 500 }], type: 'normal', fill: '#666' },
      // Solid ceiling y=100..200, x=0..520
      { points: [{ x: 0, y: 100 }, { x: 520, y: 100 }, { x: 520, y: 200 }, { x: 0, y: 200 }], type: 'normal', fill: '#666' },
    ],
    spawns: [{ x: 200, y: 480, team: 0 }],
    flagSpawns: {},
    pickups: [],
  };
  registerCustomMap(testMap);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'test-nade-col', mode: 'dm', playerTeam: 0, botCount: 0 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'test-nade-col', mode: 'dm', playerTeam: 0, botCount: 0 });
  const me = eng.getMyPlayer()!;

  // 1. Grenade thrown straight into solid vertical wall (x=400..520) reflects cleanly back left
  eng.bullets = [
    {
      id: 10001,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 392,
      y: 350,
      px: 392,
      py: 350,
      startX: 350,
      startY: 350,
      hitSpotX: 350,
      hitSpotY: 350,
      degradeCount: 0,
      vx: 16,
      vy: 0,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 120,
      maxTimeout: 150,
      bounces: 0,
      trail: [],
    },
  ];
  for (let i = 0; i < 6; i++) eng.step(DEFAULT_INPUT);
  const wallNade = eng.bullets.find((b) => b.id === 10001);
  assert.ok(wallNade, 'Wall grenade should still be alive');
  assert.ok(wallNade.bounces >= 1, 'Wall grenade must register bounce');
  assert.ok(wallNade.x < 400, `Wall grenade tunneled through wall: x=${wallNade.x}`);
  assert.ok(wallNade.vx < 0, `Wall grenade must reflect left: vx=${wallNade.vx}`);

  // 2. Falling grenade bounces and settles near floor (y <= 502)
  eng.bullets = [
    {
      id: 10002,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 250,
      y: 440,
      px: 250,
      py: 440,
      startX: 250,
      startY: 440,
      hitSpotX: 250,
      hitSpotY: 440,
      degradeCount: 0,
      vx: 1.5,
      vy: 8,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 120,
      maxTimeout: 150,
      bounces: 0,
      trail: [],
    },
  ];
  for (let i = 0; i < 80; i++) eng.step(DEFAULT_INPUT);
  const floorNade = eng.bullets.find((b) => b.id === 10002);
  assert.ok(floorNade, 'Floor grenade should still be alive');
  assert.ok(floorNade.y <= 505, `Floor grenade sank through floor: y=${floorNade.y}`);
  assert.ok(floorNade.x < 400, `Floor grenade should stay inside room wall: x=${floorNade.x}`);

  // 3. Fast grenade thrown straight into top-right 90-degree corner (x=400, y=200) must stay contained
  eng.bullets = [
    {
      id: 10003,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 385,
      y: 215,
      px: 385,
      py: 215,
      startX: 360,
      startY: 240,
      hitSpotX: 360,
      hitSpotY: 240,
      degradeCount: 0,
      vx: 18,
      vy: -18,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 120,
      maxTimeout: 150,
      bounces: 0,
      trail: [],
    },
  ];
  for (let i = 0; i < 10; i++) eng.step(DEFAULT_INPUT);
  const cornerNade = eng.bullets.find((b) => b.id === 10003);
  assert.ok(cornerNade, 'Corner grenade should still be alive');
  assert.ok(cornerNade.x < 400 && cornerNade.y > 200, `Corner grenade escaped corner: (${cornerNade.x}, ${cornerNade.y})`);

  clearCustomMaps();
});

test('OpenSoldat Anims.pas/Things.pas ParaSkeleton (para.po, Scale=5) and StatSkeleton (stat.po, Scale=4)', () => {
  clearPoObjectsForTest();

  const para = createParachuteSkeleton(100, 200);
  assert.equal(para.count, 4);
  assert.equal(para.constraints.length, 6);
  assert.equal(para.vDamping, PARA_VDAMPING);
  assert.equal(para.gravityMultiplier, PARA_GRAVITY_MULT);
  assert.ok(Math.abs(para.pos[1].x - 100) < 1e-6);
  assert.ok(Math.abs(para.pos[1].y - (200 - 5 * PARA_SCALE)) < 1e-6);
  assert.ok(Math.abs(para.pos[2].x - (100 - (6 * PARA_SCALE) / 1.2)) < 1e-6);
  assert.ok(Math.abs(para.pos[3].x - (100 + (6 * PARA_SCALE) / 1.2)) < 1e-6);
  assert.ok(Math.abs(para.pos[4].x - 100) < 1e-6 && Math.abs(para.pos[4].y - 200) < 1e-6);

  stepParachuteSkeleton(para, { x: 104, y: 206 }, 2.0);
  assert.equal(para.pos[4].x, 104);
  assert.equal(para.pos[4].y, 206);
  assert.ok(Number.isFinite(para.pos[1].x) && Number.isFinite(para.pos[1].y));

  const stat = createStationaryGunSkeleton(300, 400);
  assert.equal(stat.count, 4);
  assert.equal(stat.constraints.length, 4);
  assert.equal(stat.vDamping, STAT_VDAMPING);
  assert.equal(stat.gravityMultiplier, STAT_GRAVITY_MULT);
  assert.ok(Math.abs(stat.pos[1].y - (400 - 2 * STAT_SCALE)) < 1e-6);
  assert.ok(Math.abs(stat.pos[2].x - (300 + (4 * STAT_SCALE) / 1.2)) < 1e-6);
  assert.ok(Math.abs(stat.pos[3].x - (300 - (4 * STAT_SCALE) / 1.2)) < 1e-6);
  assert.ok(Math.abs(stat.pos[4].x - (300 - (3 * STAT_SCALE) / 1.2)) < 1e-6);

  // Verify custom uploaded para.po and stat.po override default geometry and constraints
  const customPara = parsePoFile('P1\n0\n0\n6\nP2\n7\n0\n6\nP3\n-7\n0\n6\nP4\n0\n0\n0\nCONSTRAINTS\nP3\nP4\nP4\nP2\nENDFILE\n', 'objects/para.po')!;
  const customStat = parsePoFile('P1\n0\n0\n3\nP2\n-5\n0\n0\nP3\n5\n0\n0\nP4\n4\n0\n3\nCONSTRAINTS\nP3\nP2\nP1\nP4\nENDFILE\n', 'objects/stat.po')!;
  setPoObjectForTest(customPara);
  setPoObjectForTest(customStat);
  try {
    const pCustom = createParachuteSkeleton(100, 200);
    assert.equal(pCustom.constraints.length, 2);
    assert.ok(Math.abs(pCustom.pos[1].y - (200 - 6 * PARA_SCALE)) < 1e-6);

    const sCustom = createStationaryGunSkeleton(300, 400);
    assert.equal(sCustom.constraints.length, 2);
    assert.ok(Math.abs(sCustom.pos[1].y - (400 - 3 * STAT_SCALE)) < 1e-6);
  } finally {
    clearPoObjectsForTest();
    registerTestGostekFixtures();
  }
});
