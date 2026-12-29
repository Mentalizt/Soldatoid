import { BOTS_DIFFICULTY } from './constants';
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

function soldatColorToHex(raw: string, fallback: string): string {
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (s.startsWith('$')) {
    const n = parseInt(s.slice(1), 16);
    if (Number.isFinite(n)) {
      // Delphi TColor is $00BBGGRR
      const r = n & 0xff;
      const g = (n >>> 8) & 0xff;
      const b = (n >>> 16) & 0xff;
      return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }
  }
  const dec = parseInt(s, 10);
  if (Number.isFinite(dec) && dec >= 0) {
    const r = dec & 0xff;
    const g = (dec >>> 8) & 0xff;
    const b = (dec >>> 16) & 0xff;
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return fallback;
}

function magicColorToHex(raw: string, fallback: string): string {
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  const n = s.startsWith('$') ? parseInt(s.slice(1), 16) : parseInt(s, 10);
  if (Number.isFinite(n) && n >= 0) {
    // SharedConfig.pas:60 ReadConfMagicColor keeps direct $00RRGGBB layout passed to RGBA()
    const r = (n >>> 16) & 0xff;
    const g = (n >>> 8) & 0xff;
    const b = n & 0xff;
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return fallback;
}

// Exact OpenSoldat Guns[i].Name values matched by WeaponNameToNum (shared/Weapons.pas:1419-1432)
const WEAPON_NAME_MAP: Record<string, WeaponId> = {
  'desert eagles': 'eagle',
  'hk mp5': 'mp5',
  'ak-74': 'ak74',
  'steyr aug': 'steyr',
  'spas-12': 'spas12',
  'ruger 77': 'ruger',
  'm79': 'm79',
  'barrett m82a1': 'barrett',
  'barret m82a1': 'barrett',
  'fn minimi': 'm249',
  'xm214 minigun': 'minigun',
  'ussocom': 'colt',
  'combat knife': 'knife',
  'chainsaw': 'chainsaw',
  'law': 'law',
  'm72 law': 'law',
  'rambo bow': 'bow',
  'flamed arrows': 'bow2',
  'flamer': 'flamer',
  'stationary gun': 'm2',
  'hands': 'noweapon',
};

const SECONDARY_BY_INDEX: WeaponId[] = ['colt', 'knife', 'chainsaw', 'law'];

/**
 * Parses an authentic OpenSoldat bots/*.bot INI file (shared/SharedConfig.pas:154-228).
 */
export function parseBotFile(text: string, fileName: string): ParsedBotProfile {
  const fallbackName = fileName.replace(/\.bot$/i, '') || 'Bot';
  let name = fallbackName;
  let shirt = '#555d59';
  let pants = '#2a2e2c';
  let hair = '#262018';
  const jetColor = '#ffbd24'; // DEFAULT_JETCOLOR (SharedConfig.pas:207)
  let skinColor = '#e6b478'; // cl_player_skin default ($00E6B478)
  let head: 'helmet' | 'hat' | 'none' = 'none';
  let hairStyle = 0;
  let chainStyle = 0;
  let favPrimary: WeaponId = 'ak74';
  let favSecondary: WeaponId = 'colt';
  let friend = '';
  let accuracy = 0;
  let deadKill = false;
  let grenadeFreq = 0;
  let onStartUse = 0;
  let chatFreq = 0;
  let chatKill = '';
  let chatDead = '';
  let chatLowHealth = '';
  let chatSeeEnemy = '';
  let chatWinning = '';
  let camper = 0;
  let dummy = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#') || line.startsWith('[')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const val = line.slice(eq + 1).trim();

    switch (key) {
      case 'name':
        if (val) name = val.slice(0, 24);
        break;
      case 'color1':
        shirt = soldatColorToHex(val, shirt);
        break;
      case 'color2':
        pants = soldatColorToHex(val, pants);
        break;
      case 'hair_color':
        hair = soldatColorToHex(val, hair);
        break;
      case 'skin_color':
        skinColor = magicColorToHex(val, skinColor);
        break;
      case 'hair': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) hairStyle = num;
        break;
      }
      case 'headgear': {
        const hs = parseInt(val, 10);
        head = hs === 0 ? 'none' : hs === 2 ? 'hat' : 'helmet';
        break;
      }
      case 'chain': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) chainStyle = num;
        break;
      }
      case 'favourite_weapon': {
        const mapped = WEAPON_NAME_MAP[val.toLowerCase()];
        if (mapped) favPrimary = mapped;
        break;
      }
      case 'secondary_weapon': {
        const idx = parseInt(val, 10);
        if (Number.isInteger(idx) && idx >= 0 && idx < SECONDARY_BY_INDEX.length) {
          favSecondary = SECONDARY_BY_INDEX[idx];
        }
        break;
      }
      case 'friend':
        friend = val;
        break;
      case 'accuracy': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) {
          // SharedConfig.pas:184 Trunc(Accuracy * (bots_difficulty.Value / 100))
          accuracy = Math.trunc(num * (BOTS_DIFFICULTY / 100));
        }
        break;
      }
      case 'shoot_dead': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) deadKill = num !== 0;
        break;
      }
      case 'grenade_frequency': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) grenadeFreq = num;
        break;
      }
      case 'onstartuse': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) onStartUse = num;
        break;
      }
      case 'chat_frequency': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) {
          // SharedConfig.pas:189 Round(2.5 * ChatFreq)
          chatFreq = Math.round(2.5 * num);
        }
        break;
      }
      case 'chat_kill':
        chatKill = val;
        break;
      case 'chat_dead':
        chatDead = val;
        break;
      case 'chat_lowhealth':
        chatLowHealth = val;
        break;
      case 'chat_seeenemy':
        chatSeeEnemy = val;
        break;
      case 'chat_winning':
        chatWinning = val;
        break;
      case 'camping': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) camper = num;
        break;
      }
      case 'dummy': {
        const num = parseInt(val, 10);
        if (Number.isFinite(num)) dummy = num !== 0;
        else dummy = val.toLowerCase() === 'true';
        break;
      }
      default:
        break;
    }
  }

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
