export type MoveDir = 'left' | 'right' | null;

export interface MoveStickResult {
  knobX: number;
  knobY: number;
  active: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jet: boolean;
  nextDir: MoveDir;
}

const CENTER_DEADZONE_RATIO = 0.15;
const VERTICAL_RETAIN_UX = 0.18; // ±10° around straight up/down keeps current run direction
const HORIZONTAL_SET_UX = 0.14;

/**
 * Pure left-joystick mapper for OpenSoldat touch controls.
 * - Top 45° sector (-135° to -45°, i.e. -uy >= |ux|): Jetpack flight.
 *   Crucially, `up` is kept FALSE when jetpacking with fuel because
 *   physics.ts `else if (right && ctrl.up)` blocks `s.fx` horizontal motion
 *   when `ctrl.jet` resets `legsAnim` to FALL every tick!
 * - Bottom 45° sector (+45° to +135°, i.e. uy >= |ux|): Crouch / roll.
 * - Moving into either vertical sector retains `prevDir` so horizontal movement never stalls.
 */
export function computeMoveStickInput(
  dx: number,
  dy: number,
  knobMax: number,
  prevDir: MoveDir,
  hasJetFuel = true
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

  if (isUpJet || isDown) {
    // Inside top/bottom 45° wedges: retain previous horizontal direction unless clearly pushing opposite side
    if (ux > VERTICAL_RETAIN_UX) {
      nextDir = 'right';
    } else if (ux < -VERTICAL_RETAIN_UX) {
      nextDir = 'left';
    }
    if (nextDir === 'right') right = true;
    else if (nextDir === 'left') left = true;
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

  const jet = isUpJet && hasJetFuel;
  const up = isUpJet && !hasJetFuel;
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
    nextDir,
  };
}
