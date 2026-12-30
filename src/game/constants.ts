import type { WeaponId } from './types';

// Exact OpenSoldat (Mentalizt/opensoldat develop) constants from shared/Constants.pas, shared/Game.pas & shared/mechanics/Sprites.pas
export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;

// Particle & world physics (shared/Game.pas, shared/Parts.pas, shared/Anims.pas, shared/Constants.pas, shared/mechanics/Sprites.pas)
export const GRAVITY = 0.06;
export const SPRITE_DAMPING = 0.99;
export const BULLET_GRAVITY_MULTIPLIER = 2.25;
export const BULLET_DAMPING = 0.99;
export const MAX_VELOCITY = 11;
export const MAX_INACCURACY = 0.5;
export const PLAYERNAME_CHARS = 24;
export const DEFAULT_SKINCOLOR = '#e6b478';
export const DEFAULT_WIDTH = 640;
export const DEFAULT_HEIGHT = 480;
export const MIN_FOV = 1.25;
export const MAX_FOV = 1.78;
export const CAMSPEED = 0.14;
export const DEFAULTAIMDIST = 7;
export const SNIPERAIMDIST = 3.5;
export const CROUCHAIMDIST = 4.5;
export const SPECTATORAIMDIST = 30;
export const AIMDISTINCR = 0.05;
export const CURSORSPRITE_DISTANCE = 15;
export const MELEE_DIST = 12;

// Exact OpenSoldat movement constants (shared/Constants.pas:42-50)
export const RUNSPEED = 0.118;
export const RUNSPEEDUP = RUNSPEED / 6;
export const FLYSPEED = 0.03;
export const JUMPSPEED = 0.66;
export const CROUCHRUNSPEED = RUNSPEED / 0.6;
export const PRONESPEED = RUNSPEED * 4.0;
export const ROLLSPEED = RUNSPEED / 1.2;
export const JUMPDIRSPEED = 0.30;
export const JETSPEED = 0.10;

// Exact OpenSoldat surface friction & collision radii (shared/mechanics/Sprites.pas:25-65)
export const SURFACECOEFX = 0.970;
export const SURFACECOEFY = 0.970;
export const CROUCHMOVESURFACECOEFX = 0.850;
export const CROUCHMOVESURFACECOEFY = 0.970;
export const STANDSURFACECOEFX = 0.000;
export const STANDSURFACECOEFY = 0.000;
export const GRENADE_SURFACECOEF = 0.880;
export const SLIDELIMIT = 0.2;
export const PART_RADIUS = 7;
export const SPRITE_COL_RADIUS = 3; // Sprites.pas radius check offset
export const SPRITE_VERTICES_RADIUS = 3; // Sprites.pas CheckMapVerticesCollision R=3
export const FLAGTHROW_POWER = 4.225;

// Exact OpenSoldat skeleton, thing & background physics constants (Anims.pas, Sprites.pas, Things.pas, Constants.pas)
export const GOSTEK_SCALE = 3;
export const GOSTEK_GRAVITY_MULT = 1.06;
export const GOSTEK_VDAMPING = 0.9945; // Sprites.pas:362 (GostekSkeleton template=0.997, live Sprite=0.9945)
export const KIT_SCALE = 2.15;
export const FLAG_SCALE = 4.0;
export const FLAG_VDAMPING = 0.991;
export const FLAG_GRAVITY_MULT = 1.0;
export const FLAG_HOLDING_FORCEUP = -14;
export const FLAG_STAND_FORCEUP = -16;
export const FLAG_PART_RADIUS = 10;
export const SPRITE_RADIUS = 16;
export const BULLETTIME_MINDISTANCE = 320;
export const MINMOVEDELTA = 0.63;
export const PARA_SPEED = -0.5 * GRAVITY;
export const PARA_DISTANCE = 500;
export const PARA_SCALE = 5.0; // Anims.pas:407 LoadPOObject('objects/para.po', 5.0)
export const PARA_VDAMPING = 0.993; // Things.pas:478
export const PARA_GRAVITY_MULT = 1.15; // Things.pas:479
export const STAT_SCALE = 4.0; // Anims.pas:409 LoadPOObject('objects/stat.po', 4.0)
export const STAT_VDAMPING = 0.99; // Things.pas:541
export const STAT_GRAVITY_MULT = 0.2; // Things.pas:542
export const THING_PUSH_MULTIPLIER = 9;
export const THING_COLLISION_COOLDOWN = 60;
export const WEAPON_THROWN_VEL_1 = 0.01;
export const WEAPON_THROWN_VEL_2 = 3;
export const WEAPON_DEAD_VEL_1 = 0.02;
export const WEAPON_DEAD_VEL_2 = 0.64;
export const BACKGROUND_NORMAL = 0;
export const BACKGROUND_TRANSITION = 1;
export const BACKGROUND_POLY_UNKNOWN = -2;
export const BACKGROUND_POLY_NONE = -1;

