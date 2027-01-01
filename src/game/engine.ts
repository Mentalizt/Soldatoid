import { getLoadedBots, getPoaAnimation } from './assetPack';
import { sound } from './audio';
import {
  AFTER_EXPLOSION_RADIUS,
  AIMDISTINCR,
  ARROW_RESIST,
  BACKGROUND_POLY_NONE,
  BACKGROUND_POLY_UNKNOWN,
  BACKGROUND_TRANSITION,
  ALPHA_MESSAGE_COLOR,
  BASE_RADIUS,
  BERSERKERBONUSTIME,
  BERSERKERBONUS_RANDOM,
  BLOOD_RANDOM_HIGH,
  BLOOD_RANDOM_LOW,
  BLOOD_RANDOM_NORMAL,
  BONUS_MESSAGE_COLOR,
  BOTS_DIFFICULTY,
  BOW_INTEREST_TIME,
  BOW_RADIUS,
  BRAVO_MESSAGE_COLOR,
  BRUTAL_DEATH_HEALTH,
  BULLET_DAMPING,
  BULLET_GRAVITY_MULTIPLIER,
  BULLET_TIMEOUT,
  BULLETTIME_MINDISTANCE,
  BULLETTRAIL,
  CAMSPEED,
  CAPTURE_MESSAGE_COLOR,
  CAPTURECTFMESSAGEWAIT,
  CAPTUREMESSAGEWAIT,
  CLUSTER_GRENADES,
  CLUSTERBONUS_RANDOM,
  CLUSTERGRENADE_EXPLOSION_RADIUS,
  CROUCHAIMDIST,
  CURSORSPRITE_DISTANCE,
  DEFAULT_CEASEFIRE_TIME,
  DEFAULT_HEALTH,
  DEFAULT_HEALTH_COOLDOWN,
  DEFAULT_HEIGHT,
  DEFAULT_IDLETIME,
  DEFAULT_INTEREST_TIME,
  DEFAULT_MAX_GRENADES,
  DEFAULT_RESPAWN_MAXWAVE,
  DEFAULT_RESPAWN_MINWAVE,
  DEFAULT_RESPAWN_TIME,
  DEFAULT_SKINCOLOR,
  DEFAULT_VEST,
  DEFAULT_VOTE_PERCENT,
  DEFAULTAIMDIST,
  DIE_MESSAGE_COLOR,
  DIST_AWAY,
  DIST_CLOSE,
  DIST_FAR,
  DIST_ROCK_THROW,
  DIST_TOO_CLOSE,
  DIST_TOO_FAR,
  DIST_VERY_CLOSE,
  DIST_VERY_FAR,
  EXPLOSION_DEADIMPACT_MULTIPLY,
  EXPLOSION_IMPACT_MULTIPLY,
  FIRE_RANDOM_HIGH,
  FIRE_RANDOM_LOW,
  FIRE_RANDOM_NORMAL,
  FLAG_INTEREST_TIME,
  FLAG_PART_RADIUS,
  FLAG_RADIUS,
  FLAG_TIMEOUT,
  FLAGTHROW_POWER,
  FLAMER_TIMEOUT,
  FLAMERBONUSTIME,
  FLAMERBONUS_RANDOM,
  FRAGGRENADE_EXPLOSION_RADIUS,
  GRAVITY,
  GRENADEEFFECT_DIST,
  GRENADE_SURFACECOEF,
  GRENADE_TIMEOUT,
  GUN_RADIUS,
  GUNRESISTTIME,
  HEADCHOP_DEATH_HEALTH,
  HELMET_FALL_HEALTH,
  HTF_SEC_POINT,
  HURT_HEALTH,
  INF_REDAWARD,
  KILL_MESSAGE_COLOR,
  KILLMESSAGEWAIT,
  KIT_RADIUS,
  LESSBLEED_TIME,
  LONGER_IDLETIME,
  M2BULLET_TIMEOUT,
  M2GUN_OVERAIM,
  M2GUN_OVERHEAT,
  M79GRENADE_EXPLOSION_RADIUS,
  M79TRAIL,
  MAX_FOV,
  MAX_INACCURACY,
  MAX_SPARKS,
  MELEE_DIST,
  MELEE_TIMEOUT,
  MIN_FOV,
  MULTIKILL_INTERVAL,
  MULTIKILL_MESSAGES,
  NOBLEED_TIME,
  ONFIRE_TIME,
  PARA_DISTANCE,
  PART_RADIUS,
  PLAYERNAME_CHARS,
  PREDATORBONUSTIME,
  PREDATORBONUS_RANDOM,
  REALISTIC_HEALTH,
  SNIPERAIMDIST,
  SOUND_MAXDIST,
  SPARK_EDAMPING,
  SPARK_GRAVITY_MULT,
  SPARK_SURFACECOEF,
  SPRITE_RADIUS,
  STAT_RADIUS,
  SURVIVAL_RESPAWNTIME,
  TEAM_SHIRT_ALPHA,
  TEAM_SHIRT_BRAVO,
  TEAM_SHIRT_CHARLIE,
  TEAM_SHIRT_DELTA,
  THING_COLLISION_COOLDOWN,
  THING_PUSH_MULTIPLIER,
  TICK_RATE,
  TOUCHDOWN_RADIUS,
  VESTBONUS_RANDOM,
  WAVERESPAWN_TIME_MULTIPLIER,
  WAYPOINTSEEKRADIUS,
  WAYPOINT_TIMEOUT_BIG,
  WAYPOINT_TIMEOUT_SMALL,
  WEAPON_NOCOLLISION_ENEMY,
  WEAPON_NOCOLLISION_EXP_ENEMY,
  WEAPON_NOCOLLISION_EXP_SELF,
  WEAPON_NOCOLLISION_EXP_TEAM,
  WEAPON_NOCOLLISION_SELF,
  WEAPON_NOCOLLISION_TEAM,
} from './constants';
import {
  clamp,
  closestPerpendicular,
  dist,
  findFlagGroundY,
  findGroundY,
  hasLineOfSight,
  isPointSolid,
  lerp,
  pointInPoly,
  pointInPolyEdges,
  polyBlocksBullet,
  queryPolyIndicesAABB,
  raycastPolys,
  segmentCircleHit,
  segmentIntersect,
  teamCollides,
} from './geometry';

const GRENADE_CAND_SCRATCH: number[] = [];
import {
  ANIM_ID,
  cloneParticleSystem,
  createBoxSkeleton,
  createFlagSkeleton,
  createGostekSkeleton,
  createParachuteSkeleton,
  createRifleSkeleton,
  createStationaryGunSkeleton,
  getAnimNumFrames,
  getPlayerMoveAcc,
  moveSkeleton,
  stepParachuteSkeleton,
  stepPlayerPhysics,
  stepRagdollVerlet,
  stepThingVerlet,
  updateGostekJoints,
} from './physics';
import { getMapById, MAPS } from './maps';
import type {
  AppPhase,
  BigMessage,
  Bullet,
  ChatMessage,
  DroppedWeapon,
  FlagState,
  GameConfig,
  GameMode,
  HudSnapshot,
  KillFeedEntry,
  MapDef,
  Particle,
  ParticleSystemState,
  PickupItem,
  Player,
  Ragdoll,
  StationaryGun,
  TeamId,
  Vec2,
  WeaponId,
  WeaponSlotState,
} from './types';
import {
  calculateBink,
  createWMChecksum,
  getWeaponDef,
  getWeaponKillName,
  PRIMARY_WEAPON_IDS,
  SECONDARY_WEAPON_IDS,
} from './weapons';

// Exact Sparks.pas:136-141 hoisted out of updateParticles to avoid per-tick Set allocations
const SPARK_NONEULER_STYLE = new Set([12, 13, 14, 15, 17, 24, 25, 28, 29, 31, 36, 37, 50, 54, 56, 60]);
const SPARK_COLLIDABLE_STYLE = new Set([
  2, 4, 5, 6, 7, 8, 9, 10, 11, 13, 16, 18, 19, 20, 21, 22, 23, 30, 32, 33, 34,
  40, 41, 42, 43, 48, 49, 51, 52, 57, 62, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73,
]);

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  prone: boolean;
  jet: boolean;
  fire: boolean;
  fireJustPressed: boolean;
  grenade: boolean;
  grenadeJustReleased: boolean;
  reload: boolean;
  switchWeapon: boolean;
  dropWeapon: boolean;
  twinAimActive?: boolean;
  twinAimX?: number;
  twinAimY?: number;
  throwAimActive?: boolean;
  throwAimX?: number;
  throwAimY?: number;
  instantThrowGrenade?: boolean;
  instantThrowWeapon?: boolean;
  instantThrowAimX?: number;
  instantThrowAimY?: number;
  mouseX: number; // screen coords relative to canvas
  mouseY: number;
  jumpJustPressed: boolean;
}

export class SoldatEngine {
  public phase: AppPhase = 'menu';
  public config: GameConfig;
  public map: MapDef;

  public players: Player[] = [];
  public bullets: Bullet[] = [];
  public particles: Particle[] = [];
  public ragdolls: Ragdoll[] = [];
  public droppedWeapons: DroppedWeapon[] = [];
  public pickups: PickupItem[] = [];
  public flags: FlagState[] = [];
  public stationaryGuns: StationaryGun[] = [];
  public killFeed: KillFeedEntry[] = [];
  public chatMessages: ChatMessage[] = [];
  public bigMessage: BigMessage | null = null;

  public camera = { x: 1200, y: 550, zoom: 1.05, actualZoom: 0 };
  public prevCamera = { x: 1200, y: 550, zoom: 1.05, actualZoom: 0 };
  public viewport = { width: 1280, height: 720 };
  public cursorText = '';
  public cursorFriendly = false;

  public alphaScore = 0;
  public bravoScore = 0;
  public charlieScore = 0;
  public deltaScore = 0;
  public survivalRound = 1;
  private survivalResetTimer = 0;
  public timeLeftTicks = 600 * 60;
  public ticks = 0;
  public htfTimer = HTF_SEC_POINT;
  public infDefenseTimer = HTF_SEC_POINT;
  public myPlayerId = 1;
  public weaponMenuOpen = false;
  public chatOpen = false;
  public scoreboardOpen = false;
  public touchMode = false;
  public winnerText = '';
  public winnerTeam: TeamId = 0;
  public grenadeEffectTimer = 0;
  public svSniperLine = false;
  public uiSniperLine = false;

  private nextId = 100;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private hudThrottle = 0;
  private healthCooldowns = new Map<number, number>();
  private svBonusFrequency = 0;
  private waveRespawnTime = 1;
  private waveRespawnCounter = 1;
  public bulletTimeTimer = 0;
  private bulletTimeSubTick = 0;
  public spectateTargetId: number | null = null;
  public spectatePanX = 0;
  public spectatePanY = 0;
  private spectateAutoTargetId: number | null = null;
  private spectateSwitchCooldown = 0;
  private lastActionTick = new Map<number, number>();

  constructor(config: GameConfig, onHudUpdate: (snap: HudSnapshot) => void) {
    this.config = { ...config };
    this.map = getMapById(config.mapId);
    this.onHudUpdate = onHudUpdate;
    const vol = config.soundVolume ?? 50;
    sound.setEnabled(vol > 0);
    sound.setVolume(vol / 100);
    sound.setDistantBattle(Boolean(config.distantBattle));
    this.svSniperLine = Boolean(config.sniperLine);
    this.uiSniperLine = config.uiSniperLine !== undefined ? Boolean(config.uiSniperLine) : Boolean(config.sniperLine);
    this.svBonusFrequency = Math.max(0, Math.min(5, config.bonusFrequency ?? 0));
    this.setupDemoMatch();
  }

  private updateWaveRespawnTime(): void {
    const minWave =
      this.config.respawnMinWaveSec !== undefined
        ? Math.max(0, Math.round(this.config.respawnMinWaveSec * TICK_RATE))
        : DEFAULT_RESPAWN_MINWAVE;
    const maxWave =
      this.config.respawnMaxWaveSec !== undefined
        ? Math.max(0, Math.round(this.config.respawnMaxWaveSec * TICK_RATE))
        : DEFAULT_RESPAWN_MAXWAVE;
    let t = Math.round(this.players.length * WAVERESPAWN_TIME_MULTIPLIER) * TICK_RATE;
    if (t > minWave) {
      t = maxWave;
    }
    t = t - minWave;
    if (t < 1) {
      t = 1;
    }
    this.waveRespawnTime = t;
  }

  public setConfig(partial: Partial<GameConfig>): void {
    this.config = { ...this.config, ...partial };
    if (partial.soundVolume !== undefined) {
      sound.setEnabled(partial.soundVolume > 0);
      sound.setVolume(partial.soundVolume / 100);
    }
    if (partial.bonusFrequency !== undefined) {
      this.svBonusFrequency = Math.max(0, Math.min(5, partial.bonusFrequency));
    }
    if (partial.respawnMinWaveSec !== undefined || partial.respawnMaxWaveSec !== undefined) {
      this.updateWaveRespawnTime();
    }
    if (partial.distantBattle !== undefined) {
      sound.setDistantBattle(partial.distantBattle);
    }
    if (partial.botDifficulty !== undefined) {
      const diffScale = partial.botDifficulty / BOTS_DIFFICULTY;
      for (const p of this.players) {
        if (!p.isBot) continue;
        const baseAcc = p.bot.rawAccuracy ?? p.bot.accuracy;
        p.bot.accuracy = Math.trunc(baseAcc * diffScale);
      }
    }
    if (partial.sniperLine !== undefined) {
      this.svSniperLine = partial.sniperLine;
      if (partial.uiSniperLine === undefined && this.config.uiSniperLine === undefined) {
        this.uiSniperLine = partial.sniperLine;
      }
    }
    if (partial.uiSniperLine !== undefined) {
      this.uiSniperLine = partial.uiSniperLine;
    }
    if (partial.mapId !== undefined && this.phase === 'menu') {
      this.map = getMapById(partial.mapId);
      this.setupDemoMatch();
    }
    this.emitHud();
  }

  public setupDemoMatch(): void {
    this.phase = 'menu';
    this.weaponMenuOpen = false;
    this.scoreboardOpen = false;
    this.map = getMapById(this.config.mapId);
    this.resetWorld();
    const ox = this.map.minX ?? 0;
    const oy = this.map.minY ?? 0;
    if (MAPS.length === 0) {
      this.myPlayerId = -1;
      this.camera.x = ox + this.map.width / 2;
      this.camera.y = oy + this.map.height / 2;
      this.prevCamera = { ...this.camera };
      this.emitHud();
      return;
    }
    // Spawn bots strictly from loaded .bot files behind the main menu
    const loadedBots = getLoadedBots();
    if (loadedBots.length > 0) {
      const demoCount = Math.min(6, loadedBots.length);
      for (let i = 0; i < demoCount; i++) {
        const team: TeamId =
          this.config.mode === 'dm' || this.config.mode === 'rambo'
            ? 0
            : this.config.mode === 'tm'
              ? (((i % 4) + 1) as TeamId)
              : i % 2 === 0
                ? 1
                : 2;
        this.spawnBot(i, team);
      }
    }
    this.myPlayerId = -1;
    this.camera.x = ox + this.map.width / 2;
    this.camera.y = oy + this.map.height * 0.52;
    this.prevCamera = { ...this.camera };
    this.emitHud();
  }

  public startMatch(overrideConfig?: Partial<GameConfig>): void {
    if (overrideConfig) {
      this.config = { ...this.config, ...overrideConfig };
    }
    if (MAPS.length === 0) {
      this.setupDemoMatch();
      return;
    }
    sound.unlock();
    const startVol = this.config.soundVolume ?? 50;
    sound.setEnabled(startVol > 0);
    sound.setVolume(startVol / 100);
    sound.setDistantBattle(Boolean(this.config.distantBattle));

    this.map = getMapById(this.config.mapId);
    this.config.mapId = this.map.id;
    this.phase = 'playing';
    this.weaponMenuOpen = false;
    this.scoreboardOpen = false;
    this.winnerText = '';
    this.winnerTeam = 0;
    this.resetWorld();

    const isTeam =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';
    const isFourTeam = this.config.mode === 'tm';
    const playerTeam: TeamId = isFourTeam
      ? this.config.playerTeam === 1 ||
        this.config.playerTeam === 2 ||
        this.config.playerTeam === 3 ||
        this.config.playerTeam === 4
        ? this.config.playerTeam
        : 1
      : isTeam
        ? this.config.playerTeam === 1 || this.config.playerTeam === 2
          ? this.config.playerTeam
          : 1
        : 0;

    const isSpectator = Boolean(this.config.spectatorMode);
    this.spectateTargetId = null;
    this.spectatePanX = 0;
    this.spectatePanY = 0;
    this.spectateAutoTargetId = null;
    this.spectateSwitchCooldown = 0;
    this.lastActionTick.clear();

    // Create local player unless Spectator Mode is active
    let me: Player | undefined;
    if (!isSpectator) {
      const primaryWep = this.resolveAllowedWeapon(this.config.primaryWeapon, 'primary');
      const secondaryWep = this.resolveAllowedWeapon(this.config.secondaryWeapon, 'secondary');
      me = this.createPlayer(
        1,
        this.config.playerName.trim() || 'Major',
        false,
        playerTeam,
        primaryWep,
        secondaryWep,
        {
          shirt: this.config.shirtColor,
          pants: this.config.pantsColor,
          hair: this.config.hairColor,
          skinColor: this.config.skinColor,
          head: this.config.headStyle,
          hairStyle: this.config.hairStyle ?? 0,
          chainStyle: this.config.chainStyle ?? 0,
          accuracy: 0,
        }
      );
      me.jetColor = this.config.jetColor;
      this.players.push(me);
      this.myPlayerId = me.id;
      this.placeAtSpawn(me, true);
    } else {
      this.myPlayerId = -1;
    }

    // Spawn bots balanced across teams (strictly from uploaded .bot files)
    const loadedBots = getLoadedBots();
    const hasTeamBots =
      (this.config.botsAlpha ?? 0) +
        (this.config.botsBravo ?? 0) +
        (this.config.botsCharlie ?? 0) +
        (this.config.botsDelta ?? 0) >
      0;
    if (loadedBots.length > 0 && isTeam && hasTeamBots) {
      const plan: { team: 1 | 2 | 3 | 4; count: number }[] = isFourTeam
        ? [
            { team: 1, count: Math.max(0, this.config.botsAlpha ?? 0) },
            { team: 2, count: Math.max(0, this.config.botsBravo ?? 0) },
            { team: 3, count: Math.max(0, this.config.botsCharlie ?? 0) },
            { team: 4, count: Math.max(0, this.config.botsDelta ?? 0) },
          ]
        : [
            { team: 1, count: Math.max(0, this.config.botsAlpha ?? 0) },
            { team: 2, count: Math.max(0, this.config.botsBravo ?? 0) },
          ];
      let spawnedIdx = 0;
      for (const entry of plan) {
        for (let k = 0; k < entry.count; k++) {
          this.spawnBot(spawnedIdx++, entry.team);
        }
      }
    } else {
      const botTargetCount = this.config.botCount;
      if (loadedBots.length > 0 && botTargetCount > 0) {
        const teamCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
        if (!isSpectator && playerTeam >= 1 && playerTeam <= 4) {
          teamCounts[playerTeam as 1 | 2 | 3 | 4] = 1;
        }
        const eligibleTeams: (1 | 2 | 3 | 4)[] = isFourTeam ? [1, 2, 3, 4] : [1, 2];
        for (let i = 0; i < botTargetCount; i++) {
          let team: TeamId = 0;
          if (isTeam) {
            let bestTeam = eligibleTeams[0];
            for (const t of eligibleTeams) {
              if (teamCounts[t] < teamCounts[bestTeam]) {
                bestTeam = t;
              }
            }
            team = bestTeam;
            teamCounts[bestTeam]++;
          }
          this.spawnBot(i, team);
        }
      }
    }

    this.updateWaveRespawnTime();
    this.waveRespawnCounter = this.waveRespawnTime;

    if (me) {
      this.camera.x = me.x;
      this.camera.y = me.y - 30;
    } else if (this.players.length > 0) {
      this.camera.x = this.players[0].x;
      this.camera.y = this.players[0].y - 16;
    } else {
      this.camera.x = (this.map.minX ?? 0) + this.map.width / 2;
      this.camera.y = (this.map.minY ?? 0) + this.map.height / 2;
    }
    this.prevCamera = { ...this.camera };
    this.emitHud();
  }

  public nextMap(): void {
    if (MAPS.length === 0) return;
    const rotIds = this.config.mapRotation ?? [];
    const pool =
      rotIds.length > 0 ? MAPS.filter((m) => rotIds.includes(m.id)) : MAPS;
    const activePool = pool.length > 0 ? pool : MAPS;
    const idx = activePool.findIndex((m) => m.id === this.config.mapId);
    const next = activePool[(idx + 1) % activePool.length];
    this.startMatch({ mapId: next.id });
  }

  private getActiveBotPool() {
    return getLoadedBots();
  }

  private resolveAllowedWeapon(id: WeaponId, category: 'primary' | 'secondary'): WeaponId {
    const disabled = this.config.disabledWeapons;
    if (!disabled || disabled.length === 0) return id;
    const disabledSet = new Set(disabled);
    if (!disabledSet.has(id)) return id;
    const list = category === 'primary' ? PRIMARY_WEAPON_IDS : SECONDARY_WEAPON_IDS;
    return list.find((w) => !disabledSet.has(w)) ?? id;
  }

  public setPaused(paused: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    this.emitHud();
  }

  public toggleWeaponMenu(force?: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused' && this.phase !== 'menu') return;
    this.weaponMenuOpen = force !== undefined ? force : !this.weaponMenuOpen;
    this.emitHud();
  }

  public selectLoadout(primary: WeaponId, secondary: WeaponId, applyNow = false): void {
    const allowedPrimary = this.resolveAllowedWeapon(primary, 'primary');
    const allowedSecondary = this.resolveAllowedWeapon(secondary, 'secondary');
    this.config.primaryWeapon = allowedPrimary;
    this.config.secondaryWeapon = allowedSecondary;
    if (this.phase === 'playing' || this.phase === 'paused') {
      const me = this.getMyPlayer();
      if (me) {
        me.selectedPrimaryId = allowedPrimary;
        me.selectedSecondaryId = allowedSecondary;
        if (applyNow && me.alive) {
          const pDef = getWeaponDef(allowedPrimary, this.config.realistic);
          const sDef = getWeaponDef(allowedSecondary, this.config.realistic);
          const advanceReq = Math.max(1, this.config.advanceAmount ?? 2);
          const primaryUnlocked = !this.config.advanceMode || me.kills >= advanceReq;
          if (!me.holdingBow) {
            me.primary = primaryUnlocked ? this.makeSlot(pDef.id) : this.makeSlot('noweapon');
            me.activeSlot = primaryUnlocked ? 'primary' : 'secondary';
          }
          me.secondary = this.makeSlot(sDef.id);
          sound.playWeaponSwitch();
        }
      }
    }
    this.weaponMenuOpen = false;
    this.emitHud();
  }

  private resetWorld(): void {
    this.players = [];
    this.bullets = [];
    this.particles = [];
    this.ragdolls = [];
    this.droppedWeapons = [];
    this.killFeed = [];
    this.chatMessages = [];
    this.bigMessage = null;
    this.alphaScore = 0;
    this.bravoScore = 0;
    this.charlieScore = 0;
    this.deltaScore = 0;
    this.survivalRound = 1;
    this.survivalResetTimer = 0;
    this.timeLeftTicks = this.config.timeLimitSec * TICK_RATE;
    this.ticks = 0;
    const htfInterval =
      this.config.htfPointsTimeSec !== undefined
        ? Math.max(1, this.config.htfPointsTimeSec) * TICK_RATE
        : HTF_SEC_POINT;
    const infBaseInterval =
      this.config.infBlueLimitSec !== undefined
        ? Math.max(1, this.config.infBlueLimitSec) * TICK_RATE
        : HTF_SEC_POINT;
    this.htfTimer = htfInterval;
    this.infDefenseTimer = infBaseInterval;
    this.bulletTimeTimer = 0;
    this.bulletTimeSubTick = 0;
    this.healthCooldowns.clear();
    this.grenadeEffectTimer = 0;
    sound.setGrenadeEffectTimer(0);
    this.svBonusFrequency = Math.max(0, Math.min(5, this.config.bonusFrequency ?? 0));
    this.svSniperLine = Boolean(this.config.sniperLine);
    this.uiSniperLine =
      this.config.uiSniperLine !== undefined ? Boolean(this.config.uiSniperLine) : Boolean(this.config.sniperLine);

    // Stationary M2 Heavy Machine Guns (OBJECT_STATIONARY_GUN = 27; Cvar.pas:948 sv_stationaryguns defaults to False)
    this.stationaryGuns = this.config.stationaryGunsEnabled
      ? (this.map.stationaryGuns ?? []).map((sg, idx) => {
          const gy = findGroundY(sg.x, sg.y - 24, this.map.polys);
          return {
            id: idx + 1,
            x: sg.x,
            y: gy,
            angle: 0,
            operatorId: null,
            fireTimer: 0,
            heat: 0,
            overheated: false,
            muzzleFlash: 0,
            skeleton: createStationaryGunSkeleton(sg.x, gy),
          };
        })
      : [];

    // Pickups (Game.pas:687-693, Things.pas:1553-1602 SpawnBoxes: non-repeating spawn index, ±4 jitter, BoxSkeleton)
    if (this.map.medikits !== undefined || this.map.grenadePacks !== undefined) {
      this.pickups = [];
      if (!this.config.survival) {
        let pid = 1;
        const spawnSubset = (kind: 'medkit' | 'grenades', count: number) => {
          const pool = this.map.pickups
            .map((sp, idx) => ({ sp, idx }))
            .filter((entry) => entry.sp.kind === kind);
          if (pool.length === 0 || count <= 0) return;
          let lastIdx = -1;
          for (let i = 0; i < count; i++) {
            const avail = pool.length > 1 ? pool.filter((e) => e.idx !== lastIdx) : pool;
            const picked = avail[Math.floor(Math.random() * avail.length)];
            lastIdx = picked.idx;
            const px = picked.sp.x - 4 + Math.floor(Math.random() * 8);
            const py = picked.sp.y - 4 + Math.floor(Math.random() * 4);
            this.pickups.push({
              id: pid++,
              kind,
              x: px,
              y: py,
              spawnX: picked.sp.x,
              spawnY: picked.sp.y,
              lastSpawnIndex: picked.idx,
              active: true,
              respawnTimer: 0,
              interest: DEFAULT_INTEREST_TIME,
              staticType: false,
              collideCount: 0,
              skeleton: createBoxSkeleton(px, py, kind),
              bgStatus: BACKGROUND_TRANSITION,
              bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
              bgTestResult: false,
              bobOffset: 0,
            });
          }
        };
        spawnSubset('medkit', this.map.medikits ?? 0);
        if ((this.config.maxGrenades ?? DEFAULT_MAX_GRENADES) > 0) {
          spawnSubset('grenades', this.map.grenadePacks ?? 0);
        }
      }
    } else {
      // Exact Game.pas:687-706: survival spawns no kits; non-survival pre-spawns only medkit/grenades
      const spawnGrenades = (this.config.maxGrenades ?? DEFAULT_MAX_GRENADES) > 0;
      this.pickups = this.config.survival
        ? []
        : this.map.pickups
            .map((p, idx) => ({ p, idx }))
            .filter((entry) => entry.p.kind === 'medkit' || (spawnGrenades && entry.p.kind === 'grenades'))
            .map(({ p, idx }, outIdx) => {
              const kind = p.kind as 'medkit' | 'grenades';
              const px = p.x - 4 + Math.floor(Math.random() * 8);
              const py = p.y - 4 + Math.floor(Math.random() * 4);
              return {
                id: outIdx + 1,
                kind,
                x: px,
                y: py,
                spawnX: p.x,
                spawnY: p.y,
                lastSpawnIndex: idx,
                active: true,
                respawnTimer: 0,
                interest: DEFAULT_INTEREST_TIME,
                staticType: false,
                collideCount: 0,
                skeleton: createBoxSkeleton(px, py, kind),
                bgStatus: BACKGROUND_TRANSITION,
                bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
                bgTestResult: false,
                bobOffset: 0,
              };
            });
    }

    // Flags / Rambo bow (strictly from map spawnpoints; no invented fallback coords)
    this.flags = [];
    if (this.config.mode === 'ctf' || this.config.mode === 'inf') {
      const aSpawn = this.map.flagSpawns.alpha;
      const bSpawn = this.map.flagSpawns.bravo;
      if (this.config.mode === 'ctf') {
        if (aSpawn) this.flags.push(this.createHomeFlag(1, aSpawn));
        if (bSpawn) this.flags.push(this.createHomeFlag(2, bSpawn));
      } else if (bSpawn) {
        // INF: Alpha captures Bravo's flag and returns it to Alpha's base
        this.flags.push(this.createHomeFlag(2, bSpawn));
      }
    } else if (this.config.mode === 'pm' || this.config.mode === 'htf') {
      const cPos = this.map.flagSpawns.center;
      if (cPos) this.flags.push(this.createHomeFlag(0, cPos));
    } else if (this.config.mode === 'rambo') {
      const rPos = this.map.flagSpawns.rambo;
      if (rPos) {
        const rY = findGroundY(rPos.x, rPos.y, this.map.polys) - 18;
        this.pickups.push({
          id: 999,
          kind: 'bow',
          x: rPos.x,
          y: rY,
          spawnX: rPos.x,
          spawnY: rY,
          active: true,
          respawnTimer: 0,
          timeOut: FLAG_TIMEOUT,
          interest: BOW_INTEREST_TIME,
          staticType: false,
          collideCount: 0,
          skeleton: createRifleSkeleton(rPos.x, rY, 'bow', 0, 0, 1, 0, true),
          bgStatus: BACKGROUND_TRANSITION,
          bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
          bgTestResult: false,
          bobOffset: 0,
        });
      }
    }
  }

  private makeSlot(id: WeaponId): WeaponSlotState {
    const def = getWeaponDef(id, this.config.realistic);
    return {
      id,
      ammo: id === 'm79' ? 0 : def.ammo,
      maxAmmo: def.ammo,
      reloadTimer: 0,
      reloadMax: def.reloadTime,
      fireTimer: 0,
      startUpTimer: 0,
    };
  }

  private createPlayer(
    id: number,
    name: string,
    isBot: boolean,
    team: TeamId,
    primaryId: WeaponId,
    secondaryId: WeaponId,
    look: {
      shirt: string;
      pants: string;
      hair: string;
      skinColor?: string;
      head: 'helmet' | 'hat' | 'none';
      hairStyle?: number;
      chainStyle?: number;
      accuracy: number;
      grenadeFreq?: number;
      camper?: number;
      chatFreq?: number;
      deadKill?: boolean;
      dummy?: boolean;
      friend?: string;
      onStartUse?: number;
      chatKill?: string;
      chatDead?: string;
      chatLowHealth?: string;
      chatSeeEnemy?: string;
      chatWinning?: string;
    }
  ): Player {
    const maxHp = this.config.realistic ? REALISTIC_HEALTH : DEFAULT_HEALTH;
    // Net.pas:1703-1709 ApplyShirtColorFromTeam only overrides shirtColor, keeping pantsColor; Cvar.pas:987 sv_teamcolors
    const useTeamColor = this.config.teamColors !== false;
    const shirt =
      useTeamColor && team === 1
        ? TEAM_SHIRT_ALPHA
        : useTeamColor && team === 2
          ? TEAM_SHIRT_BRAVO
          : useTeamColor && team === 3
            ? TEAM_SHIRT_CHARLIE
            : useTeamColor && team === 4
              ? TEAM_SHIRT_DELTA
              : look.shirt;
    const pants = look.pants;
    const ceaseFire = this.config.survival ? DEFAULT_CEASEFIRE_TIME * 3 : DEFAULT_CEASEFIRE_TIME;

    return {
      id,
      name,
      isBot,
      team,
      alive: true,
      respawnTimer: 0,
      shirtColor: shirt,
      pantsColor: pants,
      skinColor: look.skinColor ?? DEFAULT_SKINCOLOR,
      hairColor: look.hair,
      hairStyle: look.hairStyle,
      chainStyle: look.chainStyle,
      headStyle: look.head,
      helmetOn: look.head !== 'none',
      dummy: look.dummy ?? false,
      jetColor: isBot ? '#ffbd24' : this.config.jetColor,
      x: (this.map.minX ?? 0) + this.map.width / 2,
      y: (this.map.minY ?? 0) + this.map.height / 2,
      vx: 0,
      vy: 0,
      onGround: false,
      onIce: false,
      crouching: false,
      prone: false,
      rolling: 0,
      rollDir: 1,
      jumpTicks: 0,
      jumpDir: 0,
      crouchTicks: 0,
      proneTicks: 0,
      facing: 1,
      aimAngle: 0,
      aimDist: 100,
      jetFuel: 0,
      maxJetFuel: 0,
      jetting: false,
      runCycle: 0,
      muzzleFlash: 0,
      fired: 0,
      hasCigar: 0,
      idleTime: DEFAULT_IDLETIME,
      idleRandom: -1,
      canMercy: true,
      binkAccum: 0,
      invulnTimer: ceaseFire,
      visible: this.config.realistic ? 0 : 45,
      onFireTimer: 0,
      onFireOwner: 0,
      bleeding: false,
      health: maxHp,
      maxHealth: maxHp,
      vest: 0,
      maxVest: DEFAULT_VEST,
      primary: this.makeSlot(primaryId),
      secondary: this.makeSlot(secondaryId),
      activeSlot: 'primary',
      selectedPrimaryId: primaryId,
      selectedSecondaryId: secondaryId,
      grenades: Math.floor((this.config.maxGrenades ?? DEFAULT_MAX_GRENADES) / 2),
      maxGrenades: this.config.maxGrenades ?? DEFAULT_MAX_GRENADES,
      hasClusters: false,
      grenadeCanThrow: true,
      canAutoReloadSpas: true,
      autoReloadWhenCanFire: false,
      aimDistCoef: DEFAULTAIMDIST,
      colliderDistance: 255,
      wasRunningLeft: false,
      wasJumping: false,
      wasThrowingGrenade: false,
      wasChangingWeapon: false,
      wasThrowingWeapon: false,
      wasReloadingWeapon: false,
      dontDropWeapon: false,
      bodyAnimSpeed: undefined,
      bonus: 'none',
      bonusTimer: 0,
      carryingFlag: 0,
      carryingYellowFlag: false,
      holdingBow: false,
      hasKnife: true,
      eagleSide: 1,
      proneToggle: false,
      rollCooldown: 0,
      mountedGunId: null,
      burstCount: 0,
      flagGrabCooldown: 0,
      fx: 0,
      fy: 0,
      oldX: (this.map.minX ?? 0) + this.map.width / 2,
      oldY: (this.map.minY ?? 0) + this.map.height / 2,
      prevPronePressed: false,
      onGroundPermanent: false,
      onGroundLastFrame: false,
      onGroundForLaw: false,
      standingPolyType: 'normal',
      positionMode: 0,
      oldDirection: 1,
      bodyAnimId: ANIM_ID.STAND,
      bodyAnimFrame: 1,
      bodyAnimCount: 0,
      legsAnimId: ANIM_ID.STAND,
      legsAnimFrame: 1,
      legsAnimCount: 0,
      bgStatus: BACKGROUND_TRANSITION,
      bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
      bgTestResult: false,
      skeleton: createGostekSkeleton(
        (this.map.minX ?? 0) + this.map.width / 2,
        (this.map.minY ?? 0) + this.map.height / 2,
        1
      ),
      thingCollisions: [],
      kills: 0,
      deaths: 0,
      captures: 0,
      multikillCount: 0,
      multikillTimer: 0,
      bot: {
        targetId: -1,
        thinkTimer: Math.floor(Math.random() * 20),
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 40 + Math.floor(Math.random() * 60),
        jumpCooldown: 0,
        grenadeCooldown: 180 + Math.floor(Math.random() * 200),
        favPrimary: primaryId,
        favSecondary: secondaryId,
        friend: look.friend,
        accuracy: look.accuracy,
        rawAccuracy: (look as { rawAccuracy?: number }).rawAccuracy ?? look.accuracy,
        grenadeFreq: look.grenadeFreq ?? 0,
        onStartUse: look.onStartUse ?? 0,
        camper: look.camper ?? 0,
        chatFreq: look.chatFreq ?? 0,
        chatKill: look.chatKill,
        chatDead: look.chatDead,
        chatLowHealth: look.chatLowHealth,
        chatSeeEnemy: look.chatSeeEnemy,
        chatWinning: look.chatWinning,
        deadKill: look.deadKill ?? false,
        currentWaypoint: 0,
        oldWaypoint: 0,
        nextWaypoint: 0,
        waypointTime: 0,
        waypointTimeoutCounter: WAYPOINT_TIMEOUT_SMALL,
        onePlaceCount: 0,
        fallSave: 0,
        goThing: false,
        pissedOff: 0,
        seekPos: null,
        stuckTimer: 0,
        lastX: 0,
      },
    };
  }

  private spawnBot(rosterIdx: number, team: TeamId): Player | null {
    const pool = this.getActiveBotPool();
    if (pool.length === 0) return null;
    const info = pool[rosterIdx % pool.length];
    const diffScale = (this.config.botDifficulty ?? BOTS_DIFFICULTY) / BOTS_DIFFICULTY;
    const botLook = {
      ...info,
      rawAccuracy: info.accuracy,
      accuracy: Math.trunc(info.accuracy * diffScale),
    };
    const id = this.nextId++;
    const favSecondary = this.resolveAllowedWeapon(info.favSecondary, 'secondary');
    const p = this.createPlayer(id, info.name, true, team, info.favPrimary, favSecondary, botLook);
    if (info.jetColor) p.jetColor = info.jetColor;
    this.players.push(p);
    this.placeAtSpawn(p, true);
    return p;
  }

  private placeAtSpawn(p: Player, isInitialCreate = false): void {
    // Exact Things.pas:680-698 RandomizeStart: match exact Team (including 0), fallback to any spawn if none found
    const teamSpawns = this.map.spawns.filter((s) => s.team === p.team);
    const pool = teamSpawns.length > 0 ? teamSpawns : this.map.spawns;
    if (pool.length === 0) {
      p.x = (this.map.minX ?? 0) + this.map.width / 2;
      p.y = (this.map.minY ?? 0) + this.map.height / 2;
      p.alive = true;
      return;
    }

    // Exact Sprites.pas:3547: RandomizeStart picks a random spawn from the team/global pool
    const bestSpawn = pool[Math.floor(Math.random() * pool.length)];

    p.x = bestSpawn.x;
    p.y = bestSpawn.y;
    p.prevX = bestSpawn.x;
    p.prevY = bestSpawn.y;
    p.oldX = bestSpawn.x;
    p.oldY = bestSpawn.y;
    p.vx = 0;
    p.vy = 0;
    p.fx = 0;
    p.fy = 0;
    p.prevPronePressed = false;
    p.onGround = false;
    p.onGroundPermanent = false;
    p.onGroundLastFrame = false;
    p.onGroundForLaw = false;
    p.onIce = false;
    p.standingPolyType = 'normal';
    p.positionMode = 0;
    p.oldDirection = p.facing;
    p.bodyAnimId = ANIM_ID.STAND;
    p.bodyAnimFrame = 1;
    p.bodyAnimCount = 0;
    p.legsAnimId = ANIM_ID.STAND;
    p.legsAnimFrame = 1;
    p.legsAnimCount = 0;
    p.bgStatus = BACKGROUND_TRANSITION;
    p.bgPolyIdx = BACKGROUND_POLY_UNKNOWN;
    p.bgTestResult = false;
    p.skeleton = createGostekSkeleton(p.x, p.y, p.facing);
    p.thingCollisions = [];
    p.alive = true;
    p.respawnTimer = 0;
    p.deadTime = 0;
    p.maxHealth = this.config.realistic ? REALISTIC_HEALTH : DEFAULT_HEALTH;
    p.health = p.maxHealth;
    p.vest = 0;
    // Exact PolyMap.pas:166,201-202 & Cvar.pas:1042: StartJet defaults to 0; grenades always use sv_maxgrenades
    const mapJet = this.map.jetAmount ?? 0;
    p.maxJetFuel = mapJet;
    p.jetFuel = mapJet;
    p.jetting = false;
    p.crouching = false;
    p.prone = false;
    p.proneToggle = false;
    p.rolling = 0;
    p.rollCooldown = 0;
    p.jumpTicks = 0;
    p.jumpDir = 0;
    p.crouchTicks = 0;
    p.proneTicks = 0;
    p.helmetOn = p.headStyle !== 'none';
    p.grenades = Math.floor(p.maxGrenades / 2); // Sprites.pas:389,3580: sv_maxgrenades div 2
    p.hasClusters = false;
    p.grenadeCanThrow = true;
    p.canAutoReloadSpas = true;
    p.autoReloadWhenCanFire = false;
    p.aimDistCoef = DEFAULTAIMDIST;
    p.colliderDistance = 255;
    p.wasRunningLeft = false;
    p.wasJumping = false;
    p.wasThrowingGrenade = false;
    p.wasChangingWeapon = false;
    p.wasThrowingWeapon = false;
    p.wasReloadingWeapon = false;
    p.dontDropWeapon = false;
    p.bodyAnimSpeed = undefined;
    p.bonus = 'none';
    p.bonusTimer = 0;
    p.onFireTimer = 0;
    p.bleeding = false;
    // Sprites.pas:325 (CreateSprite: sv_survivalmode) vs Sprites.pas:3570 (Respawn: sv_advancemode)
    p.invulnTimer = (isInitialCreate ? this.config.survival : this.config.advanceMode)
      ? DEFAULT_CEASEFIRE_TIME * 3
      : DEFAULT_CEASEFIRE_TIME;
    p.visible = this.config.realistic ? 0 : 45;
    p.fired = 0;
    p.hasCigar = 0;
    p.idleTime = DEFAULT_IDLETIME;
    p.idleRandom = -1;
    p.canMercy = true;
    // Exact Sprites.pas:3738-3750 OnStartUse smoke/cigar idle pose override for bots
    if (p.isBot && p.bot.onStartUse !== undefined && p.bot.onStartUse !== 255) {
      if (p.bot.onStartUse === 1) {
        p.idleTime = 0;
        p.idleRandom = 1;
      } else if (p.bot.onStartUse === 2) {
        p.idleTime = 0;
        p.idleRandom = 0;
      }
    }
    this.healthCooldowns.delete(p.id);
    p.holdingBow = false;
    p.hasKnife = true;
    p.eagleSide = 1;
    p.carryingFlag = 0;
    p.carryingYellowFlag = false;
    p.mountedGunId = null;
    p.burstCount = 0;
    p.flagGrabCooldown = 0;
    p.binkAccum = 0;
    if (p.bot) {
      p.bot.pissedOff = 0;
      p.bot.goThing = false;
      p.bot.currentWaypoint = 0;
      p.bot.nextWaypoint = 0;
      p.bot.waypointTime = 0;
      p.bot.onePlaceCount = 0;
      p.bot.stuckTimer = 0;
      p.bot.fallSave = 0;
    }
    const advanceReq = Math.max(1, this.config.advanceAmount ?? 2);
    const primaryUnlocked = !this.config.advanceMode || p.kills >= advanceReq;
    if (p.isBot) {
      // Exact Sprites.pas:3678-3757 bot weapon selection & randomization on every respawn
      const disabledSet = new Set(this.config.disabledWeapons ?? []);
      const isAllowed = (id: WeaponId) => !disabledSet.has(id);
      const allowedPrimaries = PRIMARY_WEAPON_IDS.filter((w) => isAllowed(w));
      const allowedSecondaries = SECONDARY_WEAPON_IDS.filter((w) => isAllowed(w));
      const weaponsInGame = allowedPrimaries.length + allowedSecondaries.length;
      const fav = p.bot.favPrimary;
      const isSecondaryFav =
        fav === 'colt' || fav === 'knife' || fav === 'chainsaw' || fav === 'law';
      let chosenPrimary: WeaponId = p.selectedPrimaryId;
      let chosenSecondary: WeaponId = isAllowed(p.selectedSecondaryId)
        ? p.selectedSecondaryId
        : 'noweapon';

      if (
        fav !== 'noweapon' &&
        fav !== 'knife' &&
        fav !== 'chainsaw' &&
        fav !== 'law' &&
        !p.dummy
      ) {
        if (allowedPrimaries.length > 0) {
          let guard = 0;
          do {
            if (Math.floor(Math.random() * 2) === 0) {
              chosenPrimary = fav;
            } else {
              chosenPrimary = PRIMARY_WEAPON_IDS[Math.floor(Math.random() * 9)];
            }
            if (weaponsInGame < 6 && isAllowed('minigun')) {
              chosenPrimary = 'minigun';
            }
            if (this.config.advanceMode) {
              chosenPrimary = allowedPrimaries[0] ?? 'noweapon';
              break;
            }
            guard++;
          } while (
            guard < 64 &&
            chosenPrimary !== 'noweapon' &&
            !isAllowed(chosenPrimary) &&
            !this.config.advanceMode
          );
          if (chosenPrimary !== 'noweapon' && !isAllowed(chosenPrimary)) {
            chosenPrimary = allowedPrimaries[0] ?? 'noweapon';
          }
        }
      }
      if (allowedPrimaries.length === 0) {
        chosenPrimary = 'noweapon';
      }
      if (fav === 'noweapon' || isSecondaryFav || p.dummy) {
        chosenPrimary = fav;
        chosenSecondary = 'noweapon';
      }
      if (PRIMARY_WEAPON_IDS.includes(chosenPrimary) && !isAllowed(chosenPrimary)) {
        chosenPrimary = 'noweapon';
      }
      if (weaponsInGame === 0) {
        chosenPrimary = 'noweapon';
      }
      const effectivePrimary: WeaponId =
        !primaryUnlocked && PRIMARY_WEAPON_IDS.includes(chosenPrimary)
          ? 'noweapon'
          : chosenPrimary;
      p.primary = this.makeSlot(effectivePrimary);
      p.secondary = this.makeSlot(chosenSecondary);
      p.activeSlot = effectivePrimary !== 'noweapon' || chosenSecondary === 'noweapon' ? 'primary' : 'secondary';
    } else {
      p.primary = primaryUnlocked ? this.makeSlot(p.selectedPrimaryId) : this.makeSlot('noweapon');
      p.secondary = this.makeSlot(p.selectedSecondaryId);
      p.activeSlot = primaryUnlocked ? 'primary' : 'secondary';
    }
    // Exact Sprites.pas:3858-3869 & Things.pas:476-485: spawn ParaSkeleton (para.po, Scale=5.0) when clear air below exceeds PARA_DISTANCE - 10
    const groundBelow = raycastPolys(p.x, p.y, p.x, p.y + PARA_DISTANCE, this.map.polys, false, p.team, false);
    p.hasParachute = !groundBelow || dist(p.x, p.y, groundBelow.x, groundBelow.y) > PARA_DISTANCE - 10;
    p.paraSkeleton = p.hasParachute
      ? createParachuteSkeleton(p.skeleton?.pos[12]?.x ?? p.x, p.skeleton?.pos[12]?.y ?? p.y - 19.5)
      : undefined;

    // Exact Sprites.pas:3542-3543 & 3782-3787: SFX_WERMUSIC for local respawn, SFX_SPAWN for others
    if (this.phase === 'playing') {
      if (p.id === this.myPlayerId) {
        sound.playRespawnMusic();
      } else {
        sound.playSpawn(this.getAttenuation(p.x, p.y));
      }
    }
    this.particles.push({
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      size: 6,
      color: p.shirtColor,
      alpha: 1,
      life: 0,
      maxLife: 33,
      gravity: GRAVITY * SPARK_GRAVITY_MULT,
      drag: SPARK_EDAMPING,
      kind: 'smoke',
      sparkKind: 'spawnspark',
      sparkStyle: 25,
      scale: 1,
      rot: 0,
    });
  }

  public getMyPlayer(): Player | undefined {
    return this.players.find((p) => p.id === this.myPlayerId);
  }

  public isSpectating(): boolean {
    return this.phase !== 'menu' && Boolean(this.config.spectatorMode) && this.myPlayerId === -1;
  }

  public setSpectateTarget(id: number | null): void {
    this.spectateTargetId = id;
    this.spectatePanX = 0;
    this.spectatePanY = 0;
    this.emitHud();
  }

  public cycleSpectateTarget(dir: 1 | -1): void {
    const candidates = this.players.filter((p) => p.id !== this.myPlayerId);
    if (candidates.length === 0) {
      this.setSpectateTarget(null);
      return;
    }
    const aliveFirst = candidates.filter((p) => p.alive);
    const list = aliveFirst.length > 0 ? aliveFirst : candidates;
    const curIdx = list.findIndex((p) => p.id === this.spectateTargetId);
    const nextIdx =
      curIdx === -1
        ? dir > 0
          ? 0
          : list.length - 1
        : (curIdx + dir + list.length) % list.length;
    this.setSpectateTarget(list[nextIdx].id);
  }

  public addSpectatePan(dxScreen: number, dyScreen: number): void {
    if (!this.isSpectating()) return;
    const zoom = Math.max(0.25, this.camera.zoom || 1);
    const maxPanX = Math.max(120, this.map.width * 0.5);
    const maxPanY = Math.max(120, this.map.height * 0.5);
    this.spectatePanX = clamp(this.spectatePanX + dxScreen / zoom, -maxPanX, maxPanX);
    this.spectatePanY = clamp(this.spectatePanY + dyScreen / zoom, -maxPanY, maxPanY);
  }

  public resetSpectatePan(): void {
    this.spectatePanX = 0;
    this.spectatePanY = 0;
    this.emitHud();
  }

  private getSpectateFollowTarget(): Player | null {
    if (this.spectateTargetId !== null) {
      const explicit = this.players.find((p) => p.id === this.spectateTargetId && p.alive);
      if (explicit) return explicit;
    }
    return this.pickAutoSpectateTarget();
  }

  private pickAutoSpectateTarget(): Player | null {
    const alive = this.players.filter((p) => p.alive && p.id !== this.myPlayerId);
    if (alive.length === 0) {
      this.spectateAutoTargetId = null;
      return null;
    }
    const isTeamMode =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';

    let best: Player = alive[0];
    let bestScore = -Infinity;
    let currentTarget: Player | null = null;
    let currentScore = -Infinity;

    for (const p of alive) {
      let score = 0;
      if (p.carryingFlag !== 0 || p.carryingYellowFlag || p.holdingBow) score += 100;
      const lastAct = this.lastActionTick.get(p.id) ?? -9999;
      if (this.ticks - lastAct <= 120) score += 60;
      if ((p.fired ?? 0) > 0 || p.muzzleFlash > 0 || p.wantsFire) score += 40;
      if (p.bonus !== 'none') score += 25;

      let nearestEnemy = 9999;
      for (const other of alive) {
        if (other.id === p.id) continue;
        if (isTeamMode && p.team !== 0 && other.team === p.team) continue;
        const d = dist(p.x, p.y, other.x, other.y);
        if (d < nearestEnemy) nearestEnemy = d;
      }
      if (nearestEnemy < 9999) {
        score += Math.max(0, 50 - nearestEnemy / 16);
      }
      if (p.id === this.spectateAutoTargetId) {
        score += 20;
        currentTarget = p;
        currentScore = score;
      }
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }

    if (
      currentTarget &&
      currentTarget.id !== best.id &&
      this.spectateSwitchCooldown > 0 &&
      bestScore < currentScore + 50
    ) {
      return currentTarget;
    }

    if (this.spectateAutoTargetId !== best.id) {
      this.spectateAutoTargetId = best.id;
      this.spectateSwitchCooldown = 150;
    }
    return best;
  }

  public getActiveSlot(p: Player): WeaponSlotState {
    return p.activeSlot === 'primary' ? p.primary : p.secondary;
  }

  public step(input: InputState): void {
    if (this.phase === 'paused' || this.phase === 'ended') {
      this.updateWeather();
      return;
    }

    if (this.bulletTimeTimer > 0) {
      this.bulletTimeTimer--;
      this.bulletTimeSubTick++;
      if (this.bulletTimeSubTick % 3 !== 0) {
        this.updateWeather();
        return;
      }
    }

    this.ticks++;
    this.waveRespawnCounter--;
    if (this.waveRespawnCounter < 1) {
      this.waveRespawnCounter = this.waveRespawnTime;
    }
    this.prevCamera = { ...this.camera };

    if (this.grenadeEffectTimer > 0) {
      this.grenadeEffectTimer = Math.max(0, this.grenadeEffectTimer - 1);
      sound.setGrenadeEffectTimer(this.grenadeEffectTimer);
    }

    if (this.bigMessage) {
      this.bigMessage.timer--;
      if (this.bigMessage.timer <= 0) this.bigMessage = null;
    }

    if (this.phase === 'playing' && this.config.timeLimitSec > 0) {
      this.timeLeftTicks--;
      if (this.timeLeftTicks <= 0) {
        this.timeLeftTicks = 0;
        this.endMatch();
        return;
      }
      // Exact UpdateFrame.pas:270-307 SFX_SIGNAL countdown ticks
      if (
        (this.timeLeftTicks < 601 && this.timeLeftTicks % 60 === 0) ||
        (this.timeLeftTicks >= 601 && this.timeLeftTicks < 3601 && this.timeLeftTicks % 600 === 0) ||
        (this.timeLeftTicks >= 3601 && this.timeLeftTicks < 18001 && this.timeLeftTicks % 3600 === 0) ||
        (this.timeLeftTicks >= 18001 && this.timeLeftTicks % 18000 === 0)
      ) {
        sound.playSignal();
      }
    }

    // Survival mode round reset countdown
    if (this.config.survival && this.survivalResetTimer > 0) {
      this.survivalResetTimer--;
      if (this.survivalResetTimer <= 0) {
        this.survivalRound++;
        this.bullets = [];
        // Exact Cvar.pas:1050 & Sprites.pas:3520: sv_survivalmode_clearweapons defaults to False
        if (this.config.survivalClearWeapons) {
          this.droppedWeapons = [];
        }
        for (const flag of this.flags) {
          this.resetFlagHome(flag);
        }
        for (const item of this.pickups) {
          if (item.kind !== 'bow') {
            item.active = true;
            item.respawnTimer = 0;
          }
        }
        for (const p of this.players) this.placeAtSpawn(p);
      }
    }

    // Update respawn timers & resolve player/bot controls before stationary guns (UpdateFrame order)
    const tickControls: {
      p: Player;
      baseCtrl: InputState;
      ctrl: InputState;
      bothSides: boolean;
    }[] = [];

    for (const p of this.players) {
      if (!p.alive) {
        p.deadTime = (p.deadTime ?? 0) + 1;
        if (!this.config.survival) {
          p.respawnTimer--;
          if (p.respawnTimer <= 0) {
            this.placeAtSpawn(p);
          }
        }
        continue;
      }

      if (p.invulnTimer > 0) p.invulnTimer--;
      const hc = this.healthCooldowns.get(p.id) ?? 0;
      if (hc > 0) this.healthCooldowns.set(p.id, hc - 1);
      if (p.muzzleFlash > 0) p.muzzleFlash--;
      p.fired = 0;
      // UpdateFrame.pas:238: Dec(HitSprayCounter) each tick
      if (p.binkAccum > 0) p.binkAccum = Math.max(0, p.binkAccum - 1);
      if (p.rollCooldown > 0) p.rollCooldown--;
      if ((p.flagGrabCooldown ?? 0) > 0) p.flagGrabCooldown = (p.flagGrabCooldown ?? 0) - 1;
      if (p.multikillTimer > 0) {
        p.multikillTimer--;
        if (p.multikillTimer <= 0) p.multikillCount = 0;
      }
      if (p.bonusTimer > 0) {
        p.bonusTimer--;
        if (p.bonusTimer <= 0) {
          p.bonus = 'none';
        }
      }

      // Exact Sprites.pas:796-825: OnFire visual fire/smoke sparks (Style 36 plomyk, Style 37 blacksmoke)
      if (p.onFireTimer > 0) {
        p.onFireTimer--;
        const fireFactor = Math.max(1, Math.round(ONFIRE_TIME / 80)); // 3
        let rndFire = FIRE_RANDOM_NORMAL;
        if (this.particles.length > 170) rndFire = FIRE_RANDOM_LOW;
        if (this.particles.length < 17) rndFire = FIRE_RANDOM_HIGH;
        if ((this.config.maxParticles ?? 557) < MAX_SPARKS - 10) rndFire *= 2;
        if (p.skeleton) {
          for (let j = 1; j <= 20; j++) {
            if (j % fireFactor === 0 && p.skeleton.active[j]) {
              const jp = p.skeleton.pos[j];
              const jvx = (jp.x - p.skeleton.oldPos[j].x) * 0.3;
              const jvy = (jp.y - p.skeleton.oldPos[j].y) * 0.3;
              if (Math.floor(Math.random() * rndFire) === 0) {
                this.particles.push({
                  x: jp.x,
                  y: jp.y + 3,
                  vx: jvx,
                  vy: jvy,
                  size: 3.5,
                  color: '#ff8b1f',
                  alpha: 1,
                  life: 0,
                  maxLife: 35,
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'fire',
                  sparkStyle: 36,
                  sparkKind: 'plomyk',
                });
                if (Math.floor(Math.random() * 8) === 0) sound.playOnFire(this.getAttenuation(p.x, p.y));
                if (Math.floor(Math.random() * 2) === 0) sound.playFireCrack(this.getAttenuation(p.x, p.y));
              } else if (Math.floor(Math.random() * Math.max(1, Math.trunc(rndFire / 3))) === 0) {
                this.particles.push({
                  x: jp.x,
                  y: jp.y + 3,
                  vx: jvx,
                  vy: jvy,
                  size: 3.5,
                  color: '#3a3530',
                  alpha: 1,
                  life: 0,
                  maxLife: 75,
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'smoke',
                  sparkStyle: 37,
                  sparkKind: 'blacksmoke',
                });
              }
            }
          }
        }
      }

      // Exact Sprites.pas:1276-1280: holding Rambo Bow restores +1 HP every 3 ticks up to STARTHEALTH
      if (this.ticks % 3 === 0 && p.holdingBow && p.health < p.maxHealth) {
        p.health = Math.min(p.maxHealth, p.health + 1);
      }

      // Exact Sprites.pas:1202-1247: BONUS_BERSERKER, BONUS_FLAMEGOD, and low-health hurt bleeding
      const lowSparksBudget = (this.config.maxParticles ?? 557) < MAX_SPARKS - 10;
      if (p.bonus === 'berserker' && p.skeleton?.active[19]) {
        const p19 = p.skeleton.pos[19];
        const op19 = p.skeleton.oldPos[19];
        const rndB = lowSparksBudget ? 2 * BLOOD_RANDOM_HIGH : BLOOD_RANDOM_HIGH;
        if (Math.floor(Math.random() * rndB) === 0) {
          this.particles.push({
            x: p19.x - 5 + Math.floor(Math.random() * 11),
            y: p19.y - 5 + Math.floor(Math.random() * 11),
            vx: p19.x - op19.x,
            vy: p19.y - op19.y - 1.38,
            size: 3,
            color: '#cf1616',
            alpha: 1,
            life: 0,
            maxLife: 55 - Math.floor(Math.random() * 20),
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'blood',
            sparkStyle: 5,
          });
        }
      }
      if (p.bonus === 'flamegod' && p.skeleton?.active[19]) {
        const p19 = p.skeleton.pos[19];
        const op19 = p.skeleton.oldPos[19];
        const rndF = lowSparksBudget ? 2 * BLOOD_RANDOM_HIGH : BLOOD_RANDOM_HIGH;
        if (Math.floor(Math.random() * rndF) === 0) {
          this.particles.push({
            x: p19.x - 5 + Math.floor(Math.random() * 11),
            y: p19.y - 5 + Math.floor(Math.random() * 11),
            vx: p19.x - op19.x,
            vy: p19.y - op19.y - 1.38,
            size: 3.5,
            color: '#ff8b1f',
            alpha: 1,
            life: 0,
            maxLife: 40 - Math.floor(Math.random() * 10),
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'fire',
            sparkStyle: 36,
            sparkKind: 'plomyk',
          });
        }
      }
      if (p.health < HURT_HEALTH && p.skeleton?.active[5]) {
        const p5 = p.skeleton.pos[5];
        const op5 = p.skeleton.oldPos[5];
        const rndHurt = lowSparksBudget ? 2 * BLOOD_RANDOM_NORMAL : BLOOD_RANDOM_NORMAL;
        if (Math.floor(Math.random() * rndHurt) === 0) {
          this.particles.push({
            x: p5.x + 2,
            y: p5.y,
            vx: p5.x - op5.x,
            vy: p5.y - op5.y,
            size: 2,
            color: '#b81414',
            alpha: 1,
            life: 0,
            maxLife: 65 - Math.floor(Math.random() * 10),
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'blood',
            sparkStyle: 4,
          });
        }
      }

      // Exact Sprites.pas:1284-1311: HasCigar = 10 periodic smoke puffs every 160 ticks
      if (p.hasCigar === 10 && this.ticks % 160 === 0 && p.skeleton?.active[9]) {
        const p9 = p.skeleton.pos[9];
        const emitCigarPuff = (dx: number, vy: number) => {
          this.particles.push({
            x: p9.x + p.facing * dx,
            y: p9.y - 2,
            vx: 0,
            vy,
            size: 3.5,
            color: '#d8dcd8',
            alpha: 1,
            life: 0,
            maxLife: 55,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 31,
            sparkKind: 'lilsmoke',
          });
        };
        emitCigarPuff(4, -0.75);
        if (Math.floor(Math.random() * 2) === 0) {
          emitCigarPuff(4.1, -0.69);
          sound.playSmoke(this.getAttenuation(p.x, p.y));
          if (Math.floor(Math.random() * 2) === 0) {
            emitCigarPuff(3.9, -0.81);
          }
        }
      }

      // Determine controls (player or bot)
      const baseCtrl = p.isBot ? this.computeBotInput(p) : this.weaponMenuOpen || this.chatOpen ? this.emptyInput() : input;
      p.wantsFire = baseCtrl.fire;
      const { ctrl, bothSides } = this.resolvePlayerControl(p, baseCtrl);
      if (!p.isBot && !this.weaponMenuOpen && !this.chatOpen) {
        if (
          (input.instantThrowGrenade || input.instantThrowWeapon) &&
          (input.instantThrowAimX || input.instantThrowAimY)
        ) {
          this.applyTwinStickAim(p, input.instantThrowAimX ?? 0, input.instantThrowAimY ?? 0);
        } else if (input.throwAimActive && (input.throwAimX || input.throwAimY)) {
          this.applyTwinStickAim(p, input.throwAimX ?? 0, input.throwAimY ?? 0);
        } else if (input.twinAimActive && (input.twinAimX || input.twinAimY)) {
          this.applyTwinStickAim(p, input.twinAimX ?? 0, input.twinAimY ?? 0);
        } else if (!this.touchMode) {
          this.applyMouseAim(p, input.mouseX, input.mouseY);
        }
      }

      tickControls.push({ p, baseCtrl, ctrl, bothSides });
    }

    this.updateStationaryGuns();

    for (const { p, baseCtrl, ctrl, bothSides } of tickControls) {
      p.prevX = p.x;
      p.prevY = p.y;
      this.updatePlayerMovement(p, ctrl, bothSides, baseCtrl);
      this.updatePlayerCombat(p, ctrl, baseCtrl);
      if ((p.fired ?? 0) > 0 || p.muzzleFlash > 0 || p.wantsFire) {
        this.lastActionTick.set(p.id, this.ticks);
      }
    }
    this.updateBullets();
    this.updatePickups();
    this.updatePeriodicBonuses();
    this.updateFlags();
    this.updateDroppedWeapons();
    this.updateRagdolls();
    this.updateParticles();
    this.updateRealisticVisibility();
    this.updateWeather();
    this.updateCursorText(input);
    this.updateCamera(input);

    // Prune old killfeed & chat entries (Cvar.pas:852,854 range 0..50)
    const now = performance.now();
    const kfCap = Math.max(0, Math.min(50, this.config.killFeedLength ?? 15));
    const chatCap = Math.max(0, Math.min(50, this.config.chatLength ?? 6));
    if (kfCap === 0) {
      if (this.killFeed.length > 0) this.killFeed = [];
    } else if (
      this.killFeed.length > 0 &&
      (this.killFeed.length > kfCap || now - this.killFeed[0].timestamp >= 9000)
    ) {
      this.killFeed = this.killFeed.filter((k) => now - k.timestamp < 9000).slice(-kfCap);
    }
    if (chatCap === 0) {
      if (this.chatMessages.length > 0) this.chatMessages = [];
    } else if (
      this.chatMessages.length > 0 &&
      (this.chatMessages.length > chatCap || now - this.chatMessages[0].timestamp >= 14000)
    ) {
      this.chatMessages = this.chatMessages.filter((c) => now - c.timestamp < 14000).slice(-chatCap);
    }

    // Check HUD emit
    this.hudThrottle++;
    if (this.hudThrottle >= 4) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private emptyInput(): InputState {
    return {
      left: false, right: false, up: false, down: false, prone: false, jet: false,
      fire: false, fireJustPressed: false, grenade: false, grenadeJustReleased: false,
      reload: false, switchWeapon: false, dropWeapon: false,
      mouseX: this.viewport.width / 2, mouseY: this.viewport.height / 2, jumpJustPressed: false,
    };
  }

  private resolvePlayerControl(p: Player, raw: InputState): { ctrl: InputState; bothSides: boolean } {
    const ctrl: InputState = { ...raw };
    const bothSides = ctrl.left && ctrl.right;
    if (p.isBot) return { ctrl, bothSides };

    // Exact Control.pas:176-202 Left+Right direction resolution
    if (bothSides) {
      if (p.wasJumping) {
        if (p.wasRunningLeft) ctrl.right = false;
        else ctrl.left = false;
      } else {
        if (p.wasRunningLeft) ctrl.left = false;
        else ctrl.right = false;
      }
    } else {
      p.wasRunningLeft = ctrl.left;
      p.wasJumping = ctrl.up;
    }

    // Exact Control.pas:98-103, 205-239 AreConflictingKeysPressed & priority deactivation
    const conflictCount = (c: InputState) =>
      (c.grenade ? 1 : 0) + (c.switchWeapon ? 1 : 0) + (c.dropWeapon ? 1 : 0) + (c.reload ? 1 : 0);
    if (conflictCount(ctrl) > 1) {
      if (p.wasThrowingGrenade) ctrl.grenade = false;
      else if (p.wasChangingWeapon) ctrl.switchWeapon = false;
      else if (p.wasThrowingWeapon) ctrl.dropWeapon = false;
      else if (p.wasReloadingWeapon) ctrl.reload = false;
      while (conflictCount(ctrl) > 1) {
        if (ctrl.reload) ctrl.reload = false;
        else if (ctrl.switchWeapon) ctrl.switchWeapon = false;
        else if (ctrl.dropWeapon) ctrl.dropWeapon = false;
        else if (ctrl.grenade) ctrl.grenade = false;
      }
    } else {
      p.wasThrowingGrenade = ctrl.grenade;
      p.wasChangingWeapon = ctrl.switchWeapon;
      p.wasThrowingWeapon = ctrl.dropWeapon;
      p.wasReloadingWeapon = ctrl.reload;
    }

    return { ctrl, bothSides };
  }

  private applyTwinStickAim(p: Player, ax: number, ay: number): void {
    const mag = Math.hypot(ax, ay);
    if (mag < 0.08) return;
    const nx = ax / mag;
    const ny = ay / mag;
    p.aimAngle = Math.atan2(ny, nx);
    p.aimDist = 10000;
    p.facing = nx >= 0 ? 1 : -1;
  }

  private applyMouseAim(p: Player, screenX: number, screenY: number): void {
    const worldX = this.camera.x + (screenX - this.viewport.width / 2) / this.camera.zoom;
    const worldY = this.camera.y + (screenY - this.viewport.height / 2) / this.camera.zoom;
    const shoulderY = p.y - (p.prone ? 10 : p.crouching ? 20 : 25);
    const origin = p.skeleton?.pos[15] ?? { x: p.x, y: shoulderY };
    const dx = worldX - origin.x;
    const dy = worldY - origin.y;
    p.aimAngle = Math.hypot(dx, dy) < 1e-4 ? (p.facing === 1 ? 0 : Math.PI) : Math.atan2(dy, dx);
    p.aimDist = Math.hypot(dx, dy);
    p.facing = worldX >= p.x ? 1 : -1;
  }

  private updatePlayerMovement(
    p: Player,
    ctrl: InputState,
    bothSides = ctrl.left && ctrl.right,
    rawInput?: InputState
  ): void {
    const hasFlag = p.carryingFlag !== 0 || p.carryingYellowFlag;
    const curLegsId = p.legsAnimId ?? ANIM_ID.STAND;
    // Exact Control.pas:350-406: backflip does not consume or require jet fuel
    const isBackflipInput =
      ctrl.jet &&
      ((curLegsId === ANIM_ID.JUMP_SIDE &&
        ((p.facing === -1 && ctrl.right) || (p.facing === 1 && ctrl.left) || bothSides)) ||
        (curLegsId === ANIM_ID.ROLL_BACK && ctrl.up));
    const prevJetFuel = p.jetFuel;
    const canJet = ctrl.jet && !isBackflipInput && prevJetFuel > 0;
    if (canJet) {
      p.jetting = true;
      // Exact Control.pas:410-413: Dec(JetsCount); if (JetsCount = 1) and Control.Jetpack then JetsCount := 0
      const nextFuel = Math.max(0, prevJetFuel - 1);
      p.jetFuel = nextFuel === 1 ? 0 : nextFuel;
      if (!p.isBot) sound.playJet();
      // Exact Control.pas:378-404: Pos[1] & Pos[2] jet sparks (Style 1 smoke life 75, Style 62 jetfire life 40)
      const jetBoots: readonly [number, number, number][] = [
        [1, 5, 4],
        [2, 6, 3],
      ];
      for (const [footIdx, toIdx, fromIdx] of jetBoots) {
        const footPos = p.skeleton?.pos[footIdx] ?? { x: p.x + (footIdx === 1 ? -4 : 4), y: p.y - 2 };
        const ax = footPos.x - 1;
        const ay = footPos.y + 3;
        const pTo = p.skeleton?.pos[toIdx];
        const pFrom = p.skeleton?.pos[fromIdx];
        let bx = 0;
        let by = 0.5;
        if (pTo && pFrom) {
          const dx = pTo.x - pFrom.x;
          const dy = pTo.y - pFrom.y;
          const len = Math.hypot(dx, dy);
          if (len > 1e-6) {
            bx = (dx / len) * -0.5;
            by = (dy / len) * -0.5;
          }
        }
        if (Math.floor(Math.random() * 8) === 0) {
          this.particles.push({
            x: ax,
            y: ay,
            vx: p.vx,
            vy: p.vy,
            size: 4,
            color: '#ffffff',
            alpha: 1,
            life: 0,
            maxLife: 75,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 1,
            sparkKind: 'smoke',
          });
        }
        if (Math.floor(Math.random() * 7) === 0) {
          this.particles.push({
            x: ax,
            y: ay,
            vx: bx,
            vy: by,
            size: 4,
            color: p.jetColor,
            alpha: 1,
            life: 0,
            maxLife: 40,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'jet',
            sparkStyle: 62,
            sparkKind: 'jetfire',
          });
        }
      }
    } else {
      p.jetting = false;
      // Exact Sprites.pas:1182-1185: recharge only when Control.Jetpack is not pressed
      if (!ctrl.jet && p.jetFuel < p.maxJetFuel && (p.onGround || this.ticks % 2 === 0)) {
        p.jetFuel = Math.min(p.maxJetFuel, p.jetFuel + 1);
      }
    }

    const physState = {
      x: p.x,
      y: p.y,
      oldX: p.oldX ?? p.x,
      oldY: p.oldY ?? p.y,
      vx: p.vx,
      vy: p.vy,
      fx: p.fx ?? 0,
      fy: p.fy ?? 0,
      direction: p.facing,
      oldDirection: p.oldDirection ?? p.facing,
      onGround: p.onGround,
      onGroundPermanent: p.onGroundPermanent ?? p.onGround,
      onGroundLastFrame: p.onGroundLastFrame ?? p.onGround,
      onGroundForLaw: p.onGroundForLaw ?? p.onGround,
      onIce: p.onIce,
      standingPolyType: p.standingPolyType ?? 'normal',
      positionMode: (p.prone && p.legsAnimId !== ANIM_ID.GET_UP
        ? 2
        : p.crouching
          ? 1
          : (!p.prone && p.positionMode === 2) || (!p.crouching && p.positionMode === 1)
            ? 0
            : (p.positionMode ?? 0)) as 0 | 1 | 2,
      jetsCount: prevJetFuel,
      maxJets: p.maxJetFuel,
      holdedThing: hasFlag ? 1 : 0,
      team: p.team,
      legsAnim: {
        id: p.legsAnimId ?? ANIM_ID.STAND,
        currFrame: p.legsAnimFrame ?? 1,
        count: p.legsAnimCount ?? 0,
      },
      bodyAnim: {
        id: p.bodyAnimId ?? ANIM_ID.STAND,
        currFrame: p.bodyAnimFrame ?? 1,
        count: p.bodyAnimCount ?? 0,
        speed: p.bodyAnimSpeed,
      },
      bgState: {
        status: p.bgStatus ?? BACKGROUND_TRANSITION,
        polyIdx: p.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
        testResult: p.bgTestResult ?? false,
      },
      prevPronePressed: p.prevPronePressed ?? false,
      hasParachute: Boolean(p.hasParachute),
    };

    let hurtApplied = false;
    let regenApplied = false;
    let explodeApplied = false;
    let fallApplied = false;
    stepPlayerPhysics(
      physState,
      {
        left: ctrl.left,
        right: ctrl.right,
        up: ctrl.up,
        down: ctrl.down,
        prone: ctrl.prone,
        jet: ctrl.jet,
        bothSides,
      },
      this.map.polys,
      this.config.realistic,
      this.ticks,
      {
        onDeadly: (polyType) => {
          if (!p.alive) return;
          const amount = polyType === 'bloodyDeadly' ? 450 + p.health : 50 + p.health;
          this.applyDamage(p, amount, p.id, 'knife', 'head', physState.x, physState.y - 10, false);
        },
        onHurt: (amount, isLava, pos, polyType) => {
          if (!p.alive) return;
          if (amount > 0 && !hurtApplied) {
            hurtApplied = true;
            sound.playSpecialPoly(polyType === 'lava' ? 'lava' : 'arg', this.getAttenuation(p.x, p.y));
            p.health -= amount;
            if (p.health < 1) {
              this.applyDamage(p, 10, p.id, 'flamer', 'head', pos.x, pos.y - 4, false);
            }
          }
          if (isLava) {
            // Exact Sprites.pas:3116: CreateSpark(A, Vector2(0, -1.3), 36, Num, 40)
            this.particles.push({
              x: pos.x,
              y: pos.y - 3,
              vx: 0,
              vy: -1.3,
              size: 3.5,
              color: '#ff7b24',
              alpha: 0.9,
              life: 0,
              maxLife: 40,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'spark',
              sparkStyle: 36,
              sparkKind: 'plomyk',
            });
            if (Math.floor(Math.random() * 3) === 0) {
              // Exact Sprites.pas:3119-3125: spawn real flamer bullet moving opposite player velocity
              const fDef = getWeaponDef('flamer', this.config.realistic);
              this.bullets.push({
                id: this.nextId++,
                ownerId: p.id,
                ownerTeam: p.team,
                weaponId: 'flamer',
                style: 'flame',
                x: pos.x,
                y: pos.y - 3,
                px: pos.x,
                py: pos.y - 3,
                startX: pos.x,
                startY: pos.y - 3,
                hitSpotX: pos.x,
                hitSpotY: pos.y - 3,
                degradeCount: 0,
                vx: -physState.vx,
                vy: -physState.vy,
                hitMultiply: fDef.hitMultiply,
                modHead: fDef.modHead,
                modChest: fDef.modChest,
                modLegs: fDef.modLegs,
                push: fDef.push,
                bink: fDef.bink,
                baseSpeed: fDef.speed,
                drag: BULLET_DAMPING,
                timeout: FLAMER_TIMEOUT,
                maxTimeout: FLAMER_TIMEOUT,
                bounces: 0,
                noCollision: fDef.noCollision ?? 0,
                trail: [],
              });
            }
          }
        },
        onRegenerate: () => {
          if (!p.alive || regenApplied) return;
          regenApplied = true;
          if (p.health < p.maxHealth) {
            p.health = Math.min(p.maxHealth, p.health + 2);
            sound.playSpecialPoly('regenerate', this.getAttenuation(p.x, p.y));
          }
        },
        onExplodePoly: (pos) => {
          if (!p.alive || explodeApplied) return;
          explodeApplied = true;
          const m79Def = getWeaponDef('m79', this.config.realistic);
          this.explode(pos.x, pos.y, M79GRENADE_EXPLOSION_RADIUS, m79Def.hitMultiply, p.id, 'm79', false);
          if (p.alive) {
            this.applyDamage(p, 4000, p.id, 'm79', 'head', pos.x, pos.y, true);
          }
        },
        onRealisticFallDamage: (velY, pos) => {
          if (!p.alive || p.invulnTimer > 0 || fallApplied) return;
          fallApplied = true;
          this.applyDamage(p, velY * 5, p.id, 'knife', 'head', pos.x, pos.y - 4, false);
        },
        onBounce: () => {
          sound.playBounce(this.getAttenuation(p.x, p.y));
        },
        onSound: (kind) => {
          if (kind === 'fall') {
            sound.playFall(this.getAttenuation(p.x, p.y));
          } else if (kind === 'fallHard') {
            sound.playFallHard(this.getAttenuation(p.x, p.y));
          } else if (!p.isBot) {
            if (kind === 'jump') sound.playJump();
            else if (kind === 'roll') sound.playRoll();
            else if (kind === 'crouch') sound.playCrouch();
            else if (kind === 'prone') sound.playGoProne();
            else if (kind === 'standup') sound.playStandUp();
            else if (kind === 'stop') sound.playStop();
          }
        },
      }
    );

    if (!p.alive) return;

    p.x = physState.x;
    p.y = physState.y;
    p.oldX = physState.oldX;
    p.oldY = physState.oldY;
    p.vx = physState.vx;
    p.vy = physState.vy;
    p.fx = physState.fx;
    p.fy = physState.fy;
    p.facing = physState.direction;
    p.oldDirection = physState.oldDirection;
    p.onGround = physState.onGround;
    p.onGroundPermanent = physState.onGroundPermanent;
    p.onGroundLastFrame = physState.onGroundLastFrame;
    p.onGroundForLaw = physState.onGroundForLaw;
    p.onIce = physState.onIce;
    p.standingPolyType = physState.standingPolyType;
    p.positionMode = physState.positionMode;
    p.prevPronePressed = physState.prevPronePressed;
    p.bodyAnimId = physState.bodyAnim.id;
    p.bodyAnimFrame = physState.bodyAnim.currFrame;
    p.bodyAnimCount = physState.bodyAnim.count;
    p.bodyAnimSpeed = physState.bodyAnim.speed;
    p.legsAnimId = physState.legsAnim.id;
    p.legsAnimFrame = physState.legsAnim.currFrame;
    p.legsAnimCount = physState.legsAnim.count;
    p.bgStatus = physState.bgState.status;
    p.bgPolyIdx = physState.bgState.polyIdx;
    p.bgTestResult = physState.bgState.testResult;
    // Exact Sprites.pas:1338-1350 & Things.pas:1020-1035, 1460-1465: parachute Verlet step, wind/release sound, and release on ground/jetpack
    if (p.hasParachute && p.invulnTimer <= 0 && (physState.onGround || ctrl.jet)) {
      p.hasParachute = false;
      p.paraSkeleton = undefined;
      if (physState.onGround) {
        sound.playFlagDrop(this.getAttenuation(p.x, p.y));
      }
    } else if (p.hasParachute) {
      const headPos = p.skeleton?.pos[12] ?? { x: p.x, y: p.y - 19.5 };
      if (!p.paraSkeleton) {
        p.paraSkeleton = createParachuteSkeleton(headPos.x, headPos.y);
      }
      stepParachuteSkeleton(p.paraSkeleton, headPos, physState.vy);
      if (Math.floor(Math.random() * 75) === 0 && Math.hypot(physState.vx, physState.vy) > 1.0) {
        sound.playFlagDrop(this.getAttenuation(p.x, p.y));
      }
    }

    p.prone = physState.positionMode === 2 || physState.legsAnim.id === ANIM_ID.GET_UP;
    p.crouching = physState.positionMode === 1;
    p.rolling =
      physState.bodyAnim.id === ANIM_ID.ROLL || physState.bodyAnim.id === ANIM_ID.ROLL_BACK
        ? Math.max(1, getAnimNumFrames(physState.bodyAnim.id) - physState.bodyAnim.currFrame + 1)
        : 0;
    p.rollDir = physState.bodyAnim.id === ANIM_ID.ROLL ? p.facing : -p.facing;
    p.jumpTicks =
      physState.legsAnim.id === ANIM_ID.JUMP || physState.legsAnim.id === ANIM_ID.JUMP_SIDE
        ? Math.max(1, getAnimNumFrames(physState.legsAnim.id) - physState.legsAnim.currFrame + 1)
        : 0;
    if (p.crouching) p.crouchTicks++;
    else p.crouchTicks = 0;
    if (p.prone) p.proneTicks++;
    else p.proneTicks = 0;

    // Exact Sprites.pas:3449-3472 CheckOutOfBounds (respawn when outside sector bounds, no invented killY instant death)
    if (this.map.sectorBound && this.map.sectorBound > 0) {
      if (Math.abs(p.x) > this.map.sectorBound || Math.abs(p.y) > this.map.sectorBound) {
        if (this.survivalResetTimer <= 0) {
          this.placeAtSpawn(p);
        }
        return;
      }
    } else {
      const ox = this.map.minX ?? 0;
      const oy = this.map.minY ?? 0;
      if (p.x < ox - 50 || p.x > ox + this.map.width + 50 || p.y < oy - 500 || p.y > oy + this.map.height + 500) {
        if (this.survivalResetTimer <= 0) {
          this.placeAtSpawn(p);
        }
        return;
      }
    }

    let worldCursor: { x: number; y: number } | undefined;
    const usesTwinAim = Boolean(
      rawInput &&
        (((rawInput.instantThrowGrenade || rawInput.instantThrowWeapon) &&
          (rawInput.instantThrowAimX || rawInput.instantThrowAimY)) ||
          (rawInput.throwAimActive && (rawInput.throwAimX || rawInput.throwAimY)) ||
          (rawInput.twinAimActive && (rawInput.twinAimX || rawInput.twinAimY)))
    );
    if (
      !p.isBot &&
      p.id === this.myPlayerId &&
      !this.weaponMenuOpen &&
      !this.chatOpen &&
      rawInput &&
      Number.isFinite(rawInput.mouseX) &&
      Number.isFinite(rawInput.mouseY) &&
      !this.touchMode &&
      !usesTwinAim
    ) {
      const nextCam = this.computeNextCameraPose(rawInput);
      const worldX = nextCam.x + (rawInput.mouseX - this.viewport.width / 2) / nextCam.zoom;
      const worldY = nextCam.y + (rawInput.mouseY - this.viewport.height / 2) / nextCam.zoom;
      worldCursor = { x: worldX, y: worldY };
      p.facing = worldX >= p.x ? 1 : -1;
    }

    if (!p.skeleton) p.skeleton = createGostekSkeleton(p.x, p.y, p.facing);
    const aimAnchor = p.skeleton.pos[15] ?? {
      x: p.x,
      y: p.y - (p.prone ? 10 : p.crouching ? 20 : 25),
    };
    const aimDist = p.aimDist || 10000;
    const aimWorldX = worldCursor ? worldCursor.x : aimAnchor.x + Math.cos(p.aimAngle) * aimDist;
    const aimWorldY = worldCursor ? worldCursor.y : aimAnchor.y + Math.sin(p.aimAngle) * aimDist;
    updateGostekJoints(
      p.skeleton,
      p.x,
      p.y,
      p.vx,
      p.vy,
      p.facing,
      aimWorldX,
      aimWorldY,
      physState.legsAnim,
      physState.bodyAnim,
      physState.positionMode
    );
    if (worldCursor && p.skeleton.pos[15]) {
      const origin = p.skeleton.pos[15];
      const dx = worldCursor.x - origin.x;
      const dy = worldCursor.y - origin.y;
      p.aimAngle = Math.hypot(dx, dy) < 1e-4 ? (p.facing === 1 ? 0 : Math.PI) : Math.atan2(dy, dx);
      p.aimDist = Math.hypot(dx, dy);
    }

    // Exact Sprites.pas:1312-1325: winter breath vapor in snow weather (Style 31 lilsmoke, life 55)
    if (this.map.theme.weather === 'snow' && this.ticks % 160 === 0 && p.skeleton && p.skeleton.pos[9]) {
      this.particles.push({
        x: p.skeleton.pos[9].x + p.facing * 4,
        y: p.skeleton.pos[9].y - 2,
        vx: 0,
        vy: -0.75,
        size: 3.5,
        color: '#e6eef4',
        alpha: 1,
        life: 0,
        maxLife: 55,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'smoke',
        sparkStyle: 31,
        sparkKind: 'lilsmoke',
      });
    }

    // Exact Sprites.pas:2700-2754 frame-based footsteps, crouch-move, and prone-move sounds
    if (p.onGround && !p.rolling) {
      const lId = physState.legsAnim.id;
      const lFrame = physState.legsAnim.currFrame;
      const lCount = physState.legsAnim.count;
      const att = this.getAttenuation(p.x, p.y);
      if (Math.abs(p.vx) > 0.35) {
        p.runCycle += Math.abs(p.vx) * 0.085;
      }
      if (att > 0) {
        if ((lId === ANIM_ID.RUN || lId === ANIM_ID.RUN_BACK) && (lFrame === 16 || lFrame === 32)) {
          sound.playStepForFrame(this.map.steps ?? 0, this.map.theme.weather, att * 0.55);
        } else if (
          (lId === ANIM_ID.CROUCH_RUN || lId === ANIM_ID.CROUCH_RUN_BACK) &&
          (lFrame === 15 || lFrame === 1) &&
          lCount === 1
        ) {
          sound.playCrouchMove(att * 0.55);
        } else if (lId === ANIM_ID.PRONE_MOVE && lFrame === 8 && lCount === 1) {
          sound.playProneMove(att * 0.55);
        }
      }
    } else if (!p.onGround) {
      p.runCycle += 0.05;
    }
  }

  private applyBodyAnim(p: Player, nextId: number, frame: number, speed?: number): void {
    if ((p.bodyAnimId ?? ANIM_ID.STAND) === nextId) return;
    p.bodyAnimId = nextId;
    p.bodyAnimFrame = Math.max(1, Math.min(getAnimNumFrames(nextId), frame));
    p.bodyAnimCount = 0;
    p.bodyAnimSpeed = speed;
  }

  private getClipTimes(def: ReturnType<typeof getWeaponDef>): { clipOutTime: number; clipInTime: number } {
    if (!def.clipReload) return { clipOutTime: 0, clipInTime: 0 };
    return {
      clipOutTime: Math.trunc(def.reloadTime * 0.8),
      clipInTime: Math.trunc(def.reloadTime * 0.3),
    };
  }

  private updatePlayerCombat(p: Player, ctrl: InputState, rawInput?: InputState): void {
    if (p.mountedGunId !== null) {
      return;
    }

    // Sprites.pas:515-529 AutoReloadWhenCanFire (SPAS-12 delayed shell reload after shot interval)
    const preSlot = this.getActiveSlot(p);
    const preEffId: WeaponId = preSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : preSlot.id;
    if (p.autoReloadWhenCanFire && (preEffId !== 'spas12' || preSlot.fireTimer === 0)) {
      p.autoReloadWhenCanFire = false;
      const bId = p.bodyAnimId ?? ANIM_ID.STAND;
      if (
        preEffId === 'spas12' &&
        bId !== ANIM_ID.ROLL &&
        bId !== ANIM_ID.ROLL_BACK &&
        bId !== ANIM_ID.CHANGE &&
        preSlot.ammo < preSlot.maxAmmo
      ) {
        this.applyBodyAnim(p, ANIM_ID.RELOAD, 1);
      }
    }

    // Control.pas:428-441 KOLBA (Buttstock melee within MELEE_DIST when standing with ranged gun)
    if (
      p.positionMode === 0 &&
      ctrl.fire &&
      p.invulnTimer <= 0 &&
      preEffId !== 'noweapon' &&
      preEffId !== 'knife' &&
      preEffId !== 'chainsaw'
    ) {
      for (const other of this.players) {
        if (other.alive && other.id !== p.id && other.positionMode === 0 && dist(p.x, p.y, other.x, other.y) < MELEE_DIST) {
          if (p.bodyAnimId !== ANIM_ID.MELEE) {
            this.applyBodyAnim(p, ANIM_ID.MELEE, 1);
          }
          break;
        }
      }
    }

    // Control.pas:447-573 FIRE & PUNCH
    const curBodyForFire = p.bodyAnimId ?? ANIM_ID.STAND;
    const canFireAnim =
      preEffId === 'chainsaw' ||
      (curBodyForFire !== ANIM_ID.ROLL &&
        curBodyForFire !== ANIM_ID.ROLL_BACK &&
        curBodyForFire !== ANIM_ID.MELEE &&
        curBodyForFire !== ANIM_ID.CHANGE);
    const handsUpReady =
      curBodyForFire !== ANIM_ID.HANDS_UP_AIM ||
      (p.bodyAnimFrame ?? 1) >= Math.min(11, getAnimNumFrames(ANIM_ID.HANDS_UP_AIM));
    const preDef = getWeaponDef(preEffId, this.config.realistic);

    const lIdForLaw = p.legsAnimId ?? (p.prone ? ANIM_ID.PRONE : p.crouching ? ANIM_ID.CROUCH : ANIM_ID.STAND);
    const lFrameForLaw = p.legsAnimFrame ?? (p.prone ? p.proneTicks + 1 : p.crouchTicks + 1);
    const lawAnimOk =
      (lIdForLaw === ANIM_ID.CROUCH && (lFrameForLaw > 13 || p.crouchTicks > 13)) ||
      lIdForLaw === ANIM_ID.CROUCH_RUN ||
      lIdForLaw === ANIM_ID.CROUCH_RUN_BACK ||
      (lIdForLaw === ANIM_ID.PRONE && (lFrameForLaw > 23 || p.proneTicks > 23));

    const playWindDownIfActive = () => {
      if (preSlot.startUpTimer > 0 && preSlot.startUpTimer < preDef.startUpTime) {
        if (preEffId === 'minigun' || (preEffId === 'law' && p.onGround && lawAnimOk)) {
          sound.playWindDown(preEffId, this.getAttenuation(p.x, p.y));
        }
      }
      preSlot.startUpTimer = 0;
    };

    if (canFireAnim && handsUpReady) {
      if (ctrl.fire && p.invulnTimer <= 0) {
        if (preEffId === 'noweapon' || preEffId === 'knife') {
          this.applyBodyAnim(p, ANIM_ID.PUNCH, 1);
        } else if (preSlot.fireTimer === 0 && preSlot.ammo > 0 && (preSlot.reloadTimer <= 0 || preEffId === 'spas12')) {
          let lawOk = true;
          if (preEffId === 'law') {
            const groundOk = preSlot.startUpTimer < preDef.startUpTime ? p.onGround || p.onGroundPermanent : p.onGround || p.onGroundPermanent || p.onGroundForLaw;
            lawOk = Boolean(groundOk && lawAnimOk);
          }
          if (!lawOk) {
            preSlot.startUpTimer = 0;
          } else if (preDef.startUpTime > 0 && preSlot.startUpTimer < preDef.startUpTime) {
            if (preSlot.startUpTimer === 0) {
              if (preEffId === 'barrett' || preEffId === 'minigun' || (preEffId === 'law' && p.onGround && lawAnimOk)) {
                sound.playWindUp(preEffId, this.getAttenuation(p.x, p.y));
              }
            }
            preSlot.startUpTimer++;
          } else {
            this.fireWeapon(p, preSlot, preEffId, ctrl.fire, rawInput);
          }
        } else if (preDef.startUpTime > 0 && preSlot.reloadTimer > 0) {
          preSlot.startUpTimer = 0;
        }
      } else {
        if (preSlot.startUpTimer > 0) playWindDownIfActive();
        if (ctrl.fire) p.burstCount = 0;
      }
    } else {
      if (preSlot.startUpTimer > 0) playWindDownIfActive();
      p.burstCount = 0;
    }

    if (!p.isBot && !ctrl.fire) {
      p.burstCount = 0;
    }

    // Control.pas:560-573 FireMode = 2 (Single shot): prevent holding button from autofiring on desktop; joystick fire auto-fires continuously
    const isJoystickFire = this.touchMode || Boolean(ctrl.twinAimActive);
    if (preDef.fireMode === 'semi' && !p.isBot && ctrl.fire && !isJoystickFire) {
      if (((p.burstCount ?? 0) > 0 || ctrl.reload) && preSlot.fireTimer < 2) {
        preSlot.fireTimer++;
      }
    }

    // Control.pas:165-171, 588: FlagThrow is Up && Down (independent from DropWeapon) and must not skip the rest of the tick
    if (ctrl.up && ctrl.down && (p.carryingFlag !== 0 || p.carryingYellowFlag)) {
      this.throwFlag(p);
    }

    // Touch mini-joystick instant max-power grenade throw (frame 36 = max OpenSoldat power)
    if (
      ctrl.instantThrowGrenade &&
      p.grenades > 0 &&
      p.invulnTimer <= 0 &&
      p.bodyAnimId !== ANIM_ID.ROLL &&
      p.bodyAnimId !== ANIM_ID.ROLL_BACK
    ) {
      sound.playGrenadePullout(this.getAttenuation(p.x, p.y));
      this.throwGrenade(p, 36);
      p.grenadeCanThrow = true;
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }

    // Sprites.pas:4755-4868 ThrowGrenade using ANIM_ID.THROW
    if (!ctrl.grenade) {
      p.grenadeCanThrow = true;
    }
    if (
      (p.grenadeCanThrow ?? true) &&
      ctrl.grenade &&
      p.bodyAnimId !== ANIM_ID.ROLL &&
      p.bodyAnimId !== ANIM_ID.ROLL_BACK
    ) {
      this.applyBodyAnim(p, ANIM_ID.THROW, 1);
    }
    if (p.bodyAnimId === ANIM_ID.THROW && (p.bodyAnimFrame ?? 1) === 15 && p.grenades > 0 && p.invulnTimer <= 0) {
      // Exact Sprites.pas:4780-4799: pull pin spark (Style 30, Life 255) gated by !Map.CollisionTest(a)
      const p15 = p.skeleton?.pos[15] ?? { x: p.x + Math.cos(p.aimAngle) * 8, y: p.y - 18 + Math.sin(p.aimAngle) * 8 };
      const p16 = p.skeleton?.pos[16] ?? { x: p.x, y: p.y - 18 };
      let hdx = p15.x - p16.x;
      let hdy = p15.y - p16.y;
      const hLen = Math.hypot(hdx, hdy);
      if (hLen > 1e-4) {
        hdx /= hLen;
        hdy /= hLen;
      } else {
        hdx = Math.cos(p.aimAngle);
        hdy = Math.sin(p.aimAngle);
      }
      const fragSpeed = getWeaponDef('fragnade', this.config.realistic).speed;
      const offScale = (15 / fragSpeed) * 0.65;
      const bx = hdx * offScale + p.vx;
      const by = hdy * offScale + p.vy;
      const ax = p15.x + bx * 3;
      const ay = p15.y - 2 + by * 3;
      let pinCol = false;
      const candCount = queryPolyIndicesAABB(this.map.polys, ax, ay, ax, ay, GRENADE_CAND_SCRATCH);
      for (let ci = 0; ci < candCount; ci++) {
        const poly = this.map.polys[GRENADE_CAND_SCRATCH[ci]];
        if (
          poly.type === 'onlyBullets' ||
          poly.type === 'onlyPlayers' ||
          poly.type === 'background' ||
          poly.type === 'alphaPlayers' ||
          poly.type === 'bravoPlayers' ||
          poly.type === 'yellowPlayers' ||
          poly.type === 'greenPlayers' ||
          poly.type === 'flaggerCollides' ||
          poly.type === 'nonFlaggerCollides' ||
          poly.type === 'nonFlaggerCollides23' ||
          poly.type === 'backgroundWall' ||
          poly.type === 'backgroundTransition'
        ) {
          continue;
        }
        if (pointInPoly(ax, ay, poly.points)) {
          pinCol = true;
          break;
        }
      }
      if (!pinCol) {
        this.particles.push({
          x: ax,
          y: ay,
          vx: hdx * 0.5,
          vy: hdy + 0.4,
          size: 2.2,
          color: '#c8cdd2',
          alpha: 1,
          life: 0,
          maxLife: 255,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'debris',
          sparkStyle: 30,
          sparkKind: 'pin',
        });
        sound.playGrenadePullout(this.getAttenuation(ax, ay));
      }
    }
    if (p.bodyAnimId === ANIM_ID.THROW && (!ctrl.grenade || (p.bodyAnimFrame ?? 1) >= 36)) {
      const frame = p.bodyAnimFrame ?? 1;
      if (frame > 14 && frame < 37 && p.grenades > 0 && p.invulnTimer <= 0) {
        this.throwGrenade(p, frame);
      }
      if (ctrl.grenade) {
        p.grenadeCanThrow = false;
      }
      const postThrowSlot = this.getActiveSlot(p);
      if (postThrowSlot.ammo === 0) {
        const postThrowDef = getWeaponDef(postThrowSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : postThrowSlot.id, this.config.realistic);
        const { clipOutTime, clipInTime } = this.getClipTimes(postThrowDef);
        if (postThrowSlot.reloadTimer > clipOutTime) this.applyBodyAnim(p, ANIM_ID.CLIP_OUT, 1);
        else if (postThrowSlot.reloadTimer < clipOutTime && postThrowSlot.reloadTimer >= clipInTime) this.applyBodyAnim(p, ANIM_ID.CLIP_IN, 1);
        else if (postThrowSlot.reloadTimer < clipInTime && postThrowSlot.reloadTimer > 0) this.applyBodyAnim(p, ANIM_ID.SLIDE_BACK, 1);
        else this.applyBodyAnim(p, ANIM_ID.STAND, 1);
      } else {
        this.applyBodyAnim(p, ANIM_ID.STAND, 1);
      }
    }

    // Control.pas:594-603 Change weapon animation trigger
    const canSwitchWeapon =
      p.bodyAnimId !== ANIM_ID.ROLL &&
      p.bodyAnimId !== ANIM_ID.ROLL_BACK &&
      p.bonus !== 'flamegod';
    if (canSwitchWeapon && ctrl.switchWeapon) {
      this.applyBodyAnim(p, ANIM_ID.CHANGE, 1);
    }

    // Touch mini-joystick instant max-power weapon / knife throw
    const curHeldForDrop = this.getActiveSlot(p);
    const curEffId: WeaponId = curHeldForDrop.id === 'knife' && !p.hasKnife ? 'noweapon' : curHeldForDrop.id;
    if (
      ctrl.instantThrowWeapon &&
      p.bodyAnimId !== ANIM_ID.ROLL &&
      p.bodyAnimId !== ANIM_ID.ROLL_BACK &&
      p.bonus !== 'flamegod' &&
      !p.holdingBow &&
      curEffId !== 'noweapon'
    ) {
      sound.playThrowGun(this.getAttenuation(p.x, p.y));
      curHeldForDrop.reloadTimer = 0;
      if (curEffId === 'knife' && p.hasKnife) {
        p.dontDropWeapon = true;
        this.throwKnife(p, 1);
        p.hasKnife = false;
        if (p.activeSlot === 'primary') {
          p.primary = this.makeSlot('noweapon');
        } else {
          p.secondary = this.makeSlot('noweapon');
        }
      } else {
        this.dropHeldWeapon(p, true);
      }
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }

    // Control.pas:606-632 ThrowWeapon animation trigger
    if (p.dontDropWeapon && (!ctrl.dropWeapon || curEffId === 'knife')) {
      p.dontDropWeapon = false;
    }
    if (
      ctrl.dropWeapon &&
      !ctrl.grenade &&
      !p.dontDropWeapon &&
      p.bodyAnimId !== ANIM_ID.ROLL &&
      p.bodyAnimId !== ANIM_ID.ROLL_BACK &&
      (p.bodyAnimId !== ANIM_ID.CHANGE || (p.bodyAnimFrame ?? 1) > 25) &&
      p.bonus !== 'flamegod' &&
      !p.holdingBow &&
      curEffId !== 'noweapon'
    ) {
      this.applyBodyAnim(p, ANIM_ID.THROW_WEAPON, 1, curEffId === 'knife' ? 2 : undefined);
      curHeldForDrop.reloadTimer = 0;
    }

    // Control.pas:635-663 Manual reload
    const reloadAllowedAnim =
      curEffId === 'chainsaw' ||
      (p.bodyAnimId !== ANIM_ID.ROLL && p.bodyAnimId !== ANIM_ID.ROLL_BACK && p.bodyAnimId !== ANIM_ID.CHANGE);
    if (reloadAllowedAnim && ctrl.reload && curEffId !== 'knife' && curEffId !== 'noweapon') {
      const curDef = getWeaponDef(curEffId, this.config.realistic);
      if (curHeldForDrop.ammo !== curHeldForDrop.maxAmmo) {
        if (curEffId === 'spas12') {
          if (curHeldForDrop.ammo < curHeldForDrop.maxAmmo) {
            if (curHeldForDrop.fireTimer === 0) {
              this.applyBodyAnim(p, ANIM_ID.RELOAD, 1);
            } else {
              p.autoReloadWhenCanFire = true;
            }
          }
        } else {
          curHeldForDrop.ammo = 0;
          curHeldForDrop.fireTimer = curDef.fireInterval;
          if (curHeldForDrop.reloadTimer <= 0) {
            const rd = this.getReloadDuration(curHeldForDrop, curDef);
            curHeldForDrop.reloadTimer = rd;
            curHeldForDrop.reloadMax = rd;
            sound.playReload(curEffId, this.getAttenuation(p.x, p.y));
          }
          curHeldForDrop.startUpTimer = 0;
        }
        p.burstCount = 0;
      }
    }

    // Control.pas:666-682 SPAS-12 RELOAD frame 7 sound & frame 14 shell insert
    const spasSlot = this.getActiveSlot(p);
    if (spasSlot.id === 'spas12' && p.bodyAnimId === ANIM_ID.RELOAD) {
      if ((p.bodyAnimFrame ?? 1) === 7) {
        sound.playReload('spas12', this.getAttenuation(p.x, p.y));
        p.bodyAnimFrame = 8;
      }
      if ((p.bodyAnimFrame ?? 1) === 14 && (!ctrl.fire || spasSlot.ammo === 0)) {
        spasSlot.ammo = Math.min(spasSlot.maxAmmo, spasSlot.ammo + 1);
        if (spasSlot.ammo < spasSlot.maxAmmo) {
          p.bodyAnimFrame = 1;
        }
      }
    }

    // Control.pas:685-734 Change weapon sound (frame 2), swap (frame 25), end empty reset (NumFrames)
    if (p.bodyAnimId === ANIM_ID.CHANGE && (p.bodyAnimFrame ?? 1) === 2) {
      const nextSlot = p.activeSlot === 'primary' ? p.secondary : p.primary;
      const nextEff: WeaponId = nextSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : nextSlot.id;
      sound.playWeaponSwitch(nextEff, this.getAttenuation(p.x, p.y));
      p.bodyAnimFrame = 3;
    }
    if (
      p.bodyAnimId === ANIM_ID.CHANGE &&
      (p.bodyAnimFrame ?? 1) === 25 &&
      p.bonus !== 'flamegod'
    ) {
      const leaving = this.getActiveSlot(p);
      leaving.startUpTimer = 0;
      leaving.reloadTimer = 0;
      p.activeSlot = p.activeSlot === 'primary' ? 'secondary' : 'primary';
      const entered = this.getActiveSlot(p);
      entered.startUpTimer = 0;
      p.burstCount = 0;
    }
    if (
      p.bodyAnimId === ANIM_ID.CHANGE &&
      (p.bodyAnimFrame ?? 1) >= getAnimNumFrames(ANIM_ID.CHANGE) &&
      p.bonus !== 'flamegod' &&
      this.getActiveSlot(p).ammo === 0
    ) {
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }

    // Control.pas:738-782 ThrowWeapon: sound at frame 2, drop gun at frame 19, throw knife on release or frame 16
    if (p.bodyAnimId === ANIM_ID.THROW_WEAPON && (p.bodyAnimFrame ?? 1) === 2 && (p.bodyAnimCount ?? 0) === 0) {
      sound.playThrowGun(this.getAttenuation(p.x, p.y));
    }
    const afterChangeSlot = this.getActiveSlot(p);
    const afterChangeEff: WeaponId = afterChangeSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : afterChangeSlot.id;
    if (
      afterChangeEff !== 'knife' &&
      afterChangeEff !== 'noweapon' &&
      !p.holdingBow &&
      p.bodyAnimId === ANIM_ID.THROW_WEAPON &&
      (p.bodyAnimFrame ?? 1) === 19
    ) {
      this.dropHeldWeapon(p, true);
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }
    if (
      afterChangeEff === 'knife' &&
      p.hasKnife &&
      p.bodyAnimId === ANIM_ID.THROW_WEAPON &&
      (!ctrl.dropWeapon || (p.bodyAnimFrame ?? 1) >= 16)
    ) {
      p.dontDropWeapon = true;
      const throwPower = Math.min(Math.max(p.bodyAnimFrame ?? 1, 8), 16) / 16;
      this.throwKnife(p, throwPower);
      p.hasKnife = false;
      if (p.activeSlot === 'primary') {
        p.primary = this.makeSlot('noweapon');
      } else {
        p.secondary = this.makeSlot('noweapon');
      }
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }

    // Control.pas:785-804 Punch bullet at frame 11
    if (
      p.bodyAnimId === ANIM_ID.PUNCH &&
      (p.bodyAnimFrame ?? 1) === 11 &&
      afterChangeEff !== 'law' &&
      afterChangeEff !== 'm79'
    ) {
      const p16 = p.skeleton?.pos[16] ?? { x: p.x, y: p.y - 20 };
      const pDef = getWeaponDef(afterChangeEff, this.config.realistic);
      const sx = p16.x + 2 * p.facing;
      const sy = p16.y + 3;
      this.bullets.push({
        id: this.nextId++,
        ownerId: p.id,
        ownerTeam: p.team,
        weaponId: afterChangeEff,
        style: pDef.bulletStyle === 'knife' ? 'knife' : 'punch',
        x: sx,
        y: sy,
        px: sx,
        py: sy,
        startX: sx,
        startY: sy,
        hitSpotX: sx,
        hitSpotY: sy,
        degradeCount: 0,
        vx: p.facing * 0.1,
        vy: 0,
        hitMultiply: pDef.hitMultiply,
        modHead: pDef.modHead,
        modChest: pDef.modChest,
        modLegs: pDef.modLegs,
        push: pDef.push,
        bink: 0,
        baseSpeed: pDef.speed,
        drag: BULLET_DAMPING,
        timeout: MELEE_TIMEOUT,
        maxTimeout: MELEE_TIMEOUT,
        bounces: 0,
        noCollision: pDef.noCollision ?? 0,
        trail: [{ x: sx, y: sy }],
      });
      if (afterChangeEff === 'knife') {
        sound.playShoot('knife', this.getAttenuation(p.x, p.y));
      }
      p.bodyAnimFrame = 12;
    }

    // Control.pas:807-825 Buttstock Melee bullet at frame 12, Stand at > 20
    if (p.bodyAnimId === ANIM_ID.MELEE && (p.bodyAnimFrame ?? 1) === 12) {
      const p16 = p.skeleton?.pos[16] ?? { x: p.x, y: p.y - 20 };
      const punchDef = getWeaponDef('noweapon', this.config.realistic);
      const sx = p16.x + 2 * p.facing;
      const sy = p16.y + 3;
      this.bullets.push({
        id: this.nextId++,
        ownerId: p.id,
        ownerTeam: p.team,
        weaponId: 'noweapon',
        style: 'punch',
        x: sx,
        y: sy,
        px: sx,
        py: sy,
        startX: sx,
        startY: sy,
        hitSpotX: sx,
        hitSpotY: sy,
        degradeCount: 0,
        vx: p.facing * 0.1,
        vy: 0,
        hitMultiply: punchDef.hitMultiply,
        modHead: punchDef.modHead,
        modChest: punchDef.modChest,
        modLegs: punchDef.modLegs,
        push: punchDef.push,
        bink: 0,
        baseSpeed: punchDef.speed,
        drag: BULLET_DAMPING,
        timeout: MELEE_TIMEOUT,
        maxTimeout: MELEE_TIMEOUT,
        bounces: 0,
        noCollision: punchDef.noCollision ?? 0,
        trail: [{ x: sx, y: sy }],
      });
      sound.playShoot('knife', this.getAttenuation(p.x, p.y));
    }
    if (p.bodyAnimId === ANIM_ID.MELEE && (p.bodyAnimFrame ?? 1) > 20) {
      this.applyBodyAnim(p, ANIM_ID.STAND, 1);
    }

    // Control.pas:968-973 Fondle Barrett while FireIntervalCount > 0
    const curSlot = this.getActiveSlot(p);
    const curEff: WeaponId = curSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : curSlot.id;
    const curDef = getWeaponDef(curEff, this.config.realistic);
    if (curEff === 'barrett' && curSlot.fireTimer > 0) {
      if (
        p.bodyAnimId === ANIM_ID.STAND ||
        p.bodyAnimId === ANIM_ID.CROUCH ||
        p.bodyAnimId === ANIM_ID.PRONE
      ) {
        this.applyBodyAnim(p, ANIM_ID.BARRET, 1);
      }
    }

    // Sprites.pas:1128-1144 Chainsaw idle hum tick (every 15 ticks)
    if (curEff === 'chainsaw' && this.ticks % 15 === 0) {
      sound.playChainsawIdle(curSlot.ammo === 0, this.getAttenuation(p.x, p.y));
    }

    // Sprites.pas:929-1071 FireInterval decrement & empty-mag reload progression
    if (curSlot.fireTimer > 0 && (curSlot.ammo > 0 || curEff === 'spas12')) {
      curSlot.fireTimer--;
    }
    if (!ctrl.fire || this.touchMode || Boolean(ctrl.twinAimActive)) {
      p.canAutoReloadSpas = true;
    }

    const emptyReloadAllowed =
      curEff === 'chainsaw' ||
      (p.bodyAnimId !== ANIM_ID.ROLL &&
        p.bodyAnimId !== ANIM_ID.ROLL_BACK &&
        p.bodyAnimId !== ANIM_ID.MELEE &&
        p.bodyAnimId !== ANIM_ID.CHANGE &&
        p.bodyAnimId !== ANIM_ID.THROW &&
        p.bodyAnimId !== ANIM_ID.THROW_WEAPON);
    if (curSlot.ammo <= 0 && curEff !== 'knife' && curEff !== 'noweapon' && emptyReloadAllowed) {
      if (p.bodyAnimId !== ANIM_ID.GET_UP) {
        if (curEff === 'spas12') {
          if (curSlot.fireTimer === 0 && (p.canAutoReloadSpas ?? true) && p.bodyAnimId !== ANIM_ID.RELOAD) {
            this.applyBodyAnim(p, ANIM_ID.RELOAD, 1);
          }
        } else if (curEff === 'bow' || curEff === 'bow2') {
          this.applyBodyAnim(p, ANIM_ID.RELOAD_BOW, 1);
        } else if (p.bodyAnimId !== ANIM_ID.CLIP_IN && p.bodyAnimId !== ANIM_ID.SLIDE_BACK) {
          this.applyBodyAnim(p, ANIM_ID.CLIP_OUT, 1);
        }
        p.burstCount = 0;
      }

      if (curEff !== 'spas12') {
        const rd = this.getReloadDuration(curSlot, curDef);
        if (curSlot.reloadTimer <= 0) {
          curSlot.reloadTimer = rd;
          curSlot.reloadMax = rd;
          sound.playReload(curEff, this.getAttenuation(p.x, p.y));
        } else {
          curSlot.reloadTimer--;
        }
        curSlot.fireTimer = curDef.fireInterval;
        if (curSlot.reloadTimer <= 0) {
          curSlot.ammo = curSlot.maxAmmo;
          curSlot.fireTimer = curDef.fireInterval;
          curSlot.startUpTimer = 0;
        }
      }
    }

    // Control.pas:1436-1521 AimDistCoef (Barrett scope zoom)
    if (p.id === this.myPlayerId && !p.isBot && !this.touchMode) {
      if (
        curEff === 'barrett' &&
        curSlot.fireTimer === 0 &&
        (p.bodyAnimId === ANIM_ID.PRONE || p.bodyAnimId === ANIM_ID.AIM)
      ) {
        const aimWorldX = this.camera.x + (ctrl.mouseX - this.viewport.width / 2) / this.camera.zoom;
        const aimWorldY = this.camera.y + (ctrl.mouseY - this.viewport.height / 2) / this.camera.zoom;
        const dx = Math.abs(aimWorldX - p.x);
        const dy = Math.abs(aimWorldY - p.y);
        let coef = p.aimDistCoef ?? DEFAULTAIMDIST;
        if (dx >= 640 / 1.035 || dy >= 480 / 1.035) {
          if (coef === DEFAULTAIMDIST) {
            sound.playScope();
          }
          if (p.bodyAnimId === ANIM_ID.PRONE && coef > SNIPERAIMDIST) {
            coef = Math.max(SNIPERAIMDIST, Math.round((coef - AIMDISTINCR) * 100) / 100);
            if (this.ticks % 27 === 0) sound.playScopeRun();
          } else if (p.bodyAnimId === ANIM_ID.AIM && coef > CROUCHAIMDIST) {
            coef = Math.max(CROUCHAIMDIST, Math.round((coef - 2 * AIMDISTINCR) * 100) / 100);
            if (this.ticks % 27 === 0) sound.playScopeRun();
          }
        }
        if (dx < 640 / 1.5 && dy < 480 / 1.5 && coef < DEFAULTAIMDIST) {
          coef = Math.min(DEFAULTAIMDIST, Math.round((coef + AIMDISTINCR) * 100) / 100);
          if (coef === DEFAULTAIMDIST) sound.playScope();
          if (this.ticks % 27 === 0) sound.playScopeRun();
        }
        p.aimDistCoef = coef;
      } else {
        if ((p.aimDistCoef ?? DEFAULTAIMDIST) !== DEFAULTAIMDIST) {
          sound.playScopeBack();
        }
        p.aimDistCoef = DEFAULTAIMDIST;
      }
    } else {
      p.aimDistCoef = DEFAULTAIMDIST;
    }

    // Control.pas:1524-1594 ColliderDistance every 10 ticks
    if (this.ticks % 10 === 0) {
      p.colliderDistance = 255;
      if (p.skeleton && p.skeleton.pos.length > 16) {
        const hx = p.skeleton.pos[15].x - p.skeleton.pos[16].x;
        const hy = p.skeleton.pos[15].y - p.skeleton.pos[16].y;
        const hLen = Math.hypot(hx, hy) || 1;
        const lookX = p.skeleton.pos[12].x + (hx / hLen) * 8;
        const lookY = p.skeleton.pos[12].y - 5 + (hy / hLen) * 8;
        let hitCol = false;
        if (this.map.colliders) {
          for (const col of this.map.colliders) {
            const d = dist(lookX, lookY, col.x, col.y);
            if (d < col.r) {
              p.colliderDistance = Math.round(Math.min(253, d));
              hitCol = true;
              break;
            }
          }
        }
        const isTeam =
          this.config.mode === 'tm' ||
          this.config.mode === 'ctf' ||
          this.config.mode === 'inf' ||
          this.config.mode === 'htf';
        if (!hitCol && isTeam && p.team !== 0) {
          for (const other of this.players) {
            if (other.alive && other.id !== p.id && other.team === p.team && other.positionMode === 1) {
              const d = dist(lookX, lookY, other.x, other.y);
              if (d < SPRITE_RADIUS) {
                p.colliderDistance = Math.round(Math.min(253, d));
                break;
              }
            }
          }
        }
      }
    }

    // Control.pas:827-843: SPAS-12 pumps out red shell (sparkStyle 51) at SHOTGUN frame 24
    if (curEff === 'spas12' && p.bodyAnimId === ANIM_ID.SHOTGUN && (p.bodyAnimFrame ?? 1) === 24) {
      const p15 = p.skeleton?.pos[15] ?? { x: p.x + Math.cos(p.aimAngle) * 8, y: p.y - 18 + Math.sin(p.aimAngle) * 8 };
      const p16 = p.skeleton?.pos[16] ?? { x: p.x, y: p.y - 18 };
      let hdx = p15.x - p16.x;
      let hdy = p15.y - p16.y;
      const hLen = Math.hypot(hdx, hdy);
      if (hLen > 1e-4) {
        hdx /= hLen;
        hdy /= hLen;
      } else {
        hdx = Math.cos(p.aimAngle);
        hdy = Math.sin(p.aimAngle);
      }
      const bxScaled = hdx * curDef.speed;
      const byScaled = hdy * curDef.speed;
      const svx = p.facing * 0.025 * byScaled + p.vx;
      const svy = -p.facing * 0.025 * svx + p.vy;
      this.particles.push({
        x: p15.x + 2 - p.facing * 0.015 * svx,
        y: p15.y - 2 - p.facing * 0.015 * svy,
        vx: svx,
        vy: svy,
        size: 3.5,
        color: '#b82525',
        alpha: 1,
        life: 0,
        maxLife: 255,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'shell',
        sparkStyle: 51,
        weaponId: curEff,
        bounces: 0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.45,
      });
      p.bodyAnimFrame = 25;
    }

    // Control.pas:845-862 & Sprites.pas:1018-1046: M79 shell & clip drops at ClipOutTime
    const { clipOutTime, clipInTime } = this.getClipTimes(curDef);
    if (curSlot.reloadTimer > 0 && curSlot.reloadTimer === clipOutTime) {
      const p15 = p.skeleton?.pos[15] ?? { x: p.x + Math.cos(p.aimAngle) * 8, y: p.y - 18 + Math.sin(p.aimAngle) * 8 };
      if (curEff === 'm79') {
        const p16 = p.skeleton?.pos[16] ?? { x: p.x, y: p.y - 18 };
        let hdx = p15.x - p16.x;
        let hdy = p15.y - p16.y;
        const hLen = Math.hypot(hdx, hdy);
        if (hLen > 1e-4) {
          hdx /= hLen;
          hdy /= hLen;
        } else {
          hdx = Math.cos(p.aimAngle);
          hdy = Math.sin(p.aimAngle);
        }
        const bxScaled = hdx * curDef.speed;
        const byScaled = hdy * curDef.speed;
        const mvx = p.facing * 0.08 * byScaled + p.vx;
        const mvy = -p.facing * 0.08 * mvx + p.vy;
        this.particles.push({
          x: p15.x + 2 - p.facing * 0.015 * mvx,
          y: p15.y - 2 - p.facing * 0.015 * mvy,
          vx: mvx,
          vy: mvy,
          size: 2.8,
          color: '#e0b84c',
          alpha: 1,
          life: 0,
          maxLife: 255,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'shell',
          sparkStyle: 52,
          weaponId: curEff,
          bounces: 0,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.4,
        });
      } else if (
        curEff === 'eagle' ||
        curEff === 'mp5' ||
        curEff === 'ak74' ||
        curEff === 'steyr' ||
        curEff === 'barrett' ||
        curEff === 'm249' ||
        curEff === 'colt'
      ) {
        const clipStyle =
          curEff === 'eagle' ? 18 :
          curEff === 'mp5' ? 11 :
          curEff === 'ak74' ? 9 :
          curEff === 'steyr' ? 19 :
          curEff === 'barrett' ? 20 :
          curEff === 'm249' ? 10 : 23;
        this.particles.push({
          x: p15.x,
          y: p15.y + 6,
          vx: p.vx,
          vy: p.vy - 0.001,
          size: 2.6,
          color: '#2e3338',
          alpha: 1,
          life: 0,
          maxLife: 255,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'clip',
          sparkStyle: clipStyle,
          weaponId: curEff,
          bounces: 0,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.3,
        });
        if (curEff === 'eagle') {
          this.particles.push({
            x: p15.x - 2,
            y: p15.y + 7,
            vx: p.vx + 0.3,
            vy: p.vy - 0.003,
            size: 2.6,
            color: '#2e3338',
            alpha: 1,
            life: 0,
            maxLife: 255,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'clip',
            sparkStyle: 18,
            weaponId: curEff,
            bounces: 0,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 0.3,
          });
        }
      }
      if (
        p.bodyAnimId !== ANIM_ID.RELOAD &&
        p.bodyAnimId !== ANIM_ID.RELOAD_BOW &&
        p.bodyAnimId !== ANIM_ID.ROLL &&
        p.bodyAnimId !== ANIM_ID.ROLL_BACK
      ) {
        this.applyBodyAnim(p, ANIM_ID.CLIP_IN, 1);
      }
    }
    if (curSlot.reloadTimer > 0 && clipInTime > 0 && curSlot.reloadTimer === clipInTime) {
      this.applyBodyAnim(p, ANIM_ID.SLIDE_BACK, 1);
    }

    // Exact Control.pas:976-1395 Idle timer & IdleRandom 0..8 state machine
    if (p.mountedGunId === null) {
      const bIdIdle = p.bodyAnimId ?? ANIM_ID.STAND;
      const lIdIdle = p.legsAnimId ?? ANIM_ID.STAND;
      let curIdleTime = p.idleTime ?? DEFAULT_IDLETIME;
      if (
        (bIdIdle === ANIM_ID.STAND && lIdIdle === ANIM_ID.STAND && p.alive && curIdleTime > 0) ||
        curIdleTime > DEFAULT_IDLETIME
      ) {
        curIdleTime--;
      } else {
        curIdleTime = DEFAULT_IDLETIME;
      }
      if (curIdleTime === 1 && (p.idleRandom ?? -1) < 0) {
        curIdleTime = 0;
        p.idleRandom = Math.floor(Math.random() * 4);
      }
      p.idleTime = curIdleTime;

      const idleR = p.idleRandom ?? -1;

      // Control.pas:970-1185 HasCigar & Smoke idle state machine
      if (p.bodyAnimId === ANIM_ID.CIGAR) {
        const cf = p.bodyAnimFrame ?? 1;
        const cig = p.hasCigar ?? 0;
        if (cf === 37 && cig === 5) {
          this.applyBodyAnim(p, ANIM_ID.STAND, 1);
          this.applyBodyAnim(p, ANIM_ID.CIGAR, 1);
        } else if (cf === 9 && cig === 5) {
          sound.playMatch(this.getAttenuation(p.x, p.y));
          p.bodyAnimFrame = cf + 1;
        } else if (cf === 26) {
          if (cig === 5) {
            p.hasCigar = 10;
            const headPos = p.skeleton?.pos[12] ?? { x: p.x, y: p.y - 26 };
            this.particles.push({
              x: headPos.x + p.facing * 4,
              y: headPos.y,
              vx: 0,
              vy: -0.7,
              size: 3.5,
              color: '#d8dcd8',
              alpha: 1,
              life: 0,
              maxLife: 65,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'smoke',
              sparkStyle: 31,
              sparkKind: 'lilsmoke',
            });
            sound.playSmoke(this.getAttenuation(p.x, p.y));
            const handPos = p.skeleton?.pos[15] ?? { x: p.x + p.facing * 6, y: p.y - 18 };
            this.particles.push({
              x: handPos.x,
              y: handPos.y,
              vx: p.facing / 2,
              vy: 0.15,
              size: 2.4,
              color: '#bbaaa9',
              alpha: 1,
              life: 0,
              maxLife: 245,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'shell',
              sparkStyle: 33,
            });
            p.bodyAnimFrame = cf + 1;
            p.idleTime = LONGER_IDLETIME;
          } else if (cig === 0) {
            p.hasCigar = 5;
            p.bodyAnimFrame = cf + 1;
          }
        }
      } else if (p.bodyAnimId === ANIM_ID.SMOKE && idleR !== 0) {
        const sf = p.bodyAnimFrame ?? 1;
        if (sf === 17 || sf === 37) {
          const headPos = p.skeleton?.pos[12] ?? { x: p.x, y: p.y - 26 };
          this.particles.push({
            x: headPos.x + p.facing * 4,
            y: headPos.y,
            vx: 0,
            vy: -0.7,
            size: 3.5,
            color: '#d8dcd8',
            alpha: 1,
            life: 0,
            maxLife: 65,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 31,
            sparkKind: 'lilsmoke',
          });
          sound.playSmoke(this.getAttenuation(p.x, p.y));
          p.bodyAnimFrame = sf + 1;
        } else if (sf === 38) {
          p.hasCigar = 0;
          p.bodyAnimFrame = sf + 1;
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
          const headPos = p.skeleton?.pos[12] ?? { x: p.x, y: p.y - 26 };
          this.particles.push({
            x: headPos.x + p.facing * 4,
            y: headPos.y,
            vx: p.facing * 0.8,
            vy: -0.9,
            size: 2.4,
            color: '#7e5a3c',
            alpha: 1,
            life: 0,
            maxLife: 245,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'debris',
            sparkStyle: 34,
            sparkKind: 'cygaro',
            rot: 0,
            vrot: (Math.random() - 0.5) * 0.25,
          });
        }
      } else if (p.hasCigar === 5) {
        // Interrupted between Cigar step 2 and step 5 -> reset unlit cigar state
        p.hasCigar = 0;
      }

      if (idleR === 0) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.SMOKE, 1);
          p.idleTime = DEFAULT_IDLETIME;
        }
        if (p.bodyAnimId === ANIM_ID.SMOKE && (p.bodyAnimFrame ?? 1) === 17) {
          sound.playStuff(this.getAttenuation(p.x, p.y));
          p.bodyAnimFrame = 18;
        }
        if (p.alive && p.idleTime === 1 && p.bodyAnimId !== ANIM_ID.SMOKE && lIdIdle === ANIM_ID.STAND) {
          const headPos = p.skeleton?.pos[12] ?? { x: p.x, y: p.y - 26 };
          const hdx = Math.cos(p.aimAngle);
          const hdy = Math.sin(p.aimAngle);
          this.particles.push({
            x: headPos.x,
            y: headPos.y,
            vx: hdx * 2,
            vy: hdy * 2,
            size: 2.5,
            color: '#c8dcd8',
            alpha: 1,
            life: 0,
            maxLife: 245,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'debris',
            sparkStyle: 32,
            sparkKind: 'stuff',
          });
          sound.playSpit(this.getAttenuation(p.x, p.y));
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
        }
      } else if (idleR === 1) {
        if (!p.holdingBow) {
          if (p.idleTime === 0) {
            if ((p.hasCigar ?? 0) === 0) {
              this.applyBodyAnim(p, ANIM_ID.CIGAR, 1);
              p.idleTime = DEFAULT_IDLETIME;
            } else if (p.hasCigar === 5) {
              if (p.bodyAnimId !== ANIM_ID.SMOKE && p.bodyAnimId !== ANIM_ID.CIGAR) {
                p.hasCigar = 0;
                this.applyBodyAnim(p, ANIM_ID.CIGAR, 1);
                p.idleTime = DEFAULT_IDLETIME;
              }
            } else if (p.hasCigar === 10 && p.bodyAnimId !== ANIM_ID.SMOKE) {
              this.applyBodyAnim(p, ANIM_ID.SMOKE, 1);
              p.idleTime = DEFAULT_IDLETIME;
            }
          }
        }
      } else if (idleR === 2) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.WIPE, 1);
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
        }
      } else if (idleR === 3) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.GROIN, 1);
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
        }
      } else if (idleR === 4) {
        if (!p.holdingBow && p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.TAKE_OFF, 1);
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
        }
      } else if (idleR === 5) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.VICTORY, 1);
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
          sound.playRoar(this.getAttenuation(p.x, p.y));
        }
      } else if (idleR === 6) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.PISS, 1);
          p.idleTime = DEFAULT_IDLETIME;
          sound.playPiss(this.getAttenuation(p.x, p.y));
        }
        if (p.bodyAnimId === ANIM_ID.PISS) {
          const pf = p.bodyAnimFrame ?? 1;
          const emitPiss = (spd: number, life: number) => {
            const p20 = p.skeleton?.pos[20] ?? { x: p.x, y: p.y - 12 };
            const lx = p.x + Math.cos(p.aimAngle) * 100;
            const ly = p.y + Math.sin(p.aimAngle) * 100;
            const dx = p20.x - lx;
            const dy = p20.y - ly;
            const len = Math.hypot(dx, dy) || 1;
            this.particles.push({
              x: p20.x,
              y: p20.y,
              vx: (dx / len) * -spd,
              vy: (dy / len) * -spd,
              size: 1.8,
              color: '#ffff00',
              alpha: 1,
              life: 0,
              maxLife: life,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'spark',
              sparkStyle: 57,
              sparkKind: 'odprysk',
            });
          };
          if (pf > 8 && pf < 22 && Math.floor(Math.random() * 2) === 0) emitPiss(1.3, 165);
          else if (pf > 21 && pf < 34 && Math.floor(Math.random() * 3) === 0) emitPiss(1.9, 120);
          else if (pf > 33 && pf < 35 && Math.floor(Math.random() * 4) === 0) emitPiss(1.3, 120);
          else if (pf === 37) p.idleRandom = -1;
        }
      } else if (idleR === 7) {
        if (p.idleTime === 0) {
          if (p.canMercy !== false) {
            const isTwoHand =
              curEff === 'm79' ||
              curEff === 'm249' ||
              curEff === 'spas12' ||
              curEff === 'law' ||
              curEff === 'chainsaw' ||
              curEff === 'barrett' ||
              curEff === 'minigun';
            const mAnim = isTwoHand ? ANIM_ID.MERCY2 : ANIM_ID.MERCY;
            this.applyBodyAnim(p, mAnim, 1);
            p.legsAnimId = mAnim;
            p.legsAnimFrame = 1;
            p.legsAnimCount = 0;
            sound.playMercy(this.getAttenuation(p.x, p.y));
            if (curEff === 'minigun') {
              sound.playWindUp('minigun', this.getAttenuation(p.x, p.y));
            }
            p.idleTime = DEFAULT_IDLETIME;
            p.canMercy = false;
          } else {
            p.idleRandom = -1;
            p.canMercy = true;
          }
        }
        if (
          (p.bodyAnimId === ANIM_ID.MERCY || p.bodyAnimId === ANIM_ID.MERCY2) &&
          (p.bodyAnimFrame ?? 1) === 20
        ) {
          if (curEff === 'knife') {
            sound.playShoot('knife', this.getAttenuation(p.x, p.y));
          } else if (curEff === 'chainsaw') {
            sound.playChainsawIdle(false, this.getAttenuation(p.x, p.y));
          } else if (curEff === 'noweapon') {
            sound.playHit(false, this.getAttenuation(p.x, p.y), true);
          }
          if (curEff !== 'law') {
            this.fireWeapon(p, curSlot, curEff, false, rawInput);
          }
          p.vest = 0;
          this.applyDamage(p, 150, p.id, curEff, 'chest', p.x, p.y - 16, curEff === 'noweapon');
          p.bodyAnimFrame = 21;
          p.idleRandom = -1;
        }
      } else if (idleR === 8) {
        if (p.idleTime === 0) {
          this.applyBodyAnim(p, ANIM_ID.OWN, 1);
          p.legsAnimId = ANIM_ID.OWN;
          p.legsAnimFrame = 1;
          p.legsAnimCount = 0;
          p.idleTime = DEFAULT_IDLETIME;
          p.idleRandom = -1;
        }
      }
    }

    // Control.pas:2117-2178 Idle stand / crouch aim / prone body animation sync
    const bId = p.bodyAnimId ?? ANIM_ID.STAND;
    const bFrame = p.bodyAnimFrame ?? 1;
    const isAnimProtected =
      ctrl.grenade ||
      bId === ANIM_ID.RECOIL ||
      bId === ANIM_ID.SMALL_RECOIL ||
      bId === ANIM_ID.AIM_RECOIL ||
      bId === ANIM_ID.HANDS_UP_RECOIL ||
      bId === ANIM_ID.SHOTGUN ||
      bId === ANIM_ID.BARRET ||
      bId === ANIM_ID.CHANGE ||
      bId === ANIM_ID.THROW_WEAPON ||
      bId === ANIM_ID.WEAPON_NONE ||
      bId === ANIM_ID.PUNCH ||
      bId === ANIM_ID.ROLL ||
      bId === ANIM_ID.ROLL_BACK ||
      bId === ANIM_ID.RELOAD_BOW ||
      bId === ANIM_ID.RELOAD ||
      bId === ANIM_ID.PRONE ||
      bId === ANIM_ID.GET_UP ||
      bId === ANIM_ID.PRONE_MOVE ||
      bId === ANIM_ID.MELEE ||
      bId === ANIM_ID.CIGAR ||
      bId === ANIM_ID.SMOKE ||
      bId === ANIM_ID.WIPE ||
      bId === ANIM_ID.GROIN ||
      bId === ANIM_ID.TAKE_OFF ||
      bId === ANIM_ID.VICTORY ||
      bId === ANIM_ID.PISS ||
      bId === ANIM_ID.MERCY ||
      bId === ANIM_ID.MERCY2 ||
      bId === ANIM_ID.OWN;
    const shouldResetBody =
      curSlot.ammo > 0 &&
      (!isAnimProtected ||
        (bFrame >= getAnimNumFrames(bId) && bId !== ANIM_ID.PRONE) ||
        (curSlot.fireTimer === 0 && bId === ANIM_ID.BARRET));
    if (shouldResetBody) {
      if (p.positionMode !== 2) {
        if ((p.positionMode ?? 0) === 0) {
          this.applyBodyAnim(p, ANIM_ID.STAND, 1);
        } else {
          if ((p.colliderDistance ?? 255) < 255) {
            this.applyBodyAnim(p, ANIM_ID.HANDS_UP_AIM, bId === ANIM_ID.HANDS_UP_RECOIL ? 11 : 1);
          } else {
            this.applyBodyAnim(p, ANIM_ID.AIM, bId === ANIM_ID.AIM_RECOIL ? 6 : 1);
          }
        }
      } else {
        this.applyBodyAnim(p, ANIM_ID.PRONE, 26);
      }
    }
  }

  private dropHeldWeapon(p: Player, thrownByPlayer: boolean): void {
    const slot = this.getActiveSlot(p);
    if (p.holdingBow || slot.id === 'noweapon' || slot.id === 'flamer') return;
    if (slot.id === 'knife' && !p.hasKnife) return;
    const origin = p.skeleton?.pos[16] ?? { x: p.x + p.facing * 12, y: p.y - 20 };
    const sk = createRifleSkeleton(
      origin.x,
      origin.y,
      slot.id,
      p.vx,
      p.vy,
      Math.cos(p.aimAngle),
      Math.sin(p.aimAngle),
      !thrownByPlayer
    );
    const p1 = sk.pos[1];
    const p2 = sk.pos[2];
    this.droppedWeapons.push({
      id: this.nextId++,
      weaponId: slot.id,
      ammo: slot.ammo,
      x: (p1.x + p2.x) * 0.5,
      y: (p1.y + p2.y) * 0.5,
      vx: p1.x - sk.oldPos[1].x,
      vy: p1.y - sk.oldPos[1].y,
      rot: Math.atan2(p2.y - p1.y, p2.x - p1.x),
      life: GUNRESISTTIME,
      interest: DEFAULT_INTEREST_TIME,
      staticType: false,
      collideCount: 0,
      collideWithBullets: Boolean(this.config.gunsCollide),
      facing: p.facing,
      showClip: slot.ammo > 0,
      skeleton: sk,
    });
    if (slot.id === 'knife') p.hasKnife = false;
    if (p.activeSlot === 'primary') {
      p.primary = this.makeSlot('noweapon');
    } else {
      p.secondary = this.makeSlot('noweapon');
    }
  }

  private getReloadDuration(slot: WeaponSlotState, def: ReturnType<typeof getWeaponDef>): number {
    // Exact Control.pas:666-682 & Anims.pas:212: SPAS-12 RELOAD Speed=2, skips frame 7->8, inserts shell at frame 14 (24 ticks)
    if (def.id === 'spas12') return 24;
    void slot;
    return def.reloadTime;
  }

  // Exact OpenSoldat TSprite.GetMoveacc (shared/mechanics/Sprites.pas:4870-4907)
  private getMoveAcc(p: Player, moveAccVal: number): number {
    return getPlayerMoveAcc(p, moveAccVal, this.config.botDifficulty ?? BOTS_DIFFICULTY);
  }

  private fireWeapon(
    p: Player,
    slot: WeaponSlotState,
    overrideId?: WeaponId,
    fireHeld = false,
    rawInput?: InputState
  ): void {
    const def = getWeaponDef(overrideId ?? slot.id, this.config.realistic);
    slot.fireTimer = def.fireInterval;
    p.canAutoReloadSpas = false;
    if (def.id === 'spas12') {
      slot.reloadTimer = 0;
    }
    if (def.id !== 'knife' && def.id !== 'noweapon') {
      slot.ammo = Math.max(0, slot.ammo - 1);
    }

    const bAnimId = p.bodyAnimId ?? ANIM_ID.STAND;
    let aimX = Math.cos(p.aimAngle);
    let aimY = Math.sin(p.aimAngle);
    if (
      (def.bulletStyle === 'knife' || bAnimId === ANIM_ID.MERCY || bAnimId === ANIM_ID.MERCY2) &&
      p.skeleton?.pos[15] &&
      p.skeleton?.pos[16]
    ) {
      const hx = p.skeleton.pos[15].x - p.skeleton.pos[16].x;
      const hy = p.skeleton.pos[15].y - p.skeleton.pos[16].y;
      const hLen = Math.hypot(hx, hy);
      if (hLen > 1e-4) {
        aimX = hx / hLen;
        aimY = hy / hLen;
      }
    }
    const shoulderY = p.y - (p.prone ? 10 : p.crouching ? 20 : 25);
    const pos15 = p.skeleton?.pos[15] ?? { x: p.x, y: shoulderY };
    // Exact Sprites.pas:4057-4058: a := Skeleton.Pos[15] - (b * 4) - (0, 2)
    let muzzleX = pos15.x - aimX * 4;
    let muzzleY = pos15.y - aimY * 4 - 2;
    // Exact Sprites.pas:4128-4131: shift downward 2.5 if immediate map collision
    if (isPointSolid(muzzleX, muzzleY, this.map.polys, true, p.team)) {
      muzzleY += 2.5;
    }

    // Exact Sprites.pas:4065-4123 inaccuracy, Sin deviation, normalization, and speed scaling
    let inaccuracy = p.binkAccum * 0.01 + this.getMoveAcc(p, def.movementAcc);
    if (def.id !== 'eagle' && def.id !== 'spas12' && def.bulletStyle !== 'shotgun' && def.bulletSpread > 0) {
      const legsId = p.legsAnimId ?? (p.prone ? ANIM_ID.PRONE : p.crouching ? ANIM_ID.CROUCH : ANIM_ID.STAND);
      const legsFrame =
        p.legsAnimFrame ?? (p.prone ? getAnimNumFrames(ANIM_ID.PRONE) : p.crouching ? getAnimNumFrames(ANIM_ID.CROUCH) : 1);
      const isProneSteady = legsId === ANIM_ID.PRONE_MOVE || (legsId === ANIM_ID.PRONE && legsFrame > 23);
      const isCrouchSteady =
        legsId === ANIM_ID.CROUCH_RUN ||
        legsId === ANIM_ID.CROUCH_RUN_BACK ||
        (legsId === ANIM_ID.CROUCH && legsFrame > 13);
      inaccuracy += isProneSteady
        ? def.bulletSpread / 1.625
        : isCrouchSteady
          ? def.bulletSpread / 1.3
          : def.bulletSpread;
    }
    inaccuracy = Math.min(MAX_INACCURACY, inaccuracy * 0.25);
    const maxDev = MAX_INACCURACY * Math.sin((inaccuracy / MAX_INACCURACY) * (Math.PI / 2));
    const devX = (Math.random() * 2 - 1) * maxDev;
    const devY = (Math.random() * 2 - 1) * maxDev;
    let dirX = aimX + devX;
    let dirY = aimY + devY;
    const dirLen = Math.hypot(dirX, dirY) || 1;
    dirX /= dirLen;
    dirY /= dirLen;

    const baseVx = dirX * def.speed + p.vx * def.inheritedVelocity;
    const baseVy = dirY * def.speed + p.vy * def.inheritedVelocity;

    // Exact Sprites.pas:4228, 4238: Flamer & Chainsaw spawn ahead by Velocity * 2
    if (def.id === 'flamer' || def.id === 'chainsaw') {
      muzzleX += baseVx * 2;
      muzzleY += baseVy * 2;
    }

    const maxTimeout =
      def.bulletStyle === 'knife' || def.bulletStyle === 'punch'
        ? MELEE_TIMEOUT
        : def.bulletStyle === 'flame'
          ? FLAMER_TIMEOUT
          : def.bulletStyle === 'm2'
            ? M2BULLET_TIMEOUT
            : BULLET_TIMEOUT;

    // Exact OpenSoldat pellet counts (Sprites.pas:4151, 4174): Desert Eagles = 2, Spas-12 = 6, others = 1
    const shotCount = def.id === 'eagle' ? 2 : def.bulletStyle === 'shotgun' ? 6 : 1;
    for (let i = 0; i < shotCount; i++) {
      let bvx = baseVx;
      let bvy = baseVy;
      if (def.id === 'eagle' || def.bulletStyle === 'shotgun') {
        bvx += (Math.random() * 2 - 1) * def.bulletSpread;
        bvy += (Math.random() * 2 - 1) * def.bulletSpread;
      }

      let ox = 0;
      let oy = 0;
      if (def.id === 'eagle' && i === 1) {
        const bNormLen = Math.hypot(baseVx, baseVy) || 1;
        ox = -Math.sign(baseVx) * Math.abs(baseVy / bNormLen) * 3.0;
        oy = Math.sign(baseVy) * Math.abs(baseVx / bNormLen) * 3.0;
      }
      const isMelee = def.bulletStyle === 'knife' || def.bulletStyle === 'punch';
      const pos16 = p.skeleton?.pos[16] ?? { x: p.x, y: shoulderY };
      // Exact Control.pas:791-796, 811-816: melee spawns at Pos[16] + (2*dir, 3) with velocity (dir*0.1, 0)
      const spawnX = isMelee ? pos16.x + 2 * p.facing : muzzleX + ox;
      const spawnY = isMelee ? pos16.y + 3 : muzzleY + oy;
      if (isMelee) {
        bvx = p.facing * 0.1;
        bvy = 0;
      }

      this.bullets.push({
        id: this.nextId++,
        ownerId: p.id,
        ownerTeam: p.team,
        weaponId: def.id,
        style: def.bulletStyle,
        x: spawnX,
        y: spawnY,
        px: spawnX,
        py: spawnY,
        startX: spawnX,
        startY: spawnY,
        hitSpotX: spawnX,
        hitSpotY: spawnY,
        degradeCount: 0,
        vx: bvx,
        vy: bvy,
        hitMultiply: def.hitMultiply,
        modHead: def.modHead,
        modChest: def.modChest,
        modLegs: def.modLegs,
        push: def.push,
        bink: def.bink,
        baseSpeed: def.speed,
        drag: BULLET_DAMPING,
        timeout: maxTimeout,
        maxTimeout,
        bounces: 0,
        noCollision: def.noCollision ?? 0,
        trail: [{ x: spawnX, y: spawnY }],
      });
    }

    // Exact Sprites.pas:4260-4279: Mercy fires 3x Hit(2) + Hit(9) on self bullet
    if ((bAnimId === ANIM_ID.MERCY || bAnimId === ANIM_ID.MERCY2) && this.bullets.length > 0) {
      const mercyBullet = this.bullets[this.bullets.length - 1];
      const bLen = Math.hypot(mercyBullet.vx, mercyBullet.vy) || 1;
      const mvx = (mercyBullet.vx / bLen) * 70;
      const mvy = (mercyBullet.vy / bLen) * 70;
      for (let k = 0; k < 3; k++) {
        this.spawnHitBloodSparks(mercyBullet.x, mercyBullet.y, mvx, mvy);
        this.spawnBodyHitSparks(mercyBullet.x, mercyBullet.y, mvx, mvy);
      }
      mercyBullet.hitBodyId = p.id;
    }

    const isMeleeShot = def.bulletStyle === 'knife' || def.bulletStyle === 'punch';
    p.muzzleFlash = isMeleeShot ? 0 : 4;
    p.fired = isMeleeShot ? 0 : 1;

    // Exact Sprites.pas:4314-4563 weapon fire body animations
    const curBodyId = p.bodyAnimId ?? ANIM_ID.STAND;
    const posMode = p.positionMode ?? (p.prone ? 2 : p.crouching ? 1 : 0);
    const canRecoilStand =
      curBodyId !== ANIM_ID.THROW &&
      posMode === 0 &&
      curBodyId !== ANIM_ID.GET_UP &&
      curBodyId !== ANIM_ID.MELEE;
    const applyCrouchRecoil = () => {
      if (posMode === 1) {
        this.applyBodyAnim(p, curBodyId === ANIM_ID.HANDS_UP_AIM ? ANIM_ID.HANDS_UP_RECOIL : ANIM_ID.AIM_RECOIL, 1);
      }
    };
    if (def.id === 'barrett') {
      if (curBodyId !== ANIM_ID.THROW && curBodyId !== ANIM_ID.GET_UP && curBodyId !== ANIM_ID.MELEE) {
        this.applyBodyAnim(p, ANIM_ID.BARRET, 1);
      }
    } else if (def.id === 'spas12') {
      if (curBodyId !== ANIM_ID.THROW && posMode !== 2 && curBodyId !== ANIM_ID.GET_UP && curBodyId !== ANIM_ID.MELEE) {
        this.applyBodyAnim(p, ANIM_ID.SHOTGUN, 1);
      }
      if (posMode === 2 && p.bodyAnimId === ANIM_ID.RELOAD) {
        p.bodyAnimFrame = getAnimNumFrames(ANIM_ID.RELOAD);
        slot.reloadTimer = 0;
      }
    } else if (def.id === 'm79') {
      if (curBodyId !== ANIM_ID.THROW && posMode !== 2 && curBodyId !== ANIM_ID.GET_UP && curBodyId !== ANIM_ID.MELEE) {
        this.applyBodyAnim(p, ANIM_ID.SMALL_RECOIL, 1);
      }
    } else if (def.id === 'ruger') {
      if (canRecoilStand) this.applyBodyAnim(p, ANIM_ID.RECOIL, 1);
      applyCrouchRecoil();
    } else if (def.id === 'minigun') {
      if (canRecoilStand) this.applyBodyAnim(p, ANIM_ID.SMALL_RECOIL, 1, 2);
    } else if (
      def.id === 'ak74' ||
      def.id === 'm249' ||
      def.id === 'mp5' ||
      def.id === 'eagle' ||
      def.id === 'steyr' ||
      def.id === 'colt' ||
      def.id === 'bow' ||
      def.id === 'bow2'
    ) {
      if (canRecoilStand) this.applyBodyAnim(p, ANIM_ID.SMALL_RECOIL, 1);
      applyCrouchRecoil();
    }

    // Exact Sprites.pas:4579: increment BurstCount
    if ((p.burstCount ?? 0) < 255) {
      p.burstCount = (p.burstCount ?? 0) + 1;
    }

    // Exact Sprites.pas:4587-4599: ONLY Weapon.Bink < 0 adds self-bink on fire
    if (def.bink < 0) {
      const selfBink = p.crouching || p.prone ? Math.round(-def.bink / 2) : -def.bink;
      p.binkAccum = calculateBink(p.binkAccum, selfBink);
    }

    // Exact Spas-12 & Minigun velocity pushback from Sprites.pas:4194-4224 (including d.x * 0.6!)
    if (def.bulletStyle === 'shotgun') {
      p.vx -= baseVx * 0.0412;
      p.vy -= baseVy * 0.041;
    } else if (def.id === 'minigun') {
      let k = p.jetting && p.jetFuel > 0 ? 0.0012 : 0.0082;
      let ky = p.jetting && p.jetFuel > 0 ? 0.0009 : 0.0078;
      if (p.carryingFlag !== 0 || p.carryingYellowFlag) {
        k *= 0.5;
        ky *= 0.7;
      }
      k *= 0.6;
      p.vx -= baseVx * k;
      p.vy -= baseVy * ky;
    }

    // Eject shell casing from Skeleton.Pos[15] (Sprites.pas:4301-4545)
    const shellOrigin = p.skeleton?.pos[15] ?? { x: p.x + Math.cos(p.aimAngle) * 8, y: shoulderY + Math.sin(p.aimAngle) * 8 };
    let shellVx = p.vx + p.facing * aimY * (Math.random() * 0.5 + 0.8);
    let shellVy = p.vy - p.facing * aimX * (Math.random() * 0.5 + 0.8);
    let shellAx = shellOrigin.x + 2 - p.facing * 0.015 * baseVx;
    let shellAy = shellOrigin.y - 2 - p.facing * 0.015 * baseVy;
    let shellCol = false;
    {
      const candCount = queryPolyIndicesAABB(this.map.polys, shellAx, shellAy, shellAx, shellAy, GRENADE_CAND_SCRATCH);
      for (let ci = 0; ci < candCount; ci++) {
        const poly = this.map.polys[GRENADE_CAND_SCRATCH[ci]];
        if (
          poly.type === 'onlyBullets' ||
          poly.type === 'onlyPlayers' ||
          poly.type === 'background' ||
          poly.type === 'alphaPlayers' ||
          poly.type === 'bravoPlayers' ||
          poly.type === 'yellowPlayers' ||
          poly.type === 'greenPlayers' ||
          poly.type === 'flaggerCollides' ||
          poly.type === 'nonFlaggerCollides' ||
          poly.type === 'nonFlaggerCollides23' ||
          poly.type === 'backgroundWall' ||
          poly.type === 'backgroundTransition'
        ) {
          continue;
        }
        if (pointInPoly(shellAx, shellAy, poly.points)) {
          shellCol = true;
          break;
        }
      }
    }
    if ((this.config.maxParticles ?? 557) < MAX_SPARKS - 10 && Math.floor(Math.random() * 2) === 0) {
      shellCol = true;
    }

    const shellStyle =
      def.id === 'colt' ? 65 :
      def.id === 'eagle' ? 66 :
      def.id === 'mp5' ? 67 :
      def.id === 'ak74' ? 68 :
      def.id === 'steyr' ? 69 :
      def.id === 'ruger' ? 70 :
      def.id === 'barrett' ? 71 :
      def.id === 'm249' ? 72 :
      def.id === 'minigun' ? 73 : 0;

    if (shellStyle > 0 && !shellCol) {
      if (def.id === 'mp5' || def.id === 'colt') {
        shellAx = shellOrigin.x + 2 - 0.2 * baseVx;
        shellAy = shellOrigin.y - 2 - 0.2 * baseVy;
      } else if (def.id === 'eagle') {
        shellAx = shellOrigin.x + 3 - 0.17 * baseVx;
        shellAy = shellOrigin.y - 2 - 0.15 * baseVy;
      }
      this.particles.push({
        x: shellAx,
        y: shellAy,
        vx: shellVx,
        vy: shellVy,
        size: def.id === 'barrett' ? 3.2 : 2.5,
        color: '#e0b84c',
        alpha: 1,
        life: 0,
        maxLife: 255,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'shell',
        sparkStyle: shellStyle,
        weaponId: def.id,
        bounces: 0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.45,
      });
      if (def.id === 'eagle') {
        shellAx = shellOrigin.x - 3 - 0.25 * baseVx;
        shellAy = shellOrigin.y - 3 - 0.3 * baseVy;
        shellVx = p.vx + p.facing * aimY * (Math.random() * 0.5 + 0.8);
        shellVy = p.vy - p.facing * aimX * (Math.random() * 0.5 + 0.8);
        this.particles.push({
          x: shellAx,
          y: shellAy,
          vx: shellVx,
          vy: shellVy,
          size: 2.5,
          color: '#e0b84c',
          alpha: 1,
          life: 0,
          maxLife: 255,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'shell',
          sparkStyle: 66,
          weaponId: def.id,
          bounces: 0,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.45,
        });
      }
    }

    // Exact Sprites.pas:4571-4576: muzzle smoke spark (Style 35 lilsmoke, Life 10)
    if (!isMeleeShot && def.bulletStyle !== 'flame' && def.bulletStyle !== 'arrow' && def.bulletStyle !== 'flamearrow') {
      const smokeOrigin = p.skeleton?.pos[15] ?? { x: p.x + Math.cos(p.aimAngle) * 8, y: shoulderY + Math.sin(p.aimAngle) * 8 };
      const sx = smokeOrigin.x + 2 - p.facing * 0.015 * baseVx + baseVx * 0.5;
      const sy = smokeOrigin.y - 2 - p.facing * 0.015 * baseVy + baseVy * 0.5;
      this.particles.push({
        x: sx,
        y: sy,
        vx: baseVx * 0.1,
        vy: baseVy * 0.1,
        size: 3.2,
        color: '#e6e8e6',
        alpha: (10 * 13) / 255,
        life: 0,
        maxLife: 10,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'smoke',
        sparkStyle: 35,
        sparkKind: 'lilsmoke',
      });
    }

    // Exact Sprites.pas:4603-4623 & Game.pas:314-347 PointVisible: own shots always shake; other shots require cl_screenshake
    if (def.id !== 'chainsaw' && (p.id === this.myPlayerId || Boolean(this.config.screenShake))) {
      const { gameWidthHalf, gameHeightHalf } = this.getViewportMetrics();
      const pointVisible =
        Math.abs(p.x - this.camera.x) < gameWidthHalf * 2 &&
        Math.abs(p.y - this.camera.y) < gameHeightHalf * 2;
      if (pointVisible) {
        if (def.id === 'm249' || def.id === 'spas12' || def.id === 'barrett' || def.id === 'minigun') {
          this.camera.x += -3 + Math.floor(Math.random() * 7);
          this.camera.y += -3 + Math.floor(Math.random() * 7);
        } else {
          this.camera.x += -1 + Math.floor(Math.random() * 3);
          this.camera.y += -1 + Math.floor(Math.random() * 3);
        }
      }
    }

    // Exact Sprites.pas:4627-4652 & Bullets.pas:486-566 CalculateRecoil (Realistic Weapon.Recoil)
    if (!p.isBot && p.id === this.myPlayerId && rawInput && !this.touchMode && !rawInput.twinAimActive) {
      let rc = ((p.burstCount ?? 1) / 10) * def.recoil;
      if (p.onGround) {
        const lId = p.legsAnimId ?? ANIM_ID.STAND;
        const lFrame = p.legsAnimFrame ?? 1;
        if (lId === ANIM_ID.CROUCH && lFrame > 13) rc /= 2;
        if (lId === ANIM_ID.PRONE && lFrame > 23) rc /= 3;
      }
      if (rc > 0) {
        const angleRad = Math.sin((((def.speed * def.fireInterval) / 364) * rc * Math.PI) / 180) * -Math.PI;
        const { vw, vh, gameWidthHalf, gameHeightHalf, baseScale } = this.getViewportMetrics();
        const px = gameWidthHalf - this.camera.x + p.x;
        const py = gameHeightHalf - this.camera.y + p.y;
        let cx = gameWidthHalf + (rawInput.mouseX - vw / 2) / baseScale;
        let cy = gameHeightHalf + (rawInput.mouseY - vh / 2) / baseScale;
        const dx = cx - px;
        const dy = cy - py;
        const radius = Math.hypot(dx, dy);
        let alpha: number;
        if (dx > 0) {
          alpha = Math.atan(dy / dx) + angleRad;
          if (alpha > Math.PI / 2) alpha = Math.PI / 2;
        } else {
          alpha = (dx === 0 ? (dy >= 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan(dy / dx)) + Math.PI - angleRad;
          if (alpha < Math.PI / 2) alpha = Math.PI / 2;
        }
        const aimCoef = p.aimDistCoef ?? DEFAULTAIMDIST;
        cx = px + ((dx + Math.cos(alpha) * radius) / aimCoef) * (aimCoef / 2);
        cy = py + ((dy + Math.sin(alpha) * radius) / aimCoef) * (aimCoef / 2);
        if (dx > 0) {
          if (cx <= px) cx = px + 0.0001;
        } else if (cx >= px) {
          cx = px - 0.0001;
        }
        rawInput.mouseX = vw / 2 + (cx - gameWidthHalf) * baseScale;
        rawInput.mouseY = vh / 2 + (cy - gameHeightHalf) * baseScale;
      }
    }

    if (slot.ammo <= 0 && def.id !== 'knife' && def.id !== 'noweapon') {
      const canStartSpas = def.id !== 'spas12' || (slot.fireTimer <= 0 && !fireHeld);
      if (canStartSpas) {
        const rd = this.getReloadDuration(slot, def);
        slot.reloadTimer = rd;
        slot.reloadMax = rd;
        sound.playReload(def.id, this.getAttenuation(p.x, p.y));
      }
    }

    if (p.bonus !== 'predator') {
      const att = this.getAttenuation(p.x, p.y);
      const distRatio = dist(this.camera.x, this.camera.y, p.x, p.y) / SOUND_MAXDIST;
      if (def.id !== 'noweapon') {
        sound.playShoot(def.id, att);
      }
      if (
        distRatio > 0.5 &&
        (def.id === 'ak74' ||
          def.id === 'm249' ||
          def.id === 'ruger' ||
          def.id === 'spas12' ||
          def.id === 'eagle' ||
          def.id === 'steyr' ||
          def.id === 'barrett' ||
          def.id === 'minigun' ||
          def.id === 'colt')
      ) {
        sound.playDistGun(distRatio);
      }
    }
  }

  private throwGrenade(p: Player, animFrame = p.bodyAnimFrame ?? 15): void {
    if (p.grenades <= 0 || p.invulnTimer > 0) return;
    const weaponId: WeaponId = p.hasClusters ? 'clusternade' : 'fragnade';
    const def = getWeaponDef(weaponId, this.config.realistic);
    // Exact Sprites.pas:4811-4836: arc calculation, frame 15..36 power, 0.65 below frame 24, full inheritedVelocity & GRENADE_TIMEOUT
    const ox = Math.cos(p.aimAngle);
    const oy = Math.sin(p.aimAngle);
    const arcSize = (Math.sign(ox) / 8) * (1 - Math.abs(oy));
    let bx = ox + Math.sin((oy * Math.PI) / 2) * arcSize;
    let by = oy - Math.sin((ox * Math.PI) / 2) * arcSize;
    const bLen = Math.hypot(bx, by) || 1;
    bx /= bLen;
    by /= bLen;
    const frame = Math.max(15, Math.min(36, animFrame));
    let speedScale = frame / def.speed;
    if (frame < 24) speedScale *= 0.65;
    const vx = bx * speedScale + p.vx * def.inheritedVelocity;
    const vy = by * speedScale + p.vy * def.inheritedVelocity;

    const shoulderY = p.y - (p.prone ? 10 : p.crouching ? 20 : 25);
    const pos15 = p.skeleton?.pos[15] ?? { x: p.x, y: shoulderY };
    // Exact Sprites.pas:4828-4834: origin is Pos[15] + Vel*3 - (0,2), gated by CollisionTest & RayCast from (x, y-12)
    const sx = pos15.x + vx * 3;
    const sy = pos15.y - 2 + vy * 3;
    if (
      isPointSolid(sx, sy, this.map.polys, true, p.team) ||
      raycastPolys(p.x, p.y - 12, sx, sy, this.map.polys, true, p.team)
    ) {
      return;
    }
    p.grenades--;

    this.bullets.push({
      id: this.nextId++,
      ownerId: p.id,
      ownerTeam: p.team,
      weaponId,
      style: p.hasClusters ? 'clusternade' : 'fragnade',
      x: sx,
      y: sy,
      px: pos15.x,
      py: pos15.y - 2,
      startX: sx,
      startY: sy,
      hitSpotX: sx,
      hitSpotY: sy,
      degradeCount: 0,
      vx,
      vy,
      hitMultiply: def.hitMultiply,
      modHead: def.modHead,
      modChest: def.modChest,
      modLegs: def.modLegs,
      push: def.push,
      bink: 0,
      baseSpeed: def.speed,
      drag: GRENADE_SURFACECOEF,
      timeout: GRENADE_TIMEOUT,
      maxTimeout: GRENADE_TIMEOUT,
      bounces: 0,
      trail: [],
    });

    // Exact Sprites.pas:4843-4844: grenade self-bink
    if (def.bink < 0) {
      p.binkAccum = calculateBink(p.binkAccum, -def.bink);
    }
    if (p.grenades <= 0) p.hasClusters = false;
    sound.playGrenadeThrow(this.getAttenuation(p.x, p.y));
  }

  private throwKnife(p: Player, powerScalar = 1): void {
    const def = getWeaponDef('thrownknife', this.config.realistic);
    const shoulderY = p.y - (p.prone ? 10 : p.crouching ? 20 : 24);
    const pos16 = p.skeleton?.pos[16] ?? { x: p.x, y: shoulderY };
    const spd = def.speed * 1.5 * powerScalar;
    this.bullets.push({
      id: this.nextId++,
      ownerId: p.id,
      ownerTeam: p.team,
      weaponId: 'thrownknife',
      style: 'thrownknife',
      x: pos16.x,
      y: pos16.y,
      px: pos16.x,
      py: pos16.y,
      startX: pos16.x,
      startY: pos16.y,
      hitSpotX: pos16.x,
      hitSpotY: pos16.y,
      degradeCount: 0,
      vx: Math.cos(p.aimAngle) * spd + p.vx * def.inheritedVelocity,
      vy: Math.sin(p.aimAngle) * spd + p.vy * def.inheritedVelocity,
      hitMultiply: def.hitMultiply,
      modHead: def.modHead,
      modChest: def.modChest,
      modLegs: def.modLegs,
      push: def.push,
      bink: 0,
      baseSpeed: def.speed,
      drag: 1,
      timeout: BULLET_TIMEOUT,
      maxTimeout: BULLET_TIMEOUT,
      bounces: 0,
      trail: [],
    });
  }

  private updateBullets(): void {
    const aliveBullets: Bullet[] = [];
    const spawnedBullets: Bullet[] = [];
    const detonatedIds = new Set<number>();

    for (const b of this.bullets) {
      if (detonatedIds.has(b.id)) continue;
      b.px = b.x;
      b.py = b.y;
      b.pvx = b.vx;
      b.pvy = b.vy;
      b.prevTimeout = b.timeout;

      if (b.stuck) {
        // Bullets.pas:652, 1276-1278: stuck arrow still decrements timeout and resumes gravity when timeout < 20
        b.timeout--;
        if (b.style === 'arrow' && b.timeout < 20 && b.timeout > 0) {
          b.stuck = false;
        } else {
          if (b.timeout > 0) aliveBullets.push(b);
          continue;
        }
      }


      // Exact BulletParts Euler (shared/Anims.pas:395-398, Parts.pas:118-136, Bullets.pas):
      // GravityMultiplier = 2.25 * GRAVITY (0.135/tick), EDamping = 0.99, flame lift -= 0.15
      let forceY = BULLET_GRAVITY_MULTIPLIER * GRAVITY;
      if (b.style === 'flame') forceY -= 0.15;
      b.vy += forceY;
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= BULLET_DAMPING;
      b.vy *= BULLET_DAMPING;

      b.trail.push({ x: b.x, y: b.y });
      const maxTrail = b.style === 'plain' || b.style === 'm2' || b.style === 'shotgun' ? BULLETTRAIL : b.style === 'law' || b.style === 'm79' ? M79TRAIL : 5;
      if (b.trail.length > maxTrail) b.trail.shift();

      // Exact Bullets.pas:746-770 bullet fly-by / whizz SFX
      if (b.timeout === BULLET_TIMEOUT - 25 && b.style !== 'shotgun') {
        sound.playBulletBy(false, this.getAttenuation(b.x, b.y));
      }
      if (!b.whizzed && b.style !== 'punch') {
        const me = this.getMyPlayer();
        const tgt = me && me.alive ? me : this.camera;
        if (Math.abs(b.x - tgt.x) < 200 && b.y > tgt.y - 350 && b.y < tgt.y + 100) {
          b.whizzed = true;
          sound.playBulletBy(true, this.getAttenuation(b.x, b.y));
        }
      }

      // Exact Bullets.pas:754-771: FLAMEARROW & LAW missile smoke/flame sparks
      if (b.style === 'law') {
        this.particles.push({
          x: b.x,
          y: b.y,
          vx: 0,
          vy: -1.5,
          size: 6,
          color: '#e0ddd5',
          alpha: 1,
          life: 0,
          maxLife: 50,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'smoke',
          sparkStyle: 59,
          sparkKind: 'smoke',
        });
        if (Math.floor(Math.random() * 2) === 0) {
          this.particles.push({
            x: b.x,
            y: b.y,
            vx: b.vx,
            vy: b.vy,
            size: 3,
            color: '#ff9624',
            alpha: 1,
            life: 0,
            maxLife: 5,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'fire',
            sparkStyle: 2,
            sparkKind: 'lilfire',
          });
        }
      }
      if (b.style === 'flamearrow') {
        if (Math.floor(Math.random() * 2) === 0) {
          this.particles.push({
            x: b.x,
            y: b.y,
            vx: 0,
            vy: -0.5,
            size: 4,
            color: '#3a3530',
            alpha: 1,
            life: 0,
            maxLife: 40,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 37,
            sparkKind: 'blacksmoke',
          });
        }
        if (Math.floor(Math.random() * 2) === 0) {
          this.particles.push({
            x: b.x,
            y: b.y,
            vx: 0,
            vy: -0.5,
            size: 4,
            color: '#ff9624',
            alpha: 1,
            life: 0,
            maxLife: 40,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'fire',
            sparkStyle: 36,
            sparkKind: 'plomyk',
          });
        }
      }

      // Compute .PMS collider and map polygon hits first (Bullets.pas:594-649) so sprites/things behind walls cannot be hit
      let colliderHit: { x: number; y: number } | null = null;
      if (this.map.colliders && this.map.colliders.length > 0) {
        let bestCT = Infinity;
        for (const col of this.map.colliders) {
          const cHit = segmentCircleHit(b.px, b.py, b.x, b.y, col.x, col.y, col.r / 1.7);
          if (cHit.hit && cHit.t < bestCT) {
            bestCT = cHit.t;
            colliderHit = { x: cHit.x, y: cHit.y };
          }
        }
      }
      // Exact Bullets.pas:595-601: fragnade checks map at (x, y - 2) then (x, y)
      const mapHit =
        b.style === 'fragnade'
          ? raycastPolys(b.px, b.py - 2, b.x, b.y - 2, this.map.polys, true, b.ownerTeam) ??
            raycastPolys(b.px, b.py, b.x, b.y, this.map.polys, true, b.ownerTeam)
          : raycastPolys(b.px, b.py, b.x, b.y, this.map.polys, true, b.ownerTeam);
      const colDist = colliderHit ? dist(b.px, b.py, colliderHit.x, colliderHit.y) : Infinity;
      const mapDist = mapHit ? dist(b.px, b.py, mapHit.x, mapHit.y) : Infinity;
      const colCloser = colliderHit !== null && colDist <= mapDist;
      const obstacleDist = Math.min(colDist, mapDist);
      const obstacleDistSq = obstacleDist < Infinity ? obstacleDist * obstacleDist : Infinity;

      // 1. Check player collisions (Bullets.pas:1453, 1469 skips clusternade and expired arrows)
      let consumed = false;
      if (b.style !== 'clusternade' && !(b.style === 'arrow' && b.timeout <= ARROW_RESIST)) {
        // Exact Bullets.pas:2808-2820 TargetableSprite OwnerVulnerableTime
        const ownerVulnTime =
          b.style === 'fragnade'
            ? GRENADE_TIMEOUT - 50
            : b.style === 'm2'
              ? M2BULLET_TIMEOUT - 20
              : b.style === 'flame'
                ? FLAMER_TIMEOUT
                : BULLET_TIMEOUT - 20;
        const noCol = b.noCollision ?? 0;
        const deadAllowed =
          b.style !== 'fragnade' &&
          b.style !== 'm79' &&
          b.style !== 'law' &&
          b.style !== 'flamearrow';
        const bOwner = this.players.find((pl) => pl.id === b.ownerId);

        type SpriteHitCandidate =
          | { kind: 'live'; distSq: number; p: Player }
          | { kind: 'dead'; distSq: number; r: Ragdoll; rIdx: number };
        const spriteTargets: SpriteHitCandidate[] = [];

        for (const p of this.players) {
          if (!p.alive || p.invulnTimer > 0) continue; // Exact Bullets.pas:1586: CeaseFireCounter < 0 gates sprite collision
          if (b.hitBodyId === p.id) continue;
          if ((b.style === 'punch' || b.style === 'knife') && p.id === b.ownerId) continue;
          if (p.id === b.ownerId && b.timeout >= ownerVulnTime) continue;

          const sameTeam = b.ownerTeam !== 0 && p.team === b.ownerTeam;
          if ((noCol & WEAPON_NOCOLLISION_ENEMY) !== 0 && (b.ownerTeam === 0 || !sameTeam)) continue;
          if ((noCol & WEAPON_NOCOLLISION_TEAM) !== 0 && sameTeam && p.id !== b.ownerId) continue;
          if ((noCol & WEAPON_NOCOLLISION_SELF) !== 0 && p.id === b.ownerId) continue;

          const dx = p.x - b.px;
          const dy = p.y - b.py;
          spriteTargets.push({ kind: 'live', distSq: dx * dx + dy * dy, p });
        }

        if (deadAllowed) {
          for (let rIdx = 0; rIdx < this.ragdolls.length; rIdx++) {
            const r = this.ragdolls[rIdx];
            if (!r.skeleton || b.hitBodyId === -1 - rIdx) continue;
            const sameTeamDead = b.ownerTeam !== 0 && r.team === b.ownerTeam;
            if ((noCol & WEAPON_NOCOLLISION_ENEMY) !== 0 && (b.ownerTeam === 0 || !sameTeamDead)) continue;
            if ((noCol & WEAPON_NOCOLLISION_TEAM) !== 0 && sameTeamDead) continue;

            const dx = r.x - b.px;
            const dy = r.y - b.py;
            spriteTargets.push({ kind: 'dead', distSq: dx * dx + dy * dy, r, rIdx });
          }
        }

        // Exact OpenSoldat Bullets.pas:2756-2802 FilterSpritesByDistance: test closer sprites & corpses first
        if (spriteTargets.length > 1) {
          spriteTargets.sort((ca, cb) => ca.distSq - cb.distSq);
        }

        const isMeleeBullet = b.style === 'knife' || b.style === 'punch';
        const deadPartIds = [12, 11, 10, 6, 5, 4, 3];

        for (const cand of spriteTargets) {
          if (cand.kind === 'live') {
            const p = cand.p;
            const sameTeam = b.ownerTeam !== 0 && p.team === b.ownerTeam;

            // Exact OpenSoldat Bullets.pas:1419,1483-1537: melee segment uses Owner Pos[15] + HandsAimDir*4 -> Pos+Vel
            const ownerPlForMelee = isMeleeBullet ? bOwner : undefined;
            let segStartX = b.px;
            let segStartY = b.py;
            let segEndX = b.x;
            let segEndY = b.y;
            if (isMeleeBullet && ownerPlForMelee?.skeleton && ownerPlForMelee.skeleton.pos.length > 16) {
              const p15 = ownerPlForMelee.skeleton.pos[15];
              const p16 = ownerPlForMelee.skeleton.pos[16];
              const hdx = p15.x - p16.x;
              const hdy = p15.y - p16.y;
              const hLen = Math.hypot(hdx, hdy) || 1;
              segStartX = p15.x + (hdx / hLen) * 4;
              segStartY = p15.y + (hdy / hLen) * 4;
              segEndX = b.x + b.vx;
              segEndY = b.y + b.vy;
            }
            const bodyParts = this.getBodyParts(p);
            const hitRadius = b.style === 'fragnade' ? PART_RADIUS + 1 : PART_RADIUS;
            const xOff = !isMeleeBullet ? -2 : 0;
            let bestPartId = 0;
            let bestDistSq = isMeleeBullet ? Infinity : obstacleDistSq;
            let hx = b.x;
            let hy = b.y;

            for (const part of bodyParts) {
              const hit = segmentCircleHit(segStartX, segStartY, segEndX, segEndY, part.x + xOff, part.y, hitRadius);
              if (hit.hit) {
                const dSq = (hit.x - segStartX) * (hit.x - segStartX) + (hit.y - segStartY) * (hit.y - segStartY);
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  bestPartId = part.id;
                  hx = hit.x;
                  hy = hit.y;
                }
              }
            }

            if (bestPartId !== 0) {
              const zone: 'head' | 'chest' | 'legs' = bestPartId <= 4 ? 'legs' : bestPartId <= 11 ? 'chest' : 'head';

              if (b.style === 'm79' || b.style === 'law' || b.style === 'flamearrow') {
                // Exact Bullets.pas:1797-1806: explode + direct Speed*HitMultiply HealthHit
                const m79Def = getWeaponDef('m79', this.config.realistic);
                const spd = Math.hypot(b.vx, b.vy);
                detonatedIds.add(b.id);
                this.explode(hx, hy, M79GRENADE_EXPLOSION_RADIUS, m79Def.hitMultiply, b.ownerId, b.weaponId, false, detonatedIds, p.id, bestPartId);
                this.applyDamage(p, spd * b.hitMultiply, b.ownerId, b.weaponId, zone, hx, hy, false);
                consumed = true;
                break;
              } else if (b.style === 'cluster') {
                detonatedIds.add(b.id);
                this.explode(hx, hy, CLUSTERGRENADE_EXPLOSION_RADIUS, b.hitMultiply, b.ownerId, 'cluster', true, detonatedIds);
                consumed = true;
                break;
              } else if (b.style === 'fragnade') {
                const fragDef = getWeaponDef('fragnade', this.config.realistic);
                detonatedIds.add(b.id);
                this.explode(hx, hy, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, 'fragnade', false, detonatedIds);
                consumed = true;
                break;
              } else if (b.style === 'thrownknife') {
                // Exact Bullets.pas:1928-1938: Speed * HitMultiply * 0.01 (no hitbox multiplier), spawns OBJECT_COMBAT_KNIFE on live hit or Realistic
                const wasDead = !p.alive;
                const spd = Math.hypot(b.vx, b.vy);
                const damage = spd * b.hitMultiply * 0.01;
                p.vx += b.vx * b.push;
                p.vy += b.vy * b.push;
                this.applyDamage(p, damage, b.ownerId, b.weaponId, zone, hx, hy, false);
                if (!wasDead || this.config.realistic) {
                  const knifeSk = createRifleSkeleton(
                    hx,
                    hy,
                    'knife',
                    bOwner?.vx ?? 0,
                    bOwner?.vy ?? 0,
                    Math.cos(bOwner?.aimAngle ?? 0),
                    Math.sin(bOwner?.aimAngle ?? 0),
                    !bOwner || !bOwner.alive
                  );
                  const kp1 = knifeSk.pos[1];
                  const kp2 = knifeSk.pos[2];
                  this.droppedWeapons.push({
                    id: this.nextId++,
                    weaponId: 'knife',
                    ammo: 1,
                    x: (kp1.x + kp2.x) * 0.5,
                    y: (kp1.y + kp2.y) * 0.5,
                    vx: kp1.x - knifeSk.oldPos[1].x,
                    vy: kp1.y - knifeSk.oldPos[1].y,
                    rot: Math.atan2(kp2.y - kp1.y, kp2.x - kp1.x),
                    life: GUNRESISTTIME,
                    interest: DEFAULT_INTEREST_TIME,
                    staticType: false,
                    collideCount: 0,
                    collideWithBullets: Boolean(this.config.gunsCollide),
                    facing: bOwner?.facing ?? 1,
                    skeleton: knifeSk,
                  });
                }
                consumed = true;
                break;
              } else if (b.style === 'flame') {
                // Exact Bullets.pas:1816-1849: stick flame to target, match velocity, split & damage when timeout < 3 and bounces < 2
                if (p.id !== b.ownerId) {
                  b.x = hx;
                  b.y = hy;
                  b.vx = p.vx;
                  b.vy = p.vy;
                  if (b.timeout < 3 && b.bounces < 2) {
                    const fDef = getWeaponDef('flamer', this.config.realistic);
                    if (b.hitMultiply >= fDef.hitMultiply / 3) {
                      b.timeout = FLAMER_TIMEOUT - 1;
                      b.bounces++;
                      spawnedBullets.push({
                        id: this.nextId++,
                        ownerId: b.ownerId,
                        ownerTeam: b.ownerTeam,
                        weaponId: 'flamer',
                        style: 'flame',
                        x: hx,
                        y: hy,
                        px: hx,
                        py: hy,
                        startX: hx,
                        startY: hy,
                        hitSpotX: hx,
                        hitSpotY: hy,
                        degradeCount: 0,
                        vx: -p.vx,
                        vy: -p.vy,
                        hitMultiply: (2 * b.hitMultiply) / 3,
                        modHead: b.modHead,
                        modChest: b.modChest,
                        modLegs: b.modLegs,
                        push: fDef.push,
                        bink: fDef.bink,
                        baseSpeed: fDef.speed,
                        drag: BULLET_DAMPING,
                        timeout: FLAMER_TIMEOUT,
                        maxTimeout: FLAMER_TIMEOUT,
                        bounces: 0,
                        noCollision: fDef.noCollision ?? 0,
                        trail: [],
                      });
                    }
                    if (p.health > -1) {
                      this.applyDamage(p, b.hitMultiply, b.ownerId, b.weaponId, zone, hx, hy, false);
                    }
                  }
                  b.timeout--;
                  if (b.timeout > 0) aliveBullets.push(b);
                  consumed = true;
                  break;
                }
                continue;
              }

              const spd = Math.hypot(b.vx, b.vy);
              const mod = zone === 'head' ? b.modHead : zone === 'chest' ? b.modChest : b.modLegs;
              const damage = spd * b.hitMultiply * mod;

              const hurtBloodAllowed =
                this.config.friendlyFire || b.ownerTeam === 0 || !sameTeam || p.id === b.ownerId;
              if (b.style === 'arrow') {
                if (hurtBloodAllowed && p.bonus !== 'flamegod') {
                  this.spawnHitBloodSparks(hx, hy, b.vx, b.vy);
                }
              } else {
                if (hurtBloodAllowed) {
                  this.spawnHitBloodSparks(hx, hy, b.vx, b.vy);
                }
                this.spawnBulletPuffAndClothesShred(hx, hy, b.vx, b.vy, bestPartId, p);
              }

              if (p.id === b.ownerId || this.config.friendlyFire || b.ownerTeam === 0 || !sameTeam) {
                const vSlot = this.getActiveSlot(p);
                const vDef = getWeaponDef(vSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : vSlot.id, this.config.realistic);
                if (vDef.bink > 0) {
                  p.binkAccum = calculateBink(p.binkAccum, vDef.bink);
                }
              }

              if (b.style !== 'arrow') {
                p.vx += b.vx * b.push;
                p.vy += b.vy * b.push;
              }

              if (b.style === 'punch' && (b.ownerTeam === 0 || !sameTeam) && !p.holdingBow) {
                p.bodyAnimId = ANIM_ID.THROW_WEAPON;
                p.bodyAnimFrame = 11;
                p.bodyAnimCount = 0;
                p.bodyAnimSpeed = undefined;
              }

              this.applyDamage(p, damage, b.ownerId, b.weaponId, zone, hx, hy, false, b.vx, b.vy);
              if (b.weaponId === 'chainsaw' && b.ownerId === this.myPlayerId) {
                this.camera.x += -3 + Math.floor(Math.random() * 7);
                this.camera.y += -3 + Math.floor(Math.random() * 7);
              }

              b.hitBodyId = p.id;
              if (
                b.style === 'plain' ||
                b.style === 'shotgun' ||
                b.style === 'punch' ||
                b.style === 'knife' ||
                b.style === 'm2'
              ) {
                const spdNow = Math.hypot(b.vx, b.vy);
                if (!p.alive || spdNow > 23) {
                  b.vx *= 0.75;
                  b.vy *= 0.75;
                  this.spawnBodyHitSparks(hx, hy, b.vx, b.vy);
                  continue;
                }
                if (spdNow > 5 && spdNow / (b.baseSpeed || 1) >= 0.9) {
                  b.vx *= 0.66;
                  b.vy *= 0.66;
                  this.spawnBodyHitSparks(hx, hy, b.vx, b.vy);
                  continue;
                }
              }

              consumed = true;
              break;
            }
          } else {
            const { r, rIdx } = cand;
            if (!r.skeleton) continue;
            const sameTeamDead = b.ownerTeam !== 0 && r.team === b.ownerTeam;
            const xOffDead = !isMeleeBullet ? -2 : 0;
            let bestPartId = 0;
            let bestDistSq = obstacleDistSq;
            let hx = b.x;
            let hy = b.y;
            for (const partId of deadPartIds) {
              if (!r.skeleton.active[partId]) continue;
              const part = r.skeleton.pos[partId];
              const hit = segmentCircleHit(b.px, b.py, b.x, b.y, part.x + xOffDead, part.y, PART_RADIUS);
              if (hit.hit) {
                const dSq = (hit.x - b.px) * (hit.x - b.px) + (hit.y - b.py) * (hit.y - b.py);
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  bestPartId = partId;
                  hx = hit.x;
                  hy = hit.y;
                }
              }
            }
            if (bestPartId === 0) continue;

            const spd = Math.hypot(b.vx, b.vy);
            const applyDeadHit = (amount: number): void => {
              if (b.style !== 'cluster' && !this.config.friendlyFire && sameTeamDead) return;
              const deadDmg = bOwner?.bonus === 'berserker' ? 4 * amount : amount;
              r.health = Math.max(BRUTAL_DEATH_HEALTH, (r.health ?? 0) - deadDmg);
              if (r.health <= BRUTAL_DEATH_HEALTH || bOwner?.bonus === 'berserker') {
                r.brutal = true;
                r.headLost = true;
                for (const idx of [2, 4, 20, 21, 23]) {
                  if (r.skeleton?.constraints[idx]) r.skeleton.constraints[idx].active = false;
                }
              }
            };

            if (b.style === 'cluster') {
              detonatedIds.add(b.id);
              this.explode(hx, hy, CLUSTERGRENADE_EXPLOSION_RADIUS, b.hitMultiply, b.ownerId, 'cluster', true, detonatedIds);
              consumed = true;
              break;
            } else if (b.style === 'flame') {
              b.x = hx;
              b.y = hy;
              b.vx = 0;
              b.vy = 0;
              if (b.timeout < 3 && b.bounces < 2) {
                const fDef = getWeaponDef('flamer', this.config.realistic);
                if (b.hitMultiply >= fDef.hitMultiply / 3) {
                  b.timeout = FLAMER_TIMEOUT - 1;
                  b.bounces++;
                  spawnedBullets.push({
                    id: this.nextId++,
                    ownerId: b.ownerId,
                    ownerTeam: b.ownerTeam,
                    weaponId: 'flamer',
                    style: 'flame',
                    x: hx,
                    y: hy,
                    px: hx,
                    py: hy,
                    startX: hx,
                    startY: hy,
                    hitSpotX: hx,
                    hitSpotY: hy,
                    degradeCount: 0,
                    vx: 0,
                    vy: 0,
                    hitMultiply: (2 * b.hitMultiply) / 3,
                    modHead: b.modHead,
                    modChest: b.modChest,
                    modLegs: b.modLegs,
                    push: fDef.push,
                    bink: fDef.bink,
                    baseSpeed: fDef.speed,
                    drag: BULLET_DAMPING,
                    timeout: FLAMER_TIMEOUT,
                    maxTimeout: FLAMER_TIMEOUT,
                    bounces: 0,
                    noCollision: fDef.noCollision ?? 0,
                    trail: [],
                  });
                }
                r.onFire = 1;
                if ((r.health ?? 0) > -1) {
                  applyDeadHit(b.hitMultiply);
                }
              }
              b.timeout--;
              if (b.timeout > 0) aliveBullets.push(b);
              consumed = true;
              break;
            } else if (b.style === 'thrownknife') {
              applyDeadHit(spd * b.hitMultiply * 0.01);
              if (this.config.realistic) {
                const knifeSk = createRifleSkeleton(
                  hx,
                  hy,
                  'knife',
                  bOwner?.vx ?? 0,
                  bOwner?.vy ?? 0,
                  Math.cos(bOwner?.aimAngle ?? 0),
                  Math.sin(bOwner?.aimAngle ?? 0),
                  !bOwner || !bOwner.alive
                );
                const kp1 = knifeSk.pos[1];
                const kp2 = knifeSk.pos[2];
                this.droppedWeapons.push({
                  id: this.nextId++,
                  weaponId: 'knife',
                  ammo: 1,
                  x: (kp1.x + kp2.x) * 0.5,
                  y: (kp1.y + kp2.y) * 0.5,
                  vx: kp1.x - knifeSk.oldPos[1].x,
                  vy: kp1.y - knifeSk.oldPos[1].y,
                  rot: Math.atan2(kp2.y - kp1.y, kp2.x - kp1.x),
                  life: GUNRESISTTIME,
                  interest: DEFAULT_INTEREST_TIME,
                  staticType: false,
                  collideCount: 0,
                  collideWithBullets: Boolean(this.config.gunsCollide),
                  facing: bOwner?.facing ?? 1,
                  skeleton: knifeSk,
                });
                consumed = true;
                break;
              }
              b.hitBodyId = -1 - rIdx;
              continue;
            } else if (b.style === 'arrow') {
              const mod = bestPartId <= 4 ? b.modLegs : bestPartId <= 11 ? b.modChest : b.modHead;
              applyDeadHit(spd * b.hitMultiply * mod);
              consumed = true;
              break;
            } else {
              const mod = bestPartId <= 4 ? b.modLegs : bestPartId <= 11 ? b.modChest : b.modHead;
              applyDeadHit(spd * b.hitMultiply * mod);
              b.hitBodyId = -1 - rIdx;
              // Exact Bullets.pas:1712-1717: WasDead pierces at 0.9 velocity
              b.vx *= 0.9;
              b.vy *= 0.9;
              continue;
            }
          }
        }
      }
      if (consumed) continue;

      // Exact OpenSoldat Bullets.pas:1981-2062 CheckThingCollision (TimeOut < BULLET_TIMEOUT - 1, excludes INF Alpha flag & own carrier, per-bullet cooldown)
      if (b.style !== 'fragnade' && b.timeout < BULLET_TIMEOUT - 1) {
        const pushScale = b.push * THING_PUSH_MULTIPLIER;
        for (const flag of this.flags) {
          if (flag.carrierId === b.ownerId || !flag.skeleton) continue;
          if (this.config.mode === 'inf' && flag.team === 1) continue;
          const thingKey = -(flag.team + 1);
          if (b.thingCollisions?.some((tc) => tc.thingId === thingKey && this.ticks < tc.cooldownEnd)) {
            continue;
          }
          for (let part = 1; part <= 2; part++) {
            const fp = flag.skeleton.pos[part];
            const tHit = segmentCircleHit(b.px, b.py, b.x, b.y, fp.x, fp.y, FLAG_PART_RADIUS);
            if (tHit.hit && dist(b.px, b.py, tHit.x, tHit.y) <= obstacleDist) {
              const tvx = fp.x - flag.skeleton.oldPos[part].x;
              const tvy = fp.y - flag.skeleton.oldPos[part].y;
              flag.skeleton.pos[part].x += (b.vx - tvx) * pushScale;
              flag.skeleton.pos[part].y += (b.vy - tvy) * pushScale;
              flag.staticType = false;
              if (!b.thingCollisions) b.thingCollisions = [];
              b.thingCollisions.push({ thingId: thingKey, cooldownEnd: this.ticks + THING_COLLISION_COOLDOWN });
              sound.playBodyFall(false, this.getAttenuation(tHit.x, tHit.y));
              break;
            }
          }
        }
        for (const dw of this.droppedWeapons) {
          if (!dw.collideWithBullets || !dw.skeleton) continue;
          if (b.thingCollisions?.some((tc) => tc.thingId === dw.id && this.ticks < tc.cooldownEnd)) {
            continue;
          }
          for (let part = 1; part <= 2; part++) {
            const dp = dw.skeleton.pos[part];
            const tHit = segmentCircleHit(b.px, b.py, b.x, b.y, dp.x, dp.y, FLAG_PART_RADIUS);
            if (tHit.hit && dist(b.px, b.py, tHit.x, tHit.y) <= obstacleDist) {
              const tvx = dp.x - dw.skeleton.oldPos[part].x;
              const tvy = dp.y - dw.skeleton.oldPos[part].y;
              dw.skeleton.pos[part].x += (b.vx - tvx) * pushScale;
              dw.skeleton.pos[part].y += (b.vy - tvy) * pushScale;
              dw.staticType = false;
              if (!b.thingCollisions) b.thingCollisions = [];
              b.thingCollisions.push({ thingId: dw.id, cooldownEnd: this.ticks + THING_COLLISION_COOLDOWN });
              sound.playBodyFall(false, this.getAttenuation(tHit.x, tHit.y));
              break;
            }
          }
        }
        if (this.config.kitsCollide) {
          for (const pk of this.pickups) {
            if (!pk.active || !pk.skeleton || pk.kind === 'bow') continue;
            const kitKey = -10000 - pk.id;
            if (b.thingCollisions?.some((tc) => tc.thingId === kitKey && this.ticks < tc.cooldownEnd)) {
              continue;
            }
            for (let part = 1; part < pk.skeleton.pos.length && part <= 2; part++) {
              const kp = pk.skeleton.pos[part];
              const tHit = segmentCircleHit(b.px, b.py, b.x, b.y, kp.x, kp.y, FLAG_PART_RADIUS);
              if (tHit.hit && dist(b.px, b.py, tHit.x, tHit.y) <= obstacleDist) {
                const tvx = kp.x - pk.skeleton.oldPos[part].x;
                const tvy = kp.y - pk.skeleton.oldPos[part].y;
                pk.skeleton.pos[part].x += (b.vx - tvx) * pushScale;
                pk.skeleton.pos[part].y += (b.vy - tvy) * pushScale;
                pk.staticType = false;
                if (!b.thingCollisions) b.thingCollisions = [];
                b.thingCollisions.push({ thingId: kitKey, cooldownEnd: this.ticks + THING_COLLISION_COOLDOWN });
                sound.playBodyFall(false, this.getAttenuation(tHit.x, tHit.y));
                break;
              }
            }
          }
        }
      }

      // 2. Resolve .PMS Collider & map polygon collisions (already computed above for obstacleDist)

      if (colCloser && colliderHit) {
        sound.playColliderHit(this.getAttenuation(colliderHit.x, colliderHit.y));
        if (b.style === 'm79' || b.style === 'law' || b.style === 'flamearrow') {
          const m79Def = getWeaponDef('m79', this.config.realistic);
          detonatedIds.add(b.id);
          this.explode(colliderHit.x, colliderHit.y, M79GRENADE_EXPLOSION_RADIUS, m79Def.hitMultiply, b.ownerId, b.weaponId, false, detonatedIds);
          continue;
        }
        if (b.style === 'fragnade') {
          if (b.timeout < GRENADE_TIMEOUT - 2) {
            const fragDef = getWeaponDef('fragnade', this.config.realistic);
            detonatedIds.add(b.id);
            this.explode(colliderHit.x, colliderHit.y, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, 'fragnade', false, detonatedIds);
            continue;
          }
        } else if (b.style === 'clusternade') {
          const fragDef = getWeaponDef('fragnade', this.config.realistic);
          const sx = colliderHit.x - b.vx;
          const sy = colliderHit.y - b.vy;
          const clusterDistRatio = dist(this.camera.x, this.camera.y, b.x, b.y) / SOUND_MAXDIST;
          sound.playExplosion(this.getAttenuation(b.x, b.y), 'clustergrenade');
          if (clusterDistRatio > 0.5) {
            sound.playDistExplosion('clustergrenade', clusterDistRatio);
          }
          for (let c = 0; c < 5; c++) {
            const rvX = -b.vx * 0.75;
            const rvY = -b.vy * 0.75;
            spawnedBullets.push({
              id: this.nextId++,
              ownerId: b.ownerId,
              ownerTeam: b.ownerTeam,
              weaponId: 'cluster',
              style: 'cluster',
              x: sx,
              y: sy,
              px: sx,
              py: sy,
              startX: sx,
              startY: sy,
              hitSpotX: sx,
              hitSpotY: sy,
              degradeCount: 0,
              vx: -rvX - 2.5 + Math.floor(Math.random() * 50) / 10,
              vy: rvY - 2.5 + Math.floor(Math.random() * 25) / 10,
              hitMultiply: fragDef.hitMultiply / 2,
              modHead: 1, modChest: 1, modLegs: 1,
              push: 0,
              bink: 0,
              baseSpeed: 5,
              drag: GRENADE_SURFACECOEF,
              timeout: BULLET_TIMEOUT,
              maxTimeout: BULLET_TIMEOUT,
              bounces: 0,
              trail: [],
            });
          }
          continue;
        } else if (b.style === 'cluster') {
          detonatedIds.add(b.id);
          this.explode(colliderHit.x, colliderHit.y, CLUSTERGRENADE_EXPLOSION_RADIUS, b.hitMultiply, b.ownerId, 'cluster', true, detonatedIds);
          continue;
        } else if (b.style === 'arrow') {
          if (b.timeout > ARROW_RESIST) {
            continue;
          }
        } else {
          if (b.style === 'thrownknife') {
            const ownerPl = this.players.find((pl) => pl.id === b.ownerId);
            const kx = colliderHit.x - b.vx;
            const ky = colliderHit.y - b.vy;
            const knifeSk = createRifleSkeleton(
              kx,
              ky,
              'knife',
              ownerPl?.vx ?? 0,
              ownerPl?.vy ?? 0,
              Math.cos(ownerPl?.aimAngle ?? 0),
              Math.sin(ownerPl?.aimAngle ?? 0),
              !ownerPl || !ownerPl.alive
            );
            const kp1 = knifeSk.pos[1];
            const kp2 = knifeSk.pos[2];
            this.droppedWeapons.push({
              id: this.nextId++,
              weaponId: 'knife',
              ammo: 1,
              x: (kp1.x + kp2.x) * 0.5,
              y: (kp1.y + kp2.y) * 0.5,
              vx: kp1.x - knifeSk.oldPos[1].x,
              vy: kp1.y - knifeSk.oldPos[1].y,
              rot: Math.atan2(kp2.y - kp1.y, kp2.x - kp1.x),
              life: GUNRESISTTIME,
              interest: DEFAULT_INTEREST_TIME,
              staticType: false,
              collideCount: 0,
              collideWithBullets: Boolean(this.config.gunsCollide),
              facing: ownerPl?.facing ?? 1,
              skeleton: knifeSk,
            });
          }
          continue;
        }
      }

      if (b.style === 'fragnade' || b.style === 'flame') {
        // Exact Bullets.pas:595-601, 1145-1289 CheckMapCollision substepped PointInPolyEdges + ClosestPerpendicular
        let bounced = false;
        const yOffsets = b.style === 'fragnade' ? [-2, 0] : [0];
        for (const yOff of yOffsets) {
          const largestVel = Math.max(Math.abs(b.vx), Math.abs(b.vy));
          const detAcc = Math.max(1, Math.trunc(largestVel / 2.5));
          const stepX = b.vx / detAcc;
          const stepY = b.vy / detAcc;
          const startX = b.x;
          const startY = b.y + yOff;
          let hitPolyThisPass = false;

          for (let step = 0; step < detAcc; step++) {
            const posX = startX + step * stepX;
            const posY = startY + step * stepY;
            const candCount = queryPolyIndicesAABB(this.map.polys, posX, posY, posX, posY, GRENADE_CAND_SCRATCH);
            for (let c = 0; c < candCount; c++) {
              const poly = this.map.polys[GRENADE_CAND_SCRATCH[c]];
              if (!polyBlocksBullet(poly, b.ownerTeam)) continue;
              if (pointInPolyEdges(posX, posY, poly)) {
                if (b.style === 'fragnade' && Math.hypot(b.vx, b.vy) > 1.5) {
                  sound.playGrenadeBounce(this.getAttenuation(posX, posY) * 0.7);
                }
                const cp = closestPerpendicular(poly, { x: b.x, y: b.y });
                const perpLen = Math.hypot(cp.perp.x, cp.perp.y) || 1;
                const px = (cp.perp.x / perpLen) * cp.d;
                const py = (cp.perp.y / perpLen) * cp.d;
                b.x = posX;
                b.y = posY;
                b.vx = (b.vx - px) * GRENADE_SURFACECOEF;
                b.vy = (b.vy - py) * GRENADE_SURFACECOEF;
                if (b.style === 'flame' && b.timeout > 16) {
                  b.timeout = 16;
                }
                bounced = true;
                hitPolyThisPass = true;
                break;
              }
            }
            if (hitPolyThisPass) break;
          }
        }

        if (bounced) b.bounces++;
        b.timeout--;
        if (b.timeout <= 0) {
          if (b.style === 'fragnade') {
            const fragDef = getWeaponDef('fragnade', this.config.realistic);
            detonatedIds.add(b.id);
            this.explode(b.x, b.y, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, 'fragnade', false, detonatedIds, undefined, undefined, b.vx, b.vy);
          }
          continue;
        }
        aliveBullets.push(b);
        continue;
      }

      if (mapHit) {
        if (b.style === 'clusternade') {
          // Exact Bullets.pas:1385, 2166, 2333-2341: split into 5 clusters on map collision, no self-explosion
          const fragDef = getWeaponDef('fragnade', this.config.realistic);
          const sx = b.x - b.vx;
          const sy = b.y - b.vy;
          const clusterDistRatio = dist(this.camera.x, this.camera.y, b.x, b.y) / SOUND_MAXDIST;
          sound.playExplosion(this.getAttenuation(b.x, b.y), 'clustergrenade');
          if (clusterDistRatio > 0.5) {
            sound.playDistExplosion('clustergrenade', clusterDistRatio);
          }
          for (let c = 0; c < 5; c++) {
            const rvX = -b.vx * 0.75;
            const rvY = -b.vy * 0.75;
            spawnedBullets.push({
              id: this.nextId++,
              ownerId: b.ownerId,
              ownerTeam: b.ownerTeam,
              weaponId: 'cluster',
              style: 'cluster',
              x: sx,
              y: sy,
              px: sx,
              py: sy,
              startX: sx,
              startY: sy,
              hitSpotX: sx,
              hitSpotY: sy,
              degradeCount: 0,
              vx: -rvX - 2.5 + Math.floor(Math.random() * 50) / 10,
              vy: rvY - 2.5 + Math.floor(Math.random() * 25) / 10,
              hitMultiply: fragDef.hitMultiply / 2,
              modHead: 1, modChest: 1, modLegs: 1,
              push: 0,
              bink: 0,
              baseSpeed: 5,
              drag: GRENADE_SURFACECOEF,
              timeout: BULLET_TIMEOUT,
              maxTimeout: BULLET_TIMEOUT,
              bounces: 0,
              trail: [],
            });
          }
          continue;
        }

        if (b.style === 'cluster') {
          // Exact Bullets.pas:1390, 2171: cluster explodes immediately on map collision
          detonatedIds.add(b.id);
          this.explode(mapHit.x, mapHit.y, CLUSTERGRENADE_EXPLOSION_RADIUS, b.hitMultiply, b.ownerId, 'cluster', true, detonatedIds);
          continue;
        }

        if (b.style === 'thrownknife') {
          // Exact Bullets.pas:1395-1407: create pickupable OBJECT_COMBAT_KNIFE at Pos - Velocity
          const ownerPl = this.players.find((pl) => pl.id === b.ownerId);
          const kx = mapHit.x - b.vx;
          const ky = mapHit.y - b.vy;
          const knifeSk = createRifleSkeleton(
            kx,
            ky,
            'knife',
            ownerPl?.vx ?? 0,
            ownerPl?.vy ?? 0,
            Math.cos(ownerPl?.aimAngle ?? 0),
            Math.sin(ownerPl?.aimAngle ?? 0),
            !ownerPl || !ownerPl.alive
          );
          const kp1 = knifeSk.pos[1];
          const kp2 = knifeSk.pos[2];
          this.droppedWeapons.push({
            id: this.nextId++,
            weaponId: 'knife',
            ammo: 1,
            x: (kp1.x + kp2.x) * 0.5,
            y: (kp1.y + kp2.y) * 0.5,
            vx: kp1.x - knifeSk.oldPos[1].x,
            vy: kp1.y - knifeSk.oldPos[1].y,
            rot: Math.atan2(kp2.y - kp1.y, kp2.x - kp1.x),
            life: GUNRESISTTIME,
            interest: DEFAULT_INTEREST_TIME,
            staticType: false,
            collideCount: 0,
            collideWithBullets: Boolean(this.config.gunsCollide),
            facing: ownerPl?.facing ?? 1,
            skeleton: knifeSk,
          });
          if (b.timeout < BULLET_TIMEOUT - 5) {
            sound.playRicochet(this.getAttenuation(mapHit.x, mapHit.y));
          }
          // Exact Bullets.pas:1405 -> Hit(HIT_TYPE_WALL) sparks
          let sbx = b.vx * -0.06;
          let sby = b.vy * -0.06 - 1.0;
          sbx *= 0.6 + Math.floor(Math.random() * 8) / 10;
          sby *= 0.8 + Math.floor(Math.random() * 4) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 60, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          sbx *= 0.8 + Math.floor(Math.random() * 4) / 10;
          sby *= 0.6 + Math.floor(Math.random() * 8) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 65, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          const sc1 = 0.4 + Math.floor(Math.random() * 4) / 10;
          sbx *= sc1;
          sby *= sc1;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 60, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 1, sparkKind: 'smoke',
          });
          sbx *= 0.5 + Math.floor(Math.random() * 4) / 10;
          sby *= 0.7 + Math.floor(Math.random() * 8) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 50, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          if ((this.config.maxParticles ?? 557) > MAX_SPARKS - 5) {
            this.particles.push({
              x: mapHit.x, y: mapHit.y, vx: 0, vy: 0, size: 2, color: '#ffffff', alpha: 1,
              life: 0, maxLife: 22, gravity: 0, drag: 1,
              kind: 'smoke', sparkStyle: 56, sparkKind: 'minismoke',
            });
          }
          continue;
        }

        if (b.style === 'arrow') {
          // Exact Bullets.pas:1268-1279: stick arrow in wall and cap lifetime at ARROW_RESIST (280)
          b.x = mapHit.x + mapHit.nx * 2;
          b.y = mapHit.y + mapHit.ny * 2;
          b.stuck = true;
          if (b.timeout > ARROW_RESIST) b.timeout = ARROW_RESIST;
          b.timeout--;
          if (b.timeout > 0) aliveBullets.push(b);
          continue;
        }

        // Exact Bullets.pas:1185-1267 & 1306-1384: HitSpot distance > 50 ricochet + look-ahead Vel/6 inside check
        const hsX = b.hitSpotX ?? b.startX;
        const hsY = b.hitSpotY ?? b.startY;
        const hitDist = dist(mapHit.x, mapHit.y, hsX, hsY);
        const speedLen = Math.hypot(b.vx, b.vy);
        if (
          (b.style === 'plain' || b.style === 'shotgun' || b.style === 'm2' || b.style === 'm79' || b.style === 'law' || b.style === 'flamearrow') &&
          hitDist > 50.0 &&
          speedLen > 0.01
        ) {
          const rvx = b.vx * (25 / 35) + mapHit.nx * speedLen * (10 / 35);
          const rvy = b.vy * (25 / 35) + mapHit.ny * speedLen * (10 / 35);
          const rLen = Math.hypot(rvx, rvy) || 1;
          const lookX = mapHit.x + (rvx / rLen) * (speedLen / 6);
          const lookY = mapHit.y + (rvy / rLen) * (speedLen / 6);
          const solidAhead = isPointSolid(lookX, lookY, this.map.polys, true, b.ownerTeam);
          if (!solidAhead) {
            if (b.timeout < BULLET_TIMEOUT - 5) {
              sound.playRicochetSpark(this.getAttenuation(mapHit.x, mapHit.y));
            }
            for (let s = 0; s < 5; s++) {
              const span = s < 2 ? 40 : 60;
              const off = s < 2 ? 2.0 : 3.0;
              this.particles.push({
                x: mapHit.x,
                y: mapHit.y,
                vx: -off + Math.floor(Math.random() * span) / 10,
                vy: -off + Math.floor(Math.random() * span) / 10,
                size: 2,
                color: '#fffe35',
                alpha: 1,
                life: 0,
                maxLife: 35,
                gravity: GRAVITY * SPARK_GRAVITY_MULT,
                drag: SPARK_EDAMPING,
                kind: 'spark',
                sparkStyle: 26,
                sparkKind: 'odprysk',
              });
            }
            this.particles.push({
              x: mapHit.x,
              y: mapHit.y,
              vx: -3.0 + Math.floor(Math.random() * 60) / 10,
              vy: -3.0 + Math.floor(Math.random() * 60) / 10,
              size: 2,
              color: '#aaaaaa',
              alpha: 1,
              life: 0,
              maxLife: 35,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'spark',
              sparkStyle: 27,
              sparkKind: 'odprysk',
            });
            b.vx = rvx;
            b.vy = rvy;
            b.x = mapHit.x;
            b.y = mapHit.y;
            b.hitSpotX = mapHit.x;
            b.hitSpotY = mapHit.y;
            b.bounces++;
            b.timeout--;
            if (b.timeout <= 0) {
              if (b.style === 'm79' || b.style === 'flamearrow' || b.style === 'law') {
                const fragDef = getWeaponDef('fragnade', this.config.realistic);
                detonatedIds.add(b.id);
                this.explode(b.x, b.y, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, b.weaponId, false, detonatedIds, undefined, undefined, b.vx, b.vy, 'fragnade');
              } else if (b.style === 'm2') {
                const fragDef = getWeaponDef('fragnade', this.config.realistic);
                detonatedIds.add(b.id);
                this.explode(b.x, b.y, CLUSTERGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, 'm2', true, detonatedIds, undefined, undefined, b.vx, b.vy);
              }
              continue;
            }
            aliveBullets.push(b);
            continue;
          }
        }

        if (b.style === 'm79' || b.style === 'law' || b.style === 'flamearrow') {
          const m79Def = getWeaponDef('m79', this.config.realistic);
          detonatedIds.add(b.id);
          this.explode(mapHit.x, mapHit.y, M79GRENADE_EXPLOSION_RADIUS, m79Def.hitMultiply, b.ownerId, b.weaponId, false, detonatedIds, undefined, undefined, b.vx, b.vy);
          continue;
        }

        if (b.style !== 'knife' && b.style !== 'punch') {
          if (b.timeout < BULLET_TIMEOUT - 5) {
            sound.playRicochet(this.getAttenuation(mapHit.x, mapHit.y));
          }
          // Exact Bullets.pas:2202-2222 HIT_TYPE_WALL sparks
          let sbx = b.vx * -0.06;
          let sby = b.vy * -0.06 - 1.0;
          sbx *= 0.6 + Math.floor(Math.random() * 8) / 10;
          sby *= 0.8 + Math.floor(Math.random() * 4) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 60, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          sbx *= 0.8 + Math.floor(Math.random() * 4) / 10;
          sby *= 0.6 + Math.floor(Math.random() * 8) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 65, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          const sc1 = 0.4 + Math.floor(Math.random() * 4) / 10;
          sbx *= sc1;
          sby *= sc1;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 60, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 1, sparkKind: 'smoke',
          });
          sbx *= 0.5 + Math.floor(Math.random() * 4) / 10;
          sby *= 0.7 + Math.floor(Math.random() * 8) / 10;
          this.particles.push({
            x: mapHit.x, y: mapHit.y, vx: sbx, vy: sby, size: 2, color: '#ffffff', alpha: 1,
            life: 0, maxLife: 50, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
            kind: 'spark', sparkStyle: 3, sparkKind: 'odprysk',
          });
          if ((this.config.maxParticles ?? 557) > MAX_SPARKS - 5) {
            this.particles.push({
              x: mapHit.x, y: mapHit.y, vx: 0, vy: 0, size: 2, color: '#ffffff', alpha: 1,
              life: 0, maxLife: 22, gravity: 0, drag: 1,
              kind: 'smoke', sparkStyle: 56, sparkKind: 'minismoke',
            });
          }
        }
        continue;
      }

      const bBound = this.map.bulletBound ?? (this.map.sectorBound ? this.map.sectorBound + 40 : 0);
      if (bBound > 0) {
        if (Math.abs(b.x) > bBound || Math.abs(b.y) > bBound) {
          continue;
        }
      } else {
        const ox = this.map.minX ?? 0;
        const oy = this.map.minY ?? 0;
        if (b.x < ox - 100 || b.x > ox + this.map.width + 100 || b.y > oy + this.map.height + 200 || b.y < oy - 300) {
          continue;
        }
      }

      // Exact Bullets.pas:652-707: decrement TimeOut AFTER collision checks, then handle timeout & distance degradation
      b.timeout--;
      if (b.timeout <= 0) {
        if (b.style === 'm79' || b.style === 'flamearrow' || b.style === 'law') {
          const fragDef = getWeaponDef('fragnade', this.config.realistic);
          detonatedIds.add(b.id);
          this.explode(b.x, b.y, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, b.ownerId, b.weaponId, false, detonatedIds, undefined, undefined, b.vx, b.vy, 'fragnade');
        } else if (b.style === 'cluster' || b.style === 'm2') {
          const fragDef = getWeaponDef('fragnade', this.config.realistic);
          detonatedIds.add(b.id);
          this.explode(
            b.x,
            b.y,
            CLUSTERGRENADE_EXPLOSION_RADIUS,
            b.style === 'm2' ? fragDef.hitMultiply : b.hitMultiply,
            b.ownerId,
            b.style === 'm2' ? 'm2' : 'cluster',
            true,
            detonatedIds,
            undefined,
            undefined,
            b.vx,
            b.vy
          );
        }
        // Bullets.pas:661 - clusternade calls Kill on timeout without splitting
        continue;
      }

      if (
        b.timeout % 6 === 0 &&
        b.weaponId !== 'barrett' &&
        b.weaponId !== 'm79' &&
        b.weaponId !== 'knife' &&
        b.weaponId !== 'law'
      ) {
        const dStart = dist(b.startX, b.startY, b.x, b.y);
        if (b.degradeCount === 0 && dStart > 500) {
          b.hitMultiply *= 0.5;
          b.degradeCount++;
        } else if (b.degradeCount === 1 && dStart > 900) {
          b.hitMultiply *= 0.5;
          b.degradeCount++;
        }
      }

      aliveBullets.push(b);
    }

    this.bullets = aliveBullets.filter((bl) => !detonatedIds.has(bl.id)).concat(spawnedBullets);
  }

  private explode(
    x: number,
    y: number,
    radius: number,
    hitMultiply: number,
    ownerId: number,
    weaponId: WeaponId,
    isCluster: boolean,
    detonatedIds: Set<number> = new Set<number>(),
    spriteHitId?: number,
    hitPartId?: number,
    bvX = 0,
    bvY = 0,
    explKindOverride?: 'fragnade' | 'm79' | 'cluster' | 'm2'
  ): void {
    const explKind =
      explKindOverride ??
      (weaponId === 'm79' || weaponId === 'law' || weaponId === 'bow2'
        ? 'm79'
        : weaponId === 'm2'
          ? 'm2'
          : isCluster || weaponId === 'cluster'
            ? 'cluster'
            : 'fragnade');
    const explDistRatio = dist(this.camera.x, this.camera.y, x, y) / SOUND_MAXDIST;
    sound.playExplosion(this.getAttenuation(x, y), explKind);
    if (explDistRatio > 0.5 && explKind !== 'm2') {
      sound.playDistExplosion(explKind, explDistRatio);
    }
    // Exact Bullets.pas:2650-2656 ear-ringing trigger
    const meForHum = this.getMyPlayer();
    if (
      Boolean(this.config.explosionEffect) &&
      this.phase === 'playing' &&
      meForHum &&
      meForHum.health > -50 &&
      dist(x, y, meForHum.x, meForHum.y) < GRENADEEFFECT_DIST
    ) {
      this.grenadeEffectTimer = 320;
      sound.setGrenadeEffectTimer(320);
      sound.playHum();
    }

    // Exact Sparks.pas:154-166 explosion wobble impulse
    if (this.phase === 'playing' && dist(this.camera.x, this.camera.y, x, y) < 600) {
      const wobble = Math.max(1, Math.floor(radius / 12));
      this.camera.x += -wobble + Math.floor(Math.random() * (2 * wobble + 1));
      this.camera.y += -wobble + Math.floor(Math.random() * (2 * wobble));
    }

    // Exact Bullets.pas:2280-2363 & 2659-2745 explosion flashes, smoke, and debris sparks
    const maxParticles = this.config.maxParticles ?? 557;
    const highSparks = maxParticles > MAX_SPARKS - 10;
    if ((explKind === 'm79' || explKind === 'fragnade') && highSparks) {
      this.particles.push({
        x, y, vx: 0, vy: 0, size: 30, color: '#ffffff', alpha: 1,
        life: 0, maxLife: explKind === 'm79' ? 255 : 190, gravity: 0, drag: 1, kind: 'smoke',
        sparkStyle: 60, sparkKind: 'bigsmoke',
      });
      this.particles.push({
        x, y, vx: 0, vy: 0, size: 20, color: '#ffffff', alpha: 1,
        life: 0, maxLife: 50, gravity: 0, drag: 1, kind: 'smoke',
        sparkStyle: 54, sparkKind: 'minismoke',
      });
    }

    const flashStyle =
      explKind === 'm79'
        ? 12
        : explKind === 'cluster'
          ? 28
          : explKind === 'm2'
            ? 29
            : 17;
    const flashScale = flashStyle === 12 ? 0.75 : flashStyle === 28 || flashStyle === 29 ? 0.5 : 1;
    const flashLife = flashStyle === 29 ? 55 : 48; // EXPLOSION_ANIMS * 3 = 48
    this.particles.push({
      x, y, vx: 0, vy: 0, size: 35.5 * flashScale, color: '#fff3cc', alpha: 1,
      life: 0, maxLife: flashLife, gravity: 0, drag: 1, kind: 'flash',
      sparkStyle: flashStyle,
      scale: flashScale,
    });

    if (highSparks) {
      const isFrag = explKind === 'fragnade';
      let ax = x - bvX;
      let ay = y - bvY;
      const odlamekKinds = ['odlamek1', 'odlamek2', 'odlamek3', 'odlamek4'] as const;

      // dirt fly (Bullets.pas:2660-2678)
      const n1 = isFrag ? 6 : 7;
      const s1 = isFrag ? -0.2 : -0.15;
      for (let i = 0; i < n1; i++) {
        const vx = -(bvX * s1) - 3.5 + Math.floor(Math.random() * 70) / 10;
        const vy = bvY * s1 - 3.5 + Math.floor(Math.random() * 65) / 10;
        for (let k = 0; k < 4; k++) {
          if (Math.floor(Math.random() * 4) === 0) {
            this.particles.push({
              x: ax, y: ay, vx, vy, size: 3, color: '#ffffff', alpha: 1,
              life: 0, maxLife: 180 + Math.floor(Math.random() * 50),
              gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
              kind: 'spark', sparkStyle: 40 + k, sparkKind: odlamekKinds[k],
            });
          }
        }
      }

      // smaller dirt fly (Bullets.pas:2681-2701)
      const n2 = isFrag ? 7 : 5;
      const rnd2 = isFrag ? 4 : 3;
      for (let i = 0; i < n2; i++) {
        const vx = -(bvX * s1) - 3.5 + Math.floor(Math.random() * 70) / 10;
        const vy = bvY * s1 - 3.5 + Math.floor(Math.random() * 65) / 10;
        for (let k = 0; k < 4; k++) {
          if (Math.floor(Math.random() * rnd2) === 0) {
            this.particles.push({
              x: ax, y: ay, vx, vy, size: 2.1, color: '#ffffff', alpha: 1,
              life: 0, maxLife: 120,
              gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
              kind: 'spark', sparkStyle: 44 + k, sparkKind: odlamekKinds[k], scale: 0.7,
            });
          }
        }
      }

      // iskry fly (Bullets.pas:2704-2723)
      const n3 = isFrag ? 3 : 4;
      const rnd3 = isFrag ? 23 : 22;
      for (let i = 0; i < n3; i++) {
        const vx = -(bvX * -0.3) - 3.5 + Math.floor(Math.random() * 70) / 10;
        const vy = bvY * -0.3 - 3.5 + Math.floor(Math.random() * 65) / 10;
        for (let k = 0; k < 3; k++) {
          if (Math.floor(Math.random() * rnd3) === 0) {
            this.particles.push({
              x: ax, y: ay, vx, vy, size: 2.5, color: '#ffffff', alpha: 1,
              life: 0, maxLife: 120,
              gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
              kind: 'spark', sparkStyle: 2, sparkKind: 'lilfire',
            });
          }
        }
      }

      // plomyki (Bullets.pas:2726-2745)
      const n4 = isFrag ? 3 : 4;
      const j4 = isFrag ? 25 : 20;
      const rnd4 = isFrag ? 50 : 40;
      const s4 = isFrag ? -0.05 : -0.1;
      for (let i = 0; i < n4; i++) {
        ax = ax - j4 + Math.floor(Math.random() * rnd4);
        ay = ay - j4 + Math.floor(Math.random() * rnd4);
        const vx = -(bvX * s4) - 3.5 + Math.floor(Math.random() * 70) / 10;
        const vy = bvY * s4 - 3.5 + Math.floor(Math.random() * 65) / 10;
        this.particles.push({
          x: ax, y: ay, vx, vy, size: 3.5, color: '#ffffff', alpha: 1,
          life: 0, maxLife: 35,
          gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING,
          kind: 'spark', sparkStyle: 64, sparkKind: 'plomyk',
        });
      }
    }

    // Exact OpenSoldat ExplosionHit formula (Bullets.pas:2472-2556)
    const owner = this.players.find((pl) => pl.id === ownerId);
    const explDef = getWeaponDef(isCluster || explKind === 'fragnade' ? 'fragnade' : 'm79', this.config.realistic);
    const srcDef = getWeaponDef(weaponId, this.config.realistic);
    const noCol = srcDef.noCollision ?? 0;
    for (const p of this.players) {
      if (!p.alive) continue;
      const sameTeam = owner && owner.team !== 0 && p.team === owner.team;
      if ((noCol & WEAPON_NOCOLLISION_EXP_ENEMY) !== 0 && (!owner || !sameTeam)) continue;
      if ((noCol & WEAPON_NOCOLLISION_EXP_TEAM) !== 0 && sameTeam && p.id !== ownerId) continue;
      if ((noCol & WEAPON_NOCOLLISION_EXP_SELF) !== 0 && p.id === ownerId) continue;

      // Exact Bullets.pas:2432,2492-2525: use direct hitPartId when provided, else closest body part in [12, 11, 10, 6, 5, 4, 3]
      const bodyParts = this.getBodyParts(p);
      let closestPart: { id: number; x: number; y: number } | undefined;
      let minDistSq = Infinity;
      if (spriteHitId !== undefined && p.id === spriteHitId && hitPartId && hitPartId !== 0) {
        closestPart = bodyParts.find((part) => part.id === hitPartId);
      }
      if (!closestPart) {
        closestPart = bodyParts[0];
        for (const part of bodyParts) {
          const dxp = x - part.x;
          const dyp = y - part.y;
          const dSq = dxp * dxp + dyp * dyp;
          if (dSq < minDistSq) {
            minDistSq = dSq;
            closestPart = part;
          }
        }
      } else {
        const dxp = x - closestPart.x;
        const dyp = y - closestPart.y;
        minDistSq = dxp * dxp + dyp * dyp;
      }
      const d = Math.sqrt(minDistSq);
      if (d < radius) {
        sound.playExplosionErg(this.getAttenuation(p.x, p.y));
        const dx = x - closestPart.x;
        const dy = y - closestPart.y;
        const ix = dx * (1 / (d + 1)) * EXPLOSION_IMPACT_MULTIPLY;
        const iy = dy * (1 / (d + 1)) * EXPLOSION_IMPACT_MULTIPLY * (isCluster ? 1.0 : 2.0);
        p.vx -= ix;
        p.vy -= iy;
        if (p.invulnTimer <= 0) {
          const zone: 'head' | 'chest' | 'legs' = closestPart.id <= 4 ? 'legs' : closestPart.id <= 11 ? 'chest' : 'head';
          const zoneMod = zone === 'head' ? explDef.modHead : zone === 'chest' ? explDef.modChest : explDef.modLegs;
          // Exact Bullets.pas:2540, 2549: cluster uses Guns[CLUSTER].HitMultiply with HitboxModifier * 0.5
          const hitboxMod = zoneMod * (isCluster ? 0.5 : 1.0);
          const baseHitMult = isCluster ? explDef.hitMultiply : hitMultiply;
          const dmg = (1 / (d + 1)) * baseHitMult * hitboxMod;
          // Exact Bullets.pas:2549-2550: never force brutal death by distance alone; passes Where=1 ('legs') so explosions never knock off helmets
          this.applyDamage(p, dmg, ownerId, weaponId, 'legs', closestPart.x, closestPart.y, false, ix, iy);
        }
        // Exact Bullets.pas:2553-2556: CanHitSpray -> HitSpray executes regardless of CeaseFireCounter
        if (p.id === ownerId || this.config.friendlyFire || !owner || !sameTeam) {
          const vSlot = this.getActiveSlot(p);
          const vDef = getWeaponDef(vSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : vSlot.id, this.config.realistic);
          if (vDef.bink > 0) {
            p.binkAccum = calculateBink(p.binkAccum, vDef.bink);
          }
        }
      }
    }

    // Exact Bullets.pas:2560-2593: explosion impulse + HealthHit on DeadMeat ragdolls (joints 1..16)
    const radiusSq = radius * radius;
    for (const r of this.ragdolls) {
      if (!r.skeleton) continue;
      let partHit = false;
      let s2 = 0;
      for (let j = 1; j <= 16; j++) {
        if (!r.skeleton.active[j]) continue;
        const ax = x - r.skeleton.pos[j].x;
        const ay = y - r.skeleton.pos[j].y;
        const sSq = ax * ax + ay * ay;
        if (sSq < radiusSq) {
          const s = Math.sqrt(sSq);
          const scale = (1 / (s + 1)) * EXPLOSION_DEADIMPACT_MULTIPLY;
          r.skeleton.oldPos[j].x += ax * scale;
          r.skeleton.oldPos[j].y += ay * scale;
          partHit = true;
          s2 = s;
        }
      }
      if (partHit) {
        const effDist = explKind === 'm79' ? Math.max(s2, 20.0000001) : s2;
        const hitMod = isCluster ? 0.5 : 1.0;
        const baseDeadDmg = (1 / (effDist + 1)) * (isCluster ? explDef.hitMultiply : hitMultiply) * hitMod;
        const deadDmg = owner?.bonus === 'berserker' ? 4 * baseDeadDmg : baseDeadDmg;
        r.health = Math.max(BRUTAL_DEATH_HEALTH, (r.health ?? 0) - deadDmg);
        if (weaponId === 'fragnade' && Math.floor(Math.random() * 12) === 0) {
          r.onFire = 4;
        } else if (weaponId === 'm79' && Math.floor(Math.random() * 8) === 0) {
          r.onFire = 2;
        } else if (weaponId === 'bow2' && Math.floor(Math.random() * 4) === 0) {
          r.onFire = 1;
        } else if (weaponId === 'cluster' && Math.floor(Math.random() * 3) === 0) {
          r.onFire = 3;
        }
        if (r.health <= BRUTAL_DEATH_HEALTH || owner?.bonus === 'berserker') {
          r.brutal = true;
          r.headLost = true;
          for (const idx of [2, 4, 20, 21, 23]) {
            if (r.skeleton.constraints[idx]) r.skeleton.constraints[idx].active = false;
          }
        }
      }
    }

    // Exact Bullets.pas:2597-2616 & Things.pas:219-220: explosion impulse on CollideWithBullets things (skips INF Alpha flag)
    for (const flag of this.flags) {
      if (flag.carrierId !== null || !flag.skeleton) continue;
      if (this.config.mode === 'inf' && flag.team === 1) continue;
      for (let j = 1; j <= 4; j++) {
        if (!flag.skeleton.active[j]) continue;
        const ax = x - flag.skeleton.pos[j].x;
        const ay = y - flag.skeleton.pos[j].y;
        const sSq = ax * ax + ay * ay;
        if (sSq < radiusSq) {
          const s = Math.sqrt(sSq);
          const scale = 0.5 * (1 / (s + 1)) * EXPLOSION_IMPACT_MULTIPLY;
          flag.skeleton.oldPos[j].x += ax * scale;
          flag.skeleton.oldPos[j].y += ay * scale;
          flag.staticType = false;
        }
      }
    }
    for (const dw of this.droppedWeapons) {
      if (!dw.collideWithBullets || !dw.skeleton) continue;
      for (let j = 1; j <= 4; j++) {
        if (!dw.skeleton.active[j]) continue;
        const ax = x - dw.skeleton.pos[j].x;
        const ay = y - dw.skeleton.pos[j].y;
        const sSq = ax * ax + ay * ay;
        if (sSq < radiusSq) {
          const s = Math.sqrt(sSq);
          const scale = 0.5 * (1 / (s + 1)) * EXPLOSION_IMPACT_MULTIPLY;
          dw.skeleton.oldPos[j].x += ax * scale;
          dw.skeleton.oldPos[j].y += ay * scale;
          dw.staticType = false;
        }
      }
    }

    if (this.config.kitsCollide) {
      for (const pk of this.pickups) {
        if (!pk.active || !pk.skeleton || pk.kind === 'bow') continue;
        for (let j = 1; j < pk.skeleton.pos.length && j <= 4; j++) {
          if (!pk.skeleton.active[j]) continue;
          const ax = x - pk.skeleton.pos[j].x;
          const ay = y - pk.skeleton.pos[j].y;
          const sSq = ax * ax + ay * ay;
          if (sSq < radiusSq) {
            const s = Math.sqrt(sSq);
            const scale = 0.5 * (1 / (s + 1)) * EXPLOSION_IMPACT_MULTIPLY;
            pk.skeleton.oldPos[j].x += ax * scale;
            pk.skeleton.oldPos[j].y += ay * scale;
            pk.staticType = false;
          }
        }
      }
    }

    // Exact OpenSoldat chain explosions (Bullets.pas:2618-2642: only fragnade/explode chain-detonate)
    if (!isCluster) {
      const chainQueue: Bullet[] = [];
      for (const other of this.bullets) {
        if (detonatedIds.has(other.id)) continue;
        if (other.style !== 'fragnade' && other.style !== 'm79' && other.style !== 'law') continue;
        if (dist(x, y, other.x, other.y) < AFTER_EXPLOSION_RADIUS) {
          detonatedIds.add(other.id);
          chainQueue.push(other);
        }
      }
      for (const other of chainQueue) {
        if (other.style === 'fragnade') {
          const fragDef = getWeaponDef('fragnade', this.config.realistic);
          this.explode(other.x, other.y, FRAGGRENADE_EXPLOSION_RADIUS, fragDef.hitMultiply, other.ownerId, 'fragnade', false, detonatedIds);
        } else {
          const m79Def = getWeaponDef('m79', this.config.realistic);
          this.explode(other.x, other.y, M79GRENADE_EXPLOSION_RADIUS, m79Def.hitMultiply, other.ownerId, other.weaponId, false, detonatedIds);
        }
      }
    }
  }

  private applyDamage(
    victim: Player,
    rawAmount: number,
    attackerId: number,
    weaponId: WeaponId,
    zone: 'head' | 'chest' | 'legs',
    hx: number,
    hy: number,
    brutal: boolean,
    impactX = 0,
    impactY = 0
  ): void {
    if (!victim.alive) return;
    // Exact Sprites.pas:3323 - BONUS_FLAMEGOD grants damage immunity
    if (victim.bonus === 'flamegod') return;
    // Exact Sprites.pas:3327-3335 - in Rambo mode, non-Rambo players cannot hurt each other while someone holds the bow
    if (this.config.mode === 'rambo' && victim.id !== attackerId) {
      if (this.players.some((pl) => pl.alive && pl.id !== attackerId && pl.id !== victim.id && pl.holdingBow)) {
        return;
      }
    }

    const attacker = this.players.find((p) => p.id === attackerId);
    // Exact Sprites.pas:3314-3316: Friendly Fire check
    if (
      !this.config.friendlyFire &&
      attacker &&
      attacker.team !== 0 &&
      victim.team !== 0 &&
      attacker.team === victim.team &&
      attacker.id !== victim.id
    ) {
      return;
    }
    if (victim.isBot && attacker && attacker.id !== victim.id) {
      victim.bot.pissedOff = attacker.id;
    }
    let dmg = rawAmount;
    const isMeVictim = victim.id === this.myPlayerId;
    const isMeAttacker = attackerId === this.myPlayerId;

    // Exact Sprites.pas:3339-3351 Vest & Berserker order
    let hitVest = false;
    if (victim.vest > 0) {
      hitVest = true;
      const vestLoss = Math.round(0.33 * rawAmount);
      victim.vest -= vestLoss;
      dmg = Math.round(0.25 * rawAmount);
    }

    // Exact Sprites.pas:3346-3350 (authoritative SERVER rules): Berserker 4x applies to all hits including self-damage
    if (attacker?.bonus === 'berserker') {
      dmg = 4 * rawAmount;
    }

    victim.health -= dmg;

    // Exact Sprites.pas:3388-3396: helmet fall off skipped while holding BOW / BOW2 or HeadCap = 0
    if (zone === 'head' && victim.helmetOn && victim.headStyle !== 'none' && !victim.holdingBow && victim.health < HELMET_FALL_HEALTH) {
      victim.helmetOn = false;
      sound.playHeadchop(this.getAttenuation(victim.x, victim.y));
      this.particles.push({
        x: victim.skeleton?.pos[12]?.x ?? victim.x,
        y: victim.skeleton?.pos[12]?.y ?? (victim.y - 32),
        vx: victim.vx,
        vy: victim.vy,
        size: 7,
        color:
          this.config.teamColors !== false && victim.team === 1
            ? TEAM_SHIRT_ALPHA
            : this.config.teamColors !== false && victim.team === 2
              ? TEAM_SHIRT_BRAVO
              : this.config.teamColors !== false && victim.team === 3
                ? TEAM_SHIRT_CHARLIE
                : this.config.teamColors !== false && victim.team === 4
                  ? TEAM_SHIRT_DELTA
                  : victim.shirtColor,
        alpha: 1, life: 0, maxLife: 198, gravity: GRAVITY * SPARK_GRAVITY_MULT, drag: SPARK_EDAMPING, kind: 'debris',
        sparkStyle: 6,
        sparkKind: victim.headStyle === 'hat' ? 'hat' : 'helmet',
        rot: 0, vrot: (Math.random() - 0.5) * 0.3,
      });
    }

    if (isMeAttacker && victim.id !== attackerId) {
      sound.playHit(hitVest, 1);
    } else if (isMeVictim) {
      sound.playHit(hitVest, 0.9);
    }

    // Exact Sprites.pas:3400-3412: clamp health and apply death thresholds (HEADCHOP <= -90, BRUTAL <= -400)
    if (victim.health < BRUTAL_DEATH_HEALTH - 1) victim.health = BRUTAL_DEATH_HEALTH;
    if (victim.health > victim.maxHealth) victim.health = victim.maxHealth;

    if (victim.health < 1) {
      const isBrutal = brutal || victim.health <= BRUTAL_DEATH_HEALTH;
      const isHeadchop =
        !isBrutal &&
        ((victim.health <= HEADCHOP_DEATH_HEALTH && victim.health > BRUTAL_DEATH_HEALTH) ||
          (weaponId === 'ruger' && zone === 'head'));
      this.handleKill(victim, attackerId, weaponId, isHeadchop || zone === 'head', isBrutal, zone, isHeadchop, impactX, impactY);
    }

    if (
      this.config.botsChat !== false &&
      victim.isBot &&
      victim.health < HURT_HEALTH &&
      (victim.bot.chatFreq ?? 0) > 0 &&
      victim.bot.chatLowHealth &&
      Math.floor(Math.random() * (10 * victim.bot.chatFreq!)) === 0
    ) {
      this.pushChat(victim.name, victim.team, victim.bot.chatLowHealth, false);
    }
  }

  private handleKill(
    victim: Player,
    attackerId: number,
    weaponId: WeaponId,
    headshot: boolean,
    brutal: boolean,
    zone?: 'head' | 'chest' | 'legs',
    isHeadchop = false,
    impactX = 0,
    impactY = 0
  ): void {
    victim.alive = false;
    victim.deadTime = 0;
    victim.deaths++;
    const isTeamMode =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';
    const minWave =
      this.config.respawnMinWaveSec !== undefined
        ? Math.max(0, Math.round(this.config.respawnMinWaveSec * TICK_RATE))
        : DEFAULT_RESPAWN_MINWAVE;
    victim.respawnTimer = this.config.survival
      ? SURVIVAL_RESPAWNTIME
      : isTeamMode
        ? this.waveRespawnCounter + minWave
        : (this.config.respawnTimeSec !== undefined
            ? Math.max(0, this.config.respawnTimeSec) * TICK_RATE
            : DEFAULT_RESPAWN_TIME);

    if (victim.mountedGunId !== null) {
      const gun = this.stationaryGuns.find((g) => g.id === victim.mountedGunId);
      if (gun) gun.operatorId = null;
      victim.mountedGunId = null;
    }

    if (victim.carryingFlag !== 0 || victim.carryingYellowFlag) {
      const targetTeam = victim.carryingYellowFlag ? 0 : victim.carryingFlag;
      const flag = this.flags.find((f) => f.team === targetTeam && f.carrierId === victim.id);
      if (flag) {
        // Exact Sprites.pas:2235-2241: release HoldingSprite with zero position jump or upward pop
        flag.carrierId = null;
        flag.staticType = false;
        flag.dropTimer = FLAG_TIMEOUT;
        flag.interest = FLAG_INTEREST_TIME;
        if (flag.skeleton) {
          flag.x = flag.skeleton.pos[1].x;
          flag.y = flag.skeleton.pos[1].y;
          flag.vy = flag.skeleton.pos[1].y - flag.skeleton.oldPos[1].y;
        }
        const me = this.getMyPlayer();
        if ((flag.team === 1 || flag.team === 2) && me && victim.team === me.team) {
          sound.playInfiltPoint();
        }
      }
      victim.carryingFlag = 0;
      victim.carryingYellowFlag = false;
    }

    // Drop bow if in Rambo mode
    if (victim.holdingBow) {
      victim.holdingBow = false;
      this.pickups.push({
        id: this.nextId++,
        kind: 'bow',
        x: victim.x,
        y: victim.y - 18,
        spawnX: victim.x,
        spawnY: victim.y - 18,
        active: true,
        respawnTimer: 0,
        timeOut: FLAG_TIMEOUT,
        interest: BOW_INTEREST_TIME,
        staticType: false,
        collideCount: 0,
        skeleton: createRifleSkeleton(victim.x, victim.y - 18, 'bow', 0, 0, 1, 0, true),
        bgStatus: BACKGROUND_TRANSITION,
        bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
        bgTestResult: false,
        bobOffset: 0,
      });
    }

    // Exact Sprites.pas:1918, 2369-2407 & Things.pas:580: DropWeapon runs before DeadMeat:=True (deadMeat=false)
    const heldSlot = this.getActiveSlot(victim);
    const canDropHeld =
      !victim.holdingBow &&
      heldSlot.id !== 'noweapon' &&
      heldSlot.id !== 'flamer' &&
      (heldSlot.id !== 'knife' || victim.hasKnife);
    if (canDropHeld) {
      const dropOrigin = victim.skeleton?.pos[16] ?? { x: victim.x, y: victim.y - 18 };
      const dropSk = createRifleSkeleton(
        dropOrigin.x,
        dropOrigin.y,
        heldSlot.id,
        victim.vx,
        victim.vy,
        Math.cos(victim.aimAngle),
        Math.sin(victim.aimAngle),
        false
      );
      // Exact Sprites.pas:1925-1930: apply Impact force to dropped weapon particle 2
      dropSk.forces[2] = { x: impactX, y: impactY };
      const dp1 = dropSk.pos[1];
      const dp2 = dropSk.pos[2];
      this.droppedWeapons.push({
        id: this.nextId++,
        weaponId: heldSlot.id,
        ammo: Math.max(0, heldSlot.ammo),
        x: (dp1.x + dp2.x) * 0.5,
        y: (dp1.y + dp2.y) * 0.5,
        vx: dp1.x - dropSk.oldPos[1].x,
        vy: dp1.y - dropSk.oldPos[1].y,
        rot: Math.atan2(dp2.y - dp1.y, dp2.x - dp1.x),
        life: GUNRESISTTIME,
        interest: DEFAULT_INTEREST_TIME,
        staticType: false,
        collideCount: 0,
        collideWithBullets: Boolean(this.config.gunsCollide),
        facing: victim.facing,
        showClip: heldSlot.ammo > 0,
        skeleton: dropSk,
      });
    }

    // Exact OpenSoldat DeadMeat Verlet skeleton handoff (Sprites.pas:1975-2053)
    const attacker = this.players.find((p) => p.id === attackerId);
    const ragSk = cloneParticleSystem(
      victim.skeleton ?? createGostekSkeleton(victim.x, victim.y, victim.facing)
    );
    const isFullBrutal =
      brutal || victim.health <= BRUTAL_DEATH_HEALTH || attacker?.bonus === 'berserker';
    const headChopActive =
      isHeadchop ||
      (victim.health <= HEADCHOP_DEATH_HEALTH && victim.health > BRUTAL_DEATH_HEALTH);
    let headLost = false;
    if (isFullBrutal) {
      for (const idx of [2, 4, 20, 21, 23]) {
        if (ragSk.constraints[idx]) ragSk.constraints[idx].active = false;
      }
      headLost = true;
    } else if (headChopActive) {
      if (zone === 'head' || (zone === undefined && headshot)) {
        if (ragSk.constraints[20]) ragSk.constraints[20].active = false;
        headLost = true;
      } else if (zone === 'legs') {
        if (ragSk.constraints[2]) ragSk.constraints[2].active = false;
      }
    }

    const deathMode: 'normal' | 'headchop' | 'brutal' = brutal
      ? 'brutal'
      : headChopActive
        ? 'headchop'
        : 'normal';
    sound.playDeath(deathMode, {
      weaponId,
      zone,
      isMyKill: attacker?.id === this.myPlayerId,
      isBerserkerKill: attacker?.bonus === 'berserker',
      attenuation: this.getAttenuation(victim.x, victim.y),
    });
    if (weaponId === 'flamer') {
      sound.playBurn(this.getAttenuation(victim.x, victim.y));
    }

    const ragOnFire =
      weaponId === 'flamer'
        ? 1
        : weaponId === 'bow2'
          ? Math.floor(Math.random() * 4) === 0
            ? 1
            : 0
          : weaponId === 'fragnade'
            ? Math.floor(Math.random() * 12) === 0
              ? 4
              : 0
            : weaponId === 'm79'
              ? Math.floor(Math.random() * 8) === 0
                ? 2
                : 0
              : weaponId === 'cluster'
                ? Math.floor(Math.random() * 3) === 0
                  ? 3
                  : 0
                : 0;

    this.ragdolls.push({
      x: victim.x,
      y: victim.y - 18,
      vx: victim.vx,
      vy: victim.vy,
      rot: 0,
      vrot: 0,
      facing: victim.facing,
      shirtColor: victim.shirtColor,
      pantsColor: victim.pantsColor,
      skinColor: victim.skinColor,
      hairColor: victim.hairColor,
      hairStyle: victim.hairStyle,
      chainStyle: victim.chainStyle,
      headStyle: victim.headStyle,
      helmetOn: victim.helmetOn,
      team: victim.team,
      life: 0,
      maxLife: 60 * 10,
      onGround: false,
      brutal: isFullBrutal,
      headLost,
      health: victim.health,
      deadCollideCount: 0,
      onFire: ragOnFire,
      skeleton: ragSk,
    });

    // Exact Sprites.pas:1989-2007: Barrett / Ruger headshot radial blood burst
    if (
      zone === 'head' &&
      (weaponId === 'barrett' || weaponId === 'ruger') &&
      Math.floor(Math.random() * 100) > 50 &&
      ragSk.active[9]
    ) {
      const p9 = ragSk.pos[9];
      for (let i = 0; i <= 50; i++) {
        const ang = ((360 / 50) * i * Math.PI) / 180;
        const spd = 1 + Math.floor(Math.random() * 2);
        const st = i < 25 ? (Math.floor(Math.random() * 2) === 0 ? 4 : 5) : 5;
        this.particles.push({
          x: p9.x + Math.cos(ang) * 2,
          y: p9.y + Math.sin(ang) * 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: st === 5 ? 3 : 2,
          color: st === 5 ? '#cf1616' : '#850a0a',
          alpha: 1,
          life: 0,
          maxLife: 100 - Math.floor(Math.random() * 20),
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'blood',
          sparkStyle: st,
        });
      }
    }

    // Exact Sprites.pas:2065-2071: drop lit cigar on death
    if (victim.hasCigar === 10) {
      const p12 = ragSk.pos[12] ?? { x: victim.x, y: victim.y - 26 };
      this.particles.push({
        x: p12.x,
        y: p12.y,
        vx: impactX,
        vy: impactY,
        size: 2.4,
        color: '#7e5a3c',
        alpha: 1,
        life: 0,
        maxLife: 245,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'debris',
        sparkStyle: 34,
        sparkKind: 'cygaro',
        rot: 0,
        vrot: 0.07,
      });
      victim.hasCigar = 0;
    }

    const isSuicide = !attacker || attacker.id === victim.id;
    const weaponName = getWeaponKillName(weaponId, this.config.realistic);

    if (!isSuicide && attacker) {
      // Exact Sprites.pas:1705-1814: Rambo non-Rambo penalty, teamkill exclusion, and Pointmatch pre-increment multikill multipliers
      const isTeamMode =
        this.config.mode === 'tm' ||
        this.config.mode === 'ctf' ||
        this.config.mode === 'inf' ||
        this.config.mode === 'htf';
      const isTeamKill = isTeamMode && attacker.team !== 0 && attacker.team === victim.team;
      const countPoint =
        !isTeamKill &&
        (this.config.mode !== 'rambo' || weaponId === 'bow' || weaponId === 'bow2' || victim.holdingBow);
      if (countPoint) {
        let pts = 1;
        if (this.config.mode === 'pm') {
          if (attacker.carryingYellowFlag) pts *= 2;
          if (attacker.multikillTimer > 0) {
            if (attacker.multikillCount === 2) pts *= 2;
            else if (attacker.multikillCount === 3) pts *= 4;
            else if (attacker.multikillCount === 4) pts *= 8;
            else if (attacker.multikillCount === 5) pts *= 16;
            else if (attacker.multikillCount > 5) pts *= 32;
          }
        }
        const nextMultikill = attacker.multikillTimer > 0 ? attacker.multikillCount + 1 : 1;
        const prevKills = attacker.kills;
        attacker.kills += pts;
        attacker.multikillCount = nextMultikill;
        attacker.multikillTimer = MULTIKILL_INTERVAL;

        if (this.config.advanceMode) {
          const advanceReq = Math.max(1, this.config.advanceAmount ?? 2);
          if (
            prevKills < advanceReq &&
            attacker.kills >= advanceReq &&
            attacker.alive &&
            attacker.primary.id === 'noweapon' &&
            !attacker.holdingBow
          ) {
            const unlockedId = this.resolveAllowedWeapon(attacker.selectedPrimaryId, 'primary');
            attacker.primary = this.makeSlot(unlockedId);
            attacker.activeSlot = 'primary';
            if (attacker.id === this.myPlayerId) {
              sound.playWeaponSwitch();
              this.showBigMessage(
                `${getWeaponDef(unlockedId, this.config.realistic).name} unlocked!`,
                undefined,
                BONUS_MESSAGE_COLOR,
                KILLMESSAGEWAIT
              );
            }
          }
        }

        if (this.config.mode === 'tm') {
          if (attacker.team === 1) this.alphaScore++;
          else if (attacker.team === 2) this.bravoScore++;
          else if (attacker.team === 3) this.charlieScore++;
          else if (attacker.team === 4) this.deltaScore++;
        }

        if (attacker.id === this.myPlayerId) {
          this.showBigMessage(`You killed ${victim.name}`, undefined, KILL_MESSAGE_COLOR, KILLMESSAGEWAIT);
          // Exact NetworkClientSprite.pas:466-472: 2..17 use MULTIKILL_MESSAGE[n], >17 wraps to MULTIKILL_MESSAGE[9]
          if (attacker.multikillCount > 1 && attacker.multikillCount < 18) {
            this.showBigMessage(MULTIKILL_MESSAGES[attacker.multikillCount], undefined, KILL_MESSAGE_COLOR, KILLMESSAGEWAIT);
          } else if (attacker.multikillCount > 17) {
            this.showBigMessage(MULTIKILL_MESSAGES[9], undefined, KILL_MESSAGE_COLOR, KILLMESSAGEWAIT);
          }
        }
      } else if (this.config.mode === 'rambo' && this.players.some((pl) => pl.holdingBow)) {
        if (attacker.kills > 0) attacker.kills--;
      }
    }

    // Exact Sprites.pas:64,1625-1641 & Game.pas:298-308: sv_bullettime triggers 30 game ticks (90 60Hz ticks) when all other active sprites are within BULLETTIME_MINDISTANCE of Who
    if (this.config.bulletTime && this.phase === 'playing' && this.bulletTimeTimer === 0) {
      const btCenter = attacker ?? victim;
      let farPlayer = false;
      for (const pl of this.players) {
        if (pl.id !== btCenter.id && dist(pl.x, pl.y, btCenter.x, btCenter.y) > BULLETTIME_MINDISTANCE) {
          farPlayer = true;
          break;
        }
      }
      if (!farPlayer) {
        this.bulletTimeTimer = 90;
        this.bulletTimeSubTick = 0;
      }
    }

    if (
      this.config.botsChat !== false &&
      victim.isBot &&
      (victim.bot.chatFreq ?? 0) > 0 &&
      victim.bot.chatDead &&
      Math.floor(Math.random() * Math.max(1, Math.trunc(victim.bot.chatFreq! / 2))) === 0
    ) {
      this.pushChat(victim.name, victim.team, victim.bot.chatDead, false);
    }
    if (
      this.config.botsChat !== false &&
      !isSuicide &&
      attacker?.isBot &&
      (attacker.bot.chatFreq ?? 0) > 0 &&
      attacker.bot.chatKill &&
      Math.floor(Math.random() * Math.max(1, Math.trunc(attacker.bot.chatFreq! / 3))) === 0
    ) {
      this.pushChat(attacker.name, attacker.team, attacker.bot.chatKill, false);
    }

    if (victim.id === this.myPlayerId) {
      sound.playPlayerDeath();
      if (isSuicide || !attacker) {
        this.showBigMessage('You killed yourself', undefined, DIE_MESSAGE_COLOR, KILLMESSAGEWAIT);
      } else {
        this.showBigMessage(`Killed by ${attacker.name}`, undefined, DIE_MESSAGE_COLOR, KILLMESSAGEWAIT);
      }
    }

    this.killFeed.push({
      id: this.nextId++,
      killerName: isSuicide ? victim.name : attacker.name,
      killerTeam: isSuicide ? victim.team : attacker.team,
      victimName: victim.name,
      victimTeam: victim.team,
      weaponName: isSuicide ? 'Selfkill' : weaponName,
      weaponId: isSuicide ? undefined : weaponId,
      headshot,
      isPlayerInvolved: victim.id === this.myPlayerId || attackerId === this.myPlayerId,
      timestamp: performance.now(),
    });

    if (this.phase === 'playing') {
      if (this.config.survival && this.survivalResetTimer <= 0) {
        this.checkSurvivalRoundEnd();
      }
      this.checkWinCondition();
    }
    this.emitHud();
  }

  private checkWinCondition(): void {
    const limit = this.config.scoreLimit;
    if (limit <= 0) return;
    if (
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf'
    ) {
      if (this.alphaScore >= limit) {
        this.endMatch(1);
      } else if (this.bravoScore >= limit) {
        this.endMatch(2);
      } else if (this.config.mode === 'tm' && this.charlieScore >= limit) {
        this.endMatch(3);
      } else if (this.config.mode === 'tm' && this.deltaScore >= limit) {
        this.endMatch(4);
      }
    } else {
      for (const p of this.players) {
        if (p.kills >= limit) {
          this.endMatch(0, p);
          break;
        }
      }
    }
  }

  private endMatch(teamWinner: TeamId = 0, playerWinner?: Player): void {
    this.phase = 'ended';
    if (
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf'
    ) {
      let winner: TeamId = teamWinner;
      if (!winner) {
        const scores: { team: TeamId; score: number }[] =
          this.config.mode === 'tm'
            ? [
                { team: 1, score: this.alphaScore },
                { team: 2, score: this.bravoScore },
                { team: 3, score: this.charlieScore },
                { team: 4, score: this.deltaScore },
              ]
            : [
                { team: 1, score: this.alphaScore },
                { team: 2, score: this.bravoScore },
              ];
        scores.sort((a, b) => b.score - a.score);
        winner = scores[0].score === scores[1].score ? 0 : scores[0].team;
      }
      this.winnerTeam = winner;
      this.winnerText =
        winner === 1
          ? 'Alpha team wins'
          : winner === 2
            ? 'Bravo team wins'
            : winner === 3
              ? 'Charlie team wins'
              : winner === 4
                ? 'Delta team wins'
                : "It's a tie";
    } else {
      const sorted = [...this.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const top = playerWinner ?? sorted[0];
      this.winnerTeam = 0;
      this.winnerText = top ? `${top.name} wins` : "It's a tie";
    }
    this.emitHud();
  }

  private updatePickups(): void {
    const anyHoldingBow = this.players.some((pl) => pl.alive && pl.holdingBow);
    const expiredIds = new Set<number>();

    for (const item of this.pickups) {
      if (!item.active) {
        item.respawnTimer--;
        if (item.respawnTimer <= 0) item.active = true;
        continue;
      }

      // Exact Things.pas:998-1010: remove stray ground bow if an alive player holds the bow
      if (item.kind === 'bow' && anyHoldingBow) {
        expiredIds.add(item.id);
        continue;
      }

      if (item.timeOut !== undefined && item.timeOut > 0) {
        item.timeOut--;
        if (item.timeOut === 0) {
          if (item.kind === 'bow') {
            const rPos = this.map.flagSpawns.rambo ?? { x: item.spawnX ?? item.x, y: item.spawnY ?? item.y };
            const rY = findGroundY(rPos.x, rPos.y, this.map.polys) - 18;
            item.x = rPos.x;
            item.y = rY;
            item.spawnX = rPos.x;
            item.spawnY = rY;
            item.timeOut = FLAG_TIMEOUT;
            item.interest = BOW_INTEREST_TIME;
            item.staticType = false;
            item.collideCount = 0;
            item.bgStatus = BACKGROUND_TRANSITION;
            item.bgPolyIdx = BACKGROUND_POLY_UNKNOWN;
            item.bgTestResult = false;
            item.skeleton = createRifleSkeleton(rPos.x, rY, 'bow', 0, 0, 1, 0, true);
          } else if (
            item.kind === 'vest' ||
            item.kind === 'clusters' ||
            item.kind === 'berserker' ||
            item.kind === 'predator' ||
            item.kind === 'flamegod'
          ) {
            // Exact Things.pas:1068-1069: timed bonus kits expire at TimeOut = 0
            expiredIds.add(item.id);
            continue;
          }
        }
      }

      if (item.skeleton) {
        const bgState = {
          status: item.bgStatus ?? BACKGROUND_TRANSITION,
          polyIdx: item.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
          testResult: item.bgTestResult ?? false,
        };
        const wasStatic = Boolean(item.staticType);
        const res = stepThingVerlet(item.skeleton, false, wasStatic, 0, this.map.polys, bgState);
        item.staticType = res.staticType;
        item.bgStatus = bgState.status;
        item.bgPolyIdx = bgState.polyIdx;
        item.bgTestResult = bgState.testResult;
        let sx = 0;
        let sy = 0;
        let cnt = 0;
        for (let j = 1; j <= item.skeleton.count; j++) {
          if (!item.skeleton.active[j]) continue;
          sx += item.skeleton.pos[j].x;
          sy += item.skeleton.pos[j].y;
          cnt++;
        }
        if (cnt > 0) {
          item.x = sx / cnt;
          item.y = sy / cnt;
        }
        if (!wasStatic && res.collided && item.kind !== 'bow') {
          const cntCol = item.collideCount ?? 0;
          if (cntCol < 3) {
            sound.playKitFall(this.getAttenuation(item.x, item.y));
          }
          item.collideCount = cntCol + 1;
        }
      }

      // Exact Things.pas:1657-1725: pre-filter all eligibility conditions BEFORE selecting closest eligible player
      const pickupRadius = item.kind === 'bow' ? BOW_RADIUS : KIT_RADIUS;
      const sk = item.skeleton;
      const kp1 = sk && sk.pos.length > 2 ? sk.pos[1] : { x: item.x, y: item.y };
      const kp2 = sk && sk.pos.length > 2 ? sk.pos[2] : { x: item.x, y: item.y };
      const kMid = { x: (kp1.x + kp2.x) * 0.5, y: (kp1.y + kp2.y) * 0.5 };
      let closestDist = 9999999;
      let closestPlayer: Player | undefined;
      for (const p of this.players) {
        if (!p.alive) continue;
        if (
          p.invulnTimer > 0 &&
          (item.kind === 'berserker' || item.kind === 'predator' || item.kind === 'flamegod')
        ) {
          continue; // Things.pas:1716-1719 (medkit/grenades/bow allowed during CeaseFireCounter > 0)
        }
        if (
          this.svBonusFrequency <= 0 &&
          (item.kind === 'berserker' ||
            item.kind === 'predator' ||
            item.kind === 'flamegod' ||
            item.kind === 'vest' ||
            item.kind === 'clusters')
        ) {
          continue;
        }
        if (item.kind === 'berserker' && !this.config.bonusBerserker) continue;
        if (item.kind === 'predator' && !this.config.bonusPredator) continue;
        if (item.kind === 'flamegod' && !this.config.bonusFlamegod) continue;
        if (item.kind === 'vest' && !this.config.bonusVest) continue;
        if (item.kind === 'clusters' && !this.config.bonusCluster) continue;
        if (item.kind === 'medkit' && (p.health >= p.maxHealth || (this.healthCooldowns.get(p.id) ?? 0) > 0)) continue;
        if (
          item.kind === 'grenades' &&
          (p.grenades >= p.maxGrenades || (p.hasClusters && p.grenades > 0))
        ) {
          continue;
        }
        if (item.kind === 'clusters' && p.hasClusters && p.grenades > 0) continue;
        if (item.kind === 'vest' && p.vest >= p.maxVest) continue;
        if (
          (item.kind === 'berserker' || item.kind === 'predator' || item.kind === 'flamegod') &&
          p.bonus !== 'none'
        ) {
          continue;
        }
        if (item.kind === 'flamegod' && p.holdingBow) continue;
        if (item.kind === 'bow') {
          const heldSlot = this.getActiveSlot(p);
          const effHeldId: WeaponId = heldSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : heldSlot.id;
          if (effHeldId !== 'noweapon' || (p.bodyAnimId ?? ANIM_ID.STAND) === ANIM_ID.CHANGE) continue;
          if ((item.timeOut ?? 0) >= FLAG_TIMEOUT - 100) continue;
        }

        let d = dist(kMid.x, kMid.y, p.x, p.y);
        if (d >= pickupRadius) d = dist(kp1.x, kp1.y, p.x, p.y);
        if (d >= pickupRadius) d = dist(kp2.x, kp2.y, p.x, p.y);
        if (d < pickupRadius && d < closestDist) {
          closestDist = d;
          closestPlayer = p;
        }
      }

      if (closestPlayer) {
        const p = closestPlayer;
        let consumed = false;
        switch (item.kind) {
          case 'medkit': {
            // Exact Things.pas:1712-1713, 2006-2018 & Cvar.pas:986: sv_healthcooldown (120 ticks default)
            p.health = p.maxHealth;
            const hcTicks =
              this.config.healthCooldownSec !== undefined
                ? Math.max(0, this.config.healthCooldownSec) * TICK_RATE
                : DEFAULT_HEALTH_COOLDOWN;
            this.healthCooldowns.set(p.id, hcTicks);
            consumed = true;
            break;
          }
          case 'grenades':
            // Exact Things.pas:2026-2034
            p.hasClusters = false;
            p.grenades = p.maxGrenades;
            consumed = true;
            break;
          case 'clusters':
            // Exact Things.pas:2127-2131
            p.grenades = CLUSTER_GRENADES;
            p.hasClusters = true;
            consumed = true;
            if (p.id === this.myPlayerId) this.showBigMessage('Cluster grenades!', undefined, CAPTURE_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
          case 'vest':
            p.vest = p.maxVest;
            consumed = true;
            if (p.id === this.myPlayerId) this.showBigMessage('Bulletproof Vest!', undefined, CAPTURE_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
          case 'berserker':
            // Exact Things.pas:1716-1719, 2110-2121
            p.bonus = 'berserker';
            p.bonusTimer = BERSERKERBONUSTIME;
            p.health = p.maxHealth;
            consumed = true;
            if (p.id === this.myPlayerId) this.showBigMessage('Berserker Mode!', undefined, BONUS_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
          case 'predator':
            // Exact Things.pas:1716-1719, 2079-2091
            p.bonus = 'predator';
            p.bonusTimer = PREDATORBONUSTIME;
            p.health = p.maxHealth;
            consumed = true;
            if (p.id === this.myPlayerId) this.showBigMessage('Predator Mode!', undefined, BONUS_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
          case 'flamegod':
            // Exact Things.pas:1716-1719, 2041-2073 & Sprites.pas:3262-3265:
            // copies currently active Weapon into SecondaryWeapon, equips FLAMER in slot 1
            p.secondary = { ...this.getActiveSlot(p) };
            p.bonus = 'flamegod';
            p.bonusTimer = FLAMERBONUSTIME;
            p.primary = this.makeSlot('flamer');
            p.activeSlot = 'primary';
            p.health = p.maxHealth;
            consumed = true;
            if (p.id === this.myPlayerId) this.showBigMessage('Flame God Mode!', undefined, BONUS_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
          case 'bow':
            p.holdingBow = true;
            p.primary = this.makeSlot('bow');
            p.secondary = this.makeSlot('bow2');
            p.activeSlot = 'primary';
            p.helmetOn = true;
            consumed = true;
            this.showBigMessage(p.id === this.myPlayerId ? 'You got the Bow!' : `${p.name} got the Bow!`, undefined, CAPTURE_MESSAGE_COLOR, CAPTUREMESSAGEWAIT);
            break;
        }

        if (consumed) {
          if (item.kind === 'medkit' || item.kind === 'grenades') {
            // Exact Things.pas:1553-1602, 2018, 2034: only medkit and grenade kits respawn immediately with non-repeating spawn index & BoxSkeleton
            const candidates = this.map.pickups
              .map((sp, idx) => ({ sp, idx }))
              .filter((e) => e.sp.kind === item.kind);
            const pool = candidates.length > 1
              ? candidates.filter((e) => e.idx !== item.lastSpawnIndex)
              : candidates;
            if (pool.length > 0) {
              const picked = pool[Math.floor(Math.random() * pool.length)];
              const px = picked.sp.x - 4 + Math.floor(Math.random() * 8);
              const py = picked.sp.y - 4 + Math.floor(Math.random() * 4);
              item.lastSpawnIndex = picked.idx;
              item.spawnX = picked.sp.x;
              item.spawnY = picked.sp.y;
              item.x = px;
              item.y = py;
              item.interest = DEFAULT_INTEREST_TIME;
              item.staticType = false;
              item.collideCount = 0;
              item.bgStatus = BACKGROUND_TRANSITION;
              item.bgPolyIdx = BACKGROUND_POLY_UNKNOWN;
              item.bgTestResult = false;
              if (item.skeleton) {
                item.skeleton = createBoxSkeleton(px, py, item.kind);
              }
            }
            item.active = true;
            item.respawnTimer = 0;
          } else {
            // Exact Things.pas:2041-2131: bow and bonus kits are consumed on pickup (no instant respawn)
            expiredIds.add(item.id);
          }
          sound.playPickup(item.kind, this.getAttenuation(p.x, p.y));
        }
      }
    }

    if (expiredIds.size > 0) {
      this.pickups = this.pickups.filter((pk) => !expiredIds.has(pk.id));
    }
  }

  // Exact ServerLoop.pas:379-425 & Things.pas:655-657 periodic bonus spawning
  private updatePeriodicBonuses(): void {
    if (this.svBonusFrequency <= 0 || this.config.survival || this.config.realistic) return;
    const bonusFreqMap: Record<number, number> = { 1: 7400, 2: 4300, 3: 2500, 4: 1600, 5: 800 };
    const bonusFreq = bonusFreqMap[this.svBonusFrequency] ?? 2500;
    const spawnBonusKit = (kind: 'berserker' | 'flamegod' | 'predator' | 'vest' | 'clusters') => {
      if (this.map.spawns.length === 0) return;
      const sp = this.map.spawns[Math.floor(Math.random() * this.map.spawns.length)];
      const bx = sp.x - 4 + Math.floor(Math.random() * 8);
      const by = sp.y - 4 + Math.floor(Math.random() * 4);
      this.pickups.push({
        id: this.nextId++,
        kind,
        x: bx,
        y: by,
        spawnX: bx,
        spawnY: by,
        active: true,
        respawnTimer: 0,
        timeOut: FLAG_TIMEOUT,
        interest: DEFAULT_INTEREST_TIME,
        staticType: false,
        collideCount: 0,
        skeleton: createBoxSkeleton(bx, by, kind),
        bgStatus: BACKGROUND_TRANSITION,
        bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
        bgTestResult: false,
        bobOffset: 0,
      });
    };

    if (
      this.config.bonusBerserker &&
      this.ticks % bonusFreq === 0 &&
      Math.floor(Math.random() * BERSERKERBONUS_RANDOM) === 0
    ) {
      spawnBonusKit('berserker');
    }
    if (
      this.config.bonusFlamegod &&
      this.ticks % 444 === 0 &&
      Math.floor(Math.random() * FLAMERBONUS_RANDOM) === 0
    ) {
      spawnBonusKit('flamegod');
    }
    if (
      this.config.bonusPredator &&
      this.ticks % bonusFreq === 0 &&
      Math.floor(Math.random() * PREDATORBONUS_RANDOM) === 0
    ) {
      spawnBonusKit('predator');
    }
    const halfFreq = Math.trunc(bonusFreq / 2);
    if (
      this.config.bonusVest &&
      this.ticks % halfFreq === 0 &&
      Math.floor(Math.random() * VESTBONUS_RANDOM) === 0
    ) {
      spawnBonusKit('vest');
    }
    const clusterRand =
      this.config.mode === 'ctf' || this.config.mode === 'inf' || this.config.mode === 'htf'
        ? Math.round(CLUSTERBONUS_RANDOM * 0.75)
        : CLUSTERBONUS_RANDOM;
    if (
      this.config.bonusCluster &&
      this.ticks % halfFreq === 0 &&
      Math.floor(Math.random() * clusterRand) === 0
    ) {
      spawnBonusKit('clusters');
    }
  }

  private updateStationaryGuns(): void {
    for (const gun of this.stationaryGuns) {
      if (gun.muzzleFlash > 0) gun.muzzleFlash--;
      if (gun.fireTimer > 0) gun.fireTimer--;

      // Exact Things.pas:2197-2202: cool overheat every 8 ticks
      if (gun.heat > M2GUN_OVERHEAT + 1) {
        gun.heat = 0;
      }
      if (gun.heat > 0 && this.ticks % 8 === 0) {
        gun.heat = Math.max(0, gun.heat - 1);
      }
      gun.overheated = gun.heat > M2GUN_OVERHEAT;

      if (gun.operatorId !== null) {
        const op = this.players.find((p) => p.id === gun.operatorId);
        // Exact Things.pas:549,2212,2292: STAT_RADIUS = 15; moving beyond 15 auto-dismounts
        if (!op || !op.alive || dist(op.x, op.y, gun.x, gun.y) >= STAT_RADIUS) {
          if (op) op.mountedGunId = null;
          gun.operatorId = null;
          continue;
        }

        gun.angle = op.aimAngle;
        if (gun.skeleton && gun.skeleton.pos.length > 4) {
          // Exact Things.pas:2225-2232: update StatSkeleton Pos[4] along aim vector
          const nx = Math.cos(op.aimAngle) * 3;
          const ny = Math.sin(op.aimAngle) * 3;
          gun.skeleton.oldPos[4] = { ...gun.skeleton.pos[4] };
          gun.skeleton.pos[4] = {
            x: gun.skeleton.pos[1].x - nx,
            y: gun.skeleton.pos[1].y + ny,
          };
        }

        const def = getWeaponDef('m2', this.config.realistic);
        // Exact Things.pas:2239-2241: operator must be in STAND legs animation and fire on MainTickCounter mod FireInterval = 0
        const wantsFire = Boolean(
          op.wantsFire && (op.legsAnimId ?? ANIM_ID.STAND) === ANIM_ID.STAND
        );
        if (wantsFire && this.ticks % def.fireInterval === 0) {
          gun.fireTimer = def.fireInterval;
          if (gun.heat > M2GUN_OVERHEAT) {
            gun.overheated = true;
            sound.playM2Overheat(this.getAttenuation(gun.x, gun.y));
            continue;
          }

          gun.muzzleFlash = 4;

          // Exact Things.pas:2251-2264: aim jitter when UseTime > M2GUN_OVERAIM (4)
          let jitter = 0;
          if (gun.heat > M2GUN_OVERAIM) {
            const kMag = Math.floor(gun.heat / 11);
            jitter = -kMag + Math.floor(Math.random() * (2 * kMag));
          }
          gun.heat += 1;
          gun.overheated = gun.heat > M2GUN_OVERHEAT;

          const dirX = Math.cos(gun.angle);
          const dirY = Math.sin(gun.angle);
          // Exact Things.pas:2265-2266: Pos.x := Skeleton.Pos[4].X + 4; Pos.y := Skeleton.Pos[4].Y - 10;
          const bvx = dirX * def.speed + jitter;
          const bvy = dirY * def.speed + jitter;
          const p4 = gun.skeleton?.pos[4];
          const mx = p4 ? p4.x + 4 : gun.x + 4;
          const my = p4 ? p4.y - 10 : gun.y - 24;
          this.bullets.push({
            id: this.nextId++,
            ownerId: op.id,
            ownerTeam: op.team,
            weaponId: 'm2',
            style: 'm2',
            x: mx,
            y: my,
            px: p4 ? gun.skeleton!.pos[1].x : gun.x,
            py: p4 ? p4.y - 10 : gun.y - 24,
            startX: mx,
            startY: my,
            hitSpotX: mx,
            hitSpotY: my,
            degradeCount: 0,
            vx: bvx,
            vy: bvy,
            hitMultiply: def.hitMultiply,
            modHead: def.modHead,
            modChest: def.modChest,
            modLegs: def.modLegs,
            push: def.push,
            bink: def.bink,
            baseSpeed: def.speed,
            drag: BULLET_DAMPING,
            timeout: M2BULLET_TIMEOUT,
            maxTimeout: M2BULLET_TIMEOUT,
            bounces: 0,
            trail: [{ x: mx, y: my }],
          });
          // Exact Things.pas:2272-2274 & Anims.pas:401-403: Pos := Pos + Norm; Norm := Norm * 0.1; CreateSpark(Pos, Norm, 35, i, 15)
          this.particles.push({
            x: mx + bvx,
            y: my + bvy,
            vx: bvx * 0.1,
            vy: bvy * 0.1,
            size: 3.5,
            color: '#c8c8c8',
            alpha: 0.65,
            life: 0,
            maxLife: 15,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 35,
            sparkKind: 'lilsmoke',
            rot: Math.random() * Math.PI * 2,
          });
          // Exact Things.pas:2274-2282 & Anims.pas:401-403: M2 shell casing spark (style 22, life 255)
          const p3 = gun.skeleton?.pos[3];
          const snx = bvx * 0.1;
          const sny = bvy * 0.1;
          this.particles.push({
            x: (p3 ? p3.x : gun.x) + 18,
            y: (p3 ? p3.y : gun.y) - 20,
            vx: op.facing * sny * 0.2,
            vy: -op.facing * snx * 0.2,
            size: 3.1,
            color: '#e8c456',
            alpha: 1,
            life: 0,
            maxLife: 255,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'shell',
            sparkStyle: 22,
            weaponId: 'm2',
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 0.45,
          });
          sound.playShoot('m2', this.getAttenuation(gun.x, gun.y));
        }
      } else {
        // Exact Things.pas:2300-2339: auto-mount when standing within STAT_RADIUS (15)
        for (const candidate of this.players) {
          if (
            candidate.alive &&
            candidate.mountedGunId === null &&
            (candidate.legsAnimId ?? ANIM_ID.STAND) === ANIM_ID.STAND &&
            dist(candidate.x, candidate.y, gun.x, gun.y) < STAT_RADIUS
          ) {
            gun.operatorId = candidate.id;
            candidate.mountedGunId = gun.id;
            sound.playM2Use(this.getAttenuation(gun.x, gun.y));
            break;
          }
        }
      }
    }
  }

  /**
   * OpenSoldat Bullets.pas:1419,2432 exact BodyPartsPriority = [12, 11, 10, 6, 5, 4, 3].
   * Maps the 7 skeleton hitpoints across stand/crouch/prone postures.
   */
  public getBodyParts(p: Player): { id: number; x: number; y: number }[] {
    if (p.skeleton && p.skeleton.pos.length > 12) {
      // If tests teleported player coords manually between ticks, resync joints immediately
      if (dist(p.x, p.y - 14, p.skeleton.pos[8].x, p.skeleton.pos[8].y) > 36) {
        const aimWorldX = p.x + Math.cos(p.aimAngle) * (p.aimDist || 100);
        const aimWorldY = p.y - 18 + Math.sin(p.aimAngle) * (p.aimDist || 100);
        updateGostekJoints(
          p.skeleton,
          p.x,
          p.y,
          p.vx,
          p.vy,
          p.facing,
          aimWorldX,
          aimWorldY,
          { id: p.legsAnimId ?? ANIM_ID.STAND, currFrame: p.legsAnimFrame ?? 1, count: p.legsAnimCount ?? 0 },
          { id: p.bodyAnimId ?? ANIM_ID.STAND, currFrame: p.bodyAnimFrame ?? 1, count: p.bodyAnimCount ?? 0 },
          (p.positionMode ?? (p.prone ? 2 : p.crouching ? 1 : 0)) as 0 | 1 | 2
        );
      }
      const pos = p.skeleton.pos;
      return [
        { id: 12, x: pos[12].x, y: pos[12].y },
        { id: 11, x: pos[11].x, y: pos[11].y },
        { id: 10, x: pos[10].x, y: pos[10].y },
        { id: 6, x: pos[6].x, y: pos[6].y },
        { id: 5, x: pos[5].x, y: pos[5].y },
        { id: 4, x: pos[4].x, y: pos[4].y },
        { id: 3, x: pos[3].x, y: pos[3].y },
      ];
    }
    const fallback = createGostekSkeleton(p.x, p.y, p.facing);
    const aimWorldX = p.x + Math.cos(p.aimAngle) * (p.aimDist || 100);
    const aimWorldY = p.y - 18 + Math.sin(p.aimAngle) * (p.aimDist || 100);
    updateGostekJoints(
      fallback,
      p.x,
      p.y,
      p.vx,
      p.vy,
      p.facing,
      aimWorldX,
      aimWorldY,
      { id: p.legsAnimId ?? ANIM_ID.STAND, currFrame: p.legsAnimFrame ?? 1, count: p.legsAnimCount ?? 0 },
      { id: p.bodyAnimId ?? ANIM_ID.STAND, currFrame: p.bodyAnimFrame ?? 1, count: p.bodyAnimCount ?? 0 },
      (p.positionMode ?? (p.prone ? 2 : p.crouching ? 1 : 0)) as 0 | 1 | 2
    );
    const pos = fallback.pos;
    return [
      { id: 12, x: pos[12].x, y: pos[12].y },
      { id: 11, x: pos[11].x, y: pos[11].y },
      { id: 10, x: pos[10].x, y: pos[10].y },
      { id: 6, x: pos[6].x, y: pos[6].y },
      { id: 5, x: pos[5].x, y: pos[5].y },
      { id: 4, x: pos[4].x, y: pos[4].y },
      { id: 3, x: pos[3].x, y: pos[3].y },
    ];
  }

  private createHomeFlag(team: TeamId, spawn: Vec2): FlagState {
    const gy = findFlagGroundY(spawn.x, spawn.y, this.map.polys);
    const fy = gy - 2;
    return {
      team,
      x: spawn.x,
      y: fy,
      homeX: spawn.x,
      homeY: fy,
      carrierId: null,
      atHome: true,
      dropTimer: 0,
      vy: 0,
      interest: FLAG_INTEREST_TIME,
      staticType: true,
      collideCount: 0,
      skeleton: createFlagSkeleton(spawn.x, fy, team),
      bgStatus: BACKGROUND_TRANSITION,
      bgPolyIdx: BACKGROUND_POLY_UNKNOWN,
      bgTestResult: false,
    };
  }

  private resetFlagHome(flag: FlagState): void {
    flag.carrierId = null;
    flag.x = flag.homeX;
    flag.y = flag.homeY;
    flag.atHome = true;
    flag.staticType = true;
    flag.dropTimer = 0;
    flag.vy = 0;
    flag.interest = FLAG_INTEREST_TIME;
    flag.skeleton = createFlagSkeleton(flag.homeX, flag.homeY, flag.team);
    flag.bgStatus = BACKGROUND_TRANSITION;
    flag.bgPolyIdx = BACKGROUND_POLY_UNKNOWN;
    flag.bgTestResult = false;
  }

  private updateFlags(): void {
    const mode = this.config.mode;
    if (mode !== 'ctf' && mode !== 'inf' && mode !== 'pm' && mode !== 'htf') return;

    const alphaCount = this.players.filter((pl) => pl.team === 1).length;
    const bravoCount = this.players.filter((pl) => pl.team === 2).length;
    const bothTeamsPresent = alphaCount > 0 && bravoCount > 0;

    const htfBaseInterval =
      this.config.htfPointsTimeSec !== undefined
        ? Math.max(1, this.config.htfPointsTimeSec) * TICK_RATE
        : HTF_SEC_POINT;
    const infBaseInterval =
      this.config.infBlueLimitSec !== undefined
        ? Math.max(1, this.config.infBlueLimitSec) * TICK_RATE
        : HTF_SEC_POINT;

    // Exact ServerLoop.pas:596-606 Infiltration (INF): Bravo scores +1 every sv_inf_bluelimit*60 + 2*60*(Bravo-Alpha if Alpha < Bravo)
    if (mode === 'inf' && this.phase === 'playing') {
      const infInterval =
        infBaseInterval + (alphaCount < bravoCount ? 2 * TICK_RATE * (bravoCount - alphaCount) : 0);
      const bravoFlag = this.flags.find((f) => f.team === 2);
      if (bothTeamsPresent && bravoFlag && bravoFlag.atHome && bravoFlag.carrierId === null) {
        this.infDefenseTimer--;
        if (this.infDefenseTimer <= 0) {
          this.infDefenseTimer = infInterval;
          this.bravoScore++;
          this.checkWinCondition();
        }
      } else {
        this.infDefenseTimer = infInterval;
      }
    }

    // Exact ServerLoop.pas:619-620: reset HTF interval when teams are equal
    if (mode === 'htf' && alphaCount === bravoCount && this.htfTimer > htfBaseInterval) {
      this.htfTimer = htfBaseInterval;
    }

    for (const flag of this.flags) {
      if ((flag.collideCount ?? 0) > 0) flag.collideCount!--;

      if (flag.carrierId !== null) {
        const carrier = this.players.find((p) => p.id === flag.carrierId);
        if (!carrier || !carrier.alive) {
          if (carrier) {
            if (flag.team === 0) carrier.carryingYellowFlag = false;
            else carrier.carryingFlag = 0;
          }
          flag.carrierId = null;
          flag.staticType = false;
          flag.dropTimer = FLAG_TIMEOUT;
          flag.interest = FLAG_INTEREST_TIME;
        } else {
          const anchor = carrier.skeleton?.pos[8] ?? { x: carrier.x - carrier.facing * 8, y: carrier.y - 18 };
          if (flag.skeleton) {
            flag.skeleton.pos[1].x = anchor.x;
            flag.skeleton.pos[1].y = anchor.y;
            flag.skeleton.oldPos[1].x = anchor.x;
            flag.skeleton.oldPos[1].y = anchor.y;
            const bgState = {
              status: flag.bgStatus ?? BACKGROUND_TRANSITION,
              polyIdx: flag.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
              testResult: flag.bgTestResult ?? false,
            };
            stepThingVerlet(flag.skeleton, true, false, carrier.id, this.map.polys, bgState);
            flag.bgStatus = bgState.status;
            flag.bgPolyIdx = bgState.polyIdx;
            flag.bgTestResult = bgState.testResult;
            flag.x = flag.skeleton.pos[1].x;
            flag.y = flag.skeleton.pos[1].y;
          } else {
            flag.x = carrier.x - carrier.facing * 8;
            flag.y = carrier.y - 28;
          }
          flag.atHome = false;

          if (mode === 'htf' && bothTeamsPresent) {
            // Exact ServerLoop.pas:621-639: +1 point, then HTFTime = max(HTF_SEC_POINT, HTF_SEC_POINT + 2*SECOND*(carrierTeam - otherTeam))
            this.htfTimer--;
            if (this.htfTimer <= 0) {
              if (carrier.team === 1) {
                this.alphaScore++;
                this.htfTimer = Math.max(htfBaseInterval, htfBaseInterval + 2 * TICK_RATE * (alphaCount - bravoCount));
              } else if (carrier.team === 2) {
                this.bravoScore++;
                this.htfTimer = Math.max(htfBaseInterval, htfBaseInterval + 2 * TICK_RATE * (bravoCount - alphaCount));
              } else {
                this.htfTimer = htfBaseInterval;
              }
              if (this.phase === 'playing') this.checkWinCondition();
            }
          } else if (mode === 'ctf' || mode === 'inf') {
            // Exact Things.pas:823, 863: flag is InBase when within BASE_RADIUS (75) of home spawn
            const homeFlag = this.flags.find((f) => f.team === carrier.team);
            const targetBase =
              mode === 'inf'
                ? this.map.flagSpawns.alpha
                : homeFlag
                  ? { x: homeFlag.x, y: homeFlag.y }
                  : null;
            const homeReady =
              mode === 'inf'
                ? carrier.team === 1
                : Boolean(
                    homeFlag &&
                    homeFlag.carrierId === null &&
                    dist(homeFlag.x, homeFlag.y, homeFlag.homeX, homeFlag.homeY) < BASE_RADIUS
                  );

            if (targetBase && homeReady && dist(carrier.x, carrier.y, targetBase.x, targetBase.y) < TOUCHDOWN_RADIUS) {
              if (mode === 'inf') {
                // Exact Things.pas:882-886 + Cvar.pas:932: sv_inf_redaward (30) minus 5 per extra Alpha player
                const penalty = alphaCount > bravoCount ? 5 * (alphaCount - bravoCount) : 0;
                const redAward = this.config.infRedAward ?? INF_REDAWARD;
                this.alphaScore = Math.max(0, this.alphaScore + redAward - penalty);
              } else {
                if (carrier.team === 1) this.alphaScore += 1;
                else if (carrier.team === 2) this.bravoScore += 1;
              }
              carrier.captures++;
              carrier.carryingFlag = 0;
              this.resetFlagHome(flag);

              sound.playFlagEvent(true, mode === 'inf');
              this.showBigMessage(
                carrier.team === 2 ? 'Bravo Team Scores!' : 'Alpha Team Scores!',
                undefined,
                carrier.team === 2 ? BRAVO_MESSAGE_COLOR : ALPHA_MESSAGE_COLOR,
                CAPTURECTFMESSAGEWAIT
              );
              if (
                this.config.botsChat !== false &&
                carrier.isBot &&
                (carrier.bot.chatFreq ?? 0) > 0 &&
                carrier.bot.chatWinning &&
                Math.floor(Math.random() * Math.max(1, Math.trunc(carrier.bot.chatFreq! / 3))) === 0
              ) {
                this.pushChat(carrier.name, carrier.team, carrier.bot.chatWinning, false);
              }
              if (this.phase === 'playing') this.checkWinCondition();
            }
          }
        }
      } else {
        if (flag.skeleton && dist(flag.x, flag.y, flag.skeleton.pos[1].x, flag.skeleton.pos[1].y) > 25) {
          moveSkeleton(flag.skeleton, flag.x - flag.skeleton.pos[1].x, flag.y - flag.skeleton.pos[1].y, false);
        }
        // Verlet physics when dropped or unpinned by bullet push
        if (!flag.atHome || !flag.staticType) {
          if (flag.skeleton) {
            const bgState = {
              status: flag.bgStatus ?? BACKGROUND_TRANSITION,
              polyIdx: flag.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
              testResult: flag.bgTestResult ?? false,
            };
            const wasStatic = Boolean(flag.staticType);
            const res = stepThingVerlet(
              flag.skeleton,
              true,
              wasStatic,
              0,
              this.map.polys,
              bgState
            );
            flag.staticType = res.staticType;
            flag.bgStatus = bgState.status;
            flag.bgPolyIdx = bgState.polyIdx;
            flag.bgTestResult = bgState.testResult;
            flag.x = flag.skeleton.pos[1].x;
            flag.y = flag.skeleton.pos[1].y;
            flag.vy = flag.skeleton.pos[1].y - flag.skeleton.oldPos[1].y;
            const flagSpd = Math.hypot(
              flag.skeleton.pos[1].x - flag.skeleton.oldPos[1].x,
              flag.vy
            );
            if (!wasStatic && res.collided && flagSpd > 1.5) {
              sound.playFlagDrop(this.getAttenuation(flag.x, flag.y));
            }
          }
          if (!flag.atHome) {
            flag.dropTimer--;
            const fBound = this.map.bulletBound ?? (this.map.sectorBound ? this.map.sectorBound + 40 : 0);
            const flagOob =
              fBound > 0
                ? Math.abs(flag.x) > fBound || Math.abs(flag.y) > fBound
                : flag.x < (this.map.minX ?? 0) - 50 ||
                  flag.x > (this.map.minX ?? 0) + this.map.width + 50 ||
                  flag.y < (this.map.minY ?? 0) - 500 ||
                  flag.y > (this.map.minY ?? 0) + this.map.height + 500;
            if (flag.dropTimer <= 0 || flagOob) {
              this.resetFlagHome(flag);
              sound.playFlagEvent(false);
            }
          }
        }

        // Player pickups / returns (Things.pas:1693,1766: blocked while CeaseFireCounter > 0 or SurvivalEndRound; Sprites.pas:4733: FlagGrabCooldown)
        if (this.survivalResetTimer > 0) continue;
        for (const p of this.players) {
          if (!p.alive || p.invulnTimer > 0 || (p.flagGrabCooldown ?? 0) > 0) continue;
          if (dist(p.x, p.y - 14, flag.x, flag.y - 14) > FLAG_RADIUS) continue;

          if (flag.team === 0) {
            // Yellow flag (PM / HTF) — anyone can grab!
            flag.carrierId = p.id;
            flag.atHome = false;
            flag.staticType = false;
            flag.interest = FLAG_INTEREST_TIME;
            p.carryingYellowFlag = true;
            if (mode === 'htf' && alphaCount === bravoCount) this.htfTimer = HTF_SEC_POINT;
            sound.playFlagEvent(false);
            const capColor =
              mode === 'htf'
                ? p.team === 1
                  ? ALPHA_MESSAGE_COLOR
                  : p.team === 2
                    ? BRAVO_MESSAGE_COLOR
                    : CAPTURE_MESSAGE_COLOR
                : CAPTURE_MESSAGE_COLOR;
            this.showBigMessage(
              p.id === this.myPlayerId ? 'You got the Flag!' : 'Yellow Flag captured!',
              undefined,
              capColor,
              CAPTUREMESSAGEWAIT
            );
            break;
          } else if (p.team === flag.team) {
            if (!flag.atHome) {
              this.resetFlagHome(flag);
              sound.playFlagEvent(false);
              const capColor = flag.team === 1 ? ALPHA_MESSAGE_COLOR : BRAVO_MESSAGE_COLOR;
              const retMsg =
                mode === 'inf'
                  ? p.id === this.myPlayerId
                    ? 'You returned the Objective!'
                    : 'Objective returned!'
                  : flag.team === 1
                    ? 'Red flag returned!'
                    : 'Blue Flag returned!';
              this.showBigMessage(retMsg, undefined, capColor, CAPTUREMESSAGEWAIT);
            }
          } else if (p.carryingFlag === 0) {
            flag.carrierId = p.id;
            flag.atHome = false;
            flag.staticType = false;
            flag.interest = FLAG_INTEREST_TIME;
            p.carryingFlag = flag.team;
            sound.playFlagEvent(false);
            const isInf = mode === 'inf';
            const capColor = isInf
              ? CAPTURE_MESSAGE_COLOR
              : p.team === 1
                ? ALPHA_MESSAGE_COLOR
                : BRAVO_MESSAGE_COLOR;
            const grabMsg = isInf
              ? p.id === this.myPlayerId
                ? 'You got the Objective!'
                : 'Objective captured!'
              : flag.team === 1
                ? p.id === this.myPlayerId
                  ? 'You got the Red Flag!'
                  : 'Red Flag captured!'
                : p.id === this.myPlayerId
                  ? 'You got the Blue Flag!'
                  : 'Blue Flag captured!';
            this.showBigMessage(grabMsg, undefined, capColor, CAPTUREMESSAGEWAIT);
            break;
          }
        }
      }
    }
  }

  private updateDroppedWeapons(): void {
    const kept: DroppedWeapon[] = [];
    for (const w of this.droppedWeapons) {
      w.life--;
      if (w.life <= 0) continue;
      if ((w.collideCount ?? 0) > 0) w.collideCount!--;

      if (w.skeleton) {
        const bgState = {
          status: w.bgStatus ?? BACKGROUND_TRANSITION,
          polyIdx: w.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
          testResult: w.bgTestResult ?? false,
        };
        const wasStatic = Boolean(w.staticType);
        const res = stepThingVerlet(
          w.skeleton,
          false,
          wasStatic,
          0,
          this.map.polys,
          bgState
        );
        w.staticType = res.staticType;
        w.bgStatus = bgState.status;
        w.bgPolyIdx = bgState.polyIdx;
        w.bgTestResult = bgState.testResult;
        const p1 = w.skeleton.pos[1];
        const p2 = w.skeleton.pos[2];
        w.x = (p1.x + p2.x) * 0.5;
        w.y = (p1.y + p2.y) * 0.5;
        w.vx = p1.x - w.skeleton.oldPos[1].x;
        w.vy = p1.y - w.skeleton.oldPos[1].y;
        w.rot = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (!wasStatic && res.collided && Math.hypot(w.vx, w.vy) > 1.5) {
          sound.playWeaponHit(this.getAttenuation(w.x, w.y));
        }
      }

      // Exact Things.pas:1665-1709, 1930-1962, 2142-2175: select closest alive player within gunRadius, then apply when bare-handed after GUNRESISTTIME - 30
      let picked = false;
      const gunRadius = w.weaponId === 'knife' ? GUN_RADIUS * 1.5 : GUN_RADIUS;
      let closestDist = Infinity;
      let closestPlayer: Player | null = null;
      for (const p of this.players) {
        if (!p.alive || p.holdingBow || p.mountedGunId !== null) continue;
        let checkX = w.x;
        let checkY = w.y;
        let d = dist(p.x, p.y, checkX, checkY);
        if (d >= gunRadius && w.skeleton !== undefined) {
          checkX = w.skeleton.pos[1].x;
          checkY = w.skeleton.pos[1].y;
          d = dist(p.x, p.y, checkX, checkY);
          if (d >= gunRadius) {
            checkX = w.skeleton.pos[2].x;
            checkY = w.skeleton.pos[2].y;
            d = dist(p.x, p.y, checkX, checkY);
          }
        }
        if (d < gunRadius && d < closestDist) {
          closestDist = d;
          closestPlayer = p;
        }
      }
      if (closestPlayer && w.life < GUNRESISTTIME - 30) {
        const p = closestPlayer;
        const heldSlot = this.getActiveSlot(p);
        const effHeldId: WeaponId = heldSlot.id === 'knife' && !p.hasKnife ? 'noweapon' : heldSlot.id;
        if (
          effHeldId === 'noweapon' &&
          (p.bodyAnimId ?? ANIM_ID.STAND) !== ANIM_ID.CHANGE &&
          !(p.isBot && p.bot.favPrimary === 'noweapon')
        ) {
          if (w.weaponId === 'knife' && p.secondary.id === 'knife' && !p.hasKnife) {
            p.hasKnife = true;
            p.secondary.fireTimer = getWeaponDef('knife', this.config.realistic).fireInterval;
          } else {
            const slot = this.makeSlot(w.weaponId);
            slot.ammo = Math.min(slot.maxAmmo, w.ammo);
            slot.fireTimer = getWeaponDef(w.weaponId, this.config.realistic).fireInterval;
            if (p.activeSlot === 'secondary') {
              p.secondary = slot;
            } else {
              p.primary = slot;
              p.activeSlot = 'primary';
            }
            if (w.weaponId === 'knife') p.hasKnife = true;
          }
          sound.playPickup('weapon', this.getAttenuation(p.x, p.y));
          picked = true;
        }
      }
      if (!picked) kept.push(w);
    }
    this.droppedWeapons = kept;
  }

  private updateRagdolls(): void {
    const kept: Ragdoll[] = [];
    for (const r of this.ragdolls) {
      r.life++;
      if (r.life >= r.maxLife) continue;
      if (r.skeleton) {
        const bgState = {
          status: r.bgStatus ?? BACKGROUND_TRANSITION,
          polyIdx: r.bgPolyIdx ?? BACKGROUND_POLY_UNKNOWN,
          testResult: r.bgTestResult ?? false,
        };
        const hit = stepRagdollVerlet(r.skeleton, r.team, this.map.polys, bgState);
        r.bgStatus = bgState.status;
        r.bgPolyIdx = bgState.polyIdx;
        r.bgTestResult = bgState.testResult;
        r.onGround = hit;
        r.x = r.skeleton.pos[8].x;
        r.y = r.skeleton.pos[8].y;
        const vHead = Math.hypot(
          r.skeleton.pos[10].x - r.skeleton.oldPos[10].x,
          r.skeleton.pos[10].y - r.skeleton.oldPos[10].y
        );
        if (hit) {
          const cnt = r.deadCollideCount ?? 0;
          if (vHead > 0.8 && cnt < 13) {
            sound.playBodyFall(vHead > 2.1 && cnt < 4, this.getAttenuation(r.x, r.y));
          }
          r.deadCollideCount = cnt + 1;
        }
        // Exact Sprites.pas:762-794: bleed from severed skeleton constraints
        const lowSparksBudget = (this.config.maxParticles ?? 557) < MAX_SPARKS - 10;
        let rndBleed =
          this.particles.length > 300
            ? BLOOD_RANDOM_LOW
            : this.particles.length > 50
              ? BLOOD_RANDOM_NORMAL
              : BLOOD_RANDOM_HIGH;
        if (r.life > LESSBLEED_TIME) rndBleed *= 2;
        if (r.life > NOBLEED_TIME) rndBleed *= 100;
        if (lowSparksBudget) rndBleed *= 2;
        for (let i = 1; i <= 20; i++) {
          if (i === 17 || i === 18 || i === 19 || i === 20 || i === 8 || i === 7 || !r.skeleton.active[i]) continue;
          const ip = r.skeleton.pos[i];
          const iop = r.skeleton.oldPos[i];
          for (let k = 1; k < r.skeleton.constraints.length; k++) {
            const con = r.skeleton.constraints[k];
            if (!con.active && (con.partA === i || con.partB === i) && k !== 10 && k !== 11) {
              const mvx = (ip.x - iop.x) * 0.35;
              const mvy = (ip.y - iop.y) * 0.35;
              if (Math.floor(Math.random() * rndBleed) === 0) {
                this.particles.push({
                  x: ip.x,
                  y: ip.y + 2,
                  vx: mvx,
                  vy: mvy,
                  size: 3,
                  color: '#cf1616',
                  alpha: 1,
                  life: 0,
                  maxLife: 85 - Math.floor(Math.random() * 25),
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'blood',
                  sparkStyle: 5,
                });
              } else if (Math.floor(Math.random() * Math.max(1, Math.trunc(rndBleed / 3))) === 0) {
                this.particles.push({
                  x: ip.x,
                  y: ip.y + 2,
                  vx: mvx,
                  vy: mvy,
                  size: 2,
                  color: '#b81414',
                  alpha: 1,
                  life: 0,
                  maxLife: 85 - Math.floor(Math.random() * 25),
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'blood',
                  sparkStyle: 4,
                });
              }
            }
          }
        }
      }
      // Exact Sprites.pas:798-824 corpse OnFire smoke/flame sparks & audio
      if (r.life < ONFIRE_TIME && (r.onFire ?? 0) > 0 && r.skeleton) {
        let rndFire = FIRE_RANDOM_NORMAL;
        if (this.particles.length > 170) rndFire = FIRE_RANDOM_LOW;
        if (this.particles.length < 17) rndFire = FIRE_RANDOM_HIGH;
        if ((this.config.maxParticles ?? 557) < MAX_SPARKS - 10) rndFire *= 2;
        for (let j = 1; j <= 20; j++) {
          if (j % r.onFire! === 0 && r.skeleton.active[j]) {
            const jp = r.skeleton.pos[j];
            const jvx = (jp.x - r.skeleton.oldPos[j].x) * 0.3;
            const jvy = (jp.y - r.skeleton.oldPos[j].y) * 0.3;
            if (Math.floor(Math.random() * rndFire) === 0) {
              this.particles.push({
                x: jp.x,
                y: jp.y + 3,
                vx: jvx,
                vy: jvy,
                size: 3.5,
                color: '#ff8b1f',
                alpha: 1,
                life: 0,
                maxLife: 35,
                gravity: GRAVITY * SPARK_GRAVITY_MULT,
                drag: SPARK_EDAMPING,
                kind: 'fire',
                sparkStyle: 36,
                sparkKind: 'plomyk',
              });
              if (Math.floor(Math.random() * 8) === 0) {
                sound.playOnFire(this.getAttenuation(r.x, r.y));
              }
              if (Math.floor(Math.random() * 2) === 0) {
                sound.playFireCrack(this.getAttenuation(r.x, r.y));
              }
            } else if (Math.floor(Math.random() * Math.max(1, Math.trunc(rndFire / 3))) === 0) {
              this.particles.push({
                x: jp.x,
                y: jp.y + 3,
                vx: jvx,
                vy: jvy,
                size: 3.5,
                color: '#3a3530',
                alpha: 1,
                life: 0,
                maxLife: 75,
                gravity: GRAVITY * SPARK_GRAVITY_MULT,
                drag: SPARK_EDAMPING,
                kind: 'smoke',
                sparkStyle: 37,
                sparkKind: 'blacksmoke',
              });
            }
          }
        }
      }
      kept.push(r);
    }
    this.ragdolls = kept.slice(-18);
  }

  // Exact Bullets.pas:2230-2269 HIT_TYPE_BLOOD
  private spawnHitBloodSparks(x: number, y: number, bvx: number, bvy: number): void {
    let vx = bvx * 0.025;
    let vy = bvy * 0.025;
    const emit = (style: 4 | 5, maxLife: number) => {
      this.particles.push({
        x,
        y,
        vx,
        vy,
        size: style === 5 ? 3 : 2,
        color: style === 5 ? '#cf1616' : '#850a0a',
        alpha: 1,
        life: 0,
        maxLife,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'blood',
        sparkStyle: style,
      });
    };
    vx *= 1.2; vy *= 0.85; emit(4, 70);
    vx *= 0.745; vy *= 1.1; emit(4, 75);
    vx *= 0.9; vy *= 0.85;
    if (Math.floor(Math.random() * 2) === 0) emit(4, 75);
    vx *= 1.2; vy *= 0.85; emit(5, 80);
    emit(5, 85);
    vx *= 0.5; vy *= 1.05;
    if (Math.floor(Math.random() * 2) === 0) emit(5, 75);
    for (let i = 0; i < 7; i++) {
      if (Math.floor(Math.random() * 6) === 0) {
        this.particles.push({
          x,
          y,
          vx: Math.sin(Math.floor(Math.random() * 100)) * 1.6,
          vy: Math.cos(Math.floor(Math.random() * 100)) * 1.6,
          size: 2,
          color: '#850a0a',
          alpha: 1,
          life: 0,
          maxLife: 55,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'blood',
          sparkStyle: 4,
        });
      }
    }
  }

  // Exact Bullets.pas:2367-2398 HIT_TYPE_BODYHIT
  private spawnBodyHitSparks(x: number, y: number, bvx: number, bvy: number): void {
    if ((this.config.maxParticles ?? 557) < MAX_SPARKS - 10) return;
    let vx = bvx * 0.075;
    let vy = bvy * 0.075;
    const emit = (style: 4 | 5, maxLife: number) => {
      this.particles.push({
        x,
        y,
        vx,
        vy,
        size: style === 5 ? 3 : 2,
        color: style === 5 ? '#cf1616' : '#850a0a',
        alpha: 1,
        life: 0,
        maxLife,
        gravity: GRAVITY * SPARK_GRAVITY_MULT,
        drag: SPARK_EDAMPING,
        kind: 'blood',
        sparkStyle: style,
      });
    };
    vx *= 1.2; vy *= 0.85; emit(4, 60);
    vx *= 0.745; vy *= 1.1; emit(4, 65);
    vx *= 1.5; vy *= 0.4; emit(5, 70);
    emit(5, 75);
    for (let i = 0; i < 4; i++) {
      if (Math.floor(Math.random() * 6) === 0) {
        this.particles.push({
          x,
          y,
          vx: Math.sin(Math.floor(Math.random() * 100)) * 1.2,
          vy: Math.cos(Math.floor(Math.random() * 100)) * 1.2,
          size: 2,
          color: '#850a0a',
          alpha: 1,
          life: 0,
          maxLife: 50,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'blood',
          sparkStyle: 4,
        });
      }
    }
  }

  // Exact Bullets.pas:1633-1660 puff (50) & clothes shred (48 / 49)
  private spawnBulletPuffAndClothesShred(
    x: number,
    y: number,
    bvx: number,
    bvy: number,
    where: number,
    victim: Player
  ): void {
    if ((this.config.maxParticles ?? 557) <= MAX_SPARKS - 10) return;
    const len = Math.hypot(bvx, bvy) || 1;
    const px = (bvx / len) * 3;
    const py = (bvy / len) * 3;
    this.particles.push({
      x: x + px,
      y: y + py,
      vx: px,
      vy: py,
      size: 2.5,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 31,
      gravity: 0,
      drag: 1,
      kind: 'spark',
      sparkStyle: 50,
      sparkKind: 'puff',
    });
    const shredStyle = where <= 4 ? 49 : where <= 11 ? 48 : 0;
    if (shredStyle > 0) {
      const shredColor = shredStyle === 49 ? victim.pantsColor : victim.shirtColor;
      for (let i = 0; i < 2; i++) {
        if (Math.floor(Math.random() * 8) === 0) {
          this.particles.push({
            x,
            y,
            vx: Math.sin(Math.floor(Math.random() * 100)),
            vy: Math.cos(Math.floor(Math.random() * 100)),
            size: 2.5,
            color: shredColor,
            alpha: 1,
            life: 0,
            maxLife: 120,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'debris',
            sparkStyle: shredStyle,
            sparkKind: 'skrawek',
            ownerTeam: victim.team,
          });
        }
      }
    }
  }

  private updateParticles(): void {
    const bound = this.map.bulletBound ?? (this.map.sectorBound ? this.map.sectorBound + 40 : 0);
    const maxP = Math.max(0, Math.min(557, this.config.maxParticles ?? 557));
    const kept: Particle[] = [];
    const spawned: Particle[] = [];

    for (const pt of this.particles) {
      pt.life++;
      if (pt.life >= pt.maxLife) continue;

      const style =
        pt.sparkStyle ??
        (pt.kind === 'clip'
          ? 9
          : pt.kind === 'shell'
            ? pt.size >= 3.4
              ? 51
              : pt.weaponId === 'm79'
                ? 52
                : 7
            : 0);

      // Exact Sparks.pas:148-149 & Parts.pas:123-131 Euler step (skip NONEULER_STYLE)
      if (!SPARK_NONEULER_STYLE.has(style)) {
        pt.vy += pt.gravity;
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vx *= pt.drag;
        pt.vy *= pt.drag;
      }
      if (pt.rot !== undefined && pt.vrot !== undefined) pt.rot += pt.vrot;

      // Exact Sparks.pas:598-606 CheckOutOfBounds
      if (bound > 0 && (Math.abs(pt.x) > bound || Math.abs(pt.y) > bound)) {
        continue;
      }

      // Exact Sparks.pas:453-591 CheckMapCollision
      let killed = false;
      if (SPARK_COLLIDABLE_STYLE.has(style)) {
        const colX = pt.x - 8;
        const colY = pt.y - 1;
        const candCount = queryPolyIndicesAABB(this.map.polys, colX, colY, colX, colY, GRENADE_CAND_SCRATCH);
        for (let c = 0; c < candCount; c++) {
          const poly = this.map.polys[GRENADE_CAND_SCRATCH[c]];
          if (
            poly.type === 'onlyBullets' ||
            poly.type === 'onlyPlayers' ||
            poly.type === 'background' ||
            poly.type === 'backgroundWall' ||
            poly.type === 'backgroundTransition'
          ) {
            continue;
          }
          if (!teamCollides(poly, pt.ownerTeam ?? 0, false)) continue;
          if (poly.type === 'bouncy' && !(pt.holdedThing && pt.holdedThing > 0)) continue;
          if (!pointInPolyEdges(colX, colY, poly)) continue;

          const cp = closestPerpendicular(poly, { x: colX, y: colY });
          const perpLen = Math.hypot(cp.perp.x, cp.perp.y) || 1;
          const px = (cp.perp.x / perpLen) * cp.d;
          const py = (cp.perp.y / perpLen) * cp.d;

          pt.vx = (pt.vx - px) * SPARK_SURFACECOEF;
          pt.vy = (pt.vy - py) * SPARK_SURFACECOEF;

          const collideCount = pt.collideCount ?? pt.bounces ?? 0;
          const att = this.getAttenuation(pt.x, pt.y);

          switch (style) {
            case 2:
            case 62: {
              const spx = px * 2.5 - 0.5 + Math.floor(Math.random() * 11) / 10;
              const spy = -(py * 2.5);
              if (Math.random() < 0.5) {
                const subStyle = Math.random() < 0.5 ? 26 : 27;
                spawned.push({
                  x: colX,
                  y: colY,
                  vx: spx,
                  vy: spy,
                  size: 1.5,
                  color: subStyle === 26 ? '#fffe35' : '#aaaaaa',
                  alpha: 1,
                  life: 0,
                  maxLife: 35,
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'spark',
                  sparkStyle: subStyle,
                  sparkKind: 'odprysk',
                });
                sound.playTs(att);
              }
              break;
            }
            case 33:
            case 34: {
              const spx = px * 2.5 - 0.5 + Math.floor(Math.random() * 11) / 10;
              const spy = -(py * 2.5);
              const subStyle = Math.floor(Math.random() * 7) === 0 ? 26 : 27;
              spawned.push({
                x: colX,
                y: colY,
                vx: spx,
                vy: spy,
                size: 1.5,
                color: subStyle === 26 ? '#fffe35' : '#aaaaaa',
                alpha: 1,
                life: 0,
                maxLife: 35,
                gravity: GRAVITY * SPARK_GRAVITY_MULT,
                drag: SPARK_EDAMPING,
                kind: 'spark',
                sparkStyle: subStyle,
                sparkKind: 'odprysk',
              });
              if (collideCount > 4) killed = true;
              break;
            }
            case 4:
            case 5: {
              if (style === 5) {
                spawned.push({
                  x: pt.x,
                  y: pt.y,
                  vx: pt.vx,
                  vy: pt.vy,
                  size: 3,
                  color: '#cf1616',
                  alpha: 1,
                  life: 0,
                  maxLife: 30,
                  gravity: GRAVITY * SPARK_GRAVITY_MULT,
                  drag: SPARK_EDAMPING,
                  kind: 'blood',
                  sparkStyle: 55,
                  sparkKind: 'splat',
                });
              }
              if (collideCount > 1) killed = true;
              break;
            }
            case 6: {
              if (collideCount === 0 || collideCount === 2 || collideCount === 4) {
                sound.playClipFall(att);
              }
              if (collideCount > 4) killed = true;
              break;
            }
            case 7:
            case 21:
            case 22:
            case 16:
            case 30:
            case 52:
            case 65:
            case 66:
            case 67:
            case 68:
            case 69:
            case 70:
            case 71:
            case 72:
            case 73: {
              if (collideCount === 0 || collideCount === 2 || collideCount === 4) {
                sound.playShell(false, att);
              }
              if (collideCount > 4) killed = true;
              break;
            }
            case 51: {
              sound.playShell(true, att);
              if (collideCount > 4) killed = true;
              break;
            }
            case 32:
            case 48:
            case 49: {
              if (collideCount > 2) killed = true;
              break;
            }
            case 9:
            case 10:
            case 11:
            case 18:
            case 19:
            case 20:
            case 23: {
              if (collideCount === 0 || collideCount === 4) {
                sound.playClipFall(att);
              }
              if (collideCount > 4) killed = true;
              break;
            }
            case 57: {
              const spx = px * 0.75 - 0.5 + Math.floor(Math.random() * 11) / 10;
              const spy = -(py * 0.75);
              spawned.push({
                x: colX,
                y: colY,
                vx: spx,
                vy: spy,
                size: 1.5,
                color: '#d8d8d8',
                alpha: 0.7,
                life: 0,
                maxLife: 50,
                gravity: GRAVITY * SPARK_GRAVITY_MULT,
                drag: SPARK_EDAMPING,
                kind: 'spark',
                sparkStyle: 58,
                sparkKind: 'odprysk',
              });
              break;
            }
          }

          pt.collideCount = collideCount + 1;
          pt.bounces = pt.collideCount;
          break;
        }
      }

      if (killed) continue;

      // Exact Sparks.pas:170-189 secondary smoke/spark trails
      const remLife = pt.maxLife - pt.life;
      if (maxP > MAX_SPARKS - 10) {
        if (style > 64 && remLife > 235 && Math.floor(Math.random() * 32) === 0) {
          spawned.push({
            x: pt.x,
            y: pt.y,
            vx: pt.vx,
            vy: pt.vy,
            size: 2,
            color: '#c8c8c8',
            alpha: 0.45,
            life: 0,
            maxLife: 40,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'smoke',
            sparkStyle: 31,
            sparkKind: 'lilsmoke',
          });
        } else if (style === 52) {
          if (
            (remLife > 235 && Math.floor(Math.random() * 6) === 0) ||
            (remLife > 85 && remLife < 235 && Math.floor(Math.random() * 15) === 0) ||
            (remLife < 85 && Math.floor(Math.random() * 24) === 0)
          ) {
            spawned.push({
              x: pt.x,
              y: pt.y,
              vx: pt.vx,
              vy: pt.vy,
              size: 2,
              color: '#c8c8c8',
              alpha: 0.45,
              life: 0,
              maxLife: remLife > 235 ? 40 : remLife > 85 ? 35 : 30,
              gravity: GRAVITY * SPARK_GRAVITY_MULT,
              drag: SPARK_EDAMPING,
              kind: 'smoke',
              sparkStyle: 31,
              sparkKind: 'lilsmoke',
            });
          }
        }
        if (style === 2 && Math.floor(Math.random() * 8) === 0) {
          spawned.push({
            x: pt.x,
            y: pt.y,
            vx: 0,
            vy: 0,
            size: 1.5,
            color: '#fffe35',
            alpha: 1,
            life: 0,
            maxLife: 35,
            gravity: GRAVITY * SPARK_GRAVITY_MULT,
            drag: SPARK_EDAMPING,
            kind: 'spark',
            sparkStyle: 26,
            sparkKind: 'odprysk',
          });
        }
      }

      kept.push(pt);
    }

    if (spawned.length > 0) kept.push(...spawned);
    this.particles = maxP === 0 ? [] : kept.slice(-maxP);
  }

  private updateWeather(): void {
    const wType = this.map.theme.weather;
    if (wType === 'none' || this.config.weatherEffects === false || (this.config.maxParticles ?? 557) === 0) return;
    // Exact client/WeatherEffects.pas MakeRain / MakeSandStorm / MakeSnow
    const modder = (this.config.maxParticles ?? 557) < MAX_SPARKS - 10 ? 34 : 17;
    if (this.ticks % modder === 0) {
      const { gameWidthHalf, gameHeightHalf } = this.getViewportMetrics();
      const xOff = wType === 'rain' ? 128 : wType === 'sandstorm' ? 1.5 * 512 : 256;
      const yOff = wType === 'rain' ? 128 : wType === 'sandstorm' ? 256 : 0;
      const vx = wType === 'rain' ? 0 : wType === 'sandstorm' ? 10 : 1;
      const vy = wType === 'rain' ? 12 : wType === 'sandstorm' ? 7 : 2;
      const sparkStyle = wType === 'rain' ? 38 : wType === 'sandstorm' ? 39 : 53;
      const sparkKind = wType === 'rain' ? 'rain' : wType === 'sandstorm' ? 'sand' : 'snow';
      const maxLife = wType === 'rain' ? 60 : 80;
      let ax = this.camera.x - gameWidthHalf - xOff;
      for (let i = 1; i <= 8; i++) {
        ax += 128 - 50 + Math.floor(Math.random() * 90);
        const ay = this.camera.y - gameHeightHalf - yOff - 60 + Math.floor(Math.random() * 150);
        this.particles.push({
          x: ax,
          y: ay,
          vx,
          vy,
          size: wType === 'rain' ? 14 : 2.5,
          color: '#ffffff',
          alpha: 105 / 255,
          life: 0,
          maxLife,
          gravity: GRAVITY * SPARK_GRAVITY_MULT,
          drag: SPARK_EDAMPING,
          kind: 'spark',
          sparkStyle,
          sparkKind,
        });
      }
    }
  }

  private getViewportMetrics(): {
    vw: number;
    vh: number;
    fov: number;
    gameWidth: number;
    gameHeight: number;
    gameWidthHalf: number;
    gameHeightHalf: number;
    baseScale: number;
  } {
    const vw = Math.max(1, this.viewport.width);
    const vh = Math.max(1, this.viewport.height);
    const fov = clamp(vw / vh, MIN_FOV, MAX_FOV);
    const gameHeight = DEFAULT_HEIGHT;
    const gameWidth = Math.round(fov * gameHeight);
    const baseScale = Math.min(vw / gameWidth, vh / gameHeight);
    return {
      vw,
      vh,
      fov,
      gameWidth,
      gameHeight,
      gameWidthHalf: gameWidth / 2,
      gameHeightHalf: gameHeight / 2,
      baseScale,
    };
  }

  private updateCursorText(input: InputState): void {
    this.cursorText = '';
    this.cursorFriendly = false;
    const me = this.getMyPlayer();
    if (!me || this.phase !== 'playing' || this.touchMode) return;
    const worldX = this.camera.x + (input.mouseX - this.viewport.width / 2) / this.camera.zoom;
    const worldY = this.camera.y + (input.mouseY - this.viewport.height / 2) / this.camera.zoom;
    const isTeam =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';

    // Exact UpdateFrame.pas:164-189 cursor hover name + teammate HP%
    for (const p of this.players) {
      if (!p.alive || p.id === me.id || p.bonus === 'predator') continue;
      if (this.config.realistic && (p.visible ?? 45) <= 40) continue;
      const visibleStance =
        (p.positionMode ?? 0) === 0 ||
        (isTeam && p.team !== 0 && p.team === me.team) ||
        !me.alive;
      if (!visibleStance) continue;
      if (dist(worldX, worldY, p.x, p.y) < CURSORSPRITE_DISTANCE) {
        this.cursorText = p.name;
        if (isTeam && p.team !== 0 && p.team === me.team) {
          this.cursorText += ` ${Math.round((p.health / p.maxHealth) * 100)}%`;
          this.cursorFriendly = true;
        }
        break;
      }
    }
  }

  private updateRealisticVisibility(): void {
    // Exact shared/mechanics/Control.pas:73-96, 298-329 Realistic Mode Fog of War
    if (!this.config.realistic) {
      for (const p of this.players) p.visible = 45;
      return;
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      const cur = p.visible ?? 0;
      if (cur > 0) p.visible = cur - 1;
    }
    const me = this.getMyPlayer();
    if (!me) return;
    if (me.alive) me.visible = 45;
    const isTeam =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';
    const eyeX = me.x;
    const eyeY = me.y - 18;
    const lookX = Math.cos(me.aimAngle);
    const lookY = Math.sin(me.aimAngle);

    for (const p of this.players) {
      if (!p.alive || p.id === me.id) continue;
      if (
        !me.alive ||
        (isTeam && p.team === me.team) ||
        (!isTeam && p.team !== me.team && p.team !== 0 && me.team !== 0)
      ) {
        p.visible = 45;
        continue;
      }
      const targetX = p.x;
      const targetY = p.y - 16;
      const dx = targetX - eyeX;
      const dy = targetY - eyeY;
      const len = Math.hypot(dx, dy);
      if (len > 1001) continue;
      if (len > 1e-4 && (dx * lookX + dy * lookY) / len <= 0) continue;
      if (hasLineOfSight(eyeX, eyeY, targetX, targetY, this.map.polys, 1001)) {
        p.visible = 45;
      }
    }
  }

  private computeNextCameraPose(input: InputState): {
    x: number;
    y: number;
    zoom: number;
    actualZoom: number;
  } {
    const { vw, vh, gameWidth, gameWidthHalf, gameHeightHalf, baseScale } = this.getViewportMetrics();
    const me = this.getMyPlayer();

    // UpdateFrame.pas:351 EaseZoom toward r_zoom (default 0.0)
    const targetZoom = Math.max(-0.25, Math.min(0.25, this.config.cameraZoom ?? 0));
    const diff = targetZoom - this.camera.actualZoom;
    const nextZoom = this.camera.actualZoom + diff / 4;
    const actualZoom = Math.abs(nextZoom - targetZoom) < 0.01 ? targetZoom : nextZoom;
    const zoom = baseScale / Math.exp(actualZoom);

    let x = this.camera.x;
    let y = this.camera.y;

    if (this.isSpectating()) {
      if (this.spectateSwitchCooldown > 0) this.spectateSwitchCooldown--;
      const follow = this.getSpectateFollowTarget();
      const baseX = follow ? follow.x : (this.map.minX ?? 0) + this.map.width / 2;
      const baseY = follow ? follow.y - 16 : (this.map.minY ?? 0) + this.map.height / 2;
      const targetX = baseX + this.spectatePanX;
      const targetY = baseY + this.spectatePanY;
      x = this.camera.x + (targetX - this.camera.x) * CAMSPEED;
      y = this.camera.y + (targetY - this.camera.y) * CAMSPEED;
    } else if (me) {
      if (me.alive) {
        if (this.touchMode && !input.twinAimActive) {
          x = this.camera.x + (me.x - this.camera.x) * CAMSPEED;
          y = this.camera.y + (me.y - this.camera.y) * CAMSPEED;
        } else {
          const mx = input.twinAimActive
            ? gameWidthHalf + (input.twinAimX ?? 0) * gameWidthHalf
            : gameWidthHalf + (input.mouseX - vw / 2) / baseScale;
          const my = input.twinAimActive
            ? gameHeightHalf + (input.twinAimY ?? 0) * gameHeightHalf
            : gameHeightHalf + (input.mouseY - vh / 2) / baseScale;
          const aimCoef = me.aimDistCoef ?? DEFAULTAIMDIST;
          const zoomFactor = Math.exp(actualZoom);
          const aimShiftScale = this.touchMode || input.twinAimActive ? 0.5 : 1;
          const shiftX =
            aimShiftScale *
            zoomFactor *
            (((mx - gameWidthHalf) / aimCoef) *
              ((2 * 640) / gameWidth -
                1 +
                ((gameWidth - 640) / gameWidth) * ((DEFAULTAIMDIST - aimCoef) / 6.8)));
          const shiftY = aimShiftScale * zoomFactor * ((my - gameHeightHalf) / aimCoef);
          x = this.camera.x + (me.x - this.camera.x) * CAMSPEED + shiftX;
          y = this.camera.y + (me.y - this.camera.y) * CAMSPEED + shiftY;
        }
      } else {
        const alive = this.players.find((p) => p.alive);
        if (alive) {
          x = this.camera.x + (alive.x - this.camera.x) * CAMSPEED;
          y = this.camera.y + (alive.y - this.camera.y) * CAMSPEED;
        }
      }
    }

    return { x, y, zoom, actualZoom };
  }

  private updateCamera(input: InputState): void {
    const nextCam = this.computeNextCameraPose(input);
    this.camera.actualZoom = nextCam.actualZoom;
    this.camera.zoom = nextCam.zoom;

    if (this.phase === 'menu') {
      let targetX = (this.map.minX ?? 0) + this.map.width / 2;
      let targetY = (this.map.minY ?? 0) + this.map.height * 0.5;
      const alive = this.players.filter((p) => p.alive);
      if (alive.length > 0) {
        const focus = alive[Math.floor((this.ticks / 240) % alive.length)];
        targetX = focus.x;
        targetY = focus.y - 20;
      }
      this.camera.x = lerp(this.camera.x, targetX, 0.02);
      this.camera.y = lerp(this.camera.y, targetY, 0.02);
    } else {
      this.camera.x = nextCam.x;
      this.camera.y = nextCam.y;
    }
  }

  // Exact OpenSoldat shared/AI.pas:57-85 CheckDistance
  private checkDistance(posA: number, posB: number): number {
    const d = Math.abs(posA - posB);
    if (d <= DIST_TOO_CLOSE) return DIST_TOO_CLOSE;
    if (d <= DIST_VERY_CLOSE) return DIST_VERY_CLOSE;
    if (d <= DIST_CLOSE) return DIST_CLOSE;
    if (d <= DIST_ROCK_THROW) return DIST_ROCK_THROW;
    if (d <= DIST_FAR) return DIST_FAR;
    if (d <= DIST_VERY_FAR) return DIST_VERY_FAR;
    if (d <= DIST_TOO_FAR) return DIST_TOO_FAR;
    return DIST_AWAY;
  }

  // Exact OpenSoldat shared/AI.pas:87-479 SimpleDecision
  private simpleDecision(bot: Player, target: Player, out: InputState): void {
    const b = bot.bot;
    const slot = this.getActiveSlot(bot);
    const effId: WeaponId = slot.id === 'knife' && !bot.hasKnife ? 'noweapon' : slot.id;
    const wDef = getWeaponDef(effId, this.config.realistic);
    const mx = bot.x;
    const my = bot.y;
    const tx0 = target.x;
    const ty0 = target.y;

    if (!b.goThing) {
      out.right = false;
      out.left = false;
      if (tx0 > mx) out.right = true;
      else if (tx0 < mx) out.left = true;
    }

    const distToTargetX = this.checkDistance(mx, tx0);
    if (distToTargetX === DIST_TOO_CLOSE) {
      if (!b.goThing) {
        out.right = false;
        out.left = false;
        if (tx0 < mx) out.right = true;
        else if (tx0 > mx) out.left = true;
      }
      out.fire = true;
    } else if (distToTargetX === DIST_VERY_CLOSE) {
      if (!b.goThing) {
        out.right = false;
        out.left = false;
      }
      out.fire = true;
      if (slot.ammo === 0) {
        if (!b.goThing) {
          out.right = false;
          out.left = false;
          if (tx0 < mx) out.right = true;
          else if (tx0 > mx) out.left = true;
        }
        out.fire = false;
      }
    } else if (distToTargetX === DIST_CLOSE) {
      if (!b.goThing) {
        out.right = false;
        out.left = false;
      }
      out.down = true;
      out.fire = true;
      if (slot.ammo === 0) {
        if (!b.goThing) {
          out.right = false;
          out.left = false;
          if (tx0 < mx) out.right = true;
          else if (tx0 > mx) out.left = true;
        }
        out.down = false;
        out.fire = false;
      }
    } else if (distToTargetX === DIST_ROCK_THROW) {
      out.down = true;
      out.fire = true;
      if (slot.ammo === 0) {
        if (!b.goThing) {
          out.right = false;
          out.left = false;
          if (tx0 < mx) out.right = true;
          else if (tx0 > mx) out.left = true;
        }
        out.down = false;
        out.fire = false;
      }
    } else if (distToTargetX === DIST_FAR) {
      out.fire = true;
      if ((b.camper ?? 0) > 127 && !b.goThing) {
        out.up = false;
        out.down = true;
      }
    } else if (distToTargetX === DIST_VERY_FAR) {
      out.up = true;
      if (Math.floor(Math.random() * 2) === 0 || effId === 'minigun') {
        out.fire = true;
      }
      if ((b.camper ?? 0) > 0) {
        if (Math.floor(Math.random() * 250) === 0 && (bot.bodyAnimId ?? ANIM_ID.STAND) !== ANIM_ID.PRONE) {
          out.prone = true;
        }
        if (!b.goThing) {
          out.right = false;
          out.left = false;
          out.up = false;
          out.down = true;
        }
      }
    } else if (distToTargetX === DIST_TOO_FAR) {
      if (Math.floor(Math.random() * 4) === 0 || effId === 'minigun') {
        out.fire = true;
      }
      if ((b.camper ?? 0) > 0) {
        if (Math.floor(Math.random() * 300) === 0 && (bot.bodyAnimId ?? ANIM_ID.STAND) !== ANIM_ID.PRONE) {
          out.prone = true;
        }
        if (!b.goThing) {
          out.right = false;
          out.left = false;
          out.up = false;
          out.down = true;
        }
      }
    }

    // Move when target camps on action waypoint (AI.pas:257-268)
    const tCurWp = target.bot.currentWaypoint ?? 0;
    const tWpRaw = tCurWp > 0 && this.map.waypoints ? this.map.waypoints[tCurWp - 1] : undefined;
    const tWp = tWpRaw && tWpRaw.active !== false ? tWpRaw : undefined;
    if (!b.goThing && tWp && (tWp.action ?? 0) !== 0) {
      out.right = false;
      out.left = false;
      if (tx0 > mx) out.right = true;
      else if (tx0 < mx) out.left = true;
    }

    const botsDifficulty = this.config.botDifficulty ?? BOTS_DIFFICULTY;
    // Hide behind collider (AI.pas:271-289)
    if (botsDifficulty < 101 && (bot.colliderDistance ?? 255) < 255) {
      out.down = true;
      if ((b.camper ?? 0) > 0) {
        out.left = false;
        out.right = false;
        if (Math.floor(Math.random() * 4) === 0 || effId === 'minigun') {
          out.fire = true;
        }
      }
      if (bot.bodyAnimId === ANIM_ID.HANDS_UP_AIM && (bot.bodyAnimFrame ?? 1) !== 11) {
        out.fire = false;
      }
    }

    // If target behind collider and bot doesn't escape (AI.pas:305-314)
    if (
      botsDifficulty < 201 &&
      (target.colliderDistance ?? 255) < 255 &&
      (bot.colliderDistance ?? 255) > 254 &&
      (b.camper ?? 0) > 0
    ) {
      if (tx0 < mx) out.right = true;
      else if (tx0 > mx) out.left = true;
    }

    // Fists / Knife / Chainsaw melee rush (AI.pas:318-335)
    const targetSlot = this.getActiveSlot(target);
    const targetEffId: WeaponId = targetSlot.id === 'knife' && !target.hasKnife ? 'noweapon' : targetSlot.id;
    const botMelee = effId === 'noweapon' || effId === 'knife' || effId === 'chainsaw';
    const targetMelee = targetEffId === 'noweapon' || targetEffId === 'knife' || targetEffId === 'chainsaw';
    if (botMelee && (!targetMelee || target.y > bot.y)) {
      out.right = false;
      out.left = false;
      out.down = false;
      out.fire = true;
      if (tx0 > mx) out.right = true;
      else if (tx0 < mx) out.left = true;
    }

    // Y-Distance jet (AI.pas:338-342)
    const distToTargetY = this.checkDistance(my, ty0);
    if (!b.goThing && distToTargetY >= DIST_ROCK_THROW && my > ty0) {
      out.jet = true;
    }

    // Flee from FlameGod (AI.pas:345-353)
    if (target.bonus === 'flamegod') {
      out.right = false;
      out.left = false;
      if (tx0 < mx) out.right = true;
      else if (tx0 > mx) out.left = true;
    }

    // Realistic mode burst control (AI.pas:365-382)
    if (this.config.realistic) {
      if (effId !== 'minigun') {
        if ((bot.burstCount ?? 0) > 3) {
          out.fire = false;
          if (this.ticks % TICK_RATE === 0) bot.burstCount = 0;
        }
      } else if ((bot.burstCount ?? 0) > 30) {
        out.fire = false;
        if (this.ticks % TICK_RATE === 0) bot.burstCount = 0;
      }
    }

    if (bot.mountedGunId !== null) {
      out.right = false;
      out.left = false;
      out.up = false;
      out.down = false;
      out.fire = true;
    }

    // Grenade throw (AI.pas:394-412)
    const bCurWp = b.currentWaypoint ?? 0;
    const bWpRaw = bCurWp > 0 && this.map.waypoints ? this.map.waypoints[bCurWp - 1] : undefined;
    const bWp = bWpRaw && bWpRaw.active !== false ? bWpRaw : undefined;
    if (b.grenadeFreq > -1) {
      let gr = b.grenadeFreq;
      if (slot.ammo === 0 || slot.fireTimer > 125) gr = Math.trunc(gr / 2);
      if (bWp && (bWp.action ?? 0) !== 0) gr = Math.trunc(gr / 2);
      if (botsDifficulty < 100) gr = Math.trunc(gr / 2);
      if (
        botsDifficulty < 201 &&
        gr > 0 &&
        Math.floor(Math.random() * gr) === 0 &&
        distToTargetX < DIST_FAR &&
        bot.grenades > 0 &&
        ((distToTargetY < DIST_VERY_CLOSE && my > ty0) || my < ty0)
      ) {
        out.grenade = true;
      }
    }

    // Knife throw (AI.pas:415-421)
    if (bot.invulnTimer < 30 && effId === 'knife' && b.favPrimary === 'knife') {
      out.fire = false;
      out.dropWeapon = true;
    }

    // Aim lead & vertical compensation (AI.pas:423-478)
    let aimX = tx0 + target.vx * 10;
    const rawTargetY = ty0 + target.vy * 10;
    const spd = Math.max(1, wDef.speed);
    const arc = distToTargetX < DIST_FAR ? 0.5 : 1.75;
    const accErr = b.accuracy > 0 ? -b.accuracy + Math.floor(Math.random() * b.accuracy) : 0;
    let aimY =
      bot.mountedGunId !== null
        ? rawTargetY - (0.5 * distToTargetX) / 30 + accErr
        : rawTargetY - (arc * distToTargetX) / spd + accErr;

    if (botsDifficulty < 60 && (targetEffId === 'barrett' || targetEffId === 'ruger')) {
      const targetDef = getWeaponDef(targetEffId, this.config.realistic);
      const sniperDist = Math.round(Math.hypot(mx - aimX, my - rawTargetY));
      aimX = Math.round(aimX);
      aimY = Math.round(rawTargetY);
      const steps = Math.round((sniperDist / Math.max(1, targetDef.speed)) * 1.0);
      for (let sIdx = 0; sIdx < steps; sIdx++) {
        aimX += Math.round(target.vx);
        aimY += Math.round(target.vy);
      }
      if (slot.fireTimer < 3) {
        out.left = false;
        out.right = false;
        out.up = false;
        out.jet = false;
        out.grenade = false;
        out.reload = false;
        out.switchWeapon = false;
        out.dropWeapon = false;
        out.prone = false;
        out.down = true;
        const bAnim = bot.bodyAnimId ?? ANIM_ID.STAND;
        out.fire =
          bAnim === ANIM_ID.STAND ||
          bAnim === ANIM_ID.RECOIL ||
          bAnim === ANIM_ID.PRONE ||
          bAnim === ANIM_ID.SHOTGUN ||
          bAnim === ANIM_ID.BARRET ||
          bAnim === ANIM_ID.SMALL_RECOIL ||
          bAnim === ANIM_ID.AIM_RECOIL ||
          bAnim === ANIM_ID.HANDS_UP_RECOIL ||
          bAnim === ANIM_ID.AIM ||
          bAnim === ANIM_ID.HANDS_UP_AIM;
      }
    }

    if (this.config.realistic) {
      aimY -= (bot.burstCount ?? 0) * 3;
    }

    const shoulderY = my - (bot.prone ? 10 : bot.crouching ? 20 : 25);
    const botOrigin = bot.skeleton?.pos[15] ?? { x: mx, y: shoulderY };
    bot.aimAngle = Math.atan2(aimY - botOrigin.y, aimX - botOrigin.x);
    bot.facing = Math.cos(bot.aimAngle) >= 0 ? 1 : -1;
    if (out.fire) {
      out.fireJustPressed = slot.fireTimer <= 0;
    }
    if (out.up && bot.onGround) {
      out.jumpJustPressed = true;
    }
  }

  // Exact OpenSoldat shared/AI.pas:481-539 GoToThing
  private goToThing(
    bot: Player,
    tx: number,
    ty: number,
    holder?: Player,
    out?: InputState,
    skeleton?: ParticleSystemState
  ): void {
    if (!out) return;
    const m = { x: bot.x, y: bot.y };
    let targetX = tx;
    let targetY = ty;
    if (skeleton && skeleton.active[1] && skeleton.active[2]) {
      const p1 = skeleton.pos[1];
      const p2 = skeleton.pos[2];
      let pt = p2;
      if (p2.x > p1.x && m.x < p2.x) pt = p2;
      if (p2.x > p1.x && m.x > p1.x) pt = p1;
      if (p2.x < p1.x && m.x < p1.x) pt = p1;
      if (p2.x < p1.x && m.x > p2.x) pt = p2;
      targetX = pt.x;
      targetY = pt.y;
    }
    if (holder) targetY += 5;

    if (targetX >= m.x) {
      out.right = true;
      out.left = false;
    } else {
      out.left = true;
      out.right = false;
    }

    if (holder && bot.team !== 0) {
      const holdingFlag = this.flags.find((f) => f.carrierId === holder.id);
      if (bot.team === holder.team && (!holdingFlag || !holdingFlag.atHome)) {
        const dx = this.checkDistance(m.x, targetX);
        if (dx === DIST_TOO_CLOSE || dx === DIST_VERY_CLOSE) {
          out.right = false;
          out.left = false;
          out.down = true;
        }
        out.jet = holder.jetting;
      }
    }

    const dy = this.checkDistance(m.y, targetY);
    if (dy >= DIST_VERY_CLOSE && m.y > targetY) {
      out.jet = true;
    }
  }

  // OpenSoldat Waypoints.pas FindClosest (1-based index; 0 = none), improved to pick genuinely
  // closest active waypoint and respect optional pathNum when present on the map.
  private findClosestWaypoint(
    x: number,
    y: number,
    radius: number,
    currWaypoint: number,
    preferredPathNum?: number,
    excludeIdx = 0
  ): number {
    const waypoints = this.map.waypoints;
    if (!waypoints || waypoints.length === 0) return 0;
    let bestIdx = 0;
    let bestDist = radius;
    let bestAnyIdx = 0;
    let bestAnyDist = radius;
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      if (!wp || wp.active === false) continue;
      const wpIdx = i + 1;
      if (currWaypoint === wpIdx || excludeIdx === wpIdx) continue;
      const d = dist(x, y, wp.x, wp.y);
      if (d < bestAnyDist) {
        bestAnyDist = d;
        bestAnyIdx = wpIdx;
      }
      if (preferredPathNum !== undefined && wp.pathNum === preferredPathNum && d < bestDist) {
        bestDist = d;
        bestIdx = wpIdx;
      }
    }
    return bestIdx > 0 ? bestIdx : bestAnyIdx;
  }

  private hasActiveWaypointForPath(pathNum: number): boolean {
    const waypoints = this.map.waypoints;
    if (!waypoints || waypoints.length === 0) return false;
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      if (wp && wp.active !== false && wp.pathNum === pathNum) return true;
    }
    return false;
  }

  private resolveWaypointIndex(pickId: number): number {
    const waypoints = this.map.waypoints;
    if (!waypoints || waypoints.length === 0 || pickId <= 0) return 0;
    if (pickId >= 1 && pickId <= waypoints.length) {
      const direct = waypoints[pickId - 1];
      if (direct && direct.active !== false) return pickId;
    }
    const found = waypoints.findIndex((w) => w && w.active !== false && w.id === pickId);
    return found >= 0 ? found + 1 : 0;
  }

  private steerWithoutWaypoints(bot: Player, out: InputState): void {
    const b = bot.bot;
    let tx: number | undefined;
    let ty: number | undefined;

    if (this.config.mode === 'ctf' || this.config.mode === 'inf' || this.config.mode === 'htf') {
      if (bot.carryingFlag !== 0 || bot.carryingYellowFlag) {
        const homeFlag = this.flags.find((f) => f.team === bot.team);
        const homeSpawn = bot.team === 1 ? this.map.flagSpawns.alpha : this.map.flagSpawns.bravo;
        tx = homeFlag?.homeX ?? homeSpawn?.x;
        ty = homeFlag?.homeY ?? homeSpawn?.y;
      } else {
        const objFlag =
          this.config.mode === 'htf'
            ? this.flags[0]
            : this.flags.find((f) => f.team !== bot.team && f.team !== 0);
        if (objFlag) {
          tx = objFlag.x;
          ty = objFlag.y;
        }
      }
    }

    if (tx === undefined || ty === undefined) {
      let bestEnemy: Player | undefined;
      let bestDist = Infinity;
      const isTeam =
        this.config.mode === 'tm' ||
        this.config.mode === 'ctf' ||
        this.config.mode === 'inf' ||
        this.config.mode === 'htf';
      for (const p of this.players) {
        if (p.id === bot.id || !p.alive) continue;
        if (isTeam && bot.team !== 0 && p.team === bot.team) continue;
        if (p.bonus === 'predator' && p.carryingFlag === 0 && !p.carryingYellowFlag) continue;
        const d = dist(bot.x, bot.y, p.x, p.y);
        if (d < bestDist) {
          bestDist = d;
          bestEnemy = p;
        }
      }
      if (bestEnemy) {
        tx = bestEnemy.x;
        ty = bestEnemy.y;
      }
    }

    const moveStep = Math.hypot(bot.x - (bot.oldX ?? bot.x), bot.y - (bot.oldY ?? bot.y));
    if (moveStep < 1.5) {
      b.onePlaceCount = (b.onePlaceCount ?? 0) + 1;
    } else {
      b.onePlaceCount = 0;
    }
    if ((b.strafeTimer ?? 0) <= 0) {
      b.strafeDir = b.strafeDir >= 0 ? -1 : 1;
      b.strafeTimer = 90 + Math.floor(Math.random() * 90);
    } else {
      b.strafeTimer = (b.strafeTimer ?? 0) - 1;
    }

    const stuck = (b.onePlaceCount ?? 0) > 45;
    if (tx !== undefined && ty !== undefined && !stuck) {
      if (tx > bot.x + 12) out.right = true;
      else if (tx < bot.x - 12) out.left = true;
      if (ty < bot.y - 36) {
        out.up = bot.onGround;
        out.jet = true;
      }
    } else {
      if (stuck && (b.onePlaceCount ?? 0) > 90) {
        b.strafeDir = b.strafeDir >= 0 ? -1 : 1;
        b.onePlaceCount = 0;
      }
      if (b.strafeDir >= 0) out.right = true;
      else out.left = true;
      if (stuck) {
        out.up = true;
        out.jet = bot.jetFuel > 0;
      }
    }
    const dir = out.right ? 1 : out.left ? -1 : bot.facing;
    const shoulderY = bot.y - (bot.prone ? 10 : bot.crouching ? 20 : 25);
    bot.aimAngle = Math.atan2((ty ?? shoulderY) - shoulderY, (tx ?? bot.x + dir * 120) - bot.x);
    bot.facing = dir >= 0 ? 1 : -1;
  }

  // Exact OpenSoldat shared/AI.pas:541-1124 ControlBot
  private computeBotInput(bot: Player): InputState {
    const out = this.emptyInput();
    if (bot.dummy) return out;
    const b = bot.bot;
    const isTeam =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';

    // Preserve ThrowNade through THROW animation until frame > 35 (AI.pas:553-560, 1054-1056)
    out.grenade = bot.bodyAnimId === ANIM_ID.THROW && (bot.bodyAnimFrame ?? 1) <= 35 && bot.grenades > 0;

    const hasStandPoa = Boolean(getPoaAnimation(['stoi', 'stand']));
    const headHeightOf = (pl: Player): number => (pl.prone ? 10 : pl.crouching ? 16 : 19);
    const lookX = bot.skeleton?.pos[12]?.x ?? bot.x;
    const lookY =
      (hasStandPoa ? (bot.skeleton?.pos[12]?.y ?? bot.y - headHeightOf(bot)) : bot.y - headHeightOf(bot)) - 2;

    let seeClosest = false;
    let dBest = 999999;
    let target: Player | undefined;

    for (const p of this.players) {
      if (p.id === bot.id) continue;
      if (b.friend && p.name === b.friend) continue;
      if (p.bonus === 'predator' && p.carryingFlag === 0 && !p.carryingYellowFlag) continue;
      if (!p.alive && !(b.deadKill && (p.deadTime ?? 0) < 180)) continue;

      const spX = p.skeleton?.pos[12]?.x ?? p.x;
      let spY = hasStandPoa ? (p.skeleton?.pos[12]?.y ?? p.y - headHeightOf(p)) : p.y - headHeightOf(p);
      const dx0 = spX - lookX;
      const dy0 = spY - lookY;
      // Early-out before solid probe + raycast if outside 651px sight radius (+6px head-offset slack)
      if (dx0 * dx0 + dy0 * dy0 > 657 * 657) continue;

      if (isPointSolid(spX, spY, this.map.polys, false, p.team)) {
        spY += 6;
      }

      if (hasLineOfSight(lookX, lookY, spX, spY, this.map.polys, 651, true)) {
        const d2 = dist(lookX, lookY, spX, spY);
        if (this.config.mode === 'rambo' && p.holdingBow) {
          b.targetId = p.id;
          target = p;
          seeClosest = true;
          break;
        }
        if (dBest > d2) {
          if (this.config.mode === 'rambo' && !bot.holdingBow) {
            continue;
          }
          b.targetId = p.id;
          target = p;
          if (p.alive) dBest = d2;
          seeClosest = true;

          if (!p.alive) {
            out.grenade = false;
            out.dropWeapon = false;
          }
          // Exact AI.pas:617-620: closer teammate in LOS masks targets behind them
          if (isTeam && bot.team !== 0 && p.team === bot.team) {
            seeClosest = false;
          }
        }
      }
    }

    if (target && target.holdingBow) {
      b.pissedOff = 0;
    }
    if ((b.pissedOff ?? 0) === bot.id) {
      b.pissedOff = 0;
    }
    if ((b.pissedOff ?? 0) > 0) {
      const attacker = this.players.find((pl) => pl.id === b.pissedOff);
      if (!attacker || !attacker.alive || (isTeam && !this.config.friendlyFire && attacker.team === bot.team)) {
        b.pissedOff = 0;
      } else if (target && isTeam && this.config.friendlyFire && target.team !== bot.team) {
        b.pissedOff = 0;
      } else {
        const spX = attacker.skeleton?.pos[12]?.x ?? attacker.x;
        const spY = hasStandPoa ? (attacker.skeleton?.pos[12]?.y ?? attacker.y - headHeightOf(attacker)) : attacker.y - headHeightOf(attacker);
        if (hasLineOfSight(lookX, lookY, spX, spY, this.map.polys, 651, true)) {
          b.targetId = attacker.id;
          target = attacker;
          seeClosest = true;
        } else {
          b.pissedOff = 0;
        }
      }
    }

    // Carrying Alpha/Bravo flag while enemy holds none -> RunAway (AI.pas:663-672)
    let runAway = false;
    if (
      seeClosest &&
      target &&
      bot.carryingFlag !== 0 &&
      target.carryingFlag === 0 &&
      !target.carryingYellowFlag
    ) {
      seeClosest = false;
      runAway = true;
    }

    const waypoints = this.map.waypoints ?? [];
    const hasActiveWaypoints = waypoints.some((w) => w && w.active !== false);
    if (!seeClosest) {
      if (!b.goThing && bot.mountedGunId === null) {
        if (!hasActiveWaypoints) {
          this.steerWithoutWaypoints(bot, out);
        } else {
        const seekRadius = (b.currentWaypoint ?? 0) === 0 ? 350 : WAYPOINTSEEKRADIUS;
        b.oldWaypoint = b.currentWaypoint ?? 0;

        if ((b.nextWaypoint ?? 0) === 0) {
          const firstActive = waypoints.findIndex((w) => w && w.active !== false);
          b.nextWaypoint = firstActive >= 0 ? firstActive + 1 : 1;
        }
        const nextWp0 = waypoints[Math.min(waypoints.length - 1, Math.max(0, (b.nextWaypoint ?? 1) - 1))];
        let pathNum = nextWp0?.pathNum ?? 1;

        if (this.config.mode === 'ctf') {
          pathNum = bot.team;
          if (bot.carryingFlag !== 0) {
            pathNum = bot.team === 1 ? 2 : 1;
          }
        } else if (this.config.mode === 'htf') {
          pathNum = bot.team;
          if (bot.carryingYellowFlag) {
            pathNum = bot.team === 1 ? 2 : 1;
          }
        } else if (this.config.mode === 'inf') {
          pathNum = bot.team === 1 ? 1 : 2;
          if (bot.carryingFlag !== 0) {
            pathNum = bot.team === 1 ? 2 : 1;
          }
        }

        const effectivePathNum = this.hasActiveWaypointForPath(pathNum) ? pathNum : undefined;
        const k = this.findClosestWaypoint(
          bot.x,
          bot.y,
          seekRadius,
          b.currentWaypoint ?? 0,
          effectivePathNum
        );

        if (k > 0) {
          const wpK = waypoints[k - 1];
          if (
            wpK &&
            wpK.active !== false &&
            (effectivePathNum === undefined || effectivePathNum === wpK.pathNum || (b.currentWaypoint ?? 0) === 0)
          ) {
            b.currentWaypoint = k;
          }
        }

        // Far spawn recovery: if no waypoint is within 350px, walk/jet toward the closest active waypoint
        if ((b.currentWaypoint ?? 0) === 0) {
          const farIdx = this.findClosestWaypoint(bot.x, bot.y, Infinity, 0, effectivePathNum);
          if (farIdx > 0) {
            const farWp = waypoints[farIdx - 1];
            if (farWp && farWp.active !== false) {
              this.goToThing(bot, farWp.x, farWp.y, undefined, out);
              const shoulderY = bot.y - (bot.prone ? 10 : bot.crouching ? 20 : 25);
              bot.aimAngle = Math.atan2(farWp.y - shoulderY, farWp.x - bot.x);
              bot.facing = Math.cos(bot.aimAngle) >= 0 ? 1 : -1;
            }
          } else {
            this.steerWithoutWaypoints(bot, out);
          }
        }

        const curIdx = b.currentWaypoint ?? 0;
        if (curIdx > 0 && curIdx <= waypoints.length) {
          const curWp = waypoints[curIdx - 1];
          if (!curWp || curWp.active === false) {
            b.currentWaypoint = 0;
          } else {
            if (b.oldWaypoint !== curIdx) {
              const validConns = curWp.connections
                .map((cid) => this.resolveWaypointIndex(cid))
                .filter((idx) => idx > 0);
              if (validConns.length > 0) {
                const nextIdx = validConns[Math.floor(Math.random() * validConns.length)];
                b.nextWaypoint = nextIdx;
                const nwp = waypoints[nextIdx - 1];
                if (nwp && nwp.active !== false) {
                  const shoulderY = bot.y - (bot.prone ? 10 : bot.crouching ? 20 : 25);
                  bot.aimAngle = Math.atan2(nwp.y - shoulderY, nwp.x - bot.x);
                  bot.facing = Math.cos(bot.aimAngle) >= 0 ? 1 : -1;
                }
              } else {
                // Dead-end waypoint with no active outgoing connections: steer to another nearby waypoint
                const altIdx = this.findClosestWaypoint(
                  bot.x,
                  bot.y,
                  Infinity,
                  curIdx,
                  effectivePathNum
                );
                if (altIdx > 0) {
                  b.nextWaypoint = altIdx;
                  const awp = waypoints[altIdx - 1];
                  if (awp && awp.active !== false) {
                    this.goToThing(bot, awp.x, awp.y, undefined, out);
                  }
                }
              }
            }

            const nwp = waypoints[Math.min(waypoints.length - 1, Math.max(0, (b.nextWaypoint ?? 1) - 1))];
            if (nwp && nwp.active !== false && !out.left && !out.right && !out.up && !out.jet) {
              out.left = nwp.left;
              out.right = nwp.right;
              out.up = nwp.up;
              out.down = nwp.down;
              out.jet = nwp.jet;
            }

          const action = curWp.action ?? 0;
          const bravoFlag = this.flags.find((f) => f.team === 2);
          const allowWait =
            (this.config.mode === 'inf' && bot.team === 2 && Boolean(bravoFlag?.atHome) && bot.carryingFlag === 0) ||
            (this.config.mode === 'ctf' && bot.carryingFlag === 0) ||
            (this.config.mode !== 'inf' && this.config.mode !== 'ctf' && this.config.mode !== 'htf');
          const onePlace = b.onePlaceCount ?? 0;
          if (
            allowWait &&
            (action === 1 ||
              (action === 2 && onePlace < 60) ||
              (action === 3 && onePlace < 300) ||
              (action === 4 && onePlace < 600) ||
              (action === 5 && onePlace < 900) ||
              (action === 6 && onePlace < 1200))
          ) {
            out.left = false;
            out.right = false;
            out.up = false;
            out.down = false;
            out.jet = false;
            if (bot.mountedGunId === null && (b.camper ?? 0) > 0 && onePlace > 180) {
              out.down = true;
            }
          }

          if (runAway && (b.pissedOff ?? 0) > 0) {
            const attacker = this.players.find((pl) => pl.id === b.pissedOff);
            if (attacker && attacker.alive) {
              const slot = this.getActiveSlot(bot);
              const wDef = getWeaponDef(slot.id === 'knife' && !bot.hasKnife ? 'noweapon' : slot.id, this.config.realistic);
              const err = b.accuracy > 0 ? -b.accuracy + Math.floor(Math.random() * b.accuracy) : 0;
              const shoulderY = bot.y - (bot.prone ? 10 : bot.crouching ? 20 : 25);
              bot.aimAngle = Math.atan2(
                attacker.y - (1.75 * 100) / Math.max(1, wDef.speed) + err - shoulderY,
                attacker.x - bot.x
              );
              bot.facing = Math.cos(bot.aimAngle) >= 0 ? 1 : -1;
              out.fire = true;
            }
          }

          if (b.oldWaypoint === curIdx) b.waypointTime = (b.waypointTime ?? 0) + 1;
          else b.waypointTime = 0;

          if (action === 0) {
            if ((out.left || out.right) && !out.down) {
              const moveStep = Math.hypot(bot.x - (bot.oldX ?? bot.x), bot.y - (bot.oldY ?? bot.y));
              if (moveStep < 3) b.onePlaceCount = (b.onePlaceCount ?? 0) + 1;
              else b.onePlaceCount = 0;
            } else {
              b.onePlaceCount = 0;
            }
          } else {
            b.onePlaceCount = (b.onePlaceCount ?? 0) + 1;
          }

          if (action === 0 && (b.onePlaceCount ?? 0) > 90) {
            if (out.left && out.right) out.right = false;
            out.up = true;
          }

          const slot = this.getActiveSlot(bot);
          const holstered = bot.activeSlot === 'primary' ? bot.secondary : bot.primary;
          const effId: WeaponId = slot.id === 'knife' && !bot.hasKnife ? 'noweapon' : slot.id;
          const botsDifficulty = this.config.botDifficulty ?? BOTS_DIFFICULTY;
          if (
            botsDifficulty < 201 &&
            (effId === 'colt' || effId === 'noweapon' || effId === 'knife' || effId === 'chainsaw' || effId === 'law') &&
            holstered.id !== 'noweapon'
          ) {
            out.switchWeapon = true;
          }
          if (botsDifficulty < 201 && slot.ammo < 4 && slot.maxAmmo > 3) {
            out.reload = true;
          }
          if (
            Math.floor(Math.random() * 150) === 0 &&
            (bot.bodyAnimId === ANIM_ID.PRONE || bot.bodyAnimId === ANIM_ID.PRONE_MOVE)
          ) {
            out.prone = true;
          }
          if (action === 0 && (b.onePlaceCount ?? 0) > 180) {
            // Minimal wall-loop recovery for broken map waypoints without overriding AI.pas combat or jetpacking wildly
            const altIdx = this.findClosestWaypoint(
              bot.x,
              bot.y,
              Infinity,
              curIdx,
              effectivePathNum
            );
            b.currentWaypoint = 0;
            b.waypointTime = 0;
            b.onePlaceCount = 0;
            if (altIdx > 0) {
              b.nextWaypoint = altIdx;
            }
          }
          }
        }
        }
      }
    } else if (target) {
      const curIdx = b.currentWaypoint ?? 0;
      const curWp = curIdx > 0 ? waypoints[curIdx - 1] : undefined;
      if (curWp && curWp.active !== false && (curWp.action ?? 0) === 0) {
        b.currentWaypoint = 0;
      }

      this.simpleDecision(bot, target, out);

      if (curWp && (curWp.action ?? 0) === 1) {
        const campAllowed =
          (this.config.mode === 'inf' && bot.team === 2) ||
          (this.config.mode === 'ctf' && bot.carryingFlag === 0) ||
          (this.config.mode !== 'inf' && this.config.mode !== 'ctf');
        if (campAllowed) {
          out.left = false;
          out.right = false;
          out.up = false;
          out.down = false;
          out.jet = false;
        }
      }

      b.waypointTime = 0;

      if (this.config.botsChat !== false && (b.chatFreq ?? 0) > 0) {
        if (b.chatSeeEnemy && Math.floor(Math.random() * (115 * b.chatFreq!)) === 0) {
          this.pushChat(bot.name, bot.team, b.chatSeeEnemy, false);
        }
        if (Math.floor(Math.random() * (790 * b.chatFreq!)) === 0) {
          this.pushChat(bot.name, bot.team, `Die ${target.name}!`, false);
        }
      }
    }

    // Look for flags, Rambo bow, kits, or thrown combat knife within DIST_FAR (AI.pas:927-1033)
    let seeThing = false;
    const lookThingX = bot.skeleton?.pos[12]?.x ?? bot.x;
    const lookThingY =
      (hasStandPoa ? (bot.skeleton?.pos[12]?.y ?? bot.y - headHeightOf(bot)) : bot.y - headHeightOf(bot)) - 4;
    const ownFlag = this.flags.find((f) => f.team === bot.team);

    for (const flag of this.flags) {
      if (seeThing || flag.carrierId === bot.id) continue;
      if (flag.carrierId === null && (flag.interest ?? FLAG_INTEREST_TIME) <= 0) continue;
      const startX = flag.skeleton?.pos[2]?.x ?? flag.x;
      const startY = (flag.skeleton?.pos[2]?.y ?? flag.y - 16) - 5;
      const dfx = startX - lookThingX;
      const dfy = startY - lookThingY;
      if (dfx * dfx + dfy * dfy >= DIST_FAR * DIST_FAR) continue;
      if (hasLineOfSight(lookThingX, lookThingY, startX, startY, this.map.polys, 651, true)) {
        const d2 = Math.sqrt(dfx * dfx + dfy * dfy);
        if (d2 < DIST_FAR) {
          seeThing = true;
          if ((this.config.mode === 'ctf' || this.config.mode === 'inf') && flag.team === bot.team && flag.atHome) {
            seeThing = bot.carryingFlag !== 0;
          }
          if (
            (this.config.mode === 'ctf' || this.config.mode === 'inf') &&
            flag.team !== bot.team &&
            ownFlag &&
            !ownFlag.atHome
          ) {
            seeThing = false;
          }
          if (
            (this.config.mode === 'ctf' || this.config.mode === 'inf') &&
            flag.team !== bot.team &&
            flag.atHome &&
            d2 > DIST_CLOSE
          ) {
            seeThing = false;
          }
          if (seeThing) {
            if (flag.carrierId === null) {
              flag.interest = (flag.interest ?? FLAG_INTEREST_TIME) - 1;
            }
            b.goThing = true;
            const holder = flag.carrierId !== null ? this.players.find((pl) => pl.id === flag.carrierId) : undefined;
            this.goToThing(bot, flag.x, flag.y, holder, out, flag.skeleton);
            if (
              this.config.botsChat !== false &&
              (flag.team === 1 || flag.team === 2) &&
              (b.chatFreq ?? 0) > 0 &&
              Math.floor(Math.random() * (400 * b.chatFreq!)) === 0
            ) {
              this.pushChat(bot.name, bot.team, 'Flag!', false);
            }
          }
        }
      }
    }

    if (!seeThing) {
      for (const item of this.pickups) {
        if (!item.active) continue;
        const itemInterest = item.interest ?? (item.kind === 'bow' ? BOW_INTEREST_TIME : DEFAULT_INTEREST_TIME);
        if (itemInterest <= 0) continue;
        if (item.kind === 'medkit' && bot.health >= bot.maxHealth) continue;
        if (item.kind === 'grenades' && (bot.grenades >= bot.maxGrenades || (bot.hasClusters && bot.grenades > 0))) continue;
        if (item.kind === 'clusters') continue;
        const dix = item.x - lookThingX;
        const diy = item.y - 5 - lookThingY;
        const diSq = dix * dix + diy * diy;
        if (
          diSq < DIST_FAR * DIST_FAR &&
          hasLineOfSight(lookThingX, lookThingY, item.x, item.y - 5, this.map.polys, 651, true)
        ) {
          const d2 = Math.sqrt(diSq);
          let ok = true;
          if (
            (item.kind === 'medkit' || item.kind === 'grenades' || item.kind === 'flamegod' || item.kind === 'predator' || item.kind === 'berserker') &&
            runAway
          ) {
            ok = false;
          }
          if ((item.kind === 'flamegod' || item.kind === 'predator' || item.kind === 'berserker') && bot.bonus !== 'none') {
            ok = false;
          }
          if (item.kind === 'medkit' && bot.health < HURT_HEALTH && d2 < DIST_VERY_CLOSE) {
            ok = true;
          }
          if (item.kind === 'bow' && d2 < 30) {
            out.dropWeapon = true;
          }
          if (ok) {
            item.interest = itemInterest - 1;
            seeThing = true;
            b.goThing = true;
            this.goToThing(bot, item.x, item.y, undefined, out, item.skeleton);
            break;
          }
        }
      }
    }

    if (!seeThing) {
      for (const dw of this.droppedWeapons) {
        if (dw.weaponId !== 'knife') continue;
        const dwInterest = dw.interest ?? DEFAULT_INTEREST_TIME;
        if (dwInterest <= 0) continue;
        const dwx = dw.x - lookThingX;
        const dwy = dw.y - 5 - lookThingY;
        if (
          dwx * dwx + dwy * dwy < DIST_FAR * DIST_FAR &&
          hasLineOfSight(lookThingX, lookThingY, dw.x, dw.y - 5, this.map.polys, 651, true)
        ) {
          dw.interest = dwInterest - 1;
          seeThing = true;
          const activeSlot = this.getActiveSlot(bot);
          const effId: WeaponId = activeSlot.id === 'knife' && !bot.hasKnife ? 'noweapon' : activeSlot.id;
          if (effId === 'noweapon' && b.favPrimary === 'knife') {
            out.fire = false;
            b.targetId = -1;
          }
          b.goThing = true;
          this.goToThing(bot, dw.x, dw.y, undefined, out, dw.skeleton);
          break;
        }
      }
    }

    if (!seeThing) {
      b.goThing = false;
    }

    // Run away from active frag grenade (AI.pas:1035-1051)
    if ((this.config.botDifficulty ?? BOTS_DIFFICULTY) < 201) {
      for (const bul of this.bullets) {
        if (
          bul.style === 'fragnade' &&
          dist(bul.x, bul.y, bot.x, bot.y) < FRAGGRENADE_EXPLOSION_RADIUS * 1.4
        ) {
          if (bul.x > bot.x) {
            out.left = true;
            out.right = false;
          } else {
            out.right = true;
            out.left = false;
          }
        }
      }
    }

    if (bot.bodyAnimId === ANIM_ID.THROW && (bot.bodyAnimFrame ?? 1) > 35) {
      out.grenade = false;
    }

    b.waypointTimeoutCounter = (b.waypointTimeoutCounter ?? WAYPOINT_TIMEOUT_SMALL) - 1;
    if (b.waypointTimeoutCounter < 0) {
      b.currentWaypoint = b.oldWaypoint ?? 0;
      b.waypointTimeoutCounter = WAYPOINT_TIMEOUT_SMALL;
      out.left = false;
      out.right = false;
      out.down = false;
      out.jet = false;
      out.fire = false;
      out.up = true;
    }

    if ((b.waypointTime ?? 0) > WAYPOINT_TIMEOUT_BIG) {
      out.left = false;
      out.right = false;
      out.up = false;
      out.down = false;
      out.jet = false;
      out.fire = false;
      b.currentWaypoint = 0;
      b.goThing = false;
      b.waypointTime = 0;
    }

    // Fall damage save (AI.pas:1077-1083)
    if (bot.vy > 3.35) b.fallSave = 1;
    if (bot.vy < 1.35) b.fallSave = 0;
    if ((b.fallSave ?? 0) > 0) out.jet = true;

    if (Math.floor(Math.random() * 190) === 0) {
      b.pissedOff = 0;
    }

    // Exact AI.pas:1097-1115 stationary M2 burst fire & slight aim jitter
    if (bot.mountedGunId !== null) {
      b.onePlaceCount = (b.onePlaceCount ?? 0) + 1;
      const op = b.onePlaceCount;
      if (
        (op > 120 && op < 220) ||
        (op > 350 && op < 620) ||
        (op > 700 && op < 740) ||
        (op > 900 && op < 1100) ||
        (op > 1300 && op < 1500)
      ) {
        out.fire = true;
        const j = (Math.random() < 0.5 ? 1 : -1) * Math.floor(Math.random() * 4) * 0.015;
        bot.aimAngle += j;
      }
      if (op > 1500) b.onePlaceCount = 0;
    }

    if (
      this.config.botsChat !== false &&
      (b.chatFreq ?? 0) > 0 &&
      b.chatWinning &&
      Math.floor(Math.random() * (b.chatFreq! * 150)) === 0
    ) {
      const top = [...this.players].sort((a, c) => c.kills - a.kills || a.deaths - c.deaths)[0];
      if (top?.id === bot.id) {
        this.pushChat(bot.name, bot.team, b.chatWinning, false);
      }
    }

    if (out.up && bot.onGround) {
      out.jumpJustPressed = true;
    }
    return out;
  }

  private getAttenuation(x: number, y: number): number {
    const d = dist(this.camera.x, this.camera.y, x, y);
    return clamp(1 - d / SOUND_MAXDIST, 0, 1);
  }

  private showBigMessage(text: string, subtext: string | undefined, color: string, duration = 120): void {
    this.bigMessage = { id: this.nextId++, text, subtext, color, timer: duration, maxTimer: duration };
  }

  public getHudSnapshot(): HudSnapshot {
    const me = this.getMyPlayer() ?? this.players[0];
    const slot = me ? this.getActiveSlot(me) : this.makeSlot('ak74');
    const wDef = getWeaponDef(slot.id, this.config.realistic);

    const sorted = [...this.players].sort((a, b) => {
      if (this.config.mode === 'ctf' || this.config.mode === 'inf' || this.config.mode === 'htf') {
        return b.captures - a.captures || b.kills - a.kills || a.deaths - b.deaths;
      }
      return b.kills - a.kills || a.deaths - b.deaths;
    });

    const alphaFlag = this.flags.find((f) => f.team === 1);
    const bravoFlag = this.flags.find((f) => f.team === 2);
    const disabledSet = new Set(this.config.disabledWeapons ?? []);
    const advanceReq = Math.max(1, this.config.advanceAmount ?? 2);
    const advanceWeapons =
      !this.config.advanceMode || (me && me.kills >= advanceReq)
        ? PRIMARY_WEAPON_IDS.filter((w) => !disabledSet.has(w))
        : [];

    return {
      phase: this.phase,
      mode: this.config.mode,
      mapId: this.map.id,
      mapName: this.map.name,
      realistic: this.config.realistic,
      survival: this.config.survival,
      advanceMode: Boolean(this.config.advanceMode),
      friendlyFire: this.config.friendlyFire,
      stationaryGunsEnabled: this.config.stationaryGunsEnabled,
      survivalRound: this.survivalRound,
      timeLeftSec: Math.ceil(this.timeLeftTicks / TICK_RATE),
      timeLimitSec: this.config.timeLimitSec,
      scoreLimit: this.config.scoreLimit,
      alphaScore: this.alphaScore,
      bravoScore: this.bravoScore,
      charlieScore: this.charlieScore,
      deltaScore: this.deltaScore,
      leaderName: sorted[0]?.name ?? '-',
      leaderScore: sorted[0]?.kills ?? 0,
      player: {
        id: me?.id ?? -1,
        name: me?.name ?? this.config.playerName,
        team: me?.team ?? 0,
        alive: me?.alive ?? false,
        respawnTimer: me ? Math.ceil(me.respawnTimer / TICK_RATE) : 0,
        health: Math.max(0, Math.ceil(me?.health ?? 0)),
        maxHealth: me?.maxHealth ?? (this.config.realistic ? REALISTIC_HEALTH : DEFAULT_HEALTH),
        vest: Math.max(0, Math.ceil(me?.vest ?? 0)),
        maxVest: me?.maxVest ?? DEFAULT_VEST,
        jetFuel: Math.round(me?.jetFuel ?? 0),
        maxJetFuel: me?.maxJetFuel ?? (this.map.jetAmount ?? 0),
        grenades: me?.grenades ?? 0,
        hasClusters: me?.hasClusters ?? false,
        activeSlot: me?.activeSlot ?? 'primary',
        weaponId: slot.id,
        weaponName: wDef.name,
        ammo: slot.ammo,
        maxAmmo: slot.maxAmmo,
        reloading: slot.reloadTimer > 0 || (slot.id === 'spas12' && me?.bodyAnimId === ANIM_ID.RELOAD),
        reloadProgress:
          slot.id === 'spas12' && me?.bodyAnimId === ANIM_ID.RELOAD
            ? Math.min(1, Math.max(0, ((me.bodyAnimFrame ?? 1) - 1) / 13))
            : slot.reloadMax > 0
              ? 1 - slot.reloadTimer / slot.reloadMax
              : 1,
        fireCooldownRatio: wDef.fireInterval > 0 ? Math.max(0, Math.min(1, slot.fireTimer / wDef.fireInterval)) : 0,
        primaryId: me?.selectedPrimaryId ?? this.config.primaryWeapon,
        secondaryId: me?.selectedSecondaryId ?? this.config.secondaryWeapon,
        advanceWeapons,
        bonus: me?.bonus ?? 'none',
        bonusTimer: me ? Math.ceil(me.bonusTimer / TICK_RATE) : 0,
        carryingFlag: me?.carryingFlag ?? 0,
        carryingYellowFlag: me?.carryingYellowFlag ?? false,
        holdingBow: me?.holdingBow ?? false,
        hasKnife: me?.hasKnife ?? true,
        mountedGun: me?.mountedGunId !== null && me?.mountedGunId !== undefined,
        m2Heat:
          me && me.mountedGunId !== null
            ? Math.min(1, (this.stationaryGuns.find((g) => g.id === me.mountedGunId)?.heat ?? 0) / M2GUN_OVERHEAT)
            : 0,
        m2Overheated:
          me && me.mountedGunId !== null
            ? Boolean(this.stationaryGuns.find((g) => g.id === me.mountedGunId)?.overheated)
            : false,
        kills: me?.kills ?? 0,
        deaths: me?.deaths ?? 0,
      },
      htfTimerSec: Math.ceil(this.htfTimer / TICK_RATE),
      sniperLine: this.svSniperLine && this.uiSniperLine,
      spectating: this.isSpectating(),
      spectateTargetId: this.spectateTargetId,
      spectateTargetName: this.isSpectating()
        ? (this.getSpectateFollowTarget()?.name ?? '-')
        : undefined,
      spectatePanned: Math.abs(this.spectatePanX) > 2 || Math.abs(this.spectatePanY) > 2,
      wmChecksum: createWMChecksum(this.config.realistic),
      scoreboard: sorted.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        kills: p.kills,
        deaths: p.deaths,
        captures: p.captures,
        isBot: p.isBot,
        isMe: p.id === this.myPlayerId,
        alive: p.alive,
      })),
      killFeed: this.killFeed,
      chatMessages: this.chatMessages,
      bigMessage: this.bigMessage,
      weaponMenuOpen: this.weaponMenuOpen,
      scoreboardOpen: this.scoreboardOpen,
      winnerText: this.winnerText,
      winnerTeam: this.winnerTeam,
      flagStatus: {
        alphaHome: alphaFlag?.atHome ?? true,
        alphaCarried: alphaFlag?.carrierId !== null && alphaFlag !== undefined,
        bravoHome: bravoFlag?.atHome ?? true,
        bravoCarried: bravoFlag?.carrierId !== null && bravoFlag !== undefined,
        htfCarrierTeam: (() => {
          const yf = this.flags.find((f) => f.team === 0 && f.carrierId !== null);
          if (!yf) return 0;
          return this.players.find((pl) => pl.id === yf.carrierId)?.team ?? 0;
        })(),
      },
    };
  }

  public startVote(kind: 'map' | 'kick' | 'restart', target?: string): void {
    const me = this.getMyPlayer();
    const voter = me?.name ?? this.config.playerName;
    const needed = DEFAULT_VOTE_PERCENT;

    if (kind === 'restart') {
      this.pushChat('SERVER', 0, `${voter} voted to restart match (100% >= ${needed}%).`, true);
      this.startMatch();
      return;
    }

    if (kind === 'map' && target) {
      const found = MAPS.find(
        (m) => m.id.toLowerCase() === target.toLowerCase() || m.name.toLowerCase() === target.toLowerCase()
      );
      if (!found) {
        this.pushChat('SERVER', 0, `Map not found (${target})`, true);
        return;
      }
      this.pushChat('SERVER', 0, `${voter} voted for map ${found.name} (100% >= ${needed}%).`, true);
      this.startMatch({ mapId: found.id });
      return;
    }

    if (kind === 'kick' && target) {
      const numId = parseInt(target, 10);
      const victim =
        String(numId) === target
          ? this.players.find((p) => p.id === numId && p.id !== this.myPlayerId)
          : this.players.find((p) => p.name.toLowerCase() === target.toLowerCase() && p.id !== this.myPlayerId);
      if (!victim) {
        this.pushChat('SERVER', 0, `Player not found (${target})`, true);
        return;
      }
      this.players = this.players.filter((p) => p.id !== victim.id);
      this.pushChat('SERVER', 0, `${voter} voted to kick ${victim.name} (100% >= ${needed}%).`, true);
      this.emitHud();
    }
  }

  private checkSurvivalRoundEnd(): void {
    const alive = this.players.filter((p) => p.alive);
    const isTeam =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';

    if (isTeam) {
      const teamAlive: Record<1 | 2 | 3 | 4, boolean> = {
        1: alive.some((p) => p.team === 1),
        2: alive.some((p) => p.team === 2),
        3: alive.some((p) => p.team === 3),
        4: alive.some((p) => p.team === 4),
      };
      const aliveTeams = ([1, 2, 3, 4] as const).filter((t) => teamAlive[t]);
      if (aliveTeams.length <= 1) {
        // Exact Sprites.pas:2135-2190: SURVIVAL_RESPAWNTIME (300 ticks) and mode-specific points
        this.survivalResetTimer = SURVIVAL_RESPAWNTIME;
        sound.playRoar(1);
        if (this.config.mode === 'ctf') {
          if (teamAlive[1]) this.alphaScore++;
          if (teamAlive[2]) this.bravoScore++;
        } else if (this.config.mode === 'inf') {
          if (teamAlive[1]) this.alphaScore += this.config.infRedAward ?? INF_REDAWARD;
          const alphaCount = this.players.filter((pl) => pl.team === 1).length;
          const bravoCount = this.players.filter((pl) => pl.team === 2).length;
          if (alphaCount > bravoCount) {
            this.alphaScore -= 5 * (alphaCount - bravoCount);
          }
          if (this.alphaScore < 0) this.alphaScore = 0;
        }
        for (const pl of alive) {
          this.applyBodyAnim(pl, ANIM_ID.VICTORY, 1);
        }
      }
    } else if (alive.length <= 1) {
      this.survivalResetTimer = SURVIVAL_RESPAWNTIME;
      sound.playRoar(1);
    }
  }

  public throwFlag(p: Player): void {
    // Exact Sprites.pas:4656-4753 TSprite.ThrowFlag
    if (p.bodyAnimId === ANIM_ID.ROLL || p.bodyAnimId === ANIM_ID.ROLL_BACK) return;
    const targetTeam = p.carryingYellowFlag ? 0 : p.carryingFlag;
    if (targetTeam === 0 && !p.carryingYellowFlag) return;
    const flag = this.flags.find((f) => f.team === targetTeam && f.carrierId === p.id);
    if (!flag) return;

    const cdX = Math.cos(p.aimAngle) * FLAGTHROW_POWER;
    const cdY = Math.sin(p.aimAngle) * FLAGTHROW_POWER;
    const bOffX = cdX * 5;
    const bOffY = cdY * 5;
    const bx = cdX + p.vx;
    const by = cdY + p.vy;
    const diffX = bOffX + bx;
    const diffY = bOffY + by;

    // PolyMap.pas:571-591 CollisionTest(IsFlag=True)
    const flagCollisionTest = (px: number, py: number): boolean => {
      for (const poly of this.map.polys) {
        if (
          poly.type === 'onlyBullets' ||
          poly.type === 'onlyPlayers' ||
          poly.type === 'background' ||
          poly.type === 'alphaPlayers' ||
          poly.type === 'bravoPlayers' ||
          poly.type === 'yellowPlayers' ||
          poly.type === 'greenPlayers' ||
          poly.type === 'backgroundWall' ||
          poly.type === 'backgroundTransition'
        ) {
          continue;
        }
        if (pointInPoly(px, py, poly.points)) return true;
      }
      return false;
    };

    // PolyMap.pas:686-705 RayCast(Player=False, Flag=True, Bullet=False)
    const flagRayCast = (ax: number, ay: number, ex: number, ey: number): boolean => {
      if (Math.hypot(ex - ax, ey - ay) > 200) return true;
      for (const poly of this.map.polys) {
        if (
          poly.type === 'background' ||
          poly.type === 'backgroundWall' ||
          poly.type === 'backgroundTransition' ||
          poly.type === 'onlyBullets' ||
          poly.type === 'onlyPlayers' ||
          poly.type === 'alphaBullets' ||
          poly.type === 'alphaPlayers' ||
          poly.type === 'bravoBullets' ||
          poly.type === 'bravoPlayers' ||
          poly.type === 'yellowBullets' ||
          poly.type === 'yellowPlayers' ||
          poly.type === 'greenBullets' ||
          poly.type === 'greenPlayers' ||
          poly.type === 'flaggerCollides' ||
          poly.type === 'nonFlaggerCollides' ||
          poly.type === 'nonFlaggerCollides23'
        ) {
          continue;
        }
        if (pointInPoly(ax, ay, poly.points)) return true;
        const pts = poly.points;
        for (let k = 0; k < pts.length; k++) {
          const c = pts[k];
          const d = pts[(k + 1) % pts.length];
          if (segmentIntersect(ax, ay, ex, ey, c.x, c.y, d.x, d.y)) return true;
        }
      }
      return false;
    };

    const rayOrigin = p.skeleton?.pos[15] ?? { x: p.x, y: p.y - 16 };
    if (flag.skeleton && flag.skeleton.pos.length >= 5) {
      const baseLookX = flag.skeleton.pos[1].x + diffX;
      const baseLookY = flag.skeleton.pos[1].y + diffY;
      if (
        flagCollisionTest(baseLookX - 10, baseLookY - 8) ||
        flagCollisionTest(baseLookX + 10, baseLookY - 8) ||
        flagCollisionTest(baseLookX - 10, baseLookY + 8) ||
        flagCollisionTest(baseLookX + 10, baseLookY + 8) ||
        flagRayCast(rayOrigin.x, rayOrigin.y, flag.skeleton.pos[2].x + diffX, flag.skeleton.pos[2].y + diffY) ||
        flagRayCast(rayOrigin.x, rayOrigin.y, flag.skeleton.pos[3].x + diffX, flag.skeleton.pos[3].y + diffY) ||
        flagRayCast(rayOrigin.x, rayOrigin.y, flag.skeleton.pos[4].x + diffX, flag.skeleton.pos[4].y + diffY)
      ) {
        return;
      }
      for (let j = 1; j <= 4; j++) {
        flag.skeleton.pos[j].x += bOffX + bx;
        flag.skeleton.pos[j].y += bOffY + by;
        flag.skeleton.oldPos[j].x = flag.skeleton.pos[j].x - bx;
        flag.skeleton.oldPos[j].y = flag.skeleton.pos[j].y - by;
      }
      // Spin effect (Sprites.pas:4724-4728)
      const bLen = Math.hypot(-by, bx);
      if (bLen > 1e-8) {
        const sx = (-by / bLen) * p.facing;
        const sy = (bx / bLen) * p.facing;
        flag.skeleton.pos[1].x -= sx;
        flag.skeleton.pos[1].y -= sy;
        flag.skeleton.pos[2].x += sx;
        flag.skeleton.pos[2].y += sy;
      }
      flag.x = flag.skeleton.pos[1].x;
      flag.y = flag.skeleton.pos[1].y;
    } else {
      const lookX = flag.x + diffX;
      const lookY = flag.y + diffY;
      if (
        flagCollisionTest(lookX - 10, lookY - 8) ||
        flagCollisionTest(lookX + 10, lookY - 8) ||
        flagCollisionTest(lookX - 10, lookY + 8) ||
        flagCollisionTest(lookX + 10, lookY + 8) ||
        flagRayCast(rayOrigin.x, rayOrigin.y, lookX, lookY)
      ) {
        return;
      }
      flag.x = lookX;
      flag.y = lookY;
    }

    flag.carrierId = null;
    flag.staticType = false;
    flag.vy = by;
    flag.dropTimer = FLAG_TIMEOUT;
    flag.bgStatus = BACKGROUND_TRANSITION;
    flag.bgPolyIdx = BACKGROUND_POLY_UNKNOWN;
    p.carryingFlag = 0;
    p.carryingYellowFlag = false;
    p.flagGrabCooldown = 15; // Sprites.pas:4733 SECOND div 4
  }

  public selfKill(): void {
    const me = this.getMyPlayer();
    if (!me || !me.alive || this.phase !== 'playing') return;
    me.vest = 0;
    this.applyDamage(me, 150, me.id, 'knife', 'chest', me.x, me.y - 16, false);
    if (me.kills > 0) me.kills--;
  }

  public pushChat(author: string, team: TeamId, text: string, isSystem = false): void {
    this.chatMessages.push({
      id: this.nextId++,
      author,
      team,
      text,
      isSystem,
      timestamp: performance.now(),
    });
    const chatCap = Math.max(0, Math.min(50, this.config.chatLength ?? 6));
    this.chatMessages = chatCap === 0 ? [] : this.chatMessages.slice(-chatCap);
    this.emitHud();
  }

  public sendChatOrCommand(raw: string): void {
    const text = raw.trim();
    if (!text) return;
    const me = this.getMyPlayer();

    if (!text.startsWith('/')) {
      if (me) {
        this.pushChat(me.name, me.team, text.slice(0, 80), false);
      }
      return;
    }

    const parts = text.slice(1).split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ');

    const isTeamMode =
      this.config.mode === 'tm' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'inf' ||
      this.config.mode === 'htf';

    const findTargets = (query: string): Player[] => {
      if (!query) return [];
      const q = query.toLowerCase();
      const numId = parseInt(query, 10);
      if (String(numId) === query) {
        const byId = this.players.find((p) => p.id === numId);
        return byId ? [byId] : [];
      }
      return this.players.filter((p) => p.name.toLowerCase() === q);
    };

    switch (cmd) {
      case 'kill':
        if (me && me.alive && this.phase === 'playing') {
          me.vest = 0;
          this.applyDamage(me, 150, me.id, 'knife', 'chest', me.x, me.y - 16, false);
          if (me.kills > 0) me.kills--;
        }
        break;
      case 'brutalkill':
        if (me && me.alive && this.phase === 'playing') {
          me.vest = 0;
          this.applyDamage(me, 3423, me.id, 'knife', 'chest', me.x, me.y - 16, true);
          if (me.kills > 0) me.kills--;
        }
        break;
      case 'tabac':
        if (me && me.alive) {
          me.idleRandom = 0;
          me.idleTime = 1;
        }
        break;
      case 'smoke':
        if (me && me.alive) {
          me.idleRandom = 1;
          me.idleTime = 1;
        }
        break;
      case 'takeoff':
        if (me && me.alive) {
          me.idleRandom = 4;
          me.idleTime = 1;
        }
        break;
      case 'victory':
        if (me && me.alive) {
          me.idleRandom = 5;
          me.idleTime = 1;
        }
        break;
      case 'piss':
        if (me && me.alive) {
          me.idleRandom = 6;
          me.idleTime = 1;
        }
        break;
      case 'mercy':
        if (me && me.alive) {
          me.idleRandom = 7;
          me.idleTime = 1;
          if (me.kills > 0) me.kills--;
        }
        break;
      case 'pwn':
        if (me && me.alive) {
          me.idleRandom = 8;
          me.idleTime = 1;
        }
        break;
      case 'pkill': {
        for (const t of findTargets(arg)) {
          if (t.alive) {
            t.vest = 0;
            this.applyDamage(t, 3430, t.id, 'knife', 'chest', t.x, t.y - 16, true);
            this.pushChat('SERVER', 0, `${t.name} killed by admin`, true);
          }
        }
        break;
      }
      case 'restart':
        this.startMatch();
        break;
      case 'pause':
        this.setPaused(true);
        break;
      case 'unpause':
        this.setPaused(false);
        break;
      case 'map': {
        const found = MAPS.find((m) => m.id.toLowerCase() === arg.toLowerCase() || m.name.toLowerCase() === arg.toLowerCase());
        if (found) {
          this.startMatch({ mapId: found.id });
        } else {
          this.pushChat('SERVER', 0, `Map not found (${arg})`, true);
        }
        break;
      }
      case 'nextmap':
        this.nextMap();
        break;
      case 'say':
        if (arg) this.pushChat('SERVER', 0, arg.slice(0, 80), true);
        break;
      case 'info': {
        const modeNames: Record<string, string> = {
          dm: 'Deathmatch',
          pm: 'Pointmatch',
          tm: 'Teammatch',
          ctf: 'Capture the Flag',
          rambo: 'Rambomatch',
          inf: 'Infiltration',
          htf: 'Hold the Flag',
        };
        this.pushChat('SERVER', 0, `Gamemode: ${modeNames[this.config.mode] ?? this.config.mode} | Timelimit: ${Math.round(this.config.timeLimitSec / 60)}`, true);
        break;
      }
      case 'listplayers':
        this.pushChat('SERVER', 0, '[ TYPE] Player name              (K/D) [Team]', true);
        this.pushChat('SERVER', 0, '---------------------------------------------', true);
        for (const p of this.players) {
          const pType = (p.isBot ? ' BOT ' : 'HUMAN').padEnd(5, ' ');
          const pName = p.name.padEnd(24, ' ');
          this.pushChat('SERVER', 0, `[${pType}] ${pName} (${p.kills}/${p.deaths}) [${p.team}]`, true);
        }
        break;
      case 'addbot':
      case 'addbot1':
      case 'addbot2':
      case 'addbot3':
      case 'addbot4': {
        const loaded = getLoadedBots();
        if (loaded.length === 0) {
          this.pushChat('SERVER', 0, 'No .bot files loaded.', true);
          break;
        }
        const bots = this.players.filter((p) => p.isBot);
        if (bots.length >= 31) break;
        const explicitTeam: TeamId =
          cmd === 'addbot1'
            ? 1
            : cmd === 'addbot2'
              ? 2
              : cmd === 'addbot3'
                ? this.config.mode === 'tm' ? 3 : 1
                : cmd === 'addbot4'
                  ? this.config.mode === 'tm' ? 4 : 2
                  : isTeamMode
                    ? (() => {
                        const teams: (1 | 2 | 3 | 4)[] = this.config.mode === 'tm' ? [1, 2, 3, 4] : [1, 2];
                        let best = teams[0];
                        for (const t of teams) {
                          if (this.players.filter((p) => p.team === t).length < this.players.filter((p) => p.team === best).length) {
                            best = t;
                          }
                        }
                        return best;
                      })()
                    : 0;
        const matchIdx = arg ? loaded.findIndex((b) => b.name.toLowerCase() === arg.toLowerCase()) : -1;
        const bot = this.spawnBot(matchIdx >= 0 ? matchIdx : bots.length, explicitTeam);
        if (bot) {
          const joinMsg =
            bot.team === 1
              ? `${bot.name} has joined alpha team`
              : bot.team === 2
                ? `${bot.name} has joined bravo team`
                : bot.team === 3
                  ? `${bot.name} has joined charlie team`
                  : bot.team === 4
                    ? `${bot.name} has joined delta team`
                    : `${bot.name} has joined the game.`;
          this.pushChat('SERVER', 0, joinMsg, true);
        }
        break;
      }
      case 'kick': {
        for (const t of findTargets(arg)) {
          if (t.id !== this.myPlayerId) {
            this.players = this.players.filter((pl) => pl.id !== t.id);
            this.pushChat('SERVER', 0, `${t.name} has been kicked from console`, true);
          }
        }
        break;
      }
      case 'setteam1':
      case 'setteam2':
      case 'setteam3':
      case 'setteam4': {
        const tId: TeamId =
          cmd === 'setteam1' ? 1 : cmd === 'setteam2' ? 2 : cmd === 'setteam3' ? 3 : 4;
        if ((tId === 3 || tId === 4) && this.config.mode !== 'tm') break;
        for (const t of findTargets(arg)) {
          t.team = tId;
          if (this.config.teamColors !== false) {
            t.shirtColor =
              tId === 1
                ? TEAM_SHIRT_ALPHA
                : tId === 2
                  ? TEAM_SHIRT_BRAVO
                  : tId === 3
                    ? TEAM_SHIRT_CHARLIE
                    : TEAM_SHIRT_DELTA;
          }
          if (t.id === this.myPlayerId) this.config.playerTeam = tId;
          this.placeAtSpawn(t);
        }
        break;
      }
      case 'sv_gamemode': {
        const idx = parseInt(arg, 10);
        const modes = ['dm', 'pm', 'tm', 'ctf', 'rambo', 'inf', 'htf'] as const;
        if (idx >= 0 && idx < modes.length) {
          const nextMode = modes[idx];
          const defaultLimits: Record<GameMode, number> = {
            dm: 30,
            pm: 30,
            tm: 60,
            ctf: 10,
            rambo: 30,
            inf: 90,
            htf: 80,
          };
          const savedLimit = this.config.modeScoreLimits?.[nextMode];
          this.startMatch({
            mode: nextMode,
            scoreLimit: savedLimit !== undefined ? savedLimit : defaultLimits[nextMode],
          });
        }
        break;
      }
      case 'sv_realisticmode':
        if (arg === '0' || arg === '1') {
          this.startMatch({ realistic: arg === '1' });
        }
        break;
      case 'sv_survivalmode':
        if (arg === '0' || arg === '1') {
          this.startMatch({ survival: arg === '1' });
        }
        break;
      case 'sv_advancemode':
        if (arg === '0' || arg === '1') {
          this.startMatch({ advanceMode: arg === '1' });
        }
        break;
      case 'sv_friendlyfire':
        if (arg === '0' || arg === '1') {
          this.config.friendlyFire = arg === '1';
        }
        break;
      case 'sv_respawntime': {
        const ticks = parseInt(arg, 10);
        if (!Number.isNaN(ticks) && ticks >= 0 && ticks <= 9999) {
          this.config.respawnTimeSec = ticks / TICK_RATE;
        }
        break;
      }
      case 'sv_respawntime_minwave': {
        const ticks = parseInt(arg, 10);
        if (!Number.isNaN(ticks) && ticks >= 0 && ticks <= 9999) {
          this.config.respawnMinWaveSec = ticks / TICK_RATE;
          this.updateWaveRespawnTime();
        }
        break;
      }
      case 'sv_respawntime_maxwave': {
        const ticks = parseInt(arg, 10);
        if (!Number.isNaN(ticks) && ticks >= 0 && ticks <= 9999) {
          this.config.respawnMaxWaveSec = ticks / TICK_RATE;
          this.updateWaveRespawnTime();
        }
        break;
      }
      case 'sv_bonus_frequency': {
        const val = parseInt(arg, 10);
        if (val >= 0 && val <= 5) {
          this.svBonusFrequency = val;
          this.config.bonusFrequency = val;
        }
        break;
      }
      case 'sv_stationaryguns':
        if (arg === '0' || arg === '1') {
          this.startMatch({ stationaryGunsEnabled: arg === '1' });
        }
        break;
      case 'sv_sniperline':
        if (arg === '0' || arg === '1') {
          this.svSniperLine = arg === '1';
          this.config.sniperLine = this.svSniperLine;
        }
        break;
      case 'ui_sniperline':
        if (arg === '0' || arg === '1') {
          this.uiSniperLine = arg === '1';
          this.config.uiSniperLine = this.uiSniperLine;
        }
        break;
      case 'r_animations':
        if (arg === '0' || arg === '1') {
          this.config.animations = arg === '1';
          this.emitHud();
        }
        break;
      case 'sv_dm_limit':
      case 'sv_pm_limit':
      case 'sv_tm_limit':
      case 'sv_ctf_limit':
      case 'sv_rm_limit':
      case 'sv_inf_limit':
      case 'sv_htf_limit': {
        const n = parseInt(arg, 10);
        if (!Number.isNaN(n) && n >= 0 && n <= 9999) {
          const targetMode: GameMode =
            cmd === 'sv_dm_limit'
              ? 'dm'
              : cmd === 'sv_pm_limit'
                ? 'pm'
                : cmd === 'sv_tm_limit'
                  ? 'tm'
                  : cmd === 'sv_ctf_limit'
                    ? 'ctf'
                    : cmd === 'sv_rm_limit'
                      ? 'rambo'
                      : cmd === 'sv_inf_limit'
                        ? 'inf'
                        : 'htf';
          this.config.modeScoreLimits = {
            ...(this.config.modeScoreLimits ?? {}),
            [targetMode]: n,
          };
          if (this.config.mode === targetMode) {
            this.config.scoreLimit = n;
          }
        }
        break;
      }
      case 'cl_player_name':
        if (arg && me) {
          me.name = arg.slice(0, PLAYERNAME_CHARS);
          this.config.playerName = me.name;
        }
        break;
      case 'cl_player_team': {
        const t = parseInt(arg, 10);
        if (me && (t === 0 || t === 1 || t === 2 || t === 3 || t === 4)) {
          const teamVal = t as TeamId;
          const isTeamMode =
            this.config.mode === 'tm' ||
            this.config.mode === 'ctf' ||
            this.config.mode === 'inf' ||
            this.config.mode === 'htf';
          if (this.config.balanceTeams && isTeamMode && teamVal !== 0 && teamVal !== me.team) {
            const validTeams = this.config.mode === 'tm' ? [1, 2, 3, 4] : [1, 2];
            const includeBots = Boolean(this.config.botBalance);
            // Exact Sprites.pas:3895-3912: TeamsCount includes active non-spectator players (incl. self)
            const countTeam = (vt: number) =>
              this.players.filter((pl) => pl.team === vt && (includeBots || !pl.isBot)).length;
            const targetCount = countTeam(teamVal);
            if (me.team === 0) {
              const minCount = Math.min(...validTeams.map((vt) => countTeam(vt)));
              if (targetCount > minCount) {
                this.pushChat('SERVER', 0, 'Team is full', true);
                break;
              }
            } else if (targetCount >= countTeam(me.team)) {
              this.pushChat('SERVER', 0, 'Team is full', true);
              break;
            }
          }
          this.config.playerTeam = teamVal;
          me.team = teamVal;
          me.shirtColor =
            this.config.teamColors !== false && teamVal === 1
              ? TEAM_SHIRT_ALPHA
              : this.config.teamColors !== false && teamVal === 2
                ? TEAM_SHIRT_BRAVO
                : this.config.teamColors !== false && teamVal === 3
                  ? TEAM_SHIRT_CHARLIE
                  : this.config.teamColors !== false && teamVal === 4
                    ? TEAM_SHIRT_DELTA
                    : this.config.shirtColor;
          this.placeAtSpawn(me);
        }
        break;
      }
      case 'cmdlist':
      default:
        this.pushChat(
          'SERVER',
          0,
          '/kill /brutalkill /map /nextmap /restart /pause /unpause /addbot /addbot1 /addbot2 /addbot3 /addbot4 /kick /pkill /setteam1 /setteam2 /setteam3 /setteam4 /say /info /listplayers /sv_gamemode /sv_realisticmode /sv_survivalmode /sv_friendlyfire /sv_bonus_frequency /sv_stationaryguns',
          true
        );
        break;
    }
  }

  private emitHud(): void {
    this.onHudUpdate(this.getHudSnapshot());
  }

  public getRandomPrimary(): WeaponId {
    return PRIMARY_WEAPON_IDS[Math.floor(Math.random() * PRIMARY_WEAPON_IDS.length)];
  }
}
