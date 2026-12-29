import {
  clearPoaAnimationsForTest,
  clearPoObjectsForTest,
  setPoaAnimationForTest,
  setPoObjectForTest,
} from './assetPack';
import { parsePoaFile } from './poaParser';
import { parsePoFile } from './poParser';

export interface BotIniOptions {
  name?: string;
  color1?: string;
  color2?: string;
  skinColor?: string;
  hairColor?: string;
  hair?: number;
  headgear?: number;
  chain?: number;
  favWeapon?: string;
  secWeapon?: string;
  accuracy?: number;
  shootDead?: number;
  grenadeFreq?: number;
  onStartUse?: number;
  chatFreq?: number;
  camping?: number;
  friend?: string;
  dummy?: number;
  chatKill?: string;
  chatDead?: string;
  chatLowHealth?: string;
  chatSeeEnemy?: string;
  chatWinning?: string;
}

/**
 * Generates an OpenSoldat-compliant [BOT] INI string containing all required
 * SharedConfig.pas keys (exact match for LoadBotConfig).
 */
export function makeBotIni(opts: BotIniOptions = {}): string {
  const lines = [
    '[BOT]',
    `Name=${opts.name ?? 'TestBot'}`,
    `Color1=${opts.color1 ?? '$001020FF'}`,
    `Color2=${opts.color2 ?? '$00304050'}`,
    `Skin_Color=${opts.skinColor ?? '$00E6B478'}`,
    `Hair_Color=${opts.hairColor ?? '$00112233'}`,
    `Hair=${opts.hair ?? 0}`,
    `Headgear=${opts.headgear ?? 1}`,
    `Chain=${opts.chain ?? 0}`,
    `Favourite_Weapon=${opts.favWeapon ?? 'AK-74'}`,
    `Secondary_Weapon=${opts.secWeapon ?? '0'}`,
    `Accuracy=${opts.accuracy ?? 20}`,
    `Shoot_Dead=${opts.shootDead ?? 0}`,
    `Grenade_Frequency=${opts.grenadeFreq ?? 20}`,
    `OnStartUse=${opts.onStartUse ?? 0}`,
    `Chat_Frequency=${opts.chatFreq ?? 0}`,
    `Camping=${opts.camping ?? 0}`,
  ];
  if (opts.friend !== undefined) lines.push(`Friend=${opts.friend}`);
  if (opts.dummy !== undefined) lines.push(`Dummy=${opts.dummy}`);
  if (opts.chatKill !== undefined) lines.push(`Chat_Kill=${opts.chatKill}`);
  if (opts.chatDead !== undefined) lines.push(`Chat_Dead=${opts.chatDead}`);
  if (opts.chatLowHealth !== undefined) lines.push(`Chat_LowHealth=${opts.chatLowHealth}`);
  if (opts.chatSeeEnemy !== undefined) lines.push(`Chat_SeeEnemy=${opts.chatSeeEnemy}`);
  if (opts.chatWinning !== undefined) lines.push(`Chat_Winning=${opts.chatWinning}`);
  return lines.join('\n') + '\n';
}

// Minimal authentic gostek.po (24 points + 25 constraints aligned with Sprites.pas indices 2,4,20,21,23)
const TEST_GOSTEK_PO = [
  'P1', '-1', '0', '0',
  'P2', '1', '0', '0',
  'P3', '-1', '0', '2',
  'P4', '1', '0', '2',
  'P5', '-1', '0', '4',
  'P6', '0', '0', '4',
  'P7', '0', '0', '5',
  'P8', '0', '0', '6',
  'P9', '0', '0', '7',
  'P10', '-2', '0', '7',
  'P11', '2', '0', '7',
  'P12', '0', '0', '9',
  'P13', '-3', '0', '6',
  'P14', '3', '0', '6',
  'P15', '-3', '0', '5',
  'P16', '0', '0', '6',
  'P17', '-1', '0', '0',
  'P18', '1', '0', '0',
  'P19', '0', '0', '7',
  'P20', '0', '0', '8',
  'P21', '0', '0', '7',
  'P22', '0', '0', '6',
  'P23', '0', '0', '9',
  'P24', '0', '0', '8',
  'CONSTRAINTS',
  'P1', 'P3',   // 1
  'P3', 'P5',   // 2
  'P2', 'P4',   // 3
  'P4', 'P6',   // 4
  'P5', 'P6',   // 5
  'P5', 'P7',   // 6
  'P6', 'P7',   // 7
  'P7', 'P8',   // 8
  'P8', 'P9',   // 9
  'P9', 'P10',  // 10
  'P9', 'P11',  // 11
  'P10', 'P13', // 12
  'P11', 'P14', // 13
  'P13', 'P15', // 14
  'P14', 'P16', // 15
  'P6', 'P8',   // 16
  'P8', 'P10',  // 17
  'P8', 'P11',  // 18
  'P5', 'P8',   // 19
  'P9', 'P12',  // 20 (HEADCHOP neck constraint)
  'P1', 'P6',   // 21
  'P10', 'P15', // 22
  'P2', 'P5',   // 23
  'P11', 'P16', // 24
  'P12', 'P19', // 25
  'ENDFILE',
].join('\n');

const TEST_POA_BASE_POINTS: Array<[number, number, number]> = [
  [-1, 0, 0],
  [1, 0, 0],
  [-1, 0, 2],
  [1, 0, 2],
  [-1, 0, 4],
  [0, 0, 4],
  [0, 0, 5],
  [0, 0, 6],
  [0, 0, 7],
  [-2, 0, 7],
  [2, 0, 7],
  [0, 0, 9],
  [-3, 0, 6],
  [3, 0, 6],
  [-3, 0, 5],
  [0, 0, 5.5],
  [-1, 0, 0],
  [1, 0, 0],
  [0, 0, 7],
  [0, 0, 8],
];

function buildTestPoaText(frames = 2): string {
  const lines: string[] = [];
  for (let f = 0; f < frames; f++) {
    if (f > 0) lines.push('NEXTFRAME');
    for (let i = 0; i < 20; i++) {
      const [x, y, z] = TEST_POA_BASE_POINTS[i];
      lines.push(String(i + 1), String(x), String(y), String(z));
    }
  }
  lines.push('ENDFILE');
  return lines.join('\n');
}

const TEST_POA_NAMES = [
  'stoi', 'biegnij', 'biegnijs', 'skok', 'krec', 'spad', 'kuc', 'kucidzie',
  'lez', 'lezidzie', 'skokwbok', 'przewrot', 'przewrottyl', 'wstaje', 'skokpd',
  'przyloz', 'celuj', 'zmien', 'rzuc', 'rzucbron', 'kolba', 'knife', 'punch',
  'przeladuj', 'przeladujspas', 'clipout', 'clipin', 'slideback', 'weaponnone',
  'cieszy', 'rucha', 'cygaro', 'zapal', 'pal', 'wytrzyj', 'zdejmij', 'krocze',
  'sikaj', 'litosci', 'litosci2', 'wskaz',
];

export function registerTestGostekFixtures(): void {
  const po = parsePoFile(TEST_GOSTEK_PO, 'objects/gostek.po');
  if (po) setPoObjectForTest(po);
  const poaText = buildTestPoaText(2);
  for (const name of TEST_POA_NAMES) {
    const poa = parsePoaFile(poaText, `anims/${name}.poa`);
    if (poa) setPoaAnimationForTest(poa);
  }
}

export function clearTestGostekFixtures(): void {
  clearPoObjectsForTest();
  clearPoaAnimationsForTest();
}