// Health & damage thresholds (shared/Constants.pas:77-82, 185)
export const DEFAULT_HEALTH = 150;
export const REALISTIC_HEALTH = 65;
export const DEFAULT_VEST = 100;
export const HELMET_FALL_HEALTH = 70;
export const HURT_HEALTH = 25;
export const HEADCHOP_DEATH_HEALTH = -90;
export const BRUTAL_DEATH_HEALTH = -400;

// Grenade, projectile & explosion constants (shared/Constants.pas:53, 114-121, shared/mechanics/Bullets.pas)
export const CLUSTER_GRENADES = 3;
export const GRENADE_TIMEOUT = 180; // SECOND * 3
export const BULLET_TIMEOUT = 420; // SECOND * 7
export const M2BULLET_TIMEOUT = 60; // SECOND
export const FLAMER_TIMEOUT = 32;
export const MELEE_TIMEOUT = 1;
export const EXPLOSION_IMPACT_MULTIPLY = 3.75;
export const EXPLOSION_DEADIMPACT_MULTIPLY = 4.5;
export const FRAGGRENADE_EXPLOSION_RADIUS = 85;
export const M79GRENADE_EXPLOSION_RADIUS = 64;
export const CLUSTERGRENADE_EXPLOSION_RADIUS = 35;
export const AFTER_EXPLOSION_RADIUS = 50;

// Respawn, ceasefire, flags, bonuses (shared/Constants.pas:64, 69-70, 124-131, 143, 187-189, 207, 214, shared/Cvar.pas:902, 932, 1042)
export const DEFAULT_CEASEFIRE_TIME = 90;
export const DEFAULT_HEALTH_COOLDOWN = 120; // sv_healthcooldown default (2s at 60 ticks/sec)
export const DEFAULT_RESPAWN_TIME = 180; // sv_respawntime default
export const DEFAULT_RESPAWN_MINWAVE = 120; // sv_respawntime_minwave default (2s)
export const DEFAULT_RESPAWN_MAXWAVE = 240; // sv_respawntime_maxwave default (4s)
export const WAVERESPAWN_TIME_MULTIPLIER = 1; // Constants.pas:221 WAVERESPAWN_TIME_MULITPLIER
export const SPARK_GRAVITY_MULT = 1 / 1.4; // Anims.pas:402 SparkParts.GravityMultiplier
export const SPARK_EDAMPING = 0.998; // Anims.pas:403 SparkParts.EDamping
export const SPARK_SURFACECOEF = 0.700; // Sprites.pas:43 SPARK_SURFACECOEF
export const MAX_SPARKS = 558; // Sprites.pas:33 MAX_SPARKS
export const DEFAULT_VOTE_PERCENT = 60; // Cvar.pas:960 sv_votepercent default
export const SURVIVAL_RESPAWNTIME = 300; // SECOND * 5
export const DEFAULT_MAX_GRENADES = 2; // sv_maxgrenades default
export const MULTIKILL_INTERVAL = 180; // MULTIKILLINTERVAL
export const SOUND_MAXDIST = 750;
export const GRENADEEFFECT_DIST = 38;
export const BULLETALPHA = 110;
export const DEFAULT_IDLETIME = 60 * 8;
export const LONGER_IDLETIME = 60 * 30;
export const BULLETTRAIL = 13;
export const BULLETLENGTH = 21;
export const M79TRAIL = 6;
export const FLAG_TIMEOUT = 1500; // SECOND * 25
export const FLAG_RADIUS = 19; // Things.pas:203
export const BASE_RADIUS = 75; // Sprites.pas:52, Things.pas:823
export const TOUCHDOWN_RADIUS = 28; // Sprites.pas:53
export const FLAMERBONUSTIME = 600;
export const PREDATORBONUSTIME = 1500;
export const PREDATORALPHA = 5; // Constants.pas:184
export const BERSERKERBONUSTIME = 900;
export const FLAMERBONUS_RANDOM = 5; // Constants.pas:191
export const PREDATORBONUS_RANDOM = 5; // Constants.pas:192
export const VESTBONUS_RANDOM = 4; // Constants.pas:193
export const BERSERKERBONUS_RANDOM = 4; // Constants.pas:194
export const CLUSTERBONUS_RANDOM = 4; // Constants.pas:195
export const HTF_SEC_POINT = 300; // 5 seconds at 60 ticks/sec
export const INF_REDAWARD = 30; // sv_inf_redaward default
export const GUN_RADIUS = 10;
export const BOW_RADIUS = 20;
export const KIT_RADIUS = 12;
export const STAT_RADIUS = 15;
export const M2GUN_OVERAIM = 4;
export const M2GUN_OVERHEAT = 18;
export const GUNRESISTTIME = 60 * 20; // Constants.pas:126 SECOND * 20
export const ONFIRE_TIME = 60 * 4; // Constants.pas:266 SECOND * 4
export const LESSBLEED_TIME = 60 * 2; // Constants.pas:264 SECOND * 2
export const NOBLEED_TIME = 60 * 5; // Constants.pas:265 SECOND * 5
export const BLOOD_RANDOM_NORMAL = 10; // Constants.pas:170
export const BLOOD_RANDOM_LOW = 22; // Constants.pas:171
export const BLOOD_RANDOM_HIGH = 6; // Constants.pas:172
export const FIRE_RANDOM_HIGH = 30; // Constants.pas:177
export const FIRE_RANDOM_NORMAL = 50; // Constants.pas:178
export const FIRE_RANDOM_LOW = 70; // Constants.pas:179
export const DEFAULT_INTEREST_TIME = 60 * 5 + 50; // Constants.pas:150 SECOND * 5 + 50
export const FLAG_INTEREST_TIME = 60 * 25; // Constants.pas:151 SECOND * 25
export const BOW_INTEREST_TIME = 60 * 41 + 40; // Constants.pas:152 SECOND * 41 + 40
export const ARROW_RESIST = 280;
export const BOTS_DIFFICULTY = 100; // Cvar.pas:1017 default

