import type { BulletStyle, WeaponDef, WeaponId } from './types';

// Exact OpenSoldat (Mentalizt/opensoldat develop) weapon definitions ported 1:1 from shared/Weapons.pas
export const BULLET_STYLE_ID: Record<BulletStyle, number> = {
  plain: 1,
  fragnade: 2,
  shotgun: 3,
  m79: 4,
  flame: 5,
  punch: 6,
  arrow: 7,
  flamearrow: 8,
  clusternade: 9,
  cluster: 10,
  knife: 11,
  law: 12,
  thrownknife: 13,
  m2: 14,
};

const BASE_NORMAL: Record<WeaponId, WeaponDef> = {
  eagle: {
    id: 'eagle', num: 1, name: 'Desert Eagles', category: 'primary',
    ammo: 7, fireInterval: 24, reloadTime: 87, startUpTime: 0, speed: 19,
    hitMultiply: 1.81, bulletSpread: 0.15, movementAcc: 0.009, bink: 0, recoil: 0,
    push: 0.0176, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'semi', clipReload: true,
  },
  mp5: {
    id: 'mp5', num: 2, name: 'HK MP5', category: 'primary',
    ammo: 30, fireInterval: 6, reloadTime: 105, startUpTime: 0, speed: 18.9,
    hitMultiply: 1.01, bulletSpread: 0.14, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0112, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'auto', clipReload: true,
  },
  ak74: {
    id: 'ak74', num: 3, name: 'Ak-74', category: 'primary',
    ammo: 35, fireInterval: 10, reloadTime: 165, startUpTime: 0, speed: 24.6,
    hitMultiply: 1.004, bulletSpread: 0.025, movementAcc: 0.011, bink: -12, recoil: 0,
    push: 0.01376, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'auto', clipReload: true,
  },
  steyr: {
    id: 'steyr', num: 4, name: 'Steyr AUG', category: 'primary',
    ammo: 25, fireInterval: 7, reloadTime: 125, startUpTime: 0, speed: 26,
    hitMultiply: 0.71, bulletSpread: 0.075, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0084, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'auto', clipReload: true,
  },
  spas12: {
    id: 'spas12', num: 5, name: 'Spas-12', category: 'primary',
    ammo: 7, fireInterval: 32, reloadTime: 175, startUpTime: 0, speed: 14,
    hitMultiply: 1.22, bulletSpread: 0.8, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0188, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'shotgun', fireMode: 'semi', clipReload: false,
  },
  ruger: {
    id: 'ruger', num: 6, name: 'Ruger 77', category: 'primary',
    ammo: 4, fireInterval: 45, reloadTime: 78, startUpTime: 0, speed: 33,
    hitMultiply: 2.49, bulletSpread: 0, movementAcc: 0.03, bink: 0, recoil: 0,
    push: 0.012, inheritedVelocity: 0.5, modHead: 1.2, modChest: 1.05, modLegs: 1.0,
    bulletStyle: 'plain', fireMode: 'semi', clipReload: false,
  },
  m79: {
    id: 'm79', num: 7, name: 'M79', category: 'primary',
    ammo: 1, fireInterval: 6, reloadTime: 178, startUpTime: 0, speed: 10.7,
    hitMultiply: 1550, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.036, inheritedVelocity: 0.5, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'm79', fireMode: 'auto', clipReload: true,
  },
  barrett: {
    id: 'barrett', num: 8, name: 'Barrett M82A1', category: 'primary',
    ammo: 10, fireInterval: 225, reloadTime: 70, startUpTime: 19, speed: 55,
    hitMultiply: 4.45, bulletSpread: 0, movementAcc: 0.05, bink: 65, recoil: 0,
    push: 0.018, inheritedVelocity: 0.5, modHead: 1.0, modChest: 1.0, modLegs: 1.0,
    bulletStyle: 'plain', fireMode: 'semi', clipReload: true,
  },
  m249: {
    id: 'm249', num: 9, name: 'FN Minimi', category: 'primary',
    ammo: 50, fireInterval: 9, reloadTime: 250, startUpTime: 0, speed: 27,
    hitMultiply: 0.85, bulletSpread: 0.064, movementAcc: 0.013, bink: 0, recoil: 0,
    push: 0.0128, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'auto', clipReload: true,
  },
  minigun: {
    id: 'minigun', num: 10, name: 'XM214 Minigun', category: 'primary',
    ammo: 100, fireInterval: 3, reloadTime: 480, startUpTime: 25, speed: 29,
    hitMultiply: 0.468, bulletSpread: 0.3, movementAcc: 0.0625, bink: 0, recoil: 0,
    push: 0.0104, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'auto', clipReload: false,
  },
  colt: {
    id: 'colt', num: 0, name: 'USSOCOM', category: 'secondary',
    ammo: 14, fireInterval: 10, reloadTime: 60, startUpTime: 0, speed: 18,
    hitMultiply: 1.49, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.02, inheritedVelocity: 0.5, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'plain', fireMode: 'semi', clipReload: true,
  },
  knife: {
    id: 'knife', num: 11, name: 'Combat Knife', category: 'secondary',
    ammo: 1, fireInterval: 6, reloadTime: 3, startUpTime: 0, speed: 6,
    hitMultiply: 2150, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.12, inheritedVelocity: 0, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'knife', fireMode: 'auto', clipReload: false,
  },
  chainsaw: {
    id: 'chainsaw', num: 12, name: 'Chainsaw', category: 'secondary',
    ammo: 200, fireInterval: 2, reloadTime: 110, startUpTime: 0, speed: 8,
    hitMultiply: 50, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0028, inheritedVelocity: 0, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'knife', fireMode: 'auto', clipReload: false,
  },
  law: {
    id: 'law', num: 13, name: 'LAW', category: 'secondary',
    ammo: 1, fireInterval: 6, reloadTime: 300, startUpTime: 13, speed: 23,
    hitMultiply: 1550, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.028, inheritedVelocity: 0.5, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'law', fireMode: 'auto', clipReload: true,
  },
  bow2: {
    id: 'bow2', num: 16, name: 'Flame Bow', category: 'bonus',
    ammo: 1, fireInterval: 10, reloadTime: 39, startUpTime: 0, speed: 18,
    hitMultiply: 8, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0, inheritedVelocity: 0.5, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'flamearrow', fireMode: 'auto', clipReload: false,
  },
  bow: {
    id: 'bow', num: 15, name: 'Bow', category: 'bonus',
    ammo: 1, fireInterval: 10, reloadTime: 25, startUpTime: 0, speed: 21,
    hitMultiply: 12, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0148, inheritedVelocity: 0.5, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'arrow', fireMode: 'auto', clipReload: false,
  },
  flamer: {
    id: 'flamer', num: 14, name: 'Flamer', category: 'bonus',
    ammo: 200, fireInterval: 6, reloadTime: 5, startUpTime: 0, speed: 10.5,
    hitMultiply: 19, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.016, inheritedVelocity: 0.5, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'flame', fireMode: 'auto', clipReload: false,
  },
  m2: {
    id: 'm2', num: 30, name: 'M2 MG', category: 'bonus',
    ammo: 100, fireInterval: 10, reloadTime: 366, startUpTime: 0, speed: 36,
    hitMultiply: 1.8, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.0088, inheritedVelocity: 0, modHead: 1.1, modChest: 0.95, modLegs: 0.85,
    bulletStyle: 'm2', fireMode: 'auto', clipReload: false,
  },
  noweapon: {
    id: 'noweapon', num: 255, name: 'Hands', category: 'secondary',
    ammo: 1, fireInterval: 6, reloadTime: 3, startUpTime: 0, speed: 5,
    hitMultiply: 330, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0, inheritedVelocity: 0, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'punch', fireMode: 'auto', clipReload: false,
  },
  fragnade: {
    id: 'fragnade', num: 50, name: 'Frag Grenade', category: 'grenade',
    ammo: 1, fireInterval: 80, reloadTime: 20, startUpTime: 0, speed: 5,
    hitMultiply: 1500, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0, inheritedVelocity: 1, modHead: 1, modChest: 1, modLegs: 1,
    bulletStyle: 'fragnade', fireMode: 'auto', clipReload: false,
  },
  clusternade: {
    id: 'clusternade', num: 51, name: 'Frag Grenade', category: 'grenade',
    ammo: 1, fireInterval: 80, reloadTime: 20, startUpTime: 0, speed: 5,
    hitMultiply: 1500, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0, inheritedVelocity: 1, modHead: 1, modChest: 1, modLegs: 1,
    bulletStyle: 'clusternade', fireMode: 'auto', clipReload: false,
  },
  cluster: {
    id: 'cluster', num: 52, name: 'Frag Grenade', category: 'grenade',
    ammo: 1, fireInterval: 80, reloadTime: 20, startUpTime: 0, speed: 5,
    hitMultiply: 1500, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0, inheritedVelocity: 1, modHead: 1, modChest: 1, modLegs: 1,
    bulletStyle: 'cluster', fireMode: 'auto', clipReload: false,
  },
  thrownknife: {
    id: 'thrownknife', num: 53, name: 'Combat Knife', category: 'secondary',
    ammo: 1, fireInterval: 6, reloadTime: 3, startUpTime: 0, speed: 6,
    hitMultiply: 2150, bulletSpread: 0, movementAcc: 0, bink: 0, recoil: 0,
    push: 0.12, inheritedVelocity: 0, modHead: 1.15, modChest: 1.0, modLegs: 0.9,
    bulletStyle: 'thrownknife', fireMode: 'auto', clipReload: false,
  },
};

