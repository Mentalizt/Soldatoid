export type GameMode = 'dm' | 'pm' | 'tm' | 'ctf' | 'rambo' | 'inf' | 'htf';

export type TeamId = 0 | 1 | 2 | 3 | 4; // 0 = FFA/None, 1 = Alpha, 2 = Bravo, 3 = Charlie, 4 = Delta

export type WeaponId =
  | 'eagle'
  | 'mp5'
  | 'ak74'
  | 'steyr'
  | 'spas12'
  | 'ruger'
  | 'm79'
  | 'barrett'
  | 'm249'
  | 'minigun'
  | 'colt'
  | 'knife'
  | 'chainsaw'
  | 'law'
  | 'bow'
  | 'bow2'
  | 'flamer'
  | 'm2'
  | 'noweapon'
  | 'fragnade'
  | 'clusternade'
  | 'cluster'
  | 'thrownknife';

export type BulletStyle =
  | 'plain'
  | 'fragnade'
  | 'shotgun'
  | 'm79'
  | 'flame'
  | 'punch'
  | 'arrow'
  | 'flamearrow'
  | 'clusternade'
  | 'cluster'
  | 'knife'
  | 'law'
  | 'thrownknife'
  | 'm2';

export type PolyType =
  | 'normal'
  | 'onlyBullets'
  | 'onlyPlayers'
  | 'alphaBullets'
  | 'alphaPlayers'
  | 'bravoBullets'
  | 'bravoPlayers'
  | 'yellowBullets'
  | 'yellowPlayers'
  | 'greenBullets'
  | 'greenPlayers'
  | 'flaggerCollides'
  | 'nonFlaggerCollides'
  | 'nonFlaggerCollides23'
  | 'bouncy'
  | 'explosive'
  | 'ice'
  | 'hurts'
  | 'hurtFlaggers'
  | 'regenerates'
  | 'deadly'
  | 'bloodyDeadly'
  | 'lava'
  | 'background'
  | 'backgroundWall'
  | 'backgroundTransition';

export interface Vec2 {
  x: number;
  y: number;
}

export interface MapSceneryItem {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  color: string;
  alpha: number;
  level: number; // 0 = behind, 1 = middle, 2 = front
}

export interface MapPoly {
  points: Vec2[];
  type: PolyType;
  fill: string;
  vertexColors?: [string, string, string];
  uvs?: [Vec2, Vec2, Vec2];
  normals?: Vec2[];
  bounciness?: number;
  hidden?: boolean;
}

export interface MapWaypoint {
  id: number;
  active?: boolean;
  x: number;
  y: number;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jet: boolean;
  pathNum: number;
  action?: number;
  connections: number[];
}

export interface SpawnPoint {
  x: number;
  y: number;
  team: 0 | 1 | 2 | 3 | 4; // 0 = DM/any, 1 = Alpha, 2 = Bravo, 3 = Charlie, 4 = Delta
}

export interface PickupSpawn {
  x: number;
  y: number;
  kind: 'medkit' | 'grenades' | 'vest' | 'berserker' | 'predator' | 'flamegod' | 'clusters' | 'bow';
}

export interface MapTheme {
  skyTop: string;
  skyBottom: string;
  weather: 'none' | 'rain' | 'snow' | 'sandstorm';
}

export interface MapDef {
  id: string;
  name: string;
  fileName?: string;
  subtitle: string;
  modes: GameMode[];
  width: number;
  height: number;
  theme: MapTheme;
  polys: MapPoly[];
  spawns: SpawnPoint[];
  flagSpawns: { alpha?: Vec2; bravo?: Vec2; rambo?: Vec2; center?: Vec2 };
  stationaryGuns?: { x: number; y: number }[];
  colliders?: { x: number; y: number; r: number }[];
  pickups: PickupSpawn[];
  jetAmount?: number;
  grenadePacks?: number;
  medikits?: number;
  steps?: number;
  minX?: number;
  minY?: number;
  maxX?: number;
  maxY?: number;
  sectorBound?: number;
  bulletBound?: number;
  textureName?: string;
  scenery?: MapSceneryItem[];
  waypoints?: MapWaypoint[];
  isCustom?: boolean;
}

