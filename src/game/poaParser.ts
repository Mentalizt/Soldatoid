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

/**
 * Parses an authentic OpenSoldat text .POA animation file (shared/Anims.pas:94-142).
 * Each block contains NEXTFRAME markers and 4-line joint records:
 *   jointIndex (1..20), X, Y, Z
 * mapped as Pos[p].X = -3 * X / 1.1, Pos[p].Y = -3 * Z.
 */
export function parsePoaFile(text: string, fileName: string): PoaAnimation | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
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
    const xVal = parseFloat(r2);
    const zVal = parseFloat(r4);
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

  return {
    name: fileName.replace(/\.poa$/i, '').toLowerCase(),
    speed: 1,
    loop: false, // Anims.pas:106 default Loop := False
    frames: cleaned,
  };
}
