import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  applyModIniForTest,
  classifyAssetPathForTest,
  clearAssetPack,
  clearModIniOverrides,
  clearPoObjectsForTest,
  clearWeaponSpritesForTest,
  decodeIniText,
  getAssetSummary,
  getEdgeTextureImage,
  getGostekCenterOverride,
  getGostekSprite,
  getGostekSpriteKeyForFacing,
  getImageScale,
  getInterfaceGunSprite,
  getInterfaceSprite,
  getLoadedBots,
  getObjectSprite,
  getObjectsGfxSprite,
  getPoaAnimation,
  getPoObject,
  clearPoaAnimationsForTest,
  getSceneryImage,
  getSparkSprite,
  getTextureImage,
  getWeaponClipSprite,
  getWeaponClipStem,
  getWeaponShellStem,
  getWeaponSpriteForFacing,
  getWeaponSpriteKeyForFacing,
  importGameFiles,
  normalizeAssetRelPathForTest,
  parseModIni,
  parseWeaponsIni,
  pickAnimatedSceneryFrame,
  setLoadedBotsForTest,
  setPoObjectForTest,
  setSceneryAnimationForTest,
  setWeaponSpriteForTest,
  type AnimatedScenery,
} from './assetPack';
import { sound } from './audio';
import { getWeaponDef, parseWeaponNamesTxt } from './weapons';
import { registerCustomMap, clearCustomMaps } from './maps';
import { parseBotFile } from './botParser';
import { GOSTEK_ID, GOSTEK_SPRITES } from './gostekData';
import { parsePoaFile } from './poaParser';
import { parsePoFile, scalePoPoints } from './poParser';
import { AIM_FIRE_THRESHOLD, computeAimStickInput, computeMoveStickInput, type MoveDir } from './touchLogic';
import { makeBotIni, registerTestGostekFixtures } from './testFixtures';
registerTestGostekFixtures();
import {
  ALPHA_MESSAGE_COLOR,
  ARROW_RESIST,
  BASE_RADIUS,
  BONUS_MESSAGE_COLOR,
  BULLET_DAMPING,
  BULLET_GRAVITY_MULTIPLIER,
  BULLETLENGTH,
  BULLETTRAIL,
  BULLET_TIMEOUT,
  CAPTURE_MESSAGE_COLOR,
  CAPTURECTFMESSAGEWAIT,
  CAPTUREMESSAGEWAIT,
  DEFAULT_CONFIG,
  DEFAULTAIMDIST,
  DEFAULT_HEALTH,
  DEFAULT_HEALTH_COOLDOWN,
  DEFAULT_IDLETIME,
  DEFAULT_INTEREST_TIME,
  DEFAULT_MAX_GRENADES,
  DEFAULT_RESPAWN_TIME,
  DEFAULT_SKINCOLOR,
  FLAG_RADIUS,
  FLAG_TIMEOUT,
  FRAGGRENADE_EXPLOSION_RADIUS,
  GRAVITY,
  GRENADEEFFECT_DIST,
  GRENADE_SURFACECOEF,
  LONGER_IDLETIME,
  GUNRESISTTIME,
  HTF_SEC_POINT,
  INF_REDAWARD,
  JETSPEED,
  JUMPSPEED,
  KILL_MESSAGE_COLOR,
  KILLMESSAGEWAIT,
  M2BULLET_TIMEOUT,
  M2GUN_OVERAIM,
  MAX_VELOCITY,
  MULTIKILL_INTERVAL,
  MULTIKILL_MESSAGES,
  ONFIRE_TIME,
  PART_RADIUS,
  PLAYERNAME_CHARS,
  PREDATORALPHA,
  REALISTIC_HEALTH,
  RUNSPEED,
  SOUND_MAXDIST,
  SPRITE_DAMPING,
  STAT_RADIUS,
  SURVIVAL_RESPAWNTIME,
  TEAM_COLORS,
  TEAM_SHIRT_ALPHA,
  TEAM_SHIRT_BRAVO,
  TEAM_SHIRT_CHARLIE,
  TEAM_SHIRT_DELTA,
  TICK_RATE,
  TOUCHDOWN_RADIUS,
  CAMSPEED,
  WEAPON_NOCOLLISION_ENEMY,
  WEAPON_NOCOLLISION_EXP_ENEMY,
  WEAPON_NOCOLLISION_SELF,
} from './constants';
import { SoldatEngine, type InputState } from './engine';
import { ANIM_ID, checkThingMapCollision, cloneParticleSystem, createBoxSkeleton, createGostekSkeleton, createRifleSkeleton, updateGostekJoints } from './physics';
import {
  hasLineOfSight,
  polyBlocksBullet,
  polyBlocksPlayer,
  raycastPolys,
  segmentCircleHit,
  testCirclePoly,
} from './geometry';
import {
  clearCustomMaps,
  EMPTY_MAP,
  filterMapsBySearch,
  getDefaultMapFilterForMode,
  MAPS,
  pickPreferredMapForMode,
  registerCustomMap,
} from './maps';
import { parsePmsFile } from './pmsParser';
import { parsePoaFile } from './poaParser';
import { drawBullet, parseCssRgba, renderGame, sampleBarycentricVertexColor } from './renderer';
import { decodeTgaToCanvas } from './tgaDecoder';
import type { MapDef } from './types';
import {
  calculateBink,
  clearWeaponIniOverrides,
  createWMChecksum,
  getWeaponDef,
  getWeaponKillName,
  setWeaponIniOverrides,
} from './weapons';

function makeEmptyInput(): InputState {
  return {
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
}

function buildSyntheticPms(): ArrayBuffer {
  const buf = new ArrayBuffer(1024);
  const view = new DataView(buf);
  let off = 0;

  const writeShortString = (str: string, maxLen: number) => {
    view.setUint8(off, Math.min(str.length, maxLen));
    for (let i = 0; i < Math.min(str.length, maxLen); i++) {
      view.setUint8(off + 1 + i, str.charCodeAt(i));
    }
    off += 1 + maxLen;
  };

  view.setInt32(off, 11, true);
  off += 4;
  writeShortString('ctf_arena', 38);
  writeShortString('rock.bmp', 24);
  view.setUint32(off, 0xff204060, true);
  off += 4;
  view.setUint32(off, 0xff8090a0, true);
  off += 4;
  view.setInt32(off, 150, true);
  off += 4;
  view.setUint8(off++, 4);
  view.setUint8(off++, 2);
  view.setUint8(off++, 1);
  view.setUint8(off++, 0);
  view.setInt32(off, 12345, true);
  off += 4;

  view.setInt32(off, 1, true);
  off += 4;
  const verts = [
    { x: 0, y: 400, tu: 0, tv: 0 },
    { x: 1000, y: 400, tu: 1, tv: 0 },
    { x: 500, y: 480, tu: 0.5, tv: 1 },
  ];
  for (const v of verts) {
    view.setFloat32(off, v.x, true);
    view.setFloat32(off + 4, v.y, true);
    view.setFloat32(off + 8, 1, true);
    view.setFloat32(off + 12, 1, true);
    view.setUint32(off + 16, 0xff506070, true);
    view.setFloat32(off + 20, v.tu, true);
    view.setFloat32(off + 24, v.tv, true);
    off += 28;
  }
  off += 36;
  view.setUint8(off++, 0);

  view.setInt32(off, 25, true);
  off += 4;
  view.setInt32(off, 0, true);
  off += 4;
  view.setUint16(off, 0, true);
  off += 2;

  view.setInt32(off, 0, true);
  off += 4;
  view.setInt32(off, 0, true);
  off += 4;

  view.setInt32(off, 1, true);
  off += 4;
  view.setUint8(off, 1);
  view.setFloat32(off + 4, 500, true);
  view.setFloat32(off + 8, 350, true);
  view.setFloat32(off + 12, 24, true);
  off += 16;

  view.setInt32(off, 3, true);
  off += 4;
  const spawns = [
    { x: 150, y: 360, team: 1 },
    { x: 850, y: 360, team: 2 },
    { x: 150, y: 390, team: 5 },
  ];
  for (const s of spawns) {
    view.setUint8(off, 1);
    view.setInt32(off + 4, s.x, true);
    view.setInt32(off + 8, s.y, true);
    view.setUint32(off + 12, s.team, true);
    off += 16;
  }

  view.setInt32(off, 2, true);
  off += 4;
  const wps = [
    { id: 1, x: 200, y: 380, right: 1, up: 1, jet: 0, conn: 2 },
    { id: 2, x: 780, y: 320, right: 1, up: 0, jet: 1, conn: 1 },
  ];
  for (const wp of wps) {
    view.setUint8(off, 1);
    view.setInt32(off + 4, wp.id, true);
    view.setInt32(off + 8, wp.x, true);
    view.setInt32(off + 12, wp.y, true);
    view.setUint8(off + 16, 0);
    view.setUint8(off + 17, wp.right);
    view.setUint8(off + 18, wp.up);
    view.setUint8(off + 19, 0);
    view.setUint8(off + 20, wp.jet);
    view.setUint8(off + 21, 1);
    view.setInt32(off + 28, 1, true);
    view.setInt32(off + 32, wp.conn, true);
    off += 112;
  }

  return buf.slice(0, off);
}

function makeFlatTestMap(id = 'test_arena'): MapDef {
  return {
    id,
    name: 'Test Arena',
    subtitle: 'Unit test map',
    modes: ['dm', 'ctf'],
    width: 1400,
    height: 700,
    theme: {
      skyTop: '#102030',
      skyBottom: '#203040',
      weather: 'none',
    },
    polys: [
      {
        points: [
          { x: 0, y: 500 },
          { x: 1400, y: 500 },
          { x: 1400, y: 650 },
          { x: 0, y: 650 },
        ],
        type: 'normal',
        fill: '#444',
      },
    ],
    spawns: [
      { x: 300, y: 460, team: 1 },
      { x: 900, y: 460, team: 2 },
    ],
    flagSpawns: {
      alpha: { x: 300, y: 495 },
      bravo: { x: 900, y: 495 },
    },
    pickups: [],
    jetAmount: 178,
    waypoints: [
      { id: 1, x: 880, y: 480, left: true, right: false, up: false, down: false, jet: false, pathNum: 1, connections: [2] },
      { id: 2, x: 420, y: 480, left: true, right: false, up: false, down: false, jet: false, pathNum: 1, connections: [1] },
    ],
  };
}

test('parsePmsFile parses header, UVs, hidden colliders, spawns, and Section 8 waypoints', () => {
  const res = parsePmsFile(buildSyntheticPms(), 'ctf_arena.pms');
  assert.equal(res.map.name, 'ctf_arena');
  assert.equal(res.map.textureName, 'rock.bmp');
  assert.equal(res.map.theme.weather, 'rain');
  assert.equal(res.polygonCount, 1);
  assert.ok(res.map.polys[0].uvs);
  assert.equal(res.map.polys.some((p) => p.hidden), false, 'Colliders must not be stored as hidden polygons');
  assert.equal(res.map.colliders?.length, 1);
  assert.deepEqual(res.map.colliders?.[0], { x: 500, y: 350, r: 24 });
  assert.equal(res.map.spawns.length, 2);
  assert.equal(res.map.waypoints?.length, 2);
  assert.equal(res.map.waypoints?.[0].up, true);
  assert.deepEqual(res.map.waypoints?.[0].connections, [2]);
  // PolyMap.pas:201-202: StartJet := 119 * 150 div 100 = 178; GrenadePacks does not override player start grenades
  assert.equal(res.map.jetAmount, 178);
  assert.equal('defaultGrenades' in res.map, false);
});

test('parsePoaFile, parseBotFile, and parseWeaponsIni parse authentic formats', () => {
  const poa = parsePoaFile(
    `1\n1.1\n0.0\n2.0\n2\n-2.2\n0.5\n3.0\nNEXTFRAME\n1\n0.0\n0.0\n1.0\nENDFILE`,
    'Biegnij.poa'
  );
  assert.ok(poa !== null);
  assert.equal(poa.name, 'biegnij');
  assert.equal(poa.loop, false);
  assert.equal(poa.frames.length, 2);
  assert.ok(Math.abs(poa.frames[0][0].x - -3) < 1e-6);
  assert.ok(Math.abs(poa.frames[0][0].y - -6) < 1e-6);
  assert.ok(Math.abs(poa.frames[0][1].x - 6) < 1e-6);
  assert.ok(Math.abs(poa.frames[0][1].y - -9) < 1e-6);

  const bot = parseBotFile(
    makeBotIni({
      name: 'Boogie',
      color1: '$001020FF',
      color2: '$00304050',
      hairColor: '$00112233',
      skinColor: '$00A0C4E8',
      headgear: 2,
      favWeapon: 'Spas-12',
      secWeapon: '2',
      accuracy: 20,
    }),
    'Boogie.bot'
  );
  assert.equal(bot.name, 'Boogie');
  assert.equal(bot.shirt, '#ff2010');
  assert.equal(bot.hair, '#332211');
  assert.equal(bot.skinColor, '#a0c4e8');
  assert.equal(bot.head, 'hat');
  assert.equal(bot.favPrimary, 'spas12');
  assert.equal(bot.favSecondary, 'chainsaw');
  assert.equal(bot.jetColor, '#ffbd24');
  assert.equal(bot.accuracy, 20);
  const fullBot = parseBotFile(
    makeBotIni({
      name: 'FullBot',
      accuracy: 15,
      shootDead: 1,
      grenadeFreq: 40,
      chatFreq: 10,
      camping: 25,
    }),
    'FullBot.bot'
  );
  assert.equal(fullBot.accuracy, 15);
  assert.equal(fullBot.deadKill, true);
  assert.equal(fullBot.grenadeFreq, 40);
  assert.equal(fullBot.chatFreq, 25);
  assert.equal(fullBot.camper, 25);

  // SharedConfig.pas strictness: missing [BOT] section or missing required key must throw
  assert.throws(() => parseBotFile('Name=NoSection\n', 'NoSection.bot'), /Section "\[Bot\]" not found/);
  assert.throws(() => parseBotFile('[BOT]\nName=PartialBot\n', 'Partial.bot'), /not found/);

  // SharedConfig.pas:264-271, 281, 286, 297 - weapons.ini requires [Info] (Name, Version), Damage -> HitMultiply, BulletStyle (3=shotgun), NoCollision
  const ini = parseWeaponsIni(
    `[Info]\nName=TestMod\nVersion=1.0\n[Spas-12]\nDamage=1.22\nAmmo=8\nReloadTime=160\nBulletStyle=3\nNoCollision=${WEAPON_NOCOLLISION_ENEMY}\n[Punch]\nDamage=330\n`
  );
  assert.equal(ini.spas12?.hitMultiply, 1.22);
  assert.equal(ini.spas12?.ammo, 8);
  assert.equal(ini.spas12?.reloadTime, 160);
  assert.equal(ini.spas12?.bulletStyle, 'shotgun');
  assert.equal(ini.spas12?.noCollision, WEAPON_NOCOLLISION_ENEMY);
  assert.equal(ini.noweapon?.hitMultiply, 330);
  assert.throws(() => parseWeaponsIni('[AK-74]\nAmmo=30\n'), /Section "\[Info\]" not found/);
  assert.throws(() => parseWeaponsIni('[Info]\nVersion=1.0\n[AK-74]\nAmmo=30\n'), /Value "Name" not found/);
  assert.throws(() => parseWeaponsIni('[Info]\nName=TestMod\n[AK-74]\nAmmo=30\n'), /Value "Version" not found/);
});

test('geometry raycast and circle collision honor OpenSoldat polygon types', () => {
  const wallOnlyBullets = {
    points: [
      { x: 100, y: 0 },
      { x: 120, y: 0 },
      { x: 120, y: 100 },
      { x: 100, y: 100 },
    ],
    type: 'onlyBullets' as const,
    fill: '#333',
  };
  assert.ok(raycastPolys(50, 50, 150, 50, [wallOnlyBullets], true));
  assert.equal(raycastPolys(50, 50, 150, 50, [wallOnlyBullets], false), null);

  const circleHit = testCirclePoly(95, 50, 10, wallOnlyBullets);
  assert.ok(circleHit && circleHit.depth > 4);
  assert.equal(segmentCircleHit(0, 0, 100, 0, 50, 5, 6).hit, true);
});

test('OpenSoldat 1:1 constants, Weapons.pas stats, CalculateBink, and CreateWMChecksum match develop', () => {
  assert.equal(GRAVITY, 0.06);
  assert.equal(SPRITE_DAMPING, 0.99);
  assert.equal(MAX_VELOCITY, 11);
  assert.equal(RUNSPEED, 0.118);
  assert.equal(JUMPSPEED, 0.66);
  assert.equal(DEFAULT_HEALTH, 150);
  assert.equal(REALISTIC_HEALTH, 65);
  assert.equal(DEFAULT_CONFIG.botCount, 0);
  assert.equal(DEFAULT_CONFIG.mode, 'ctf');
  assert.equal(DEFAULT_CONFIG.scoreLimit, 10);
  assert.equal(DEFAULT_CONFIG.timeLimitSec, 600);
  assert.equal(DEFAULT_CONFIG.bonusFrequency, 0);
  assert.equal(DEFAULT_CONFIG.playerName, 'Major');
  assert.equal(DEFAULT_CONFIG.playerTeam, 0);
  assert.equal(DEFAULT_CONFIG.primaryWeapon, 'eagle');
  assert.equal(DEFAULT_CONFIG.secondaryWeapon, 'knife');
  assert.equal(DEFAULT_CONFIG.headStyle, 'none');
  assert.equal(DEFAULT_CONFIG.shirtColor, '#304289');
  assert.equal(DEFAULT_CONFIG.pantsColor, '#ff0000');
  assert.equal(DEFAULT_CONFIG.hairColor, '#000000');
  assert.equal(DEFAULT_CONFIG.jetColor, '#00008b');

  // Weapons.pas exact values
  const akNormal = getWeaponDef('ak74', false);
  assert.equal(akNormal.hitMultiply, 1.004);
  assert.equal(akNormal.bink, -12);
  assert.equal(akNormal.speed, 24.6);
  assert.equal(akNormal.ammo, 35);

  const barrettReal = getWeaponDef('barrett', true);
  assert.equal(barrettReal.bink, 80);
  assert.equal(barrettReal.startUpTime, 16);

  assert.equal(calculateBink(25, 10), 30);
  assert.equal(calculateBink(20, -12), 8);

  const normHash = createWMChecksum(false);
  const realHash = createWMChecksum(true);
  assert.match(normHash, /^[0-9A-F]{8}$/);
  assert.match(realHash, /^[0-9A-F]{8}$/);
  assert.notEqual(normHash, realHash);

  assert.equal(getWeaponDef('spas12', false).clipReload, false);
  assert.equal(getWeaponDef('ruger', false).clipReload, false);
});

test('SoldatEngine spawns 0 fallback bots when no .bot files are loaded, respects M79 empty spawn reload, and enforces LAW crouch/prone', () => {
  clearCustomMaps();
  setLoadedBotsForTest([]);
  assert.equal(MAPS.length, 0);

  const engine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: '' }, () => {});
  assert.equal(engine.map.id, '');
  assert.equal(engine.players.length, 0);

  registerCustomMap(makeFlatTestMap('test_arena'));
  // Even if botCount > 0, no invented bots are created without uploaded .bot files
  engine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'test_arena',
    mode: 'dm',
    primaryWeapon: 'm79',
    secondaryWeapon: 'law',
    botCount: 5,
  });
  assert.equal(engine.players.filter((p) => p.isBot).length, 0);

  const me = engine.getMyPlayer()!;
  assert.ok(me);
  assert.equal(me.health, DEFAULT_HEALTH);
  assert.equal(me.primary.ammo, 0, 'M79 starts with 0 chambered rounds per Weapons.pas BuildWeapons');

  // Settle onto ground
  const input = makeEmptyInput();
  for (let i = 0; i < 50; i++) engine.step(input);
  assert.equal(me.onGround, true);

  // Switch to LAW and verify standing fire is blocked while crouched/grounded fire works
  me.invulnTimer = 0;
  me.activeSlot = 'secondary';
  me.secondary.ammo = 1;
  me.secondary.reloadTimer = 0;
  input.fire = true;
  input.fireJustPressed = true;
  engine.step(input);
  assert.equal(me.secondary.ammo, 1, 'LAW cannot fire while standing');

  input.down = true; // crouch: needs crouchTicks > 13, then startUpTime = 13
  for (let i = 0; i < 30; i++) engine.step(input);
  input.fire = false;
  input.fireJustPressed = false;
  input.down = false;
  assert.equal(me.secondary.ammo, 0, 'LAW fires once crouched + grounded after startupTime=13');

  clearCustomMaps();
});

test('OpenSoldat menu parity: infBlueLimitSec, htfPointsTimeSec, bonus toggles, bulletTime, botsChat, and cameraZoom work in engine', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('offline_menu_parity_map');
  registerCustomMap(arena);

  // INF blue limit & HTF points time
  const infEng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'offline_menu_parity_map', mode: 'inf', botCount: 0, infBlueLimitSec: 12 },
    () => {}
  );
  infEng.startMatch();
  assert.equal(infEng.infDefenseTimer, 12 * 60);

  const htfEng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'offline_menu_parity_map', mode: 'htf', botCount: 0, htfPointsTimeSec: 9 },
    () => {}
  );
  htfEng.startMatch();
  assert.equal(htfEng.htfTimer, 9 * 60);

  // Bonus toggles suppress disabled bonus kinds
  const bEng = new SoldatEngine(
    {
      ...DEFAULT_CONFIG,
      mapId: 'offline_menu_parity_map',
      mode: 'dm',
      botCount: 0,
      bonusFrequency: 5,
      bonusBerserker: false,
      bonusPredator: false,
      bonusFlamegod: false,
      bonusVest: false,
      bonusCluster: false,
    },
    () => {}
  );
  bEng.startMatch();
  const bPriv = bEng as unknown as {
    ticks: number;
    pickups: Array<{ kind: string }>;
    updatePeriodicBonuses: () => void;
  };
  const prevRandom = Math.random;
  Math.random = () => 0;
  try {
    bPriv.ticks = 800 * 444;
    bPriv.updatePeriodicBonuses();
    assert.equal(
      bPriv.pickups.filter((p) => ['berserker', 'predator', 'flamegod', 'vest', 'clusters'].includes(p.kind)).length,
      0
    );
  } finally {
    Math.random = prevRandom;
  }

  // cameraZoom eases camera.actualZoom toward configured r_zoom
  const zEng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'offline_menu_parity_map', mode: 'dm', botCount: 0, cameraZoom: 0.15 },
    () => {}
  );
  zEng.startMatch();
  const zPriv = zEng as unknown as {
    computeNextCameraPose: (inp: {
      left: boolean; right: boolean; up: boolean; down: boolean; prone: boolean; jet: boolean;
      fire: boolean; fireJustPressed: boolean; grenade: boolean; grenadeJustReleased: boolean;
      reload: boolean; switchWeapon: boolean; dropWeapon: boolean; mouseX: number; mouseY: number;
      jumpJustPressed: boolean; twinAimActive: boolean; twinAimX: number; twinAimY: number;
    }) => { actualZoom: number };
  };
  const nextPose = zPriv.computeNextCameraPose({
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
    reload: false, switchWeapon: false, dropWeapon: false, mouseX: 320, mouseY: 240,
    jumpJustPressed: false, twinAimActive: false, twinAimX: 0, twinAimY: 0,
  });
  assert.ok(nextPose.actualZoom > 0);

  // bulletTime slows tick progression (skips 2 of 3 ticks while active)
  zEng.bulletTimeTimer = 6;
  const t0 = (zEng as unknown as { ticks: number }).ticks;
  const idleInput = {
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
    reload: false, switchWeapon: false, dropWeapon: false, mouseX: 320, mouseY: 240,
    jumpJustPressed: false, twinAimActive: false, twinAimX: 0, twinAimY: 0,
  };
  zEng.step(idleInput);
  zEng.step(idleInput);
  zEng.step(idleInput);
  assert.equal((zEng as unknown as { ticks: number }).ticks, t0 + 1);
  assert.equal(zEng.bulletTimeTimer, 3);

  clearCustomMaps();
});

test('SoldatEngine enforces OpenSoldat 1:1 jump physics, Speed*HitMultiply bullet damage, Vest, Berserker, and shell-by-shell SPAS-12 reload', () => {
  clearCustomMaps();
  const botProfile = parseBotFile(
    makeBotIni({ name: 'Boogie', color1: '$001020FF', color2: '$00304050', favWeapon: 'AK-74', accuracy: 20 }),
    'Boogie.bot'
  );
  setLoadedBotsForTest([botProfile]);
  registerCustomMap(makeFlatTestMap('test_arena'));

  const engine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'test_arena' }, () => {});
  engine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'test_arena',
    mode: 'dm',
    primaryWeapon: 'spas12',
    botCount: 1,
    bulletTime: false,
  });

  const me = engine.getMyPlayer()!;
  const bot = engine.players.find((p) => p.isBot)!;
  assert.equal(bot.name, 'Boogie');

  const input = makeEmptyInput();
  for (let i = 0; i < 50; i++) engine.step(input);
  assert.equal(me.onGround, true);

  // Verify straight jump launch after windup frames (Control.pas jumpTicks 14 -> active 1..6)
  input.up = true;
  input.jumpJustPressed = true;
  for (let i = 0; i < 14; i++) {
    engine.step(input);
    input.jumpJustPressed = false;
  }
  input.up = false;
  assert.ok(me.vy < -JUMPSPEED * 2, `Expected upward jump velocity, got vy=${me.vy}`);

  // Shell-by-shell SPAS-12 reload (pure BodyAnimation = RELOAD; no artificial reloadTimer)
  me.primary.ammo = 2;
  input.reload = true;
  engine.step(input);
  input.reload = false;
  assert.equal(me.bodyAnimId, ANIM_ID.RELOAD);
  assert.equal(me.primary.reloadTimer, 0, 'SPAS-12 does not use reloadTimer');

  for (let i = 0; i < 28 && me.primary.ammo < 3; i++) engine.step(input);
  assert.equal(me.primary.ammo, 3, 'Should reload exactly 1 shell per animation cycle');

  input.fire = true;
  input.fireJustPressed = true;
  engine.step(input);
  assert.equal(me.primary.reloadTimer, 0, 'SPAS-12 reloadTimer remains 0');
  assert.equal(me.primary.ammo, 2);
  // Release fire button so semi-auto SPAS-12 burstCount resets before next shot
  input.fire = false;
  input.fireJustPressed = false;
  engine.step(input);

  // Damage formula: Speed * HitMultiply * HitboxModifier + Vest (0.33 / 0.25)
  me.x = 640;
  me.y = 500;
  me.vx = 0;
  me.vy = 0;
  me.onGround = true;
  me.aimAngle = 0;
  me.binkAccum = 0;
  me.invulnTimer = 0;
  bot.health = 150;
  bot.vest = 100;
  bot.x = 688;
  bot.y = 500;
  bot.vx = 0;
  bot.vy = 0;
  bot.invulnTimer = 0;

  // Empty-mag auto-reload triggers once Spas-12 fireInterval (32) elapses and fire button is released
  me.primary.ammo = 1;
  me.primary.fireTimer = 0;
  input.twinAimActive = true;
  input.twinAimX = 1;
  input.twinAimY = 0;
  input.fire = true;
  input.fireJustPressed = true;
  engine.step(input);
  input.fire = false;
  input.fireJustPressed = false;
  for (let i = 0; i < 33; i++) engine.step(input);
  assert.equal(me.primary.ammo, 0);
  assert.equal(me.bodyAnimId, ANIM_ID.RELOAD);
  assert.equal(me.primary.reloadTimer, 0);
  assert.ok(bot.health < 150, 'Point-blank Spas-12 shot should damage bot');
  assert.ok(bot.vest < 100, 'Vest should absorb a portion of bullet damage');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat Control.pas / Sprites.pas parity: CHANGE frame 25, PUNCH/MELEE frames, THROW cancel vs release, ResolvePlayerControl, and CalculateRecoil', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('control_full_parity');
  registerCustomMap(arena);
  setLoadedBotsForTest([
    parseBotFile(makeBotIni({ name: 'DummyBot', color1: '$00FF0000', color2: '$0000FF00', accuracy: 0 }), 'DummyBot.bot'),
  ]);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'control_full_parity', mode: 'tm', playerTeam: 1, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'control_full_parity', mode: 'tm', playerTeam: 1, botCount: 1, primaryWeapon: 'ak74', secondaryWeapon: 'eagle' });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.team = 2;
  const empty = makeEmptyInput();
  me.invulnTimer = 0;
  bot.invulnTimer = 0;
  for (let i = 0; i < 25; i++) eng.step(empty);

  // 1. Control.pas:685-734: CHANGE switches activeSlot at frame 25 (not instantly on frame 1)
  me.activeSlot = 'primary';
  eng.step({ ...empty, switchWeapon: true });
  assert.equal(me.bodyAnimId, ANIM_ID.CHANGE);
  assert.equal(me.activeSlot, 'primary', 'Weapon must not swap before frame 25');
  while ((me.bodyAnimFrame ?? 1) < 24 && me.bodyAnimId === ANIM_ID.CHANGE) {
    eng.step(empty);
  }
  eng.step(empty); // reaches frame 25 -> swap
  assert.equal(me.activeSlot, 'secondary', 'Weapon must swap at CHANGE frame 25');

  // 2. Control.pas:459-461, 785-804: PUNCH bullet spawns on frame 11 (MELEE_TIMEOUT=1 hits adjacent target that tick)
  me.x = 400;
  me.y = 496;
  bot.x = 408;
  bot.y = 496;
  bot.health = 500;
  bot.vest = 0;
  me.bodyAnimId = ANIM_ID.STAND;
  me.activeSlot = 'secondary';
  me.secondary = eng.makeSlot('knife');
  me.hasKnife = true;
  eng.bullets = [];
  eng.step({ ...empty, fire: true, fireJustPressed: true });
  assert.equal(me.bodyAnimId, ANIM_ID.PUNCH);
  assert.equal(bot.health, 500, 'Knife punch must not hit on frame 1');
  while (me.bodyAnimId === ANIM_ID.PUNCH && (me.bodyAnimFrame ?? 1) < 11) {
    bot.x = me.x + 6;
    bot.y = me.y;
    bot.vx = 0;
    eng.step({ ...empty, mouseX: 900, mouseY: 450 });
  }
  assert.ok(bot.health < 500, 'Knife punch bullet must spawn & hit adjacent target at frame 11');
  assert.equal(me.bodyAnimFrame, 12);

  // 3. Control.pas:428-441, 807-825: KOLBA buttstock MELEE triggers within MELEE_DIST (<12) and spawns punch at frame 12
  me.activeSlot = 'primary';
  me.primary = eng.makeSlot('ak74');
  me.bodyAnimId = ANIM_ID.STAND;
  me.positionMode = 0;
  me.x = 400;
  me.y = 496;
  bot.x = 408;
  bot.y = 496;
  bot.vx = 0;
  bot.positionMode = 0;
  bot.bodyAnimId = ANIM_ID.STAND;
  bot.primary.fireTimer = 30;
  eng.bullets = [];
  bot.health = 500;
  bot.vest = 0;
  eng.step({ ...empty, fire: true, fireJustPressed: true });
  assert.equal(me.bodyAnimId, ANIM_ID.MELEE, 'Standing fire within MELEE_DIST must trigger KOLBA buttstock melee');
  for (let i = 0; i < 20 && bot.health >= 500; i++) {
    bot.x = me.x + 6;
    bot.y = me.y;
    bot.vx = 0;
    eng.step({ ...empty, mouseX: 900, mouseY: 450 });
  }
  assert.ok(bot.health < 500, 'Buttstock melee frame 12 punch bullet must hit adjacent target');

  // 4. Sprites.pas:4755-4868: releasing THROW at frame <= 14 cancels throw without consuming grenade; >= 15 throws
  me.bodyAnimId = ANIM_ID.STAND;
  me.grenades = 2;
  me.grenadeCanThrow = true;
  bot.x = 900;
  eng.bullets = [];
  eng.step({ ...empty, grenade: true });
  assert.equal(me.bodyAnimId, ANIM_ID.THROW);
  assert.ok((me.bodyAnimFrame ?? 1) <= 14);
  eng.step(empty); // release early
  assert.equal(me.grenades, 2, 'Releasing grenade at THROW frame <= 14 must cancel without throwing');
  assert.equal(eng.bullets.length, 0);

  eng.step({ ...empty, grenade: true });
  for (let i = 0; i < 16; i++) eng.step({ ...empty, grenade: true });
  assert.ok((me.bodyAnimFrame ?? 1) >= 15);
  eng.step(empty); // release >= 15
  assert.equal(me.grenades, 1, 'Releasing grenade at THROW frame >= 15 throws 1 grenade');
  assert.ok(eng.bullets.some((b) => b.style === 'fragnade'));

  // 5. Control.pas:176-202: ResolvePlayerControl reverses movement on Left+Right when grounded, preserves during jump
  me.onGround = true;
  me.legsAnimId = ANIM_ID.STAND;
  me.vx = 0;
  eng.step({ ...empty, right: true, mouseX: 900, mouseY: 450 });
  assert.equal(me.legsAnimId, ANIM_ID.RUN);
  eng.step({ ...empty, left: true, right: true, mouseX: 900, mouseY: 450 });
  assert.equal(me.legsAnimId, ANIM_ID.RUN_BACK, 'Pressing Left+Right while running right on ground switches movement left (RUN_BACK)');

  // 6. Bullets.pas:486-566: Realistic CalculateRecoil pitches mouse cursor up on burst fire
  const rEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'control_full_parity', realistic: true, mode: 'dm', botCount: 0 }, () => {});
  rEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'control_full_parity', realistic: true, mode: 'dm', botCount: 0, primaryWeapon: 'ak74' });
  const rMe = rEng.getMyPlayer()!;
  rMe.invulnTimer = 0;
  rMe.x = 400;
  rMe.y = 496;
  rMe.onGround = true;
  const shotInput: InputState = { ...empty, fire: true, fireJustPressed: true, mouseX: 900, mouseY: 450 };
  const initialMouseY = shotInput.mouseY;
  rEng.step(shotInput);
  assert.ok(shotInput.mouseY < initialMouseY, 'Realistic CalculateRecoil should kick aim cursor upward');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('Survival round reset restores flags and pickups, and loaded bots trigger FallSave jetting on vy > 3.35', () => {
  clearCustomMaps();
  const botProfile = parseBotFile(
    makeBotIni({ name: 'Boogie', color1: '$001020FF', color2: '$00304050', favWeapon: 'AK-74', accuracy: 20 }),
    'Boogie.bot'
  );
  setLoadedBotsForTest([botProfile]);

  const ctfMap: MapDef = {
    ...makeFlatTestMap('ctf_survival_test'),
    width: 1800,
    polys: [
      {
        points: [
          { x: 0, y: 500 },
          { x: 940, y: 500 },
          { x: 940, y: 650 },
          { x: 0, y: 650 },
        ],
        type: 'normal',
        fill: '#444',
      },
      {
        points: [
          { x: 940, y: 500 },
          { x: 1040, y: 500 },
          { x: 1040, y: 650 },
          { x: 940, y: 650 },
        ],
        type: 'deadly',
        fill: '#900',
      },
      {
        points: [
          { x: 1040, y: 500 },
          { x: 1800, y: 500 },
          { x: 1800, y: 650 },
          { x: 1040, y: 650 },
        ],
        type: 'normal',
        fill: '#444',
      },
    ],
    spawns: [
      { x: 100, y: 460, team: 1 },
      { x: 1600, y: 460, team: 2 },
    ],
    flagSpawns: {
      alpha: { x: 100, y: 495 },
      bravo: { x: 1600, y: 495 },
    },
    pickups: [{ id: 1, kind: 'medkit', x: 500, y: 490, active: false, respawnTimer: 300 }],
  };

  registerCustomMap(ctfMap);
  const engine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'ctf_survival_test' }, () => {});
  engine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'ctf_survival_test',
    mode: 'ctf',
    survival: true,
    playerTeam: 1,
    botCount: 1,
  });

  assert.equal(engine.pickups.length, 0, 'Survival starts with 0 map pickups (Game.pas:687-706)');

  const me = engine.getMyPlayer()!;
  me.x = 100;
  me.y = 490;
  const bot = engine.players.find((p) => p.isBot && p.team === 2)!;
  assert.ok(bot);
  const bravoFlag = engine.flags.find((f) => f.team === 2)!;
  bravoFlag.atHome = false;
  bravoFlag.carrierId = null;
  bravoFlag.x = 1300;
  bravoFlag.y = 495;

  bot.x = 1300;
  bot.y = 200;
  bot.vx = 0;
  bot.vy = 4.0;
  bot.onGround = false;
  bot.jetFuel = 100;

  const empty = makeEmptyInput();
  engine.step(empty);
  assert.equal(bot.bot?.fallSave, 1, 'FallSave activates when vy > 3.35 (AI.pas:1079)');
  assert.equal(bot.jetting, true, 'Bot should jet during FallSave');
  bot.vy = 1.0;
  engine.step(empty);
  assert.equal(bot.bot?.fallSave, 0, 'FallSave clears when vy < 1.35 (AI.pas:1081)');

  me.alive = true;
  bravoFlag.atHome = false;
  bravoFlag.x = 900;
  engine.pickups.push({
    id: 99,
    kind: 'medkit',
    x: 500,
    y: 490,
    spawnX: 500,
    spawnY: 490,
    active: false,
    respawnTimer: 400,
    bobOffset: 0,
  });

  bot.alive = true;
  bot.health = 10;
  bot.invulnTimer = 0;
  engine.applyDamage(bot, 450, 0, 'knife', 'chest', bot.x, bot.y, true);
  for (let i = 0; i < 310; i++) engine.step(empty);

  assert.equal(engine.survivalRound, 2, 'Survival round should increment after SURVIVAL_RESPAWNTIME (300) ticks');
  assert.equal(bravoFlag.atHome, true, 'Flags must return home on Survival round reset');
  assert.equal(engine.pickups[0].active, true, 'Pickups must reactivate on Survival round reset');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat develop sync: poly type 23, thrownknife, 420 tick timeouts, 5x cluster split, regenerates (+2/12t), and chain explosions', () => {
  // 1. PMS poly type 23 -> nonFlaggerCollides (PolyMap.pas:62)
  const buf = buildSyntheticPms();
  const view = new DataView(buf);
  // First polygon type byte sits at: header(4 + 39 + 25 + 4*3 + 4 + 4 = 88) + polyCount(4) + 3*28(84) + 36(perp) = 212
  view.setUint8(212, 23);
  const parsed23 = parsePmsFile(buf, 'type23.pms');
  assert.equal(parsed23.map.polys[0].type, 'nonFlaggerCollides23');
  assert.equal(polyBlocksPlayer(parsed23.map.polys[0], 1, false), false);
  assert.equal(polyBlocksPlayer(parsed23.map.polys[0], 1, true), false);
  assert.equal(polyBlocksBullet(parsed23.map.polys[0], 1), false);

  // 2. Thrownknife definition (Weapons.pas:79, 113, 1311-1324)
  const tk = getWeaponDef('thrownknife', false);
  assert.equal(tk.num, 53);
  assert.equal(tk.speed, 6);
  assert.equal(tk.inheritedVelocity, 0);
  assert.equal(tk.bulletStyle, 'thrownknife');
  assert.equal(getWeaponDef('thrownknife', true).hitMultiply, 2250);

  // 3. M79 timeout = BULLET_TIMEOUT (420), clusternade split = 5 on wall hit & kill on timeout, thrownknife speed = 9.0
  clearCustomMaps();
  setLoadedBotsForTest([]);
  const map = makeFlatTestMap('sync_arena');
  registerCustomMap(map);
  const engine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'sync_arena' }, () => {});
  engine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'sync_arena',
    mode: 'dm',
    primaryWeapon: 'm79',
    secondaryWeapon: 'knife',
    bonusFrequency: 3,
    botCount: 0,
  });
  const me = engine.getMyPlayer()!;
  me.x = 500;
  me.y = 480;
  me.vx = 0;
  me.vy = 0;
  me.invulnTimer = 0;
  me.primary.ammo = 1;
  me.primary.reloadTimer = 0;
  me.primary.fireTimer = 0;

  const input = makeEmptyInput();
  input.twinAimActive = true;
  input.twinAimX = 1;
  input.twinAimY = 0;
  input.fire = true;
  input.fireJustPressed = true;
  engine.step(input);
  input.fire = false;
  input.fireJustPressed = false;
  const m79Shot = engine.bullets.find((b) => b.style === 'm79');
  assert.ok(m79Shot);
  assert.equal(m79Shot.maxTimeout, BULLET_TIMEOUT);

  // Control.pas:625, 749-785: Thrownknife enters THROW_WEAPON (speed=2), throws on release (D=min(max(frame,8),16)/16) or frame 16 (full 9.0 * BULLET_DAMPING)
  engine.bullets = [];
  me.activeSlot = 'secondary';
  me.hasKnife = true;
  me.vx = 4;
  me.aimAngle = 0;
  input.dropWeapon = true;
  engine.step(input);
  assert.equal(engine.bullets.some((b) => b.style === 'thrownknife'), false, 'Knife must wind up before throwing');
  input.dropWeapon = false;
  engine.step(input);
  const releaseThrown = engine.bullets.find((b) => b.style === 'thrownknife');
  assert.ok(releaseThrown, 'Releasing dropWeapon must throw knife at minimum 0.5x power');
  assert.ok(
    Math.abs(releaseThrown.vx - 9.0 * 0.5 * BULLET_DAMPING) < 0.01,
    `Expected half-power thrownknife vx=${9.0 * 0.5 * BULLET_DAMPING}, got ${releaseThrown.vx}`
  );
  assert.equal(releaseThrown.weaponId, 'thrownknife');

  // Re-equip knife and hold until frame 16 (Speed=2 -> 30 ticks) for full 1.0x power
  engine.bullets = [];
  me.secondary = engine.makeSlot('knife');
  me.activeSlot = 'secondary';
  me.hasKnife = true;
  me.dontDropWeapon = false;
  input.dropWeapon = true;
  for (let t = 0; t < 31; t++) engine.step(input);
  input.dropWeapon = false;
  const fullThrown = engine.bullets.find((b) => b.style === 'thrownknife');
  assert.ok(fullThrown, 'Holding dropWeapon to frame 16 must throw knife at full power');
  assert.ok(Math.abs(fullThrown.vx - 9.0 * BULLET_DAMPING) < 0.01, `Expected full thrownknife vx=${9.0 * BULLET_DAMPING}, got ${fullThrown.vx}`);

  // Clusternade timeout calls Kill without splitting
  engine.bullets = [
    {
      id: 9001,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'clusternade',
      style: 'clusternade',
      x: 500,
      y: 200,
      px: 500,
      py: 200,
      startX: 500,
      startY: 200,
      degradeCount: 0,
      vx: 0,
      vy: 0,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 1,
      maxTimeout: 180,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  assert.equal(engine.bullets.length, 0, 'Clusternade should disappear on timeout without splitting');

  // Clusternade wall hit splits into 5 clusters with frag.hitMultiply / 2 and BULLET_TIMEOUT
  engine.bullets = [
    {
      id: 9002,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'clusternade',
      style: 'clusternade',
      x: 500,
      y: 496,
      px: 500,
      py: 496,
      startX: 500,
      startY: 496,
      degradeCount: 0,
      vx: 2,
      vy: 10,
      hitMultiply: 1500,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 0.88,
      timeout: 120,
      maxTimeout: 180,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  const clusters = engine.bullets.filter((b) => b.style === 'cluster');
  assert.equal(clusters.length, 5, 'Clusternade must spawn 5 sub-clusters on map collision');
  assert.equal(clusters[0].hitMultiply, 750);
  assert.equal(clusters[0].maxTimeout, BULLET_TIMEOUT);

  // Chain explosion: fragnade within AFTER_EXPLOSION_RADIUS (50) detonates when m79 explodes
  engine.bullets = [
    {
      id: 9010,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'm79',
      style: 'm79',
      x: 700,
      y: 300,
      px: 700,
      py: 300,
      startX: 700,
      startY: 300,
      degradeCount: 0,
      vx: 0,
      vy: 0,
      hitMultiply: 1550,
      modHead: 1.15,
      modChest: 1,
      modLegs: 0.9,
      push: 0.036,
      bink: 0,
      baseSpeed: 10.7,
      drag: 1,
      timeout: 1,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
    {
      id: 9011,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 730,
      y: 300,
      px: 730,
      py: 300,
      startX: 730,
      startY: 300,
      degradeCount: 0,
      vx: 0,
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
      maxTimeout: 180,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  assert.equal(engine.bullets.length, 0, 'Nearby fragnade within AFTER_EXPLOSION_RADIUS must chain-detonate');

  // Regenerates polygon heals +2 every 12 ticks (Sprites.pas:3128-3139)
  map.polys[0].type = 'regenerates';
  me.x = 500;
  me.y = 500;
  me.vx = 0;
  me.vy = 0;
  me.onGround = true;
  me.health = 100;
  engine.ticks = 11;
  engine.step(makeEmptyInput());
  assert.equal(me.health, 102, 'Regenerates poly must heal +2 on tick divisible by 12');

  // Verify Cvar.pas / Constants.pas defaults
  assert.equal(DEFAULT_RESPAWN_TIME, 180);
  assert.equal(DEFAULT_MAX_GRENADES, 2);
  assert.equal(MULTIKILL_INTERVAL, 180);
  assert.equal(SOUND_MAXDIST, 750);
  assert.equal(INF_REDAWARD, 30);
  assert.equal(STAT_RADIUS, 15);
  assert.equal(M2GUN_OVERAIM, 4);
  assert.equal(PART_RADIUS, 7);
  assert.equal(ARROW_RESIST, 280);

  // Verify 7-point BodyPartsPriority = [12, 11, 10, 6, 5, 4, 3] (Bullets.pas:1419, 2432)
  assert.deepEqual(
    engine.getBodyParts(me).map((bp) => bp.id),
    [12, 11, 10, 6, 5, 4, 3]
  );
  // Sprites.pas:389,3580: starting grenades = sv_maxgrenades div 2 = 1 (and GrenadePacks=4 in PMS does not override)
  assert.equal(me.grenades, Math.floor(DEFAULT_MAX_GRENADES / 2));

  // Sprites.pas:1276-1280: holding Rambo Bow heals +1 HP every 3 ticks up to maxHealth
  me.holdingBow = true;
  me.health = 100;
  engine.ticks = 2;
  engine.step(makeEmptyInput());
  assert.equal(me.health, 101, 'Rambo Bow must heal +1 HP on tick divisible by 3');
  me.holdingBow = false;

  // Sprites.pas:4805-4836: throwing grenade after charging uses full GRENADE_TIMEOUT (180), no fuse cooking
  engine.bullets = [];
  me.grenades = 1;
  me.invulnTimer = 0;
  const nadeIn = makeEmptyInput();
  nadeIn.grenade = true;
  for (let i = 0; i < 16; i++) engine.step(nadeIn);
  nadeIn.grenade = false;
  nadeIn.grenadeJustReleased = true;
  engine.step(nadeIn);
  const thrownNade = engine.bullets.find((b) => b.style === 'fragnade');
  assert.ok(thrownNade, 'Expected thrown fragnade');
  assert.equal(thrownNade.timeout, 179, 'Expected full GRENADE_TIMEOUT (180 - 1 tick after spawn)');

  // Bullets.pas:1268-1279: regular arrow sticks on wall hit and caps timeout at ARROW_RESIST (280)
  engine.bullets = [
    {
      id: 9015,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'bow',
      style: 'arrow',
      x: 700,
      y: 496,
      px: 700,
      py: 490,
      startX: 700,
      startY: 400,
      degradeCount: 0,
      vx: 0,
      vy: 15,
      hitMultiply: 1.5,
      modHead: 1.15,
      modChest: 1,
      modLegs: 0.9,
      push: 0.01,
      bink: 0,
      baseSpeed: 21,
      drag: 1,
      timeout: 400,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  const stuckArrow = engine.bullets.find((b) => b.id === 9015);
  assert.ok(stuckArrow && stuckArrow.stuck, 'Arrow must stick in polygon on collision');
  assert.equal(stuckArrow.timeout, ARROW_RESIST - 1, 'Stuck arrow timeout caps at ARROW_RESIST (280) then decrements to 279 per Bullets.pas:652,1275');

  // M2 bullet triggers flak explosion on timeout (Bullets.pas:678-682)
  map.polys[0].type = 'normal';
  const prevParticles = engine.particles.length;
  engine.bullets = [
    {
      id: 9020,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'm2',
      style: 'm2',
      x: 600,
      y: 300,
      px: 600,
      py: 300,
      startX: 600,
      startY: 300,
      degradeCount: 0,
      vx: 0,
      vy: 0,
      hitMultiply: 1.8,
      modHead: 1.1,
      modChest: 0.95,
      modLegs: 0.85,
      push: 0.0088,
      bink: 12,
      baseSpeed: 36,
      drag: 0.996,
      timeout: 1,
      maxTimeout: 60,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  assert.equal(engine.bullets.length, 0);
  assert.ok(engine.particles.length > prevParticles, 'M2 timeout must spawn flak explosion particles');

  // Bonus pickup blocked during spawn protection (Things.pas:1716-1719) & heals to maxHealth (Things.pas:2121)
  engine.config.bonusBerserker = true;
  engine.pickups = [{ id: 1, kind: 'berserker', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  me.invulnTimer = 30;
  me.health = 50;
  me.bonus = 'none';
  engine.step(makeEmptyInput());
  assert.equal(me.bonus, 'none', 'Cannot pick up berserker during spawn protection');
  me.invulnTimer = 0;
  engine.step(makeEmptyInput());
  assert.equal(me.bonus, 'berserker', 'Picks up berserker once spawn protection ends');
  assert.equal(me.health, me.maxHealth, 'Berserker pickup must restore health to maxHealth');

  // Cvar.pas:942-946: vest/clusters are gated by sv_bonus_frequency > 0
  engine.setConfig({ bonusFrequency: 0, bonusVest: true });
  me.vest = 0;
  engine.pickups = [{ id: 2, kind: 'vest', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  engine.step(makeEmptyInput());
  assert.equal(me.vest, 0, 'Vest pickup must be disabled when sv_bonus_frequency is 0');

  // Cvar.pas:1043: sv_bullettime defaults to False (bulletTimeTimer = 0 until enabled and triggered); EMPTY_MAP carries no invented flag spawns
  assert.equal(Boolean(engine.config.bulletTime), false, 'sv_bullettime must default to false');
  assert.equal(engine.bulletTimeTimer, 0, 'bulletTimeTimer must stay 0 when sv_bullettime is false');
  assert.deepEqual(EMPTY_MAP.flagSpawns, {}, 'EMPTY_MAP must not contain invented flag coordinates');

  // PolyMap.pas:45,48 + Sprites.pas:3082-3106: code 6 -> bloodyDeadly (450+Health), code 9 -> lava (hurts, not instant kill)
  const buf6 = buildSyntheticPms();
  new DataView(buf6).setUint8(212, 6);
  assert.equal(parsePmsFile(buf6, 'type6.pms').map.polys[0].type, 'bloodyDeadly');
  const buf9 = buildSyntheticPms();
  new DataView(buf9).setUint8(212, 9);
  assert.equal(parsePmsFile(buf9, 'type9.pms').map.polys[0].type, 'lava');

  // Constants from Sprites.pas:53 & Things.pas:203
  assert.equal(TOUCHDOWN_RADIUS, 28);
  assert.equal(FLAG_RADIUS, 19);

  // Returning own flag must NOT increment player.captures (Things.pas:1824-1849)
  const ctfMap: MapDef = {
    ...makeFlatTestMap('flag_return_test'),
    flagSpawns: { alpha: { x: 200, y: 495 }, bravo: { x: 900, y: 495 } },
  };
  registerCustomMap(ctfMap);
  const ctfEngine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'flag_return_test' }, () => {});
  ctfEngine.startMatch({ ...DEFAULT_CONFIG, mapId: 'flag_return_test', mode: 'ctf', playerTeam: 1, botCount: 0 });
  const ctfMe = ctfEngine.getMyPlayer()!;
  const alphaFlag = ctfEngine.flags.find((f) => f.team === 1)!;
  alphaFlag.atHome = false;
  alphaFlag.carrierId = null;
  alphaFlag.dropTimer = 600;
  alphaFlag.x = 500;
  alphaFlag.y = 495;
  ctfMe.x = 500;
  ctfMe.y = 495;
  ctfMe.alive = true;
  ctfMe.captures = 0;
  ctfMe.invulnTimer = 20;
  ctfEngine.step(makeEmptyInput());
  assert.equal(alphaFlag.atHome, false, 'Cannot interact with flag during spawn protection');
  ctfMe.invulnTimer = 0;
  ctfEngine.step(makeEmptyInput());
  assert.equal(alphaFlag.atHome, true, 'Walking onto dropped own flag returns it home');
  assert.equal(ctfMe.captures, 0, 'Returning own flag must not increment captures');

  // Constants.pas:184 & Cvar.pas:986
  assert.equal(PREDATORALPHA, 5);
  assert.equal(DEFAULT_HEALTH_COOLDOWN, 120);

  // Bullets.pas:1280-1305: fragnade reflects with GRENADE_SURFACECOEF (0.88), flame bounces & caps timeout at 16
  engine.bullets = [
    {
      id: 9030,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'fragnade',
      style: 'fragnade',
      x: 700,
      y: 496,
      px: 700,
      py: 490,
      startX: 700,
      startY: 400,
      degradeCount: 0,
      vx: 0,
      vy: 10,
      hitMultiply: 1.5,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 10,
      drag: GRENADE_SURFACECOEF,
      timeout: 120,
      maxTimeout: 180,
      bounces: 0,
      trail: [],
    },
    {
      id: 9031,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'flamer',
      style: 'flame',
      x: 720,
      y: 496,
      px: 720,
      py: 490,
      startX: 720,
      startY: 400,
      degradeCount: 0,
      vx: 0,
      vy: 10,
      hitMultiply: 0.14,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 10,
      drag: 1,
      timeout: 30,
      maxTimeout: 32,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(makeEmptyInput());
  const bouncedFlame = engine.bullets.find((b) => b.id === 9031);
  assert.ok(bouncedFlame, 'Flame must bounce on polygon collision rather than vanish');
  assert.equal(bouncedFlame.timeout, 15, 'Flame timeout caps at 16 on wall bounce then decrements to 15 per Bullets.pas:652,1302');
  const bouncedNade = engine.bullets.find((b) => b.id === 9030);
  assert.ok(bouncedNade, 'Fragnade must bounce on polygon collision');
  // Bullets.pas:1289-1300: ClosestPerpendicular subtracts penetration Perp*D and scales by GRENADE_SURFACECOEF (0.88), reversing upward on next step
  assert.ok(
    bouncedNade.bounces === 1 && bouncedNade.vy < 2.0,
    `Fragnade first bounce tick must apply ClosestPerpendicular slowdown, got vy=${bouncedNade.vy}`
  );
  engine.step(makeEmptyInput());
  assert.ok(bouncedNade.vy < 0, `Fragnade must reverse upward after ClosestPerpendicular bounce, got vy=${bouncedNade.vy}`);

  // Things.pas:1553-1602, 2006-2018 & Cvar.pas:986: medkit respawns immediately & enforces sv_healthcooldown
  engine.pickups = [{ id: 5, kind: 'medkit', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  me.health = 50;
  engine.step(makeEmptyInput());
  assert.equal(me.health, me.maxHealth, 'Medkit heals to maxHealth');
  assert.equal(engine.pickups[0].active, true, 'Medkit respawns immediately without 18s delay');
  me.health = 50;
  engine.step(makeEmptyInput());
  assert.equal(me.health, 50, 'Medkit blocked during sv_healthcooldown (120 ticks)');

  clearCustomMaps();
});

test('OpenSoldat GitHub sync: BulletParts Euler, stuck arrow fall, prone jetpack, minigun recoil, Rambo immunity, pierce, punch disarm, OwnerVulnerableTime, and NoCollision', () => {
  clearCustomMaps();
  const botProfile = parseBotFile(
    makeBotIni({ name: 'TargetBot', color1: '$001020FF', color2: '$00304050', favWeapon: 'AK-74', accuracy: 20 }),
    'TargetBot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const map = makeFlatTestMap('ballistics_sync');
  registerCustomMap(map);

  assert.equal(PLAYERNAME_CHARS, 24);
  assert.equal(BULLET_GRAVITY_MULTIPLIER, 2.25);
  assert.equal(BULLET_DAMPING, 0.99);

  const engine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'ballistics_sync' }, () => {});
  engine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'ballistics_sync',
    mode: 'dm',
    primaryWeapon: 'minigun',
    secondaryWeapon: 'noweapon',
    botCount: 1,
  });

  const me = engine.getMyPlayer()!;
  const bot = engine.players.find((p) => p.isBot)!;
  const empty = makeEmptyInput();

  // 1. BulletParts Euler (2.25 * GRAVITY, 0.99 damping, flame lift -0.15)
  engine.bullets = [
    {
      id: 9101,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'ak74',
      style: 'plain',
      x: 500,
      y: 200,
      px: 500,
      py: 200,
      startX: 500,
      startY: 200,
      degradeCount: 0,
      vx: 20,
      vy: 0,
      hitMultiply: 1,
      modHead: 1.15,
      modChest: 1,
      modLegs: 0.9,
      push: 0,
      bink: -12,
      baseSpeed: 24.6,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
    {
      id: 9102,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'flamer',
      style: 'flame',
      x: 500,
      y: 240,
      px: 500,
      py: 240,
      startX: 500,
      startY: 240,
      degradeCount: 0,
      vx: 10,
      vy: 0,
      hitMultiply: 0.14,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 10,
      drag: 1,
      timeout: 30,
      maxTimeout: 32,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(empty);
  const plainB = engine.bullets.find((b) => b.id === 9101)!;
  const flameB = engine.bullets.find((b) => b.id === 9102)!;
  assert.ok(Math.abs(plainB.vx - 20 * BULLET_DAMPING) < 1e-6);
  assert.ok(Math.abs(plainB.vy - BULLET_GRAVITY_MULTIPLIER * GRAVITY * BULLET_DAMPING) < 1e-6);
  assert.ok(Math.abs(flameB.vy - (BULLET_GRAVITY_MULTIPLIER * GRAVITY - 0.15) * BULLET_DAMPING) < 1e-6);

  // 2. Stuck arrow resumes gravity when timeout < 20 (Bullets.pas:1276-1278)
  engine.bullets = [
    {
      id: 9103,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'bow',
      style: 'arrow',
      x: 500,
      y: 300,
      px: 500,
      py: 300,
      startX: 500,
      startY: 300,
      degradeCount: 0,
      vx: 0,
      vy: 0,
      hitMultiply: 1.5,
      modHead: 1.15,
      modChest: 1,
      modLegs: 0.9,
      push: 0,
      bink: 0,
      baseSpeed: 21,
      drag: 1,
      timeout: 20,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      stuck: true,
      trail: [],
    },
  ];
  engine.step(empty);
  const unstuckArrow = engine.bullets.find((b) => b.id === 9103)!;
  assert.equal(unstuckArrow.stuck, false, 'Stuck arrow must unstick once timeout drops below 20');
  assert.ok(unstuckArrow.vy > 0, 'Unstuck arrow must resume falling under BulletParts gravity');

  // 3. Prone jetpack applies horizontal (facing * JETSPEED) / 2 while airborne & prone (Control.pas:373-374)
  me.x = 400;
  me.y = 440;
  me.vx = 0;
  me.vy = 0;
  me.prone = true;
  me.crouching = false;
  me.onGround = false;
  me.facing = 1;
  me.jetFuel = 100;
  const jetIn = makeEmptyInput();
  jetIn.prone = true;
  jetIn.jet = true;
  jetIn.twinAimActive = true;
  jetIn.twinAimX = 1;
  jetIn.twinAimY = 0;
  engine.step(jetIn);
  // Exact ServerLoop.pas:361-365 order: ControlSprite queues fx on tick 1, DoEulerTimeStepFor integrates it into vx on tick 2
  assert.ok(Math.abs((me.fx ?? 0) - JETSPEED / 2) < 1e-6, `Prone jetpack fx mismatch: ${me.fx}`);
  engine.step(makeEmptyInput());
  assert.ok(Math.abs(me.vx - (JETSPEED / 2) * SPRITE_DAMPING) < 0.01, `Prone jetpack vx mismatch: ${me.vx}`);

  // 4. Minigun 0.6x recoil multiplier (Sprites.pas:4221)
  me.prone = false;
  me.onGround = false;
  me.vx = 0;
  me.vy = 0;
  me.aimAngle = 0;
  me.primary.ammo = 50;
  me.primary.fireTimer = 0;
  me.primary.reloadTimer = 0;
  const miniDef = getWeaponDef('minigun', false);
  const miniFire = makeEmptyInput();
  miniFire.fire = true;
  miniFire.fireJustPressed = true;
  miniFire.twinAimActive = true;
  miniFire.twinAimX = 1;
  miniFire.twinAimY = 0;
  engine.step(miniFire);
  // Step applies PhysicsUpdate velocity before fireWeapon in same tick, or check k after firing; check vx is damped toward -push * 0.6
  assert.ok(Math.abs(me.vx + miniDef.push * 0.6) < 0.02, `Expected minigun recoil ~-${miniDef.push * 0.6}, got ${me.vx}`);

  // 5. Bullet piercing (>23 speed -> 0.75, sets hitBodyId so same target isn't re-hit)
  me.invulnTimer = 0;
  bot.invulnTimer = 0;
  bot.alive = true;
  bot.health = 150;
  bot.vest = 0;
  bot.x = 600;
  bot.y = 480;
  engine.bullets = [
    {
      id: 9104,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'barrett',
      style: 'plain',
      x: 604,
      y: 472,
      px: 570,
      py: 472,
      startX: 500,
      startY: 472,
      degradeCount: 0,
      vx: 30,
      vy: 0,
      hitMultiply: 1.5,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 65,
      baseSpeed: 55,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(empty);
  const pierced = engine.bullets.find((b) => b.id === 9104);
  assert.ok(pierced, 'High-velocity plain bullet (>23) must pierce through first target');
  assert.equal(pierced.hitBodyId, bot.id);
  assert.ok(Math.abs(pierced.vx - 30 * BULLET_DAMPING * 0.75) < 0.05);

  // 6. OwnerVulnerableTime prevents immediate self-hit until timeout < BULLET_TIMEOUT - 20
  me.x = 300;
  me.y = 480;
  me.health = 150;
  me.vest = 0;
  me.invulnTimer = 0;
  engine.bullets = [
    {
      id: 9105,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'deagles',
      style: 'plain',
      x: 302,
      y: 472,
      px: 295,
      py: 472,
      startX: 295,
      startY: 472,
      degradeCount: 0,
      vx: 5,
      vy: 0,
      hitMultiply: 1.5,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 19,
      drag: 1,
      timeout: BULLET_TIMEOUT - 5,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(empty);
  assert.equal(me.health, 150, 'Owner cannot be hit before OwnerVulnerableTime elapses');

  // 7. NoCollision WEAPON_NOCOLLISION_ENEMY skips enemy collision, and punch disarms enemy
  engine.bullets = [
    {
      id: 9106,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'deagles',
      style: 'plain',
      noCollision: WEAPON_NOCOLLISION_ENEMY,
      x: 604,
      y: 472,
      px: 580,
      py: 472,
      startX: 500,
      startY: 472,
      degradeCount: 0,
      vx: 18,
      vy: 0,
      hitMultiply: 2,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 19,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  const botHealthBefore = bot.health;
  engine.step(empty);
  assert.equal(bot.health, botHealthBefore, 'WEAPON_NOCOLLISION_ENEMY must skip enemy hit');

  bot.activeSlot = 'primary';
  bot.primary.id = 'ak74';
  bot.primary.fireTimer = 30;
  bot.holdingBow = false;
  engine.bullets = [
    {
      id: 9107,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'noweapon',
      style: 'punch',
      x: bot.x + 2,
      y: bot.y - 8,
      px: bot.x - 10,
      py: bot.y - 8,
      startX: bot.x - 10,
      startY: bot.y - 8,
      degradeCount: 0,
      vx: 5,
      vy: 0,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 5,
      drag: 1,
      timeout: 6,
      maxTimeout: 6,
      bounces: 0,
      trail: [],
    },
  ];
  engine.step(empty);
  assert.equal(bot.bodyAnimId, ANIM_ID.THROW_WEAPON, 'Punch must trigger THROW_WEAPON animation (Bullets.pas:1707)');
  assert.equal(bot.bodyAnimFrame, 11, 'Punch THROW_WEAPON starts at frame 11');
  for (let i = 0; i < 9; i++) engine.step(empty);
  assert.equal(bot.primary.id, 'noweapon', 'Punch must disarm non-bow enemy primary weapon at THROW_WEAPON frame 19');

  // 8. Rambo mode: non-Rambo players cannot hurt each other while a 3rd player holds the bow
  const ramboEngine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'ballistics_sync' }, () => {});
  setLoadedBotsForTest([botProfile, { ...botProfile, name: 'RamboHolder' }]);
  ramboEngine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'ballistics_sync',
    mode: 'rambo',
    botCount: 2,
  });
  const rMe = ramboEngine.getMyPlayer()!;
  const rTarget = ramboEngine.players.find((p) => p.name === 'TargetBot')!;
  const rHolder = ramboEngine.players.find((p) => p.name === 'RamboHolder')!;
  rMe.holdingBow = false;
  rTarget.holdingBow = false;
  rHolder.holdingBow = true;
  rHolder.primary.ammo = 0;
  rHolder.secondary.ammo = 0;
  rHolder.x = 50;
  rHolder.y = 460;
  rTarget.health = 150;
  rTarget.vest = 0;
  rTarget.invulnTimer = 0;
  ramboEngine.bullets = [
    {
      id: 9201,
      ownerId: rMe.id,
      ownerTeam: rMe.team,
      weaponId: 'eagle',
      style: 'plain',
      x: rTarget.x + 2,
      y: rTarget.y - 8,
      px: rTarget.x - 10,
      py: rTarget.y - 8,
      startX: rTarget.x - 10,
      startY: rTarget.y - 8,
      degradeCount: 0,
      vx: 15,
      vy: 0,
      hitMultiply: 2,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 19,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  ramboEngine.step(empty);
  assert.equal(rTarget.health, 150, 'Non-Rambo players cannot damage each other while someone holds the bow');

  // 9. Pointmatch multikill scoring (2nd kill = DOUBLE KILL -> 2x pts) & disarmed death does not drop noweapon
  const pmEngine = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'ballistics_sync' }, () => {});
  setLoadedBotsForTest([botProfile]);
  pmEngine.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'ballistics_sync',
    mode: 'pm',
    botCount: 1,
  });
  const pmMe = pmEngine.getMyPlayer()!;
  const pmBot = pmEngine.players.find((p) => p.isBot)!;
  pmMe.kills = 0;
  pmMe.carryingYellowFlag = false;
  pmMe.multikillCount = 0;
  pmMe.multikillTimer = 0;
  pmBot.primary.id = 'noweapon';
  pmBot.holdingBow = false;
  pmBot.invulnTimer = 0;
  pmBot.vest = 0;
  pmBot.health = 10;
  pmEngine.droppedWeapons = [];
  pmEngine.bullets = [
    {
      id: 9301,
      ownerId: pmMe.id,
      ownerTeam: pmMe.team,
      weaponId: 'barrett',
      style: 'plain',
      x: pmBot.x + 2,
      y: pmBot.y - 8,
      px: pmBot.x - 10,
      py: pmBot.y - 8,
      startX: pmBot.x - 10,
      startY: pmBot.y - 8,
      degradeCount: 0,
      vx: 30,
      vy: 0,
      hitMultiply: 4.45,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 55,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  pmEngine.step(empty);
  assert.equal(pmMe.kills, 1, '1st kill awards 1 point');
  assert.equal(pmEngine.droppedWeapons.length, 0, 'Disarmed victim must not drop noweapon on death');

  pmBot.alive = true;
  pmBot.health = 10;
  pmBot.invulnTimer = 0;
  pmBot.vest = 0;
  pmEngine.bullets = [
    {
      id: 9302,
      ownerId: pmMe.id,
      ownerTeam: pmMe.team,
      weaponId: 'barrett',
      style: 'plain',
      x: pmBot.x + 2,
      y: pmBot.y - 8,
      px: pmBot.x - 10,
      py: pmBot.y - 8,
      startX: pmBot.x - 10,
      startY: pmBot.y - 8,
      degradeCount: 0,
      vx: 30,
      vy: 0,
      hitMultiply: 4.45,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 55,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  pmEngine.step(empty);
  assert.equal(pmMe.kills, 2, '2nd consecutive kill in PM checks pre-increment MultiKills=1 so awards 1 point (1 + 1 = 2)');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat develop sync: PMS collider radius/1.7, unclamped bounciness, semi-auto lock, thrownknife pickup/damage, HitSpot ricochet, FlameGod, Rambo penalty, and M2 auto-mount', () => {
  clearCustomMaps();

  // 1. Unclamped bounciness from Normals[3] (PolyMap.pas:236)
  const bouncyBuf = buildSyntheticPms();
  const bView = new DataView(bouncyBuf);
  // First poly perpendiculars start at 88 + 4 + 3*28 = 176; Normals[3] is at +24, +28 (200, 204); polyType at 212
  bView.setFloat32(200, 3.0, true);
  bView.setFloat32(204, 4.0, true);
  bView.setUint8(212, 18); // bouncy
  const bouncyMap = parsePmsFile(bouncyBuf, 'bouncy.pms').map;
  assert.equal(bouncyMap.polys[0].type, 'bouncy');
  assert.equal(bouncyMap.polys[0].bounciness, 5.0, 'Bounciness must equal unclamped |Normals[3]|');

  // 2. .PMS collider stops bullets & drops thrown knife at col.r / 1.7 without ricocheting
  const colMap: MapDef = {
    ...makeFlatTestMap('col_sync'),
    colliders: [{ x: 600, y: 460, r: 34 }], // r / 1.7 = 20
  };
  const botProfile = parseBotFile(
    makeBotIni({ name: 'SyncBot', color1: '$001020FF', color2: '$00304050', favWeapon: 'AK-74', accuracy: 20 }),
    'SyncBot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  registerCustomMap(colMap);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'col_sync' }, () => {});
  eng.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'col_sync',
    mode: 'dm',
    primaryWeapon: 'eagle',
    secondaryWeapon: 'knife',
    botCount: 1,
  });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  const empty = makeEmptyInput();

  // Collider hit by plain bullet (>50 from start) stops instead of ricocheting
  eng.bullets = [
    {
      id: 9401,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'ak74',
      style: 'plain',
      x: 615,
      y: 460,
      px: 560,
      py: 460,
      startX: 400,
      startY: 460,
      hitSpotX: 400,
      hitSpotY: 460,
      degradeCount: 0,
      vx: 24,
      vy: 0,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 24,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(empty);
  assert.equal(eng.bullets.some((b) => b.id === 9401), false, 'PMS collider must stop bullets without ricochet');

  // Collider hit by thrownknife spawns pickupable knife
  eng.droppedWeapons = [];
  eng.bullets = [
    {
      id: 9402,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'thrownknife',
      style: 'thrownknife',
      x: 610,
      y: 460,
      px: 560,
      py: 460,
      startX: 400,
      startY: 460,
      hitSpotX: 400,
      hitSpotY: 460,
      degradeCount: 0,
      vx: 9,
      vy: 0,
      hitMultiply: 1500,
      modHead: 1.15,
      modChest: 1,
      modLegs: 0.9,
      push: 0,
      bink: 0,
      baseSpeed: 9,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(empty);
  assert.equal(eng.bullets.some((b) => b.id === 9402), false);
  assert.equal(eng.droppedWeapons.length, 1);
  assert.equal(eng.droppedWeapons[0].weaponId, 'knife');

  // 3. Semi-auto (eagle) click-release lock prevents hold-to-auto for human players
  me.invulnTimer = 0;
  bot.x = 200;
  me.x = 500;
  me.activeSlot = 'primary';
  me.primary.id = 'eagle';
  me.primary.ammo = 7;
  me.primary.reloadTimer = 0;
  me.primary.fireTimer = 0;
  me.burstCount = 0;
  const holdFire = makeEmptyInput();
  holdFire.fire = true;
  holdFire.fireJustPressed = true;
  eng.step(holdFire);
  assert.equal(me.primary.ammo, 6, 'First click fires eagle');
  holdFire.fireJustPressed = false;
  for (let i = 0; i < 40; i++) eng.step(holdFire);
  assert.equal(me.primary.ammo, 6, 'Holding fire on semi-auto eagle must not auto-fire');
  eng.step(empty);
  holdFire.fireJustPressed = true;
  eng.step(holdFire);
  assert.equal(me.primary.ammo, 5, 'Releasing and clicking again fires next eagle round');

  // 4. Thrownknife damage = spd * hitMultiply * 0.01 (no hitbox multiplier), pickup only with bare hands after 30 ticks
  bot.alive = true;
  bot.health = 150;
  bot.vest = 0;
  bot.invulnTimer = 0;
  bot.vx = 0;
  bot.vy = 0;
  bot.prone = false;
  bot.crouching = false;
  bot.x = 900;
  bot.y = 480;
  eng.droppedWeapons = [];
  eng.bullets = [
    {
      id: 9403,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'thrownknife',
      style: 'thrownknife',
      x: 890,
      y: 458,
      px: 880,
      py: 458,
      startX: 800,
      startY: 458,
      hitSpotX: 800,
      hitSpotY: 458,
      degradeCount: 0,
      vx: 10,
      vy: 0,
      hitMultiply: 1500,
      modHead: 2.0, // must be ignored for thrownknife
      modChest: 1.0,
      modLegs: 0.5,
      push: 0,
      bink: 0,
      baseSpeed: 10,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(empty);
  const expectedTkDmg = 10 * BULLET_DAMPING * 1500 * 0.01;
  assert.ok(
    Math.abs((150 - bot.health) - expectedTkDmg) < 0.8,
    `Expected thrownknife dmg ~${expectedTkDmg}, got ${150 - bot.health}`
  );
  assert.equal(eng.droppedWeapons.length, 1, 'Thrownknife spawns dropped knife on live hit');

  // Pickup requires holding noweapon and waiting 30 ticks (life < 1200 - 30)
  me.x = 300;
  me.y = 500;
  me.primary = { ...me.primary, id: 'ak74', ammo: 10, maxAmmo: 35 };
  me.activeSlot = 'primary';
  eng.droppedWeapons = [{ id: 9404, weaponId: 'eagle', ammo: 5, x: 300, y: 492, vx: 0, vy: 0, rot: 0, life: 60 * 20 - 10 }];
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 1, 'Cannot pick up dropped weapon during 30-tick resist or while armed');
  eng.droppedWeapons[0].life = 60 * 20 - 40;
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 1, 'Cannot auto-swap armed weapon over dropped gun');
  me.primary = { ...me.primary, id: 'noweapon', ammo: 0, maxAmmo: 0 };
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 0, 'Bare-handed player auto-picks up dropped weapon after 30 ticks');
  assert.equal(me.primary.id, 'eagle');

  // 5. HitSpot ricochet (> 50 dist) uses exact Bullets.pas:1325-1356 look-ahead check
  eng.bullets = [
    {
      id: 9405,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'ak74',
      style: 'plain',
      x: 480,
      y: 497,
      px: 458,
      py: 492,
      startX: 300,
      startY: 400,
      hitSpotX: 300,
      hitSpotY: 400,
      degradeCount: 0,
      vx: 22,
      vy: 5,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 22.5,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
    {
      id: 9406,
      ownerId: me.id,
      ownerTeam: me.team,
      weaponId: 'ak74',
      style: 'plain',
      x: 480,
      y: 494,
      px: 460,
      py: 482,
      startX: 300,
      startY: 400,
      hitSpotX: 300,
      hitSpotY: 400,
      degradeCount: 0,
      vx: 20,
      vy: 12,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 23.3,
      drag: 1,
      timeout: 100,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    },
  ];
  eng.step(empty);
  const ricochet = eng.bullets.find((b) => b.id === 9405);
  assert.ok(ricochet, 'Grazing bullet hitting floor >50px from HitSpot must ricochet');
  assert.equal(ricochet.bounces, 1);
  assert.ok((ricochet.hitSpotX ?? 0) > 450, 'Ricochet must update HitSpot');
  assert.equal(eng.bullets.some((b) => b.id === 9406), false, 'Steep impact fails Vel/6 look-ahead and embeds');

  // 6. FlameGod moves previous primary to secondary and leaves primary intact when bonus expires
  me.x = 400;
  me.y = 490;
  me.invulnTimer = 0;
  me.bonus = 'none';
  me.holdingBow = false;
  me.primary = { ...me.primary, id: 'barrett', ammo: 10, maxAmmo: 10 };
  me.secondary = { ...me.secondary, id: 'eagle', ammo: 7, maxAmmo: 7 };
  eng.setConfig({ bonusFrequency: 3, bonusFlamegod: true });
  eng.pickups = [{ id: 10, kind: 'flamegod', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  eng.step(empty);
  assert.equal(me.bonus, 'flamegod');
  assert.equal(me.primary.id, 'flamer');
  assert.equal(me.secondary.id, 'barrett', 'FlameGod moves previous primary to secondary');
  eng.pickups = [];
  me.bonusTimer = 1;
  eng.step(empty);
  assert.equal(me.bonus, 'none');
  assert.equal(me.primary.id, 'flamer', 'FlameGod expiry does not overwrite primary weapon slot');

  // 6b. FlameGod while holding secondary slot preserves active secondary weapon in slot 2 (Things.pas:2060)
  me.bonus = 'none';
  me.bonusTimer = 0;
  me.primary = { ...me.primary, id: 'barrett', ammo: 10, maxAmmo: 10 };
  me.secondary = { ...me.secondary, id: 'colt', ammo: 14, maxAmmo: 14 };
  me.activeSlot = 'secondary';
  eng.pickups = [{ id: 11, kind: 'flamegod', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  eng.step(empty);
  assert.equal(me.bonus, 'flamegod');
  assert.equal(me.primary.id, 'flamer');
  assert.equal(me.secondary.id, 'colt', 'FlameGod while holding secondary must copy active secondary slot');
  assert.equal(me.activeSlot, 'primary');
  eng.pickups = [];
  me.bonusTimer = 0;
  me.bonus = 'none';

  // 7. M2 stationary gun auto-mounts within STAT_RADIUS (15) and auto-dismounts when walking away
  eng.stationaryGuns = [{ id: 1, x: 700, y: 500, angle: 0, operatorId: null, fireTimer: 0, heat: 0, overheated: false, muzzleFlash: 0 }];
  me.x = 705;
  me.y = 500;
  me.vx = 0;
  me.vy = 0;
  me.crouching = false;
  me.prone = false;
  me.onGround = true;
  me.legsAnimId = ANIM_ID.STAND;
  me.mountedGunId = null;
  eng.step(empty);
  assert.equal(me.mountedGunId, 1, 'Player auto-mounts M2 when standing within STAT_RADIUS');
  me.x = 730;
  eng.step(empty);
  assert.equal(me.mountedGunId, null, 'Player auto-dismounts M2 when moving past STAT_RADIUS');

  // 8. Rambo mode: killing a non-Rambo when another player holds the bow decrements attacker.kills
  const ramboEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'col_sync' }, () => {});
  setLoadedBotsForTest([botProfile, { ...botProfile, name: 'BowHolder' }]);
  ramboEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'col_sync', mode: 'rambo', botCount: 2 });
  const rMe = ramboEng.getMyPlayer()!;
  const rVictim = ramboEng.players.find((p) => p.name === 'SyncBot')!;
  const rBow = ramboEng.players.find((p) => p.name === 'BowHolder')!;
  rMe.kills = 5;
  rMe.holdingBow = false;
  rVictim.holdingBow = false;
  rBow.holdingBow = false;
  // First verify with bow dropped (no one holds bow): killing non-Rambo while another player holds bow vs dropped bow
  rBow.holdingBow = true;
  // Use handleKill path indirectly by calling on a victim killed by self/environment? Wait: applyDamage blocks non-Rambo vs non-Rambo while someone holds bow.
  // Verify exact Sprites.pas:1785-1814 penalty directly via private method invocation isn't needed if rBow holds bow after damage, so test with Rambo dying/holding check
  assert.equal(rMe.kills, 5);
  // Trigger kill path via cast to confirm penalty branch when bow is held by 3rd player
  (ramboEng as unknown as { handleKill: (v: typeof rVictim, aid: number, wid: string, hs: boolean, br: boolean) => void }).handleKill(
    rVictim,
    rMe.id,
    'eagle',
    false,
    false
  );
  assert.equal(rMe.kills, 4, 'Killing non-Rambo while another player holds the bow decrements kills');

  // 9. Exact team colors, GUNRESISTTIME (1200), preserved pantsColor, no prone boost, no bot shake, no 14-drop cap
  assert.equal(TEAM_COLORS[1].primary, '#df3131');
  assert.equal(TEAM_COLORS[2].primary, '#3131df');
  assert.equal(TEAM_SHIRT_ALPHA, '#d20f05');
  assert.equal(TEAM_SHIRT_BRAVO, '#151fd9');
  assert.equal(GUNRESISTTIME, 1200);

  const teamEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'col_sync' }, () => {});
  setLoadedBotsForTest([botProfile]);
  teamEng.startMatch({
    ...DEFAULT_CONFIG,
    mapId: 'col_sync',
    mode: 'ctf',
    playerTeam: 1,
    pantsColor: '#123456',
    botCount: 1,
  });
  const tMe = teamEng.getMyPlayer()!;
  assert.equal(tMe.shirtColor, TEAM_SHIRT_ALPHA);
  assert.equal(tMe.pantsColor, '#123456', 'ApplyShirtColorFromTeam must not overwrite pantsColor');
  // Verify prone does not inject vx=2.8 / vy=-0.9 dive boost
  tMe.onGround = true;
  tMe.prone = false;
  tMe.vx = 1.0;
  tMe.vy = 0;
  teamEng.step({ ...empty, prone: true });
  assert.ok(tMe.vx < 2.0, 'Prone transition must not inject artificial horizontal dive boost');
  assert.ok(tMe.vy >= 0, 'Prone transition must not inject artificial upward dive boost');
  // Verify bot shots do not shake camera (cl_screenshake defaults to False) and player follows Sprites.pas:4603-4623
  const botUnit = teamEng.players.find((p) => p.isBot)!;
  const callFire = (unit: typeof botUnit, wId: 'barrett' | 'eagle' | 'chainsaw') => {
    (teamEng as unknown as { fireWeapon: (p: typeof botUnit, slot: typeof botUnit.primary, overrideId?: string) => void }).fireWeapon(
      unit,
      unit.primary,
      wId
    );
  };
  teamEng.camera.x = 500;
  teamEng.camera.y = 300;
  callFire(botUnit, 'barrett');
  assert.equal(teamEng.camera.x, 500, 'Bot shots must not shake camera when cl_screenshake is False');
  assert.equal(teamEng.camera.y, 300, 'Bot shots must not shake camera when cl_screenshake is False');
  callFire(tMe, 'chainsaw');
  assert.equal(teamEng.camera.x, 500, 'Chainsaw must not shake camera');
  assert.equal(teamEng.camera.y, 300, 'Chainsaw must not shake camera');
  callFire(tMe, 'eagle');
  assert.ok(Math.abs(teamEng.camera.x - 500) <= 1 && Math.abs(teamEng.camera.y - 300) <= 1, 'Standard weapon shakes camera within [-1,1]');
  teamEng.camera.x = 500;
  teamEng.camera.y = 300;
  callFire(tMe, 'barrett');
  assert.ok(Math.abs(teamEng.camera.x - 500) <= 3 && Math.abs(teamEng.camera.y - 300) <= 3, 'Heavy weapon shakes camera within [-3,3]');
  // Verify weapon drop uses GUNRESISTTIME and is not capped at 14
  teamEng.droppedWeapons = Array.from({ length: 14 }, (_, i) => ({
    id: 100 + i,
    weaponId: 'eagle' as const,
    ammo: 7,
    x: 200,
    y: 400,
    vx: 0,
    vy: 0,
    rot: 0,
    life: GUNRESISTTIME,
  }));
  (teamEng as unknown as { handleKill: (v: typeof tMe, aid: number, wid: string, hs: boolean, br: boolean) => void }).handleKill(
    tMe,
    botUnit.id,
    'eagle',
    false,
    false
  );
  assert.equal(teamEng.droppedWeapons.length, 15, 'Dropped weapons must not be capped at 14');
  assert.equal(teamEng.droppedWeapons[teamEng.droppedWeapons.length - 1].life, GUNRESISTTIME);

  // 10. Verify teamkill exclusion in TM (Sprites.pas:1728-1740), PM pre-increment multikill (Sprites.pas:1716-1726), and yellow/green poly types (PolyMap.pas:692-696)
  const tmEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'col_sync' }, () => {});
  tmEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'col_sync', mode: 'tm', playerTeam: 1, friendlyFire: true, botCount: 1 });
  const tmMe = tmEng.getMyPlayer()!;
  const mate = tmEng.players.find((p) => p.isBot)!;
  mate.team = 1;
  tmMe.kills = 0;
  tmEng.alphaScore = 0;
  (tmEng as unknown as { handleKill: (v: typeof mate, aid: number, wid: string, hs: boolean, br: boolean) => void }).handleKill(
    mate,
    tmMe.id,
    'eagle',
    false,
    false
  );
  assert.equal(tmMe.kills, 0, 'Teamkill must not award a kill');
  assert.equal(tmEng.alphaScore, 0, 'Teamkill must not award a team point');

  const pmEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'col_sync' }, () => {});
  pmEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'col_sync', mode: 'pm', botCount: 1 });
  const pmMe = pmEng.getMyPlayer()!;
  const pmBot = pmEng.players.find((p) => p.isBot)!;
  pmMe.kills = 0;
  pmMe.multikillCount = 2;
  pmMe.multikillTimer = MULTIKILL_INTERVAL;
  (pmEng as unknown as { handleKill: (v: typeof pmBot, aid: number, wid: string, hs: boolean, br: boolean) => void }).handleKill(
    pmBot,
    pmMe.id,
    'eagle',
    false,
    false
  );
  assert.equal(pmMe.kills, 2, 'PM kill when MultiKills=2 before increment awards 2 pts');

  const yellowBulletPoly = { points: [], type: 'yellowBullets' as const, fill: '#ff0' };
  const greenPlayerPoly = { points: [], type: 'greenPlayers' as const, fill: '#0f0' };
  assert.equal(polyBlocksBullet(yellowBulletPoly, 1), false);
  assert.equal(polyBlocksBullet(yellowBulletPoly, 3), true);
  assert.equal(polyBlocksPlayer(greenPlayerPoly, 1, false), false);
  assert.equal(polyBlocksPlayer(greenPlayerPoly, 4, false), true);

  // 11. Verify ONFIRE_TIME (Constants.pas:266 SECOND * 4 = 240) and helmet debris color (TEAM_SHIRT_ALPHA)
  assert.equal(ONFIRE_TIME, 240);
  const fBot = teamEng.players.find((p) => p.isBot)!;
  fBot.team = 2;
  fBot.alive = true;
  fBot.health = 150;
  fBot.invulnTimer = 0;
  fBot.bonus = 'none';
  fBot.x = 300;
  fBot.y = 490;
  fBot.onFireTimer = 0;
  teamEng.bullets = [
    {
      id: 9501,
      ownerId: tMe.id,
      ownerTeam: tMe.team,
      weaponId: 'flamer',
      style: 'flame',
      x: 300,
      y: 474,
      px: 295,
      py: 474,
      startX: 290,
      startY: 474,
      degradeCount: 0,
      vx: 10,
      vy: 0,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 10,
      drag: 1,
      timeout: 30,
      maxTimeout: 32,
      bounces: 0,
      trail: [],
    },
  ];
  teamEng.step(empty);
  assert.equal(fBot.onFireTimer, 0, 'Flame hit must NOT set OnFire on living players (Bullets.pas:1816-1849)');

  tMe.alive = true;
  tMe.team = 1;
  tMe.health = 80;
  tMe.vest = 0;
  tMe.headStyle = 'helmet';
  tMe.helmetOn = true;
  tMe.holdingBow = false;
  teamEng.particles = [];
  (teamEng as unknown as {
    applyDamage: (v: typeof tMe, dmg: number, aid: number, wid: string, zone: 'head' | 'chest' | 'legs', hx: number, hy: number, brutal: boolean) => void;
  }).applyDamage(tMe, 20, fBot.id, 'eagle', 'head', tMe.x, tMe.y - 26, false);
  const helmetDebris = teamEng.particles.find((pt) => pt.kind === 'debris' && pt.size === 7);
  assert.ok(helmetDebris, 'Headshot below HELMET_FALL_HEALTH drops helmet debris');
  assert.equal(helmetDebris.color, TEAM_SHIRT_ALPHA, 'Helmet debris must use TEAM_SHIRT_ALPHA');

  // 12. Verify sv_stationaryguns defaults to False (Cvar.pas:948), zero fallback spawns/flags in PMS parser, and ServerLoop.pas HTF/INF imbalance timers
  assert.equal(DEFAULT_CONFIG.stationaryGunsEnabled, false);
  const m2Map = {
    ...makeFlatTestMap('m2_test'),
    stationaryGuns: [{ x: 400, y: 495 }],
    flagSpawns: { alpha: { x: 100, y: 495 }, bravo: { x: 900, y: 495 }, center: { x: 500, y: 495 } },
  };
  registerCustomMap(m2Map);
  const m2Eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'm2_test' }, () => {});
  m2Eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'm2_test' });
  assert.equal(m2Eng.stationaryGuns.length, 0, 'M2 stationary guns must be disabled by default');
  m2Eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'm2_test', stationaryGunsEnabled: true });
  assert.equal(m2Eng.stationaryGuns.length, 1, 'M2 stationary guns spawn when stationaryGunsEnabled is true');

  // Empty PMS spawn section produces 0 spawns and empty flagSpawns (no invented fallback coords)
  const emptySpawnsBuf = new ArrayBuffer(92 + 121 + 8 + 4 + 4 + 4 + 4 + 4);
  const ev = new DataView(emptySpawnsBuf);
  let eo = 0;
  ev.setInt32(eo, 11, true); eo += 4;
  ev.setUint8(eo, 5); eo += 1;
  eo += 38; // mapName
  ev.setUint8(eo, 0); eo += 1;
  eo += 24; // tex
  eo += 4 + 4 + 4 + 4 + 4; // colors, jet, grenades, medikits, weather, steps, randID
  ev.setInt32(eo, 1, true); eo += 4;
  ev.setFloat32(eo, 100, true); ev.setFloat32(eo + 4, 100, true); eo += 28;
  ev.setFloat32(eo, 200, true); ev.setFloat32(eo + 4, 100, true); eo += 28;
  ev.setFloat32(eo, 150, true); ev.setFloat32(eo + 4, 200, true); eo += 28;
  eo += 36 + 1;
  // sectors=0, props=0, scenery=0, colliders=0, spawns=0, waypoints=0
  const parsedEmpty = parsePmsFile(emptySpawnsBuf, 'empty_spawns.pms');
  assert.equal(parsedEmpty.map.spawns.length, 0, 'PMS parser must not invent fallback spawns');
  assert.equal(parsedEmpty.map.flagSpawns.alpha, undefined, 'PMS parser must not invent fallback Alpha flag');
  assert.equal(parsedEmpty.map.flagSpawns.bravo, undefined, 'PMS parser must not invent fallback Bravo flag');
  assert.equal(parsedEmpty.map.flagSpawns.center, undefined, 'PMS parser must not invent fallback center flag');

  // HTF imbalance timer (ServerLoop.pas:621-639): 2 Alpha vs 1 Bravo -> after Alpha scores, next timer = HTF_SEC_POINT + 120
  const htfEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'm2_test' }, () => {});
  setLoadedBotsForTest([botProfile, { ...botProfile, name: 'ExtraBot' }]);
  htfEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'm2_test', mode: 'htf', playerTeam: 1, botCount: 2 });
  const hMe = htfEng.getMyPlayer()!;
  htfEng.flags[0].carrierId = hMe.id;
  htfEng.flags[0].atHome = false;
  htfEng.htfTimer = 1;
  htfEng.alphaScore = 0;
  htfEng.step(empty);
  assert.equal(htfEng.alphaScore, 1);
  assert.equal(htfEng.htfTimer, HTF_SEC_POINT + 120, 'HTF adds 2s per extra player on scoring team');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat 1:1 Round 6: cluster no-chain, held-weapon death drop, FFA helmet color, TM survival, explosive inert, bot grenadeFreq', () => {
  const map = makeFlatTestMap('r6_test');
  map.polys.push({
    type: 'explosive',
    points: [{ x: 600, y: 480 }, { x: 660, y: 480 }, { x: 630, y: 430 }],
    color: '#ff4422',
  });
  registerCustomMap(map);
  setLoadedBotsForTest([
    {
      name: 'NoNadeBot',
      shirt: '#304289',
      pants: '#ff0000',
      skinColor: '#e6b478',
      hair: '#000000',
      jetColor: '#ffff00',
      head: 'helmet',
      accuracy: 0,
      favPrimary: 'ak74',
      favSecondary: 'colt',
      grenadeFreq: -1,
      deadKill: false,
      camper: 0,
      chatFreq: 0,
    },
  ]);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'r6_test' }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'r6_test', mode: 'dm', botCount: 1, primaryWeapon: 'ak74', secondaryWeapon: 'colt' });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  const empty = makeEmptyInput();

  // 1. Cluster explosion must NOT chain-detonate adjacent fragnade (Bullets.pas:2618)
  eng.bullets = [
    {
      id: 9901, ownerId: me.id, ownerTeam: me.team, weaponId: 'cluster', style: 'cluster',
      x: 300, y: 300, px: 300, py: 300, startX: 300, startY: 300, hitSpotX: 300, hitSpotY: 300,
      degradeCount: 0, vx: 0, vy: 0, hitMultiply: 500, modHead: 1, modChest: 1, modLegs: 1,
      push: 0, bink: 0, baseSpeed: 5, drag: 0.88, timeout: 1, maxTimeout: 420, bounces: 0, trail: [],
    },
    {
      id: 9902, ownerId: me.id, ownerTeam: me.team, weaponId: 'fragnade', style: 'fragnade',
      x: 310, y: 300, px: 310, py: 300, startX: 310, startY: 300, hitSpotX: 310, hitSpotY: 300,
      degradeCount: 0, vx: 0, vy: 0, hitMultiply: 1500, modHead: 1, modChest: 1, modLegs: 1,
      push: 0, bink: 0, baseSpeed: 3.6, drag: 0.88, timeout: 120, maxTimeout: 180, bounces: 0, trail: [],
    },
  ];
  eng.step(empty);
  assert.equal(eng.bullets.some((b) => b.id === 9902), true, 'Cluster explosion must not chain-detonate fragnade');

  // 2. Death drops currently held weapon (secondary colt), and skips flamer (Sprites.pas:2369-2407)
  eng.droppedWeapons = [];
  me.alive = true;
  me.invulnTimer = 0;
  me.activeSlot = 'secondary';
  me.secondary = { id: 'colt', ammo: 7, maxAmmo: 14, fireTimer: 0, reloadTimer: 0, reloadMax: 0, startUpTimer: 0 };
  eng.selfKill();
  assert.equal(eng.droppedWeapons.length, 1);
  assert.equal(eng.droppedWeapons[0].weaponId, 'colt', 'Must drop held secondary weapon on death');

  eng.droppedWeapons = [];
  me.alive = true;
  me.health = 150;
  me.invulnTimer = 0;
  me.activeSlot = 'primary';
  me.primary = { id: 'flamer', ammo: 100, maxAmmo: 200, fireTimer: 0, reloadTimer: 0, reloadMax: 0, startUpTimer: 0 };
  eng.selfKill();
  assert.equal(eng.droppedWeapons.length, 0, 'Flamer must not drop on death');

  // 3. FFA helmet drop debris uses victim.shirtColor
  me.alive = true;
  me.health = 100;
  me.vest = 0;
  me.headStyle = 'helmet';
  me.helmetOn = true;
  me.shirtColor = '#22aa55';
  me.invulnTimer = 0;
  eng.particles = [];
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(me, 50, bot.id, 'ak74', 'head', me.x, me.y - 30, false);
  const ffaHelm = eng.particles.find((pt) => pt.kind === 'debris' && pt.size === 7);
  assert.ok(ffaHelm, 'FFA headshot below HELMET_FALL_HEALTH drops helmet');
  assert.equal(ffaHelm.color, '#22aa55', 'FFA helmet debris must match victim.shirtColor');

  // 4. explosive poly (POLY_TYPE_EXPLODES=19) detonates on living player contact (Sprites.pas:3140)
  me.alive = true;
  me.health = 150;
  me.x = 630;
  me.y = 460;
  me.vx = 0;
  me.vy = 0;
  eng.bullets = [];
  eng.step(empty);
  assert.equal(me.alive, false, 'explosive poly must detonate on living player contact per Sprites.pas:3140');

  // 5. Bot with grenadeFreq = -1 never throws grenades (AI.pas:394)
  bot.alive = true;
  bot.grenades = 2;
  bot.x = 300;
  bot.y = 490;
  me.alive = true;
  me.x = 500;
  me.y = 450;
  const botInput = (eng as unknown as { computeBotInput: (p: typeof bot) => typeof empty }).computeBotInput(bot);
  assert.equal(botInput.grenade, false, 'Bot with grenadeFreq=-1 must not throw grenade');

  // 6. Team survival in TM does not award bonus survival point (Sprites.pas:2166-2185)
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'r6_test', mode: 'tm', survival: true, playerTeam: 1, botCount: 1 });
  const tmMe = eng.getMyPlayer()!;
  const tmBot = eng.players.find((p) => p.isBot)!;
  tmBot.team = 2;
  tmMe.alive = true;
  tmBot.alive = false;
  eng.alphaScore = 0;
  eng.survivalResetTimer = 0;
  (eng as unknown as { checkSurvivalRoundEnd: () => void }).checkSurvivalRoundEnd();
  assert.equal(eng.survivalResetTimer, 300, 'Survival reset timer must equal SURVIVAL_RESPAWNTIME (300)');
  assert.equal(eng.alphaScore, 0, 'TM survival must not award CTF survival round point');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat 1:1 Round 7: Ruger full reload, CheckOutOfBounds, grenade raycast, BASE_RADIUS, Berserker+Vest, bonus kit consumption', () => {
  const flat = makeFlatTestMap('r7_test');
  flat.flagSpawns = { alpha: { x: 100, y: 495 }, bravo: { x: 900, y: 495 } };
  registerCustomMap(flat);
  const botProfile = parseBotFile(
    makeBotIni({ name: 'R7Bot', color1: '$00ff0000', color2: '$0000ff00', headgear: 1, accuracy: 0 }),
    'r7bot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'r7_test', mode: 'ctf', playerTeam: 1, botCount: 1, bonusFrequency: 3, primaryWeapon: 'ruger' },
    () => {}
  );
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'r7_test', mode: 'ctf', playerTeam: 1, botCount: 1, bonusFrequency: 3, primaryWeapon: 'ruger' });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.team = 2;
  me.invulnTimer = 0;
  bot.invulnTimer = 0;
  const empty = makeEmptyInput();

  // 1. Ruger 77 reloads using full reloadTime (78 normal), NOT shell-by-shell (Control.pas:644)
  me.primary = { id: 'ruger', ammo: 1, maxAmmo: 4, reloadTimer: 0, reloadMax: 78, fireTimer: 0, startUpTimer: 0 };
  me.activeSlot = 'primary';
  eng.step({ ...empty, reload: true });
  assert.equal(me.primary.ammo, 0, 'Manual reload on non-SPAS12 empties ammo (Control.pas:653)');
  assert.equal(me.primary.reloadMax, 78, 'Ruger 77 must use full ReloadTime (78), not shell-by-shell');

  // 2. CheckOutOfBounds respawns instead of horizontal invisible clamp (Sprites.pas:3449-3465)
  me.x = -80;
  me.y = 400;
  me.vx = -2;
  eng.step(empty);
  assert.ok(me.x > 0 && me.x < flat.width, 'Out-of-bounds player must respawn inside map');

  // 3. Grenade throw blocked by wall raycast does not consume grenade (Sprites.pas:4828-4834)
  me.alive = true;
  me.x = 500;
  me.y = 490;
  me.vx = 0;
  me.vy = 0;
  me.aimAngle = 0;
  me.facing = 1;
  me.invulnTimer = 0;
  me.grenades = 2;
  me.bodyAnimId = ANIM_ID.THROW;
  me.bodyAnimFrame = 24;
  if (me.skeleton) {
    me.skeleton.pos[15] = { x: 500, y: 468 };
  }
  const prevPolys = eng.map.polys;
  eng.map.polys = [
    ...prevPolys,
    {
      points: [
        { x: 506, y: 400 },
        { x: 530, y: 400 },
        { x: 530, y: 520 },
        { x: 506, y: 520 },
      ],
      type: 'normal',
      fill: '#555',
      shade: '#333',
    },
  ];
  eng.bullets = [];
  (eng as unknown as { throwGrenade: (p: typeof me, throwFrame?: number) => void }).throwGrenade(me, 24);
  assert.equal(me.grenades, 2, 'Blocked grenade throw must not decrement ammo');
  assert.equal(eng.bullets.length, 0, 'Blocked grenade throw must not spawn grenade inside wall');
  eng.map.polys = prevPolys;

  // 4. Berserker overrides vest reduction using raw 4*Amount (Sprites.pas:3345-3349)
  me.bonus = 'berserker';
  bot.alive = true;
  bot.health = 150;
  bot.vest = 100;
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 20, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  assert.equal(bot.health, 70, 'Berserker must deal 4 * rawAmount (80), overriding vest reduction');
  // Non-headstyle helmet check (HeadCap = 0 -> helmet never falls)
  bot.health = 80;
  bot.vest = 0;
  bot.headStyle = 'none';
  bot.helmetOn = true;
  eng.particles = [];
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 20, me.id, 'eagle', 'head', bot.x, bot.y - 26, false);
  assert.equal(bot.helmetOn, true, 'HeadCap=0 (headStyle=none) must not drop helmet');

  // 5. Bonus kit (vest) is consumed instead of instantly respawning (Things.pas:2041-2131)
  eng.config.bonusVest = true;
  me.x = 300;
  me.y = 490;
  me.vest = 0;
  eng.pickups = [{ id: 88, kind: 'vest', x: me.x, y: me.y, spawnX: me.x, spawnY: me.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  eng.step(empty);
  assert.equal(me.vest, 100, 'Vest pickup restores full vest');
  assert.equal(eng.pickups.length, 0, 'Bonus kit must be consumed (no instant respawn)');

  // 6. CTF flag InBase uses BASE_RADIUS (75): nudged > 75px prevents capture (Things.pas:823, 863)
  assert.equal(BASE_RADIUS, 75);
  const alphaFlag = eng.flags.find((f) => f.team === 1)!;
  const bravoFlag = eng.flags.find((f) => f.team === 2)!;
  alphaFlag.carrierId = null;
  alphaFlag.x = alphaFlag.homeX + BASE_RADIUS + 20;
  alphaFlag.y = alphaFlag.homeY;
  alphaFlag.atHome = true;
  bravoFlag.carrierId = me.id;
  me.carryingFlag = 2;
  me.x = alphaFlag.x;
  me.y = alphaFlag.y;
  eng.alphaScore = 0;
  eng.step(empty);
  assert.equal(eng.alphaScore, 0, 'Cannot score CTF capture while own flag is beyond BASE_RADIUS (75)');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat parity pass: jet 1->0 snap, punch clears bodyAnimSpeed, roll blocks grenade, SPAS-12 24t reload, INF flag & corpse explosion severing', () => {
  const flat = makeFlatTestMap('parity_pass_test');
  flat.flagSpawns = { alpha: { x: 400, y: 495 }, bravo: { x: 800, y: 495 } };
  registerCustomMap(flat);
  const botProfile = parseBotFile(
    makeBotIni({ name: 'ParityBot', color1: '$00ff0000', color2: '$0000ff00', accuracy: 0 }),
    'paritybot.bot'
  );
  setLoadedBotsForTest([botProfile]);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'parity_pass_test', mode: 'inf', playerTeam: 1, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'parity_pass_test', mode: 'inf', playerTeam: 1, botCount: 1, primaryWeapon: 'spas12' });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.team = 2;
  const empty = makeEmptyInput();

  // 1. Control.pas:410-413: jet fuel snaps from 2 -> 0 while holding jet
  me.invulnTimer = 0;
  me.x = 200;
  me.y = 400;
  me.onGround = false;
  me.jetFuel = 2;
  me.legsAnimId = ANIM_ID.FALL;
  eng.step({ ...empty, jet: true });
  assert.equal(me.jetFuel, 0, 'Holding jet when fuel hits 1 must snap directly to 0');

  // 2. Sprites.pas:4767-4770: cannot start grenade throw during ROLL or ROLL_BACK
  me.grenades = 2;
  me.grenadeCanThrow = true;
  me.bodyAnimId = ANIM_ID.ROLL;
  eng.step({ ...empty, grenade: true });
  assert.notEqual(me.bodyAnimId, ANIM_ID.THROW, 'Cannot start grenade throw during ROLL');
  me.bodyAnimId = ANIM_ID.ROLL_BACK;
  eng.step({ ...empty, grenade: true });
  assert.notEqual(me.bodyAnimId, ANIM_ID.THROW, 'Cannot start grenade throw during ROLL_BACK');

  // 3. Control.pas:666-682: SPAS-12 reload is pure animation (no fake reloadTimer) and holding fire with ammo > 0 skips shell insert at frame 14
  me.bodyAnimId = ANIM_ID.STAND;
  me.activeSlot = 'primary';
  me.primary = { id: 'spas12', ammo: 2, maxAmmo: 7, reloadTimer: 0, reloadMax: 0, fireTimer: 0, startUpTimer: 0 };
  eng.step({ ...empty, reload: true });
  assert.equal(me.bodyAnimId, ANIM_ID.RELOAD);
  assert.equal(me.primary.reloadMax, 0, 'SPAS-12 does not use ReloadTime/reloadMax');
  me.bodyAnimFrame = 14;
  me.primary.fireTimer = 0;
  eng.step({ ...empty, fire: true });
  assert.equal(me.primary.ammo, 1, 'Holding fire with ammo > 0 fires instead of inserting shell at frame 14');

  // 4. Bullets.pas:1702-1707: punch disarm clears stale bodyAnimSpeed
  bot.alive = true;
  bot.invulnTimer = 0;
  bot.holdingBow = false;
  bot.x = 500;
  bot.y = 496;
  bot.bodyAnimSpeed = 2;
  eng.bullets = [{
    id: 9991, ownerId: me.id, ownerTeam: me.team, weaponId: 'noweapon', style: 'punch',
    x: bot.x + 2, y: bot.y - 8, px: bot.x - 10, py: bot.y - 8, startX: bot.x - 10, startY: bot.y - 8,
    degradeCount: 0, vx: 5, vy: 0, hitMultiply: 1, modHead: 1, modChest: 1, modLegs: 1,
    push: 0, bink: 0, baseSpeed: 5, drag: 1, timeout: 6, maxTimeout: 6, bounces: 0, trail: [],
  }];
  eng.step(empty);
  assert.equal(bot.bodyAnimId, ANIM_ID.THROW_WEAPON);
  assert.equal(bot.bodyAnimSpeed, undefined, 'Punch disarm must clear stale bodyAnimSpeed');

  // 5. Bullets.pas:2560-2616 & Things.pas:219-220: INF Alpha flag ignores explosion; corpse severs below BRUTAL_DEATH_HEALTH
  const alphaFlag = {
    team: 1 as const, x: 400, y: 495, homeX: 400, homeY: 495, carrierId: null,
    atHome: true, dropTimer: 0, vy: 0, staticType: true, collideCount: 0,
    skeleton: createFlagSkeletonCompat(400, 495, 1),
  };
  eng.flags.push(alphaFlag);
  const flagOldX = alphaFlag.skeleton.oldPos[1].x;
  bot.alive = true;
  bot.health = 10;
  bot.vest = 0;
  bot.invulnTimer = 0;
  bot.x = 410;
  bot.y = 496;
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 15, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.ok(rag && rag.brutal === false);
  const p16 = rag.skeleton!.pos[16];
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(p16.x, p16.y, 85, 1500, me.id, 'fragnade', false);
  assert.equal(alphaFlag.skeleton.oldPos[1].x, flagOldX, 'INF Alpha flag must ignore explosion impulse');
  assert.equal(rag.brutal, true, 'Explosion pushing dead corpse past BRUTAL_DEATH_HEALTH must sever limbs');
  assert.equal(rag.skeleton!.constraints[20].active, false);

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat rescan parity: type 23 bullets, roll/flamegod guards, explosion helmet immunity, FF applyDamage, DeadMeat pierce, GUN_RADIUS', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('rescan_parity');
  registerCustomMap(map);
  const botProfile = parseBotFile(
    makeBotIni({ name: 'RescanBot', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', accuracy: 0 }),
    'RescanBot.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'rescan_parity', mode: 'tm', playerTeam: 1, friendlyFire: false, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_parity', mode: 'tm', playerTeam: 1, friendlyFire: false, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.team = 1;
  bot.alive = true;
  bot.health = 100;
  bot.vest = 0;
  bot.invulnTimer = 0;
  me.invulnTimer = 0;

  const empty = makeEmptyInput();

  // 1. Control.pas:594-596 & 447-452: Roll blocks switch & fire (except chainsaw)
  me.activeSlot = 'primary';
  me.primary = { id: 'ak74', ammo: 30, maxAmmo: 30, reloadTimer: 0, reloadMax: 100, fireTimer: 0, startUpTimer: 0 };
  me.bodyAnimId = ANIM_ID.ROLL;
  me.bodyAnimFrame = 1;
  eng.step({ ...empty, switchWeapon: true, fire: true, fireJustPressed: true });
  assert.equal(me.activeSlot, 'primary', 'Weapon switch must be blocked while rolling');
  assert.equal(me.primary.ammo, 30, 'Firing non-chainsaw must be blocked while rolling');

  me.bodyAnimId = ANIM_ID.STAND;
  me.bonus = 'flamegod';
  eng.step({ ...empty, switchWeapon: true });
  assert.equal(me.activeSlot, 'primary', 'Weapon switch must be blocked during BONUS_FLAMEGOD');
  me.bonus = 'none';

  // 2. Sprites.pas:3314-3316: applyDamage guards friendly fire directly
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 50, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  assert.equal(bot.health, 100, 'Teammate must not take applyDamage when friendlyFire is false');

  // 3. Bullets.pas:2550 & Sprites.pas:3388: explosions pass Where=1 ('legs') so helmet never falls off
  me.headStyle = 'helmet';
  me.helmetOn = true;
  me.health = 100;
  me.vest = 0;
  const head = eng.getBodyParts(me).find((pt) => pt.id === 12)!;
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(head.x, head.y, 85, 50, 0, 'fragnade', false);
  assert.ok(me.alive && me.health < 70, 'Player must survive below HELMET_FALL_HEALTH (70)');
  assert.equal(me.helmetOn, true, 'Explosion near head must never knock off helmet (Where=1)');

  // 4. Bullets.pas:1591-1717: bullet pierces DeadMeat corpse at 0.9 velocity
  bot.team = 2;
  bot.health = 10;
  bot.x = 400;
  bot.y = 496;
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 15, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.ok(rag && rag.skeleton);
  const cPos = rag.skeleton.pos[10];
  const prevHp = rag.health ?? 0;
  eng.bullets = [{
    id: 77771, ownerId: me.id, ownerTeam: me.team, weaponId: 'ak74', style: 'plain',
    x: cPos.x - 10, y: cPos.y, px: cPos.x - 10, py: cPos.y,
    startX: cPos.x - 10, startY: cPos.y, hitSpotX: cPos.x - 10, hitSpotY: cPos.y,
    degradeCount: 0, vx: 20, vy: 0, hitMultiply: 1, modHead: 1, modChest: 1, modLegs: 1,
    push: 0, bink: 0, baseSpeed: 20, drag: 0.99, timeout: 100, maxTimeout: 420, bounces: 0, trail: [],
  }];
  eng.step(empty);
  const pierced = eng.bullets.find((b) => b.id === 77771);
  assert.ok(pierced, 'Plain bullet must pierce DeadMeat corpse');
  assert.ok(pierced.vx < 18.5 && pierced.vx > 17.5, `Expected ~0.9 pierce vx, got ${pierced.vx}`);
  assert.ok((rag.health ?? 0) < prevHp, 'DeadMeat corpse health must decrease on bullet hit');

  // 5. Things.pas:231-367, 1686: dropped weapon pickup uses GUN_RADIUS (10), not 22
  me.activeSlot = 'primary';
  me.primary = { id: 'noweapon', ammo: 0, maxAmmo: 0, reloadTimer: 0, reloadMax: 1, fireTimer: 0, startUpTimer: 0 };
  me.x = 200;
  me.y = 496;
  me.vx = 0;
  me.vy = 0;
  me.onGround = true;
  eng.droppedWeapons = [{
    id: 88881, weaponId: 'ak74', ammo: 30,
    x: 215, y: 496, vx: 0, vy: 0, rot: 0,
    life: GUNRESISTTIME - 40, staticType: true, collideCount: 0, collideWithBullets: true,
  }];
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 1, 'Dropped weapon at dist 15 must NOT be picked up (GUN_RADIUS=10)');
  eng.droppedWeapons[0].x = 206;
  eng.droppedWeapons[0].y = me.y;
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 0, 'Dropped weapon within GUN_RADIUS (10) must be picked up');
  assert.equal(me.primary.id, 'ak74');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

function createFlagSkeletonCompat(x: number, y: number, team: 1 | 2) {
  return {
    count: 4,
    active: [false, true, true, true, true],
    pos: [{ x, y }, { x, y }, { x, y: y - 16 }, { x: x + (team === 1 ? 12 : -12), y: y - 16 }, { x: x + (team === 1 ? 12 : -12), y: y - 6 }],
    oldPos: [{ x, y }, { x, y }, { x, y: y - 16 }, { x: x + (team === 1 ? 12 : -12), y: y - 16 }, { x: x + (team === 1 ? 12 : -12), y: y - 6 }],
    velocity: Array.from({ length: 5 }, () => ({ x: 0, y: 0 })),
    forces: Array.from({ length: 5 }, () => ({ x: 0, y: 0 })),
    oneOverMass: [0, 1, 1, 1, 1],
    constraints: [],
    timeStep: 1,
    gravityMultiplier: 1,
    eDamping: 0.99,
    vDamping: 0.991,
  };
}

test('full audit parity: Thing poly 23 & ownerTeam, jetColor defaults, Rambo bow bare-hands guard, knife GUN_RADIUS*1.5, weapons.ini zero fields', () => {
  // 1. Things.pas:1374-1392: checkThingMapCollision collides with poly 23 (nonFlaggerCollides23) and applies ownerTeam
  const sk = createRifleSkeleton(50, 50, 'ak74');
  sk.oldPos[1] = { x: 50, y: 40 };
  sk.pos[1] = { x: 50, y: 55 };
  const poly23 = {
    points: [{ x: 0, y: 45 }, { x: 100, y: 45 }, { x: 100, y: 90 }, { x: 0, y: 90 }],
    type: 'nonFlaggerCollides23' as const,
    fill: '#888',
    shade: '#555',
  };
  const bg0 = { status: 0, polyIdx: -1, testResult: false };
  assert.equal(checkThingMapCollision(sk, false, 1, 50, 55, 0, [poly23], bg0, 0), true, 'Thing must collide with poly 23');
  assert.equal(checkThingMapCollision(sk, false, 1, 50, 55, 0, [poly23], bg0, 1), false, 'Thing with ownerTeam must skip poly 23 via TeamCollides');

  // 2. weapons.ini zero values are not clamped up to 1
  const iniZero = parseWeaponsIni('[Info]\nName=Test\nVersion=1.0\n[HK MP5]\nAmmo=0\nReloadTime=0\nSpeed=0\n');
  assert.equal(iniZero.mp5?.ammo, 0);
  assert.equal(iniZero.mp5?.reloadTime, 0);
  assert.equal(iniZero.mp5?.speed, 0);

  // 3. Cvar.pas:878 & SharedConfig.pas:207: player jetColor uses config (#00008b), bots use DEFAULT_JETCOLOR (#ffbd24)
  clearCustomMaps();
  const arena: MapDef = {
    id: 'audit_full_map',
    name: 'Audit Full',
    subtitle: 'test',
    modes: ['rambo'],
    width: 800,
    height: 600,
    theme: { skyTop: '#000', skyBottom: '#111', weather: 'none' },
    polys: [
      { points: [{ x: 0, y: 500 }, { x: 800, y: 500 }, { x: 800, y: 600 }, { x: 0, y: 600 }], type: 'normal', fill: '#333', shade: '#222' },
    ],
    spawns: [{ x: 200, y: 490, team: 0 }, { x: 600, y: 490, team: 0 }],
    flagSpawns: { rambo: { x: 400, y: 490 } },
    stationaryGuns: [],
    pickups: [],
  };
  registerCustomMap(arena);
  setLoadedBotsForTest([
    parseBotFile(
      makeBotIni({
        name: 'BotA',
        favWeapon: 'AK-74',
        secWeapon: '0',
        accuracy: 5,
        color1: '$00444444',
        color2: '$00222222',
        hairColor: '$00111111',
        skinColor: '$00E6B478',
        headgear: 1,
      }),
      'bota.bot'
    ),
  ]);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'audit_full_map', mode: 'rambo', botCount: 1, bonusFrequency: 0 }, () => {});
  eng.startMatch();
  const me = eng.players.find((p) => !p.isBot)!;
  const bot = eng.players.find((p) => p.isBot)!;
  assert.equal(me.jetColor.toLowerCase(), DEFAULT_CONFIG.jetColor.toLowerCase(), 'Human jetColor must match cl_player_jet default');
  assert.equal(bot.jetColor.toLowerCase(), '#ffbd24', 'Bot jetColor must match DEFAULT_JETCOLOR');

  // 4. Things.pas:1709-1711, 1963-1966: Rambo bow requires bare hands and not in CHANGE anim
  const empty = makeEmptyInput();
  me.x = 400;
  me.y = 496;
  me.vx = 0;
  me.vy = 0;
  me.onGround = true;
  me.activeSlot = 'primary';
  me.primary = eng.makeSlot('ak74');
  me.bodyAnimId = ANIM_ID.STAND;
  eng.pickups = [{ id: 991, kind: 'bow', x: 400, y: 492, spawnX: 400, spawnY: 492, active: true, respawnTimer: 0 }];
  eng.step(empty);
  assert.equal(me.holdingBow, false, 'Armed player must NOT pick up Rambo bow');
  me.primary = eng.makeSlot('noweapon');
  me.bodyAnimId = ANIM_ID.CHANGE;
  eng.step(empty);
  assert.equal(me.holdingBow, false, 'Player in CHANGE anim must NOT pick up Rambo bow');
  me.bodyAnimId = ANIM_ID.STAND;
  eng.step(empty);
  assert.equal(me.holdingBow, true, 'Bare-handed player not in CHANGE must pick up Rambo bow');

  // 5. Things.pas:507: dropped knife uses GUN_RADIUS * 1.5 (15) pickup radius
  me.holdingBow = false;
  me.hasKnife = false;
  me.activeSlot = 'primary';
  me.primary = eng.makeSlot('noweapon');
  me.x = 200;
  me.y = 496;
  me.vx = 0;
  me.vy = 0;
  me.onGround = true;
  eng.droppedWeapons = [{
    id: 992, weaponId: 'knife', ammo: 1,
    x: 212, y: me.y, vx: 0, vy: 0, rot: 0,
    life: GUNRESISTTIME - 40, staticType: true, collideCount: 0, collideWithBullets: true,
  }];
  eng.step(empty);
  assert.equal(eng.droppedWeapons.length, 0, 'Dropped knife at dist 12 must be picked up (GUN_RADIUS * 1.5 = 15)');
  assert.equal(me.hasKnife, true);

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat parity: INF survival uneven penalty, dropped weapon CHANGE guard, Rambo bow cooldown/scoring, M2 STAND mount', () => {
  const testMap = {
    ...makeFlatTestMap('opensoldat_audit_fixes'),
    stationaryGuns: [{ x: 300, y: 500 }],
  };
  registerCustomMap(testMap);
  const empty = makeEmptyInput();

  // 1. Sprites.pas:2174-2186: INF survival round win applies -5 * (alphaCount - bravoCount) penalty and clamps >= 0
  const botStub = parseBotFile(
    makeBotIni({ name: 'AuditBot', color1: '$0000FF', color2: '$000000', headgear: 1, accuracy: 50, favWeapon: 'AK-74' }),
    'AuditBot.bot'
  );
  setLoadedBotsForTest([botStub, { ...botStub, name: 'AuditBot2' }]);
  const infEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'inf', playerTeam: 1, botCount: 2, survival: true }, () => {});
  infEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'inf', playerTeam: 1, botCount: 2, survival: true });
  for (const pl of infEng.players) {
    pl.team = pl.id === infEng.players[0].id ? 2 : 1;
    pl.alive = pl.team === 1;
  }
  // 2 Alpha vs 1 Bravo -> Alpha wins round: +30 - 5*(2-1) = 25
  infEng.alphaScore = 0;
  (infEng as unknown as { checkSurvivalRoundEnd: () => void }).checkSurvivalRoundEnd();
  assert.equal(infEng.alphaScore, INF_REDAWARD - 5, 'INF survival must apply uneven-team penalty');
  (infEng as unknown as { survivalResetTimer: number }).survivalResetTimer = 0;

  // 2. Things.pas:1704-1709: dropped weapon pickup blocked while BodyAnimation = CHANGE
  meCheck: {
    const me = infEng.players[0];
    me.alive = true;
    me.x = 250;
    me.y = 496;
    me.vx = 0;
    me.vy = 0;
    me.holdingBow = false;
    me.activeSlot = 'primary';
    me.primary = infEng.makeSlot('noweapon');
    me.bodyAnimId = ANIM_ID.CHANGE;
    infEng.droppedWeapons = [{
      id: 7001, weaponId: 'eagle', ammo: 7,
      x: 250, y: 496, vx: 0, vy: 0, rot: 0,
      life: GUNRESISTTIME - 40, staticType: true, collideCount: 0, collideWithBullets: true,
    }];
    infEng.step(empty);
    assert.equal(infEng.droppedWeapons.length, 1, 'Must NOT pick up dropped weapon during CHANGE anim');
    me.bodyAnimId = ANIM_ID.STAND;
    infEng.step(empty);
    assert.equal(infEng.droppedWeapons.length, 0, 'Must pick up dropped weapon once not in CHANGE anim');
    break meCheck;
  }

  // 3. Things.pas:2321: M2 mount requires LegsAnimation = STAND
  const m2Eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'dm', stationaryGunsEnabled: true, botCount: 0 }, () => {});
  m2Eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'dm', stationaryGunsEnabled: true, botCount: 0 });
  const m2Me = m2Eng.players[0];
  m2Me.x = 300;
  m2Me.y = 496;
  m2Me.vx = 0;
  m2Me.vy = 0;
  m2Me.legsAnimId = ANIM_ID.RUN;
  m2Eng.step(empty);
  assert.equal(m2Me.mountedGunId, null, 'Must NOT mount M2 while LegsAnimation is RUN');
  m2Me.legsAnimId = ANIM_ID.STAND;
  m2Eng.step(empty);
  assert.notEqual(m2Me.mountedGunId, null, 'Must mount M2 when LegsAnimation is STAND');

  // 4. Things.pas:1966 & Sprites.pas:1791-1794: Rambo bow pickup cooldown & kill credit by bullet weapon
  const ramboEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'rambo', botCount: 1 }, () => {});
  ramboEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'opensoldat_audit_fixes', mode: 'rambo', botCount: 1 });
  const rMe = ramboEng.players[0];
  const rBot = ramboEng.players[1];
  rMe.x = 400;
  rMe.y = 496;
  rMe.vx = 0;
  rMe.vy = 0;
  rMe.activeSlot = 'primary';
  rMe.primary = ramboEng.makeSlot('noweapon');
  rMe.bodyAnimId = ANIM_ID.STAND;
  rMe.holdingBow = false;
  ramboEng.pickups = [{ id: 8001, kind: 'bow', x: 400, y: 492, spawnX: 400, spawnY: 492, active: true, respawnTimer: 0, timeOut: FLAG_TIMEOUT - 50, bobOffset: 0 }];
  ramboEng.step(empty);
  assert.equal(rMe.holdingBow, false, 'Must NOT pick up Rambo bow before 100-tick cooldown');
  ramboEng.pickups[0].timeOut = FLAG_TIMEOUT - 101;
  ramboEng.step(empty);
  assert.equal(rMe.holdingBow, true, 'Must pick up Rambo bow after TimeOut < FLAG_TIMEOUT - 100');

  // Bow arrow scores even if shooter already dropped the bow before impact
  rMe.holdingBow = false;
  rBot.holdingBow = false;
  rMe.kills = 0;
  rBot.alive = true;
  rBot.invulnTimer = 0;
  rBot.health = 10;
  (ramboEng as unknown as {
    handleKill: (victim: typeof rBot, attackerId: number, weaponId: string, headshot: boolean) => void;
  }).handleKill(rBot, rMe.id, 'bow', false);
  assert.equal(rMe.kills, 1, 'Rambo kill credit must follow bullet ownerWeapon (bow/bow2)');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat re-scan parity: FlagThrow Up+Down, teammate pushback with FF off, direct M79 hitPartId, chainsaw hit shake', () => {
  clearCustomMaps();
  setLoadedBotsForTest([
    parseBotFile(
      makeBotIni({ name: 'Mate', favWeapon: 'AK-74', secWeapon: '1', accuracy: 10 }),
      'Mate.bot'
    ),
  ]);
  registerCustomMap({
    id: 'rescan_round2',
    name: 'Rescan Round 2',
    subtitle: '',
    modes: ['ctf', 'tm', 'dm'],
    width: 1200,
    height: 700,
    theme: { skyTop: '#111', skyBottom: '#222', weather: 'none' },
    polys: [
      {
        type: 'normal',
        fill: '#555',
        points: [
          { x: 0, y: 500 },
          { x: 1200, y: 500 },
          { x: 1200, y: 700 },
          { x: 0, y: 700 },
        ],
      },
    ],
    spawns: [
      { x: 200, y: 496, team: 1 },
      { x: 400, y: 496, team: 1 },
      { x: 600, y: 496, team: 2 },
    ],
    flagSpawns: { alpha: { x: 150, y: 496 }, bravo: { x: 950, y: 496 } },
    pickups: [],
    jetAmount: 100,
  });

  const empty = makeEmptyInput();

  // 1. Control.pas:165-171, 588: dropWeapon must NOT throw flag; up && down MUST throw flag without skipping tick
  const ctfEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'ctf', playerTeam: 1, botCount: 1 }, () => {});
  ctfEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'ctf', playerTeam: 1, botCount: 1 });
  const me = ctfEng.players[0];
  const bravoFlag = ctfEng.flags.find((f) => f.team === 2)!;
  me.x = 300;
  me.y = 496;
  me.vx = 0;
  me.vy = 0;
  me.aimAngle = 0;
  me.facing = 1;
  me.carryingFlag = 2;
  me.bodyAnimId = ANIM_ID.STAND;
  me.primary = ctfEng.makeSlot('ak74');
  me.activeSlot = 'primary';
  me.primary.fireTimer = 10;
  bravoFlag.carrierId = me.id;
  bravoFlag.skeleton!.pos[1] = { x: me.x, y: me.y - 16 };
  bravoFlag.skeleton!.pos[2] = { x: me.x, y: me.y - 32 };
  bravoFlag.skeleton!.pos[3] = { x: me.x - 12, y: me.y - 16 };
  bravoFlag.skeleton!.pos[4] = { x: me.x - 12, y: me.y - 32 };
  for (let j = 1; j <= 4; j++) bravoFlag.skeleton!.oldPos[j] = { ...bravoFlag.skeleton!.pos[j] };
  ctfEng.step({ ...empty, dropWeapon: true, twinAimActive: true, twinAimX: 1, twinAimY: -0.4 });
  assert.equal(bravoFlag.carrierId, me.id, 'dropWeapon must NOT throw carried flag');
  ctfEng.step({ ...empty, up: true, down: true, twinAimActive: true, twinAimX: 1, twinAimY: -0.4 });
  assert.equal(bravoFlag.carrierId, null, 'up && down (FlagThrow) must throw carried flag');
  assert.ok(me.primary.fireTimer < 10, 'FlagThrow must not early-return and skip fireTimer decrement');

  // 2. Bullets.pas:1591-1604 & 2467-2556: teammates receive pushback (0 dmg) when friendlyFire is false
  const tmEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'tm', playerTeam: 1, friendlyFire: false, botCount: 1 }, () => {});
  tmEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'tm', playerTeam: 1, friendlyFire: false, botCount: 1 });
  const shooter = tmEng.players[0];
  const mate = tmEng.players[1];
  mate.team = 1;
  shooter.team = 1;
  shooter.invulnTimer = 0;
  mate.invulnTimer = 0;
  mate.x = 350;
  mate.y = 496;
  mate.vx = 0;
  mate.vy = 0;
  mate.health = 150;
  mate.vest = 0;
  tmEng.bullets.push({
    id: 9001, ownerId: shooter.id, ownerTeam: 1, weaponId: 'barrett', style: 'plain',
    x: 345, y: 480, px: 330, py: 480, startX: 200, startY: 480, degradeCount: 0,
    vx: 20, vy: 0, hitMultiply: 1, modHead: 1, modChest: 1, modLegs: 1,
    push: 0.1, bink: 0, baseSpeed: 20, drag: 0.99, timeout: 100, maxTimeout: 420, bounces: 0, trail: [],
  });
  tmEng.step(empty);
  assert.equal(mate.health, 150, 'Teammate must take 0 bullet damage with friendlyFire off');
  assert.ok(mate.vx > 0, 'Teammate must still receive bullet pushback with friendlyFire off');

  // Explosion pushback on teammate with friendlyFire off
  mate.vx = 0;
  mate.vy = 0;
  (tmEng as unknown as {
    explode: (x: number, y: number, r: number, hm: number, ownerId: number, wid: string, isCluster: boolean, d?: Set<number>, sh?: number, hp?: number) => void;
  }).explode(340, 480, 80, 200, shooter.id, 'fragnade', false);
  assert.equal(mate.health, 150, 'Teammate must take 0 explosion damage with friendlyFire off');
  assert.ok(mate.vx !== 0 || mate.vy !== 0, 'Teammate must still receive explosion pushback with friendlyFire off');

  // 3. Bullets.pas:1800, 2492-2525: direct M79 hit passes spriteHitId/hitPartId to explode()
  mate.x = 500;
  mate.y = 496;
  mate.vx = 0;
  mate.vy = 0;
  mate.team = 2; // enemy so damage applies
  mate.health = 150;
  mate.vest = 0;
  const parts = (tmEng as unknown as { getBodyParts: (p: typeof mate) => { id: number; x: number; y: number }[] }).getBodyParts(mate);
  const head = parts.find((pt) => pt.id === 12)!;
  const legs = parts.find((pt) => pt.id === 3)!;
  // Explode right at head, compare damage when hitPartId forces legs vs head
  (tmEng as unknown as {
    explode: (x: number, y: number, r: number, hm: number, ownerId: number, wid: string, isCluster: boolean, d?: Set<number>, sh?: number, hp?: number) => void;
  }).explode(head.x, head.y, 64, 150, shooter.id, 'm79', false, new Set(), mate.id, head.id);
  const dmgHead = 150 - mate.health;
  mate.health = 150;
  mate.alive = true;
  mate.vx = 0;
  mate.vy = 0;
  (tmEng as unknown as {
    explode: (x: number, y: number, r: number, hm: number, ownerId: number, wid: string, isCluster: boolean, d?: Set<number>, sh?: number, hp?: number) => void;
  }).explode(head.x, head.y, 64, 150, shooter.id, 'm79', false, new Set(), mate.id, legs.id);
  const dmgForcedLegs = 150 - mate.health;
  assert.ok(dmgHead > dmgForcedLegs, 'explode() must use explicit hitPartId when spriteHitId matches');

  // 4. Bullets.pas:1626-1630: chainsaw shakes local camera on hit
  const csEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'dm', botCount: 1 }, () => {});
  csEng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_round2', mode: 'dm', botCount: 1 });
  const csOwner = csEng.players[0];
  const csTarget = csEng.players[1];
  csOwner.invulnTimer = 0;
  csTarget.invulnTimer = 0;
  csTarget.x = 500;
  csTarget.y = 496;
  csTarget.vx = 0;
  csTarget.vy = 0;
  csTarget.health = 150;
  csEng.camera.x = 500;
  csEng.camera.y = 300;
  const seenOffsets = new Set<string>();
  for (let i = 0; i < 25; i++) {
    csTarget.alive = true;
    csTarget.health = 150;
    csTarget.x = 500;
    csTarget.y = 496;
    csEng.camera.x = 500;
    csEng.camera.y = 300;
    csEng.bullets.push({
      id: 9500 + i, ownerId: csOwner.id, ownerTeam: csOwner.team, weaponId: 'chainsaw', style: 'knife',
      x: 500, y: 480, px: 492, py: 480, startX: 492, startY: 480, degradeCount: 0,
      vx: 10, vy: 0, hitMultiply: 1, modHead: 1, modChest: 1, modLegs: 1,
      push: 0, bink: 0, baseSpeed: 10, drag: 0.99, timeout: 10, maxTimeout: 10, bounces: 0, trail: [],
    });
    csEng.step(empty);
    seenOffsets.add(`${Math.round(csEng.camera.x - 500)},${Math.round(csEng.camera.y - 300)}`);
  }
  assert.ok(seenOffsets.size > 1, 'Chainsaw hit by local player must shake camera');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat deep re-scan parity: PMS box counts, spawn filters, BigMessage colors/waits, multikill >17 wrap, survival flag lock', () => {
  // 1. Game.pas:687-693: spawn exact Map.Medikits/Map.Grenades counts, skip bonus kits, and spawn none in survival
  const pmsMap: MapDef = {
    id: 'rescan_pms_counts',
    name: 'RescanCounts',
    subtitle: 'test',
    modes: ['ctf', 'dm'],
    width: 1200,
    height: 600,
    theme: { skyTop: '#111', skyBottom: '#222', weather: 'none' },
    polys: [
      {
        type: 'normal',
        fill: '#555',
        points: [
          { x: 0, y: 500 },
          { x: 1200, y: 500 },
          { x: 1200, y: 700 },
          { x: 0, y: 700 },
        ],
      },
    ],
    spawns: [
      { x: 200, y: 490, team: 1 },
      { x: 900, y: 490, team: 2 },
    ],
    flagSpawns: { alpha: { x: 180, y: 495 }, bravo: { x: 920, y: 495 } },
    medikits: 1,
    grenadePacks: 2,
    pickups: [
      { x: 300, y: 490, kind: 'medkit' },
      { x: 360, y: 490, kind: 'medkit' },
      { x: 420, y: 490, kind: 'medkit' },
      { x: 500, y: 490, kind: 'grenades' },
      { x: 560, y: 490, kind: 'grenades' },
      { x: 640, y: 490, kind: 'vest' },
      { x: 700, y: 490, kind: 'berserker' },
    ],
  };
  registerCustomMap(pmsMap);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'rescan_pms_counts', bonusFrequency: 3, bonusCluster: true, bonusBerserker: true }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_pms_counts', mode: 'ctf', playerTeam: 1, botCount: 0, bonusFrequency: 3, bonusCluster: true, bonusBerserker: true });
  assert.equal(eng.pickups.filter((p) => p.kind === 'medkit').length, 1, 'Should spawn exact medikits count');
  assert.equal(eng.pickups.filter((p) => p.kind === 'grenades').length, 2, 'Should spawn exact grenadePacks count');
  assert.equal(eng.pickups.filter((p) => p.kind === 'vest' || p.kind === 'berserker').length, 0, 'Should not pre-spawn bonus kits at start');

  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_pms_counts', mode: 'ctf', survival: true, playerTeam: 1, botCount: 0 });
  assert.equal(eng.pickups.length, 0, 'Survival mode must spawn no medikits or grenade packs (Game.pas:687)');

  // 2. Things.pas:1997-2131: exact BigMessage text/color/duration for pickups
  const me = eng.getMyPlayer()!;
  me.invulnTimer = 0;
  me.bonus = 'none';
  me.vest = 0;
  me.hasClusters = false;
  me.grenades = 0;
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_pms_counts', mode: 'ctf', playerTeam: 1, botCount: 0, bonusFrequency: 3, bonusCluster: true, bonusBerserker: true });
  const me2 = eng.getMyPlayer()!;
  me2.invulnTimer = 0;
  me2.vest = 0;
  me2.hasClusters = false;
  me2.grenades = 0;
  const empty = makeEmptyInput();

  eng.pickups = [{ id: 101, kind: 'clusters', x: me2.x, y: me2.y, spawnX: me2.x, spawnY: me2.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  eng.step(empty);
  assert.equal(eng.getHudSnapshot().bigMessage?.text, 'Cluster grenades!');
  assert.equal(eng.getHudSnapshot().bigMessage?.color, CAPTURE_MESSAGE_COLOR);
  assert.equal(eng.getHudSnapshot().bigMessage?.timer, CAPTUREMESSAGEWAIT);

  eng.pickups = [{ id: 102, kind: 'berserker', x: me2.x, y: me2.y, spawnX: me2.x, spawnY: me2.y, active: true, respawnTimer: 0, bobOffset: 0 }];
  eng.step(empty);
  assert.equal(eng.getHudSnapshot().bigMessage?.text, 'Berserker Mode!');
  assert.equal(eng.getHudSnapshot().bigMessage?.color, BONUS_MESSAGE_COLOR);

  // 3. Things.pas:1766: Survival round-end locks flag pickup
  const bravoFlag = eng.flags.find((f) => f.team === 2)!;
  me2.x = bravoFlag.x;
  me2.y = bravoFlag.y;
  eng.survivalResetTimer = 100;
  eng.step(empty);
  assert.equal(bravoFlag.carrierId, null, 'Flag must not be picked up during survivalResetTimer');

  // 4. Things.pas:1850, 915: exact CTF grab message/color and capture message/duration
  eng.survivalResetTimer = 0;
  me2.x = bravoFlag.x;
  me2.y = bravoFlag.y;
  eng.step(empty);
  assert.equal(bravoFlag.carrierId, me2.id);
  assert.equal(eng.getHudSnapshot().bigMessage?.text, 'You got the Blue Flag!');
  assert.equal(eng.getHudSnapshot().bigMessage?.color, ALPHA_MESSAGE_COLOR);

  const alphaFlag = eng.flags.find((f) => f.team === 1)!;
  me2.x = alphaFlag.homeX;
  me2.y = alphaFlag.homeY;
  eng.step(empty);
  assert.equal(eng.getHudSnapshot().bigMessage?.text, 'Alpha Team Scores!');
  assert.equal(eng.getHudSnapshot().bigMessage?.color, ALPHA_MESSAGE_COLOR);
  assert.equal(eng.getHudSnapshot().bigMessage?.timer, CAPTURECTFMESSAGEWAIT);

  // 5. NetworkClientSprite.pas:466-472: multikill > 17 wraps to MULTIKILL_MESSAGES[9] with KILL_MESSAGE_COLOR
  setLoadedBotsForTest([
    { name: 'TargetBot', shirt: '#333333', pants: '#222222', hair: '#111111', jetColor: '#ffbd24', skinColor: '#e6b478', head: 'helmet', favPrimary: 'ak74', favSecondary: 'colt', accuracy: 50, deadKill: false, grenadeFreq: -1, chatFreq: 0, camper: 0 },
  ]);
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'rescan_pms_counts', mode: 'dm', botCount: 1 });
  const killer = eng.getMyPlayer()!;
  const victim = eng.players.find((p) => p.isBot)!;
  killer.invulnTimer = 0;
  victim.invulnTimer = 0;
  killer.multikillCount = 17;
  killer.multikillTimer = 100;
  victim.health = 5;
  eng.bullets.push({
    id: 9901, ownerId: killer.id, ownerTeam: killer.team, weaponId: 'eagle', style: 'plain',
    x: victim.x, y: victim.y - 16, px: victim.x - 10, py: victim.y - 16, startX: victim.x - 10, startY: victim.y - 16, degradeCount: 0,
    vx: 15, vy: 0, hitMultiply: 100, modHead: 1, modChest: 1, modLegs: 1,
    push: 0, bink: 0, baseSpeed: 15, drag: 0.99, timeout: 10, maxTimeout: 10, bounces: 0, trail: [],
  });
  eng.step(empty);
  assert.equal(eng.getHudSnapshot().bigMessage?.text, MULTIKILL_MESSAGES[9]);
  assert.equal(eng.getHudSnapshot().bigMessage?.color, KILL_MESSAGE_COLOR);
  assert.equal(eng.getHudSnapshot().bigMessage?.timer, KILLMESSAGEWAIT);

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat GitHub sync: WeatherEffects velocities, ServerLoop bonus cadence, AI.pas RunAway/fragnade/pissedOff, and ServerCommands/Cvar', () => {
  clearCustomMaps();
  const base = makeFlatTestMap('weather_test');
  const rainMap: MapDef = { ...base, id: 'weather_rain', theme: { ...base.theme, weather: 'rain' } };
  const snowMap: MapDef = { ...base, id: 'weather_snow', theme: { ...base.theme, weather: 'snow' } };
  const sandMap: MapDef = { ...base, id: 'weather_sand', theme: { ...base.theme, weather: 'sandstorm' } };
  registerCustomMap(rainMap);
  registerCustomMap(snowMap);
  registerCustomMap(sandMap);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'weather_rain', botCount: 0 }, () => {});
  const empty = makeEmptyInput();
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'weather_rain', botCount: 0 });
  eng.ticks = 17 - 1;
  eng.step(empty);
  const rainSparks = eng.particles.filter((p) => p.sparkStyle === 38);
  assert.equal(rainSparks.length, 8, 'WeatherEffects.pas MakeRain emits 8 style-38 sparks every 17 ticks');
  assert.equal(rainSparks[0]?.vx, 0, 'Rain horizontal velocity = 0 (WeatherEffects.pas:44)');
  assert.ok(Math.abs((rainSparks[0]?.vy ?? 0) - 12) < 0.05, 'Rain vertical velocity starts at 12 (WeatherEffects.pas:45)');

  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'weather_snow', botCount: 0 });
  eng.ticks = 17 - 1;
  eng.step(empty);
  const snowSparks = eng.particles.filter((p) => p.sparkStyle === 53);
  assert.equal(snowSparks.length, 8, 'WeatherEffects.pas MakeSnow emits 8 style-53 sparks every 17 ticks');
  assert.equal(snowSparks[0]?.vx, 1, 'Snow horizontal velocity = 1 (WeatherEffects.pas:94)');
  assert.ok(Math.abs((snowSparks[0]?.vy ?? 0) - 2) < 0.05, 'Snow vertical velocity starts at 2 (WeatherEffects.pas:95)');

  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'weather_sand', botCount: 0 });
  eng.ticks = 17 - 1;
  eng.step(empty);
  const sandSparks = eng.particles.filter((p) => p.sparkStyle === 39);
  assert.equal(sandSparks.length, 8, 'WeatherEffects.pas MakeSandStorm emits 8 style-39 sparks every 17 ticks');
  assert.equal(sandSparks[0]?.vx, 10, 'Sandstorm horizontal velocity = 10 (WeatherEffects.pas:129)');
  assert.ok(Math.abs((sandSparks[0]?.vy ?? 0) - 7) < 0.05, 'Sandstorm vertical velocity starts at 7 (WeatherEffects.pas:130)');

  // ServerLoop.pas:379-425 periodic bonus spawning disabled in survival & realistic
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'weather_rain', bonusFrequency: 3, realistic: true, botCount: 0 });
  eng.pickups = [];
  eng.ticks = 799;
  eng.step(empty);
  assert.equal(eng.pickups.length, 0, 'Realistic mode must never spawn periodic bonuses');

  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'weather_rain', bonusFrequency: 3, survival: true, botCount: 0 });
  eng.pickups = [];
  eng.ticks = 799;
  eng.step(empty);
  assert.equal(eng.pickups.length, 0, 'Survival mode must never spawn periodic bonuses');

  // Bullets.pas:1560 + AI.pas fragnade flee + ServerCommands.pas / Cvar.pas
  const botProfile = parseBotFile(
    makeBotIni({ name: 'Dante', color1: '$001020FF', color2: '$00304050', favWeapon: 'AK-74', accuracy: 15 }),
    'Dante.bot'
  );
  setLoadedBotsForTest([botProfile]);
  const ctfMap: MapDef = {
    ...makeFlatTestMap('ai_cmd_test'),
    spawns: [
      { x: 200, y: 460, team: 1 },
      { x: 1000, y: 460, team: 2 },
    ],
    flagSpawns: {
      alpha: { x: 200, y: 495 },
      bravo: { x: 1000, y: 495 },
    },
  };
  registerCustomMap(ctfMap);
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'ai_cmd_test', mode: 'ctf', playerTeam: 1, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  bot.invulnTimer = 0;
  me.invulnTimer = 0;

  // Attacker sets victim.bot.pissedOff
  (eng as unknown as { applyDamage: (...args: unknown[]) => void }).applyDamage(bot, 10, me.id, 'ak74', 'chest', bot.x, bot.y - 16, false);
  assert.equal(bot.bot?.pissedOff, me.id, 'Damaging a bot sets bot.pissedOff = attacker.id');

  // Fragnade within FRAGGRENADE_EXPLOSION_RADIUS * 1.4 pushes bot away horizontally
  bot.x = 600;
  bot.y = 500;
  bot.vx = 0;
  bot.onGround = true;
  eng.bullets.push({
    id: 8801,
    ownerId: me.id,
    ownerTeam: me.team,
    weaponId: 'fragnade',
    style: 'fragnade',
    x: 600 + FRAGGRENADE_EXPLOSION_RADIUS * 0.5,
    y: 490,
    px: 600 + FRAGGRENADE_EXPLOSION_RADIUS * 0.5,
    py: 490,
    startX: 600,
    startY: 490,
    degradeCount: 0,
    vx: 0,
    vy: 0,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0,
    bink: 0,
    baseSpeed: 0,
    drag: 0.99,
    timeout: 60,
    maxTimeout: 60,
    bounces: 0,
    trail: [],
  });
  const botInput = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(botInput.left, true, 'AI.pas sets Left=true when frag grenade is to the right');
  assert.equal(botInput.right, false, 'AI.pas clears Right=false when frag grenade is to the right');
  for (let i = 0; i < 6; i++) eng.step(empty);
  assert.ok(bot.vx < 0, 'Bot must run/jump left away from frag grenade to its right');

  // Authentic ServerCommands & Cvar + removed invented commands check
  const prevFf = eng.config.friendlyFire;
  eng.sendChatOrCommand('/mode dm');
  assert.equal(eng.config.mode, 'ctf', 'Invented /mode must not change gamemode');
  eng.sendChatOrCommand('/ff 1');
  assert.equal(eng.config.friendlyFire, prevFf, 'Invented /ff must not toggle friendlyFire');

  eng.sendChatOrCommand('/sv_friendlyfire 1');
  assert.equal(eng.config.friendlyFire, true, '/sv_friendlyfire 1 updates friendlyFire');
  eng.sendChatOrCommand('/sv_bonus_frequency 0');
  assert.equal(eng.config.bonusFrequency, 0, '/sv_bonus_frequency 0 sets bonusFrequency to 0');
  eng.sendChatOrCommand('/sv_gamemode 0');
  assert.equal(eng.config.mode, 'dm', '/sv_gamemode 0 switches to Deathmatch');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat final parity pass: BuildWeapons inheritance, FireInterval=0, PMS teams 3/4 & steps, CheckOutOfBounds respawn, and WeaponNameByNum', () => {
  // 1. SharedConfig.pas:282 allows FireInterval=0
  const iniZero = parseWeaponsIni('[Info]\nName=Test\nVersion=1.0\n[AK-74]\nFireInterval=0\n[Grenade]\nDamage=2222\n[Combat Knife]\nSpeed=9\n');
  assert.equal(iniZero.ak74?.fireInterval, 0, 'FireInterval=0 must not be clamped to 1');

  // 2. Weapons.pas:1272-1325 BuildWeapons inheritance
  setWeaponIniOverrides(iniZero);
  try {
    assert.equal(getWeaponDef('clusternade', false).hitMultiply, 2222, 'clusternade inherits fragnade Damage override');
    assert.equal(getWeaponDef('clusternade', false).bulletStyle, 'clusternade', 'clusternade preserves bulletStyle');
    assert.equal(getWeaponDef('cluster', false).hitMultiply, 2222, 'cluster inherits clusternade Damage override');
    assert.equal(getWeaponDef('cluster', false).bulletStyle, 'cluster', 'cluster preserves bulletStyle');
    assert.equal(getWeaponDef('thrownknife', false).speed, 9, 'thrownknife inherits knife Speed override');
    assert.equal(getWeaponDef('thrownknife', false).bulletStyle, 'thrownknife', 'thrownknife preserves bulletStyle');
  } finally {
    clearWeaponIniOverrides();
  }

  // 3. Sprites.pas:1831-1837 WeaponNameByNum killfeed strings
  assert.equal(getWeaponKillName('colt'), 'USSOCOM');
  assert.equal(getWeaponKillName('fragnade'), 'Grenade');
  assert.equal(getWeaponKillName('clusternade'), 'Frag Grenade');
  assert.equal(getWeaponKillName('cluster'), 'Cluster Grenades');
  assert.equal(getWeaponKillName('noweapon'), 'Hands');
  assert.equal(getWeaponKillName('m2'), 'Stationary gun');

  // 4. PolyMap.pas stepsCode & Things.pas:680-698 spawn teams 3/4 preserved
  const buf = buildSyntheticPms();
  const view = new DataView(buf);
  // Header layout: version(4) + mapName(39) + texture(25) + bgTop(4) + bgBot(4) + jet(4) + gren(1) + med(1) + weather(1) + steps(1)
  view.setUint8(83, 1);
  // Rebuild with Charlie (3) & Delta (4) spawns right after header/poly/sectors/props/scenery/colliders
  const spawnHeader = new DataView(buf);
  let off = 88;
  const polyCnt = spawnHeader.getInt32(off, true);
  off += 4 + polyCnt * 121;
  off += 4; // sectorDivision
  const numSectors = spawnHeader.getInt32(off, true);
  off += 4;
  const totalSectors = (numSectors * 2 + 1) * (numSectors * 2 + 1);
  for (let s = 0; s < totalSectors; s++) {
    const cnt = spawnHeader.getUint16(off, true);
    off += 2 + cnt * 2;
  }
  const propCnt = spawnHeader.getInt32(off, true);
  off += 4 + propCnt * 44;
  const scCnt = spawnHeader.getInt32(off, true);
  off += 4 + scCnt * 55;
  const colCnt = spawnHeader.getInt32(off, true);
  off += 4 + colCnt * 16;
  const spCnt = spawnHeader.getInt32(off, true);
  off += 4;
  if (spCnt >= 2) {
    spawnHeader.setUint32(off + 12, 3, true);
    spawnHeader.setUint32(off + 16 + 12, 4, true);
  }
  const parsed = parsePmsFile(buf, 'steps_teams.pms');
  assert.equal(parsed.map.steps, 1, 'PMS header stepsCode must be preserved');
  assert.ok(parsed.map.spawns.some((s) => s.team === 3), 'PMS spawn team 3 (Charlie) must be preserved');
  assert.ok(parsed.map.spawns.some((s) => s.team === 4), 'PMS spawn team 4 (Delta) must be preserved');

  // 5. Sprites.pas:3449-3472 CheckOutOfBounds respawns instead of instant killY death
  clearCustomMaps();
  const arena: MapDef = {
    id: 'oob_respawn_map',
    name: 'OOB Respawn',
    subtitle: 'test',
    modes: ['dm'],
    width: 800,
    height: 600,
    theme: { skyTop: '#000', skyBottom: '#111', weather: 'none' },
    polys: [
      { points: [{ x: 0, y: 500 }, { x: 800, y: 500 }, { x: 800, y: 600 }, { x: 0, y: 600 }], type: 'normal', fill: '#333', shade: '#222' },
    ],
    spawns: [{ x: 400, y: 490, team: 0 }],
    flagSpawns: {},
    pickups: [],
    sectorBound: 600,
  };
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'oob_respawn_map', mode: 'dm', botCount: 0 }, () => {});
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.x = 400;
  me.y = 660; // past old killY=650, inside sectorBound=600
  eng.step(makeEmptyInput());
  assert.equal(me.alive, true, 'Passing old killY must NOT kill player when inside sectorBound');
  me.y = 650; // exceeds sectorBound=600 -> respawn at spawn
  eng.step(makeEmptyInput());
  assert.equal(me.alive, true, 'Exceeding sectorBound must respawn alive');
  assert.equal(me.y, 490, 'CheckOutOfBounds must place player back at spawn');
  clearCustomMaps();
});

test('touchMode centers camera when aim stick is idle, pans with right joystick like mouse, and returns on release', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('touch_cam_map');
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'touch_cam_map', mode: 'dm', botCount: 0 }, () => {});
  eng.touchMode = true;
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.x = 500;
  me.y = 480;
  me.aimAngle = 0;
  const startCamX = 500;
  const startCamY = 480;
  eng.camera.x = startCamX;
  eng.camera.y = startCamY;

  // Idle right joystick: mouseX/mouseY must produce zero camera drift
  eng.step({ ...makeEmptyInput(), mouseX: 1200, mouseY: 50, twinAimActive: false, twinAimX: 0, twinAimY: 0 });
  const idleX = startCamX + (me.x - startCamX) * CAMSPEED;
  const idleY = startCamY + (me.y - startCamY) * CAMSPEED;
  assert.ok(Math.abs(eng.camera.x - idleX) < 1e-6, 'touchMode idle camera X must ignore mouseX');
  assert.ok(Math.abs(eng.camera.y - idleY) < 1e-6, 'touchMode idle camera Y must ignore mouseY');

  // Active right joystick: camera pans in aim direction at half of desktop mouse shift
  eng.camera.x = startCamX;
  eng.camera.y = startCamY;
  eng.step({ ...makeEmptyInput(), twinAimActive: true, twinAimX: 1, twinAimY: -1 });
  const pannedX = eng.camera.x;
  const pannedY = eng.camera.y;
  const baseFollowX = startCamX + (me.x - startCamX) * CAMSPEED;
  const baseFollowY = startCamY + (me.y - startCamY) * CAMSPEED;
  assert.ok(pannedX > baseFollowX + 5, `expected camera X to pan right, got ${pannedX}`);
  assert.ok(pannedY < baseFollowY - 5, `expected camera Y to pan up, got ${pannedY}`);

  // Compare with desktop mouse at exact right-top edge (touch aim shift must be 0.5x of desktop shift)
  const { vw } = eng.getViewportMetrics();
  eng.touchMode = false;
  eng.camera.x = startCamX;
  eng.camera.y = startCamY;
  eng.step({ ...makeEmptyInput(), mouseX: vw, mouseY: 0, twinAimActive: false });
  const touchShiftX = pannedX - baseFollowX;
  const touchShiftY = pannedY - baseFollowY;
  const mouseShiftX = eng.camera.x - baseFollowX;
  const mouseShiftY = eng.camera.y - baseFollowY;
  assert.ok(
    Math.abs(touchShiftX - mouseShiftX * 0.5) < 0.05,
    `right joystick camera X shift must be half of mouse aim (stick=${touchShiftX}, mouseHalf=${mouseShiftX * 0.5})`
  );
  assert.ok(
    Math.abs(touchShiftY - mouseShiftY * 0.5) < 0.05,
    `right joystick camera Y shift must be half of mouse aim (stick=${touchShiftY}, mouseHalf=${mouseShiftY * 0.5})`
  );

  // Release right joystick: camera must smoothly return toward player
  eng.touchMode = true;
  eng.camera.x = startCamX + 120;
  eng.camera.y = startCamY - 90;
  const prevDist = Math.hypot(eng.camera.x - me.x, eng.camera.y - me.y);
  eng.step({ ...makeEmptyInput(), twinAimActive: false, twinAimX: 0, twinAimY: 0 });
  const nextDist = Math.hypot(eng.camera.x - me.x, eng.camera.y - me.y);
  assert.ok(nextDist < prevDist, 'releasing right joystick must pull camera back toward player');
  clearCustomMaps();
});

test('OpenSoldat death/reload/HTF parity: Ruger headchop, Berserker brutal, HTF captures, and reload guard', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('parity_audit_map');
  registerCustomMap(arena);

  // 1. Ruger 77 fatal headshot triggers HEADCHOP_DEATH (headLost + constraint 20 severed) even above -90 HP
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'parity_audit_map', mode: 'dm', botCount: 0 }, () => {});
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  const victim = { ...me, id: 99, name: 'Target', team: 2 as const, alive: true, health: 20, vest: 0 };
  eng.players.push(victim);
  (eng as unknown as {
    applyDamage: (
      v: typeof victim,
      amt: number,
      att: number,
      w: 'ruger' | 'colt',
      z: 'head' | 'chest' | 'legs',
      hx: number,
      hy: number,
      br: boolean
    ) => void;
  }).applyDamage(victim, 40, me.id, 'ruger', 'head', victim.x, victim.y - 28, false);
  assert.equal(victim.alive, false, 'Ruger fatal headshot should kill target');
  const rugerRag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.ok(rugerRag, 'Ruger headshot should spawn ragdoll');
  assert.equal(rugerRag.headLost, true, 'Ruger fatal headshot must sever head (Sprites.pas:1961-1963)');
  assert.equal(rugerRag.skeleton?.constraints[20]?.active, false, 'Ruger fatal headshot must deactivate neck constraint 20');

  // 2. Berserker bonus forces brutal severing even on low-overkill pistol hit (Sprites.pas:2046-2053)
  me.bonus = 'berserker';
  const victim2 = { ...me, id: 100, name: 'Target2', team: 2 as const, alive: true, health: 10, vest: 0, bonus: 'none' as const };
  eng.players.push(victim2);
  (eng as unknown as {
    applyDamage: (
      v: typeof victim2,
      amt: number,
      att: number,
      w: 'ruger' | 'colt',
      z: 'head' | 'chest' | 'legs',
      hx: number,
      hy: number,
      br: boolean
    ) => void;
  }).applyDamage(victim2, 10, me.id, 'colt', 'chest', victim2.x, victim2.y - 18, false);
  assert.equal(victim2.alive, false);
  const berserkRag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.equal(berserkRag.brutal, true, 'Berserker kill must force full brutal severing');
  assert.equal(berserkRag.headLost, true, 'Berserker kill must sever head constraint');

  // 3. Re-pressing reload mid-reload does not reset reloadTimer (Control.pas:655-659)
  me.alive = true;
  me.primary = { id: 'ak74', ammo: 0, maxAmmo: 35, fireTimer: 0, reloadTimer: 42, reloadMax: 100, startUpTimer: 0 };
  me.activeSlot = 'primary';
  eng.step({ ...makeEmptyInput(), reload: true });
  assert.ok(me.primary.reloadTimer < 42, `Mid-reload re-press must not reset reloadTimer back to reloadMax (got ${me.primary.reloadTimer})`);

  // 4. HTF periodic scoring adds team point without incrementing carrier.captures (ServerLoop.pas:627)
  const htfMap: MapDef = {
    ...arena,
    id: 'parity_htf_map',
    modes: ['htf'],
    flagSpawns: {
      alpha: { x: 200, y: arena.spawns[0].y },
      bravo: { x: 600, y: arena.spawns[0].y },
      center: { x: 400, y: arena.spawns[0].y },
    },
  };
  registerCustomMap(htfMap);
  const htfEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'parity_htf_map', mode: 'htf', botCount: 2 }, () => {});
  htfEng.startMatch();
  const alphaCarrier = htfEng.players.find((pl) => pl.team === 1) ?? htfEng.players[0];
  alphaCarrier.team = 1;
  alphaCarrier.alive = true;
  alphaCarrier.carryingYellowFlag = true;
  alphaCarrier.captures = 0;
  if (!htfEng.players.some((pl) => pl.team === 2)) {
    htfEng.players.push({ ...alphaCarrier, id: 201, team: 2, carryingYellowFlag: false });
  }
  const yFlag = htfEng.flags.find((f) => f.team === 0);
  assert.ok(yFlag, 'HTF mode should have yellow flag');
  yFlag.carrierId = alphaCarrier.id;
  (htfEng as unknown as { htfTimer: number }).htfTimer = 1;
  const prevAlphaScore = htfEng.alphaScore;
  (htfEng as unknown as { updateFlags: () => void }).updateFlags();
  assert.equal(htfEng.alphaScore, prevAlphaScore + 1, 'HTF periodic tick must award +1 team score');
  assert.equal(alphaCarrier.captures, 0, 'HTF periodic tick must NOT increment carrier.captures');

  clearCustomMaps();
});

test('OpenSoldat GitHub sync: extended .bot keys, Dummy bots, Berserker self-dmg guard, 4-team TM, and authentic messages', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('parity_tm4_map');
  registerCustomMap(arena);

  // 1. Extended SharedConfig.pas .bot keys
  const parsed = parseBotFile(
    makeBotIni({
      name: 'Dummy',
      color1: '$000000ff',
      color2: '$00ff0000',
      hair: 3,
      chain: 1,
      friend: 'Terminator',
      onStartUse: 2,
      dummy: 1,
      chatFreq: 2,
      chatKill: 'Gotcha!',
      chatDead: 'Ugh!',
      chatLowHealth: 'Medic!',
      chatSeeEnemy: 'Found you!',
      chatWinning: 'Winning!',
    }),
    'Dummy.bot'
  );
  assert.equal(parsed.hairStyle, 3);
  assert.equal(parsed.chainStyle, 1);
  assert.equal(parsed.friend, 'Terminator');
  assert.equal(parsed.onStartUse, 2);
  assert.equal(parsed.dummy, true);
  assert.equal(parsed.chatFreq, 5); // Round(2.5 * 2)
  assert.equal(parsed.chatKill, 'Gotcha!');
  assert.equal(parsed.chatDead, 'Ugh!');
  assert.equal(parsed.chatLowHealth, 'Medic!');
  assert.equal(parsed.chatSeeEnemy, 'Found you!');
  assert.equal(parsed.chatWinning, 'Winning!');

  // 2. 4-team TM setup + no invented startup bigMessage + Dummy bot returns zero input
  setLoadedBotsForTest([parsed]);
  const tmEng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'parity_tm4_map', mode: 'tm', playerTeam: 3, botCount: 3, scoreLimit: 2 },
    () => {}
  );
  tmEng.startMatch();
  assert.equal(tmEng.bigMessage, null, 'startMatch must not emit invented startup bigMessage');
  const me = tmEng.getMyPlayer()!;
  assert.equal(me.team, 3);
  assert.equal(me.shirtColor, TEAM_SHIRT_CHARLIE);
  const teamsPresent = new Set(tmEng.players.map((p) => p.team));
  assert.equal(teamsPresent.has(1), true);
  assert.equal(teamsPresent.has(2), true);
  assert.equal(teamsPresent.has(3), true);
  assert.equal(teamsPresent.has(4), true);

  const deltaBot = tmEng.players.find((p) => p.team === 4)!;
  assert.equal(deltaBot.shirtColor, TEAM_SHIRT_DELTA);
  assert.equal(deltaBot.dummy, true);
  const dummyCtrl = (tmEng as unknown as { computeBotInput: (p: typeof deltaBot) => ReturnType<SoldatEngine['getActiveSlot']> }).computeBotInput(deltaBot) as unknown as { fire: boolean; left: boolean; right: boolean; up: boolean };
  assert.equal(dummyCtrl.fire, false);
  assert.equal(dummyCtrl.left, false);
  assert.equal(dummyCtrl.right, false);
  assert.equal(dummyCtrl.up, false);

  // 3. Authoritative server Sprites.pas:3346-3350: Berserker multiplies self-damage by 4
  me.alive = true;
  me.health = 100;
  me.vest = 0;
  me.bonus = 'berserker';
  (tmEng as unknown as {
    applyDamage: (v: typeof me, amt: number, att: number, w: 'fragnade', z: 'chest', x: number, y: number, br: boolean) => void;
  }).applyDamage(me, 20, me.id, 'fragnade', 'chest', me.x, me.y, false);
  assert.equal(me.health, 20, 'Authoritative server Berserker must 4x self-damage (Sprites.pas:3346-3350)');

  // 4. Charlie/Delta scoring & authentic endMatch messages
  (tmEng as unknown as { handleKill: (v: typeof deltaBot, aid: number, w: 'ak74', hs: boolean, br: boolean) => void }).handleKill(
    deltaBot,
    me.id,
    'ak74',
    false,
    false
  );
  assert.equal(tmEng.charlieScore, 1);
  assert.equal(tmEng.getHudSnapshot().charlieScore, 1);
  deltaBot.alive = true;
  deltaBot.health = 100;
  (tmEng as unknown as { handleKill: (v: typeof deltaBot, aid: number, w: 'ak74', hs: boolean, br: boolean) => void }).handleKill(
    deltaBot,
    me.id,
    'ak74',
    false,
    false
  );
  assert.equal(tmEng.phase, 'ended');
  assert.equal(tmEng.winnerTeam, 3);
  assert.equal(tmEng.winnerText, 'Charlie team wins');

  // Tie check
  tmEng.alphaScore = 5;
  tmEng.bravoScore = 5;
  tmEng.charlieScore = 1;
  tmEng.deltaScore = 0;
  (tmEng as unknown as { endMatch: () => void }).endMatch();
  assert.equal(tmEng.winnerTeam, 0);
  assert.equal(tmEng.winnerText, "It's a tie");

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('computeMoveStickInput drives SoldatEngine jetpack flight without stalling horizontal motion', () => {
  const KNOB_MAX = 32;
  let dir: MoveDir = null;

  // 1. Run right horizontally
  let res = computeMoveStickInput(28, 0, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.right, true);
  assert.equal(res.jet, false);
  assert.equal(res.up, false);

  // 2. Slight upward tilt (20° above horizontal) stays running right (no accidental jet)
  res = computeMoveStickInput(28, -10, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.right, true);
  assert.equal(res.jet, false, 'Slight upward tilt must not accidentally engage jetpack');

  // 3. Top 45° diagonal up-right engages jetpack AND keeps right=true, up=false
  res = computeMoveStickInput(20, -24, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.jet, true, 'Top 45° wedge must engage jetpack');
  assert.equal(res.up, false, 'up must stay false during jetpack so physics.ts applies FLYSPEED');
  assert.equal(res.right, true);

  // 4. Straight up retains right run without stopping
  res = computeMoveStickInput(0, -30, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.jet, true);
  assert.equal(res.up, false);
  assert.equal(res.right, true, 'Dragging straight up must retain right movement');

  // 5. Out of fuel falls back to jump (up=true, jet=false) while keeping right
  const noFuelRes = computeMoveStickInput(0, -30, KNOB_MAX, dir, false);
  assert.equal(noFuelRes.jet, false);
  assert.equal(noFuelRes.up, true);
  assert.equal(noFuelRes.right, true);

  // 6. Straight down stops horizontal movement (pure crouch in place); diagonal down-right keeps moving right
  res = computeMoveStickInput(0, 30, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.down, true);
  assert.equal(res.right, false, 'Pulling straight down must stop horizontal movement');
  assert.equal(res.left, false, 'Pulling straight down must stop horizontal movement');
  assert.equal(res.nextDir, null, 'Pulling straight down must clear retained move direction');

  res = computeMoveStickInput(22, 24, KNOB_MAX, 'right', true);
  dir = res.nextDir;
  assert.equal(res.down, true);
  assert.equal(res.right, true, 'Diagonal down-right must keep crouching right');

  // 7. Tilting clearly left while jetting switches direction immediately
  res = computeMoveStickInput(-14, -28, KNOB_MAX, dir, true);
  dir = res.nextDir;
  assert.equal(res.jet, true);
  assert.equal(res.left, true);
  assert.equal(res.right, false);

  // 8. End-to-end physics check: verify SoldatEngine moves BOTH right (+x) AND up (-y) when jetting via stick
  clearCustomMaps();
  const arena = makeFlatTestMap('touch_jet_flight_map');
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'touch_jet_flight_map', mode: 'dm', botCount: 0 }, () => {});
  eng.touchMode = true;
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.jetFuel = 200;
  me.invulnTimer = 0;

  const baseInput = {
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
    reload: false, switchWeapon: false, dropWeapon: false,
    mouseX: 400, mouseY: 300, jumpJustPressed: false,
    twinAimActive: false, twinAimX: 0, twinAimY: 0,
  };

  // Settle onto ground before measuring
  for (let i = 0; i < 60 && !me.onGround; i++) eng.step(baseInput);
  const startX = me.x;
  const startY = me.y;

  // Run right for 30 ticks via stick
  let stickDir: MoveDir = null;
  let stick = computeMoveStickInput(30, 0, KNOB_MAX, stickDir, me.jetFuel > 0);
  stickDir = stick.nextDir;
  for (let i = 0; i < 30; i++) {
    eng.step({ ...baseInput, left: stick.left, right: stick.right, up: stick.up, down: stick.down, jet: stick.jet });
  }
  const midX = me.x;
  assert.ok(midX > startX + 10, `expected rightward run before jet (startX=${startX}, midX=${midX})`);

  // Drag straight up into jetpack wedge while holding stick
  stick = computeMoveStickInput(0, -30, KNOB_MAX, stickDir, me.jetFuel > 0);
  stickDir = stick.nextDir;
  for (let i = 0; i < 40; i++) {
    eng.step({ ...baseInput, left: stick.left, right: stick.right, up: stick.up, down: stick.down, jet: stick.jet });
  }
  assert.ok(me.y < startY - 10, `expected upward jetpack lift (startY=${startY}, y=${me.y})`);
  assert.ok(me.x > midX + 30, `expected continuous rightward flight during jetpack without stall (midX=${midX}, x=${me.x})`);

  // Verify old buggy combination (up=true + jet=true) stalls horizontal thrust
  const engStall = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'touch_jet_flight_map', mode: 'dm', botCount: 0 }, () => {});
  engStall.touchMode = true;
  engStall.startMatch();
  const meStall = engStall.getMyPlayer()!;
  meStall.jetFuel = 200;
  meStall.invulnTimer = 0;
  for (let i = 0; i < 60 && !meStall.onGround; i++) engStall.step(baseInput);
  const stallStartX = meStall.x;
  for (let i = 0; i < 40; i++) {
    engStall.step({ ...baseInput, right: true, up: true, jet: true });
  }
  const stallDx = meStall.x - stallStartX;
  const fixedDx = me.x - midX;
  assert.ok(fixedDx > stallDx + 15, `expected fixed jet (dx=${fixedDx.toFixed(1)}) to move far further right than buggy up+jet (dx=${stallDx.toFixed(1)})`);

  clearCustomMaps();
});

test('touch mini-joysticks throw grenade, knife, and gun immediately on tick 1 at max game-physics power', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('touch_instant_throw_map');
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'touch_instant_throw_map', mode: 'dm', primaryWeapon: 'ak74', secondaryWeapon: 'knife', botCount: 0 }, () => {});
  eng.touchMode = true;
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.invulnTimer = 0;

  const baseInput: InputState = {
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
    reload: false, switchWeapon: false, dropWeapon: false,
    mouseX: 400, mouseY: 300, jumpJustPressed: false,
    twinAimActive: false, twinAimX: 0, twinAimY: 0,
  };

  for (let i = 0; i < 60 && !me.onGround; i++) eng.step(baseInput);
  me.vx = 0;
  me.vy = 0;
  me.x = 500;

  // 1. Instant grenade throw: spawns fragnade on tick 1 at frame-36 max power toward instantThrowAimX/Y
  eng.bullets = [];
  me.grenades = 2;
  me.grenadeCanThrow = true;
  const fragDef = getWeaponDef('fragnade', false);
  const aimX = 1;
  const aimY = 0;
  const arcSize = (Math.sign(aimX) / 8) * (1 - Math.abs(aimY));
  let expectedBx = aimX + Math.sin((aimY * Math.PI) / 2) * arcSize;
  let expectedBy = aimY - Math.sin((aimX * Math.PI) / 2) * arcSize;
  const expectedLen = Math.hypot(expectedBx, expectedBy) || 1;
  expectedBx /= expectedLen;
  expectedBy /= expectedLen;
  const maxNadeSpeed = 36 / fragDef.speed;

  eng.step({
    ...baseInput,
    instantThrowGrenade: true,
    instantThrowAimX: aimX,
    instantThrowAimY: aimY,
  });
  const nade = eng.bullets.find((b) => b.style === 'fragnade');
  assert.ok(nade, 'instantThrowGrenade must spawn fragnade on tick 1 without waiting for ANIM_ID.THROW');
  assert.equal(me.grenades, 1);
  assert.equal(me.bodyAnimId, ANIM_ID.STAND);
  assert.ok(
    Math.abs(nade.vx - expectedBx * maxNadeSpeed * BULLET_DAMPING) < 0.05,
    `Expected max-power frame-36 fragnade vx=${expectedBx * maxNadeSpeed * BULLET_DAMPING}, got ${nade.vx}`
  );
  assert.ok(
    nade.vy < 0 && Math.abs(nade.vy - (expectedBy * maxNadeSpeed + BULLET_GRAVITY_MULTIPLIER * GRAVITY) * BULLET_DAMPING) < 0.05,
    `Expected max-power frame-36 fragnade vy, got ${nade.vy}`
  );

  // 2. Instant knife throw: spawns thrownknife on tick 1 at power=1 (full 9.0 speed)
  eng.bullets = [];
  me.activeSlot = 'secondary';
  me.secondary = eng.makeSlot('knife');
  me.hasKnife = true;
  me.vx = 0;
  me.vy = 0;
  eng.step({
    ...baseInput,
    instantThrowWeapon: true,
    instantThrowAimX: 1,
    instantThrowAimY: 0,
  });
  const knife = eng.bullets.find((b) => b.style === 'thrownknife');
  assert.ok(knife, 'instantThrowWeapon with knife must spawn thrownknife on tick 1 without wind-up');
  assert.equal(me.hasKnife, false);
  assert.equal(me.secondary.id, 'noweapon');
  assert.ok(
    Math.abs(knife.vx - 9.0 * BULLET_DAMPING) < 0.05,
    `Expected full-power thrownknife vx=${9.0 * BULLET_DAMPING}, got ${knife.vx}`
  );

  // 3. Instant gun throw: drops/throws primary weapon on tick 1 and clears slot
  me.activeSlot = 'primary';
  me.primary = eng.makeSlot('ak74');
  me.primary.reloadTimer = 45;
  eng.droppedWeapons = [];
  eng.step({
    ...baseInput,
    instantThrowWeapon: true,
    instantThrowAimX: -1,
    instantThrowAimY: 0,
  });
  assert.equal(me.primary.id, 'noweapon', 'instantThrowWeapon with gun must clear active slot on tick 1');
  assert.equal(eng.droppedWeapons.length, 1, 'instantThrowWeapon with gun must spawn thrown weapon skeleton on tick 1');
  assert.equal(eng.droppedWeapons[0].weaponId, 'ak74');
  const thrownSk = eng.droppedWeapons[0].skeleton!;
  const meanVx = ((thrownSk.pos[1].x - thrownSk.oldPos[1].x) + (thrownSk.pos[2].x - thrownSk.oldPos[2].x)) * 0.5;
  assert.ok(meanVx < -1, `Expected leftward gun throw center velocity from Verlet impulse, got ${meanVx}`);

  clearCustomMaps();
});

test('OpenSoldat parity: SpawnBoxes non-repeat + box skeleton, SPAS-12 frame-24 red shell, clip ejection & bounce cap', () => {
  clearCustomMaps();
  const arena: MapDef = {
    ...makeFlatTestMap('parity_boxes_shells_map'),
    medikits: 1,
    pickups: [
      { kind: 'medkit', x: 300, y: 460 },
      { kind: 'medkit', x: 700, y: 460 },
    ],
  };
  registerCustomMap(arena);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'parity_boxes_shells_map', mode: 'dm', primaryWeapon: 'spas12', botCount: 0 }, () => {});
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.invulnTimer = 0;

  // 1. Medkit spawns with Verlet kit skeleton and avoids repeating lastSpawnIndex
  assert.equal(eng.pickups.length, 1);
  const med = eng.pickups[0];
  assert.ok(med.skeleton && med.skeleton.count === 4, 'Spawned kit must carry 4-vertex box skeleton');
  const firstIdx = med.lastSpawnIndex!;
  me.health = 40;
  me.x = med.x;
  me.y = med.y + 8;
  eng.step(makeEmptyInput());
  assert.equal(me.health, me.maxHealth, 'Medkit must heal player on pickup');
  assert.equal(med.active, true);
  assert.notEqual(med.lastSpawnIndex, firstIdx, 'Respawned kit must not reuse immediate lastSpawnIndex when >1 spawn exists');

  // 2. SPAS-12 red shell ejects on ANIM_ID.SHOTGUN frame 24 (not at fire tick)
  for (let i = 0; i < 60 && !me.onGround; i++) eng.step(makeEmptyInput());
  eng.particles = [];
  me.primary = eng.makeSlot('spas12');
  me.activeSlot = 'primary';
  eng.step({ ...makeEmptyInput(), fire: true, fireJustPressed: true });
  assert.equal(
    eng.particles.some((pt) => pt.kind === 'shell' && pt.color === '#b82525'),
    false,
    'SPAS-12 must not eject red shell immediately on fire tick'
  );
  // Step until SHOTGUN animation hits frame 24
  let redShellSeen = false;
  for (let i = 0; i < 40; i++) {
    eng.step(makeEmptyInput());
    if (eng.particles.some((pt) => pt.kind === 'shell' && pt.color === '#b82525')) {
      redShellSeen = true;
      break;
    }
  }
  assert.ok(redShellSeen, 'SPAS-12 must eject red shotgun shell at ANIM_ID.SHOTGUN frame 24');

  // 3. Reloading ak74 / eagle ejects magazine clips at clipOutTime, and shell/clip dies after bounces > 4
  eng.particles = [];
  me.primary = eng.makeSlot('ak74');
  me.primary.ammo = 0;
  me.activeSlot = 'primary';
  eng.step({ ...makeEmptyInput(), reload: true });
  const akDef = getWeaponDef('ak74', false);
  const clipOut = Math.trunc(akDef.reloadTime * 0.8);
  let sawClip = false;
  for (let i = 0; i < akDef.reloadTime; i++) {
    eng.step(makeEmptyInput());
    if (eng.particles.some((pt) => pt.kind === 'clip')) {
      sawClip = true;
      break;
    }
    if (me.primary.reloadTimer < clipOut) break;
  }
  assert.ok(sawClip, 'AK-74 reload must eject a clip particle at clipOutTime');

  eng.particles = [];
  me.primary = eng.makeSlot('eagle');
  me.primary.ammo = 0;
  me.activeSlot = 'primary';
  eng.step({ ...makeEmptyInput(), reload: true });
  const eagleDef = getWeaponDef('eagle', false);
  let eagleClips = 0;
  for (let i = 0; i < eagleDef.reloadTime; i++) {
    eng.step(makeEmptyInput());
    const clips = eng.particles.filter((pt) => pt.kind === 'clip').length;
    if (clips > 0) {
      eagleClips = clips;
      break;
    }
  }
  assert.equal(eagleClips, 2, 'Dual Desert Eagles must eject 2 clips at clipOutTime');

  // Shell/clip cleanup once bounces > 4
  eng.particles = [
    {
      x: 500,
      y: 499,
      vx: 0,
      vy: 4,
      size: 2.6,
      color: '#2e3338',
      alpha: 1,
      life: 0,
      maxLife: 100,
      gravity: GRAVITY,
      drag: 1,
      kind: 'clip',
      bounces: 5,
    },
  ];
  eng.step(makeEmptyInput());
  assert.equal(eng.particles.some((pt) => pt.kind === 'clip'), false, 'Clip/shell particle must be removed when bounces > 4');

  clearCustomMaps();
});

test('OpenSoldat parity: bot fires mounted M2, ragdoll onFire emits flames, snow breath vapor, and AI friend/interest/goToThing', () => {
  clearCustomMaps();
  const friendProfile = parseBotFile(
    makeBotIni({ name: 'Buddy', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', friend: 'Player', accuracy: 40 }),
    'Buddy.bot'
  );
  setLoadedBotsForTest([friendProfile]);

  const arena: MapDef = {
    ...makeFlatTestMap('parity_m2_ai_fire_map'),
    theme: { skyTop: '#222', skyBottom: '#111', weather: 'snow' },
    stationaryGuns: [{ x: 500, y: 496 }],
  };
  registerCustomMap(arena);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'parity_m2_ai_fire_map', mode: 'dm', playerName: 'Player', botCount: 1, stationaryGunsEnabled: true }, () => {});
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  me.invulnTimer = 0;
  bot.invulnTimer = 0;

  // 1. Snow weather emits subtle breath vapor particle on ticks % 160 === 0
  eng.particles = [];
  eng.ticks = 159; // step() increments ticks to 160 before movement/breath check
  eng.step(makeEmptyInput());
  assert.ok(eng.particles.some((pt) => pt.kind === 'smoke' && pt.color === '#e6eef4'), 'Snow weather must emit breath vapor smoke on tick % 160 === 0');

  // 2. AI Friend skip: Buddy must not target 'Player' whose name matches bot.bot.friend
  bot.x = 400;
  bot.y = 496;
  me.x = 550;
  me.y = 496;
  const friendCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(friendCtrl.fire, false, 'Bot must ignore target matching bot.bot.friend');

  // 3. Ragdoll onFire emits fire/smoke particles while life < ONFIRE_TIME
  eng.particles = [];
  eng.ragdolls = [
    {
      x: 500,
      y: 480,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      shirtColor: '#f00',
      pantsColor: '#00f',
      skinColor: '#fca',
      life: 10,
      onGround: true,
      brutal: false,
      onFire: 1,
      skeleton: bot.skeleton ? cloneParticleSystem(bot.skeleton) : undefined,
    },
  ];
  for (let i = 0; i < 6; i++) eng.step(makeEmptyInput());
  assert.ok(eng.particles.some((pt) => pt.kind === 'fire' || pt.kind === 'smoke'), 'Burning ragdoll with onFire > 0 must emit fire/smoke particles');
  assert.ok(ONFIRE_TIME > 10);

  // 4. Bot fires mounted M2 stationary gun cleanly via wantsFire + updateStationaryGuns ordering
  for (let i = 0; i < 60 && (!bot.onGround || !me.onGround); i++) eng.step(makeEmptyInput());
  const m2 = eng.stationaryGuns[0];
  m2.operatorId = bot.id;
  m2.fireTimer = 0;
  m2.heat = 0;
  bot.mountedGunId = m2.id;
  bot.x = m2.x;
  bot.y = m2.y;
  bot.vx = 0;
  bot.vy = 0;
  bot.onGround = true;
  bot.legsAnimId = ANIM_ID.STAND;
  bot.bot.friend = '';
  me.alive = true;
  me.x = 650;
  me.y = m2.y;
  eng.bullets = [];
  let m2BulletFired = false;
  for (let i = 0; i < 15; i++) {
    eng.step(makeEmptyInput());
    if (eng.bullets.some((b) => b.ownerId === bot.id && b.style === 'm2')) {
      m2BulletFired = true;
      break;
    }
  }
  assert.ok(m2BulletFired, 'Bot mounted on stationary M2 must be able to fire M2 bullets');

  // 5. Pickup interest exhaustion skips ignored medkit, and goToThing selects skeleton endpoint
  eng.pickups = [
    {
      id: 777,
      kind: 'medkit',
      x: 450,
      y: 492,
      active: true,
      respawnTimer: 0,
      interest: 0,
      skeleton: createBoxSkeleton(450, 492, 'medkit'),
    },
  ];
  bot.mountedGunId = null;
  m2.operatorId = null;
  bot.health = 20;
  bot.x = 400;
  bot.y = 496;
  me.alive = false;
  const zeroIntCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(bot.bot.goThing, false, 'Bot must skip pickup when interest <= 0');
  assert.equal(zeroIntCtrl.right, false);

  eng.pickups[0].interest = DEFAULT_INTEREST_TIME;
  const activeIntCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(bot.bot.goThing, true, 'Bot must pursue visible medkit when interest > 0');
  assert.equal(activeIntCtrl.right, true);
  assert.equal(eng.pickups[0].interest, DEFAULT_INTEREST_TIME - 1, 'Pursuing pickup decrements interest by 1');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat parity: hasLineOfSight, Realistic Fog of War visible counter & cursorText, and no invented hitFlash', () => {
  const sightMap: MapDef = {
    id: 'realistic_los_map',
    name: 'RealisticLOS',
    subtitle: 'Test',
    modes: ['dm', 'tm'],
    width: 1600,
    height: 800,
    theme: { skyTop: '#111', skyBottom: '#222', weather: 'none' },
    polys: [
      {
        type: 'normal',
        fill: '#333',
        points: [
          { x: 0, y: 500 },
          { x: 1600, y: 500 },
          { x: 1600, y: 780 },
          { x: 0, y: 780 },
        ],
      },
      // Solid divider wall at x=500..520
      {
        type: 'normal',
        fill: '#444',
        points: [
          { x: 500, y: 380 },
          { x: 520, y: 380 },
          { x: 520, y: 500 },
          { x: 500, y: 500 },
        ],
      },
      // onlyPlayers / background polys do NOT block PolyMap.RayCast(..., Player=false, Bullet=false)
      {
        type: 'onlyPlayers',
        fill: '#555',
        points: [
          { x: 240, y: 400 },
          { x: 260, y: 400 },
          { x: 260, y: 500 },
          { x: 240, y: 500 },
        ],
      },
    ],
    spawns: [
      { x: 200, y: 492, team: 0 },
      { x: 350, y: 492, team: 0 },
      { x: 200, y: 492, team: 1 },
      { x: 600, y: 492, team: 2 },
    ],
    flagSpawns: {},
    pickups: [],
  };
  registerCustomMap(sightMap);

  // 1. PolyMap.RayCast(Player=false, Bullet=false) sight test
  assert.equal(hasLineOfSight(200, 470, 350, 470, sightMap.polys, 1001), true, 'onlyPlayers poly must not block sight');
  assert.equal(hasLineOfSight(200, 470, 600, 470, sightMap.polys, 1001), false, 'normal wall must block sight');
  assert.equal(hasLineOfSight(200, 470, 1300, 470, sightMap.polys, 1001), false, 'distance > 1001 must fail sight');

  // 2. Realistic mode Fog of War & no invented hitFlash
  setLoadedBotsForTest([
    {
      name: 'FogBot',
      shirtColor: '#445566',
      pantsColor: '#223344',
      skinColor: DEFAULT_SKINCOLOR,
      hairColor: '#111111',
      jetColor: '#00008b',
      headStyle: 'none',
      hairStyle: 0,
      chainStyle: 0,
      favPrimary: 'ak74',
      favSecondary: 'knife',
      accuracy: 20,
      grenadeFreq: 1000,
      camper: 0,
      chatFreq: 0,
      deadKill: false,
      friend: '',
      onStartUse: 0,
      chatKill: '',
      chatDead: '',
      chatLowHealth: '',
      chatSeeEnemy: '',
      chatWinning: '',
    },
  ]);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'realistic_los_map', realistic: true, mode: 'dm', botCount: 1 },
    () => {}
  );
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'realistic_los_map', realistic: true, mode: 'dm', botCount: 1 });
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  assert.equal('hitFlash' in me, false, 'Player must not have invented hitFlash property');

  // Look right toward bot at x=350 (clear LOS through onlyPlayers poly)
  me.x = 200;
  me.y = 492;
  me.aimAngle = 0;
  bot.x = 350;
  bot.y = 492;
  bot.visible = 0;
  const rightMouseX = eng.viewport.width / 2 + 200;
  const midMouseY = eng.viewport.height / 2;
  eng.step({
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
    mouseX: rightMouseX,
    mouseY: midMouseY,
    jumpJustPressed: false,
  });
  assert.equal(me.visible, 45, 'Local player must always have visible=45');
  assert.equal(bot.visible, 45, 'Enemy in 180-deg FOV and clear LOS must be visible=45');

  // Turn away (aim left) and move mouse over bot; visible decays from 45 -> 40 and cursorText hides <= 40
  me.aimAngle = Math.PI;
  const leftMouseX = eng.viewport.width / 2 - 200;
  bot.x = 600; // behind wall too so neither FOV nor wall passes
  for (let i = 0; i < 5; i++) {
    eng.step({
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
      mouseX: leftMouseX,
      mouseY: midMouseY,
      jumpJustPressed: false,
    });
  }
  assert.equal(bot.visible, 40, 'Enemy out of sight must decay visible by 1 per tick (45 -> 40)');

  // Verify cursorText hides enemy at visible === 40 in realistic mode
  const screenBotX = eng.viewport.width / 2 + (bot.x - eng.camera.x) * eng.camera.zoom;
  const screenBotY = eng.viewport.height / 2 + (bot.y - eng.camera.y) * eng.camera.zoom;
  (eng as unknown as { updateCursorText: (inp: InputState) => void }).updateCursorText({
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
    mouseX: screenBotX,
    mouseY: screenBotY,
    jumpJustPressed: false,
  });
  assert.equal(eng.cursorText, '', 'Cursor hover text must hide when realistic visible <= 40');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('PMS parser preserves per-vertex and averaged BGRA alpha', () => {
  // Exact v11 header: 4 + 39 + 25 + 4 + 4 + 4 + 1 + 1 + 1 + 1 + 4 + 4 = 92 bytes
  const headerSize = 92;
  const polySize = 3 * 28 + 3 * 12 + 1; // 121 bytes
  const buf = new ArrayBuffer(headerSize + polySize);
  const view = new DataView(buf);
  let off = 0;
  view.setInt32(off, 11, true); off += 4; // version
  view.setUint8(off, 4); off += 1;
  for (let i = 0; i < 4; i++) view.setUint8(off + i, 'TEST'.charCodeAt(i));
  off += 38;
  view.setUint8(off, 0); off += 1 + 24; // texture
  view.setUint32(off, 0xff112233, true); off += 4; // bgColorTop
  view.setUint32(off, 0xff445566, true); off += 4; // bgColorBottom
  view.setInt32(off, 100, true); off += 4; // jetAmount
  off += 4; // grenades, medikits, weather, steps
  view.setInt32(off, 1, true); off += 4; // randID
  view.setInt32(off, 1, true); off += 4; // polyCount = 1

  // 3 vertices with BGRA colors having alphas 128 (~0.50), 0 (0.00), 255 (1.00) -> avg alpha ~0.50
  const verts = [
    { x: 0, y: 0, color: 0x80ff0000 },
    { x: 100, y: 0, color: 0x0000ff00 },
    { x: 50, y: 80, color: 0xff0000ff },
  ];
  for (const v of verts) {
    view.setFloat32(off, v.x, true);
    view.setFloat32(off + 4, v.y, true);
    view.setUint32(off + 16, v.color, true);
    off += 28;
  }
  off += 36; // perpendiculars
  view.setUint8(off, 0); // normal poly

  const res = parsePmsFile(buf, 'alpha_test.pms');
  assert.equal(res.polygonCount, 1);
  const poly = res.map.polys[0];
  assert.equal(poly.vertexColors?.[0], 'rgba(255, 0, 0, 0.50)');
  assert.equal(poly.vertexColors?.[1], 'rgba(0, 255, 0, 0.00)');
  assert.equal(poly.vertexColors?.[2], 'rgb(0, 0, 255)');
  assert.equal(poly.fill, 'rgba(85, 85, 85, 0.50)');
});

test('assetPack mod.ini parser, scale fallback chain, and facing sprite keys match OpenSoldat', () => {
  clearModIniOverrides();
  const ini = `
; comment
[GOSTEK]
Cigar_CenterX=12.5
Cigar_CenterY=-4.0

[SCALE]
defaultscale=1.5
weapons-gfx=2
weapons-gfx/ak74.png=0.75
`;
  const parsed = parseModIni(ini);
  assert.deepEqual(parsed.gostekCenters.cigar, { cx: 12.5, cy: -4 });
  assert.equal(parsed.scales['defaultscale'], 1.5);
  assert.equal(parsed.scales['weapons-gfx'], 2);
  assert.equal(parsed.scales['weapons-gfx/ak74.png'], 0.75);

  applyModIniForTest(ini);
  assert.deepEqual(getGostekCenterOverride('Cigar'), { cx: 12.5, cy: -4 });
  assert.equal(getImageScale('weapons-gfx/ak74.png'), 0.75);
  assert.equal(getImageScale('weapons-gfx/mp5.png'), 2);
  assert.equal(getImageScale('gostek-gfx/klata.png'), 1.5);
  clearModIniOverrides();
  assert.equal(getImageScale('weapons-gfx/ak74.png'), 1);

  // Weapons use '-2' when facing left EXCEPT knife2 and chainsaw2 (no hyphen)
  assert.deepEqual(getWeaponSpriteKeyForFacing('ak74', 1), ['ak74']);
  assert.deepEqual(getWeaponSpriteKeyForFacing('ak74', -1), ['ak74-2', 'ak74']);
  assert.deepEqual(getWeaponSpriteKeyForFacing('barrett', -1), ['barretm82-2', 'barretm82']);
  assert.deepEqual(getWeaponSpriteKeyForFacing('knife', -1), ['knife2', 'knife']);
  assert.deepEqual(getWeaponSpriteKeyForFacing('chainsaw', -1), ['chainsaw2', 'chainsaw']);
  assert.deepEqual(getWeaponSpriteKeyForFacing('fragnade', -1), ['frag-grenade']);

  // Gostek uses '2' suffix when facing left EXCEPT lancuch, zlotylancuch, dred
  assert.deepEqual(getGostekSpriteKeyForFacing('klata', false), ['klata']);
  assert.deepEqual(getGostekSpriteKeyForFacing('klata', true), ['klata2', 'klata']);
  assert.deepEqual(getGostekSpriteKeyForFacing('lancuch', true), ['lancuch']);
  assert.deepEqual(getGostekSpriteKeyForFacing('zlotylancuch', true), ['zlotylancuch']);
  assert.deepEqual(getGostekSpriteKeyForFacing('dred', true), ['dred']);
});

test('audio applyGrenadeEffect follows Sound.pas:465-469 curve and bypasses SFX_HUM', () => {
  sound.setGrenadeEffectTimer(0);
  assert.equal(sound.applyGrenadeEffect(0.8), 0.8);

  sound.setGrenadeEffectTimer(280);
  // When timer == 280, sqrt(280/280) = 1 -> distRatio becomes 1 -> output is 0
  assert.equal(sound.applyGrenadeEffect(0.8), 0);
  // SFX_HUM bypasses dampening completely
  assert.equal(sound.applyGrenadeEffect(0.8, true), 0.8);

  sound.setGrenadeEffectTimer(70); // sqrt(70/280) = 0.5
  // att=0.6 -> distRatio=0.4 -> 0.4 + 0.6*0.5 = 0.7 -> returned 0.3
  assert.ok(Math.abs(sound.applyGrenadeEffect(0.6) - 0.3) < 1e-9);
  sound.setGrenadeEffectTimer(0);
});

test('engine grenadeEffectTimer, 1-tick fired flag, cigar idle machine, and sniperline commands', () => {
  const flatMap: MapDef = {
    ...EMPTY_MAP,
    id: 'parity_test_map',
    name: 'Parity Test',
    width: 1200,
    height: 700,
    polys: [
      {
        points: [
          { x: 0, y: 500 },
          { x: 1200, y: 500 },
          { x: 1200, y: 700 },
        ],
        normals: [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: -0.7, y: 0.7 }],
        type: 'normal',
        fill: '#555555',
      },
      {
        points: [
          { x: 0, y: 500 },
          { x: 1200, y: 700 },
          { x: 0, y: 700 },
        ],
        normals: [{ x: 0.7, y: -0.7 }, { x: 0, y: 1 }, { x: -1, y: 0 }],
        type: 'normal',
        fill: '#555555',
      },
    ],
    spawns: [{ x: 300, y: 480, team: 0 }],
    pickups: [],
    scenery: [],
    stationaryGuns: [],
    waypoints: [],
  };
  registerCustomMap(flatMap);
  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'parity_test_map', mode: 'dm', botCount: 0, explosionEffect: true },
    () => {}
  );
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'parity_test_map', mode: 'dm', botCount: 0, explosionEffect: true });
  const me = eng.getMyPlayer()!;

  // 1. /sv_sniperline and /ui_sniperline gate hud.sniperLine
  assert.equal(eng.getHudSnapshot().sniperLine, false);
  eng.sendChatOrCommand('/sv_sniperline 1');
  assert.equal(eng.getHudSnapshot().sniperLine, false);
  eng.sendChatOrCommand('/ui_sniperline 1');
  assert.equal(eng.getHudSnapshot().sniperLine, true);
  eng.sendChatOrCommand('/ui_sniperline 0');
  assert.equal(eng.getHudSnapshot().sniperLine, false);

  // 2. grenadeEffectTimer triggers on explosion < GRENADEEFFECT_DIST and decays each tick
  me.x = 300;
  me.y = 480;
  eng.grenadeEffectTimer = 0;
  (eng as unknown as {
    explode: (x: number, y: number, r: number, d: number, ownerId: number, kind?: string) => void;
  }).explode(300, 480 - 16 - (GRENADEEFFECT_DIST + 10), 60, 0, me.id, 'fragnade');
  assert.equal(eng.grenadeEffectTimer, 0, 'Far explosion must not trigger grenadeEffectTimer');

  (eng as unknown as {
    explode: (x: number, y: number, r: number, d: number, ownerId: number, kind?: string) => void;
  }).explode(300, 480 - 16 - 5, 60, 0, me.id, 'fragnade');
  assert.equal(eng.grenadeEffectTimer, 320, 'Near explosion must set grenadeEffectTimer = 320');
  assert.equal(sound.getGrenadeEffectTimer(), 320);

  eng.step(makeEmptyInput());
  assert.equal(eng.grenadeEffectTimer, 319);
  assert.equal(sound.getGrenadeEffectTimer(), 319);

  // 3. p.fired resets to 0 on the next tick
  me.fired = 1;
  eng.step(makeEmptyInput());
  assert.equal(me.fired, 0);

  // 4. hasCigar state machine: 0 -> 5 -> 10 (LONGER_IDLETIME) -> 0 (DEFAULT_IDLETIME) & interrupt reset
  me.bodyAnimId = ANIM_ID.CIGAR;
  me.bodyAnimFrame = 26;
  me.hasCigar = 0;
  (eng as unknown as { updatePlayerCombat: (p: typeof me, ctrl: InputState) => void }).updatePlayerCombat(
    me,
    makeEmptyInput()
  );
  assert.equal(me.hasCigar, 5);

  // Interrupting between step 2 and lighting resets hasCigar back to 0
  me.bodyAnimId = ANIM_ID.STAND;
  (eng as unknown as { updatePlayerCombat: (p: typeof me, ctrl: InputState) => void }).updatePlayerCombat(
    me,
    makeEmptyInput()
  );
  assert.equal(me.hasCigar, 0);

  // Completing the sequence sets hasCigar=10 and LONGER_IDLETIME
  me.bodyAnimId = ANIM_ID.CIGAR;
  me.bodyAnimFrame = 26;
  me.hasCigar = 5;
  (eng as unknown as { updatePlayerCombat: (p: typeof me, ctrl: InputState) => void }).updatePlayerCombat(
    me,
    makeEmptyInput()
  );
  assert.equal(me.hasCigar, 10);
  assert.equal(me.idleTime, LONGER_IDLETIME);

  me.bodyAnimId = ANIM_ID.SMOKE;
  me.bodyAnimFrame = 38;
  (eng as unknown as { updatePlayerCombat: (p: typeof me, ctrl: InputState) => void }).updatePlayerCombat(
    me,
    makeEmptyInput()
  );
  assert.equal(me.hasCigar, 0);
  assert.equal(me.idleTime, DEFAULT_IDLETIME);

  sound.setGrenadeEffectTimer(0);
  clearCustomMaps();
});

test('GOSTEK_SPRITES 131-entry parity, feet-to-kit pickup collision, bot teammate shadowing fix, and pos[15] mouse aim', () => {
  // 1. Exact OpenSoldat GostekGraphics.inc table (131 entries, 0..130)
  assert.equal(GOSTEK_SPRITES.length, 131);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.CHEST].p1, 10);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.CHEST].p2, 11);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.HEAD].p1, 9);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.HEAD].p2, 12);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.PRIMARY_AK74].p1, 16);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.PRIMARY_AK74].p2, 15);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.LEFT_HAND].p1, 15);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.LEFT_HAND].p2, 19);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.RIGHT_HAND].p1, 16);
  assert.equal(GOSTEK_SPRITES[GOSTEK_ID.RIGHT_HAND].p2, 20);

  clearCustomMaps();
  const arena = makeFlatTestMap('gostek_pickup_ai_test');
  registerCustomMap(arena);
  setLoadedBotsForTest([
    parseBotFile(makeBotIni({ name: 'MateBot', color1: '$00FF0000', color2: '$0000FF00', accuracy: 10 }), 'MateBot.bot'),
    parseBotFile(makeBotIni({ name: 'EnemyBot', color1: '$000000FF', color2: '$0000FF00', accuracy: 10 }), 'EnemyBot.bot'),
  ]);

  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'gostek_pickup_ai_test', mode: 'tm', playerTeam: 1, botCount: 2 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'gostek_pickup_ai_test', mode: 'tm', playerTeam: 1, botCount: 2, primaryWeapon: 'ak74' });
  const me = eng.getMyPlayer()!;
  const botA = eng.players.find((p) => p.name === 'MateBot')!;
  const botB = eng.players.find((p) => p.name === 'EnemyBot')!;

  // Put me and botA on Team 1, botB on Team 2
  me.team = 1;
  botA.team = 1;
  botB.team = 2;
  me.invulnTimer = 0;
  botA.invulnTimer = 0;
  botB.invulnTimer = 0;

  // 2. Pickup collision probes player feet (p.x, p.y) vs kit midpoint (Things.pas:1657-1699)
  me.x = 400;
  me.y = 496;
  me.health = 50;
  botA.x = 900;
  botB.x = 1000;
  eng.pickups = [
    {
      id: 700,
      kind: 'medkit',
      x: 400,
      y: 500, // 4px below feet -> within KIT_RADIUS (12) of p.y, whereas p.y - 16 would be 20px away and MISS
      spawnX: 400,
      spawnY: 500,
      active: true,
      respawnTimer: 0,
      bobOffset: 0,
    },
  ];
  (eng as unknown as { updatePickups: () => void }).updatePickups();
  assert.equal(me.health, me.maxHealth, 'Floor medkit within KIT_RADIUS of player feet must be picked up');

  // Closest eligible player wins, skipping invulnerable player for bonus kits (Things.pas:1716-1719)
  eng.setConfig({ bonusFrequency: 3, bonusBerserker: true });
  me.bonus = 'none';
  me.invulnTimer = 30;
  botA.x = 405;
  botA.y = 496;
  botA.bonus = 'none';
  botA.invulnTimer = 0;
  eng.pickups = [
    {
      id: 701,
      kind: 'berserker',
      x: 401,
      y: 498,
      spawnX: 401,
      spawnY: 498,
      active: true,
      respawnTimer: 0,
      bobOffset: 0,
    },
  ];
  (eng as unknown as { updatePickups: () => void }).updatePickups();
  assert.equal(me.bonus, 'none', 'Invulnerable player must be skipped for bonus kit pickup');
  assert.equal(botA.bonus, 'berserker', 'Eligible nearby player must pick up berserker kit');

  // 3. AI.pas:617-620: closer teammate (me) in LOS masks farther enemy (botB) and suppresses fire
  botA.x = 300;
  botA.y = 496;
  if (botA.skeleton?.pos[12]) { botA.skeleton.pos[12].x = 300; botA.skeleton.pos[12].y = 472; }
  botA.alive = true;
  botA.invulnTimer = 0;
  me.x = 360;
  me.y = 496;
  if (me.skeleton?.pos[12]) { me.skeleton.pos[12].x = 360; me.skeleton.pos[12].y = 472; }
  me.alive = true;
  me.invulnTimer = 0;
  botB.x = 500;
  botB.y = 496;
  if (botB.skeleton?.pos[12]) { botB.skeleton.pos[12].x = 500; botB.skeleton.pos[12].y = 472; }
  botB.alive = true;
  botB.invulnTimer = 0;
  botA.bot.targetId = -1;
  const maskInput = (eng as unknown as { computeBotInput: (p: typeof botA) => InputState }).computeBotInput(botA);
  assert.equal(botA.bot.targetId, me.id, 'AI.pas:617-620 sets TargetNum to closer teammate in LOS');
  assert.equal(maskInput.fire, false, 'Closer teammate in LOS must suppress bot fire (seeClosest = false)');

  // 4. applyMouseAim aims from p.skeleton.pos[15] (Sprites.pas:4917)
  if (me.skeleton && me.skeleton.pos[15]) {
    me.skeleton.pos[15].x = 320;
    me.skeleton.pos[15].y = 440;
    eng.camera.x = 320;
    eng.camera.y = 440;
    eng.camera.zoom = 1;
    (eng as unknown as { viewport: { width: number; height: number } }).viewport = { width: 0, height: 0 };
    const applyAim = (eng as unknown as { applyMouseAim: (p: typeof me, sx: number, sy: number) => void }).applyMouseAim.bind(eng);
    // Place cursor directly right of pos[15] -> world (420, 440)
    applyAim(me, 100, 0);
    assert.ok(Math.abs(me.aimAngle - 0) < 0.001, `Expected aimAngle ~0 from pos[15], got ${me.aimAngle}`);
    // Move pos[15] up by 100px while cursor stays at world (420, 440) -> angle should point downward (+PI/4)
    me.skeleton.pos[15].y = 340;
    applyAim(me, 100, 0);
    assert.ok(Math.abs(me.aimAngle - Math.PI / 4) < 0.01, `Expected aimAngle ~PI/4 from shifted pos[15], got ${me.aimAngle}`);
  }

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('getImageScale handles extensions, trailing slashes, parent dir inheritance, DefaultScale, and grenade kit skips cluster holder', () => {
  clearModIniOverrides();
  applyModIniForTest([
    '[SCALE]',
    'DefaultScale=2',
    'gostek-gfx/=4',
    'gostek-gfx/klata.png=3',
    'weapons-gfx/ak74.bmp=2.5',
    'weapons-gfx/m2=1.5',
  ].join('\n'));

  // Exact match with extension and stem query matching extension key
  assert.equal(getImageScale('gostek-gfx/klata.png'), 3);
  assert.equal(getImageScale('gostek-gfx/klata'), 3);
  assert.equal(getImageScale('weapons-gfx/ak74'), 2.5);
  assert.equal(getImageScale('weapons-gfx/ak74.bmp'), 2.5);
  // Stem key matched by extension path
  assert.equal(getImageScale('weapons-gfx/m2.png'), 1.5);
  // Trailing slash stripped on directory key + parent dir inheritance (team2/ranny)
  assert.equal(getImageScale('gostek-gfx/team2/ranny/klata2.png'), 4);
  // Fallback to DefaultScale
  assert.equal(getImageScale('sparks-gfx/smoke1.png'), 2);
  clearModIniOverrides();
  assert.equal(getImageScale('gostek-gfx/klata.png'), 1);

  // Things.pas:1714-1715: cluster holder with grenades > 0 must NOT block nearby teammate from picking up grenade kit
  clearCustomMaps();
  const arena = makeFlatTestMap('nade_kit_cluster_skip');
  registerCustomMap(arena);
  setLoadedBotsForTest([
    parseBotFile(makeBotIni({ name: 'MateBot', color1: '$00FF0000', color2: '$0000FF00', accuracy: 10 }), 'MateBot.bot'),
  ]);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'nade_kit_cluster_skip', mode: 'tm', playerTeam: 1, botCount: 1 }, () => {});
  eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'nade_kit_cluster_skip', mode: 'tm', playerTeam: 1, botCount: 1 });
  const me = eng.getMyPlayer()!;
  const mate = eng.players.find((p) => p.name === 'MateBot')!;
  me.team = 1;
  mate.team = 1;
  me.x = 400;
  me.y = 496;
  me.hasClusters = true;
  me.grenades = 1;
  me.maxGrenades = 2;
  mate.x = 406;
  mate.y = 496;
  mate.hasClusters = false;
  mate.grenades = 0;
  mate.maxGrenades = 2;
  eng.pickups = [
    {
      id: 801,
      kind: 'grenades',
      x: 400,
      y: 498,
      spawnX: 400,
      spawnY: 498,
      active: true,
      respawnTimer: 0,
      bobOffset: 0,
    },
  ];
  (eng as unknown as { updatePickups: () => void }).updatePickups();
  assert.equal(me.grenades, 1, 'Cluster holder with grenades > 0 must not take or block grenade kit');
  assert.equal(mate.grenades, 2, 'Nearby teammate without clusters must receive grenade kit');
  assert.equal(eng.pickups[0].active, true, 'Grenade kit respawns immediately per Things.pas:2034');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('mod.ini cross-extension matching, BOM/UTF-16/inline comments, strict per-mod scoping, and hasModIni summary', () => {
  clearModIniOverrides();
  assert.equal(getAssetSummary().hasModIni, false);

  // UTF-8 BOM + inline comment on [SCALE] header + leading ./ + inline value comment
  const utf8Bom = new Uint8Array([
    0xef, 0xbb, 0xbf,
    ...new TextEncoder().encode(
      '; HD pack\r\n' +
      '[SCALE]\r\n' +
      './gostek-gfx/klata.bmp=2.5 ; chest\r\n' +
      'weapons-gfx/ak74.tga=2 # rifle\r\n' +
      'gostek-gfx=2 // folder fallback\r\n'
    ),
  ]);
  const decodedUtf8 = decodeIniText(utf8Bom.buffer);
  applyModIniForTest(decodedUtf8, 'base/mod.ini');
  assert.equal(getAssetSummary().hasModIni, true);
  assert.equal(getImageScale('gostek-gfx/klata.png'), 2.5, 'Cross-extension .bmp key must match loaded .png');
  assert.equal(getImageScale('weapons-gfx/ak74.png'), 2, 'Cross-extension .tga key must match loaded .png');
  assert.equal(getImageScale('gostek-gfx/team2/stopa.png'), 2, 'Parent dir inheritance must work for team2');

  // UTF-16LE BOM decoding (Windows Notepad saved mod.ini)
  const utf16Text = '[SCALE]\r\nweapons-gfx/m2.bmp=3\r\n';
  const utf16Buf = new ArrayBuffer(2 + utf16Text.length * 2);
  const utf16View = new DataView(utf16Buf);
  utf16View.setUint16(0, 0xfeff, true);
  for (let i = 0; i < utf16Text.length; i++) {
    utf16View.setUint16(2 + i * 2, utf16Text.charCodeAt(i), true);
  }
  const decodedUtf16 = decodeIniText(utf16Buf);
  assert.equal(parseModIni(decodedUtf16).scales['weapons-gfx/m2.bmp'], 3);

  // Separate mod folder with DefaultScale=1 must NOT shadow root mod.ini for images outside that folder
  applyModIniForTest('[SCALE]\nDefaultScale=1\ngostek-gfx/klata.png=4\n', 'other-mod/mod.ini');
  assert.equal(
    getImageScale('gostek-gfx/klata.png', 'base/gostek-gfx/klata.png'),
    2.5,
    'other-mod/mod.ini must not override base/ images'
  );
  assert.equal(
    getImageScale('gostek-gfx/glowa.png', 'base/gostek-gfx/glowa.png'),
    2,
    'other-mod DefaultScale=1 must not clobber root gostek-gfx=2'
  );
  assert.equal(
    getImageScale('gostek-gfx/klata.png', 'other-mod/gostek-gfx/klata.png'),
    4,
    'Images inside other-mod/ must receive other-mod/mod.ini scale'
  );

  // custom-interfaces/ mod.ini only applies to interface-gfx/
  applyModIniForTest('[SCALE]\ncursor.png=2\nDefaultScale=3\n', 'custom-interfaces/hd/mod.ini');
  assert.equal(getImageScale('interface-gfx/cursor.png'), 2);
  assert.equal(getImageScale('interface-gfx/arrow.png'), 3);
  assert.equal(
    getImageScale('gostek-gfx/klata.png', 'base/gostek-gfx/klata.png'),
    2.5,
    'custom-interfaces/mod.ini must not affect gostek sprites'
  );

  assert.ok(getAssetSummary().scaleOverrideCount >= 5);
  clearModIniOverrides();
  assert.equal(getAssetSummary().hasModIni, false);
  assert.equal(getAssetSummary().scaleOverrideCount, 0);
  assert.equal(getImageScale('gostek-gfx/klata.png'), 1);

  // Single top-level wrapper folder (e.g. "opensoldat/mod.ini" via folder upload) acts as root fallback
  applyModIniForTest('[SCALE]\ngostek-gfx=2\nweapons-gfx=2\n', 'opensoldat/mod.ini');
  assert.equal(getImageScale('gostek-gfx/klata.png', 'opensoldat/gostek-gfx/klata.png'), 2);
  assert.equal(getImageScale('weapons-gfx/ak74.png', 'extra/weapons-gfx/ak74.png'), 2);
  // Adding explicit base/mod.ini prevents extra folders from inheriting another folder
  applyModIniForTest('[SCALE]\nDefaultScale=1\n', 'base/mod.ini');
  applyModIniForTest('[SCALE]\ngostek-gfx=3\n', 'second-mod/mod.ini');
  assert.equal(getImageScale('gostek-gfx/klata.png', 'extra/gostek-gfx/klata.png'), 1);
  clearModIniOverrides();
});

test('OpenSoldat full audit parity: custom-interfaces, shell/clip stems, M2 breech, grenade pin, pickup pre-filter/timeout, bot 651px LOS & deadTime < 180', () => {
  clearCustomMaps();

  // 1. custom-interfaces path normalization & classification + exact clip/shell stems
  assert.equal(
    normalizeAssetRelPathForTest('OpenSoldat/custom-interfaces/Modern/guns/3.png'),
    'custom-interfaces/modern/guns/3.png'
  );
  assert.equal(
    classifyAssetPathForTest('custom-interfaces/Modern/guns/3.png'),
    'interfaceGfx'
  );
  assert.equal(getWeaponClipStem('ak74'), 'weapons-gfx/ak74-clip');
  assert.equal(getWeaponClipStem('eagle'), 'weapons-gfx/deserteagle-clip');
  assert.equal(getWeaponShellStem('spas12'), 'weapons-gfx/shell');
  assert.equal(getWeaponShellStem('barrett'), 'weapons-gfx/shell');
  assert.equal(getWeaponShellStem('m2'), 'weapons-gfx/shell');

  const arena: MapDef = {
    ...makeFlatTestMap('audit_parity_final'),
    stationaryGuns: [{ x: 500, y: 496 }],
    flagSpawns: { rambo: { x: 720, y: 460 } },
  };
  registerCustomMap(arena);

  const sniperBot = parseBotFile(
    makeBotIni({ name: 'DeadKiller', color1: '$00FF0000', color2: '$0000FF00', favWeapon: 'AK-74', shootDead: 1, accuracy: 10 }),
    'DeadKiller.bot'
  );
  setLoadedBotsForTest([sniperBot]);

  const eng = new SoldatEngine(
    {
      ...DEFAULT_CONFIG,
      mapId: 'audit_parity_final',
      mode: 'dm',
      bonusFrequency: 3,
      stationaryGunsEnabled: true,
      botCount: 1,
    },
    () => {}
  );
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  const bot = eng.players.find((p) => p.isBot)!;
  me.invulnTimer = 0;
  bot.invulnTimer = 0;

  // 2. Grenade pullout emits pin debris at THROW frame 15
  eng.particles = [];
  me.grenades = 2;
  me.grenadeCanThrow = true;
  let sawPin = false;
  for (let t = 0; t < 35; t++) {
    eng.step({ ...makeEmptyInput(), grenade: true });
    if (eng.particles.some((pt) => pt.kind === 'debris' && pt.sparkKind === 'pin')) {
      sawPin = true;
      break;
    }
  }
  assert.ok(sawPin, 'Grenade pullout at THROW frame 15 must emit pin debris spark');
  me.bodyAnimId = ANIM_ID.STAND;
  me.bodyAnimFrame = 1;
  me.grenadeCanThrow = true;

  // 3. M2 spawns bullet at breech (gun.x + 4, gun.y - 24) and emits lilsmoke muzzle spark
  const gun = eng.stationaryGuns[0];
  gun.operatorId = me.id;
  gun.fireTimer = 0;
  gun.heat = 0;
  me.mountedGunId = gun.id;
  me.x = gun.x;
  me.y = gun.y;
  me.legsAnimId = ANIM_ID.STAND;
  me.aimAngle = 0;
  eng.bullets = [];
  eng.particles = [];
  const m2Def = getWeaponDef('m2', false);
  eng.ticks = m2Def.fireInterval - 1; // step() increments ticks to fireInterval
  eng.step({ ...makeEmptyInput(), twinAimActive: true, twinAimX: 1, twinAimY: 0, fire: true, fireJustPressed: true });
  const m2Bul = eng.bullets.find((b) => b.style === 'm2');
  assert.ok(m2Bul, 'Mounted M2 must fire bullet');
  assert.equal(m2Bul!.startX, gun.skeleton!.pos[4].x + 4, 'M2 bullet startX must be StatSkeleton Pos[4].x + 4 per Things.pas:2265');
  assert.equal(m2Bul!.startY, gun.skeleton!.pos[4].y - 10, 'M2 bullet startY must be StatSkeleton Pos[4].y - 10 per Things.pas:2266');
  assert.ok(
    eng.particles.some((pt) => pt.kind === 'smoke' && pt.sparkKind === 'lilsmoke'),
    'M2 shot must emit lilsmoke muzzle spark'
  );
  gun.operatorId = null;
  me.mountedGunId = null;

  // 4. Pickup eligibility pre-filtering: ineligible full-HP player closer than eligible wounded player must not block pickup
  eng.bullets = [];
  me.x = 600;
  me.y = 496;
  me.vx = 0;
  me.vy = 0;
  me.skeleton = createGostekSkeleton(me.x, me.y, 1);
  me.health = me.maxHealth;
  bot.x = 610;
  bot.y = 496;
  bot.vx = 0;
  bot.vy = 0;
  bot.skeleton = createGostekSkeleton(bot.x, bot.y, 1);
  bot.health = 50;
  bot.alive = true;
  eng.pickups = [
    {
      id: 9001,
      kind: 'medkit',
      x: 602,
      y: 492,
      spawnX: 602,
      spawnY: 492,
      active: true,
      respawnTimer: 0,
      bobOffset: 0,
    },
  ];
  eng.step(makeEmptyInput());
  assert.equal(bot.health, bot.maxHealth, 'Wounded player must collect medkit even if full-HP player is closer');

  // 5. Bonus kit expires when timeOut hits 0; bow respawns when timeOut hits 0
  eng.pickups = [
    {
      id: 9002,
      kind: 'vest',
      x: 200,
      y: 492,
      spawnX: 200,
      spawnY: 492,
      active: true,
      respawnTimer: 0,
      timeOut: 1,
      bobOffset: 0,
    },
    {
      id: 9003,
      kind: 'bow',
      x: 240,
      y: 492,
      spawnX: 720,
      spawnY: 460,
      active: true,
      respawnTimer: 0,
      timeOut: 1,
      bobOffset: 0,
    },
  ];
  me.x = 400;
  me.y = 496;
  me.skeleton = createGostekSkeleton(me.x, me.y, 1);
  bot.x = 400;
  bot.y = 496;
  bot.skeleton = createGostekSkeleton(bot.x, bot.y, 1);
  eng.step(makeEmptyInput());
  assert.equal(eng.pickups.some((p) => p.id === 9002), false, 'Bonus kit must expire when timeOut reaches 0');
  const respawnedBow = eng.pickups.find((p) => p.id === 9003);
  assert.ok(respawnedBow, 'Bow must respawn instead of disappearing when timeOut reaches 0');
  assert.equal(respawnedBow!.spawnX, 720, 'Respawned bow spawnX must return to Rambo flagSpawn.x');
  assert.ok(Math.abs(respawnedBow!.x - 720) < 5, 'Respawned bow must be centered near Rambo flagSpawn.x');
  assert.equal(respawnedBow!.timeOut, FLAG_TIMEOUT, 'Respawned bow must reset timeOut to FLAG_TIMEOUT');

  // 6. Bot AI 651px sight distance limit and deadKill deadTime < 180 window
  bot.alive = true;
  bot.health = bot.maxHealth;
  bot.primary = eng.makeSlot('ak74');
  bot.activeSlot = 'primary';
  bot.x = 100;
  bot.y = 496;
  bot.skeleton = createGostekSkeleton(bot.x, bot.y, 1);
  me.alive = true;
  me.x = 800; // 700px > 651px
  me.y = 496;
  me.skeleton = createGostekSkeleton(me.x, me.y, 1);
  const farCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(farCtrl.fire, false, 'Bot must not spot targets beyond 651px OpenSoldat AI sight radius');

  me.x = 300; // 200px <= 651px
  me.skeleton = createGostekSkeleton(me.x, me.y, 1);
  me.alive = false;
  me.respawnTimer = 240;
  me.deadTime = 200; // >= 180
  const oldCorpseCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(oldCorpseCtrl.fire, false, 'deadKill bot must stop shooting corpse once deadTime >= 180');

  me.deadTime = 60; // < 180
  const freshCorpseCtrl = (eng as unknown as { computeBotInput: (p: typeof bot) => InputState }).computeBotInput(bot);
  assert.equal(freshCorpseCtrl.fire, true, 'deadKill bot shoots corpse while deadTime < 180');

  setLoadedBotsForTest([]);
  clearCustomMaps();
});

test('OpenSoldat parity: fireWeapon muzzle formula, wall collision shift, and M2 spawn/smoke match upstream source', () => {
  clearCustomMaps();
  const arena: MapDef = {
    ...makeFlatTestMap('muzzle_alignment_test'),
    stationaryGuns: [{ x: 600, y: 496 }],
  };
  registerCustomMap(arena);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'muzzle_alignment_test', mode: 'dm', botCount: 0, stationaryGunsEnabled: true },
    () => {}
  );
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  me.invulnTimer = 0;

  // 1. Exact Sprites.pas:687-743: Pos[15]/Pos[19] direction derives from animated Pos[15]/Pos[19] -> MouseAim
  const sk = createGostekSkeleton(500, 400, 1);
  updateGostekJoints(
    sk,
    500,
    400,
    0,
    0,
    1,
    600,
    400,
    { id: ANIM_ID.STAND, currFrame: 1, count: 0 },
    { id: ANIM_ID.CHANGE, currFrame: 1, count: 0 },
    0
  );
  const basePos15X = sk.pos[15].x;
  const basePos15Y = sk.pos[15].y;
  const basePos16X = sk.pos[16].x;
  const basePos16Y = sk.pos[16].y;
  const mouseX = basePos15X + 100;
  const mouseY = basePos15Y + 50;
  const len = Math.hypot(basePos15X - mouseX, basePos15Y - mouseY);
  const expX = basePos16X + ((basePos15X - mouseX) / len) * -7;
  const expY = basePos16Y + ((basePos15Y - mouseY) / len) * -7;
  updateGostekJoints(
    sk,
    500,
    400,
    0,
    0,
    1,
    mouseX,
    mouseY,
    { id: ANIM_ID.STAND, currFrame: 1, count: 0 },
    { id: ANIM_ID.STAND, currFrame: 1, count: 0 },
    0
  );
  assert.ok(Math.abs(sk.pos[15].x - expX) < 1e-4, `pos[15].x must follow Sprites.pas:691-698`);
  assert.ok(Math.abs(sk.pos[15].y - expY) < 1e-4, `pos[15].y must follow Sprites.pas:691-698`);

  // 2. Exact Sprites.pas:4057-4058: a := Skeleton.Pos[15] - (b * 4) - (0, 2)
  for (const [ax, ay] of [
    [1, 0],
    [-1, 0],
    [0.7, -0.7],
  ] as const) {
    const al = Math.hypot(ax, ay);
    const ux = ax / al;
    const uy = ay / al;
    me.x = 500;
    me.y = 496;
    me.vx = 0;
    me.vy = 0;
    me.primary = eng.makeSlot('ak74');
    me.activeSlot = 'primary';
    me.primary.fireTimer = 0;
    eng.bullets = [];
    for (let i = 0; i < 4; i++) {
      eng.step({ ...makeEmptyInput(), twinAimActive: true, twinAimX: ax, twinAimY: ay });
    }
    const pos15BeforeFire = { x: me.skeleton!.pos[15].x, y: me.skeleton!.pos[15].y };
    eng.step({ ...makeEmptyInput(), twinAimActive: true, twinAimX: ax, twinAimY: ay, fire: true, fireJustPressed: true });
    const b = eng.bullets[0];
    assert.ok(b, `Expected bullet for aim (${ax},${ay})`);
    const expectedX = pos15BeforeFire.x - ux * 4;
    const expectedY = pos15BeforeFire.y - uy * 4 - 2;
    assert.ok(
      Math.hypot(b.startX - expectedX, b.startY - expectedY) < 1.5,
      `Bullet start (${b.startX.toFixed(1)},${b.startY.toFixed(1)}) must match Sprites.pas:4057-4058 (${expectedX.toFixed(1)},${expectedY.toFixed(1)})`
    );
  }

  // 3. Exact Things.pas:2265-2274: M2 bullet spawns at (StatSkeleton.Pos[4].x + 4, StatSkeleton.Pos[4].y - 10) and smoke at (Pos + Norm) with vel Norm * 0.1
  const gun = eng.stationaryGuns[0];
  gun.operatorId = me.id;
  gun.fireTimer = 0;
  gun.heat = 0;
  me.mountedGunId = gun.id;
  me.x = gun.x;
  me.y = gun.y;
  me.legsAnimId = ANIM_ID.STAND;
  eng.bullets = [];
  eng.particles = [];
  const m2Def = getWeaponDef('m2', false);
  eng.ticks = m2Def.fireInterval - 1;
  eng.step({ ...makeEmptyInput(), twinAimActive: true, twinAimX: -1, twinAimY: 0, fire: true, fireJustPressed: true });
  const m2Left = eng.bullets.find((b) => b.style === 'm2');
  assert.ok(m2Left, 'Mounted M2 aiming left must fire bullet');
  assert.equal(m2Left!.startX, gun.skeleton!.pos[4].x + 4, 'M2 bullet startX must be StatSkeleton Pos[4].x + 4 per Things.pas:2265');
  assert.equal(m2Left!.startY, gun.skeleton!.pos[4].y - 10, 'M2 bullet startY must be StatSkeleton Pos[4].y - 10 per Things.pas:2266');
  const smoke = eng.particles.find((pt) => pt.kind === 'smoke' && pt.sparkKind === 'lilsmoke');
  assert.ok(smoke, 'M2 shot must emit lilsmoke spark');
  const bvx0 = m2Left!.vx / 0.99;
  assert.ok(Math.abs(smoke!.vx - bvx0 * 0.1 * 0.998) < 0.01, 'M2 smoke vx must start at Norm * 0.1 with SparkParts EDamping 0.998 per Things.pas:2273 & Anims.pas:403');
  assert.ok(
    Math.abs(smoke!.x - (m2Left!.startX + bvx0 + bvx0 * 0.1)) < 0.01,
    'M2 smoke x must spawn at Pos + Norm and step with Parts.pas Euler order (Pos += Vel before EDamping)'
  );

  clearCustomMaps();
});

test('OpenSoldat parity: moving aim aligns with post-step render camera and twin-stick gun skeleton', () => {
  clearCustomMaps();
  const arena: MapDef = {
    ...makeFlatTestMap('moving_aim_parity_test'),
    jetFuel: 200,
  };
  registerCustomMap(arena);

  const wrapDeg = (rad: number) => {
    let deg = (rad * 180) / Math.PI;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    return deg;
  };

  // 1. Desktop mouse aim while running at full speed and jetting: aimAngle must track post-step camera worldCursor from pos[15]
  for (const scenario of [
    { name: 'running right', jet: false, mouseX: 640 + 80, mouseY: 360 - 40 },
    { name: 'jetting up-right', jet: true, mouseX: 640 + 140, mouseY: 360 - 90 },
  ]) {
    const eng = new SoldatEngine(
      { ...DEFAULT_CONFIG, mapId: 'moving_aim_parity_test', mode: 'dm', botCount: 0, realistic: false },
      () => {}
    );
    eng.touchMode = false;
    eng.viewport = { width: 1280, height: 720 };
    eng.startMatch();
    const me = eng.getMyPlayer()!;
    me.x = 500;
    me.y = 496;
    me.vx = 0;
    me.vy = 0;
    me.jetFuel = 200;
    me.invulnTimer = 0;
    me.primary = eng.makeSlot('ak74');
    me.activeSlot = 'primary';
    eng.camera.x = me.x;
    eng.camera.y = me.y;

    const inp: InputState = {
      ...makeEmptyInput(),
      right: true,
      jet: scenario.jet,
      mouseX: scenario.mouseX,
      mouseY: scenario.mouseY,
    };
    for (let t = 0; t < 30; t++) {
      eng.step(inp);
    }

    const p15 = me.skeleton!.pos[15];
    const worldCursorX = eng.camera.x + (inp.mouseX - 1280 / 2) / eng.camera.zoom;
    const worldCursorY = eng.camera.y + (inp.mouseY - 720 / 2) / eng.camera.zoom;
    const expectedAim = Math.atan2(worldCursorY - p15.y, worldCursorX - p15.x);
    const errDeg = Math.abs(wrapDeg(me.aimAngle - expectedAim));
    assert.ok(errDeg < 0.05, `${scenario.name}: aimAngle drifted from post-step cursor by ${errDeg.toFixed(4)} deg`);

    // Bullet spawn must track current-tick pos[15] (not stale pre-move position)
    me.primary.fireTimer = 0;
    eng.bullets = [];
    eng.step({ ...inp, fire: true, fireJustPressed: true });
    const b = eng.bullets[0];
    assert.ok(b, `${scenario.name}: expected bullet on fire`);
    const postFireP15 = me.skeleton!.pos[15];
    const expectedStartX = postFireP15.x - Math.cos(me.aimAngle) * 4;
    const expectedStartY = postFireP15.y - Math.sin(me.aimAngle) * 4 - 2;
    assert.ok(
      Math.hypot(b.startX - expectedStartX, b.startY - expectedStartY) < 1.0,
      `${scenario.name}: bullet start (${b.startX.toFixed(2)},${b.startY.toFixed(2)}) drifted from pos[15]-4*aim (${expectedStartX.toFixed(2)},${expectedStartY.toFixed(2)})`
    );
  }

  // 2. Twin-stick aim while running & jetting: gun skeleton direction (pos[16] -> pos[15]) must match aimAngle
  for (const scenario of [
    { name: 'twin run aim up', jet: false, tx: 0.2, ty: -0.98 },
    { name: 'twin jet aim diag', jet: true, tx: 0.707, ty: -0.707 },
  ]) {
    const eng = new SoldatEngine(
      { ...DEFAULT_CONFIG, mapId: 'moving_aim_parity_test', mode: 'dm', botCount: 0, realistic: false },
      () => {}
    );
    eng.touchMode = true;
    eng.viewport = { width: 1280, height: 720 };
    eng.startMatch();
    const me = eng.getMyPlayer()!;
    me.x = 500;
    me.y = 496;
    me.vx = 0;
    me.vy = 0;
    me.jetFuel = 200;
    me.invulnTimer = 0;
    me.primary = eng.makeSlot('ak74');
    me.activeSlot = 'primary';

    const inp: InputState = {
      ...makeEmptyInput(),
      right: true,
      jet: scenario.jet,
      twinAimActive: true,
      twinAimX: scenario.tx,
      twinAimY: scenario.ty,
    };
    for (let t = 0; t < 30; t++) {
      eng.step(inp);
    }
    const p15 = me.skeleton!.pos[15];
    const p16 = me.skeleton!.pos[16];
    const gunAng = Math.atan2(p15.y - p16.y, p15.x - p16.x);
    const gunErrDeg = Math.abs(wrapDeg(me.aimAngle - gunAng));
    assert.ok(gunErrDeg < 0.1, `${scenario.name}: gun barrel diverged from aimAngle by ${gunErrDeg.toFixed(4)} deg`);
  }

  clearCustomMaps();
});

test('OpenSoldat parity: drawBullet hides first 3 ticks, draws nothing without .smod sprite, and draws from Pos+Vel with sprite', () => {
  const ops: Array<{ op: string; x?: number; y?: number; w?: number; h?: number }> = [];
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    ellipse() {},
    fillRect() {},
    translate(x: number, y: number) {
      ops.push({ op: 'translate', x, y });
    },
    rotate() {},
    moveTo(x: number, y: number) {
      ops.push({ op: 'moveTo', x, y });
    },
    lineTo(x: number, y: number) {
      ops.push({ op: 'lineTo', x, y });
    },
    drawImage(_img: unknown, _x: number, _y: number, w?: number, h?: number) {
      ops.push({ op: 'drawImage', w, h });
    },
    globalAlpha: 1,
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;

  const baseBullet: SoldatEngine['bullets'][number] = {
    id: 1,
    ownerId: 1,
    ownerTeam: 0,
    weaponId: 'ak74',
    style: 'plain',
    x: 120,
    y: 200,
    px: 100,
    py: 200,
    startX: 100,
    startY: 200,
    hitSpotX: 100,
    hitSpotY: 200,
    degradeCount: 0,
    vx: 24,
    vy: 0,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0,
    bink: 0,
    baseSpeed: 24,
    drag: 0.99,
    timeout: BULLET_TIMEOUT,
    maxTimeout: BULLET_TIMEOUT,
    bounces: 0,
    trail: [{ x: 100, y: 200 }],
  };

  // Without any .smod sprite loaded, NO fallback lines/shapes may be drawn
  clearWeaponSpritesForTest();
  ops.length = 0;
  drawBullet(mockCtx, { ...baseBullet, x: 172, y: 200, vx: 24, vy: 0, timeout: BULLET_TIMEOUT - 3 }, 10);
  assert.equal(ops.length, 0, 'plain bullet must draw nothing when no .smod bullet sprite is loaded');

  // Register mock .smod bullet sprite (ak74-bullet: 24x4)
  const prevHtmlImg = (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
  if (typeof prevHtmlImg === 'undefined') {
    (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = class {};
  }
  const mockSprite = { width: 24, height: 4 } as unknown as HTMLCanvasElement;
  setWeaponSpriteForTest('ak74-bullet', mockSprite);
  try {
    // Ticks 0, 1, 2 (timeout >= BULLET_TIMEOUT - 2) must not render while bullet is still inside chest/barrel
    for (const timeout of [BULLET_TIMEOUT, BULLET_TIMEOUT - 1, BULLET_TIMEOUT - 2]) {
      ops.length = 0;
      drawBullet(mockCtx, { ...baseBullet, timeout }, 10);
      assert.equal(ops.length, 0, `plain bullet at timeout=${timeout} must not render inside barrel`);
    }

    // M2 must also skip timeout >= M2BULLET_TIMEOUT - 2
    ops.length = 0;
    drawBullet(mockCtx, { ...baseBullet, style: 'm2', weaponId: 'm2', timeout: M2BULLET_TIMEOUT - 2 }, 10);
    assert.equal(ops.length, 0, 'M2 bullet at timeout=M2BULLET_TIMEOUT-2 must not render');

    // Tick 3 (timeout = BULLET_TIMEOUT - 3): draws head at (b.x + b.vx, b.y + b.vy) without spawn-clamping
    ops.length = 0;
    drawBullet(mockCtx, { ...baseBullet, x: 172, y: 200, vx: 24, vy: 0, startX: 100, startY: 200, timeout: BULLET_TIMEOUT - 3 }, 10);
    const tOp = ops.find((o) => o.op === 'translate');
    const dOp = ops.find((o) => o.op === 'drawImage');
    assert.ok(tOp && dOp, 'Expected sprite draw for plain bullet at tick 3');
    assert.equal(tOp!.x, 196, 'Head x must be b.x + b.vx (Bullets.pas:819)');
    assert.ok(
      Math.abs(dOp!.w! - 24 * (24 / BULLETTRAIL)) < 1e-6,
      `Sprite width must scale by velLen/BULLETTRAIL (got ${dOp!.w})`
    );
    assert.equal(ops.filter((o) => o.op === 'moveTo' || o.op === 'lineTo').length, 0, 'No vector fallback lines');

    // Tick 8 (timeout = BULLET_TIMEOUT - 8): draws both head sprite at Pos+Vel and trail sprite anchored at BulletPos (300)
    ops.length = 0;
    drawBullet(
      mockCtx,
      {
        ...baseBullet,
        x: 300,
        y: 200,
        px: 276,
        py: 200,
        vx: 24,
        vy: 0,
        pvx: 24,
        pvy: 0,
        startX: 100,
        startY: 200,
        timeout: BULLET_TIMEOUT - 8,
        prevTimeout: BULLET_TIMEOUT - 7,
        trail: [{ x: 100, y: 200 }, { x: 124, y: 200 }, { x: 300, y: 200 }],
      },
      18
    );
    const translates = ops.filter((o) => o.op === 'translate');
    const draws = ops.filter((o) => o.op === 'drawImage');
    assert.equal(draws.length, 2, 'Expected head + trail sprite draws at tick 8');
    assert.equal(translates[0].x, 324, 'Head sprite must translate to BulletPos + BulletVel (324)');
    assert.equal(translates[1].x, 300, 'Trail sprite must anchor at BulletPos x=300');

    // FramePercent sub-tick interpolation: at prevTimeout=418, timeout=417 with alpha=0.5, head draws at 160+24=184
    ops.length = 0;
    drawBullet(
      mockCtx,
      {
        ...baseBullet,
        x: 172,
        y: 200,
        px: 148,
        py: 200,
        vx: 24,
        vy: 0,
        pvx: 24,
        pvy: 0,
        timeout: BULLET_TIMEOUT - 3,
        prevTimeout: BULLET_TIMEOUT - 2,
      },
      12,
      0.5
    );
    const interpT = ops.find((o) => o.op === 'translate');
    assert.ok(interpT, 'Expected interpolated plain bullet render at timeoutReal=417.5');
    assert.equal(interpT!.x, 184, 'Interpolated bullet head at alpha=0.5 must be midway (160 + 24 = 184)');
  } finally {
    clearWeaponSpritesForTest();
    if (typeof prevHtmlImg === 'undefined') {
      delete (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
    }
  }
});

test('soldatt.7z data formats: .po objects, .poa scientific notation, .bot & weapons.ini aliases work properly', () => {
  assert.equal(classifyAssetPathForTest('objects/gostek.po'), 'po');
  assert.equal(classifyAssetPathForTest('objects/flag.po'), 'po');
  assert.equal(normalizeAssetRelPathForTest('my_smod/objects/kit.po'), 'objects/kit.po');

  const flagText = [
    'P1', '0', '0', '-3',
    'P2', '0', '0', '3',
    'P3', '3', '0', '3',
    'P4', '3', '0', '0',
    'CONSTRAINTS',
    'P1', 'P2', 'P2', 'P3', 'P3', 'P4', 'P4', 'P1',
    'ENDFILE',
  ].join('\r\n');
  const flagPo = parsePoFile(flagText, 'objects/flag.po');
  assert.ok(flagPo, 'flag.po should parse');
  assert.equal(flagPo!.name, 'flag');
  assert.equal(flagPo!.pointCount, 4);
  assert.equal(flagPo!.constraints.length, 4);
  const scaled = scalePoPoints(flagPo!, 4);
  assert.equal(scaled[1]!.y, 12);
  assert.equal(scaled[2]!.y, -12);
  assert.equal(scaled[3]!.x, -10);

  // Verify physics skeletons pick up custom loaded .po geometry
  const customKit = parsePoFile(
    ['P1', '0', '0', '0', 'P2', '6', '0', '0', 'P3', '6', '0', '5', 'P4', '0', '0', '5', 'CONSTRAINTS', 'P1', 'P2', 'P2', 'P3', 'P3', 'P4', 'P4', 'P1', 'ENDFILE'].join('\n'),
    'kit.po'
  )!;
  setPoObjectForTest(customKit);
  try {
    const sk = createBoxSkeleton(100, 200, 'medkit');
    assert.ok(Math.abs(sk.pos[2].x - (100 + (-6 * 2.15) / 1.2)) < 1e-6, 'createBoxSkeleton should use loaded kit.po');
    assert.equal(sk.constraints.length, 4, 'createBoxSkeleton should use loaded kit.po constraints');
  } finally {
    clearPoObjectsForTest();
    registerTestGostekFixtures();
  }

  // .poa with UTF-8 BOM, scientific notation, and comma decimal
  const poa = parsePoaFile('\uFEFF1\r\n1,5129\r\n2.1984E-11\r\n-0.0184\r\nENDFILE\r\n', 'anims/stoi.poa');
  assert.ok(poa, 'stoi.poa should parse with BOM and comma decimal');
  assert.equal(poa!.name, 'stoi');
  assert.equal(poa!.speed, 3);
  assert.equal(poa!.loop, true);
  assert.ok(Math.abs(poa!.frames[0][0].x - (-3 * 1.5129) / 1.1) < 1e-5);

  // weapons.ini matches exact Gun.IniName [Barret M82A1] only (SharedConfig.pas:277, Weapons.pas:311)
  const w1 = parseWeaponsIni('[Info]\nName=Test\nVersion=1.0\n[Barret M82A1]\nDamage=5.5\nAmmo=12\n');
  const w2 = parseWeaponsIni('[Info]\nName=Test\nVersion=1.0\n[Barrett M82A1]\nDamage=6.0\nAmmo=10\n');
  assert.equal(w1.barrett?.hitMultiply, 5.5);
  assert.equal(w1.barrett?.ammo, 12);
  assert.equal(w2.barrett, undefined);

  // .bot accepts SharedConfig.pas keys with exact WeaponNameToNum Guns[i].Name values
  const bot1 = parseBotFile(makeBotIni({ name: 'Sniper', favWeapon: 'Barrett M82A1', secWeapon: '0' }), 'Sniper.bot');
  const bot2 = parseBotFile(makeBotIni({ name: 'Test', favWeapon: 'LAW', chatSeeEnemy: 'Hey' }), 'Test.bot');
  assert.equal(bot1.favPrimary, 'barrett');
  assert.equal(bot2.favPrimary, 'law');
  assert.equal(bot2.chatSeeEnemy, 'Hey');
  assert.throws(() => parseBotFile(makeBotIni({ name: 'Legacy', favWeapon: 'M72 LAW' }), 'Legacy.bot'), /Unknown Favourite_Weapon/);
});

test('end-to-end .smod ZIP import: path boundaries, custom-interfaces, mod.ini UI scale, mapslist filename order, ANSI decode, byte dedup, and error handling', async () => {
  // 1. Path boundary matching must not false-match prefixed directories
  assert.equal(classifyAssetPathForTest('my_weapons-gfx/ak74.tga'), null);
  assert.equal(classifyAssetPathForTest('old_gostek-gfx/klata.tga'), null);
  assert.equal(classifyAssetPathForTest('__MACOSX/gostek-gfx/klata.tga'), null);
  assert.equal(normalizeAssetRelPathForTest('soldat-objects/textures/rock.tga'), 'textures/rock.tga');
  assert.equal(normalizeAssetRelPathForTest('ModRoot\\GOSTEK-GFX\\TEAM2\\KLATA.TGA'), 'gostek-gfx/team2/klata.tga');

  // 2. Legacy Windows-1252 decoding fallback (0xF6 = 'ö', 0xDC = 'Ü')
  const win1252Bytes = new Uint8Array([0x4e, 0x61, 0x6d, 0x65, 0x3d, 0x4a, 0xf6, 0x72, 0x67, 0xdc]);
  assert.equal(decodeIniText(win1252Bytes.buffer), 'Name=JörgÜ');

  // Helper: minimal valid uncompressed 32-bit 2x2 TGA
  const makeTga = (r: number, g: number, b: number, a = 255): Uint8Array => {
    const out = new Uint8Array(18 + 4 * 4);
    out[2] = 2; // uncompressed true-color
    out[12] = 2; // width = 2
    out[14] = 2; // height = 2
    out[16] = 32; // bpp = 32
    out[17] = 0x20; // top-left origin
    for (let i = 0; i < 4; i++) {
      const o = 18 + i * 4;
      out[o] = b;
      out[o + 1] = g;
      out[o + 2] = r;
      out[o + 3] = a;
    }
    return out;
  };

  // Helper: minimal valid .pms binary with custom header name (can differ from filename)
  const makePms = (headerName: string): Uint8Array => {
    const buf = new ArrayBuffer(2048);
    const dv = new DataView(buf);
    const bytes = new Uint8Array(buf);
    let pos = 0;
    dv.setInt32(pos, 11, true); pos += 4; // version
    const writeShortStr = (s: string, cap: number) => {
      bytes[pos] = Math.min(s.length, cap);
      for (let i = 0; i < bytes[pos]; i++) bytes[pos + 1 + i] = s.charCodeAt(i);
      pos += 1 + cap;
    };
    writeShortStr(headerName, 38);
    writeShortStr('rock.tga', 24);
    pos += 4 + 4; // bgColorTop, bgColorBottom
    pos += 4 + 1 + 1; // jet, grenades, medikits
    pos += 1 + 1 + 4; // weather, steps, randId
    dv.setInt32(pos, 1, true); pos += 4; // polyCount = 1
    // 1 TMapPolygon = 3*28 + 3*12 + 1 = 121 bytes
    const polyStart = pos;
    const verts: Array<[number, number]> = [[0, 0], [100, 0], [50, 50]];
    for (const [vx, vy] of verts) {
      dv.setFloat32(pos, vx, true); pos += 4; // x
      dv.setFloat32(pos, vy, true); pos += 4; // y
      dv.setFloat32(pos, 1, true); pos += 4;  // z
      dv.setFloat32(pos, 1, true); pos += 4;  // rhw
      dv.setUint32(pos, 0xffffffff, true); pos += 4; // color BGRA
      dv.setFloat32(pos, 0, true); pos += 4;  // tu
      dv.setFloat32(pos, 0, true); pos += 4;  // tv
    }
    pos = polyStart + 84 + 36; // skip 3 perpendicular normals (36 bytes)
    bytes[pos++] = 0; // polyType = normal
    dv.setInt32(pos, 0, true); pos += 4; // sectorDivision
    dv.setInt32(pos, 0, true); pos += 4; // numSectors
    dv.setInt32(pos, 0, true); pos += 4; // sceneryCount
    dv.setInt32(pos, 0, true); pos += 4; // sceneryDefCount
    dv.setInt32(pos, 0, true); pos += 4; // colliderCount
    dv.setInt32(pos, 0, true); pos += 4; // spawnCount
    dv.setInt32(pos, 0, true); pos += 4; // waypointCount
    return bytes.slice(0, pos);
  };

  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevImageData = (globalThis as { ImageData?: unknown }).ImageData;
  const prevIdb = (globalThis as { indexedDB?: unknown }).indexedDB;
  const prevUrl = (globalThis as { URL?: unknown }).URL;
  const prevHtmlImg = (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;

  class MockCanvas {
    width = 0;
    height = 0;
    pixels: Uint8ClampedArray | null = null;
    getContext() {
      return {
        putImageData: (imgData: { data: Uint8ClampedArray }) => {
          this.pixels = new Uint8ClampedArray(imgData.data);
        },
      };
    }
  }
  class MockImageData {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    constructor(data: Uint8ClampedArray, width: number, height: number) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  }

  (globalThis as { document?: unknown }).document = { createElement: () => new MockCanvas() };
  (globalThis as { ImageData?: unknown }).ImageData = MockImageData;
  (globalThis as { indexedDB?: unknown }).indexedDB = undefined;
  (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = class {};
  if (!prevUrl) {
    (globalThis as { URL?: unknown }).URL = { revokeObjectURL: () => {} };
  }

  try {
    await clearAssetPack();

    // 3. Corrupt .smod must throw a clear Turkish error instead of silently returning 0
    const badFile = {
      name: 'broken.smod',
      arrayBuffer: async () => new TextEncoder().encode('not-a-zip-archive').buffer,
    } as unknown as File;
    await assert.rejects(() => importGameFiles([badFile]), /could not be read/);

    // 4. 7-Zip disguised as .smod must throw the 7-Zip Turkish error
    const sevenZFile = {
      name: 'soldatt.smod',
      arrayBuffer: async () => new Uint8Array([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0x00, 0x04]).buffer,
    } as unknown as File;
    await assert.rejects(() => importGameFiles([sevenZFile]), /7-Zip/);

    // 5. Build a real .smod ZIP with all OpenSoldat folders & mixed casing
    const zip = new JSZip();
    // Put custom-interfaces BEFORE default interface-gfx to verify priority sorting!
    zip.file('custom-interfaces/MyUI/interface-gfx/guns/1.tga', makeTga(250, 10, 10));
    zip.file('custom-interfaces/MyUI/cursor.tga', makeTga(20, 250, 20));
    zip.file('custom-interfaces/MyUI/mod.ini', '[SCALE]\nguns/1=2\ncursor=3\n');
    zip.file('interface-gfx/guns/1.tga', makeTga(10, 10, 250));
    zip.file('interface-gfx/cursor.tga', makeTga(10, 10, 250));
    zip.file('interface-gfx/health.tga', makeTga(255, 0, 0));

    zip.file('maps/ctf_Ash.pms', makePms('Ash Title'));
    zip.file('maps/dm_Arena.pms', makePms('Arena Title'));
    zip.file('maps/corrupt.pms', new Uint8Array([1, 2, 3, 4]));
    zip.file('configs/mapslist.txt', '// comment\r\ndm_Arena.pms\r\nctf_Ash\r\n');
    zip.file('configs/weapons.ini', '[Info]\nName=TestMod\nVersion=1.0\n[AK-74]\nDamage=3.25 # dmg\nAmmo=42 // rounds\n');
    zip.file('configs/weapons_realistic.ini', '[Info]\nName=TestReal\nVersion=1.0\n[Barret M82A1]\nDamage=9.5\nAmmo=7 ; mag\n');
    zip.file('configs/bots/Jorg.bot', new Uint8Array([
      ...new TextEncoder().encode('[BOT]\nName='),
      0x4a, 0xf6, 0x72, 0x67,
      ...new TextEncoder().encode(
        '\nColor1=$001020FF\nColor2=$00304050\nSkin_Color=$00E6B478\nHair_Color=$00112233\nHair=0\nHeadgear=1\nChain=0\nFavourite_Weapon=LAW\nSecondary_Weapon=0\nAccuracy=20\nShoot_Dead=0\nGrenade_Frequency=20\nOnStartUse=0\nChat_Frequency=0\nCamping=0\n'
      ),
    ]));
    zip.file('anims/stand.poa', '1\n1.0\n2.0\n3.0\nENDFILE\n');
    zip.file('objects/gostek.po', 'P1\n0\n0\n0\nP2\n1\n0\n0\nENDFILE\n');
    zip.file('objects/empty.po', 'ENDFILE\n');
    zip.file('mod.ini', '[SCALE]\nweapons-gfx/ak74=2\n');
    zip.file('my_custom-interfaces/mod.ini', '[SCALE]\ncursor=9\n');
    zip.file('GOSTEK-GFX\\KLATA.TGA', makeTga(100, 120, 140));
    zip.file('gostek-gfx/team2/klata.tga', makeTga(200, 50, 50));
    zip.file('gostek-gfx/ranny/klata.tga', makeTga(180, 0, 0));
    zip.file('weapons-gfx/ak74.tga', makeTga(80, 80, 80));
    zip.file('weapons-gfx/ak74-clip-2.tga', makeTga(90, 90, 90));
    zip.file('sparks-gfx/explosion/explode1.tga', makeTga(255, 180, 0));
    zip.file('sparks-gfx/bigsmoke.tga', makeTga(0, 0, 0, 180));
    zip.file('sparks-gfx/rain.tga', makeTga(150, 180, 255));
    zip.file('objects-gfx/flag.tga', makeTga(255, 255, 255));
    zip.file('textures/objects/medkit.tga', makeTga(0, 255, 0));
    zip.file('textures/rock.tga', makeTga(90, 90, 100));
    zip.file('scenery-gfx/tree.tga', makeTga(20, 160, 20));
    zip.file('sfx/ak74-fire.wav', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0]));
    zip.file('my_weapons-gfx/fake.tga', makeTga(1, 2, 3));
    zip.file('__MACOSX/gostek-gfx/ignored.tga', makeTga(1, 2, 3));

    const zipBytes = await zip.generateAsync({ type: 'uint8array' });
    const smodFile = {
      name: 'test_pack.smod',
      arrayBuffer: async () => zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength),
    } as unknown as File;

    const res = await importGameFiles([smodFile]);
    assert.equal(res.imported, 29, 'All 29 valid OpenSoldat entries in .smod must be imported');
    assert.equal(res.skipped, 3, 'Corrupt .pms, empty .po, and unsupported non-metadata entry must be skipped');
    assert.ok(res.errors.some((e) => e.includes('corrupt.pms')), 'Failed .pms error must be reported in errors[]');
    assert.equal(res.firstMapId, 'pms_dm_arena_pms', 'firstMapId must follow mapslist.txt order');

    const sum = getAssetSummary();
    assert.equal(sum.maps.length, 2);
    assert.equal(sum.maps[0].id, 'pms_dm_arena_pms', 'summary.maps must follow mapslist.txt order');
    assert.equal(sum.textureCount, 1);
    assert.equal(sum.sceneryCount, 1);
    assert.equal(sum.weaponGfxCount, 2);
    assert.equal(sum.gostekGfxCount, 3);
    assert.equal(sum.soundCount, 1);
    assert.equal(sum.botCount, 1);
    assert.equal(sum.poaCount, 1);
    assert.equal(sum.poCount, 1);
    assert.equal(sum.hasWeaponsIni, true);
    assert.equal(sum.hasWeaponsRealisticIni, true);
    assert.equal(sum.hasModIni, true);

    // mapslist.txt must sort by filename stem even when PMS header name differs
    assert.equal(MAPS[0].id, 'pms_dm_arena_pms');
    assert.equal(MAPS[1].id, 'pms_ctf_ash_pms');

    // custom-interfaces/MyUI/interface-gfx/guns/1.tga must override default interface-gfx/guns/1.tga
    const gun1 = getInterfaceGunSprite('eagle') as unknown as MockCanvas;
    assert.ok(gun1?.pixels, 'guns/1 sprite must resolve');
    assert.equal(gun1.pixels![0], 250, 'custom-interfaces guns/1 (red=250) must override default (red=10)');
    assert.equal(getImageScale('custom-interfaces/myui/interface-gfx/guns/1.tga'), 2);
    assert.equal(getImageScale('custom-interfaces/myui/cursor.tga'), 3, 'my_custom-interfaces/mod.ini must not override UI scale');
    assert.equal(getImageScale('weapons-gfx/ak74.tga'), 2);
    assert.equal(getInterfaceSprite(['1']), null, 'custom-interfaces/guns/1 must not pollute top-level interface cache');
    assert.ok(getInterfaceSprite(['cursor']), 'top-level custom-interfaces/cursor must resolve');
    assert.ok(getInterfaceSprite(['health']), 'default interface-gfx/health must load');

    // 32-bit TGA with real alpha channel must keep its black-pixel alpha (not zeroed by black key)
    const bigSmoke = getSparkSprite('bigsmoke') as unknown as MockCanvas;
    assert.ok(bigSmoke?.pixels, 'sparks-gfx/bigsmoke.tga must load');
    assert.equal(bigSmoke.pixels![3], 180, '32-bit TGA with real alpha must preserve black pixel alpha');

    // Subdirectory sprites & left-facing clip '-2' fallback
    assert.ok(getGostekSprite(['klata'], { team2: true }));
    assert.ok(getGostekSprite(['klata'], { damaged: true }));
    assert.ok(getWeaponSpriteForFacing('ak74', 1));
    assert.ok(getWeaponClipSprite('ak74', -1), 'ak74-clip-2.tga must resolve for left facing');
    assert.ok(getSparkSprite('explosion/explode1'));
    assert.ok(getSparkSprite('rain'));
    assert.ok(getObjectsGfxSprite('flag'));
    assert.ok(getObjectSprite(['medkit']));
    assert.ok(getTextureImage('rock'));
    assert.ok(getTextureImage('textures\\rock.bmp'), 'path-prefixed backslash texture lookup must resolve');
    assert.ok(getSceneryImage('tree'));
    assert.ok(getSceneryImage('scenery-gfx\\tree.bmp'), 'path-prefixed backslash scenery lookup must resolve');
    assert.ok(getPoaAnimation('stand'));
    assert.ok(getPoObject('gostek'));

    // ANSI .bot & weapons.ini overrides
    assert.equal(getLoadedBots()[0].name, 'Jörg');
    assert.equal(getLoadedBots()[0].favPrimary, 'law');
    assert.equal(getWeaponDef('ak74', false).ammo, 42);
    assert.equal(getWeaponDef('barrett', true).ammo, 7);

    // Re-importing the exact same .smod must NOT double-count totalBytes
    const firstBytes = sum.totalBytes;
    assert.ok(firstBytes > 0);
    await importGameFiles([smodFile]);
    assert.equal(getAssetSummary().totalBytes, firstBytes, 'Re-importing identical .smod must not double-count bytes');
  } finally {
    await clearAssetPack();
    registerTestGostekFixtures();
    (globalThis as { document?: unknown }).document = prevDoc;
    (globalThis as { ImageData?: unknown }).ImageData = prevImageData;
    (globalThis as { indexedDB?: unknown }).indexedDB = prevIdb;
    (globalThis as { URL?: unknown }).URL = prevUrl;
    (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = prevHtmlImg;
  }
});

test('computeAimStickInput enforces inner 90% aim zone, outer 10% fire zone, and deadzone reset', () => {
  const knobMax = 32;
  assert.equal(AIM_FIRE_THRESHOLD, 0.9);

  // Deadzone resets aim and firing
  const dz = computeAimStickInput(1.5, 0, knobMax);
  assert.equal(dz.twinAimActive, false);
  assert.equal(dz.twinAimX, 0);
  assert.equal(dz.twinAimY, 0);
  assert.equal(dz.firing, false);

  // Inner 90% aims without firing
  const mid = computeAimStickInput(knobMax * 0.5, 0, knobMax);
  assert.equal(mid.twinAimActive, true);
  assert.equal(mid.firing, false);
  assert.ok(mid.twinAimX > 0.4 && mid.twinAimX < 0.6);

  const edgeAim = computeAimStickInput(knobMax * 0.89, 0, knobMax);
  assert.equal(edgeAim.twinAimActive, true);
  assert.equal(edgeAim.firing, false);

  // Outer 10% fires while aiming
  const fireThreshold = computeAimStickInput(knobMax * 0.9, 0, knobMax);
  assert.equal(fireThreshold.twinAimActive, true);
  assert.equal(fireThreshold.firing, true);

  const fireFull = computeAimStickInput(knobMax, 0, knobMax);
  assert.equal(fireFull.twinAimActive, true);
  assert.equal(fireFull.firing, true);
  assert.ok(Math.abs(fireFull.twinAimX - 1) < 1e-6);
});

test('joystick continuous fire works for eagle, spas12, ruger, m79, barrett, colt, and law without releasing fire', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('joystick_autofire_map');
  registerCustomMap(arena);
  const weaponsToCheck = ['eagle', 'spas12', 'ruger', 'm79', 'barrett', 'colt', 'law'] as const;

  for (const wId of weaponsToCheck) {
    const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'joystick_autofire_map', mode: 'dm', botCount: 0 }, () => {});
    eng.touchMode = true;
    eng.startMatch();
    const me = eng.getMyPlayer()!;
    me.invulnTimer = 0;
    me.primary = eng.makeSlot(wId);
    me.primary.ammo = getWeaponDef(wId, false).ammo;
    me.activeSlot = 'primary';
    me.onGround = true;
    if (wId === 'law') {
      me.crouching = true;
      me.crouchTicks = 20;
      me.legsAnimId = ANIM_ID.CROUCH;
      me.legsAnimFrame = 18;
      me.positionMode = 1;
    }

    const baseAmmo = me.primary.ammo;
    let firedCount = 0;
    const prevAmmo = { val: baseAmmo };
    const startBullets = eng.bullets.length;
    let sawReload = false;
    let firedAfterReload = false;
    const maxTicks = wId === 'barrett' ? 600 : wId === 'law' ? 420 : 320;

    for (let t = 0; t < maxTicks; t++) {
      const hadReloadBefore = me.primary.reloadTimer > 0;
      eng.step({
        ...makeEmptyInput(),
        down: wId === 'law',
        fire: true,
        twinAimActive: true,
        twinAimX: 1,
        twinAimY: 0,
      });
      if (me.primary.reloadTimer > 0) sawReload = true;
      if (me.primary.ammo < prevAmmo.val) {
        firedCount++;
        if (hadReloadBefore || (sawReload && firedCount >= 2)) firedAfterReload = true;
      }
      prevAmmo.val = me.primary.ammo;
    }

    assert.ok(
      firedCount >= 2 || (wId === 'law' && firedCount >= 1 && sawReload && firedAfterReload),
      `${wId}: expected continuous joystick fire (fired=${firedCount}, sawReload=${sawReload}, firedAfterReload=${firedAfterReload}, bullets=${eng.bullets.length - startBullets})`
    );
  }
  clearCustomMaps();
});

test('drawBullet renders M79 centered on (bx, by) aligned to velocity with flip when firing right', () => {
  const ops: Array<{ op: string; x?: number; y?: number; rad?: number; sx?: number; sy?: number }> = [];
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    ellipse() {},
    fillRect() {},
    translate(x: number, y: number) {
      ops.push({ op: 'translate', x, y });
    },
    rotate(rad: number) {
      ops.push({ op: 'rotate', rad });
    },
    scale(sx: number, sy: number) {
      ops.push({ op: 'scale', sx, sy });
    },
    moveTo(x: number, y: number) {
      ops.push({ op: 'moveTo', x, y });
    },
    lineTo(x: number, y: number) {
      ops.push({ op: 'lineTo', x, y });
    },
    drawImage() {
      ops.push({ op: 'drawImage' });
    },
    globalAlpha: 1,
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;

  const prevHtmlImg = (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement;
  if (typeof prevHtmlImg === 'undefined') {
    (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = class {};
  }
  clearWeaponSpritesForTest();
  setWeaponSpriteForTest('m79-bullet', { width: 12, height: 6 } as unknown as HTMLCanvasElement);
  setWeaponSpriteForTest('bullet', { width: 12, height: 2 } as unknown as HTMLCanvasElement);

  try {
    const m79Right: SoldatEngine['bullets'][number] = {
      id: 2,
      ownerId: 1,
      ownerTeam: 0,
      weaponId: 'm79',
      style: 'm79',
      x: 200,
      y: 150,
      px: 190,
      py: 148,
      startX: 100,
      startY: 140,
      hitSpotX: 100,
      hitSpotY: 140,
      degradeCount: 0,
      vx: 10,
      vy: 2,
      hitMultiply: 1,
      modHead: 1,
      modChest: 1,
      modLegs: 1,
      push: 0,
      bink: 0,
      baseSpeed: 10.2,
      drag: 0.99,
      timeout: BULLET_TIMEOUT - 10,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [{ x: 190, y: 148 }],
    };

    ops.length = 0;
    drawBullet(mockCtx, m79Right, 10);
    const expectedAng = Math.atan2(2, 10);
    const translates = ops.filter((o) => o.op === 'translate');
    const rotates = ops.filter((o) => o.op === 'rotate');
    const scales = ops.filter((o) => o.op === 'scale');
    assert.ok(translates.every((t) => t.x === 200 && t.y === 150), 'M79 sprite and trail must anchor cleanly at (200, 150)');
    assert.ok(
      rotates.some((r) => Math.abs((r.rad ?? 0) - (expectedAng + Math.PI)) < 1e-6),
      'M79 projectile must rotate along its velocity angle'
    );
    assert.ok(scales.some((s) => s.sx === 1 && s.sy === -1), 'M79 projectile firing right must flip vertically to stay upright');
  } finally {
    clearWeaponSpritesForTest();
    (globalThis as { HTMLImageElement?: unknown }).HTMLImageElement = prevHtmlImg;
  }
});

test('OpenSoldat offline menu settings wire skinColor, hairStyle, chainStyle, maxGrenades, respawnTimeSec, and sniperLine into SoldatEngine', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('offline_menu_cfg_map');
  registerCustomMap(arena);
  const eng = new SoldatEngine(
    {
      ...DEFAULT_CONFIG,
      mapId: 'offline_menu_cfg_map',
      mode: 'dm',
      botCount: 0,
      skinColor: '#8d5524',
      hairStyle: 2,
      chainStyle: 2,
      maxGrenades: 4,
      respawnTimeSec: 5,
      sniperLine: true,
      soundVolume: 65,
      botDifficulty: 50,
    },
    () => {}
  );
  eng.startMatch();
  const me = eng.getMyPlayer()!;
  assert.equal(me.skinColor, '#8d5524');
  assert.equal(me.hairStyle, 2);
  assert.equal(me.chainStyle, 2);
  assert.equal(me.maxGrenades, 4);
  assert.equal(me.grenades, 2);
  assert.equal(eng.svSniperLine, true);
  assert.equal(eng.uiSniperLine, true);

  // Verify respawnTimeSec overrides default 3s (180 ticks) when player dies
  (eng as unknown as {
    applyDamage: (
      v: typeof me,
      amt: number,
      att: number,
      w: 'colt',
      z: 'chest',
      hx: number,
      hy: number,
      br: boolean
    ) => void;
  }).applyDamage(me, 999, 0, 'colt', 'chest', me.x, me.y, false);
  assert.equal(me.respawnTimer, 5 * 60);

  clearCustomMaps();
});

test('OpenSoldat offline menu settings wire bonusFrequency, healthCooldownSec, infRedAward, and screenShake into SoldatEngine', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('offline_menu_extra_cfg_map');
  registerCustomMap(arena);

  // bonusFrequency & /sv_bonus_frequency sync
  const eng = new SoldatEngine(
    {
      ...DEFAULT_CONFIG,
      mapId: 'offline_menu_extra_cfg_map',
      mode: 'inf',
      botCount: 0,
      bonusFrequency: 5,
      healthCooldownSec: 5,
      infRedAward: 40,
      screenShake: false,
    },
    () => {}
  );
  eng.startMatch();
  const priv = eng as unknown as {
    svBonusFrequency: number;
    config: { bonusFrequency?: number; infRedAward?: number; screenShake?: boolean };
    healthCooldowns: Map<number, number>;
    pickups: Array<{ id: number; kind: string; x: number; y: number; spawnX: number; spawnY: number; respawnTimer: number; active: boolean }>;
    updatePickups: () => void;
    camera: { x: number; y: number };
    fireWeapon: (p: NonNullable<ReturnType<SoldatEngine['getMyPlayer']>>, def: unknown) => void;
  };
  assert.equal(priv.svBonusFrequency, 5);
  assert.equal(priv.config.infRedAward, 40);
  eng.sendChatOrCommand('/sv_bonus_frequency 0');
  assert.equal(priv.svBonusFrequency, 0);
  assert.equal(priv.config.bonusFrequency, 0);

  // healthCooldownSec applies custom ticks (5s = 300 ticks) on medkit pickup
  const me = eng.getMyPlayer()!;
  me.health = me.maxHealth - 40;
  priv.pickups.push({
    id: 999,
    kind: 'medkit',
    x: me.x,
    y: me.y,
    spawnX: me.x,
    spawnY: me.y,
    respawnTimer: 0,
    active: true,
  });
  priv.updatePickups();
  assert.equal(priv.healthCooldowns.get(me.id), 5 * 60);
  assert.equal(me.health, me.maxHealth);

  // Sprites.pas:4603 & Cvar.pas:862: own fire always shakes (when visible, non-chainsaw); enemy fire shakes only when cl_screenshake is true
  const prevRandom = Math.random;
  Math.random = () => 0.99;
  try {
    me.primary = eng.makeSlot('barrett');
    me.activeSlot = 'primary';
    priv.camera.x = me.x;
    priv.camera.y = me.y;
    priv.fireWeapon(me, getWeaponDef('barrett', false));
    assert.ok(priv.camera.x !== me.x || priv.camera.y !== me.y, 'Local player shot must always shake camera');

    const enemy = { ...me, id: me.id + 1, isBot: true, name: 'Shooter', x: me.x + 20, y: me.y };
    priv.camera.x = enemy.x;
    priv.camera.y = enemy.y;
    priv.fireWeapon(enemy, getWeaponDef('barrett', false));
    assert.equal(priv.camera.x, enemy.x, 'Other player shot must not shake camera when screenShake is false');
    assert.equal(priv.camera.y, enemy.y);

    priv.config.screenShake = true;
    priv.camera.x = enemy.x;
    priv.camera.y = enemy.y;
    priv.fireWeapon(enemy, getWeaponDef('barrett', false));
    assert.ok(priv.camera.x !== enemy.x || priv.camera.y !== enemy.y, 'Other player shot must shake camera when screenShake is true');
  } finally {
    Math.random = prevRandom;
  }

  clearCustomMaps();
});

test('OpenSoldat offline menu parity: mapRotation, disabledWeapons, bonus pickup gates, and survival INF infRedAward', () => {
  clearCustomMaps();
  const mapA = makeFlatTestMap('rot_map_a');
  const mapB = makeFlatTestMap('rot_map_b');
  const mapC = makeFlatTestMap('rot_map_c');
  registerCustomMap(mapA);
  registerCustomMap(mapB);
  registerCustomMap(mapC);

  const bot1 = parseBotFile(makeBotIni({ name: 'AlphaBot', color1: '$00112233', color2: '$00445566', accuracy: 20 }), 'AlphaBot.bot');
  const bot2 = parseBotFile(makeBotIni({ name: 'BravoBot', color1: '$00332211', color2: '$00665544', accuracy: 20 }), 'BravoBot.bot');
  const bot3 = parseBotFile(makeBotIni({ name: 'CharlieBot', color1: '$00223311', color2: '$00556644', accuracy: 20 }), 'CharlieBot.bot');
  setLoadedBotsForTest([bot1, bot2, bot3]);

  try {
    // 1. mapRotation cycles only through listed maps
    const rotEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'rot_map_a',
        mapRotation: ['rot_map_a', 'rot_map_c'],
        mode: 'dm',
        botCount: 0,
      },
      () => {}
    );
    rotEng.startMatch();
    assert.equal(rotEng.map.id, 'rot_map_a');
    rotEng.nextMap();
    assert.equal(rotEng.map.id, 'rot_map_c', 'nextMap must skip maps outside mapRotation');
    rotEng.nextMap();
    assert.equal(rotEng.map.id, 'rot_map_a', 'nextMap must wrap back to start of mapRotation');

    // 2. botCount spawns loaded profiles in roster order
    const botEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'rot_map_a',
        mode: 'dm',
        botCount: 2,
      },
      () => {}
    );
    botEng.startMatch();
    const spawnedBotNames = botEng.players.filter((p) => p.isBot).map((p) => p.name);
    assert.deepEqual(spawnedBotNames, ['AlphaBot', 'BravoBot']);

    // 3. disabledWeapons falls back in startMatch and selectLoadout
    const wepEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'rot_map_a',
        mode: 'dm',
        botCount: 0,
        primaryWeapon: 'ak74',
        secondaryWeapon: 'eagle',
        disabledWeapons: ['ak74', 'eagle'],
      },
      () => {}
    );
    wepEng.startMatch();
    const me = wepEng.getMyPlayer()!;
    assert.notEqual(me.primary.id, 'ak74', 'Disallowed primary weapon must fall back on startMatch');
    assert.notEqual(me.secondary.id, 'eagle', 'Disallowed secondary weapon must fall back on startMatch');
    wepEng.selectLoadout('ak74', 'eagle');
    assert.notEqual(me.pendingPrimary, 'ak74', 'Disallowed primary weapon must fall back in selectLoadout');
    assert.notEqual(me.pendingSecondary, 'eagle', 'Disallowed secondary weapon must fall back in selectLoadout');

    // 4. Individual bonus toggles prevent picking up disabled bonus kits
    const bonusEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'rot_map_a',
        mode: 'dm',
        botCount: 0,
        bonusFrequency: 3,
        bonusBerserker: false,
        bonusVest: true,
      },
      () => {}
    );
    bonusEng.startMatch();
    const bMe = bonusEng.getMyPlayer()!;
    const bPriv = bonusEng as unknown as {
      pickups: Array<{ id: number; kind: string; x: number; y: number; spawnX: number; spawnY: number; active: boolean; respawnTimer: number; bobOffset: number }>;
      updatePickups: () => void;
    };
    bMe.bonus = 'none';
    bMe.vest = 0;
    bPriv.pickups = [
      { id: 1, kind: 'berserker', x: bMe.x, y: bMe.y, spawnX: bMe.x, spawnY: bMe.y, active: true, respawnTimer: 0, bobOffset: 0 },
    ];
    bPriv.updatePickups();
    assert.equal(bMe.bonus, 'none', 'Disabled berserker kit must not be picked up');
    assert.equal(bPriv.pickups.length, 1, 'Disabled berserker kit must stay untouched');
    bPriv.pickups = [
      { id: 2, kind: 'vest', x: bMe.x, y: bMe.y, spawnX: bMe.x, spawnY: bMe.y, active: true, respawnTimer: 0, bobOffset: 0 },
    ];
    bPriv.updatePickups();
    assert.equal(bMe.vest, 100, 'Enabled vest kit must be picked up');

    // 5. Survival INF round end awards config.infRedAward instead of hardcoded INF_REDAWARD
    const infEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'rot_map_a',
        mode: 'inf',
        survival: true,
        playerTeam: 1,
        botCount: 1,
        infRedAward: 45,
      },
      () => {}
    );
    infEng.startMatch();
    const iMe = infEng.getMyPlayer()!;
    const iBot = infEng.players.find((p) => p.isBot)!;
    iMe.team = 1;
    iBot.team = 2;
    iMe.alive = true;
    iBot.alive = false;
    infEng.alphaScore = 0;
    infEng.survivalResetTimer = 0;
    (infEng as unknown as { checkSurvivalRoundEnd: () => void }).checkSurvivalRoundEnd();
    assert.equal(infEng.alphaScore, 45, 'INF survival round win must award configured infRedAward');
  } finally {
    setLoadedBotsForTest([]);
    clearCustomMaps();
  }
});

test('OpenSoldat offline menu extras: teamBotMode, modeScoreLimits, advanceMode, weatherEffects, and console lengths', () => {
  clearCustomMaps();
  const rainMap = {
    ...makeFlatTestMap('extras_menu_map'),
    theme: { skyTop: '#334455', skyBottom: '#112233', weather: 'rain' as const },
  };
  registerCustomMap(rainMap);
  const bot = parseBotFile(makeBotIni({ name: 'TeamBot', color1: '$00112233', color2: '$00445566', accuracy: 20 }), 'TeamBot.bot');
  setLoadedBotsForTest([bot]);

  try {
    // 1. botsAlpha..botsDelta spawn exact counts per team in CTF (2 teams) and TM (4 teams)
    const ctfEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'extras_menu_map',
        mode: 'ctf',
        playerTeam: 1,
        botsAlpha: 1,
        botsBravo: 3,
      },
      () => {}
    );
    ctfEng.startMatch();
    const ctfBots = ctfEng.players.filter((p) => p.isBot);
    assert.equal(ctfBots.filter((b) => b.team === 1).length, 1);
    assert.equal(ctfBots.filter((b) => b.team === 2).length, 3);

    const tmEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'extras_menu_map',
        mode: 'tm',
        playerTeam: 1,
        botsAlpha: 1,
        botsBravo: 2,
        botsCharlie: 1,
        botsDelta: 2,
      },
      () => {}
    );
    tmEng.startMatch();
    const tmBots = tmEng.players.filter((p) => p.isBot);
    assert.equal(tmBots.filter((b) => b.team === 1).length, 1);
    assert.equal(tmBots.filter((b) => b.team === 2).length, 2);
    assert.equal(tmBots.filter((b) => b.team === 3).length, 1);
    assert.equal(tmBots.filter((b) => b.team === 4).length, 2);

    // 2. modeScoreLimits synced via /sv_ctf_limit and /sv_dm_limit
    ctfEng.sendChatOrCommand('/sv_ctf_limit 15');
    assert.equal(ctfEng.config.scoreLimit, 15);
    assert.equal(ctfEng.config.modeScoreLimits?.ctf, 15);
    ctfEng.sendChatOrCommand('/sv_dm_limit 42');
    assert.equal(ctfEng.config.scoreLimit, 15, 'Changing DM limit while in CTF must not overwrite active scoreLimit');
    assert.equal(ctfEng.config.modeScoreLimits?.dm, 42);

    // 3. Default 557 particle cap (r_maxsparks) & weatherEffects: false
    const pEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'extras_menu_map',
        mode: 'dm',
        botCount: 0,
        weatherEffects: false,
        chatLength: 2,
        killFeedLength: 2,
      },
      () => {}
    );
    pEng.startMatch();
    const priv = pEng as unknown as {
      particles: Array<{ x: number; y: number; vx: number; vy: number; size: number; color: string; alpha: number; life: number; maxLife: number; gravity: number; drag: number; kind: 'smoke' | 'spark'; sparkStyle?: number }>;
      updateParticles: () => void;
      updateWeather: () => void;
    };
    priv.particles = Array.from({ length: 600 }, () => ({
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 60,
      gravity: 0,
      drag: 1,
      kind: 'smoke' as const,
    }));
    priv.updateParticles();
    assert.equal(priv.particles.length, 557, 'Particles must use OpenSoldat default r_maxsparks = 557 cap');

    priv.particles = [];
    pEng.ticks = 17;
    priv.updateWeather();
    assert.equal(priv.particles.length, 0, 'weatherEffects=false must emit no weather sparks');

    // 4. chatLength caps pushChat
    pEng.pushChat('A', 0, '1');
    pEng.pushChat('A', 0, '2');
    pEng.pushChat('A', 0, '3');
    assert.equal(pEng.chatMessages.length, 2, 'chatLength must cap stored chat messages');

    // 5. Advance Mode spawns with secondary only, unlocks primary after advanceAmount kills, and /sv_advancemode 0 disables it
    const advEng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'extras_menu_map',
        mode: 'dm',
        primaryWeapon: 'ak74',
        secondaryWeapon: 'colt',
        botCount: 1,
        advanceMode: true,
        advanceAmount: 2,
      },
      () => {}
    );
    advEng.startMatch();
    const advMe = advEng.getMyPlayer()!;
    const advBot = advEng.players.find((p) => p.isBot)!;
    assert.equal(advMe.primary.id, 'noweapon', 'Advance Mode must start players without a primary weapon');
    assert.equal(advMe.activeSlot, 'secondary', 'Advance Mode must activate secondary weapon at spawn');
    assert.deepEqual(advEng.getHudSnapshot().player.advanceWeapons, [], 'WeaponMenu primaries must stay locked before reaching advanceAmount kills');

    const empty = makeEmptyInput();
    advBot.alive = true;
    advBot.health = 10;
    advBot.invulnTimer = 0;
    advBot.vest = 0;
    advEng.bullets = [
      {
        id: 9901,
        ownerId: advMe.id,
        ownerTeam: advMe.team,
        weaponId: 'barrett',
        style: 'plain',
        x: advBot.x + 2,
        y: advBot.y - 8,
        px: advBot.x - 10,
        py: advBot.y - 8,
        startX: advBot.x - 10,
        startY: advBot.y - 8,
        degradeCount: 0,
        vx: 30,
        vy: 0,
        hitMultiply: 4.45,
        modHead: 1,
        modChest: 1,
        modLegs: 1,
        push: 0,
        bink: 0,
        baseSpeed: 55,
        drag: 1,
        timeout: 100,
        maxTimeout: BULLET_TIMEOUT,
        bounces: 0,
        trail: [],
      },
    ];
    advEng.step(empty);
    assert.equal(advMe.kills, 1);
    assert.equal(advMe.primary.id, 'noweapon', 'Primary weapon stays locked below advanceAmount kills');
    assert.deepEqual(advEng.getHudSnapshot().player.advanceWeapons, [], 'WeaponMenu primaries stay locked at 1/2 kills');

    advBot.alive = true;
    advBot.health = 10;
    advBot.invulnTimer = 0;
    advBot.vest = 0;
    advEng.bullets = [
      {
        id: 9902,
        ownerId: advMe.id,
        ownerTeam: advMe.team,
        weaponId: 'barrett',
        style: 'plain',
        x: advBot.x + 2,
        y: advBot.y - 8,
        px: advBot.x - 10,
        py: advBot.y - 8,
        startX: advBot.x - 10,
        startY: advBot.y - 8,
        degradeCount: 0,
        vx: 30,
        vy: 0,
        hitMultiply: 4.45,
        modHead: 1,
        modChest: 1,
        modLegs: 1,
        push: 0,
        bink: 0,
        baseSpeed: 55,
        drag: 1,
        timeout: 100,
        maxTimeout: BULLET_TIMEOUT,
        bounces: 0,
        trail: [],
      },
    ];
    advEng.step(empty);
    assert.equal(advMe.kills, 2);
    assert.equal(advMe.primary.id, 'ak74', 'Primary weapon unlocks once kills reach advanceAmount');
    assert.ok((advEng.getHudSnapshot().player.advanceWeapons ?? []).includes('ak74'), 'WeaponMenu primaries must unlock once advanceAmount kills are reached');

    advEng.sendChatOrCommand('/sv_advancemode 0');
    assert.equal(advEng.config.advanceMode, false, '/sv_advancemode 0 must disable advanceMode');
    assert.equal(advEng.getMyPlayer()!.primary.id, 'ak74', 'Disabling advanceMode must spawn with primary equipped');

    // 6. maxParticles cap & explosionEffect ear-ringing gate & distantBattle toggle
    pEng.setConfig({ maxParticles: 100, explosionEffect: false, distantBattle: false });
    priv.particles = Array.from({ length: 160 }, () => ({
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 60,
      gravity: 0,
      drag: 1,
      kind: 'smoke' as const,
    }));
    priv.updateParticles();
    assert.equal(priv.particles.length, 100, 'maxParticles must cap active particles');

    const pMe = pEng.getMyPlayer()!;
    pEng.grenadeEffectTimer = 0;
    (pEng as unknown as {
      explode: (x: number, y: number, r: number, o: number, t: number, s: string, k: 'fragnade') => void;
    }).explode(pMe.x, pMe.y - 16, 85, pMe.id, pMe.team, 'fragnade', 'fragnade');
    assert.equal(pEng.grenadeEffectTimer, 0, 'explosionEffect=false must suppress ear-ringing effect');
    sound.setDistantBattle(true);
    sound.setGrenadeEffectTimer(0);

    // 7. Upstream wave respawn counter (sv_respawntime_minwave / maxwave) in team modes + gunsCollide=false
    ctfEng.sendChatOrCommand('/sv_respawntime_minwave 120');
    ctfEng.sendChatOrCommand('/sv_respawntime_maxwave 420');
    assert.equal(ctfEng.config.respawnMinWaveSec, 2);
    assert.equal(ctfEng.config.respawnMaxWaveSec, 7);
    const ctfMe = ctfEng.getMyPlayer()!;
    ctfMe.alive = true;
    ctfMe.invulnTimer = 0;
    ctfMe.vest = 0;
    const ctfWavePriv = ctfEng as unknown as { waveRespawnCounter: number; waveRespawnTime: number };
    const expectedWaveRespawn = ctfWavePriv.waveRespawnCounter + 120;
    assert.equal(ctfWavePriv.waveRespawnTime, 300, 'With 5 players (>minwave 120), WaveRespawnTime = maxwave - minwave');
    (ctfEng as unknown as {
      applyDamage: (
        v: typeof ctfMe,
        amt: number,
        att: number,
        w: 'colt',
        z: 'chest',
        hx: number,
        hy: number,
        br: boolean
      ) => void;
    }).applyDamage(ctfMe, 999, 0, 'colt', 'chest', ctfMe.x, ctfMe.y, false);
    assert.equal(ctfMe.respawnTimer, expectedWaveRespawn, 'CTF must use WaveRespawnCounter + sv_respawntime_minwave');

    pEng.setConfig({ gunsCollide: false });
    pEng.droppedWeapons = [];
    pMe.alive = true;
    pMe.primary = { id: 'ak74', ammo: 30, maxAmmo: 30, fireTimer: 0, reloadTimer: 0, reloading: false };
    pMe.activeSlot = 'primary';
    (pEng as unknown as { dropHeldWeapon: (p: typeof pMe, thrown: boolean) => void }).dropHeldWeapon(pMe, false);
    const spawnedOff = pEng.droppedWeapons[0];
    assert.ok(spawnedOff && spawnedOff.skeleton, 'dropHeldWeapon must spawn a dropped weapon skeleton');
    assert.equal(spawnedOff.collideWithBullets, false, 'gunsCollide=false must snapshot collideWithBullets=false at drop time');
    spawnedOff.staticType = true;
    const oldXBefore = spawnedOff.skeleton.oldPos[1].x;
    (pEng as unknown as {
      explode: (x: number, y: number, r: number, o: number, t: number, s: string, k: 'fragnade') => void;
    }).explode(spawnedOff.x + 12, spawnedOff.y, 85, pMe.id, pMe.team, 'fragnade', 'fragnade');
    assert.equal(spawnedOff.skeleton.oldPos[1].x, oldXBefore, 'collideWithBullets=false must skip explosion impulse');
    assert.equal(spawnedOff.staticType, true);

    pEng.setConfig({ gunsCollide: true });
    pEng.droppedWeapons = [];
    pMe.primary = { id: 'ak74', ammo: 30, maxAmmo: 30, fireTimer: 0, reloadTimer: 0, reloading: false };
    pMe.activeSlot = 'primary';
    (pEng as unknown as { dropHeldWeapon: (p: typeof pMe, thrown: boolean) => void }).dropHeldWeapon(pMe, false);
    const spawnedOn = pEng.droppedWeapons[0];
    assert.equal(spawnedOn.collideWithBullets, true, 'gunsCollide=true must snapshot collideWithBullets=true at drop time');
    pEng.setConfig({ gunsCollide: false });
    spawnedOn.staticType = true;
    const oldXOnBefore = spawnedOn.skeleton!.oldPos[1].x;
    (pEng as unknown as {
      explode: (x: number, y: number, r: number, o: number, t: number, s: string, k: 'fragnade') => void;
    }).explode(spawnedOn.x + 12, spawnedOn.y, 85, pMe.id, pMe.team, 'fragnade', 'fragnade');
    assert.notEqual(spawnedOn.skeleton!.oldPos[1].x, oldXOnBefore, 'Bullets.pas:2599 must use spawn-time collideWithBullets');

    // 8. Weapon picker works from Main Menu ('menu' phase) without mutating demo bots
    const menuEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'extras_menu_map' }, () => {});
    assert.equal(menuEng.phase, 'menu');
    menuEng.toggleWeaponMenu(true);
    assert.equal(menuEng.weaponMenuOpen, true, 'Main Menu Silah Seç must open weaponMenuOpen');
    menuEng.selectLoadout('steyr', 'saw', true);
    assert.equal(menuEng.weaponMenuOpen, false);
    assert.equal(menuEng.config.primaryWeapon, 'steyr');
    assert.equal(menuEng.config.secondaryWeapon, 'saw');

    // 9. Mid-match selectLoadout cannot bypass Advance Mode before reaching required kills
    const advLockEng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'extras_menu_map' }, () => {});
    advLockEng.startMatch({ mapId: 'extras_menu_map', advanceMode: true, advanceAmount: 2, primaryWeapon: 'ak74', secondaryWeapon: 'colt' });
    const advLockMe = advLockEng.getMyPlayer()!;
    advLockMe.kills = 0;
    advLockEng.selectLoadout('barrett', 'eagle', true);
    assert.equal(advLockMe.selectedPrimaryId, 'barrett');
    assert.equal(advLockMe.primary.id, 'noweapon', 'Advance Mode must keep primary locked when kills < advanceAmount');
    assert.equal(advLockMe.activeSlot, 'secondary');
  } finally {
    setLoadedBotsForTest([]);
    clearCustomMaps();
  }
});

test('OpenSoldat Cvar.pas defaults, Bot AI parity, and indexed TGA + smod edge texture support', async () => {
  // 1. Exact Cvar.pas defaults
  assert.equal(DEFAULT_CONFIG.soundVolume, 50);
  assert.equal(DEFAULT_CONFIG.explosionEffect, false);
  assert.equal(DEFAULT_CONFIG.distantBattle, false);
  assert.equal(DEFAULT_CONFIG.statusAlpha, 78);
  assert.equal(DEFAULT_CONFIG.forceBgColor1, '#0000ff');
  assert.equal(DEFAULT_CONFIG.forceBgColor2, '#0000ff');
  assert.equal(DEFAULT_CONFIG.respawnMinWaveSec, 2);
  assert.equal(DEFAULT_CONFIG.respawnMaxWaveSec, 4);
  assert.equal(DEFAULT_CONFIG.gunsCollide, false);
  assert.equal(DEFAULT_CONFIG.bonusBerserker, false);
  assert.equal(DEFAULT_CONFIG.bonusPredator, false);
  assert.equal(DEFAULT_CONFIG.bonusFlamegod, false);
  assert.equal(DEFAULT_CONFIG.bonusVest, false);
  assert.equal(DEFAULT_CONFIG.bonusCluster, false);
  assert.equal(DEFAULT_CONFIG.botsAlpha, 0);
  assert.equal(DEFAULT_CONFIG.botsBravo, 0);
  assert.equal(DEFAULT_CONFIG.botsCharlie, 0);
  assert.equal(DEFAULT_CONFIG.botsDelta, 0);
  assert.equal(DEFAULT_CONFIG.maxParticles, 557);
  assert.equal(DEFAULT_CONFIG.killFeedLength, 15);
  assert.equal(DEFAULT_CONFIG.chatLength, 6);
  assert.equal(DEFAULT_CONFIG.smoothEdges, false);

  // 2. botParser WEAPON_NAME_MAP matches exact OpenSoldat Guns[i].Name values only
  const parsedBow = parseBotFile(
    makeBotIni({ name: 'BowBot', favWeapon: 'Bow', secWeapon: '0', accuracy: 40, onStartUse: 1 }),
    'BowBot.bot'
  );
  assert.equal(parsedBow.favPrimary, 'bow');
  assert.equal(parsedBow.onStartUse, 1);

  assert.equal(parseBotFile(makeBotIni({ name: 'FlameBot', favWeapon: 'Flame Bow' }), 'FlameBot.bot').favPrimary, 'bow2');
  assert.equal(parseBotFile(makeBotIni({ name: 'PyroBot', favWeapon: 'Flamer' }), 'PyroBot.bot').favPrimary, 'flamer');
  assert.equal(parseBotFile(makeBotIni({ name: 'M2Bot', favWeapon: 'M2 MG' }), 'M2Bot.bot').favPrimary, 'm2');
  assert.equal(parseBotFile(makeBotIni({ name: 'UnarmedBot', favWeapon: 'Hands' }), 'UnarmedBot.bot').favPrimary, 'noweapon');
  assert.throws(() => parseBotFile(makeBotIni({ name: 'OldBowBot', favWeapon: 'Rambo Bow' }), 'OldBowBot.bot'), /Unknown Favourite_Weapon/);
  assert.throws(() => parseBotFile(makeBotIni({ name: 'OldFlameBot', favWeapon: 'Flamed Arrows' }), 'OldFlameBot.bot'), /Unknown Favourite_Weapon/);
  assert.throws(() => parseBotFile(makeBotIni({ name: 'OldM2Bot', favWeapon: 'Stationary Gun' }), 'OldM2Bot.bot'), /Unknown Favourite_Weapon/);
  assert.throws(() => parseBotFile(makeBotIni({ name: 'OldBarrettBot', favWeapon: 'Barret M82A1' }), 'OldBarrettBot.bot'), /Unknown Favourite_Weapon/);

  clearCustomMaps();
  const arena = makeFlatTestMap('cvar_bot_smod_test');
  registerCustomMap(arena);
  setLoadedBotsForTest([
    parseBotFile(makeBotIni({ name: 'ColtBot', favWeapon: 'USSOCOM', accuracy: 40, onStartUse: 2 }), 'ColtBot.bot'),
    parseBotFile(makeBotIni({ name: 'HandsBot', favWeapon: 'Hands', accuracy: 50, onStartUse: 0 }), 'HandsBot.bot'),
  ]);

  try {
    const eng = new SoldatEngine(
      {
        ...DEFAULT_CONFIG,
        mapId: 'cvar_bot_smod_test',
        mode: 'tm',
        playerTeam: 1,
        botCount: 2,
        botDifficulty: 100,
      },
      () => {}
    );
    eng.startMatch();

    const coltBot = eng.players.find((p) => p.name === 'ColtBot')!;
    const handsBot = eng.players.find((p) => p.name === 'HandsBot')!;
    assert.ok(coltBot && handsBot);

    // OnStartUse=2 -> idleTime=0, idleRandom=0
    assert.equal(coltBot.idleTime, 0);
    assert.equal(coltBot.idleRandom, 0);

    // Sprites.pas:3678-3757: FavWeapon='colt' equips primary='colt', secondary='noweapon', activeSlot='primary'
    assert.equal(coltBot.primary.id, 'colt');
    assert.equal(coltBot.secondary.id, 'noweapon');
    assert.equal(handsBot.primary.id, 'noweapon');
    assert.equal(handsBot.secondary.id, 'noweapon');

    // Dynamic setConfig({ botDifficulty }) rescales spawned bot accuracy from rawAccuracy
    assert.equal(coltBot.bot.rawAccuracy, 40);
    assert.equal(coltBot.bot.accuracy, 40);
    eng.setConfig({ botDifficulty: 50 });
    assert.equal(coltBot.bot.accuracy, 20);
    eng.setConfig({ botDifficulty: 300 });
    assert.equal(coltBot.bot.accuracy, 120);

    // AI.pas:867-874: switch-back checks holstered slot when botsDifficulty < 201
    eng.setConfig({ botDifficulty: 100 });
    eng.map.waypoints = [
      { id: 1, x: 300, y: 490, left: false, right: true, up: false, down: false, jet: false, pathNum: 1, action: 0, c1: 0, c2: 0, c3: 0, connections: [1] },
    ];
    coltBot.x = 300;
    coltBot.y = 490;
    if (coltBot.skeleton?.pos[12]) { coltBot.skeleton.pos[12].x = 300; coltBot.skeleton.pos[12].y = 466; }
    coltBot.bot.currentWaypoint = 1;
    coltBot.bot.nextWaypoint = 1;
    coltBot.primary = { ...getWeaponDef('ak74'), ammo: 30, maxAmmo: 30, reloadTimer: 0, reloadMax: 1, fireTimer: 0, recoil: 0 };
    coltBot.secondary = { ...getWeaponDef('colt'), ammo: 12, maxAmmo: 12, reloadTimer: 0, reloadMax: 1, fireTimer: 0, recoil: 0 };
    coltBot.activeSlot = 'secondary';
    coltBot.bot.targetId = -1;
    const me = eng.getMyPlayer()!;
    me.x = 1400; // out of 651px LOS
    if (me.skeleton?.pos[12]) { me.skeleton.pos[12].x = 1400; me.skeleton.pos[12].y = 466; }
    handsBot.x = 1450; // out of 651px LOS
    if (handsBot.skeleton?.pos[12]) { handsBot.skeleton.pos[12].x = 1450; handsBot.skeleton.pos[12].y = 466; }
    const switchInput = (eng as unknown as { computeBotInput: (b: typeof coltBot) => InputState }).computeBotInput(coltBot);
    assert.equal(switchInput.switchWeapon, true, 'Bot holding secondary with non-empty primary must switch back to primary');
    eng.setConfig({ botDifficulty: 300 });
    const switchInput300 = (eng as unknown as { computeBotInput: (b: typeof coltBot) => InputState }).computeBotInput(coltBot);
    assert.equal(switchInput300.switchWeapon, false, 'AI.pas:867 skips auto switch-back when botDifficulty >= 201');
    eng.setConfig({ botDifficulty: 100 });

    // AI.pas:617-620: closer teammate in LOS masks enemy behind them (seeClosest = false)
    me.team = 1;
    coltBot.team = 1;
    handsBot.team = 2;
    coltBot.alive = true;
    me.alive = true;
    handsBot.alive = true;
    coltBot.x = 300;
    coltBot.y = 490;
    if (coltBot.skeleton?.pos[12]) { coltBot.skeleton.pos[12].x = 300; coltBot.skeleton.pos[12].y = 466; }
    me.x = 400; // closer teammate in LOS
    me.y = 490;
    if (me.skeleton?.pos[12]) { me.skeleton.pos[12].x = 400; me.skeleton.pos[12].y = 466; }
    handsBot.x = 520; // enemy behind teammate
    handsBot.y = 490;
    if (handsBot.skeleton?.pos[12]) { handsBot.skeleton.pos[12].x = 520; handsBot.skeleton.pos[12].y = 466; }
    coltBot.bot.targetId = -1;
    const maskedOut = (eng as unknown as { computeBotInput: (b: typeof coltBot) => InputState }).computeBotInput(coltBot);
    assert.equal(coltBot.bot.targetId, me.id, 'Closer teammate sets targetId and prevents targeting enemy behind them');
    assert.equal(maskedOut.fire, false, 'Closer teammate must prevent firing (seeClosest = false)');

    // 3. tgaDecoder uncompressed (type=1) and RLE (type=9) color-mapped TGA + edge textures in .smod
    const origDocument = globalThis.document;
    const origImageData = globalThis.ImageData;
    const origURL = globalThis.URL;
    const origCreateImageBitmap = (globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap;
    let lastRgba: Uint8ClampedArray | null = null;
    try {
      class MockImageData {
        data: Uint8ClampedArray;
        width: number;
        height: number;
        constructor(data: Uint8ClampedArray, width: number, height: number) {
          this.data = data;
          this.width = width;
          this.height = height;
        }
      }
      (globalThis as unknown as { ImageData: unknown }).ImageData = MockImageData;
      (globalThis as unknown as { document: unknown }).document = {
        createElement: (tag: string) => {
          assert.equal(tag, 'canvas');
          return {
            width: 0,
            height: 0,
            getContext: () => ({
              putImageData: (imgData: { data: Uint8ClampedArray }) => {
                lastRgba = imgData.data;
              },
            }),
          };
        },
      };

      // Build 2x1 uncompressed indexed TGA (imageType=1) with 2 BGRA palette entries (lime + red), top-origin
      const tgaUncomp = new Uint8Array(18 + 8 + 2);
      tgaUncomp[1] = 1; // colorMapType = 1
      tgaUncomp[2] = 1; // imageType = 1 (uncompressed color-mapped)
      tgaUncomp[5] = 2; // colorMapLength = 2
      tgaUncomp[7] = 32; // colorMapDepth = 32
      tgaUncomp[12] = 2; // width = 2
      tgaUncomp[14] = 1; // height = 1
      tgaUncomp[16] = 8; // bpp = 8
      tgaUncomp[17] = 0x20; // top-origin
      // Palette entry 0: lime (B=0, G=255, R=0, A=255)
      tgaUncomp.set([0, 255, 0, 255], 18);
      // Palette entry 1: pure red (B=0, G=0, R=255, A=255)
      tgaUncomp.set([0, 0, 255, 255], 22);
      // Pixel indices: 0, 1
      tgaUncomp[26] = 0;
      tgaUncomp[27] = 1;

      const decoded1 = decodeTgaToCanvas(tgaUncomp.buffer, 'lime');
      assert.ok(decoded1, 'Uncompressed indexed TGA (type=1) must decode');
      assert.deepEqual(Array.from(lastRgba!), [0, 255, 0, 0, 255, 0, 0, 255], 'Lime entry must be color-keyed transparent');

      // Build 2x1 RLE indexed TGA (imageType=9) with 2 BGR palette entries (black + blue)
      const tgaRle = new Uint8Array(18 + 6 + 3);
      tgaRle[1] = 1;
      tgaRle[2] = 9; // imageType = 9 (RLE color-mapped)
      tgaRle[5] = 2;
      tgaRle[7] = 24;
      tgaRle[12] = 2;
      tgaRle[14] = 1;
      tgaRle[16] = 8;
      tgaRle[17] = 0x20;
      // Palette entry 0: black (B=0,G=0,R=0), entry 1: blue (B=255,G=0,R=0)
      tgaRle.set([0, 0, 0, 255, 0, 0], 18);
      // RLE raw packet of 2 pixels: [0x01, 0, 1]
      tgaRle.set([0x01, 0, 1], 24);

      const decoded9 = decodeTgaToCanvas(tgaRle.buffer, 'black');
      assert.ok(decoded9, 'RLE indexed TGA (type=9) must decode');
      assert.deepEqual(Array.from(lastRgba!), [0, 0, 0, 0, 0, 0, 255, 255], 'Black entry must be color-keyed transparent');

      // Edge texture loading from .smod
      (globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap = undefined;
      const edgeZip = new JSZip();
      edgeZip.file('textures/edges/brick-edge.tga', tgaUncomp);
      const edgeZipBytes = await edgeZip.generateAsync({ type: 'uint8array' });
      const edgeFile = new File([edgeZipBytes], 'edges.smod', { type: 'application/octet-stream' });
      await importGameFiles([edgeFile]);
      assert.ok(getEdgeTextureImage('textures/brick.png') === null);
      assert.ok(getEdgeTextureImage('brick-edge.bmp') !== null, 'getEdgeTextureImage must resolve textures/edges/<stem> cross-extension');
    } finally {
      (globalThis as unknown as { document: unknown }).document = origDocument;
      (globalThis as unknown as { ImageData: unknown }).ImageData = origImageData;
      (globalThis as unknown as { URL: unknown }).URL = origURL;
      (globalThis as unknown as { createImageBitmap?: unknown }).createImageBitmap = origCreateImageBitmap;
      await clearAssetPack();
    }
  } finally {
    setLoadedBotsForTest([]);
    clearCustomMaps();
  }
});

test('OpenSoldat Launcher mode-based map filter and selection parity', () => {
  assert.equal(getDefaultMapFilterForMode('ctf'), 'ctf_');
  assert.equal(getDefaultMapFilterForMode('htf'), 'htf_');
  assert.equal(getDefaultMapFilterForMode('inf'), 'inf_');
  assert.equal(getDefaultMapFilterForMode('dm'), '');
  assert.equal(getDefaultMapFilterForMode('pm'), '');
  assert.equal(getDefaultMapFilterForMode('tm'), '');
  assert.equal(getDefaultMapFilterForMode('rambo'), '');

  const arena = makeFlatTestMap('pms_arena_pms');
  arena.name = 'Arena';
  arena.fileName = 'Arena';

  const ctfAsh = makeFlatTestMap('pms_ctf_ash_pms');
  ctfAsh.name = 'Ash'; // Internal PMS header differs from ctf_Ash.pms filename
  ctfAsh.fileName = 'ctf_Ash';

  const htfArch = makeFlatTestMap('pms_htf_arch_pms');
  htfArch.name = 'htf_Arch';
  htfArch.fileName = 'htf_Arch';

  const infAbel = makeFlatTestMap('pms_inf_abel_pms');
  infAbel.name = 'inf_Abel';
  infAbel.fileName = 'inf_Abel';

  const sampleMaps = [arena, ctfAsh, htfArch, infAbel];

  assert.deepEqual(
    filterMapsBySearch(sampleMaps, getDefaultMapFilterForMode('ctf')).map((m) => m.id),
    ['pms_ctf_ash_pms'],
    'CTF filter must match ctf_ via name or .pms fileName stem'
  );
  assert.deepEqual(
    filterMapsBySearch(sampleMaps, getDefaultMapFilterForMode('htf')).map((m) => m.id),
    ['pms_htf_arch_pms']
  );
  assert.deepEqual(
    filterMapsBySearch(sampleMaps, getDefaultMapFilterForMode('inf')).map((m) => m.id),
    ['pms_inf_abel_pms']
  );
  assert.equal(filterMapsBySearch(sampleMaps, getDefaultMapFilterForMode('dm')).length, 4);

  assert.equal(pickPreferredMapForMode(sampleMaps, 'ctf', 'pms_arena_pms')?.id, 'pms_ctf_ash_pms');
  assert.equal(pickPreferredMapForMode(sampleMaps, 'htf', 'pms_ctf_ash_pms')?.id, 'pms_htf_arch_pms');
  assert.equal(pickPreferredMapForMode(sampleMaps, 'inf', 'pms_htf_arch_pms')?.id, 'pms_inf_abel_pms');
  assert.equal(pickPreferredMapForMode(sampleMaps, 'dm', 'pms_arena_pms')?.id, 'pms_arena_pms');
  assert.equal(pickPreferredMapForMode([arena], 'ctf', '')?.id, 'pms_arena_pms', 'Falls back to first loaded map if no prefix match');

  // Verify parsePmsFile preserves fileName for prefix filtering
  const pmsBuf = buildSyntheticPms();
  const parsed = parsePmsFile(pmsBuf, 'ctf_Kampf.pms');
  assert.equal(parsed.map.fileName, 'ctf_Kampf');
});

test('Sparks.pas collision uses SPARK_SURFACECOEF=0.700, spawns secondary sparks, and kills on collideCount/OOB', () => {
  clearCustomMaps();
  const arena = makeFlatTestMap('sparks_test_map');
  arena.bulletBound = 2000;
  registerCustomMap(arena);
  const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'sparks_test_map', mode: 'dm', botCount: 0, maxParticles: 557 }, () => {});
  eng.startMatch();

  const floorY = arena.polys[0].points[0].y;
  const idleInput: InputState = {
    left: false, right: false, up: false, down: false, prone: false, jet: false,
    fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
    reload: false, switchWeapon: false, dropWeapon: false,
    mouseX: 400, mouseY: 300, jumpJustPressed: false,
  };

  // Style 33 spark entering solid floor must spawn odprysk (26/27) and bounce with SPARK_SURFACECOEF=0.7
  eng.particles = [
    {
      x: 400,
      y: floorY + 2,
      vx: 2,
      vy: 3,
      size: 2,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 40,
      gravity: 0,
      drag: 1,
      kind: 'spark',
      sparkStyle: 33,
      sparkKind: 'odprysk',
      collideCount: 0,
    },
    // Style 7 shell with collideCount=5 must be killed on next map collision
    {
      x: 420,
      y: floorY + 2,
      vx: 1,
      vy: 1,
      size: 2.5,
      color: '#e0b84c',
      alpha: 1,
      life: 0,
      maxLife: 60,
      gravity: 0,
      drag: 1,
      kind: 'shell',
      sparkStyle: 7,
      collideCount: 5,
    },
    // Out-of-bounds spark must be killed
    {
      x: 99999,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 60,
      gravity: 0,
      drag: 1,
      kind: 'spark',
      sparkStyle: 3,
    },
  ];

  // Call updateParticles indirectly via step
  eng.step(idleInput);

  const bounced = eng.particles.find((p) => p.sparkStyle === 33);
  assert.ok(bounced, 'style 33 spark must survive first bounce');
  assert.equal(bounced!.collideCount, 1, 'collideCount must increment on collision');
  assert.ok(Math.abs(bounced!.vx - 2 * 0.7) < 1e-6, `vx should be scaled by SPARK_SURFACECOEF=0.7, got ${bounced!.vx}`);
  assert.ok(
    eng.particles.some((p) => p.sparkStyle === 26 || p.sparkStyle === 27),
    'style 33 collision must spawn odprysk spark (style 26 or 27)'
  );
  assert.equal(
    eng.particles.some((p) => p.sparkStyle === 7),
    false,
    'style 7 shell with collideCount > 4 must be killed on collision'
  );
  assert.equal(
    eng.particles.some((p) => p.sparkStyle === 3),
    false,
    'out-of-bounds spark must be killed'
  );

  clearCustomMaps();
});

test('Paused weapon selection updates loadout immediately and startVote handles restart/map', () => {
  clearCustomMaps();
  const mapA = makeFlatTestMap('vote_map_a');
  const mapB = makeFlatTestMap('vote_map_b');
  registerCustomMap(mapA);
  registerCustomMap(mapB);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'vote_map_a', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'eagle', secondaryWeapon: 'knife' });
  eng.setPaused(true);
  assert.equal(eng.phase, 'paused');

  eng.toggleWeaponMenu(true);
  assert.equal(eng.weaponMenuOpen, true, 'Weapons button inside pause menu must open WeaponMenu');

  eng.selectLoadout('ak74', 'colt', true);
  assert.equal(eng.weaponMenuOpen, false, 'confirming loadout closes WeaponMenu');
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  assert.equal(me.selectedPrimaryId, 'ak74', 'paused loadout selection updates primary');
  assert.equal(me.selectedSecondaryId, 'colt', 'paused loadout selection updates secondary');
  assert.equal(me.primary.id, 'ak74', 'paused loadout applies primary weapon immediately');
  assert.equal(me.secondary.id, 'colt', 'paused loadout applies secondary weapon immediately');

  // Vote system checks
  eng.setPaused(false);
  eng.startVote('map', 'vote_map_b');
  assert.equal(eng.map.id, 'vote_map_b', 'map vote must switch map offline');

  eng.startVote('restart');
  assert.equal(eng.phase, 'playing', 'restart vote must restart match');

  clearCustomMaps();
});

test('computeMoveStickInput jumps first when jetReady=false and engages jetpack once jetReady=true', () => {
  const KNOB_MAX = 32;
  const firstPush = computeMoveStickInput(0, -28, KNOB_MAX, 'right', true, false);
  assert.equal(firstPush.isUpSector, true);
  assert.equal(firstPush.up, true, 'must jump first before 0.5s jetpack delay expires');
  assert.equal(firstPush.jet, false, 'must not engage jetpack before 0.5s delay expires');
  assert.equal(firstPush.right, true, 'keeps horizontal direction during initial jump');

  const afterDelay = computeMoveStickInput(0, -28, KNOB_MAX, firstPush.nextDir, true, true);
  assert.equal(afterDelay.isUpSector, true);
  assert.equal(afterDelay.jet, true, 'must engage jetpack once 0.5s hold delay expires');
  assert.equal(afterDelay.up, false, 'up must turn false when jetpack engages to preserve horizontal thrust');
});

test('Survival round reset preserves dropped weapons by default (sv_survivalmode_clearweapons=False)', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('surv_clear_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'surv_clear_test', mode: 'dm', survival: true, botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'colt' });
  eng.droppedWeapons.push({
    id: 9999,
    weaponId: 'barrett',
    x: 400,
    y: 450,
    vx: 0,
    vy: 0,
    ammo: 10,
    rot: 0,
    life: 600,
    staticType: true,
    collideCount: 0,
  });
  eng.survivalResetTimer = 1;
  eng.step(makeEmptyInput());
  assert.equal(eng.survivalRound, 2);
  assert.equal(eng.droppedWeapons.length, 1, 'droppedWeapons must stay across survival rounds when survivalClearWeapons is false');

  clearCustomMaps();
});

test('Melee buttstock (noweapon) bullet inherits punchDef.noCollision', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('melee_nocol_test');
  registerCustomMap(map);

  setWeaponIniOverrides({
    noweapon: { noCollision: WEAPON_NOCOLLISION_EXP_ENEMY },
  });
  try {
    const eng = new SoldatEngine(
      { ...DEFAULT_CONFIG, mapId: 'melee_nocol_test', mode: 'dm', botCount: 0 },
      () => {}
    );
    eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'noweapon' });
    const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
    me.hasKnife = false;
    me.activeSlot = 'secondary';
    me.secondary = { id: 'noweapon', ammo: 0, maxAmmo: 0, fireTimer: 0, reloadTimer: 0, reloadMax: 0, startUpTimer: 0 };

    const inp = makeEmptyInput();
    inp.fire = true;
    inp.fireJustPressed = true;
    for (let i = 0; i < 12; i++) {
      eng.step(i === 0 ? inp : makeEmptyInput());
      const punch = eng.bullets.find((b) => b.style === 'punch');
      if (punch) {
        assert.equal(punch.noCollision, WEAPON_NOCOLLISION_EXP_ENEMY);
        break;
      }
    }
  } finally {
    clearWeaponIniOverrides();
    clearCustomMaps();
  }
});

test('Reload clip drops (eagle dual clip, m79) and spas12 shell pump match OpenSoldat', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('reload_clips_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'reload_clips_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'eagle' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.activeSlot = 'secondary';
  me.secondary.ammo = 0;
  const eagleDef = getWeaponDef('eagle', false);
  const { clipOutTime } = (eng as unknown as { getClipTimes: (d: typeof eagleDef) => { clipOutTime: number; clipInTime: number } }).getClipTimes(eagleDef);
  me.secondary.reloadTimer = clipOutTime + 1;
  me.secondary.reloadMax = eagleDef.reloadTime;
  me.skeleton!.pos[15].x = 300;
  me.skeleton!.pos[15].y = 400;

  eng.particles = [];
  eng.step(makeEmptyInput());
  const eagleClips = eng.particles.filter((pt) => pt.kind === 'clip' && pt.sparkStyle === 18);
  assert.equal(eagleClips.length, 2, 'eagle reload at clipOutTime must drop 2 clips with sparkStyle 18');

  // SPAS-12 pump shell at SHOTGUN frame 24
  me.primary = { id: 'spas12', ammo: 6, maxAmmo: 7, fireTimer: 1, reloadTimer: 0, reloadMax: 0, startUpTimer: 0 };
  me.activeSlot = 'primary';
  me.bodyAnimId = ANIM_ID.SHOTGUN;
  me.bodyAnimFrame = 23;
  me.bodyAnimCount = 1;
  eng.particles = [];
  eng.step(makeEmptyInput());
  assert.equal(eng.particles.some((pt) => pt.kind === 'shell' && pt.sparkStyle === 51), true, 'spas12 pump must spawn sparkStyle 51');

  // M79 reload shell at clipOutTime
  me.primary = { id: 'm79', ammo: 0, maxAmmo: 1, fireTimer: 0, reloadTimer: 0, reloadMax: 0, startUpTimer: 0 };
  const m79Def = getWeaponDef('m79', false);
  const m79ClipTimes = (eng as unknown as { getClipTimes: (d: typeof m79Def) => { clipOutTime: number; clipInTime: number } }).getClipTimes(m79Def);
  me.primary.reloadTimer = m79ClipTimes.clipOutTime + 1;
  me.primary.reloadMax = m79Def.reloadTime;
  eng.particles = [];
  eng.step(makeEmptyInput());
  assert.equal(eng.particles.some((pt) => pt.kind === 'shell' && pt.sparkStyle === 52), true, 'm79 reload must spawn sparkStyle 52');

  clearCustomMaps();
});

test('Shell casing ejection assigns sparkStyle 65..73, doubles eagle shells, and skips inside solid polys', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('shell_eject_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'shell_eject_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'eagle' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.invulnTimer = 0;
  me.activeSlot = 'primary';
  eng.particles = [];

  const fireInp = makeEmptyInput();
  fireInp.fire = true;
  fireInp.fireJustPressed = true;
  eng.step(fireInp);
  const akShell = eng.particles.find((pt) => pt.kind === 'shell');
  assert.ok(akShell, 'ak74 fire must eject shell casing');
  assert.equal(akShell!.sparkStyle, 68, 'ak74 shell must use sparkStyle 68');

  // Switch to eagle and verify 2 shells with sparkStyle 66
  me.activeSlot = 'secondary';
  me.secondary.fireTimer = 0;
  me.bodyAnimId = ANIM_ID.STAND;
  eng.particles = [];
  eng.step(fireInp);
  const eagleShells = eng.particles.filter((pt) => pt.kind === 'shell' && pt.sparkStyle === 66);
  assert.equal(eagleShells.length, 2, 'eagle fire must eject 2 shells with sparkStyle 66');

  clearCustomMaps();
});

test('Timed-out m79 grenade uses fragnade explosion profile while preserving m79 weaponId', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('m79_timeout_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'm79_timeout_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'm79', secondaryWeapon: 'colt' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.x = 400;
  me.y = 400;
  me.invulnTimer = 0;
  eng.particles = [];

  eng.bullets.push({
    id: 5001,
    style: 'm79',
    weaponId: 'm79',
    ownerId: me.id,
    ownerTeam: me.team,
    x: 700,
    y: 350,
    startX: 700,
    startY: 350,
    vx: 0,
    vy: 0,
    hitMultiply: 1550,
    modHead: 1.5,
    modChest: 1.2,
    modLegs: 1.0,
    push: 0.04,
    bink: 0,
    baseSpeed: 10.7,
    drag: 1,
    timeout: 1,
    maxTimeout: 100,
    bounces: 0,
    trail: [],
  });

  eng.step(makeEmptyInput());
  const flash = eng.particles.find((pt) => pt.kind === 'flash');
  assert.ok(flash, 'timed-out m79 must produce explosion flash');
  assert.equal(flash!.sparkStyle, 17, 'timed-out m79 must use fragnade flashStyle 17 instead of m79 flashStyle 12');

  clearCustomMaps();
});

test('ExplosionHit applies HitSpray bink even when victim invulnTimer > 0', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('exp_bink_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'exp_bink_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'barrett', secondaryWeapon: 'colt' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.x = 400;
  me.y = 400;
  me.skeleton = createGostekSkeleton(me.x, me.y, me.facing);
  me.invulnTimer = 100;
  me.binkAccum = 0;

  eng.bullets.push({
    id: 5002,
    style: 'fragnade',
    weaponId: 'fragnade',
    ownerId: 999,
    ownerTeam: 2,
    x: 405,
    y: 400,
    startX: 405,
    startY: 400,
    vx: 0,
    vy: 0,
    hitMultiply: 1550,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0,
    bink: 0,
    baseSpeed: 0,
    drag: 1,
    timeout: 1,
    maxTimeout: 100,
    bounces: 0,
    trail: [],
  });

  eng.step(makeEmptyInput());
  assert.ok(me.binkAccum > 0, 'explosion near invulnerable player must still apply HitSpray binkAccum');

  clearCustomMaps();
});

test('AI pissedOff clears on visible enemy target under friendlyFire regardless of attacker team', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('ai_pissed_test');
  registerCustomMap(map);

  setLoadedBotsForTest([parseBotFile(makeBotIni({ name: 'TestBot', favourite: 'AK-74', secondary: 'USSOCOM', accuracy: 5 }))]);
  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'ai_pissed_test', mode: 'tm', playerTeam: 1, friendlyFire: true, botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'colt' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.x = 100;
  me.y = 450;
  me.skeleton = createGostekSkeleton(me.x, me.y, me.facing);

  const botAlpha = eng.spawnBot(0, 1)!;
  botAlpha.x = 380;
  botAlpha.y = 450;
  botAlpha.skeleton = createGostekSkeleton(botAlpha.x, botAlpha.y, botAlpha.facing);
  const enemyBravo = eng.spawnBot(0, 2)!;
  enemyBravo.x = 420;
  enemyBravo.y = 450;
  enemyBravo.skeleton = createGostekSkeleton(enemyBravo.x, enemyBravo.y, enemyBravo.facing);
  botAlpha.bot.pissedOff = enemyBravo.id;

  eng.step(makeEmptyInput());
  assert.equal(botAlpha.bot.pissedOff, 0, 'pissedOff must clear when friendlyFire=true and visible enemy target exists');

  clearCustomMaps();
});

test('/sv_respawntime parses ticks in range 0..9999 instead of capping at 60 seconds', () => {
  clearCustomMaps();
  const map = makeFlatTestMap('cmd_respawn_test');
  registerCustomMap(map);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'cmd_respawn_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'ak74', secondaryWeapon: 'colt' });
  eng.sendChatOrCommand('/sv_respawntime 300');
  assert.equal(eng.config.respawnTimeSec, 300 / TICK_RATE, '/sv_respawntime 300 must equal 5 seconds (300 ticks)');
  assert.ok(SURVIVAL_RESPAWNTIME > 0);

  clearCustomMaps();
});

test('Util.pas ColorToHex 8-digit nibble shift, PMS inactive waypoint slot preservation, and FilterSpritesByDistance sorting', () => {
  // 1. Util.pas:154-162 ColorToHex: $11223344 -> $FF332211 -> '#332211'
  const parsed8 = parseBotFile(
    makeBotIni({ name: 'Hex8Bot', color1: '$11223344', color2: '$0000FF00' }),
    'Hex8Bot.bot'
  );
  assert.equal(parsed8.shirt, '#332211');

  // 2. PMS inactive waypoint slot preservation keeps 1-based connection indices aligned
  const syn = buildSyntheticPms();
  const synExt = new Uint8Array(syn.byteLength + 112);
  synExt.set(new Uint8Array(syn), 0);
  const wpCountOff = syn.byteLength - 2 * 112 - 4;
  const dvExt = new DataView(synExt.buffer);
  dvExt.setInt32(wpCountOff, 3, true);
  // Shift original slot 2 -> slot 3, make slot 2 inactive, and point slot 1 connection to 3
  const slot1Off = wpCountOff + 4;
  const slot2Off = slot1Off + 112;
  const slot3Off = slot2Off + 112;
  synExt.copyWithin(slot3Off, slot2Off, slot2Off + 112);
  synExt.fill(0, slot2Off, slot2Off + 112);
  dvExt.setInt32(slot1Off + 32, 3, true);
  const parsedWpMap = parsePmsFile(synExt.buffer, 'wp_slot_test.pms');
  assert.equal(parsedWpMap.map.waypoints?.length, 3);
  assert.equal(parsedWpMap.map.waypoints?.[0].active, true);
  assert.equal(parsedWpMap.map.waypoints?.[1].active, false);
  assert.equal(parsedWpMap.map.waypoints?.[2].active, true);
  assert.deepEqual(parsedWpMap.map.waypoints?.[0].connections, [3]);
  clearCustomMaps();

  const flat = makeFlatTestMap('filter_dist_test');
  flat.waypoints = [
    { id: 1, active: true, x: 200, y: 450, left: false, right: true, up: false, down: false, jet: false, pathNum: 1, connections: [3] },
    { id: 2, active: false, x: 0, y: 0, left: false, right: false, up: false, down: false, jet: false, pathNum: 1, connections: [] },
    { id: 3, active: true, x: 600, y: 450, left: false, right: false, up: false, down: false, jet: false, pathNum: 1, connections: [] },
  ];
  registerCustomMap(flat);

  const eng = new SoldatEngine(
    { ...DEFAULT_CONFIG, mapId: 'filter_dist_test', mode: 'dm', botCount: 0 },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'eagle', secondaryWeapon: 'colt' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  me.x = 215;
  me.y = 450;
  me.vest = 0;
  me.health = 150;
  me.invulnTimer = 0;
  me.skeleton = createGostekSkeleton(me.x, me.y, 1);

  const ragSk = createGostekSkeleton(205, 450, 1);
  for (let i = 1; i <= 16; i++) {
    ragSk.pos[i].x = 205;
    ragSk.pos[i].y = 450;
    ragSk.oldPos[i].x = 205;
    ragSk.oldPos[i].y = 450;
  }
  eng.ragdolls.push({
    id: 5001,
    x: 205,
    y: 450,
    vx: 0,
    vy: 0,
    rot: 0,
    vrot: 0,
    team: 2,
    shirtColor: '#3131df',
    pantsColor: '#ff0000',
    skinColor: '#e6b478',
    hairColor: '#000000',
    headStyle: 'none',
    helmetOn: false,
    life: 0,
    maxLife: 900,
    onGround: false,
    brutal: false,
    skeleton: ragSk,
  });

  // Shot from x=200 with vx=20 sweeps [200, 220] across corpse at x=205 before live player at x=215 -> corpse slows velocity by 0.9 first
  eng.bullets = [{
    id: 9901,
    ownerId: me.id + 99,
    ownerTeam: 3,
    weaponId: 'eagle',
    style: 'plain',
    x: 200,
    y: 450,
    px: 200,
    py: 450,
    startX: 200,
    startY: 450,
    hitSpotX: 200,
    hitSpotY: 450,
    degradeCount: 0,
    vx: 20,
    vy: 0,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0,
    bink: 0,
    baseSpeed: 20,
    drag: 1,
    timeout: 60,
    maxTimeout: 60,
    bounces: 0,
    trail: [],
  }];
  eng.step(makeEmptyInput());
  assert.ok(me.health < 150, 'Bullet passing corpse must still hit live player behind it');
  const expectedDmg = Math.hypot(20 * BULLET_DAMPING, BULLET_GRAVITY_MULTIPLIER * GRAVITY) * 0.9;
  assert.ok(
    Math.abs(150 - me.health - expectedDmg) < 0.05,
    `Expected corpse 0.9x slowdown before hitting live player (expected ~${expectedDmg.toFixed(2)}, got dmg ${(150 - me.health).toFixed(2)})`
  );

  clearCustomMaps();
});

test('OpenSoldat menu Cvar.pas parity: defaults, teamColors, and 0=No Limit for timeLimitSec and scoreLimit', () => {
  assert.equal(DEFAULT_CONFIG.survivalClearWeapons, false);
  assert.equal(DEFAULT_CONFIG.teamColors, true);
  assert.equal(DEFAULT_CONFIG.bonusColors, true);
  assert.equal(DEFAULT_CONFIG.renderBackground, true);
  assert.equal(DEFAULT_CONFIG.textureFilter, 2);
  assert.equal(DEFAULT_CONFIG.renderUi, true);
  assert.equal(DEFAULT_CONFIG.kitsCollide, false);
  assert.equal(DEFAULT_CONFIG.balanceTeams, false);
  assert.equal(DEFAULT_CONFIG.botBalance, false);
  assert.equal(DEFAULT_CONFIG.animations, true);
  assert.equal(DEFAULT_CONFIG.sniperLine, false);

  registerCustomMap(makeFlatTestMap('menu_cvar_test'));
  const eng = new SoldatEngine(
    {
      ...DEFAULT_CONFIG,
      mapId: 'menu_cvar_test',
      mode: 'ctf',
      botCount: 0,
      playerTeam: 1,
      shirtColor: '#123456',
      teamColors: false,
      timeLimitSec: 0,
      scoreLimit: 0,
      sniperLine: true,
      uiSniperLine: false,
      balanceTeams: true,
      botBalance: true,
    },
    () => {}
  );
  eng.startMatch({ primaryWeapon: 'eagle', secondaryWeapon: 'knife' });
  const me = eng.players.find((p) => p.id === eng.myPlayerId)!;
  assert.equal(me.shirtColor, '#123456', 'sv_teamcolors=False must preserve custom shirtColor on team modes');
  assert.equal(eng.svSniperLine, true);
  assert.equal(eng.uiSniperLine, false, 'Explicit uiSniperLine=false must override sv_sniperline inheritance');
  assert.equal(eng.getHudSnapshot().timeLimitSec, 0);

  eng.alphaScore = 5;
  eng.step(makeEmptyInput());
  assert.equal(eng.phase, 'playing', 'sv_timelimit=0 and sv_ctf_limit=0 must not end the match');

  // Exact Sprites.pas:3904 balance check with bots included:
  // Alpha=1(me), Bravo=1(bot) -> switching to Bravo blocked (1 >= 1)
  eng.sendChatOrCommand('/addbot2');
  eng.sendChatOrCommand('/cl_player_team 2');
  assert.equal(me.team, 1, 'sv_balanceteams + sv_botbalance must block joining Bravo at 1v1');
  // Alpha=2(me+bot), Bravo=1(bot) -> switching to Bravo allowed (1 < 2)
  eng.sendChatOrCommand('/addbot1');
  eng.sendChatOrCommand('/cl_player_team 2');
  assert.equal(me.team, 2, 'sv_balanceteams + sv_botbalance must allow joining smaller team at 2v1');

  // sv_kits_collide bullet push & explosion push
  const kitSk = createBoxSkeleton(300, 400, 'medkit');
  const kit: PickupItem = {
    id: 7001,
    kind: 'medkit',
    x: 300,
    y: 400,
    spawnX: 300,
    spawnY: 400,
    active: true,
    respawnTimer: 0,
    staticType: true,
    skeleton: kitSk,
  };
  eng.pickups = [kit];
  const origKitX = kitSk.pos[1].x;
  eng.setConfig({ kitsCollide: false });
  eng.bullets = [{
    id: 7101,
    ownerId: me.id,
    ownerTeam: me.team,
    weaponId: 'eagle',
    style: 'plain',
    x: 290,
    y: 400,
    px: 290,
    py: 400,
    startX: 290,
    startY: 400,
    hitSpotX: 290,
    hitSpotY: 400,
    degradeCount: 0,
    vx: 20,
    vy: 0,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0.5,
    bink: 0,
    baseSpeed: 20,
    drag: 1,
    timeout: BULLET_TIMEOUT - 5,
    maxTimeout: BULLET_TIMEOUT,
    bounces: 0,
    trail: [],
  }];
  eng.step(makeEmptyInput());
  assert.equal(kit.staticType, true, 'kitsCollide=false must not push medkit on bullet hit');

  eng.setConfig({ kitsCollide: true });
  kit.staticType = true;
  kitSk.pos[1].x = origKitX;
  kitSk.pos[1].y = 400;
  kitSk.oldPos[1].x = origKitX;
  kitSk.oldPos[1].y = 400;
  kitSk.pos[2].x = origKitX + 10;
  kitSk.pos[2].y = 400;
  kitSk.oldPos[2].x = origKitX + 10;
  kitSk.oldPos[2].y = 400;
  eng.bullets = [{
    id: 7102,
    ownerId: me.id,
    ownerTeam: me.team,
    weaponId: 'eagle',
    style: 'plain',
    x: 290,
    y: 400,
    px: 290,
    py: 400,
    startX: 290,
    startY: 400,
    hitSpotX: 290,
    hitSpotY: 400,
    degradeCount: 0,
    vx: 20,
    vy: 0,
    hitMultiply: 1,
    modHead: 1,
    modChest: 1,
    modLegs: 1,
    push: 0.5,
    bink: 0,
    baseSpeed: 20,
    drag: 1,
    timeout: BULLET_TIMEOUT - 5,
    maxTimeout: BULLET_TIMEOUT,
    bounces: 0,
    trail: [],
  }];
  eng.step(makeEmptyInput());
  assert.equal(kit.staticType, false, 'kitsCollide=true must wake and push medkit on bullet hit');

  // sv_survivalmode_clearweapons=true clears droppedWeapons on survival round reset
  eng.startMatch({ mode: 'dm', survival: true, survivalClearWeapons: true, botCount: 0 });
  eng.droppedWeapons.push({
    id: 8801,
    weaponId: 'ak74',
    ammo: 30,
    x: 300,
    y: 450,
    vx: 0,
    vy: 0,
    rot: 0,
    life: 600,
    skeleton: createRifleSkeleton(300, 450, 'ak74', 0, 0, 1, 0, false),
  });
  eng.survivalResetTimer = 1;
  eng.step(makeEmptyInput());
  assert.equal(eng.droppedWeapons.length, 0, 'sv_survivalmode_clearweapons=true must clear droppedWeapons on round reset');
  clearCustomMaps();
});

test('/sv_gamemode scoreLimits, ragdoll hair/chain, maxParticles=0 weather, kitsCollide explode', () => {
  clearCustomMaps();
  registerCustomMap(makeFlatTestMap('audit_settings_test'));
  const eng = new SoldatEngine({
    ...DEFAULT_CONFIG,
    mapId: 'audit_settings_test',
    mode: 'ctf',
    scoreLimit: 10,
    modeScoreLimits: { dm: 42, ctf: 10 },
    hairStyle: 3,
    chainStyle: 2,
    weatherEffects: true,
    maxParticles: 0,
    kitsCollide: true,
    botCount: 0,
  }, () => {});
  eng.map.theme.weather = 'rain';
  eng.startMatch();

  // 1. /sv_gamemode 0 (DM) applies saved modeScoreLimits.dm = 42; /sv_gamemode 2 (TM) falls back to 60
  eng.sendChatOrCommand('/sv_gamemode 0');
  assert.equal(eng.config.mode, 'dm');
  assert.equal(eng.config.scoreLimit, 42, '/sv_gamemode must apply saved modeScoreLimits');
  eng.sendChatOrCommand('/sv_gamemode 2');
  assert.equal(eng.config.mode, 'tm');
  assert.equal(eng.config.scoreLimit, 60, '/sv_gamemode must fall back to canonical mode limit when unset');

  // 2. Ragdoll preserves hairStyle and chainStyle on death
  const me = eng.getMyPlayer()!;
  assert.equal(me.hairStyle, 3);
  assert.equal(me.chainStyle, 2);
  eng.sendChatOrCommand('/kill');
  assert.equal(eng.ragdolls.length >= 1, true, '/kill must create a ragdoll');
  const rag = eng.ragdolls[eng.ragdolls.length - 1];
  assert.equal(rag.hairStyle, 3, 'ragdoll must preserve hairStyle');
  assert.equal(rag.chainStyle, 2, 'ragdoll must preserve chainStyle');

  // 3. maxParticles=0 suppresses weather particles on step (even on rain map)
  eng.particles = [];
  for (let i = 0; i < 40; i++) {
    eng.step(makeEmptyInput());
  }
  assert.equal(eng.particles.length, 0, 'maxParticles=0 must emit no weather particles');

  // 4. kitsCollide wakes and pushes medkit on explode()
  const kitSk = createBoxSkeleton(300, 400, 'medkit');
  eng.pickups = [{
    id: 9901,
    kind: 'medkit',
    x: 300,
    y: 400,
    spawnX: 300,
    spawnY: 400,
    active: true,
    respawnTimer: 0,
    staticType: true,
    skeleton: kitSk,
    bobOffset: 0,
  }];
  eng.setConfig({ kitsCollide: false });
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(320, 400, 90, 1, me.id, 'fragnade', false);
  assert.equal(eng.pickups[0].staticType, true, 'kitsCollide=false must not wake medkit on explosion');

  eng.setConfig({ kitsCollide: true });
  (eng as unknown as { explode: (...args: unknown[]) => void }).explode(320, 400, 90, 1, me.id, 'fragnade', false);
  assert.equal(eng.pickups[0].staticType, false, 'kitsCollide=true must wake and push medkit on explosion');
  clearCustomMaps();
});

test('sniperline commands sync config', () => {
  clearCustomMaps();
  registerCustomMap(makeFlatTestMap('sniperline_cmd_test'));
  const eng = new SoldatEngine({
    ...DEFAULT_CONFIG,
    mapId: 'sniperline_cmd_test',
    mode: 'ctf',
    botCount: 0,
  }, () => {});
  eng.startMatch();

  // Console commands /sv_sniperline and /ui_sniperline must keep eng.config in sync
  eng.sendChatOrCommand('/sv_sniperline 1');
  eng.sendChatOrCommand('/ui_sniperline 1');
  assert.equal(eng.config.sniperLine, true);
  assert.equal(eng.config.uiSniperLine, true);
  eng.sendChatOrCommand('/ui_sniperline 0');
  assert.equal(eng.config.uiSniperLine, false);
  clearCustomMaps();
});

test('Spectator Mode skips local spawn, supports player picker, Auto action priority, and drag pan', () => {
  clearCustomMaps();
  registerCustomMap(makeFlatTestMap('spectator_mode_test'));
  setLoadedBotsForTest([
    parseBotFile(makeBotIni({ name: 'IdleBot', favourite: 'AK-74', secondary: 'USSOCOM', accuracy: 5 })),
    parseBotFile(makeBotIni({ name: 'FlagBot', favourite: 'AK-74', secondary: 'USSOCOM', accuracy: 5 })),
  ]);
  const eng = new SoldatEngine({
    ...DEFAULT_CONFIG,
    mapId: 'spectator_mode_test',
    mode: 'ctf',
    spectatorMode: true,
    botCount: 0,
  }, () => {});
  eng.startMatch();

  assert.equal(eng.myPlayerId, -1, 'spectatorMode must not spawn local player');
  assert.equal(eng.isSpectating(), true, 'isSpectating() must return true');
  assert.equal(eng.players.length, 0);

  // Add two bots directly: idle bot A vs flag-carrying bot B
  const botA = eng.spawnBot(0, 1)!;
  botA.x = 300;
  botA.y = 450;
  botA.skeleton = createGostekSkeleton(botA.x, botA.y, botA.facing);
  const botB = eng.spawnBot(1, 2)!;
  botB.x = 700;
  botB.y = 450;
  botB.skeleton = createGostekSkeleton(botB.x, botB.y, botB.facing);
  botB.carryingFlag = 1;

  // Auto action camera should prefer FlagBot
  eng.camera.x = 200;
  eng.setSpectateTarget(null);
  const startCamX = eng.camera.x;
  eng.step(makeEmptyInput());
  assert.ok(eng.camera.x > startCamX, 'Auto camera must slide smoothly toward action/flag-carrying bot');
  assert.equal(eng.getHudSnapshot().spectateTargetName, 'FlagBot');

  // Explicit selection + cycle
  eng.setSpectateTarget(botA.id);
  assert.equal(eng.getHudSnapshot().spectateTargetId, botA.id);
  assert.equal(eng.getHudSnapshot().spectateTargetName, 'IdleBot');
  eng.cycleSpectateTarget(1);
  assert.equal(eng.getHudSnapshot().spectateTargetId, botB.id);

  // Drag pan shifts camera target smoothly and reset clears it
  eng.camera.zoom = 1;
  eng.addSpectatePan(120, -40);
  assert.equal(eng.spectatePanX, 120);
  assert.equal(eng.spectatePanY, -40);
  assert.equal(eng.getHudSnapshot().spectatePanned, true);
  eng.resetSpectatePan();
  assert.equal(eng.spectatePanX, 0);
  assert.equal(eng.spectatePanY, 0);
  assert.equal(eng.getHudSnapshot().spectatePanned, false);
  clearCustomMaps();
});

test('Animated scenery r_animations parity', () => {
  // 1. Animated scenery frame picking (client/MapGraphics.pas:892-904)
  const fakeCanvas0 = {} as HTMLCanvasElement;
  const fakeCanvas1 = {} as HTMLCanvasElement;
  const fakeCanvas2 = {} as HTMLCanvasElement;
  const anim: AnimatedScenery = {
    frames: [
      { canvas: fakeCanvas0, delayCs: 10 }, // 0.10s
      { canvas: fakeCanvas1, delayCs: 20 }, // 0.20s
      { canvas: fakeCanvas2, delayCs: 30 }, // 0.30s
    ],
    totalDelayCs: 60, // 0.60s cycle
    width: 32,
    height: 32,
  };

  // At t=0.05s (5cs), should pick frame 0
  const pick0 = pickAnimatedSceneryFrame(anim, 0.05, true);
  assert.equal(pick0.frameIndex, 0);
  assert.equal(pick0.frame, fakeCanvas0);

  // At t=0.20s (20cs), should pick frame 1 (10cs <= 20cs < 30cs)
  const pick1 = pickAnimatedSceneryFrame(anim, 0.20, true);
  assert.equal(pick1.frameIndex, 1);
  assert.equal(pick1.frame, fakeCanvas1);

  // At t=0.45s (45cs), should pick frame 2
  const pick2 = pickAnimatedSceneryFrame(anim, 0.45, true);
  assert.equal(pick2.frameIndex, 2);
  assert.equal(pick2.frame, fakeCanvas2);

  // At t=0.65s (65cs -> wraps to 5cs), should wrap cleanly back to frame 0
  const pickWrap = pickAnimatedSceneryFrame(anim, 0.65, true);
  assert.equal(pickWrap.frameIndex, 0);

  // When animations is disabled (r_animations false), always stay on frame 0
  const pickDisabled = pickAnimatedSceneryFrame(anim, 0.45, false);
  assert.equal(pickDisabled.frameIndex, 0);

  // /r_animations 0 console command disables scenery animation
  clearCustomMaps();
  registerCustomMap(makeFlatTestMap('anim_test_map'));
  try {
    const eng = new SoldatEngine({
      ...DEFAULT_CONFIG,
      mapId: 'anim_test_map',
      mode: 'ctf',
    }, () => {});
    eng.startMatch();
    eng.sendChatOrCommand('/r_animations 0');
    assert.equal(eng.config.animations, false);
  } finally {
    clearCustomMaps();
  }
});

test('Map polygon 3-corner barycentric vertex shading, alpha fading, and opaque seam sealing', () => {
  assert.deepEqual(parseCssRgba('rgb(12, 34, 56)'), [12, 34, 56, 255]);
  assert.deepEqual(parseCssRgba('rgba(200, 100, 50, 0.50)'), [200, 100, 50, 128]);
  assert.deepEqual(parseCssRgba('#1a2b3c'), [0x1a, 0x2b, 0x3c, 255]);

  // Two neighboring triangles share vertices A and B in different vertex orderings:
  // Tri 1 = (A, B, C), Tri 2 = (B, D, A). Midpoint along shared edge A-B must yield identical RGBA.
  const cA = parseCssRgba('rgba(240, 120, 60, 1.00)');
  const cB = parseCssRgba('rgba(40, 200, 180, 0.20)');
  const cC = parseCssRgba('rgb(10, 20, 30)');
  const cD = parseCssRgba('rgb(255, 255, 255)');

  // Exact corner sampling
  assert.deepEqual(sampleBarycentricVertexColor(cA, cB, cC, 0, 0), cA);
  assert.deepEqual(sampleBarycentricVertexColor(cA, cB, cC, 1, 0), cB);
  assert.deepEqual(sampleBarycentricVertexColor(cA, cB, cC, 0, 1), cC);

  // Shared edge midpoint (A-B): in Tri 1 u=0.5, v=0; in Tri 2 (B, D, A) B is 0, A is v=1 -> u=0, v=0.5
  const midTri1 = sampleBarycentricVertexColor(cA, cB, cC, 0.5, 0);
  const midTri2 = sampleBarycentricVertexColor(cB, cD, cA, 0, 0.5);
  assert.deepEqual(midTri1, midTri2);
  assert.deepEqual(midTri1, [140, 160, 120, 153]);

  // Render test with opaque vs alpha-fading polygons in headless mock canvas context
  clearCustomMaps();
  const baseMap = makeFlatTestMap('poly_seam_render_test');
  const shadedMap: MapDef = {
    ...baseMap,
    polys: [
      {
        points: [
          { x: 0, y: 400 },
          { x: 200, y: 400 },
          { x: 100, y: 500 },
        ],
        type: 'normal',
        fill: 'rgb(120, 120, 120)',
        vertexColors: ['rgb(200, 200, 200)', 'rgb(80, 80, 80)', 'rgb(40, 40, 40)'],
      },
      {
        points: [
          { x: 0, y: 360 },
          { x: 200, y: 360 },
          { x: 100, y: 400 },
        ],
        type: 'backgroundTransition',
        fill: 'rgba(200, 200, 200, 0.33)',
        vertexColors: ['rgba(200, 200, 200, 0.00)', 'rgba(200, 200, 200, 0.00)', 'rgb(200, 200, 200)'],
      },
    ],
  };
  registerCustomMap(shadedMap);
  try {
    const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'poly_seam_render_test', renderUi: false }, () => {});
    eng.startMatch();
    eng.camera.x = 100;
    eng.camera.y = 410;
    eng.camera.zoom = 1;
    let fillCount = 0;
    let strokeCount = 0;
    const noop = () => {};
    const mockCtx = {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      rotate: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      fillRect: noop,
      arc: noop,
      fillText: noop,
      measureText: () => ({ width: 20 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      fill: () => { fillCount++; },
      stroke: () => { strokeCount++; },
      imageSmoothingEnabled: true,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
    } as unknown as CanvasRenderingContext2D;

    renderGame(mockCtx, eng, 800, 600, 400, 300, 1);
    assert.ok(fillCount >= 2, 'Both opaque and alpha transition polys must render');
    assert.equal(strokeCount, 1, 'Only the opaque polygon should emit a seam seal stroke (alpha transition polys must not double-stroke edges)');
  } finally {
    clearCustomMaps();
  }
});

test('smod reading preserves indexed 32-bit TGA palette alpha and weapons.ini [Info] # or // values', () => {
  // weapons.ini with # and // inside [Info] Name/Version must parse cleanly
  const ini = parseWeaponsIni(
    '[Info]\nName=#1 Mod // v2\nVersion=#2\n; comment\n[Desert Eagles]\nAmmo=8\n'
  );
  assert.equal(ini.eagle?.ammo, 8);

  // Indexed 8-bit TGA with 32-bit RGBA palette must preserve real alpha and near-key pixels
  const origDocument = (globalThis as unknown as { document?: unknown }).document;
  const origImageData = (globalThis as unknown as { ImageData?: unknown }).ImageData;
  let lastRgba: Uint8ClampedArray | null = null;
  (globalThis as unknown as { ImageData: unknown }).ImageData = class {
    data: Uint8ClampedArray;
    constructor(data: Uint8ClampedArray) {
      this.data = data;
    }
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        putImageData: (img: { data: Uint8ClampedArray }) => {
          lastRgba = new Uint8ClampedArray(img.data);
        },
      }),
    }),
  };
  try {
    // 2x1 uncompressed indexed TGA (imageType=1), 32-bit BGRA palette (colorMapDepth=32)
    const tgaLime = new Uint8Array(18 + 8 + 2);
    tgaLime[1] = 1; // colorMapType = 1
    tgaLime[2] = 1; // imageType = 1
    tgaLime[5] = 2; // colorMapLength = 2
    tgaLime[7] = 32; // colorMapDepth = 32 (BGRA)
    tgaLime[12] = 2;
    tgaLime[14] = 1;
    tgaLime[16] = 8; // 8-bit index
    tgaLime[17] = 0x20;
    // Entry 0: near-lime opaque (B=8,G=245,R=8,A=255) — must stay opaque because palette has real alpha
    // Entry 1: pure lime opaque (B=0,G=255,R=0,A=255) — must become transparent
    tgaLime.set([8, 245, 8, 255, 0, 255, 0, 255], 18);
    tgaLime.set([0, 1], 26);
    assert.ok(decodeTgaToCanvas(tgaLime.buffer, 'lime'));
    assert.deepEqual(Array.from(lastRgba!), [8, 245, 8, 255, 0, 255, 0, 0]);

    // Exact client/Gfx.pas:2329-2342 ApplyColorKey:
    // Entry 0: dark semi-transparent (B=2,G=2,R=2,A=128) — stays A=128 (doesn't equal FF000000)
    // Entry 1: pure black opaque (B=0,G=0,R=0,A=255) — becomes A=0 (equals FF000000)
    const tgaBlack = tgaLime.slice();
    tgaBlack.set([2, 2, 2, 128, 0, 0, 0, 255], 18);
    assert.ok(decodeTgaToCanvas(tgaBlack.buffer, 'black'));
    assert.deepEqual(Array.from(lastRgba!), [2, 2, 2, 128, 0, 0, 0, 0]);
  } finally {
    (globalThis as unknown as { document?: unknown }).document = origDocument;
    (globalThis as unknown as { ImageData?: unknown }).ImageData = origImageData;
  }
});

test('smod fixes: weaponnames.txt mapping, TIniFile comment rules, sfx relative keys, and import error/order persistence', async () => {
  // 1. parseWeaponNamesTxt follows Client.pas:379-380 & WeaponNumExternalToInternal
  const namesTxt = [
    'Custom Colt',
    'Custom Deagle',
    'Custom MP5',
    'Custom AK',
    'Custom Steyr',
    'Custom Spas',
    'Custom Ruger',
    'Custom M79',
    'Custom Barrett',
    'Custom Minimi',
    'Custom Minigun',
    'Custom Flamer',
    'Custom Bow',
    'Custom FlameBow',
    'Custom Knife',
    'Custom Saw',
    'Custom LAW',
  ].join('\n');
  const parsedNames = parseWeaponNamesTxt(namesTxt);
  assert.equal(parsedNames.colt, 'Custom Colt');
  assert.equal(parsedNames.flamer, 'Custom Flamer');
  assert.equal(parsedNames.bow, 'Custom Bow');
  assert.equal(parsedNames.bow2, 'Custom FlameBow');
  assert.equal(parsedNames.knife, 'Custom Knife');
  assert.equal(parsedNames.chainsaw, 'Custom Saw');
  assert.equal(parsedNames.law, 'Custom LAW');
  assert.equal(classifyAssetPathForTest('txt/weaponnames.txt'), 'weaponNames');
  assert.equal(classifyAssetPathForTest('other/weaponnames.txt'), null);

  // 2. parseModIni preserves # and // inside paths/values matching Pascal TIniFile
  const modParsed = parseModIni('; comment\n[SCALE]\nweapons-gfx/a#1.png=2.5\nweapons-gfx/b//c.png=3\n');
  assert.equal(modParsed.scales['weapons-gfx/a#1.png'], 2.5);
  assert.equal(modParsed.scales['weapons-gfx/b//c.png'], 3);

  // 3. Import order, distinct sfx/ subpath keys, weaponnames.txt override, and error reporting
  const prevIdb = (globalThis as unknown as { indexedDB?: unknown }).indexedDB;
  const savedRows: Array<{ path: string; order?: number }> = [];
  (globalThis as unknown as { indexedDB: unknown }).indexedDB = {
    open: () => {
      const req: Record<string, unknown> = {
        result: {
          objectStoreNames: { contains: () => true },
          transaction: () => {
            const tx: Record<string, unknown> = {
              objectStore: () => ({
                put: (r: { path: string; order?: number }) => {
                  savedRows.push(r);
                },
                clear: () => {
                  savedRows.length = 0;
                  const r: Record<string, unknown> = {};
                  queueMicrotask(() => (r.onsuccess as (() => void) | undefined)?.());
                  return r;
                },
              }),
            };
            queueMicrotask(() => (tx.oncomplete as (() => void) | undefined)?.());
            return tx;
          },
          close: () => {},
        },
      };
      queueMicrotask(() => (req.onsuccess as (() => void) | undefined)?.());
      return req;
    },
  };
  try {
    await clearAssetPack();
    const baseZip = new JSZip();
    baseZip.file('base/weapons.ini', '[Info]\nName=Base\nVersion=1.0\n[AK-74]\nAmmo=30\n');
    baseZip.file('base/txt/weaponnames.txt', namesTxt);
    baseZip.file('base/sfx/test.wav', new Uint8Array([1, 2, 3, 4]));
    baseZip.file('base/sfx/radio/test.wav', new Uint8Array([5, 6, 7, 8]));
    baseZip.file('base/configs/bots/bad.bot', 'broken bot');
    baseZip.file('base/docs/readme.txt', 'unsupported');
    const baseBytes = await baseZip.generateAsync({ type: 'uint8array' });
    const baseFile = {
      name: 'base.smod',
      arrayBuffer: async () => baseBytes.buffer.slice(baseBytes.byteOffset, baseBytes.byteOffset + baseBytes.byteLength),
    } as unknown as File;

    const modZip = new JSZip();
    // Alphabetically before "base/" to verify persisted order tracks import sequence
    modZip.file('alpha_mod/weapons.ini', '[Info]\nName=AlphaMod\nVersion=1.0\n[AK-74]\nAmmo=55\n');
    const modBytes = await modZip.generateAsync({ type: 'uint8array' });
    const modFile = {
      name: 'alpha_mod.smod',
      arrayBuffer: async () => modBytes.buffer.slice(modBytes.byteOffset, modBytes.byteOffset + modBytes.byteLength),
    } as unknown as File;

    const r1 = await importGameFiles([baseFile]);
    const r2 = await importGameFiles([modFile]);
    assert.equal(r1.imported, 4);
    assert.equal(r1.skipped, 2); // bad.bot + readme.txt
    assert.equal(r1.errors.length, 1);
    assert.ok(r1.errors[0].includes('bad.bot'));
    assert.equal(r2.imported, 1);
    assert.equal(getAssetSummary().soundCount, 2, 'sfx/test.wav and sfx/radio/test.wav must not collide');
    assert.equal(getAssetSummary().hasWeaponNames, true);
    assert.equal(getWeaponDef('ak74', false).name, 'Custom AK');
    assert.equal(getWeaponDef('law', false).name, 'Custom LAW');
    assert.equal(getWeaponDef('ak74', false).ammo, 55);

    const baseIniRec = savedRows.find((r) => r.path === 'base/weapons.ini');
    const modIniRec = savedRows.find((r) => r.path === 'alpha_mod/weapons.ini');
    assert.ok(baseIniRec && modIniRec);
    assert.ok(modIniRec!.order! > baseIniRec!.order!, 'Later imported mod must get higher persisted order than base');
  } finally {
    await clearAssetPack();
    registerTestGostekFixtures();
    (globalThis as unknown as { indexedDB?: unknown }).indexedDB = prevIdb;
  }
});

test('smod error reporting covers po/poa/images/quota, counts textures/edges, and wires active OpenSoldat sounds', async () => {
  // 1. Corrupt .po, .poa, image and IndexedDB quota failure report into errors[]
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const prevImageData = (globalThis as unknown as { ImageData?: unknown }).ImageData;
  const prevIdb = (globalThis as unknown as { indexedDB?: unknown }).indexedDB;
  const prevUrl = (globalThis as unknown as { URL?: unknown }).URL;
  const prevHtmlImg = (globalThis as unknown as { HTMLImageElement?: unknown }).HTMLImageElement;

  const makeValidTga = () => {
    const b = new Uint8Array(18 + 4);
    b[2] = 2;
    b[12] = 1;
    b[14] = 1;
    b[16] = 32;
    b[17] = 0x20;
    b.set([10, 20, 30, 255], 18);
    return b;
  };

  (globalThis as unknown as { HTMLImageElement: unknown }).HTMLImageElement = class {};
  (globalThis as unknown as { ImageData: unknown }).ImageData = class {
    data: Uint8ClampedArray;
    constructor(data: Uint8ClampedArray) {
      this.data = data;
    }
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: () => {},
        putImageData: () => {},
      }),
    }),
  };
  (globalThis as unknown as { URL: unknown }).URL = {
    createObjectURL: () => 'blob:mock',
    revokeObjectURL: () => {},
  };
  (globalThis as unknown as { indexedDB: unknown }).indexedDB = {
    open: () => {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        req.error = new Error('QuotaExceededError');
        (req.onerror as (() => void) | undefined)?.();
      });
      return req;
    },
  };

  try {
    await clearAssetPack();
    const zip = new JSZip();
    zip.file('textures/edges/grass-edge.tga', makeValidTga());
    zip.file('textures/bad.tga', new Uint8Array([0, 0, 0])); // truncated -> decode fails
    zip.file('objects/empty.po', 'ENDFILE\n');
    zip.file('anims/empty.poa', 'ENDFILE\n');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const file = {
      name: 'err_test.smod',
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    } as unknown as File;

    const res = await importGameFiles([file]);
    assert.equal(res.imported, 1);
    assert.equal(res.skipped, 3);
    assert.equal(getAssetSummary().textureCount, 1, 'textures/edges/* must be counted in textureCount');
    assert.ok(res.errors.some((e) => e.includes('bad.tga')));
    assert.ok(res.errors.some((e) => e.includes('empty.po')));
    assert.ok(res.errors.some((e) => e.includes('empty.poa')));
    assert.ok(res.errors.some((e) => e.includes('Storage save failed')));
  } finally {
    await clearAssetPack();
    registerTestGostekFixtures();
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
    (globalThis as unknown as { ImageData?: unknown }).ImageData = prevImageData;
    (globalThis as unknown as { indexedDB?: unknown }).indexedDB = prevIdb;
    (globalThis as unknown as { URL?: unknown }).URL = prevUrl;
    (globalThis as unknown as { HTMLImageElement?: unknown }).HTMLImageElement = prevHtmlImg;
  }

  // 2. Active OpenSoldat sounds are called in engine.ts
  const calls: string[] = [];
  const origWermusic = sound.playRespawnMusic.bind(sound);
  const origSignal = sound.playSignal.bind(sound);
  const origScope = sound.playScope.bind(sound);
  const origScopeRun = sound.playScopeRun.bind(sound);
  const origScopeBack = sound.playScopeBack.bind(sound);
  sound.playRespawnMusic = () => { calls.push('wermusic'); };
  sound.playSignal = () => { calls.push('signal'); };
  sound.playScope = () => { calls.push('scope'); };
  sound.playScopeRun = () => { calls.push('scoperun'); };
  sound.playScopeBack = () => { calls.push('scopeback'); };
  try {
    registerCustomMap({
      id: 'snd_test_map',
      name: 'Sound Test',
      subtitle: 'test',
      modes: ['dm'],
      width: 2000,
      height: 1000,
      minX: -1000,
      minY: -500,
      maxX: 1000,
      maxY: 500,
      theme: { skyTop: '#000', skyBottom: '#111', weather: 'none' },
      polys: [
        {
          points: [{ x: -1000, y: 100 }, { x: 1000, y: 100 }, { x: 1000, y: 200 }],
          normals: [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }],
          type: 'normal',
          fill: '#444',
        },
      ],
      spawns: [{ x: 0, y: 50, team: 0 }],
      flagSpawns: {},
      pickups: [],
    });
    const eng = new SoldatEngine(
      { ...DEFAULT_CONFIG, mapId: 'snd_test_map', mode: 'dm', timeLimitSec: 11, botCount: 0, primaryWeapon: 'barrett' },
      () => {}
    );
    eng.startMatch();
    assert.ok(calls.includes('wermusic'), 'Local spawn during playing must trigger playRespawnMusic');

    calls.length = 0;
    // timeLeftTicks starts at 660; stepping 60 ticks crosses 600 (<601 and %60===0)
    const input = {
      left: false, right: false, up: false, down: false, prone: false, jet: false,
      fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
      reload: false, switchWeapon: false, dropWeapon: false, mouseX: 640, mouseY: 360,
      jumpJustPressed: false,
    };
    for (let i = 0; i < 61; i++) eng.step(input);
    assert.ok(calls.includes('signal'), 'Countdown interval must trigger playSignal');

    // Barrett scope zoom in & back triggers scope and scopeback
    calls.length = 0;
    const me = eng.players[0];
    me.bodyAnimId = ANIM_ID.PRONE;
    me.primary.fireTimer = 0;
    me.aimDistCoef = DEFAULTAIMDIST;
    eng.camera.x = me.x;
    eng.camera.y = me.y;
    eng.camera.zoom = 1;
    eng.viewport.width = 1280;
    eng.viewport.height = 720;
    const farAimInput = { ...input, prone: true, mouseX: 1279, mouseY: 360 };
    for (let i = 0; i < 30; i++) eng.step(farAimInput);
    assert.ok(calls.includes('scope'), 'Far Barrett aim must trigger playScope');
    assert.ok(calls.includes('scoperun'), 'Barrett zoom progression must trigger playScopeRun');
    eng.step({ ...input, prone: false, mouseX: 640, mouseY: 360 });
    assert.ok(calls.includes('scopeback'), 'Exiting Barrett zoom must trigger playScopeBack');
  } finally {
    clearCustomMaps();
    sound.playRespawnMusic = origWermusic;
    sound.playSignal = origSignal;
    sound.playScope = origScope;
    sound.playScopeRun = origScopeRun;
    sound.playScopeBack = origScopeBack;
  }
});

test('touch throwAimActive updates live aimAngle/facing and renderGame aims & culls large maps during rapid camera pan', () => {
  clearCustomMaps();
  const largePolys: MapDef['polys'] = [];
  for (let i = 0; i < 650; i++) {
    const x = i * 40;
    const isBg = i % 3 === 0;
    largePolys.push({
      points: [
        { x, y: 400 },
        { x: x + 38, y: 400 },
        { x: x + 19, y: 460 },
      ],
      type: isBg ? 'background' : 'normal',
      fill: '#506070',
      vertexColors: isBg
        ? ['rgba(120,140,160,1)', 'rgba(100,120,140,1)', 'rgba(80,100,120,1)']
        : undefined,
    });
  }
  const bigScenery: NonNullable<MapDef['scenery']> = [];
  for (let i = 0; i < 200; i++) {
    bigScenery.push({
      name: 'nonexistent_prop.bmp',
      x: i * 120,
      y: 350,
      width: 32,
      height: 32,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      color: 'rgb(255, 255, 255)',
      alpha: 1,
      level: i % 3,
    });
  }

  registerCustomMap({
    id: 'perf_pan_map',
    name: 'Perf Pan Map',
    subtitle: 'test',
    modes: ['dm'],
    width: 26000,
    height: 1000,
    theme: { skyTop: '#102030', skyBottom: '#203040', weather: 'none' },
    polys: largePolys,
    scenery: bigScenery,
    spawns: [{ x: 200, y: 350, team: 0 }],
    flagSpawns: {},
    pickups: [],
  });

  try {
    const eng = new SoldatEngine({ ...DEFAULT_CONFIG, mapId: 'perf_pan_map', mode: 'dm', botCount: 0 }, () => {});
    eng.touchMode = true;
    eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'perf_pan_map', mode: 'dm', botCount: 0 });
    const me = eng.getMyPlayer()!;
    me.x = 200;
    me.y = 350;
    me.aimAngle = 0;
    me.facing = 1;

    // 1. Live throw aim while dragging GRN / F mini-joystick points aimAngle/facing immediately before release
    const dragInput: InputState = {
      ...makeEmptyInput(),
      throwAimActive: true,
      throwAimX: -0.6,
      throwAimY: -0.8,
    };
    eng.step(dragInput);
    const expectedAngle = Math.atan2(-0.8, -0.6);
    assert.ok(Math.abs(me.aimAngle - expectedAngle) < 1e-4, 'throwAimActive must update me.aimAngle live for aim line');
    assert.equal(me.facing, -1, 'throwAimActive pointing left must face player left');

    // Releasing throw aim keeps touchMode stationary without mouse override
    eng.step(makeEmptyInput());
    assert.ok(Math.abs(me.aimAngle - expectedAngle) < 1e-4, 'Clearing throwAimActive must not snap to desktop mouse');

    // 2. renderGame draws touch aim line while alive and culls polys cleanly across rapid camera jumps
    let fillCount = 0;
    let aimLineStrokes = 0;
    const noop = () => {};
    const mockCtx = {
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      rotate: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      closePath: noop,
      fillRect: noop,
      arc: noop,
      fillText: noop,
      measureText: () => ({ width: 20 }),
      createLinearGradient: () => ({ addColorStop: noop }),
      fill: () => {
        fillCount++;
      },
      stroke: function (this: { strokeStyle?: string }) {
        if (this.strokeStyle === 'rgba(255, 255, 255, 0.28)') aimLineStrokes++;
      },
      imageSmoothingEnabled: true,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
    } as unknown as CanvasRenderingContext2D;

    eng.camera.x = 400;
    eng.camera.y = 400;
    eng.camera.zoom = 1;
    renderGame(mockCtx, eng, 800, 600, 0, 0, 1);
    assert.equal(aimLineStrokes, 1, 'Touch aim line must render while aiming throw');
    assert.ok(fillCount > 10 && fillCount < 100, `Spatial culling should render only visible polys, got fillCount=${fillCount}`);

    // Simulate death and rapid camera jump across map
    me.alive = false;
    fillCount = 0;
    eng.camera.x = 12000;
    eng.camera.y = 400;
    renderGame(mockCtx, eng, 800, 600, 0, 0, 1);
    assert.ok(fillCount > 10 && fillCount < 100, `Rapid camera pan must render only newly visible polys, got fillCount=${fillCount}`);
  } finally {
    clearCustomMaps();
  }
});

test('CTF flags spawn inside roofed bunkers and on onlyPlayers/nonFlaggerCollides platforms, and bots track skeleton pos[12] without .poa', () => {
  clearCustomMaps();
  clearPoaAnimationsForTest();
  setLoadedBotsForTest([
    {
      name: 'AlphaBot',
      shirt: '#ff0000',
      pants: '#000000',
      hair: '#000000',
      jetColor: '#ffff00',
      skinColor: '#ffcc99',
      head: 'none',
      hairStyle: 0,
      chainStyle: 0,
      favPrimary: 'ak74',
      favSecondary: 'colt',
      friend: '',
      accuracy: 10,
      deadKill: false,
      grenadeFreq: 1000,
      onStartUse: 255,
      chatFreq: 0,
      chatKill: '',
      chatDead: '',
      chatLowHealth: '',
      chatSeeEnemy: '',
      chatWinning: '',
      camper: 0,
      dummy: false,
    },
  ]);

  try {
    const bunkerMap: MapDef = {
      ...makeFlatTestMap('ctf_bunker_flag_test'),
      modes: ['ctf'],
      width: 1600,
      polys: [
        // Main floor at y = 500
        {
          points: [
            { x: 0, y: 500 },
            { x: 1600, y: 500 },
            { x: 1600, y: 700 },
            { x: 0, y: 700 },
          ],
          type: 'normal',
          fill: '#444',
        },
        // Bunker roof 30px above Alpha flag spawn (150, 480) -> hits y - 40 if using old raycast
        {
          points: [
            { x: 100, y: 450 },
            { x: 220, y: 450 },
            { x: 220, y: 465 },
            { x: 100, y: 465 },
          ],
          type: 'normal',
          fill: '#444',
        },
        // Elevated onlyPlayers platform on Bravo side (1400, 420)
        {
          points: [
            { x: 1340, y: 430 },
            { x: 1460, y: 430 },
            { x: 1460, y: 450 },
            { x: 1340, y: 450 },
          ],
          type: 'onlyPlayers',
          fill: '#444',
        },
      ],
      spawns: [
        { x: 300, y: 490, team: 1 },
        { x: 900, y: 490, team: 2 },
      ],
      flagSpawns: {
        alpha: { x: 150, y: 480 },
        bravo: { x: 1400, y: 410 },
      },
    };
    registerCustomMap(bunkerMap);
    const eng = new SoldatEngine(
      { ...DEFAULT_CONFIG, mapId: 'ctf_bunker_flag_test', mode: 'ctf', botCount: 4, playerTeam: 1 },
      () => {}
    );
    eng.startMatch({ ...DEFAULT_CONFIG, mapId: 'ctf_bunker_flag_test', mode: 'ctf', botCount: 4, playerTeam: 1 });

    const aFlag = eng.flags.find((f) => f.team === 1)!;
    const bFlag = eng.flags.find((f) => f.team === 2)!;
    assert.ok(aFlag.homeY >= 495 && aFlag.homeY <= 502, `Alpha flag must sit on bunker floor (~498), not roof (got ${aFlag.homeY})`);
    assert.ok(bFlag.homeY >= 425 && bFlag.homeY <= 432, `Bravo flag must sit on onlyPlayers floor (~428) (got ${bFlag.homeY})`);

    // Step match without .poa loaded: moving bots must keep skeleton.pos[12] aligned with x and fire when enemies enter LOS
    const empty = makeEmptyInput();
    let shotsFired = 0;
    const seenBullets = new Set<number>();
    for (let t = 0; t < 400; t++) {
      eng.step(empty);
      for (const b of eng.bullets) {
        if (!seenBullets.has(b.id)) {
          seenBullets.add(b.id);
          shotsFired++;
        }
      }
    }
    for (const bot of eng.players) {
      if (!bot.isBot || !bot.alive) continue;
      assert.ok(
        Math.abs((bot.skeleton?.pos[12]?.x ?? bot.x) - bot.x) < 40,
        `Bot ${bot.name} skeleton.pos[12].x must stay synced with bot.x when .poa is unloaded`
      );
    }
    assert.ok(shotsFired > 0, `Bots in CTF without .poa must see and shoot enemies away from spawn, got ${shotsFired} bullets`);
  } finally {
    setLoadedBotsForTest([]);
    clearPoaAnimationsForTest();
    clearCustomMaps();
  }
});