const REALISTIC_OVERRIDES: Partial<Record<WeaponId, Partial<WeaponDef>>> = {
  eagle: {
    hitMultiply: 1.66, fireInterval: 27, ammo: 7, reloadTime: 106, speed: 19,
    startUpTime: 0, bink: 0, movementAcc: 0.02, bulletSpread: 0.1, recoil: 55,
    push: 0.0164, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  mp5: {
    hitMultiply: 0.94, fireInterval: 6, ammo: 30, reloadTime: 110, speed: 18.9,
    startUpTime: 0, bink: -10, movementAcc: 0.01, bulletSpread: 0.03, recoil: 9,
    push: 0.0164, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  ak74: {
    hitMultiply: 1.08, fireInterval: 11, ammo: 35, reloadTime: 158, speed: 24,
    startUpTime: 0, bink: -10, movementAcc: 0.02, bulletSpread: 0, recoil: 13,
    push: 0.0132, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  steyr: {
    hitMultiply: 0.68, fireInterval: 7, ammo: 30, reloadTime: 126, speed: 26,
    startUpTime: 0, bink: -9, movementAcc: 0.01, bulletSpread: 0, recoil: 11,
    push: 0.012, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  spas12: {
    hitMultiply: 1.2, fireInterval: 35, ammo: 7, reloadTime: 175, speed: 13.2,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0.8, recoil: 65,
    push: 0.0224, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  ruger: {
    hitMultiply: 2.22, fireInterval: 52, ammo: 4, reloadTime: 104, speed: 33,
    startUpTime: 0, bink: 14, movementAcc: 0.03, bulletSpread: 0, recoil: 54,
    push: 0.0096, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  m79: {
    hitMultiply: 1600, fireInterval: 6, ammo: 1, reloadTime: 173, speed: 11.4,
    startUpTime: 0, bink: 45, movementAcc: 0.03, bulletSpread: 0, recoil: 420,
    push: 0.024, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  barrett: {
    hitMultiply: 4.95, fireInterval: 200, ammo: 10, reloadTime: 170, speed: 55,
    startUpTime: 16, bink: 80, movementAcc: 0.07, bulletSpread: 0, recoil: 0,
    push: 0.0056, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  m249: {
    hitMultiply: 0.81, fireInterval: 10, ammo: 50, reloadTime: 261, speed: 27,
    startUpTime: 0, bink: -8, movementAcc: 0.02, bulletSpread: 0, recoil: 8,
    push: 0.0116, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  minigun: {
    hitMultiply: 0.43, fireInterval: 4, ammo: 100, reloadTime: 320, speed: 29,
    startUpTime: 33, bink: -2, movementAcc: 0.01, bulletSpread: 0.1, recoil: 4,
    push: 0.0108, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  colt: {
    hitMultiply: 1.30, fireInterval: 12, ammo: 12, reloadTime: 72, speed: 18,
    startUpTime: 0, bink: 0, movementAcc: 0.02, bulletSpread: 0, recoil: 28,
    push: 0.0172, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  knife: {
    hitMultiply: 2250, fireInterval: 6, ammo: 1, reloadTime: 3, speed: 6,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0.028, inheritedVelocity: 0, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  chainsaw: {
    hitMultiply: 21, fireInterval: 2, ammo: 200, reloadTime: 110, speed: 7.6,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 1,
    push: 0.0028, inheritedVelocity: 0, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  law: {
    hitMultiply: 1500, fireInterval: 30, ammo: 1, reloadTime: 495, speed: 23,
    startUpTime: 12, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 9,
    push: 0.012, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  bow2: {
    hitMultiply: 8, fireInterval: 10, ammo: 1, reloadTime: 39, speed: 18,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  bow: {
    hitMultiply: 12, fireInterval: 10, ammo: 1, reloadTime: 25, speed: 21,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0.0148, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  flamer: {
    hitMultiply: 12, fireInterval: 6, ammo: 200, reloadTime: 5, speed: 12.5,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0.016, inheritedVelocity: 0.5, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  m2: {
    hitMultiply: 1.55, fireInterval: 14, ammo: 100, reloadTime: 366, speed: 36,
    startUpTime: 21, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0.0088, inheritedVelocity: 0, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  noweapon: {
    hitMultiply: 330, fireInterval: 6, ammo: 1, reloadTime: 3, speed: 5,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0, inheritedVelocity: 0, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  fragnade: {
    hitMultiply: 1500, fireInterval: 80, ammo: 1, reloadTime: 20, speed: 5,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0, inheritedVelocity: 1, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  clusternade: {
    hitMultiply: 1500, fireInterval: 80, ammo: 1, reloadTime: 20, speed: 5,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0, inheritedVelocity: 1, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  cluster: {
    hitMultiply: 1500, fireInterval: 80, ammo: 1, reloadTime: 20, speed: 5,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0, inheritedVelocity: 1, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
  thrownknife: {
    hitMultiply: 2250, fireInterval: 6, ammo: 1, reloadTime: 3, speed: 6,
    startUpTime: 0, bink: 0, movementAcc: 0.01, bulletSpread: 0, recoil: 10,
    push: 0.028, inheritedVelocity: 0, modHead: 1.1, modChest: 1, modLegs: 0.6,
  },
};

export const PRIMARY_WEAPON_IDS: WeaponId[] = [
  'eagle', 'mp5', 'ak74', 'steyr', 'spas12', 'ruger', 'm79', 'barrett', 'm249', 'minigun',
];

export const SECONDARY_WEAPON_IDS: WeaponId[] = [
  'colt', 'knife', 'chainsaw', 'law',
];

/**
 * Exact OpenSoldat killfeed weapon names (shared/mechanics/Sprites.pas:1831-1837).
 */
export function getWeaponKillName(id: WeaponId, realistic = false): string {
  if (id === 'colt') return 'USSOCOM';
  if (id === 'fragnade') return 'Grenade';
  if (id === 'cluster') return 'Cluster Grenades';
  if (id === 'noweapon') return getWeaponDef('noweapon', realistic).name;
  if (id === 'm2') return 'Stationary gun';
  return getWeaponDef(id, realistic).name;
}

// Exact OpenSoldat WeaponNumExternalToInternal mapping for txt/weaponnames.txt (Client.pas:379-380, Weapons.pas:81-108, 1478-1489)
const WEAPON_NAMES_TXT_ORDER: WeaponId[] = [
  'colt',     // 0  -> COLT_NUM = 0
  'eagle',    // 1  -> EAGLE_NUM = 1
  'mp5',      // 2  -> MP5_NUM = 2
  'ak74',     // 3  -> AK74_NUM = 3
  'steyr',    // 4  -> STEYRAUG_NUM = 4
  'spas12',   // 5  -> SPAS12_NUM = 5
  'ruger',    // 6  -> RUGER77_NUM = 6
  'm79',      // 7  -> M79_NUM = 7
  'barrett',  // 8  -> BARRETT_NUM = 8
  'm249',     // 9  -> M249_NUM = 9
  'minigun',  // 10 -> MINIGUN_NUM = 10
  'flamer',   // 11 -> FLAMER_NUM = 14
  'bow',      // 12 -> BOW_NUM = 15
  'bow2',     // 13 -> BOW2_NUM = 16
  'knife',    // 14 -> KNIFE_NUM = 11
  'chainsaw', // 15 -> CHAINSAW_NUM = 12
  'law',      // 16 -> LAW_NUM = 13
];

export function parseWeaponNamesTxt(text: string): Partial<Record<WeaponId, string>> {
  const result: Partial<Record<WeaponId, string>> = {};
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let i = 0; i < WEAPON_NAMES_TXT_ORDER.length && i < lines.length; i++) {
    const name = lines[i].trim();
    if (name) {
      result[WEAPON_NAMES_TXT_ORDER[i]] = name;
    }
  }
  return result;
}

let customNormalOverrides: Partial<Record<WeaponId, Partial<WeaponDef>>> = {};
let customRealisticOverrides: Partial<Record<WeaponId, Partial<WeaponDef>>> = {};
let customDisplayNames: Partial<Record<WeaponId, string>> = {};

export function setWeaponIniOverrides(
  normal?: Partial<Record<WeaponId, Partial<WeaponDef>>>,
  realistic?: Partial<Record<WeaponId, Partial<WeaponDef>>>
): void {
  if (normal) customNormalOverrides = normal;
  if (realistic) customRealisticOverrides = realistic;
}

export function setWeaponDisplayNames(names: Partial<Record<WeaponId, string>>): void {
  customDisplayNames = { ...names };
}

export function clearWeaponIniOverrides(): void {
  customNormalOverrides = {};
  customRealisticOverrides = {};
  customDisplayNames = {};
}

function getRawWeaponDef(id: WeaponId, realistic: boolean): WeaponDef {
  const base = BASE_NORMAL[id];
  const normalCustom = customNormalOverrides[id];
  const displayName = customDisplayNames[id];
  if (!realistic) {
    if (!normalCustom && !displayName) return base;
    return {
      ...base,
      ...(normalCustom ?? {}),
      ...(displayName ? { name: displayName } : {}),
    };
  }

  const realCustom = customRealisticOverrides[id];
  return {
    ...base,
    ...(normalCustom ?? {}),
    ...(REALISTIC_OVERRIDES[id] ?? {}),
    ...(realCustom ?? {}),
    ...(displayName ? { name: displayName } : {}),
  };
}

function copyInheritedWeaponFields(target: WeaponDef, source: WeaponDef): WeaponDef {
  return {
    ...target,
    hitMultiply: source.hitMultiply,
    fireInterval: source.fireInterval,
    ammo: source.ammo,
    reloadTime: source.reloadTime,
    speed: source.speed,
    startUpTime: source.startUpTime,
    bink: source.bink,
    movementAcc: source.movementAcc,
    bulletSpread: source.bulletSpread,
    recoil: source.recoil,
    push: source.push,
    inheritedVelocity: source.inheritedVelocity,
  };
}

/**
 * Exact OpenSoldat BuildWeapons inheritance (shared/Weapons.pas:1272-1325):
 * fragnade -> clusternade -> cluster, and knife -> thrownknife.
 */
export function getWeaponDef(id: WeaponId, realistic: boolean): WeaponDef {
  if (id === 'clusternade') {
    return copyInheritedWeaponFields(BASE_NORMAL.clusternade, getRawWeaponDef('fragnade', realistic));
  }
  if (id === 'cluster') {
    const clusterNade = copyInheritedWeaponFields(BASE_NORMAL.clusternade, getRawWeaponDef('fragnade', realistic));
    return copyInheritedWeaponFields(BASE_NORMAL.cluster, clusterNade);
  }
  if (id === 'thrownknife') {
    return copyInheritedWeaponFields(BASE_NORMAL.thrownknife, getRawWeaponDef('knife', realistic));
  }
  return getRawWeaponDef(id, realistic);
}

/**
 * Exact OpenSoldat CalculateBink algorithm ported from shared/Weapons.pas:1522
 */
export function calculateBink(accumulated: number, bink: number): number {
  if (bink === 0) return accumulated;
  if (bink < 0) return Math.max(0, accumulated + bink);
  const denom = 10 * bink + accumulated;
  if (denom <= 0) return accumulated + bink;
  return Math.max(0, accumulated + bink - Math.round(accumulated * (accumulated / denom)));
}

/**
 * Exact OpenSoldat djb2 weapons.ini checksum ported from shared/Weapons.pas:1369 (`1..ORIGINAL_WEAPONS = 20`)
 */
export function createWMChecksum(realistic: boolean): string {
  let hash = 5381 >>> 0;
  const order: WeaponId[] = [
    'eagle', 'mp5', 'ak74', 'steyr', 'spas12', 'ruger', 'm79', 'barrett',
    'm249', 'minigun', 'colt', 'knife', 'chainsaw', 'law', 'bow2', 'bow',
    'flamer', 'm2', 'noweapon', 'fragnade',
  ];
  for (const id of order) {
    const g = getWeaponDef(id, realistic);
    const fields = [
      g.hitMultiply, g.fireInterval, g.ammo, g.reloadTime, g.speed,
      BULLET_STYLE_ID[g.bulletStyle], g.startUpTime, g.bink,
      g.movementAcc, g.bulletSpread, g.recoil, g.push, g.inheritedVelocity,
    ];
    for (const v of fields) {
      hash = (hash + (((hash << 5) >>> 0) + Math.round(1000 * v))) >>> 0;
    }
  }
  return hash.toString(16).toUpperCase().padStart(8, '0');
}

export function getAllWeapons(realistic: boolean): WeaponDef[] {
  return [...PRIMARY_WEAPON_IDS, ...SECONDARY_WEAPON_IDS].map((id) => getWeaponDef(id, realistic));
}