// Exact OpenSoldat AI.pas:20-30 & Constants.pas:145-148 distance/waypoint thresholds
export const DIST_AWAY = 731;
export const DIST_TOO_FAR = 730;
export const DIST_VERY_FAR = 500;
export const DIST_FAR = 350;
export const DIST_ROCK_THROW = 180;
export const DIST_CLOSE = 95;
export const DIST_VERY_CLOSE = 55;
export const DIST_TOO_CLOSE = 35;
export const DIST_COLLIDE = 20;
export const DIST_STOP_PRONE = 25;
export const WAYPOINTSEEKRADIUS = 21;
export const WAYPOINT_TIMEOUT_SMALL = 320;
export const WAYPOINT_TIMEOUT_BIG = 480;

// shared/Constants.pas:273-276 sprite scale restriction bounds
export const WEP_RESTRICT_WIDTH = 64;
export const WEP_RESTRICT_HEIGHT = 64;
export const GOS_RESTRICT_WIDTH = 16;
export const GOS_RESTRICT_HEIGHT = 16;

// shared/Weapons.pas:132-137 NoCollision bitflags
export const WEAPON_NOCOLLISION_ENEMY = 1 << 0;
export const WEAPON_NOCOLLISION_TEAM = 1 << 1;
export const WEAPON_NOCOLLISION_SELF = 1 << 2;
export const WEAPON_NOCOLLISION_EXP_ENEMY = 1 << 3;
export const WEAPON_NOCOLLISION_EXP_TEAM = 1 << 4;
export const WEAPON_NOCOLLISION_EXP_SELF = 1 << 5;

// Exact OpenSoldat MULTIKILL_MESSAGE[2..17] from shared/Constants.pas
export const MULTIKILL_MESSAGES: Record<number, string> = {
  2: 'DOUBLE KILL',
  3: 'TRIPLE KILL',
  4: 'MULTI KILL',
  5: 'MULTI KILL X2',
  6: 'SERIAL KILL',
  7: 'INSANE KILLS',
  8: 'GIMME MORE!',
  9: 'MASTA KILLA!',
  10: 'MASTA KILLA!',
  11: 'MASTA KILLA!',
  12: 'STOP IT!!!!',
  13: 'MERCY!!!!!!!!!!',
  14: 'CHEATER!!!!!!!!',
  15: 'Phased-plasma rifle in the forty watt range',
  16: 'Hey, just what you see, pal',
  17: 'just what you see, pal...',
};

export const TEAM_SHIRT_ALPHA = '#d20f05'; // Net.pas:1705 $FFD20F05
export const TEAM_SHIRT_BRAVO = '#151fd9'; // Net.pas:1706 $FF151FD9
export const TEAM_SHIRT_CHARLIE = '#d2d205'; // Net.pas:1707 $FFD2D205
export const TEAM_SHIRT_DELTA = '#05d205'; // Net.pas:1708 $FF05D205

