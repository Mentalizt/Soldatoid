import React, { useEffect, useRef, useState } from 'react';
import type { InputState } from '../game/engine';
import {
  AIM_FIRE_THRESHOLD,
  computeAimStickInput,
  computeMoveStickInput,
  JETPACK_HOLD_DELAY_MS,
  type MoveDir,
} from '../game/touchLogic';

interface TouchControlsProps {
  inputRef: React.MutableRefObject<InputState>;
  onSmartUse: () => void;
  hasJetFuel?: boolean;
  radioAvailable?: boolean;
  radioOpen?: boolean;
  onToggleRadio?: () => void;
}

// Main twin sticks: 96x96px base, 32x32px knob
const STICK_SIZE = 96;
const STICK_RADIUS = STICK_SIZE / 2; // 48px
const KNOB_SIZE = 32;
const KNOB_MAX = STICK_RADIUS - KNOB_SIZE / 2; // 32px max travel reaches inner rim

// Mini joystick buttons (GRN & F): 48x48px base, 28x28px knob holding icon cleanly
const MINI_STICK_SIZE = 48;
const MINI_STICK_RADIUS = MINI_STICK_SIZE / 2; // 24px
const MINI_KNOB_SIZE = 28;
const MINI_KNOB_MAX = MINI_STICK_RADIUS - MINI_KNOB_SIZE / 2; // 10px max travel
const MINI_DRAG_THRESHOLD = 5; // px before applying directional throw aim

