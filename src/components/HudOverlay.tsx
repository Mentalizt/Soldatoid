import React from 'react';
import { getInterfaceGunSprite, getInterfaceSprite, getRadioMenuLabels, onAssetPackChange } from '../game/assetPack';
import { TEAM_COLORS } from '../game/constants';
import type { HudSnapshot, TeamId } from '../game/types';
import { SpriteBar, SpriteIcon } from './SpriteIcon';

interface HudOverlayProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  showKillFeed?: boolean;
  killFeedLength?: number;
  showChat?: boolean;
  chatLength?: number;
  statusAlpha?: number;
  renderUi?: boolean;
  bonusColors?: boolean;
  touchEnabled: boolean;
  chatOpen: boolean;
  chatInitialValue: string;
  onSendChat: (text: string) => void;
  onCloseChat: () => void;
  onToggleSound: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNextMap: () => void;
  onOpenWeapons: () => void;
  onOpenCommands?: () => void;
  onToggleScoreboard: (open: boolean) => void;
  onReturnToMenu: () => void;
  onSelectSpectateTarget?: (id: number | null) => void;
  onCycleSpectateTarget?: (dir: 1 | -1) => void;
  onResetSpectatePan?: () => void;
  onSelectRadioOption?: (choice: 1 | 2 | 3) => void;
  onCloseRadioMenu?: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const SPRITE_DATA_URL_CACHE = new WeakMap<HTMLCanvasElement, string>();

function spriteToDataUrl(sprite: HTMLImageElement | HTMLCanvasElement | null): string | null {
  if (!sprite) return null;
  if (sprite instanceof HTMLImageElement) return sprite.src || null;
  const cached = SPRITE_DATA_URL_CACHE.get(sprite);
  if (cached !== undefined) return cached || null;
  try {
    const url = sprite.toDataURL();
    SPRITE_DATA_URL_CACHE.set(sprite, url);
    return url;
  } catch {
    return null;
  }
}

