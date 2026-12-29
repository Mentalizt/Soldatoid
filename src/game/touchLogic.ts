export type MoveDir = 'left' | 'right' | null;

export const JETPACK_HOLD_DELAY_MS = 500;

export interface MoveStickResult {
  knobX: number;
  knobY: number;
  active: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jet: boolean;
  isUpSector: boolean;
  nextDir: MoveDir;
}

const CENTER_DEADZONE_RATIO = 0.15;
const VERTICAL_RETAIN_UX = 0.18; // ±10° around straight up keeps current jet direction
const DOWN_STOP_UX = 0.38; // ±22° around straight down stops horizontal walk (pure crouch)
const HORIZONTAL_SET_UX = 0.14;

export const AIM_DEADZONE_RATIO = 0.14;
export const AIM_FIRE_THRESHOLD = 0.9; // inner 90% aim only, outer 10% fire

export interface AimStickResult {
  knobX: number;
  knobY: number;
  active: boolean;
  twinAimActive: boolean;
  twinAimX: number;
  twinAimY: number;
  firing: boolean;
}

/**
 * Pure left-joystick mapper for OpenSoldat touch controls.
 * - Top 45° sector (-135° to -45°, i.e. -uy >= |ux|):
 *   First jumps (`up = true, jet = false`). Once `jetReady` is true (after
 *   JETPACK_HOLD_DELAY_MS = 500ms) and player has fuel, engages jetpack
 *   with `up = false` because physics.ts `else if (right && ctrl.up)` blocks
 *   `s.fx` horizontal motion when `ctrl.jet` resets `legsAnim` to FALL every tick!
 * - Bottom 45° sector (+45° to +135°, i.e. uy >= |ux|): Crouch / roll.
 *   Pulling straight down (|ux| <= DOWN_STOP_UX) stops horizontal walking cleanly.
 */
export function computeMoveStickInput(
  dx: number,
  dy: number,
  knobMax: number,
  prevDir: MoveDir,
  hasJetFuel = true,
  jetReady = true
): MoveStickResult {
  const dist = Math.hypot(dx, dy);
  if (dist < knobMax * CENTER_DEADZONE_RATIO) {
    return {
      knobX: 0,
      knobY: 0,
      active: true,
      left: false,
      right: false,
      up: false,
      down: false,
      jet: false,
      isUpSector: false,
      nextDir: null,
    };
  }

  const clamped = Math.min(dist, knobMax);
  const ang = Math.atan2(dy, dx);
  const knobX = Math.cos(ang) * clamped;
  const knobY = Math.sin(ang) * clamped;

  // Unit vector ensures angle sectors are consistent regardless of pull distance
  const ux = dx / dist;
  const uy = dy / dist;

  // Exact ±45° top and bottom wedges (90° total span each)
  const isUpJet = -uy >= Math.abs(ux);
  const isDown = uy >= Math.abs(ux);

  let nextDir: MoveDir = prevDir;
  let left = false;
  let right = false;

  if (isUpJet) {
    // Inside top 45° wedge: retain previous horizontal direction unless clearly pushing opposite side
    if (ux > VERTICAL_RETAIN_UX) {
      nextDir = 'right';
    } else if (ux < -VERTICAL_RETAIN_UX) {
      nextDir = 'left';
    }
    if (nextDir === 'right') right = true;
    else if (nextDir === 'left') left = true;
  } else if (isDown) {
    // Inside bottom 45° wedge: straight down stops walking; angled down keeps crouch-walk/roll
    if (ux > DOWN_STOP_UX) {
      nextDir = 'right';
      right = true;
    } else if (ux < -DOWN_STOP_UX) {
      nextDir = 'left';
      left = true;
    } else {
      nextDir = null;
      left = false;
      right = false;
    }
  } else {
    if (ux > HORIZONTAL_SET_UX) {
      nextDir = 'right';
      right = true;
    } else if (ux < -HORIZONTAL_SET_UX) {
      nextDir = 'left';
      left = true;
    } else if (prevDir === 'right') {
      right = true;
    } else if (prevDir === 'left') {
      left = true;
    }
  }

  const jet = isUpJet && hasJetFuel && jetReady;
  const up = isUpJet && !jet;
  const down = isDown;

  return {
    knobX,
    knobY,
    active: true,
    left,
    right,
    up,
    down,
    jet,
    isUpSector: isUpJet,
    nextDir,
  };
}

/**
 * Pure right-joystick mapper for OpenSoldat touch controls.
 * - Inner 90% (mag < 0.9): aim & camera look-ahead only (no firing).
 * - Outer 10% (mag >= 0.9): aim + fire.
 */
export function computeAimStickInput(
  dx: number,
  dy: number,
  knobMax: number
): AimStickResult {
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, knobMax);
  const ang = Math.atan2(dy, dx);
  const knobX = dist > 0.01 ? Math.cos(ang) * clamped : 0;
  const knobY = dist > 0.01 ? Math.sin(ang) * clamped : 0;
  const twinAimX = knobMax > 0 ? knobX / knobMax : 0;
  const twinAimY = knobMax > 0 ? knobY / knobMax : 0;
  const mag = Math.hypot(twinAimX, twinAimY);

  const twinAimActive = mag > AIM_DEADZONE_RATIO;
  const firing = mag >= AIM_FIRE_THRESHOLD;

  return {
    knobX,
    knobY,
    active: true,
    twinAimActive,
    twinAimX: twinAimActive ? twinAimX : 0,
    twinAimY: twinAimActive ? twinAimY : 0,
    firing,
  };
}
