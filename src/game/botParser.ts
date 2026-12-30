import { BOTS_DIFFICULTY, PLAYERNAME_CHARS } from './constants';
import type { WeaponId } from './types';

export interface ParsedBotProfile {
  name: string;
  shirt: string;
  pants: string;
  hair: string;
  jetColor: string;
  skinColor: string;
  head: 'helmet' | 'hat' | 'none';
  hairStyle: number; // SharedConfig.pas:208 Hair
  chainStyle: number; // SharedConfig.pas:219 Chain
  favPrimary: WeaponId;
  favSecondary: WeaponId;
  friend: string; // SharedConfig.pas:182 Friend
  accuracy: number; // SharedConfig.pas:183-184 integer scaled by bots_difficulty / 100
  deadKill: boolean; // SharedConfig.pas:185 Shoot_Dead
  grenadeFreq: number; // SharedConfig.pas:186 Grenade_Frequency
  onStartUse: number; // SharedConfig.pas:187 OnStartUse
  chatFreq: number; // SharedConfig.pas:188-189 Round(2.5 * Chat_Frequency)
  chatKill: string; // SharedConfig.pas:190 Chat_Kill
  chatDead: string; // SharedConfig.pas:191 Chat_Dead
  chatLowHealth: string; // SharedConfig.pas:192 Chat_LowHealth
  chatSeeEnemy: string; // SharedConfig.pas:193 Chat_SeeEnemy
  chatWinning: string; // SharedConfig.pas:194 Chat_Winning
  camper: number; // SharedConfig.pas:195 Camping
  dummy: boolean; // SharedConfig.pas:220 Dummy
}

function soldatColorToHex(raw: string, sectionName: string): string {
  const s = raw.trim();
  if (!s) throw new Error(`Value "${sectionName}" not found`);
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (s.startsWith('$')) {
    if (!/^\$[0-9a-f]+$/i.test(s)) throw new Error(`Value "${sectionName}" is not a number`);
    let n = parseInt(s.slice(1), 16) >>> 0;
    if (Number.isFinite(n)) {
      // Exact Util.pas:154-162 ColorToHex: shift 4 bits right while upper byte > 0, then extract $00BBGGRR
      while ((n & 0xff000000) !== 0) n >>>= 4;
      const r = n & 0xff;
      const g = (n >>> 8) & 0xff;
      const b = (n >>> 16) & 0xff;
      return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }
  }
  if (/^-?\d+$/.test(s)) {
    let dec = parseInt(s, 10);
    if (Number.isFinite(dec) && dec >= 0) {
      dec = dec >>> 0;
      while ((dec & 0xff000000) !== 0) dec >>>= 4;
      const r = dec & 0xff;
      const g = (dec >>> 8) & 0xff;
      const b = (dec >>> 16) & 0xff;
      return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }
  }
  throw new Error(`Value "${sectionName}" is not a number`);
}