// Exact OpenSoldat message waits & colors (shared/Constants.pas:171-174, 310-335)
export const KILLMESSAGEWAIT = 240; // SECOND * 4
export const CAPTUREMESSAGEWAIT = 360; // SECOND * 6
export const CAPTURECTFMESSAGEWAIT = 420; // SECOND * 7
export const KILL_MESSAGE_COLOR = '#ea3530'; // $FFEA3530
export const DIE_MESSAGE_COLOR = '#c53025'; // $FFC53025
export const CAPTURE_MESSAGE_COLOR = '#77d334'; // $FF77D334
export const BONUS_MESSAGE_COLOR = '#ef3121'; // $FFEF3121
export const ALPHA_MESSAGE_COLOR = '#df3131'; // $FFDF3131
export const BRAVO_MESSAGE_COLOR = '#3131df'; // $FF3131DF
export const CHARLIE_MESSAGE_COLOR = '#dfdf31'; // $FFDFDF31
export const DELTA_MESSAGE_COLOR = '#31df31'; // $FF31DF31
export const RETURN_MESSAGE_COLOR = '#71a331'; // $FF71A331

export const TEAM_COLORS = {
  0: { primary: '#d89b32', light: '#f4c76c', dark: '#7c5514', name: 'FFA' },
  1: { primary: '#df3131', light: '#ff7070', dark: '#6d1616', name: 'ALPHA' },
  2: { primary: '#3131df', light: '#74a8ff', dark: '#15346d', name: 'BRAVO' },
  3: { primary: '#dfdf31', light: '#f4f470', dark: '#6d6d16', name: 'CHARLIE' },
  4: { primary: '#31df31', light: '#74ff74', dark: '#166d16', name: 'DELTA' },
} as const;

// Exact opensoldat/base/shared/txt/radiomenu-default.ini [OPTIONS] & InterfaceGraphics.pas:1798
export const RADIO_GAME_MODES = ['ctf', 'inf', 'htf'] as const;
export const DEFAULT_RADIO_MENU = {
  Menu1EFC: 'Enemy flagger',
  Menu2EFCU: 'up!',
  Menu2EFCM: 'middle!',
  Menu2EFCD: 'down!',
  Menu1FFC: 'Friendly flagger',
  Menu2FFCU: 'up!',
  Menu2FFCM: 'middle!',
  Menu2FFCD: 'down!',
  Menu1ES: 'Enemy spotted',
  Menu2ESU: 'up!',
  Menu2ESM: 'middle!',
  Menu2ESD: 'down!',
} as const;

export const DEFAULT_CONFIG = {
  playerName: 'Major',
  mode: 'ctf' as const,
  mapId: '',
  botCount: 0,
  realistic: false,
  survival: false,
  friendlyFire: false,
  bonusFrequency: 0,
  stationaryGunsEnabled: false,
  scoreLimit: 10,
  timeLimitSec: 600,
  primaryWeapon: 'eagle' as WeaponId,
  secondaryWeapon: 'knife' as WeaponId,
  playerTeam: 0 as const,
  shirtColor: '#304289',
  pantsColor: '#ff0000',
  hairColor: '#000000',
  jetColor: '#00008b',
  headStyle: 'none' as const,
  soundVolume: 50,
  explosionEffect: false,
  distantBattle: false,
  minimapAlpha: 90,
  statusAlpha: 78,
  forceBg: false,
  forceBgColor1: '#0000ff',
  forceBgColor2: '#0000ff',
  showKillFeed: true,
  showPlayerIndicator: true,
  cameraZoom: 0,
  mapRotation: [] as string[],
  disabledWeapons: [] as WeaponId[],
  botDifficulty: BOTS_DIFFICULTY,
  botsChat: true,
  respawnTimeSec: 3,
  respawnMinWaveSec: 2,
  respawnMaxWaveSec: 4,
  gunsCollide: false,
  maxGrenades: DEFAULT_MAX_GRENADES,
  healthCooldownSec: 2,
  infRedAward: INF_REDAWARD,
  infBlueLimitSec: 5,
  htfPointsTimeSec: 5,
  bonusBerserker: false,
  bonusPredator: false,
  bonusFlamegod: false,
  bonusVest: false,
  bonusCluster: false,
  bulletTime: false,
  skinColor: DEFAULT_SKINCOLOR,
  hairStyle: 0,
  chainStyle: 0,
  sniperLine: false,
  screenShake: false,
  botsAlpha: 0,
  botsBravo: 0,
  botsCharlie: 0,
  botsDelta: 0,
  modeScoreLimits: {
    dm: 30,
    pm: 30,
    tm: 60,
    ctf: 10,
    rambo: 30,
    inf: 90,
    htf: 80,
  },
  weatherEffects: true,
  smoothEdges: false,
  maxParticles: 557,
  advanceMode: false,
  advanceAmount: 2,
  showChat: true,
  chatLength: 6,
  killFeedLength: 15,
  survivalClearWeapons: false,
  teamColors: true,
  minimapLocations: true,
  bonusColors: true,
  renderBackground: true,
  textureFilter: 2 as const,
  renderUi: true,
  kitsCollide: false,
  balanceTeams: false,
  botBalance: false,
  spectatorMode: false,
  animations: true,
  radioEnabled: true,
};