// Convert OpenSoldat 640x480 base coordinates to viewport percentages (_iscala.x / _iscala.y)
const pctX = (x: number) => `${(x / 640) * 100}%`;
const pctY = (y: number) => `${(y / 480) * 100}%`;

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  soundEnabled,
  showKillFeed = true,
  killFeedLength = 15,
  showChat = true,
  chatLength = 6,
  statusAlpha = 78,
  renderUi = true,
  bonusColors = true,
  touchEnabled,
  chatOpen,
  chatInitialValue,
  onSendChat,
  onCloseChat,
  onToggleSound,
  onPause,
  onResume,
  onRestart,
  onNextMap,
  onOpenWeapons,
  onOpenCommands,
  onToggleScoreboard,
  onReturnToMenu,
  onSelectSpectateTarget,
  onCycleSpectateTarget,
  onResetSpectatePan,
  onSelectRadioOption,
  onCloseRadioMenu,
}) => {
  const [draft, setDraft] = React.useState(chatInitialValue);
  const [, setAssetRev] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    return onAssetPackChange(() => setAssetRev((r) => r + 1));
  }, []);

  React.useEffect(() => {
    if (chatOpen) {
      setDraft(chatInitialValue);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [chatOpen, chatInitialValue]);

  const isTeam = hud.mode === 'tm' || hud.mode === 'ctf' || hud.mode === 'inf' || hud.mode === 'htf';
  const showCaps = hud.mode === 'ctf' || hud.mode === 'inf' || hud.mode === 'htf';

  const hpRatio = Math.max(0, Math.min(1, hud.player.health / Math.max(1, hud.player.maxHealth)));
  const vestRatio = Math.max(0, Math.min(1, hud.player.vest / Math.max(1, hud.player.maxVest)));
  const jetRatio = Math.max(0, Math.min(1, hud.player.jetFuel / Math.max(1, hud.player.maxJetFuel)));
  const ammoRatio = hud.player.mountedGun
    ? Math.max(0, Math.min(1, hud.player.m2Heat))
    : hud.player.reloading
      ? Math.max(0, Math.min(1, hud.player.reloadProgress))
      : hud.player.maxAmmo > 0
        ? Math.max(0, Math.min(1, hud.player.ammo / hud.player.maxAmmo))
        : 1;
  const fireRatio = Math.max(0, Math.min(1, hud.player.fireCooldownRatio ?? 0));

  // OpenSoldat Status calculation (InterfaceGraphics.pas:1076-1122)
  const totalPlayers = hud.scoreboard.length;
  const myRank = Math.max(1, hud.scoreboard.findIndex((r) => r.isMe) + 1);
  const leaderKills = hud.scoreboard[0]?.kills ?? 0;
  const secondKills = hud.scoreboard[1]?.kills ?? 0;
  const killDiff = myRank === 1 && totalPlayers > 1 ? hud.player.kills - secondKills : hud.player.kills - leaderKills;
  const killDiffStr = killDiff > 0 ? `+${killDiff}` : `${killDiff}`;

  // OpenSoldat TeamBox sorted scores (InterfaceGraphics.pas:1139-1168)
  const teamScores: { team: TeamId; score: number }[] = React.useMemo(() => {
    if (!isTeam) return [];
    const list: { team: TeamId; score: number }[] = [
      { team: 1, score: hud.alphaScore },
      { team: 2, score: hud.bravoScore },
    ];
    if (hud.mode === 'tm') {
      list.push({ team: 3, score: hud.charlieScore }, { team: 4, score: hud.deltaScore });
    }
    return list.sort((a, b) => b.score - a.score);
  }, [isTeam, hud.mode, hud.alphaScore, hud.bravoScore, hud.charlieScore, hud.deltaScore]);

  // All OpenSoldat interface-gfx / custom-interfaces sprites (shared/gfx.inc.in)
  const healthIco = getInterfaceSprite(['health']);
  const healthBarTex = getInterfaceSprite(['health-bar']);
  const vestBarTex = getInterfaceSprite(['vest-bar']);
  const ammoIco = getInterfaceSprite(['ammo']);
  const reloadBarTex = getInterfaceSprite(['reload-bar']);
  const fireBarRTex = getInterfaceSprite(['fire-bar-r']);
  const fireBarTex = getInterfaceSprite(['fire-bar']);
  const jetIco = getInterfaceSprite(['jet']);
  const jetBarTex = getInterfaceSprite(['jet-bar']);
  const nadeIco = getInterfaceSprite([hud.player.hasClusters ? 'cluster-nade' : 'nade']);
  const overlayTex = getInterfaceSprite(['overlay']);
  const backTex = getInterfaceSprite(['back']);
  const smallDotTex = getInterfaceSprite(['smalldot']);
  const deadDotTex = getInterfaceSprite(['deaddot']);
  const botTex = getInterfaceSprite(['bot']);
  const flagTex = getInterfaceSprite(['flag']);
  const noFlagTex = getInterfaceSprite(['noflag']);

  const backUrl = spriteToDataUrl(backTex);
  const overlayUrl = spriteToDataUrl(overlayTex);

  const bonusLabel =
    hud.player.bonus === 'flamegod'
      ? `Flame God - ${hud.player.bonusTimer}`
      : hud.player.bonus === 'predator'
        ? `Predator - ${hud.player.bonusTimer}`
        : hud.player.bonus === 'berserker'
          ? `Berserker - ${hud.player.bonusTimer}`
          : '';

  // InterfaceGraphics.pas:2111-2126 full-screen bonus tint overlay
  const bonusOverlayColor =
    hud.player.bonus === 'flamegod'
      ? 'rgba(255, 255, 0, 0.24)'
      : hud.player.bonus === 'predator'
        ? 'rgba(254, 0, 220, 0.32)'
        : hud.player.bonus === 'berserker'
          ? 'rgba(254, 0, 0, 0.32)'
          : null;

  const textShadowStyle: React.CSSProperties = {
    textShadow: '1px 1px 0 rgba(0,0,0,0.95)',
  };

  const panelBgStyle: React.CSSProperties | undefined = backUrl
    ? {
        backgroundImage: `url("${backUrl}")`,
        backgroundSize: '100% 100%',
      }
    : undefined;

  const ammoCountDisplay = hud.player.mountedGun
    ? `${Math.round(hud.player.m2Heat * 100)}`
    : hud.player.weaponId === 'knife'
      ? hud.player.hasKnife
        ? '∞'
        : '0'
      : `${hud.player.ammo}`;

  const scoreLimitDisplay = hud.scoreLimit === 0 ? '∞' : `${hud.scoreLimit}`;
  const timeLeftDisplay = hud.timeLimitSec === 0 ? '∞' : formatTime(hud.timeLeftSec);

  return (
    <>
      {/* Full-screen bonus tint overlay (InterfaceGraphics.pas:2109-2126, ui_bonuscolors) */}
      {renderUi && bonusColors && bonusOverlayColor && (
        <div
          className="fixed inset-0 z-[5] pointer-events-none"
          style={{
            backgroundColor: bonusOverlayColor,
            backgroundImage: overlayUrl ? `url("${overlayUrl}")` : undefined,
            backgroundSize: '100% 100%',
            mixBlendMode: overlayUrl ? 'multiply' : 'normal',
          }}
        />
      )}

      {/* TOP-LEFT: Minimal utility buttons + OpenSoldat console text feed */}
      <div className="fixed top-1.5 left-1.5 sm:top-2 sm:left-2 z-20 flex flex-col items-start gap-1 max-w-[46vw] sm:max-w-[380px]">
        <div className="flex items-center gap-1 pointer-events-auto">
          <button
            type="button"
            onClick={onPause}
            className="px-1.5 py-0.5 bg-black/50 hover:bg-black/75 border border-white/15 text-[9px] sm:text-[10px] font-mono-hud uppercase text-[#f0ede0] cursor-pointer"
          >
            <span className="sm:hidden">II</span>
            <span className="hidden sm:inline">ESC</span>
          </button>
        </div>

        {/* Classic OpenSoldat left-aligned text console */}
        {((renderUi && showChat && hud.chatMessages.length > 0) || chatOpen) && (
          <div className="pointer-events-none flex flex-col gap-0.5 mt-0.5">
            {(showChat && Math.max(0, Math.min(50, chatLength)) > 0
              ? hud.chatMessages.slice(-Math.max(0, Math.min(50, chatLength)))
              : []
            ).map((msg) => (
              <div
                key={msg.id}
                className="text-[10px] sm:text-[11px] leading-tight font-mono-hud text-[#f0f0f0]"
                style={textShadowStyle}
              >
                {msg.isSystem ? (
                  <span style={{ color: '#e6ea82' }}>{msg.text}</span>
                ) : msg.isRadio ? (
                  <span style={{ color: '#8ad88a' }}>
                    (RADIO) [{msg.author}] {msg.text}
                  </span>
                ) : (
                  <>
                    <span className="font-bold mr-1" style={{ color: TEAM_COLORS[msg.team].light }}>
                      {msg.author}:
                    </span>
                    <span>{msg.text}</span>
                  </>
                )}
              </div>
            ))}
            {chatOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSendChat(draft);
                  setDraft('');
                  onCloseChat();
                }}
                className="mt-1 pointer-events-auto"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      onCloseChat();
                    }
                  }}
                  placeholder="Say or /cmd (/kill, /map, /nextmap, /sv_gamemode...)"
                  className="w-[240px] sm:w-[320px] px-2 py-0.5 bg-black/70 border border-white/30 text-[11px] font-mono-hud text-white focus:outline-none focus:border-[#e07d2a]"
                />
              </form>
            )}
          </div>
        )}
      </div>

      {/* Exact OpenSoldat Radio Menu (client/InterfaceGraphics.pas:1796-1845) */}
      {hud.phase === 'playing' && hud.radioMenuOpen && hud.radioAvailable && (() => {
        const labels = getRadioMenuLabels();
        const step1 = hud.radioMenuStep1 ?? 0;
        const catKey = step1 === 1 ? 'EFC' : step1 === 2 ? 'FFC' : step1 === 3 ? 'ES' : null;
        const rowClass = (selected: boolean) =>
          `w-full text-left px-1.5 py-0.5 text-[11px] font-mono-hud leading-tight cursor-pointer transition-colors ${
            selected ? 'text-[#d2d205] bg-white/10' : 'text-[#c8c8c8] hover:bg-white/10 hover:text-white'
          }`;
        return (
          <div
            data-testid="radio-menu"
            className="fixed left-2 top-[38%] -translate-y-1/2 z-30 flex items-start gap-1 pointer-events-auto"
          >
            <div
              className="w-[156px] sm:w-[172px] p-1.5 border border-white/20 bg-black/70"
              style={{ opacity: Math.min(1, Math.max(0.55, (statusAlpha / 100) * 0.95)) }}
            >
              <div className="flex items-center justify-between mb-1 px-1">
                <span className="text-[11px] font-mono-hud font-bold text-white" style={textShadowStyle}>
                  Radio:
                </span>
                <button
                  type="button"
                  onClick={() => onCloseRadioMenu?.()}
                  aria-label="Close radio menu"
                  className="text-[11px] leading-none px-1 text-[#bbb] hover:text-white cursor-pointer"
                >
                  ×
                </button>
              </div>
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  className={rowClass(step1 === 1)}
                  onClick={() => onSelectRadioOption?.(1)}
                >
                  1: {labels.Menu1EFC}
                </button>
                <button
                  type="button"
                  className={rowClass(step1 === 2)}
                  onClick={() => onSelectRadioOption?.(2)}
                >
                  2: {labels.Menu1FFC}
                </button>
                <button
                  type="button"
                  className={rowClass(step1 === 3)}
                  onClick={() => onSelectRadioOption?.(3)}
                >
                  3: {labels.Menu1ES}
                </button>
              </div>
            </div>

            {catKey && (
              <div
                className="w-[110px] sm:w-[126px] p-1.5 border border-white/20 bg-black/70"
                style={{ opacity: Math.min(1, Math.max(0.55, (statusAlpha / 100) * 0.95)) }}
              >
                <div className="text-[10px] font-mono-hud text-[#999] mb-1 px-1">
                  Location:
                </div>
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    className={rowClass(false)}
                    onClick={() => onSelectRadioOption?.(1)}
                  >
                    1: {labels[`Menu2${catKey}U` as keyof typeof labels]}
                  </button>
                  <button
                    type="button"
                    className={rowClass(false)}
                    onClick={() => onSelectRadioOption?.(2)}
                  >
                    2: {labels[`Menu2${catKey}M` as keyof typeof labels]}
                  </button>
                  <button
                    type="button"
                    className={rowClass(false)}
                    onClick={() => onSelectRadioOption?.(3)}
                  >
                    3: {labels[`Menu2${catKey}D` as keyof typeof labels]}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TOP-RIGHT: OpenSoldat TeamBox + Status (InterfaceGraphics.pas:1075-1168, 2888-2957) + Kill Console below */}
      {renderUi && (
      <div className="fixed top-1.5 right-1.5 sm:top-2 sm:right-2 z-10 pointer-events-none flex flex-col items-end gap-1 max-w-[46vw] sm:max-w-[320px]">
        <div
          className="flex flex-col items-end gap-0.5"
          style={{ opacity: Math.min(1, Math.max(0, statusAlpha / 100)) }}
        >
          {/* Status on top: compact horizontal row, 20% black backdrop, no border (InterfaceGraphics.pas:1075-1122) */}
          <div
            className="px-1.5 py-0.5 bg-black/20 flex flex-row items-center gap-2 font-mono-hud leading-none font-bold text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap"
            style={textShadowStyle}
          >
            <span style={{ color: '#58ff5a' }}>
              {myRank}/{totalPlayers}
            </span>
            <span style={{ color: '#ff3732' }}>
              {hud.player.kills} ({killDiffStr})
            </span>
            <span style={{ color: '#7278ff' }}>{scoreLimitDisplay}</span>
            <span className="text-[#eaeaea] text-[9px] sm:text-[10px]">{timeLeftDisplay}</span>
          </div>

          {/* TeamBox below: compact horizontal row, 20% black backdrop, no border, NOFLAG indicators, SortedTeamScore colors */}
          {isTeam && (
            <div
              className="relative px-1.5 py-0.5 flex flex-row items-center gap-1.5 font-mono-hud bg-black/20"
              style={textShadowStyle}
            >
              {/* Flag-out-of-base indicators (InterfaceGraphics.pas:2897-2945) */}
              {hud.mode === 'ctf' && (!hud.flagStatus.alphaHome || !hud.flagStatus.bravoHome) && (
                <div className="flex items-center gap-0.5">
                  {!hud.flagStatus.alphaHome &&
                    (noFlagTex ? (
                      <SpriteIcon sprite={noFlagTex} width={10} height={10} />
                    ) : (
                      <span className="text-[10px] font-bold text-[#ff3232] leading-none">⚑</span>
                    ))}
                  {!hud.flagStatus.bravoHome &&
                    (noFlagTex ? (
                      <SpriteIcon sprite={noFlagTex} width={10} height={10} />
                    ) : (
                      <span className="text-[10px] font-bold text-[#4e8cff] leading-none">⚑</span>
                    ))}
                </div>
              )}
              {hud.mode === 'inf' && !hud.flagStatus.bravoHome && (
                <span className="inline-flex items-center">
                  {noFlagTex ? (
                    <SpriteIcon sprite={noFlagTex} width={10} height={10} />
                  ) : (
                    <span className="text-[10px] font-bold text-[#4e8cff] leading-none">⚑</span>
                  )}
                </span>
              )}
              {hud.mode === 'htf' && hud.flagStatus.htfCarrierTeam ? (
                <span className="inline-flex items-center">
                  {noFlagTex ? (
                    <SpriteIcon sprite={noFlagTex} width={10} height={10} />
                  ) : (
                    <span
                      className="text-[10px] font-bold leading-none"
                      style={{ color: hud.flagStatus.htfCarrierTeam === 1 ? '#ff3232' : '#4e8cff' }}
                    >
                      ⚑
                    </span>
                  )}
                </span>
              ) : null}

              <div className="flex flex-row items-center gap-2 font-bold leading-none">
                {teamScores.map((ts) => (
                  <div
                    key={ts.team}
                    className="text-xs sm:text-sm leading-none tabular-nums"
                    style={{ color: TEAM_COLORS[ts.team].light }}
                  >
                    {ts.score}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Kill Console directly beneath top-right score indicator */}
        {showKillFeed && (
          <div className="flex flex-col items-end gap-[2px] max-w-full">
            {(Math.max(0, Math.min(50, killFeedLength)) > 0
              ? hud.killFeed.slice(-Math.max(0, Math.min(50, killFeedLength)))
              : []
            ).map((entry) => {
              const entryGun = entry.weaponId ? getInterfaceGunSprite(entry.weaponId) : null;
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-end gap-1.5 font-mono-hud text-[9px] sm:text-[11px] leading-tight truncate max-w-full"
                  style={textShadowStyle}
                >
                  <span
                    className={entry.isPlayerInvolved ? 'font-bold' : 'font-semibold'}
                    style={{ color: TEAM_COLORS[entry.killerTeam].light }}
                  >
                    {entry.killerName}
                  </span>
                  {entryGun ? (
                    <SpriteIcon sprite={entryGun} width={28} height={11} className="shrink-0" />
                  ) : (
                    <span className="text-[8px] sm:text-[9px] text-[#e8e8e0]/90 uppercase tracking-tight shrink-0">
                      [{entry.weaponName}]
                    </span>
                  )}
                  <span
                    className={entry.isPlayerInvolved ? 'font-bold' : 'font-semibold'}
                    style={{ color: TEAM_COLORS[entry.victimTeam].light }}
                  >
                    {entry.victimName}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Center Multikill / Mode Announcement */}
      {hud.bigMessage && (
        <div className="fixed top-[20%] left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center">
          <div
            className="text-2xl sm:text-4xl font-bold tracking-[0.12em] uppercase"
            style={{
              color: hud.bigMessage.color,
              opacity: Math.min(1, hud.bigMessage.timer / 28),
              textShadow: '2px 2px 0 rgba(0,0,0,0.95)',
            }}
          >
            {hud.bigMessage.text}
          </div>
          {hud.bigMessage.subtext && (
            <div
              className="text-[10px] sm:text-xs font-mono-hud tracking-[0.18em] uppercase text-[#e8ece8] mt-1"
              style={{
                opacity: Math.min(1, hud.bigMessage.timer / 28),
                ...textShadowStyle,
              }}
            >
              {hud.bigMessage.subtext}
            </div>
          )}
        </div>
      )}

      {/* Respawn Indicator */}
      {!hud.spectating && hud.phase === 'playing' && !hud.player.alive && (
        <div
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-10 pointer-events-none font-mono-hud text-sm font-bold tracking-wider text-[#f4c76c]"
          style={textShadowStyle}
        >
          Respawn in {hud.player.respawnTimer}s
        </div>
      )}

      {/* Active Bonus & Flag Text (InterfaceGraphics.pas:1124-1137: x=190, y=435, color rgb(245,40,50)) */}
      {!hud.spectating && (bonusLabel || hud.player.carryingFlag !== 0 || hud.player.carryingYellowFlag || hud.player.holdingBow) && (
        <div
          className={`fixed z-10 pointer-events-none flex flex-wrap items-center gap-2 font-mono-hud ${
            touchEnabled ? 'top-8 left-1/2 -translate-x-1/2 justify-center' : ''
          }`}
          style={
            touchEnabled
              ? textShadowStyle
              : { left: pctX(190), top: pctY(435), ...textShadowStyle }
          }
        >
          {bonusLabel && (
            <span className="text-xs sm:text-sm font-bold" style={{ color: '#f52832' }}>
              {bonusLabel}
            </span>
          )}
          {hud.player.carryingFlag !== 0 && (
            <span className="text-[10px] sm:text-xs font-bold uppercase text-white bg-[#b32d2d]/75 px-1.5 py-0.5">
              {TEAM_COLORS[hud.player.carryingFlag].name} Flag
            </span>
          )}
          {hud.player.carryingYellowFlag && (
            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#fff0b3] bg-[#a67612]/75 px-1.5 py-0.5">
              Yellow Flag
            </span>
          )}
          {hud.player.holdingBow && (
            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#ffe8a3] bg-[#7a5810]/75 px-1.5 py-0.5">
              Rambo Bow
            </span>
          )}
        </div>
      )}

      {/* TeamBox and Status are now positioned at TOP-RIGHT above killfeed per user request */}

      {/* SPECTATOR BAR — always visible when spectating (touch buttons hidden in App.tsx) */}
      {hud.spectating ? (
        hud.phase === 'playing' && (
          <div className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 px-2 py-1.5 bg-black/75 border border-white/25 max-w-[96vw]">
            <button
              type="button"
              onClick={() => onCycleSpectateTarget?.(-1)}
              aria-label="Previous player"
              className="min-w-[30px] h-[30px] px-1.5 bg-[#121212] hover:bg-[#222] border border-white/20 text-sm font-bold text-[#f2eee0] cursor-pointer shrink-0"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => onSelectSpectateTarget?.(null)}
              aria-pressed={hud.spectateTargetId === null || hud.spectateTargetId === undefined}
              className={`h-[30px] px-2 text-[11px] font-bold border whitespace-nowrap cursor-pointer shrink-0 ${
                hud.spectateTargetId === null || hud.spectateTargetId === undefined
                  ? 'bg-[#265eb3] border-[#7fb2ff] text-white'
                  : 'bg-[#121212] border-white/20 text-[#b8c4b6] hover:text-white'
              }`}
            >
              Auto
            </button>
            <select
              aria-label="Spectate player"
              value={hud.spectateTargetId === null || hud.spectateTargetId === undefined ? '' : String(hud.spectateTargetId)}
              onChange={(e) => {
                const v = e.target.value;
                onSelectSpectateTarget?.(v === '' ? null : Number(v));
              }}
              className="h-[30px] min-w-[120px] max-w-[190px] px-1.5 bg-black border border-white/20 text-[11px] font-mono-hud text-[#f2eee0] focus:outline-none focus:border-[#7fb2ff] cursor-pointer"
            >
              <option value="">
                Auto{hud.spectateTargetName && hud.spectateTargetName !== '-' ? ` · ${hud.spectateTargetName}` : ''}
              </option>
              {hud.scoreboard.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.team >= 1 && p.team <= 4 ? `[${TEAM_COLORS[p.team].name[0]}] ` : ''}
                  {p.name}
                  {p.alive ? '' : ' (dead)'}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onCycleSpectateTarget?.(1)}
              aria-label="Next player"
              className="min-w-[30px] h-[30px] px-1.5 bg-[#121212] hover:bg-[#222] border border-white/20 text-sm font-bold text-[#f2eee0] cursor-pointer shrink-0"
            >
              ›
            </button>
            {hud.spectatePanned && (
              <button
                type="button"
                onClick={() => onResetSpectatePan?.()}
                className="h-[30px] px-2 bg-[#466344] border border-[#8cc284] text-[10px] font-bold text-white whitespace-nowrap cursor-pointer shrink-0"
              >
                Center
              </button>
            )}
          </div>
        )
      ) : !touchEnabled ? (
        renderUi && (
        <div
          className="fixed inset-0 z-10 pointer-events-none"
          style={{ opacity: Math.min(1, Math.max(0, statusAlpha / 100)) }}
        >
          {/* HealthIco (5, 439) */}
          <div className="absolute" style={{ left: pctX(5), top: pctY(439) }}>
            {healthIco ? (
              <SpriteIcon sprite={healthIco} width={32} height={32} />
            ) : (
              <span className="text-2xl font-bold text-[#ff4040] leading-none" style={textShadowStyle}>
                +
              </span>
            )}
          </div>

          {/* HealthBar (45, 449, w=115, h=9) — left-aligned crop */}
          <div
            className="absolute"
            style={{ left: pctX(45), top: pctY(449), width: '115px', height: '9px' }}
          >
            {healthBarTex ? (
              <SpriteBar sprite={healthBarTex} ratio={hpRatio} width={115} height={9} leftAlign />
            ) : (
              <div className="w-full h-full bg-black/60 border border-white/25 overflow-hidden">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${hpRatio * 100}%`,
                    backgroundColor: hpRatio > 0.5 ? '#4ec95b' : hpRatio > 0.25 ? '#eab308' : '#ef4444',
                  }}
                />
              </div>
            )}
          </div>

          {/* VestBar (45, 459, w=115, h=9) — left-aligned crop */}
          {hud.player.vest > 0 && (
            <div
              className="absolute"
              style={{ left: pctX(45), top: pctY(459), width: '115px', height: '9px' }}
            >
              {vestBarTex ? (
                <SpriteBar sprite={vestBarTex} ratio={vestRatio} width={115} height={9} leftAlign />
              ) : (
                <div className="w-full h-full bg-black/60 border border-white/25 overflow-hidden">
                  <div className="h-full bg-[#4ea8e8]" style={{ width: `${vestRatio * 100}%` }} />
                </div>
              )}
            </div>
          )}

          {/* Weapon Name (right-aligned at x=285, y=454, #fff5b1) */}
          <div
            className="absolute font-mono-hud text-[11px] font-bold uppercase tracking-wide text-[#fff5b1] whitespace-nowrap"
            style={{ left: pctX(285), top: pctY(454), transform: 'translateX(-100%)', ...textShadowStyle }}
          >
            {hud.player.mountedGun ? 'M2 .50 MG' : hud.player.weaponName}
          </div>

          {/* AmmoIco (275, 439) */}
          <div className="absolute" style={{ left: pctX(275), top: pctY(439) }}>
            {ammoIco && <SpriteIcon sprite={ammoIco} width={30} height={30} />}
          </div>

          {/* Bullets count (right-aligned at x=348, y=451, #f2f428) */}
          <div
            className="absolute font-mono-hud text-[14px] font-bold leading-none whitespace-nowrap"
            style={{
              left: pctX(348),
              top: pctY(451),
              transform: 'translateX(-100%)',
              color: hud.player.mountedGun && hud.player.m2Overheated ? '#ff5733' : '#f2f428',
              ...textShadowStyle,
            }}
          >
            {ammoCountDisplay}
          </div>

          {/* AmmoBar / ReloadBar (352, 449, w=120, h=9) — left-aligned crop */}
          <div
            className="absolute"
            style={{ left: pctX(352), top: pctY(449), width: '120px', height: '9px' }}
          >
            {reloadBarTex ? (
              <SpriteBar sprite={reloadBarTex} ratio={ammoRatio} width={120} height={9} leftAlign />
            ) : (
              <div className="w-full h-full bg-black/60 border border-white/25 overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${ammoRatio * 100}%`,
                    backgroundColor:
                      hud.player.mountedGun && hud.player.m2Overheated
                        ? '#ef4444'
                        : hud.player.reloading
                          ? '#ffbd3a'
                          : '#e0c665',
                  }}
                />
              </div>
            )}
          </div>

          {/* Grenades (308, 462, dx=10) */}
          <div
            className="absolute flex items-center gap-[1px]"
            style={{ left: pctX(308), top: pctY(462) }}
          >
            {Array.from({ length: Math.min(5, hud.player.grenades) }).map((_, i) =>
              nadeIco ? (
                <SpriteIcon key={i} sprite={nadeIco} width={10} height={10} />
              ) : (
                <span
                  key={i}
                  className={`inline-block w-[8px] h-[10px] rounded-[2px] border border-black/70 ${
                    hud.player.hasClusters ? 'bg-[#ff9624]' : 'bg-[#6c8a4a]'
                  }`}
                />
              )
            )}
            {hud.player.grenades > 5 && (
              <span className="text-[9px] font-mono-hud text-[#f2f428] ml-0.5" style={textShadowStyle}>
                ×{hud.player.grenades}
              </span>
            )}
          </div>

          {/* FireBar background (fire-bar-r at 402, 464) */}
          {fireBarRTex && (
            <div className="absolute" style={{ left: pctX(402), top: pctY(464) }}>
              <SpriteIcon sprite={fireBarRTex} width={64} height={8} />
            </div>
          )}

          {/* FireBar (409, 464, w=57, h=4, RIGHT-aligned crop per IntAlign.FireBar = 1) */}
          <div
            className="absolute"
            style={{ left: pctX(409), top: pctY(464), width: '57px', height: '4px' }}
          >
            {fireBarTex ? (
              <SpriteBar sprite={fireBarTex} ratio={fireRatio} width={57} height={4} leftAlign={false} />
            ) : fireRatio > 0.01 ? (
              <div className="w-full h-full bg-black/50 flex justify-end overflow-hidden">
                <div className="h-full bg-[#ffaa22]" style={{ width: `${fireRatio * 100}%` }} />
              </div>
            ) : null}
          </div>

          {/* JetIco (480, 439) */}
          <div className="absolute" style={{ left: pctX(480), top: pctY(439) }}>
            {jetIco ? (
              <SpriteIcon sprite={jetIco} width={32} height={32} />
            ) : (
              <span className="text-xs font-mono-hud font-bold text-[#ffbd3a]" style={textShadowStyle}>
                JET
              </span>
            )}
          </div>

          {/* JetBar (520, 449, w=115, h=9) — left-aligned crop */}
          <div
            className="absolute"
            style={{ left: pctX(520), top: pctY(449), width: '115px', height: '9px' }}
          >
            {jetBarTex ? (
              <SpriteBar sprite={jetBarTex} ratio={jetRatio} width={115} height={9} leftAlign />
            ) : (
              <div className="w-full h-full bg-black/60 border border-white/25 overflow-hidden">
                <div className="h-full bg-[#ffae24]" style={{ width: `${jetRatio * 100}%` }} />
              </div>
            )}
          </div>
        </div>
        )
      ) : (
        /* TOUCH MODE: Keep bottom-left joystick & bottom-right buttons untouched — compact centered OpenSoldat bar strip with .smod textures */
        <div
          className="fixed bottom-1.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center gap-[3px] w-[204px]"
          style={{ opacity: Math.min(1, Math.max(0.2, statusAlpha / 100)) }}
        >
          <div className="flex items-center gap-1 w-full">
            {healthIco && <SpriteIcon sprite={healthIco} width={12} height={12} className="shrink-0" />}
            <div className="flex-1 h-[8px] relative overflow-hidden">
              {healthBarTex ? (
                <SpriteBar sprite={healthBarTex} ratio={hpRatio} width={76} height={8} leftAlign className="w-full h-full" />
              ) : (
                <div className="w-full h-full bg-black/60 border border-white/25">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${hpRatio * 100}%`,
                      backgroundColor: hpRatio > 0.5 ? '#4ec95b' : hpRatio > 0.25 ? '#eab308' : '#ef4444',
                    }}
                  />
                </div>
              )}
            </div>
            <span className="text-[9px] font-mono-hud font-bold text-white w-5 text-right" style={textShadowStyle}>
              {hud.player.health}
            </span>
            {jetIco && <SpriteIcon sprite={jetIco} width={12} height={12} className="shrink-0" />}
            <div className="w-[54px] h-[8px] relative overflow-hidden">
              {jetBarTex ? (
                <SpriteBar sprite={jetBarTex} ratio={jetRatio} width={54} height={8} leftAlign />
              ) : (
                <div className="w-full h-full bg-black/60 border border-white/25">
                  <div className="h-full bg-[#ffae24]" style={{ width: `${jetRatio * 100}%` }} />
                </div>
              )}
            </div>
          </div>

          {hud.player.vest > 0 && (
            <div className="w-full h-[5px] overflow-hidden">
              {vestBarTex ? (
                <SpriteBar sprite={vestBarTex} ratio={vestRatio} width={204} height={5} leftAlign />
              ) : (
                <div className="w-full h-full bg-black/60 border border-white/20">
                  <div className="h-full bg-[#4ea8e8]" style={{ width: `${vestRatio * 100}%` }} />
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-1 w-full font-mono-hud">
            <span className="text-[9px] font-bold uppercase text-[#fff5b1] truncate max-w-[74px]" style={textShadowStyle}>
              {hud.player.mountedGun ? 'M2 MG' : hud.player.weaponName}
            </span>
            <span className="text-[11px] font-bold text-[#f2f428] leading-none" style={textShadowStyle}>
              {ammoCountDisplay}
            </span>
            <div className="flex-1 h-[7px] overflow-hidden">
              {reloadBarTex ? (
                <SpriteBar sprite={reloadBarTex} ratio={ammoRatio} width={68} height={7} leftAlign className="w-full h-full" />
              ) : (
                <div className="w-full h-full bg-black/60 border border-white/25">
                  <div
                    className="h-full"
                    style={{
                      width: `${ammoRatio * 100}%`,
                      backgroundColor: hud.player.mountedGun
                        ? hud.player.m2Overheated
                          ? '#ef4444'
                          : '#e0c665'
                        : hud.player.reloading
                          ? '#ffbd3a'
                          : '#e0c665',
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {nadeIco ? (
                <SpriteIcon sprite={nadeIco} width={9} height={9} />
              ) : (
                <span className="text-[9px] text-[#e0c665] font-bold" style={textShadowStyle}>
                  {hud.player.hasClusters ? 'C' : 'G'}
                </span>
              )}
              <span className="text-[9px] text-[#e0c665] font-bold" style={textShadowStyle}>
                ×{hud.player.grenades}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* FRAGSMENU / SCOREBOARD (Hold Tab — InterfaceGraphics.pas:2619-2664, singleplayer: no ping column) */}
      {hud.scoreboardOpen && hud.phase === 'playing' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
          <div
            className="w-full max-w-[500px] bg-black/65 border border-white/20 text-[#f0ede0] font-mono-hud"
            style={panelBgStyle}
          >
            <div className="px-3 py-2 border-b border-white/15 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider">
                {hud.mapName} — {hud.mode.toUpperCase()} {hud.realistic ? '(Realistic)' : ''}
              </span>
              <span className="text-[#b8c4b4]">
                Limit: {scoreLimitDisplay} · {timeLeftDisplay}
              </span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[#a8b6a4] text-[10px] uppercase border-b border-white/15">
                  <th className="py-1.5 px-3 text-left">Name</th>
                  {showCaps && <th className="py-1.5 px-2 text-center">Pts</th>}
                  <th className="py-1.5 px-2 text-center">Kills</th>
                  <th className="py-1.5 px-3 text-right">Deaths</th>
                </tr>
              </thead>
              <tbody>
                {hud.scoreboard.map((row) => {
                  const statusDot = row.alive ? smallDotTex : deadDotTex;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-white/5 ${row.isMe ? 'bg-white/10' : ''}`}
                      style={{ color: TEAM_COLORS[row.team].light }}
                    >
                      <td className="py-1 px-3 font-bold">
                        <div className="flex items-center gap-1.5">
                          {statusDot && <SpriteIcon sprite={statusDot} width={8} height={8} className="shrink-0" />}
                          <span>{row.name}</span>
                          {row.isBot &&
                            (botTex ? (
                              <SpriteIcon sprite={botTex} width={10} height={10} className="shrink-0" />
                            ) : (
                              <span className="text-[9px] font-normal text-[#9aa898]">(bot)</span>
                            ))}
                        </div>
                      </td>
                      {showCaps && (
                        <td className="py-1 px-2 text-center font-bold">
                          <span className="inline-flex items-center gap-1">
                            {flagTex && row.captures > 0 && <SpriteIcon sprite={flagTex} width={10} height={10} />}
                            {row.captures}
                          </span>
                        </td>
                      )}
                      <td className="py-1 px-2 text-center font-bold">{row.kills}</td>
                      <td className="py-1 px-3 text-right opacity-85">{row.deaths}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ESC / PAUSE MENU: TAB scoreboard on top + compact tight options grid below */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/45">
          <div
            className="w-full max-w-[460px] max-h-[92dvh] bg-black/78 border border-white/25 font-mono-hud flex flex-col overflow-hidden"
            style={panelBgStyle}
          >
            {/* Top: Compact Scoreboard (TAB) */}
            <div className="px-2.5 py-1.5 border-b border-white/15 bg-black/45 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <span className="font-bold uppercase tracking-wider text-[#f2eee0] truncate">
                {hud.mapName} · {hud.mode.toUpperCase()}{hud.realistic ? ' (R)' : ''}
              </span>
              <span className="text-[#b8c4b4] shrink-0 tabular-nums">
                {scoreLimitDisplay} · {timeLeftDisplay}
              </span>
            </div>
            <div className="overflow-y-auto max-h-[42dvh] border-b border-white/15">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="text-[#a8b6a4] text-[9px] uppercase border-b border-white/10 bg-black/35">
                    <th className="py-1 px-2.5 text-left">Name</th>
                    {showCaps && <th className="py-1 px-1.5 text-center">Pts</th>}
                    <th className="py-1 px-1.5 text-center">K</th>
                    <th className="py-1 px-2.5 text-right">D</th>
                  </tr>
                </thead>
                <tbody>
                  {hud.scoreboard.map((row) => {
                    const statusDot = row.alive ? smallDotTex : deadDotTex;
                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-white/5 ${row.isMe ? 'bg-white/10' : ''}`}
                        style={{ color: TEAM_COLORS[row.team].light }}
                      >
                        <td className="py-0.5 px-2.5 font-bold">
                          <div className="flex items-center gap-1 min-w-0">
                            {statusDot && <SpriteIcon sprite={statusDot} width={7} height={7} className="shrink-0" />}
                            <span className="truncate">{row.name}</span>
                            {row.isBot &&
                              (botTex ? (
                                <SpriteIcon sprite={botTex} width={9} height={9} className="shrink-0" />
                              ) : (
                                <span className="text-[8px] font-normal text-[#9aa898] shrink-0">(bot)</span>
                              ))}
                          </div>
                        </td>
                        {showCaps && (
                          <td className="py-0.5 px-1.5 text-center font-bold tabular-nums">{row.captures}</td>
                        )}
                        <td className="py-0.5 px-1.5 text-center font-bold tabular-nums">{row.kills}</td>
                        <td className="py-0.5 px-2.5 text-right opacity-85 tabular-nums">{row.deaths}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom: Tight compact options grid */}
            <div className="p-2 bg-black/55 grid grid-cols-3 gap-1 shrink-0">
              <button
                type="button"
                onClick={onResume}
                className="soldat-btn-primary col-span-3 min-h-[30px] px-2 text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                Resume (ESC)
              </button>
              <button
                type="button"
                onClick={onOpenWeapons}
                className="soldat-btn min-h-[28px] px-1.5 text-[10px] font-bold uppercase text-[#e6ece4] cursor-pointer"
              >
                Weapons
              </button>
              {onOpenCommands ? (
                <button
                  type="button"
                  onClick={onOpenCommands}
                  className="soldat-btn min-h-[28px] px-1.5 text-[10px] font-bold uppercase text-[#ffe8a3] cursor-pointer"
                >
                  CMD / Vote
                </button>
              ) : (
                <span className="min-h-[28px]" />
              )}
              <button
                type="button"
                onClick={onToggleSound}
                className={`min-h-[28px] px-1.5 text-[10px] font-bold uppercase border cursor-pointer ${
                  soundEnabled
                    ? 'bg-[#466344]/85 border-[#8cc284]/70 text-white'
                    : 'bg-black/50 border-white/20 text-[#b0bcb0]'
                }`}
              >
                {soundEnabled ? 'SFX: On' : 'SFX: Mute'}
              </button>
              <button
                type="button"
                onClick={onNextMap}
                className="soldat-btn min-h-[28px] px-1.5 text-[10px] font-bold uppercase text-[#e2e8e0] cursor-pointer"
              >
                Next Map
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="soldat-btn min-h-[28px] px-1.5 text-[10px] font-bold uppercase text-[#e2e8e0] cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="min-h-[28px] px-1.5 text-[10px] font-bold uppercase text-[#ffb5b5] bg-[#4d1818]/65 border border-[#ef4444]/40 hover:border-[#ef4444] cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* END OF MATCH SCREEN */}
      {hud.phase === 'ended' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/50">
          <div
            className="w-full max-w-[480px] bg-black/72 border border-white/20 font-mono-hud overflow-hidden"
            style={panelBgStyle}
          >
            <div className="px-5 py-3 border-b border-white/15 text-center">
              <div
                className="text-xl font-bold tracking-[0.12em] uppercase"
                style={{ color: hud.winnerTeam ? TEAM_COLORS[hud.winnerTeam].light : '#f4c76c', ...textShadowStyle }}
              >
                {hud.winnerText}
              </div>
              <div className="text-[11px] text-[#b0bcb0] mt-0.5">
                {hud.mapName.toUpperCase()} · {hud.mode.toUpperCase()}
              </div>
            </div>

            <div className="max-h-[240px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[#a8b6a4] text-[10px] uppercase border-b border-white/15">
                    <th className="py-1.5 px-4 text-left">Name</th>
                    {showCaps && <th className="py-1.5 px-2 text-center">Pts</th>}
                    <th className="py-1.5 px-2 text-center">Kills</th>
                    <th className="py-1.5 px-4 text-right">Deaths</th>
                  </tr>
                </thead>
                <tbody>
                  {hud.scoreboard.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-b border-white/5 ${row.isMe ? 'bg-white/10' : ''}`}
                      style={{ color: TEAM_COLORS[row.team].light }}
                    >
                      <td className="py-1 px-4 font-bold">{row.name}</td>
                      {showCaps && <td className="py-1 px-2 text-center font-bold">{row.captures}</td>}
                      <td className="py-1 px-2 text-center font-bold">{row.kills}</td>
                      <td className="py-1 px-4 text-right opacity-85">{row.deaths}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 border-t border-white/15 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onRestart}
                className="soldat-btn-primary py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                Rematch
              </button>
              <button
                type="button"
                onClick={onNextMap}
                className="soldat-btn py-2 text-xs font-bold uppercase tracking-wider text-[#e2e8e0] cursor-pointer"
              >
                Next Map
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="soldat-btn py-2 text-xs font-bold uppercase tracking-wider text-[#cbd4c8] cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