function magicColorToHex(raw: string, sectionName: string): string {
  const s = raw.trim();
  if (!s) throw new Error(`Value "${sectionName}" not found`);
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  let n = NaN;
  if (s.startsWith('$') && /^\$[0-9a-f]+$/i.test(s)) {
    n = parseInt(s.slice(1), 16);
  } else if (/^-?\d+$/.test(s)) {
    n = parseInt(s, 10);
  }
  if (Number.isFinite(n) && n >= 0) {
    // SharedConfig.pas:60 ReadConfMagicColor keeps direct $00RRGGBB layout passed to RGBA()
    const r = (n >>> 16) & 0xff;
    const g = (n >>> 8) & 0xff;
    const b = n & 0xff;
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  throw new Error(`Value "${sectionName}" is not a number`);
}

// Exact OpenSoldat Guns[i].Name values matched by WeaponNameToNum (shared/Weapons.pas:1419-1432).
const WEAPON_NAME_MAP: Record<string, WeaponId> = {
  'desert eagles': 'eagle',
  'hk mp5': 'mp5',
  'ak-74': 'ak74',
  'steyr aug': 'steyr',
  'spas-12': 'spas12',
  'ruger 77': 'ruger',
  'm79': 'm79',
  'barrett m82a1': 'barrett',
  'fn minimi': 'm249',
  'xm214 minigun': 'minigun',
  'ussocom': 'colt',
  'combat knife': 'knife',
  'chainsaw': 'chainsaw',
  'law': 'law',
  'bow': 'bow',
  'flame bow': 'bow2',
  'flamer': 'flamer',
  'm2 mg': 'm2',
  'hands': 'noweapon',
};

const SECONDARY_BY_INDEX: WeaponId[] = ['colt', 'knife', 'chainsaw', 'law'];

function readConfStr(vals: Map<string, string>, key: string, allowBlank = false): string {
  const val = vals.get(key.toLowerCase()) ?? '';
  if (!val && !allowBlank) {
    throw new Error(`Value "${key}" not found`);
  }
  return val;
}

function readConfInt(vals: Map<string, string>, key: string): number {
  const val = readConfStr(vals, key, false);
  if (!/^-?\d+$/.test(val)) {
    throw new Error(`Value "${key}" is not a number`);
  }
  return parseInt(val, 10);
}

function readConfBool(vals: Map<string, string>, key: string, allowBlank = false): boolean {
  const val = readConfStr(vals, key, allowBlank);
  return val === '1';
}

/**
 * Parses an authentic OpenSoldat bots/*.bot INI file (shared/SharedConfig.pas:154-228).
 * Strictly requires [BOT] section and all non-AllowBlank ReadConf keys with zero invented fallbacks.
 */
export function parseBotFile(text: string, _fileName: string): ParsedBotProfile {
  let hasBotSection = false;
  let inBotSection = false;
  const vals = new Map<string, string>();

  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      const sec = line.slice(1, -1).trim().toUpperCase();
      inBotSection = sec === 'BOT';
      if (inBotSection) hasBotSection = true;
      continue;
    }
    if (!inBotSection) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const val = line.slice(eq + 1).trim();
    vals.set(key, val);
  }

  if (!hasBotSection) {
    throw new Error('Section "[Bot]" not found');
  }

  const favWeaponName = readConfStr(vals, 'Favourite_Weapon', false);
  const favPrimary = WEAPON_NAME_MAP[favWeaponName.toLowerCase()];
  if (!favPrimary) {
    throw new Error(`Unknown Favourite_Weapon "${favWeaponName}"`);
  }

  const secWepIdx = readConfInt(vals, 'Secondary_Weapon');
  if (secWepIdx < 0 || secWepIdx >= SECONDARY_BY_INDEX.length) {
    throw new Error(`Invalid Secondary_Weapon "${secWepIdx}"`);
  }
  const favSecondary = SECONDARY_BY_INDEX[secWepIdx];

  const friend = readConfStr(vals, 'Friend', true);
  // SharedConfig.pas:184 Trunc(Accuracy * (bots_difficulty.Value / 100))
  const accuracy = Math.trunc(readConfInt(vals, 'Accuracy') * (BOTS_DIFFICULTY / 100));
  const deadKill = readConfBool(vals, 'Shoot_Dead', false);
  const grenadeFreq = readConfInt(vals, 'Grenade_Frequency');
  const onStartUse = readConfInt(vals, 'OnStartUse');
  // SharedConfig.pas:189 Round(2.5 * ChatFreq)
  const chatFreq = Math.round(2.5 * readConfInt(vals, 'Chat_Frequency'));
  const chatKill = readConfStr(vals, 'Chat_Kill', true);
  const chatDead = readConfStr(vals, 'Chat_Dead', true);
  const chatLowHealth = readConfStr(vals, 'Chat_LowHealth', true);
  const chatSeeEnemy = readConfStr(vals, 'Chat_SeeEnemy', true);
  const chatWinning = readConfStr(vals, 'Chat_Winning', true);
  const camper = readConfInt(vals, 'Camping');
  const name = readConfStr(vals, 'Name', false).slice(0, PLAYERNAME_CHARS);
  const shirt = soldatColorToHex(readConfStr(vals, 'Color1', false), 'Color1');
  const pants = soldatColorToHex(readConfStr(vals, 'Color2', false), 'Color2');
  const skinColor = magicColorToHex(readConfStr(vals, 'Skin_Color', false), 'Skin_Color');
  const hair = soldatColorToHex(readConfStr(vals, 'Hair_Color', false), 'Hair_Color');
  const jetColor = '#ffbd24'; // DEFAULT_JETCOLOR (SharedConfig.pas:207)
  const hairStyle = readConfInt(vals, 'Hair');
  const headgear = readConfInt(vals, 'Headgear');
  const head: 'helmet' | 'hat' | 'none' = headgear === 0 ? 'none' : headgear === 2 ? 'hat' : 'helmet';
  const chainStyle = readConfInt(vals, 'Chain');
  const dummy = readConfBool(vals, 'Dummy', true);

  return {
    name,
    shirt,
    pants,
    hair,
    jetColor,
    skinColor,
    head,
    hairStyle,
    chainStyle,
    favPrimary,
    favSecondary,
    friend,
    accuracy,
    deadKill,
    grenadeFreq,
    onStartUse,
    chatFreq,
    chatKill,
    chatDead,
    chatLowHealth,
    chatSeeEnemy,
    chatWinning,
    camper,
    dummy,
  };
}
