export interface PoaFramePoint {
  x: number;
  y: number;
}

export interface PoaAnimation {
  name: string;
  speed: number;
  loop: boolean;
  frames: PoaFramePoint[][]; // frames[frameIdx][jointIdx 0..19 for OpenSoldat joints 1..20]
}

const POA_SCALE = 3; // Anims.pas:50
const MAX_POS_INDEX = 20; // Anims.pas:16
const MAX_FRAMES_INDEX = 40; // Anims.pas:17

// Exact Speed and Loop flags from shared/Anims.pas LoadAnimObjects
const POA_DEFAULTS: Record<string, { speed: number; loop: boolean }> = {
  stoi: { speed: 3, loop: true },
  biega: { speed: 1, loop: true },
  biegatyl: { speed: 1, loop: true },
  skok: { speed: 1, loop: false },
  skokwbok: { speed: 1, loop: false },
  spada: { speed: 1, loop: false },
  kuca: { speed: 1, loop: false },
  kucaidzie: { speed: 2, loop: true },
  laduje: { speed: 2, loop: false },
  rzuca: { speed: 1, loop: false },
  odrzut: { speed: 1, loop: false },
  odrzut2: { speed: 1, loop: false },
  shotgun: { speed: 1, loop: false },
  clipout: { speed: 3, loop: false },
  clipin: { speed: 3, loop: false },
  slideback: { speed: 2, loop: true },
  change: { speed: 1, loop: false },
  wyrzuca: { speed: 1, loop: false },
  bezbroni: { speed: 3, loop: false },
  bije: { speed: 1, loop: false },
  strzala: { speed: 1, loop: false },
  barret: { speed: 9, loop: false },
  skokdolobrot: { speed: 1, loop: false },
  skokdolobrottyl: { speed: 1, loop: false },
  kucaidzietyl: { speed: 2, loop: true },
  cigar: { speed: 3, loop: false },
  match: { speed: 3, loop: false },
  smoke: { speed: 4, loop: false },
  wipe: { speed: 4, loop: false },
  krocze: { speed: 2, loop: false },
  szcza: { speed: 8, loop: false },
  samo: { speed: 3, loop: false },
  samo2: { speed: 3, loop: false },
  takeoff: { speed: 2, loop: false },
  lezy: { speed: 1, loop: false },
  cieszy: { speed: 3, loop: false },
  celuje: { speed: 2, loop: false },
  gora: { speed: 2, loop: false },
  lezyidzie: { speed: 2, loop: true },
  wstaje: { speed: 1, loop: false },
  celujeodrzut: { speed: 1, loop: false },
  goraodrzut: { speed: 1, loop: false },
  kolba: { speed: 1, loop: false },
  rucha: { speed: 3, loop: false },
};

/**
 * Parses an authentic OpenSoldat text .POA animation file (shared/Anims.pas:94-142).
 * Each block contains NEXTFRAME markers and 4-line joint records:
 *   jointIndex (1..20), X, Y, Z
 * mapped as Pos[p].X = -3 * X / 1.1, Pos[p].Y = -3 * Z.
 */
export function parsePoaFile(text: string, fileName: string): PoaAnimation | null {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim());
  const frames: PoaFramePoint[][] = [new Array(MAX_POS_INDEX)];
  let numFrames = 1;
  let i = 0;

  while (i < lines.length) {
    const r1 = lines[i++];
    if (!r1) continue;
    const upper = r1.toUpperCase();
    if (upper === 'ENDFILE') break;
    if (upper === 'NEXTFRAME') {
      if (numFrames === MAX_FRAMES_INDEX) break;
      numFrames++;
      frames.push(new Array(MAX_POS_INDEX));
      continue;
    }

    const r2 = lines[i++] ?? '';
    const r3 = lines[i++] ?? '';
    const r4 = lines[i++] ?? '';
    void r3;
    const p = parseInt(r1, 10);
    const xVal = parseFloat(r2.replace(',', '.'));
    const zVal = parseFloat(r4.replace(',', '.'));
    if (
      Number.isInteger(p) &&
      p >= 1 &&
      p <= MAX_POS_INDEX &&
      Number.isFinite(xVal) &&
      Number.isFinite(zVal)
    ) {
      frames[numFrames - 1][p - 1] = {
        x: (-POA_SCALE * xVal) / 1.1,
        y: -POA_SCALE * zVal,
      };
    }
  }

  // Drop empty leading frame if file started directly with NEXTFRAME
  const cleaned = frames.filter((f) => f.some((pt) => pt !== undefined));
  if (cleaned.length === 0) return null;

  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const name = base.replace(/\.poa$/i, '').toLowerCase();
  const meta = POA_DEFAULTS[name];

  return {
    name,
    speed: meta?.speed ?? 1,
    loop: meta?.loop ?? false, // Anims.pas:102 default Loop := False
    frames: cleaned,
  };
}