export const TouchControls: React.FC<TouchControlsProps> = ({
  inputRef,
  onSmartUse,
  hasJetFuel = true,
  radioAvailable = false,
  radioOpen = false,
  onToggleRadio,
}) => {
  const hasJetFuelRef = useRef<boolean>(hasJetFuel);
  hasJetFuelRef.current = hasJetFuel;

  const [proneActive, setProneActive] = useState<boolean>(inputRef.current.prone);

  // Sync PRN visual highlight if prone changes externally (e.g. keyboard/respawn)
  useEffect(() => {
    const id = window.setInterval(() => {
      setProneActive((prev) => (prev === inputRef.current.prone ? prev : inputRef.current.prone));
    }, 150);
    return () => window.clearInterval(id);
  }, [inputRef]);

  // ----------------------------------------------------
  // LEFT STICK: Movement, Jump then 0.5s Jetpack, Bottom-45° Crouch
  // ----------------------------------------------------
  const movePointerId = useRef<number | null>(null);
  const moveCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastMoveDir = useRef<MoveDir>(null);
  const lastMovePos = useRef<{ cx: number; cy: number } | null>(null);
  const jetUnlockedRef = useRef<boolean>(false);
  const upHoldTimerRef = useRef<number | null>(null);
  const [moveKnob, setMoveKnob] = useState({
    x: 0,
    y: 0,
    active: false,
    jet: false,
    down: false,
  });

  const clearUpHoldTimer = () => {
    if (upHoldTimerRef.current !== null) {
      window.clearTimeout(upHoldTimerRef.current);
      upHoldTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (upHoldTimerRef.current !== null) {
        window.clearTimeout(upHoldTimerRef.current);
        upHoldTimerRef.current = null;
      }
    };
  }, []);

  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (movePointerId.current !== null) return;
    movePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const r = e.currentTarget.getBoundingClientRect();
    moveCenter.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    updateMoveStick(e.clientX, e.clientY);
  };

  const updateMoveStick = (cx: number, cy: number) => {
    lastMovePos.current = { cx, cy };
    const dx = cx - moveCenter.current.x;
    const dy = cy - moveCenter.current.y;
    const ux = Math.hypot(dx, dy) > 0 ? dx / Math.hypot(dx, dy) : 0;
    const uy = Math.hypot(dx, dy) > 0 ? dy / Math.hypot(dx, dy) : 0;
    const enteringUp = Math.hypot(dx, dy) >= KNOB_MAX * 0.15 && -uy >= Math.abs(ux);

    if (enteringUp) {
      if (!jetUnlockedRef.current && upHoldTimerRef.current === null) {
        upHoldTimerRef.current = window.setTimeout(() => {
          upHoldTimerRef.current = null;
          jetUnlockedRef.current = true;
          if (movePointerId.current !== null && lastMovePos.current) {
            updateMoveStick(lastMovePos.current.cx, lastMovePos.current.cy);
          }
        }, JETPACK_HOLD_DELAY_MS);
      }
    } else {
      clearUpHoldTimer();
      jetUnlockedRef.current = false;
    }

    const res = computeMoveStickInput(
      dx,
      dy,
      KNOB_MAX,
      lastMoveDir.current,
      hasJetFuelRef.current,
      jetUnlockedRef.current
    );
    lastMoveDir.current = res.nextDir;

    const inp = inputRef.current;
    inp.left = res.left;
    inp.right = res.right;
    if (res.up && !inp.up) {
      inp.jumpJustPressed = true;
    }
    inp.up = res.up;
    inp.jet = res.jet;
    inp.down = res.down;

    if (res.jet || res.up) {
      if (inp.prone) {
        inp.prone = false;
        setProneActive(false);
      }
    }

    setMoveKnob({
      x: res.knobX,
      y: res.knobY,
      active: res.active,
      jet: res.jet,
      down: res.down,
    });
  };

  const handleMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (movePointerId.current !== e.pointerId) return;
    movePointerId.current = null;
    lastMoveDir.current = null;
    lastMovePos.current = null;
    clearUpHoldTimer();
    jetUnlockedRef.current = false;
    const inp = inputRef.current;
    inp.left = false;
    inp.right = false;
    inp.up = false;
    inp.down = false;
    inp.jet = false;
    setMoveKnob({ x: 0, y: 0, active: false, jet: false, down: false });
  };

  // ----------------------------------------------------
  // RIGHT STICK: 360° Aim & Auto-Fire
  // ----------------------------------------------------
  const aimPointerId = useRef<number | null>(null);
  const aimCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0, active: false, firing: false });

  const handleAimDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (aimPointerId.current !== null) return;
    aimPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const r = e.currentTarget.getBoundingClientRect();
    aimCenter.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    updateAimStick(e.clientX, e.clientY);
  };

  const updateAimStick = (cx: number, cy: number) => {
    const dx = cx - aimCenter.current.x;
    const dy = cy - aimCenter.current.y;
    const res = computeAimStickInput(dx, dy, KNOB_MAX);

    const inp = inputRef.current;
    inp.twinAimActive = res.twinAimActive;
    inp.twinAimX = res.twinAimX;
    inp.twinAimY = res.twinAimY;
    if (res.firing && !inp.fire) {
      inp.fireJustPressed = true;
    }
    inp.fire = res.firing;
    setAimKnob({ x: res.knobX, y: res.knobY, active: res.active, firing: res.firing });
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (aimPointerId.current !== e.pointerId) return;
    aimPointerId.current = null;
    const inp = inputRef.current;
    inp.fire = false;
    inp.twinAimActive = false;
    inp.twinAimX = 0;
    inp.twinAimY = 0;
    setAimKnob({ x: 0, y: 0, active: false, firing: false });
  };

  // ----------------------------------------------------
  // GRN MINI JOYSTICK: Instant max-power grenade throw on release
  // ----------------------------------------------------
  const grnPointerId = useRef<number | null>(null);
  const grnCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const grnDragged = useRef<boolean>(false);
  const grnLastDir = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const [grnState, setGrnState] = useState({ x: 0, y: 0, active: false });

  const handleGrnDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (grnPointerId.current !== null) return;
    grnPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const r = e.currentTarget.getBoundingClientRect();
    grnCenter.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    grnDragged.current = false;
    setGrnState({ x: 0, y: 0, active: true });
  };

  const handleGrnMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (grnPointerId.current !== e.pointerId) return;
    const dx = e.clientX - grnCenter.current.x;
    const dy = e.clientY - grnCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MINI_KNOB_MAX);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0.01 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0.01 ? Math.sin(ang) * clamped : 0;

    if (dist >= MINI_DRAG_THRESHOLD) {
      grnDragged.current = true;
      grnLastDir.current = { x: Math.cos(ang), y: Math.sin(ang) };
    }

    setGrnState({ x: kx, y: ky, active: true });
  };

  const handleGrnUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (grnPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    grnPointerId.current = null;

    if (grnDragged.current) {
      inputRef.current.instantThrowAimX = grnLastDir.current.x;
      inputRef.current.instantThrowAimY = grnLastDir.current.y;
    } else {
      inputRef.current.instantThrowAimX = undefined;
      inputRef.current.instantThrowAimY = undefined;
    }
    inputRef.current.instantThrowGrenade = true;

    grnDragged.current = false;
    setGrnState({ x: 0, y: 0, active: false });
  };

  // ----------------------------------------------------
  // F MINI JOYSTICK: Instant max-power weapon / knife throw on release
  // ----------------------------------------------------
  const fPointerId = useRef<number | null>(null);
  const fCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fDragged = useRef<boolean>(false);
  const fLastDir = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const [fState, setFState] = useState({ x: 0, y: 0, active: false });

  const handleFDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (fPointerId.current !== null) return;
    fPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const r = e.currentTarget.getBoundingClientRect();
    fCenter.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    fDragged.current = false;
    setFState({ x: 0, y: 0, active: true });
  };

  const handleFMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fPointerId.current !== e.pointerId) return;
    const dx = e.clientX - fCenter.current.x;
    const dy = e.clientY - fCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MINI_KNOB_MAX);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0.01 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0.01 ? Math.sin(ang) * clamped : 0;

    if (dist >= MINI_DRAG_THRESHOLD) {
      fDragged.current = true;
      fLastDir.current = { x: Math.cos(ang), y: Math.sin(ang) };
    }

    setFState({ x: kx, y: ky, active: true });
  };

  const handleFUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    fPointerId.current = null;

    if (fDragged.current) {
      inputRef.current.instantThrowAimX = fLastDir.current.x;
      inputRef.current.instantThrowAimY = fLastDir.current.y;
    } else {
      inputRef.current.instantThrowAimX = undefined;
      inputRef.current.instantThrowAimY = undefined;
    }
    onSmartUse();

    fDragged.current = false;
    setFState({ x: 0, y: 0, active: false });
  };

  // Transparent circular 32x32 button style (zero fill, crisp outline + icon)
  const round32Btn =
    'pointer-events-auto absolute select-none touch-none rounded-full border border-white/35 bg-transparent text-[#eef2ea]/90 active:border-[#ffd294] active:bg-[#e07d2a]/20 active:text-[#ffd294] flex items-center justify-center cursor-pointer transition-transform active:scale-95';

  return (
    <div
      className="fixed inset-0 w-full h-full z-20 pointer-events-none select-none touch-none overflow-hidden"
      data-testid="touch-controls"
    >
      {/* ------------------------------------------------------------------ */}
      {/* SOL JOYSTICK: 96x96px, 32px soldan, 48px alttan, knob 32x32px      */}
      {/* ------------------------------------------------------------------ */}
      <div
        role="group"
        aria-label="Move Joystick"
        data-testid="move-stick"
        onPointerDown={handleMoveDown}
        onPointerMove={(e) => {
          if (movePointerId.current === e.pointerId) updateMoveStick(e.clientX, e.clientY);
        }}
        onPointerUp={handleMoveUp}
        onPointerCancel={handleMoveUp}
        className="pointer-events-auto absolute rounded-full border bg-transparent"
        style={{
          width: STICK_SIZE,
          height: STICK_SIZE,
          left: '32px',
          bottom: '48px',
          borderColor: moveKnob.jet
            ? 'rgba(255, 176, 80, 0.7)'
            : moveKnob.down
              ? 'rgba(130, 195, 255, 0.65)'
              : 'rgba(255, 255, 255, 0.30)',
        }}
      >
        {/* Subtle 45° sector divider ticks & jet/crouch direction icons (no text) */}
        <svg
          width={STICK_SIZE}
          height={STICK_SIZE}
          viewBox="0 0 96 96"
          className="absolute pointer-events-none"
          style={{ left: -1, top: -1 }}
        >
          {/* Faint 45° wedge tick marks along outer rim */}
          <line x1="15" y1="15" x2="21" y2="21" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="81" y1="15" x2="75" y2="21" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="15" y1="81" x2="21" y2="75" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          <line x1="81" y1="81" x2="75" y2="75" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          {/* Top chevron (jetpack) */}
          <path
            d="M43 15 L48 10 L53 15"
            fill="none"
            stroke={moveKnob.jet ? '#ffb85c' : 'rgba(255,255,255,0.38)'}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Bottom chevron (crouch) */}
          <path
            d="M43 81 L48 86 L53 81"
            fill="none"
            stroke={moveKnob.down ? '#82c3ff' : 'rgba(255,255,255,0.38)'}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Left / right chevrons */}
          <path
            d="M15 43 L10 48 L15 53"
            fill="none"
            stroke="rgba(255,255,255,0.30)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M81 43 L86 48 L81 53"
            fill="none"
            stroke="rgba(255,255,255,0.30)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Hollow translucent 32x32 knob */}
        <div
          data-testid="move-knob"
          className="absolute rounded-full border pointer-events-none flex items-center justify-center"
          style={{
            width: KNOB_SIZE,
            height: KNOB_SIZE,
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${moveKnob.x}px), calc(-50% + ${moveKnob.y}px))`,
            backgroundColor: moveKnob.jet
              ? 'rgba(224, 125, 42, 0.22)'
              : moveKnob.active
                ? 'rgba(255, 255, 255, 0.12)'
                : 'rgba(255, 255, 255, 0.04)',
            borderColor: moveKnob.jet
              ? '#ffd294'
              : moveKnob.active
                ? 'rgba(255, 255, 255, 0.85)'
                : 'rgba(255, 255, 255, 0.50)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: moveKnob.jet ? '#ffd294' : 'rgba(255,255,255,0.55)',
            }}
          />
        </div>
      </div>

      {/* RADIO TUŞU: Sol joystiğin sol altında, 32x32px yuvarlak, saydam (sv_radio, CTF/INF/HTF) */}
      {radioAvailable && onToggleRadio && (
        <button
          type="button"
          data-testid="radio-btn"
          aria-pressed={radioOpen}
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleRadio();
          }}
          className={round32Btn}
          style={{
            width: 32,
            height: 32,
            left: '8px',
            bottom: '12px',
            borderColor: radioOpen ? '#d2d205' : undefined,
            color: radioOpen ? '#f4f470' : undefined,
            backgroundColor: radioOpen ? 'rgba(210, 210, 5, 0.18)' : undefined,
          }}
          title="Radio"
          aria-label="Radio Menu"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none select-none"
          >
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
            <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
            <circle cx="12" cy="12" r="2" />
            <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
            <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
          </svg>
        </button>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* SAĞ JOYSTICK: 96x96px, 32px sağdan, 48px alttan, knob 32x32px     */}
      {/* ------------------------------------------------------------------ */}
      <div
        role="group"
        aria-label="Aim Joystick"
        data-testid="aim-stick"
        onPointerDown={handleAimDown}
        onPointerMove={(e) => {
          if (aimPointerId.current === e.pointerId) updateAimStick(e.clientX, e.clientY);
        }}
        onPointerUp={handleAimUp}
        onPointerCancel={handleAimUp}
        className="pointer-events-auto absolute rounded-full border bg-transparent"
        style={{
          width: STICK_SIZE,
          height: STICK_SIZE,
          right: '32px',
          bottom: '48px',
          borderColor: aimKnob.firing
            ? 'rgba(255, 100, 60, 0.85)'
            : aimKnob.active
              ? 'rgba(255, 218, 120, 0.65)'
              : 'rgba(255, 255, 255, 0.30)',
        }}
      >
        {/* Minimal crosshair reticle guide inside transparent ring */}
        <svg
          width={STICK_SIZE}
          height={STICK_SIZE}
          viewBox="0 0 96 96"
          className="absolute pointer-events-none"
          style={{ left: -1, top: -1 }}
        >
          <circle
            cx="48"
            cy="48"
            r={Math.round(KNOB_MAX * AIM_FIRE_THRESHOLD * 10) / 10}
            fill="none"
            stroke="rgba(255, 130, 90, 0.35)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line x1="48" y1="10" x2="48" y2="18" stroke="rgba(255,218,120,0.32)" strokeWidth="1.2" />
          <line x1="48" y1="78" x2="48" y2="86" stroke="rgba(255,218,120,0.32)" strokeWidth="1.2" />
          <line x1="10" y1="48" x2="18" y2="48" stroke="rgba(255,218,120,0.32)" strokeWidth="1.2" />
          <line x1="78" y1="48" x2="86" y2="48" stroke="rgba(255,218,120,0.32)" strokeWidth="1.2" />
        </svg>

        {/* Hollow translucent 32x32 knob */}
        <div
          data-testid="aim-knob"
          className="absolute rounded-full border pointer-events-none flex items-center justify-center"
          style={{
            width: KNOB_SIZE,
            height: KNOB_SIZE,
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${aimKnob.x}px), calc(-50% + ${aimKnob.y}px))`,
            backgroundColor: aimKnob.firing
              ? 'rgba(235, 70, 45, 0.28)'
              : aimKnob.active
                ? 'rgba(255, 195, 75, 0.16)'
                : 'rgba(255, 255, 255, 0.04)',
            borderColor: aimKnob.firing
              ? '#ffc4b0'
              : aimKnob.active
                ? '#ffda78'
                : 'rgba(255, 224, 130, 0.55)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: aimKnob.firing ? '#ff8b66' : 'rgba(255, 224, 130, 0.65)',
            }}
          />
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* GRN MİNİ JOYSTICK: Sağ joystick üstünde (4px ara), sağdan 32px     */}
      {/* 48x48px, saydam iç, bomba ikonu knob içinde, bırakınca anında max  */}
      {/* ------------------------------------------------------------------ */}
      <div
        role="group"
        aria-label="Grenade Joystick"
        data-testid="grn-stick"
        onPointerDown={handleGrnDown}
        onPointerMove={handleGrnMove}
        onPointerUp={handleGrnUp}
        onPointerCancel={handleGrnUp}
        className="pointer-events-auto absolute rounded-full border bg-transparent cursor-pointer"
        style={{
          width: MINI_STICK_SIZE,
          height: MINI_STICK_SIZE,
          right: '32px',
          bottom: '148px',
          borderColor: grnState.active ? '#ff8b55' : 'rgba(255, 255, 255, 0.30)',
        }}
        title="Grenade (Release to Throw)"
      >
        {/* Moving transparent knob holding grenade SVG icon */}
        <div
          className="absolute rounded-full border pointer-events-none flex items-center justify-center"
          style={{
            width: MINI_KNOB_SIZE,
            height: MINI_KNOB_SIZE,
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${grnState.x}px), calc(-50% + ${grnState.y}px))`,
            backgroundColor: grnState.active ? 'rgba(255, 130, 60, 0.25)' : 'transparent',
            borderColor: grnState.active ? '#ffd0b8' : 'rgba(255, 232, 153, 0.28)',
            color: grnState.active ? '#ffd0b8' : '#ffe899',
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none select-none"
          >
            <circle cx="9" cy="4.5" r="1.4" />
            <path d="M12 3v3" />
            <path d="M12 6h3.2l1.1 2.8" />
            <rect x="7" y="7" width="10" height="13" rx="4.2" />
            <line x1="7.2" y1="12" x2="16.8" y2="12" />
            <line x1="7.2" y1="16" x2="16.8" y2="16" />
            <line x1="12" y1="7.2" x2="12" y2="19.8" />
          </svg>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* RLD TUŞU: GRN tuşunun 8px solunda, 32x32px yuvarlak, saydam        */}
      {/* ------------------------------------------------------------------ */}
      <button
        type="button"
        data-testid="rld-btn"
        onPointerDown={(e) => {
          e.stopPropagation();
          inputRef.current.reload = true;
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          inputRef.current.reload = false;
        }}
        onPointerCancel={() => {
          inputRef.current.reload = false;
        }}
        className={round32Btn}
        style={{
          width: 32,
          height: 32,
          right: '88px',
          bottom: '156px',
        }}
        title="Reload"
        aria-label="Reload Weapon"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none select-none"
        >
          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      </button>

      {/* ------------------------------------------------------------------ */}
      {/* F MİNİ JOYSTICK: Sağ joystick solunda (4px ara), alttan 48px       */}
      {/* Bırakınca anında max güçte fırlatır, saydam iç, ikon knob içinde   */}
      {/* ------------------------------------------------------------------ */}
      <div
        role="group"
        aria-label="Use or Throw Weapon Joystick"
        data-testid="f-stick"
        onPointerDown={handleFDown}
        onPointerMove={handleFMove}
        onPointerUp={handleFUp}
        onPointerCancel={handleFUp}
        className="pointer-events-auto absolute rounded-full border bg-transparent cursor-pointer"
        style={{
          width: MINI_STICK_SIZE,
          height: MINI_STICK_SIZE,
          right: '132px',
          bottom: '48px',
          borderColor: fState.active ? '#70a1ff' : 'rgba(255, 255, 255, 0.30)',
        }}
        title="Throw Weapon (Release to Throw)"
      >
        {/* Moving transparent knob holding hand/interact SVG icon */}
        <div
          className="absolute rounded-full border pointer-events-none flex items-center justify-center"
          style={{
            width: MINI_KNOB_SIZE,
            height: MINI_KNOB_SIZE,
            left: '50%',
            top: '50%',
            transform: `translate(calc(-50% + ${fState.x}px), calc(-50% + ${fState.y}px))`,
            backgroundColor: fState.active ? 'rgba(112, 161, 255, 0.22)' : 'transparent',
            borderColor: fState.active ? '#c4dfff' : 'rgba(238, 242, 234, 0.28)',
            color: fState.active ? '#c4dfff' : '#eef2ea',
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none select-none"
          >
            <path d="M7 11V4a1.5 1.5 0 0 1 3 0v6" />
            <path d="M10 10V2.5a1.5 1.5 0 0 1 3 0V10" />
            <path d="M13 10V4a1.5 1.5 0 0 1 3 0v7" />
            <path d="M16 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6H11a6 6 0 0 1-5.2-3L3.5 13a1.5 1.5 0 0 1 2.5-1.5L7 13" />
          </svg>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* SWP TUŞU: F tuşunun 8px üstünde, 32x32px yuvarlak, saydam          */}
      {/* ------------------------------------------------------------------ */}
      <button
        type="button"
        data-testid="swp-btn"
        onPointerDown={(e) => {
          e.stopPropagation();
          inputRef.current.switchWeapon = true;
        }}
        className={round32Btn}
        style={{
          width: 32,
          height: 32,
          right: '140px',
          bottom: '104px',
        }}
        title="Switch Weapon"
        aria-label="Switch Weapon"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none select-none"
        >
          <path d="M21 7H3" />
          <path d="m17 3 4 4-4 4" />
          <path d="M3 17h18" />
          <path d="m7 21-4-4 4-4" />
        </svg>
      </button>

      {/* ------------------------------------------------------------------ */}
      {/* PRN TUŞU: En sağ altta 64x64px üçgen köşe kesimi (2x), saydam iç   */}
      {/* ------------------------------------------------------------------ */}
      <button
        type="button"
        data-testid="prn-btn"
        aria-pressed={proneActive}
        onPointerDown={(e) => {
          e.stopPropagation();
          const next = !inputRef.current.prone;
          inputRef.current.prone = next;
          setProneActive(next);
        }}
        className="pointer-events-auto absolute select-none touch-none cursor-pointer group"
        style={{
          width: 64,
          height: 64,
          right: '0px',
          bottom: '0px',
          clipPath: 'polygon(100% 0, 0 100%, 100% 100%)',
          backgroundColor: proneActive ? 'rgba(224, 125, 42, 0.24)' : 'transparent',
        }}
        title="Toggle Prone"
        aria-label="Toggle Prone"
      >
        <svg width="64" height="64" viewBox="0 0 64 64" className="block w-full h-full">
          {/* Crisp diagonal border cut 64px from right and bottom */}
          <line
            x1="64"
            y1="0"
            x2="0"
            y2="64"
            stroke={proneActive ? '#ffd294' : 'rgba(255, 255, 255, 0.42)'}
            strokeWidth="2"
          />
          {/* Prone soldier icon seated strictly inside triangle (x:32..58, y:42..57 -> x+y >= 74 > 64) */}
          <g
            fill="none"
            stroke={proneActive ? '#ffd294' : '#eef2ea'}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Helmeted head */}
            <circle cx="51" cy="46.5" r="2.2" />
            {/* Prone torso & legs */}
            <path d="M35 52.5 L42 52 L49 50" />
            {/* Outstretched arms holding rifle */}
            <path d="M47 50.5 L53 51.5 L57.5 50.5" />
            {/* Boot */}
            <path d="M35 52.5 L33 50.5" />
            {/* Ground line */}
            <line x1="33" y1="55.5" x2="57.5" y2="55.5" strokeWidth="1.1" strokeOpacity="0.45" />
          </g>
        </svg>
      </button>
    </div>
  );
};
