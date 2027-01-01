import React, { useEffect, useRef, useState } from 'react';
import { CommandVoteModal } from './components/CommandVoteModal';
import { HudOverlay } from './components/HudOverlay';
import { MainMenu } from './components/MainMenu';
import { StartupGate } from './components/StartupGate';
import { TouchControls } from './components/TouchControls';
import { WeaponMenu } from './components/WeaponMenu';
import {
  getAssetSummary,
  onAssetPackChange,
  restoreAssetPack,
  type ImportProgress,
} from './game/assetPack';
import { DEFAULT_CONFIG, TICK_DT } from './game/constants';
import { InputState, SoldatEngine } from './game/engine';
import { MAPS, pickPreferredMapForMode } from './game/maps';
import { prewarmMapRenderCaches, renderGame } from './game/renderer';
import type { GameConfig, HudSnapshot, WeaponId } from './game/types';
import { PRIMARY_WEAPON_IDS } from './game/weapons';

const STORAGE_KEY = 'opensoldat_web_config_v1';

function loadConfig(): GameConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...DEFAULT_CONFIG, ...(parsed as Partial<GameConfig>) };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_CONFIG };
}

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SoldatEngine | null>(null);

  const [config, setConfig] = useState<GameConfig>(() => loadConfig());
  const configRef = useRef<GameConfig>(config);
  configRef.current = config;
  const prevSoundVolRef = useRef<number>((config.soundVolume ?? 50) > 0 ? (config.soundVolume ?? 50) : 50);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [assetReady, setAssetReady] = useState(false);
  const [prewarming, setPrewarming] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<ImportProgress | null>(null);
  const [hasLoadedMaps, setHasLoadedMaps] = useState(() => MAPS.length > 0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInitial, setChatInitial] = useState('');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      /android/i.test(navigator.userAgent) ||
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  });
  const touchEnabledRef = useRef<boolean>(touchEnabled);
  const lastTouchTimeRef = useRef<number>(0);
  const commandMenuOpenRef = useRef<boolean>(commandMenuOpen);
  commandMenuOpenRef.current = commandMenuOpen;
  const specDragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    prone: false,
    jet: false,
    fire: false,
    fireJustPressed: false,
    grenade: false,
    grenadeJustReleased: false,
    reload: false,
    switchWeapon: false,
    dropWeapon: false,
    mouseX: 640,
    mouseY: 360,
    jumpJustPressed: false,
    twinAimActive: false,
    twinAimX: 0,
    twinAimY: 0,
    throwAimActive: false,
    throwAimX: undefined,
    throwAimY: undefined,
    instantThrowGrenade: false,
    instantThrowWeapon: false,
    instantThrowAimX: undefined,
    instantThrowAimY: undefined,
  });

  useEffect(() => {
    touchEnabledRef.current = touchEnabled;
    if (engineRef.current) {
      engineRef.current.touchMode = touchEnabled;
    }
  }, [touchEnabled]);

  useEffect(() => {
    document.body.dataset.state = !assetReady || prewarming ? 'loading' : !hasLoadedMaps ? 'upload' : (hud?.phase ?? 'menu');
  }, [assetReady, prewarming, hasLoadedMaps, hud?.phase]);

  useEffect(() => {
    const engine = new SoldatEngine(config, (snap) => {
      setHud(snap);
    });
    engine.touchMode = touchEnabledRef.current;
    engineRef.current = engine;
    setHud(engine.getHudSnapshot());

    const unsubAssets = onAssetPackChange(() => {
      const sum = getAssetSummary();
      setHasLoadedMaps(sum.maps.length > 0);
      if (sum.maps.length > 0 && !sum.maps.some((m) => m.id === engine.config.mapId)) {
        const firstId = pickPreferredMapForMode(MAPS, engine.config.mode, engine.config.mapId)?.id ?? sum.maps[0].id;
        setConfig((prev) => ({ ...prev, mapId: firstId }));
        engine.setConfig({ mapId: firstId });
      } else if (sum.maps.length === 0) {
        engine.setConfig({ mapId: '' });
        if (engine.phase !== 'menu') {
          engine.setupDemoMatch();
        }
      }
    });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    void restoreAssetPack((p) => {
      if (!cancelled) setRestoreProgress(p);
    }).then(async (sum) => {
      if (cancelled) return;
      let targetMapId = '';
      if (sum.maps.length === 0) {
        engine.setConfig({ mapId: '' });
      } else if (sum.maps.some((m) => m.id === config.mapId)) {
        targetMapId = config.mapId;
        engine.setConfig({ mapId: targetMapId });
      } else {
        targetMapId = pickPreferredMapForMode(MAPS, config.mode, config.mapId)?.id ?? sum.maps[0].id;
        setConfig((prev) => ({ ...prev, mapId: targetMapId }));
        engine.setConfig({ mapId: targetMapId });
      }
      if (MAPS.length > 0 && targetMapId) {
        await prewarmMapRenderCaches(
          ctx,
          MAPS,
          targetMapId,
          engine.config.textureFilter ?? 2,
          (done, total, current) => {
            if (!cancelled) setRestoreProgress({ done, total, current });
          }
        );
      }
      if (cancelled) return;
      setHasLoadedMaps(sum.maps.length > 0);
      setRestoreProgress(null);
      setAssetReady(true);
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.viewport.width = w;
      engine.viewport.height = h;
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('fullscreenchange', resize);
    document.addEventListener('webkitfullscreenchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    // Keyboard & Mouse bindings
    const onKeyDown = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;

      // Ignore typing in input fields
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }

      const code = e.code;
      const inp = inputRef.current;

      if (code === 'Escape') {
        e.preventDefault();
        if (commandMenuOpenRef.current) {
          setCommandMenuOpen(false);
        } else if (eng.weaponMenuOpen) {
          eng.toggleWeaponMenu(false);
        } else if (eng.phase === 'playing') {
          eng.setPaused(true);
        } else if (eng.phase === 'paused') {
          eng.setPaused(false);
        }
        return;
      }

      if (code === 'Tab') {
        e.preventDefault();
        eng.scoreboardOpen = true;
        return;
      }

      if (code === 'KeyB' && eng.phase === 'playing' && !eng.isSpectating()) {
        eng.toggleWeaponMenu();
        return;
      }

      if (eng.phase !== 'playing' || eng.chatOpen) return;

      if (eng.isSpectating()) {
        if (code === 'ArrowLeft') {
          e.preventDefault();
          eng.cycleSpectateTarget(-1);
          return;
        }
        if (code === 'ArrowRight') {
          e.preventDefault();
          eng.cycleSpectateTarget(1);
          return;
        }
      }

      if (code === 'KeyT') {
        e.preventDefault();
        eng.chatOpen = true;
        setChatInitial('');
        setChatOpen(true);
        return;
      }
      if (code === 'Slash') {
        e.preventDefault();
        eng.chatOpen = true;
        setChatInitial('/');
        setChatOpen(true);
        return;
      }

      if (code === 'KeyA' || code === 'ArrowLeft') inp.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') inp.right = true;
      if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') {
        if (!inp.up) inp.jumpJustPressed = true;
        inp.up = true;
        inp.prone = false;
        e.preventDefault();
      }
      if (code === 'KeyS' || code === 'ArrowDown') inp.down = true;
      if (code === 'KeyX' && !e.repeat) inp.prone = !inp.prone;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inp.jet = true;
      if (code === 'KeyR') inp.reload = true;
      if (code === 'KeyQ') inp.switchWeapon = true;
      if (code === 'KeyF') {
        if (!e.repeat) {
          inp.dropWeapon = true;
        }
      }
      if (code === 'KeyE' || code === 'KeyG') inp.grenade = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      const code = e.code;
      const inp = inputRef.current;

      if (code === 'Tab') {
        eng.scoreboardOpen = false;
        return;
      }
      if (code === 'KeyA' || code === 'ArrowLeft') inp.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') inp.right = false;
      if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') inp.up = false;
      if (code === 'KeyS' || code === 'ArrowDown') inp.down = false;
      if (code === 'ShiftLeft' || code === 'ShiftRight') inp.jet = false;
      if (code === 'KeyR') inp.reload = false;
      if (code === 'KeyQ') inp.switchWeapon = false;
      if (code === 'KeyF') inp.dropWeapon = false;
      if (code === 'KeyE' || code === 'KeyG') {
        inp.grenade = false;
        inp.grenadeJustReleased = true;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (Date.now() - lastTouchTimeRef.current < 800) return;
      if (touchEnabledRef.current) return;
      inputRef.current.mouseX = e.clientX;
      inputRef.current.mouseY = e.clientY;
    };

    const onPointerDownAuto = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        lastTouchTimeRef.current = Date.now();
        if (!touchEnabledRef.current) {
          touchEnabledRef.current = true;
          if (engineRef.current) engineRef.current.touchMode = true;
          setTouchEnabled(true);
        }
      } else if (e.pointerType === 'mouse' && Date.now() - lastTouchTimeRef.current >= 800) {
        if (touchEnabledRef.current) {
          touchEnabledRef.current = false;
          if (engineRef.current) engineRef.current.touchMode = false;
          setTouchEnabled(false);
        }
      }
    };

    const onPointerMoveAuto = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && Date.now() - lastTouchTimeRef.current >= 800) {
        if (touchEnabledRef.current) {
          touchEnabledRef.current = false;
          if (engineRef.current) engineRef.current.touchMode = false;
          setTouchEnabled(false);
        }
        inputRef.current.mouseX = e.clientX;
        inputRef.current.mouseY = e.clientY;
      }
    };

    const onTouchStartAuto = () => {
      lastTouchTimeRef.current = Date.now();
      if (!touchEnabledRef.current) {
        touchEnabledRef.current = true;
        if (engineRef.current) engineRef.current.touchMode = true;
        setTouchEnabled(true);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (Date.now() - lastTouchTimeRef.current < 800) return;
      const eng = engineRef.current;
      if (!eng || eng.phase !== 'playing' || eng.weaponMenuOpen || commandMenuOpenRef.current || eng.isSpectating()) return;
      if (e.button === 0) {
        inputRef.current.fire = true;
        inputRef.current.fireJustPressed = true;
      } else if (e.button === 2) {
        inputRef.current.jet = true;
      } else if (e.button === 1) {
        e.preventDefault();
        inputRef.current.grenade = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        inputRef.current.fire = false;
      } else if (e.button === 2) {
        inputRef.current.jet = false;
      } else if (e.button === 1) {
        inputRef.current.grenade = false;
        inputRef.current.grenadeJustReleased = true;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (engineRef.current?.phase === 'playing') {
        e.preventDefault();
      }
    };

    const onWheel = () => {
      if (engineRef.current?.phase === 'playing' && !engineRef.current.weaponMenuOpen && !engineRef.current.isSpectating()) {
        inputRef.current.switchWeapon = true;
      }
    };

    const onBlur = () => {
      const inp = inputRef.current;
      inp.left = false;
      inp.right = false;
      inp.up = false;
      inp.down = false;
      inp.prone = false;
      inp.jet = false;
      inp.fire = false;
      inp.grenade = false;
      inp.throwAimActive = false;
      inp.throwAimX = undefined;
      inp.throwAimY = undefined;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('pointerdown', onPointerDownAuto, { passive: true, capture: true });
    window.addEventListener('pointermove', onPointerMoveAuto, { passive: true, capture: true });
    window.addEventListener('touchstart', onTouchStartAuto, { passive: true, capture: true });
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('blur', onBlur);

    // Fixed-timestep simulation loop (60 Hz)
    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;
    let menuCleared = false;
    let lastMenuW = 0;
    let lastMenuH = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (engine.phase === 'menu') {
        acc = 0;
        const w = engine.viewport.width;
        const h = engine.viewport.height;
        if (!menuCleared || lastMenuW !== w || lastMenuH !== h) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
          menuCleared = true;
          lastMenuW = w;
          lastMenuH = h;
        }
        rafId = requestAnimationFrame(frame);
        return;
      }
      menuCleared = false;

      acc += dt;

      while (acc >= TICK_DT) {
        engine.step(inputRef.current);
        // Reset single-tick edge triggers
        inputRef.current.fireJustPressed = false;
        inputRef.current.jumpJustPressed = false;
        inputRef.current.grenadeJustReleased = false;
        inputRef.current.switchWeapon = false;
        inputRef.current.dropWeapon = false;
        inputRef.current.instantThrowGrenade = false;
        inputRef.current.instantThrowWeapon = false;
        inputRef.current.instantThrowAimX = undefined;
        inputRef.current.instantThrowAimY = undefined;
        acc -= TICK_DT;
      }

      const interpAlpha =
        engine.phase === 'paused' || engine.phase === 'ended'
          ? 1
          : Math.min(1, Math.max(0, acc / TICK_DT));
      renderGame(
        ctx,
        engine,
        engine.viewport.width,
        engine.viewport.height,
        inputRef.current.mouseX,
        inputRef.current.mouseY,
        interpAlpha
      );
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelled = true;
      unsubAssets();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('fullscreenchange', resize);
      document.removeEventListener('webkitfullscreenchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('pointerdown', onPointerDownAuto, { capture: true });
      window.removeEventListener('pointermove', onPointerMoveAuto, { capture: true });
      window.removeEventListener('touchstart', onTouchStartAuto, { capture: true });
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateConfig = (partial: Partial<GameConfig>) => {
    const next = { ...configRef.current, ...partial };
    configRef.current = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setConfig(next);
    engineRef.current?.setConfig(partial);
  };

  const syncConfigFromEngine = (eng: SoldatEngine) => {
    const synced = { ...eng.config };
    configRef.current = synced;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
    } catch {
      // ignore
    }
    setConfig(synced);
  };

  const handleStart = () => {
    engineRef.current?.startMatch(configRef.current);
  };

  const handleConfirmWeapons = (primary: WeaponId, secondary: WeaponId) => {
    updateConfig({ primaryWeapon: primary, secondaryWeapon: secondary });
    engineRef.current?.selectLoadout(primary, secondary, true);
  };

  const isAimingCanvas = hud?.phase === 'playing' && !hud.weaponMenuOpen && !hud.spectating && !touchEnabled;

  const handleSmartUse = () => {
    inputRef.current.instantThrowWeapon = true;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const eng = engineRef.current;
    if (!eng || !eng.isSpectating() || eng.phase !== 'playing') return;
    specDragRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = specDragRef.current;
    const eng = engineRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !eng || !eng.isSpectating()) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    eng.addSpectatePan(-dx, -dy);
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (specDragRef.current?.pointerId === e.pointerId) {
      specDragRef.current = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  return (
    <div
      className={`fixed inset-0 w-full h-full overflow-hidden bg-black ${
        isAimingCanvas ? 'cursor-none' : hud?.spectating ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerEnd}
        onPointerCancel={handleCanvasPointerEnd}
        className="block w-full h-full touch-none"
      />

      {(!assetReady || !hasLoadedMaps || prewarming) && (
        <StartupGate
          phase={!assetReady || prewarming ? 'loading' : 'upload'}
          restoreProgress={restoreProgress}
          mode={config.mode}
          selectedMapId={config.mapId}
          onSelectMap={(mapId) => updateConfig({ mapId })}
          onPrewarm={async (mapId, onProgress) => {
            setPrewarming(true);
            try {
              const ctx = canvasRef.current?.getContext('2d') ?? null;
              await prewarmMapRenderCaches(
                ctx,
                MAPS,
                mapId,
                configRef.current.textureFilter ?? 2,
                (done, total, current) => {
                  const p = { done, total, current };
                  setRestoreProgress(p);
                  onProgress(p);
                }
              );
            } finally {
              setRestoreProgress(null);
              setPrewarming(false);
            }
          }}
        />
      )}

      {assetReady && hasLoadedMaps && !prewarming && hud?.phase === 'menu' && (
        <MainMenu
          config={config}
          onChange={updateConfig}
          onStart={handleStart}
          onOpenWeapons={() => engineRef.current?.toggleWeaponMenu(true)}
        />
      )}

      {hud && hud.phase !== 'menu' && (
        <HudOverlay
          hud={hud}
          soundEnabled={(config.soundVolume ?? 50) > 0}
          showKillFeed={config.showKillFeed !== false}
          killFeedLength={config.killFeedLength ?? 15}
          showChat={config.showChat !== false}
          chatLength={config.chatLength ?? 6}
          statusAlpha={config.statusAlpha ?? 78}
          renderUi={config.renderUi !== false}
          bonusColors={config.bonusColors !== false}
          touchEnabled={touchEnabled}
          chatOpen={chatOpen}
          chatInitialValue={chatInitial}
          onSendChat={(text) => {
            const eng = engineRef.current;
            if (!eng) return;
            eng.sendChatOrCommand(text);
            if (text.trim().startsWith('/')) {
              syncConfigFromEngine(eng);
            }
          }}
          onCloseChat={() => {
            if (engineRef.current) engineRef.current.chatOpen = false;
            setChatOpen(false);
          }}
          onToggleSound={() => {
            const cur = configRef.current.soundVolume ?? 50;
            if (cur > 0) {
              prevSoundVolRef.current = cur;
              updateConfig({ soundVolume: 0 });
            } else {
              updateConfig({ soundVolume: prevSoundVolRef.current });
            }
          }}
          onPause={() => engineRef.current?.setPaused(true)}
          onResume={() => engineRef.current?.setPaused(false)}
          onRestart={() => engineRef.current?.startMatch(configRef.current)}
          onNextMap={() => {
            engineRef.current?.nextMap();
            const nextId = engineRef.current?.config.mapId;
            if (nextId) {
              const next = { ...configRef.current, mapId: nextId };
              configRef.current = next;
              try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
              } catch {
                // ignore
              }
              setConfig(next);
            }
          }}
          onOpenWeapons={() => engineRef.current?.toggleWeaponMenu(true)}
          onOpenCommands={() => setCommandMenuOpen(true)}
          onToggleScoreboard={(open) => {
            if (engineRef.current) engineRef.current.scoreboardOpen = open;
          }}
          onReturnToMenu={() => {
            const eng = engineRef.current;
            if (!eng) return;
            setCommandMenuOpen(false);
            eng.setupDemoMatch();
            syncConfigFromEngine(eng);
          }}
          onSelectSpectateTarget={(id) => engineRef.current?.setSpectateTarget(id)}
          onCycleSpectateTarget={(dir) => engineRef.current?.cycleSpectateTarget(dir)}
          onResetSpectatePan={() => engineRef.current?.resetSpectatePan()}
        />
      )}

      {hud?.phase === 'playing' && !hud.weaponMenuOpen && !hud.spectating && !chatOpen && !commandMenuOpen && touchEnabled && (
        <TouchControls
          inputRef={inputRef}
          onSmartUse={handleSmartUse}
          hasJetFuel={hud.player.jetFuel > 0}
          isOnGround={() => Boolean(engineRef.current?.getMyPlayer()?.onGround)}
        />
      )}

      {hud && hud.phase !== 'menu' && commandMenuOpen && (
        <CommandVoteModal
          hud={hud}
          onSendCommand={(cmd) => {
            const eng = engineRef.current;
            if (!eng) return;
            eng.sendChatOrCommand(cmd);
            if (cmd.trim().startsWith('/')) {
              syncConfigFromEngine(eng);
            }
          }}
          onVote={(kind, target) => engineRef.current?.startVote(kind, target)}
          onClose={() => setCommandMenuOpen(false)}
        />
      )}

      {hud?.weaponMenuOpen && (
        <WeaponMenu
          primaryId={config.primaryWeapon}
          secondaryId={config.secondaryWeapon}
          realistic={config.realistic}
          disabledWeapons={
            hud.phase !== 'menu' && hud.advanceMode
              ? [
                  ...(config.disabledWeapons ?? []),
                  ...PRIMARY_WEAPON_IDS.filter((w) => !(hud.player.advanceWeapons ?? []).includes(w)),
                ]
              : config.disabledWeapons
          }
          onConfirm={handleConfirmWeapons}
          onClose={() => engineRef.current?.toggleWeaponMenu(false)}
        />
      )}
    </div>
  );
};

export default App;