export interface StationaryGun {
  id: number;
  x: number;
  y: number;
  angle: number;
  operatorId: number | null;
  fireTimer: number;
  heat: number;
  overheated: boolean;
  muzzleFlash: number;
  skeleton?: ParticleSystemState;
}

export interface WeaponDef {
  id: WeaponId;
  num: number;
  name: string;
  category: 'primary' | 'secondary' | 'bonus' | 'grenade';
  ammo: number;
  fireInterval: number; // ticks at 60Hz
  reloadTime: number; // ticks at 60Hz
  startUpTime: number;
  speed: number; // world units per tick
  hitMultiply: number;
  bulletSpread: number;
  movementAcc: number;
  bink: number;
  recoil: number;
  push: number;
  inheritedVelocity: number;
  modHead: number;
  modChest: number;
  modLegs: number;
  bulletStyle: BulletStyle;
  fireMode: 'auto' | 'semi';
  clipReload: boolean;
  noCollision?: number;
}

export interface WeaponSlotState {
  id: WeaponId;
  ammo: number;
  maxAmmo: number;
  reloadTimer: number;
  reloadMax: number;
  fireTimer: number;
  startUpTimer: number;
}

export type BonusKind = 'none' | 'berserker' | 'predator' | 'flamegod';

export interface Player {
  id: number;
  name: string;
  isBot: boolean;
  team: TeamId;
  alive: boolean;
  respawnTimer: number;
  deadTime?: number;

  // Appearance
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  headStyle: 'helmet' | 'hat' | 'none';
  helmetOn: boolean;
  jetColor: string;
  hairStyle?: number;
  chainStyle?: number;
  dummy?: boolean;

  // Physics
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  onGround: boolean;
  onIce: boolean;
  crouching: boolean;
  prone: boolean;
  rolling: number; // ticks remaining
  rollDir: number;
  jumpTicks: number;
  jumpDir: number;
  crouchTicks: number;
  proneTicks: number;
  facing: 1 | -1;
  aimAngle: number;
  aimDist: number;
  jetFuel: number;
  maxJetFuel: number;
  jetting: boolean;
  runCycle: number;
  muzzleFlash: number;
  fired?: number;
  hasCigar?: 0 | 5 | 10;
  idleTime?: number;
  idleRandom?: number;
  canMercy?: boolean;
  binkAccum: number;
  invulnTimer: number;
  visible?: number;
  onFireTimer: number;
  onFireOwner: number;
  bleeding: boolean;

  // Combat & inventory
  health: number;
  maxHealth: number;
  vest: number;
  maxVest: number;
  primary: WeaponSlotState;
  secondary: WeaponSlotState;
  activeSlot: 'primary' | 'secondary';
  selectedPrimaryId: WeaponId;
  selectedSecondaryId: WeaponId;
  advanceWeapons?: WeaponId[];
  grenades: number;
  maxGrenades: number;
  hasClusters: boolean;
  grenadeCanThrow?: boolean;
  dontDropWeapon?: boolean;
  bodyAnimSpeed?: number;
  canAutoReloadSpas?: boolean;
  autoReloadWhenCanFire?: boolean;
  aimDistCoef?: number;
  colliderDistance?: number;
  wasRunningLeft?: boolean;
  wasJumping?: boolean;
  wasThrowingGrenade?: boolean;
  wasChangingWeapon?: boolean;
  wasThrowingWeapon?: boolean;
  wasReloadingWeapon?: boolean;
  bonus: BonusKind;
  bonusTimer: number;
  carryingFlag: TeamId | 0; // 1 = alpha flag, 2 = bravo flag, 0 = none
  carryingYellowFlag: boolean; // used for PM / HTF
  holdingBow: boolean;
  hasKnife: boolean;
  eagleSide: 1 | -1;
  proneToggle: boolean;
  rollCooldown: number;
  mountedGunId: number | null;
  wantsFire?: boolean;
  selfDestructTimer?: number;
  burstCount?: number;
  flagGrabCooldown?: number;
  fx?: number;
  fy?: number;
  oldX?: number;
  oldY?: number;
  prevPronePressed?: boolean;
  onGroundPermanent?: boolean;
  onGroundLastFrame?: boolean;
  onGroundForLaw?: boolean;
  standingPolyType?: PolyType;
  positionMode?: 0 | 1 | 2;
  oldDirection?: 1 | -1;
  bodyAnimId?: number;
  bodyAnimFrame?: number;
  bodyAnimCount?: number;
  legsAnimId?: number;
  legsAnimFrame?: number;
  legsAnimCount?: number;
  bgStatus?: number;
  bgPolyIdx?: number;
  bgTestResult?: boolean;
  skeleton?: ParticleSystemState;
  thingCollisions?: { thingId: number; cooldownEnd: number }[];
  hasParachute?: boolean;
  paraSkeleton?: ParticleSystemState;

  // Stats
  kills: number;
  deaths: number;
  captures: number;
  multikillCount: number;
  multikillTimer: number;

  // Bot AI state (shared/AI.pas)
  bot: {
    targetId: number;
    thinkTimer: number;
    strafeDir: number;
    strafeTimer: number;
    jumpCooldown: number;
    grenadeCooldown: number;
    favPrimary: WeaponId;
    favSecondary: WeaponId;
    accuracy: number; // SharedConfig.pas:183-184 integer scaled by bots_difficulty / 100
    rawAccuracy?: number; // Original unscaled Accuracy value from .bot file
    grenadeFreq: number; // SharedConfig.pas:186 Grenade_Frequency
    camper?: number; // SharedConfig.pas:195 Camping
    chatFreq?: number; // SharedConfig.pas:188-189
    deadKill?: boolean; // SharedConfig.pas:185 Shoot_Dead
    friend?: string; // SharedConfig.pas:182 Friend
    onStartUse?: number; // SharedConfig.pas:187 OnStartUse
    chatKill?: string; // SharedConfig.pas:190 Chat_Kill
    chatDead?: string; // SharedConfig.pas:191 Chat_Dead
    chatLowHealth?: string; // SharedConfig.pas:192 Chat_LowHealth
    chatSeeEnemy?: string; // SharedConfig.pas:193 Chat_SeeEnemy
    chatWinning?: string; // SharedConfig.pas:194 Chat_Winning
    currentWaypoint?: number;
    oldWaypoint?: number;
    nextWaypoint?: number;
    waypointTime?: number;
    waypointTimeoutCounter?: number;
    onePlaceCount?: number;
    fallSave?: number;
    goThing?: boolean;
    pissedOff?: number;
    seekPos: Vec2 | null;
    stuckTimer: number;
    lastX: number;
  };
}

export interface Bullet {
  id: number;
  ownerId: number;
  ownerTeam: TeamId;
  weaponId: WeaponId;
  style: BulletStyle;
  x: number;
  y: number;
  px: number;
  py: number;
  startX: number;
  startY: number;
  hitSpotX?: number;
  hitSpotY?: number;
  degradeCount: number;
  vx: number;
  vy: number;
  pvx?: number;
  pvy?: number;
  hitMultiply: number;
  modHead: number;
  modChest: number;
  modLegs: number;
  push: number;
  bink: number;
  baseSpeed: number;
  drag: number;
  timeout: number;
  prevTimeout?: number;
  maxTimeout: number;
  bounces: number;
  whizzed?: boolean;
  stuck?: boolean;
  thingCollisions?: { thingId: number; cooldownEnd: number }[];
  hitBodyId?: number;
  noCollision?: number;
  trail: Vec2[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  kind: 'blood' | 'spark' | 'smoke' | 'fire' | 'shell' | 'clip' | 'debris' | 'jet' | 'flash' | 'gib';
  sparkStyle?: number;
  scale?: number;
  sparkKind?:
    | 'odprysk'
    | 'odlamek1'
    | 'odlamek2'
    | 'odlamek3'
    | 'odlamek4'
    | 'pin'
    | 'cygaro'
    | 'stuff'
    | 'skrawek'
    | 'splat'
    | 'spawnspark'
    | 'plomyk'
    | 'blacksmoke'
    | 'lilsmoke'
    | 'bigsmoke'
    | 'bigsmoke2'
    | 'minismoke'
    | 'puff'
    | 'lilfire'
    | 'jetfire'
    | 'smoke'
    | 'helmet'
    | 'hat'
    | 'rain'
    | 'sand'
    | 'snow';
  bounces?: number;
  collideCount?: number;
  ownerTeam?: TeamId;
  holdedThing?: number;
  rot?: number;
  vrot?: number;
  text?: string;
  weaponId?: WeaponId;
}

export interface ParticleConstraintState {
  active: boolean;
  partA: number;
  partB: number;
  restLength: number;
}

export interface ParticleSystemState {
  count: number;
  active: boolean[];
  pos: Vec2[];
  oldPos: Vec2[];
  velocity: Vec2[];
  forces: Vec2[];
  oneOverMass: number[];
  constraints: ParticleConstraintState[];
  timeStep: number;
  gravityMultiplier: number;
  eDamping: number;
  vDamping: number;
}

export interface Ragdoll {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  facing: 1 | -1;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle?: number;
  chainStyle?: number;
  headStyle: 'helmet' | 'hat' | 'none';
  helmetOn: boolean;
  team: TeamId;
  life: number;
  maxLife: number;
  onGround: boolean;
  brutal: boolean;
  headLost: boolean;
  health?: number;
  deadCollideCount?: number;
  onFire?: number;
  skeleton?: ParticleSystemState;
  bgStatus?: number;
  bgPolyIdx?: number;
  bgTestResult?: boolean;
}

export interface DroppedWeapon {
  id: number;
  weaponId: WeaponId;
  ammo: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  facing?: 1 | -1;
  showClip?: boolean;
  life: number;
  staticType?: boolean;
  collideCount?: number;
  collideWithBullets?: boolean;
  interest?: number;
  skeleton?: ParticleSystemState;
  bgStatus?: number;
  bgPolyIdx?: number;
  bgTestResult?: boolean;
}

export interface PickupItem {
  id: number;
  kind: PickupSpawn['kind'];
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  lastSpawnIndex?: number;
  active: boolean;
  respawnTimer: number;
  timeOut?: number;
  interest?: number;
  staticType?: boolean;
  collideCount?: number;
  skeleton?: ParticleSystemState;
  bgStatus?: number;
  bgPolyIdx?: number;
  bgTestResult?: boolean;
  bobOffset?: number;
}

export interface FlagState {
  team: TeamId; // 1 = Alpha, 2 = Bravo
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  carrierId: number | null;
  atHome: boolean;
  dropTimer: number;
  vy: number;
  interest?: number;
  staticType?: boolean;
  collideCount?: number;
  skeleton?: ParticleSystemState;
  bgStatus?: number;
  bgPolyIdx?: number;
  bgTestResult?: boolean;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  weaponId?: WeaponId;
  headshot: boolean;
  isPlayerInvolved: boolean;
  timestamp: number;
}

export interface BigMessage {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface ChatMessage {
  id: number;
  author: string;
  team: TeamId;
  text: string;
  isSystem?: boolean;
  isRadio?: boolean;
  timestamp: number;
}

export interface GameConfig {
  playerName: string;
  mode: GameMode;
  mapId: string;
  botCount: number;
  realistic: boolean;
  survival: boolean;
  friendlyFire: boolean;
  bonusFrequency?: number;
  stationaryGunsEnabled: boolean;
  scoreLimit: number;
  timeLimitSec: number;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  playerTeam: TeamId;
  shirtColor: string;
  pantsColor: string;
  hairColor: string;
  jetColor: string;
  headStyle: 'helmet' | 'hat' | 'none';
  soundVolume?: number;
  explosionEffect?: boolean;
  distantBattle?: boolean;
  minimapAlpha?: number;
  statusAlpha?: number;
  forceBg?: boolean;
  forceBgColor1?: string;
  forceBgColor2?: string;
  showKillFeed?: boolean;
  showPlayerIndicator?: boolean;
  cameraZoom?: number;
  mapRotation?: string[];
  disabledWeapons?: WeaponId[];
  botDifficulty?: number;
  botsChat?: boolean;
  respawnTimeSec?: number;
  respawnMinWaveSec?: number;
  respawnMaxWaveSec?: number;
  gunsCollide?: boolean;
  maxGrenades?: number;
  healthCooldownSec?: number;
  infRedAward?: number;
  infBlueLimitSec?: number;
  htfPointsTimeSec?: number;
  bonusBerserker?: boolean;
  bonusPredator?: boolean;
  bonusFlamegod?: boolean;
  bonusVest?: boolean;
  bonusCluster?: boolean;
  bulletTime?: boolean;
  skinColor?: string;
  hairStyle?: number;
  chainStyle?: number;
  sniperLine?: boolean;
  screenShake?: boolean;
  botsAlpha?: number;
  botsBravo?: number;
  botsCharlie?: number;
  botsDelta?: number;
  modeScoreLimits?: Partial<Record<GameMode, number>>;
  weatherEffects?: boolean;
  smoothEdges?: boolean;
  maxParticles?: number;
  advanceMode?: boolean;
  advanceAmount?: number;
  showChat?: boolean;
  chatLength?: number;
  killFeedLength?: number;
  survivalClearWeapons?: boolean;
  teamColors?: boolean;
  minimapLocations?: boolean;
  bonusColors?: boolean;
  renderBackground?: boolean;
  textureFilter?: 1 | 2;
  renderUi?: boolean;
  kitsCollide?: boolean;
  balanceTeams?: boolean;
  botBalance?: boolean;
  uiSniperLine?: boolean;
  minimapPosX?: number;
  minimapPosY?: number;
  spectatorMode?: boolean;
  animations?: boolean;
  radioEnabled?: boolean;
}

export type AppPhase = 'menu' | 'playing' | 'paused' | 'ended';

export interface HudSnapshot {
  phase: AppPhase;
  mode: GameMode;
  mapId: string;
  mapName: string;
  realistic: boolean;
  survival: boolean;
  advanceMode?: boolean;
  friendlyFire: boolean;
  stationaryGunsEnabled: boolean;
  survivalRound: number;
  timeLeftSec: number;
  timeLimitSec?: number;
  scoreLimit: number;
  alphaScore: number;
  bravoScore: number;
  charlieScore: number;
  deltaScore: number;
  leaderName: string;
  leaderScore: number;
  player: {
    id: number;
    name: string;
    team: TeamId;
    alive: boolean;
    respawnTimer: number;
    health: number;
    maxHealth: number;
    vest: number;
    maxVest: number;
    jetFuel: number;
    maxJetFuel: number;
    grenades: number;
    hasClusters: boolean;
    activeSlot: 'primary' | 'secondary';
    weaponId: WeaponId;
    weaponName: string;
    ammo: number;
    maxAmmo: number;
    reloading: boolean;
    reloadProgress: number;
    fireCooldownRatio?: number;
    primaryId: WeaponId;
    secondaryId: WeaponId;
    advanceWeapons?: WeaponId[];
    bonus: BonusKind;
    bonusTimer: number;
    carryingFlag: TeamId | 0;
    carryingYellowFlag: boolean;
    holdingBow: boolean;
    hasKnife: boolean;
    mountedGun: boolean;
    m2Heat: number;
    m2Overheated: boolean;
    kills: number;
    deaths: number;
  };
  htfTimerSec: number;
  sniperLine?: boolean;
  spectating?: boolean;
  spectateTargetId?: number | null;
  spectateTargetName?: string;
  spectatePanned?: boolean;
  radioEnabled?: boolean;
  radioAvailable?: boolean;
  radioMenuOpen?: boolean;
  radioMenuStep1?: 0 | 1 | 2 | 3;
  radioCooldownSec?: number;
  wmChecksum: string;
  scoreboard: {
    id: number;
    name: string;
    team: TeamId;
    kills: number;
    deaths: number;
    captures: number;
    isBot: boolean;
    isMe: boolean;
    alive: boolean;
  }[];
  killFeed: KillFeedEntry[];
  chatMessages: ChatMessage[];
  bigMessage: BigMessage | null;
  weaponMenuOpen: boolean;
  scoreboardOpen: boolean;
  winnerText: string;
  winnerTeam: TeamId;
  flagStatus: {
    alphaHome: boolean;
    alphaCarried: boolean;
    bravoHome: boolean;
    bravoCarried: boolean;
    htfCarrierTeam?: TeamId;
  };
}
