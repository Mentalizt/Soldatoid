import React from 'react';
import { getWeaponSprite } from '../game/assetPack';
import { TEAM_COLORS } from '../game/constants';
import type { HudSnapshot } from '../game/types';
import { SpriteIcon } from './SpriteIcon';

interface HudOverlayProps {
  hud: HudSnapshot;
  soundEnabled: boolean;
  touchEnabled: boolean;
  chatOpen: boolean;
  chatInitialValue: string;
  onSendChat: (text: string) => void;
  onCloseChat: () => void;
  onToggleTouch: () => void;
  onToggleSound: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNextMap: () => void;
  onOpenWeapons: () => void;
  onToggleScoreboard: (open: boolean) => void;
  onReturnToMenu: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  soundEnabled,
  touchEnabled,
  chatOpen,
  chatInitialValue,
  onSendChat,
  onCloseChat,
  onToggleTouch,
  onToggleSound,
  onPause,
  onResume,
  onRestart,
  onNextMap,
  onOpenWeapons,
  onToggleScoreboard,
  onReturnToMenu,
}) => {
  const [draft, setDraft] = React.useState(chatInitialValue);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (chatOpen) {
      setDraft(chatInitialValue);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [chatOpen, chatInitialValue]);

  const isTeam = hud.mode === 'tm' || hud.mode === 'ctf' || hud.mode === 'inf' || hud.mode === 'htf';
  const showCaps = hud.mode === 'ctf' || hud.mode === 'inf' || hud.mode === 'htf';
  const hpPct = Math.max(0, Math.min(100, (hud.player.health / hud.player.maxHealth) * 100));
  const vestPct = Math.max(0, Math.min(100, (hud.player.vest / hud.player.maxVest) * 100));
  const jetPct = Math.max(0, Math.min(100, (hud.player.jetFuel / hud.player.maxJetFuel) * 100));
  const ammoPct = hud.player.maxAmmo > 0 ? Math.max(0, Math.min(100, (hud.player.ammo / hud.player.maxAmmo) * 100)) : 100;

  return (
    <>
      {/* TOP BAR: Responsive row on mobile, centered score/timer + top-left quick actions on desktop */}
      <div className="fixed top-1 inset-x-1 sm:top-2.5 sm:inset-x-2.5 z-10 pointer-events-none flex items-center justify-between gap-1">
        {/* Top-Left ultra-compact quick actions */}
        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenWeapons}
            className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded bg-black/60 border border-white/15 text-[9px] sm:text-[10px] font-mono-hud uppercase text-[#cfd8cc] active:text-white cursor-pointer"
          >
            <span className="sm:hidden">WPN</span>
            <span className="hidden sm:inline">[B] Weapons</span>
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded bg-black/60 border border-white/15 text-[9px] sm:text-[10px] font-mono-hud uppercase text-[#cfd8cc] active:text-white cursor-pointer"
          >
            {soundEnabled ? 'SFX' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onToggleTouch}
            className={`px-1.5 py-0.5 sm:px-2 sm:py-1 rounded border text-[9px] sm:text-[10px] font-mono-hud uppercase cursor-pointer ${
              touchEnabled
                ? 'bg-[#863e0d]/85 border-[#f4b876]/70 text-white'
                : 'bg-black/60 border-white/15 text-[#cfd8cc]'
            }`}
          >
            PAD
          </button>
          <button
            type="button"
            onPointerDown={() => onToggleScoreboard(true)}
            onPointerUp={() => onToggleScoreboard(false)}
            onPointerCancel={() => onToggleScoreboard(false)}
            onPointerLeave={() => onToggleScoreboard(false)}
            className="sm:hidden px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-[9px] font-mono-hud uppercase text-[#cfd8cc]"
          >
            TAB
          </button>
          <button
            type="button"
            onClick={onPause}
            className="sm:hidden px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-[9px] font-mono-hud uppercase text-[#f0ede0]"
          >
            II
          </button>
        </div>

        {/* Compact Score & Timer */}
        <div className="sm:absolute sm:left-1/2 sm:-translate-x-1/2 flex items-center gap-1 shrink-0">
          <div className="px-2 py-0.5 sm:px-3 sm:py-1 rounded bg-black/62 border border-white/15 backdrop-blur-xs flex items-center gap-1.5 sm:gap-2.5 font-mono-hud text-[10px] sm:text-xs">
            {isTeam ? (
              <>
                <span className="flex items-center gap-1 text-[#ff7373] font-bold">
                  <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full" style={{ backgroundColor: TEAM_COLORS[1].primary }} />
                  {hud.alphaScore}
                </span>
                <span className="text-white/25">|</span>
                <span className="flex items-center gap-1 text-[#7ab0ff] font-bold">
                  <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full" style={{ backgroundColor: TEAM_COLORS[2].primary }} />
                  {hud.bravoScore}
                </span>
                {hud.mode === 'tm' && (
                  <>
                    <span className="text-white/25">|</span>
                    <span className="flex items-center gap-1 text-[#f4f470] font-bold">
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full" style={{ backgroundColor: TEAM_COLORS[3].primary }} />
                      {hud.charlieScore}
                    </span>
                    <span className="text-white/25">|</span>
                    <span className="flex items-center gap-1 text-[#74ff74] font-bold">
                      <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full" style={{ backgroundColor: TEAM_COLORS[4].primary }} />
                      {hud.deltaScore}
                    </span>
                  </>
                )}
                <span className="text-white/25">|</span>
                <span className="text-[#f0ede0] font-bold tracking-wider">
                  {formatTime(hud.timeLeftSec)}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#f4c76c] font-bold">
                  {hud.player.kills}/{hud.scoreLimit}
                </span>
                <span className="text-white/25">|</span>
                <span className="text-[#f0ede0] font-bold">{formatTime(hud.timeLeftSec)}</span>
                <span className="hidden sm:inline text-white/25">|</span>
                <span className="hidden sm:inline text-[#a8b5a4]">
                  LEAD: <strong className="text-[#eef2ea]">{hud.leaderName}</strong> ({hud.leaderScore})
                </span>
              </>
            )}
          </div>
          {hud.survival && (
            <div className="px-1.5 py-0.5 sm:px-2 sm:py-1 rounded bg-[#5c3e12]/80 border border-[#f4c76c]/50 font-mono-hud text-[9px] sm:text-[10px] font-bold uppercase text-[#ffe8a3]">
              R{hud.survivalRound}
            </div>
          )}
        </div>
      </div>

      {/* Top-Left Chat / Slash Console Feed */}
      {(hud.chatMessages.length > 0 || chatOpen) && (
        <div className="fixed top-11 left-3 z-20 flex flex-col gap-1 max-w-[360px]">
          <div className="pointer-events-none space-y-0.5">
            {hud.chatMessages.map((msg) => (
              <div
                key={msg.id}
                className="px-2 py-0.5 rounded bg-black/55 text-[11px] font-mono-hud text-[#eef2ea]"
              >
                <span
                  className="font-bold mr-1.5"
                  style={{ color: msg.isSystem ? '#ffda78' : TEAM_COLORS[msg.team].light }}
                >
                  {msg.isSystem ? '[CMD]' : `${msg.author}:`}
                </span>
                <span>{msg.text}</span>
              </div>
            ))}
          </div>
          {chatOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSendChat(draft);
                setDraft('');
                onCloseChat();
              }}
              className="mt-1"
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
                className="w-[320px] px-2.5 py-1 rounded bg-black/80 border border-[#e07d2a]/80 text-xs font-mono-hud text-white focus:outline-none"
              />
            </form>
          )}
        </div>
      )}

      {/* Top-Right Killfeed */}
      <div className="fixed top-1 right-1 sm:top-2.5 sm:right-2.5 z-10 pointer-events-none flex flex-col items-end gap-0.5 max-w-[168px] sm:max-w-[300px]">
        {hud.killFeed.slice(touchEnabled ? -3 : -6).map((entry) => (
          <div
            key={entry.id}
            className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[11px] font-mono-hud flex items-center gap-1 truncate max-w-full ${
              entry.isPlayerInvolved
                ? 'bg-black/75 border border-[#e07d2a]/60'
                : 'bg-black/48 border border-white/10'
            }`}
          >
            <span style={{ color: TEAM_COLORS[entry.killerTeam].light }} className="font-bold truncate">
              {entry.killerName}
            </span>
            <span className="text-[8px] sm:text-[10px] px-0.5 rounded bg-white/10 text-[#d8e0d8] shrink-0">
              {entry.weaponName}
            </span>
            <span style={{ color: TEAM_COLORS[entry.victimTeam].light }} className="font-bold truncate">
              {entry.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Center Multikill / Mode Announcement */}
      {hud.bigMessage && (
        <div className="fixed top-[20%] left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center">
          <div
            className="text-3xl sm:text-4xl font-bold tracking-[0.14em] uppercase drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]"
            style={{
              color: hud.bigMessage.color,
              opacity: Math.min(1, hud.bigMessage.timer / 28),
            }}
          >
            {hud.bigMessage.text}
          </div>
          {hud.bigMessage.subtext && (
            <div
              className="text-xs font-mono-hud tracking-[0.2em] uppercase text-[#e8ece8] mt-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
              style={{ opacity: Math.min(1, hud.bigMessage.timer / 28) }}
            >
              {hud.bigMessage.subtext}
            </div>
          )}
        </div>
      )}

      {/* Respawn Indicator */}
      {hud.phase === 'playing' && !hud.player.alive && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-2 rounded bg-black/75 border border-white/15 font-mono-hud text-sm tracking-wider text-[#f4c76c]">
          RESPAWNING IN {hud.player.respawnTimer}s
        </div>
      )}

      {/* Active Bonus Pill / Flag Indicator */}
      {(hud.player.bonus !== 'none' ||
        hud.player.carryingFlag !== 0 ||
        hud.player.carryingYellowFlag ||
        hud.player.holdingBow) && (
        <div
          className={`fixed z-10 pointer-events-none flex flex-wrap items-center gap-1 ${
            touchEnabled ? 'top-8 left-1/2 -translate-x-1/2 justify-center' : 'bottom-[86px] left-4'
          }`}
        >
          {hud.player.bonus !== 'none' && (
            <div className="px-2.5 py-1 rounded bg-black/70 border border-[#ffbd3a]/60 font-mono-hud text-[11px] font-bold uppercase text-[#ffd873]">
              {hud.player.bonus} · {hud.player.bonusTimer}s
            </div>
          )}
          {hud.player.carryingFlag !== 0 && (
            <div className="px-2.5 py-1 rounded bg-[#b32d2d]/80 border border-white/40 font-mono-hud text-[11px] font-bold uppercase text-white">
              CARRYING {TEAM_COLORS[hud.player.carryingFlag].name} FLAG
            </div>
          )}
          {hud.player.carryingYellowFlag && (
            <div className="px-2.5 py-1 rounded bg-[#a67612]/85 border border-[#ffdf78]/70 font-mono-hud text-[11px] font-bold uppercase text-[#fff0b3]">
              YELLOW FLAG
            </div>
          )}
          {hud.player.holdingBow && (
            <div className="px-2.5 py-1 rounded bg-[#8a6510]/85 border border-[#ffd873]/70 font-mono-hud text-[11px] font-bold uppercase text-[#ffe8a3]">
              RAMBO BOW
            </div>
          )}
        </div>
      )}

      {/* BOTTOM: Classic Soldat Health / Vest / Jet / Weapon Bars (compact center on touch mode so sticks stay unobstructed) */}
      <div
        className={`fixed z-10 pointer-events-none flex items-end gap-1 sm:gap-2 ${
          touchEnabled
            ? 'bottom-2 left-1/2 -translate-x-1/2 scale-[0.84] sm:scale-100 origin-bottom'
            : 'bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5'
        }`}
      >
        <div className="px-2 py-1 sm:px-3 sm:py-2 rounded bg-black/62 border border-white/15 backdrop-blur-xs space-y-0.5 sm:space-y-1.5 w-[138px] sm:w-[210px]">
          {/* Health */}
          <div className="flex items-center gap-1 sm:gap-2 font-mono-hud text-[9px] sm:text-[11px]">
            <span className="w-5 sm:w-7 text-[#98e09a] font-bold">HP</span>
            <div className="flex-1 h-2 sm:h-2.5 bg-black/65 rounded-sm overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: hpPct > 50 ? '#4ec95b' : hpPct > 25 ? '#eab308' : '#ef4444',
                }}
              />
            </div>
            <span className="w-6 sm:w-8 text-right text-[#eef2ea] font-bold">{hud.player.health}</span>
          </div>

          {/* Vest (only shown if > 0) */}
          {hud.player.vest > 0 && (
            <div className="flex items-center gap-1 sm:gap-2 font-mono-hud text-[8px] sm:text-[10px]">
              <span className="w-5 sm:w-7 text-[#7ec8ff] font-bold">VS</span>
              <div className="flex-1 h-1 sm:h-1.5 bg-black/65 rounded-sm overflow-hidden">
                <div className="h-full bg-[#4ea8e8]" style={{ width: `${vestPct}%` }} />
              </div>
              <span className="w-6 sm:w-8 text-right text-[#a8d8ff]">{hud.player.vest}</span>
            </div>
          )}

          {/* Jet Fuel */}
          <div className="flex items-center gap-1 sm:gap-2 font-mono-hud text-[8px] sm:text-[10px]">
            <span className="w-5 sm:w-7 text-[#ffbd3a] font-bold">JT</span>
            <div className="flex-1 h-1 sm:h-1.5 bg-black/65 rounded-sm overflow-hidden">
              <div className="h-full bg-[#ffae24]" style={{ width: `${jetPct}%` }} />
            </div>
            <span className="w-6 sm:w-8 text-right text-[#ffda85]">{Math.round(jetPct)}%</span>
          </div>
        </div>

        {/* Weapon / Ammo / Grenades (or M2 MG Heat Gauge when mounted) */}
        <div className="px-2 py-1 sm:px-3 sm:py-2 rounded bg-black/62 border border-white/15 backdrop-blur-xs min-w-[108px] sm:min-w-[164px]">
          {hud.player.mountedGun ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#ffdf94]">
                  M2 .50 MG
                </span>
                <span className="font-mono-hud text-[10px] text-[#ff9855]">
                  {hud.player.m2Overheated ? 'OVERHEAT' : 'HEAT'}
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-hud mt-1">
                <span
                  className={`text-lg leading-none font-bold ${
                    hud.player.m2Overheated ? 'text-[#ff5733] animate-pulse' : 'text-[#eef2ea]'
                  }`}
                >
                  {Math.round(hud.player.m2Heat * 100)}%
                </span>
                <span className="text-[10px] uppercase tracking-wider text-[#9aa898]">
                  ∞ AMMO
                </span>
              </div>
              <div className="h-1.5 bg-black/65 rounded-sm overflow-hidden mt-1.5">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.min(100, hud.player.m2Heat * 100)}%`,
                    backgroundColor: hud.player.m2Overheated
                      ? '#ef4444'
                      : hud.player.m2Heat > 0.65
                        ? '#f97316'
                        : '#e0c665',
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0">
                  <SpriteIcon sprite={getWeaponSprite(hud.player.weaponId)} width={24} height={12} className="shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#f2eee0] truncate">
                    {hud.player.weaponName}
                  </span>
                </span>
                <span className="font-mono-hud text-[10px] text-[#e0c665] shrink-0">
                  {hud.player.hasClusters ? 'CL' : 'GR'} ×{hud.player.grenades}
                </span>
              </div>
              <div className="flex items-center justify-between font-mono-hud mt-1">
                <span className={`text-lg leading-none font-bold ${hud.player.weaponId === 'knife' && !hud.player.hasKnife ? 'text-[#ff7866] text-sm' : 'text-[#ffdf94]'}`}>
                  {hud.player.weaponId === 'knife' ? (hud.player.hasKnife ? '∞' : 'THROWN') : hud.player.ammo}
                  {hud.player.weaponId !== 'knife' && (
                    <span className="text-[11px] text-[#9aa898] font-normal ml-1">
                      /{hud.player.maxAmmo}
                    </span>
                  )}
                  {hud.player.weaponId === 'knife' && hud.player.hasKnife && (
                    <span className="text-[11px] text-[#9aa898] font-normal ml-1">/∞</span>
                  )}
                </span>
                {hud.player.reloading && (
                  <span className="text-[10px] uppercase tracking-wider text-[#ffbd3a] font-bold">
                    RELOAD
                  </span>
                )}
              </div>
              <div className="h-1 bg-black/65 rounded-sm overflow-hidden mt-1.5">
                <div
                  className="h-full"
                  style={{
                    width: `${hud.player.reloading ? hud.player.reloadProgress * 100 : ammoPct}%`,
                    backgroundColor: hud.player.reloading ? '#ffbd3a' : '#e0c665',
                  }}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* SCOREBOARD (Hold Tab) */}
      {hud.scoreboardOpen && hud.phase === 'playing' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
          <div className="soldat-panel w-full max-w-[540px] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between bg-black/40">
              <span className="text-xs font-bold tracking-[0.14em] uppercase text-[#f0ede0]">
                {hud.mapName} — {hud.mode.toUpperCase()} {hud.realistic ? '(REALISTIC)' : ''}
              </span>
              <span className="font-mono-hud text-xs text-[#9aa898]">
                LIMIT: {hud.scoreLimit}
              </span>
            </div>
            <table className="w-full text-xs font-mono-hud">
              <thead>
                <tr className="text-[#8e9e8c] text-[10px] uppercase border-b border-white/10 bg-black/25">
                  <th className="py-1.5 px-4 text-left">Player</th>
                  {showCaps && <th className="py-1.5 px-2 text-center">Pts</th>}
                  <th className="py-1.5 px-2 text-center">Kills</th>
                  <th className="py-1.5 px-2 text-center">Deaths</th>
                  <th className="py-1.5 px-3 text-right">Ping</th>
                </tr>
              </thead>
              <tbody>
                {hud.scoreboard.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-white/5 ${
                      row.isMe ? 'bg-[#e07d2a]/20 text-white' : 'text-[#d4dcd2]'
                    }`}
                  >
                    <td className="py-1.5 px-4 flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: TEAM_COLORS[row.team].primary }}
                      />
                      <span className="font-bold">{row.name}</span>
                      {row.isBot && <span className="text-[9px] text-[#7e8c7c]">BOT</span>}
                    </td>
                    {showCaps && (
                      <td className="py-1.5 px-2 text-center text-[#ffd873] font-bold">
                        {row.captures}
                      </td>
                    )}
                    <td className="py-1.5 px-2 text-center font-bold">{row.kills}</td>
                    <td className="py-1.5 px-2 text-center text-[#9aa898]">{row.deaths}</td>
                    <td className="py-1.5 px-3 text-right text-[#8d9c8c]">
                      {row.isBot ? 'BOT' : `${row.ping}ms`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PAUSE MENU (Esc) */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
          <div className="soldat-panel w-full max-w-[340px] rounded-md overflow-hidden">
            <div className="px-5 py-3 border-b border-white/10 bg-black/35">
              <h2 className="text-base font-bold tracking-[0.14em] uppercase text-[#f0ede0]">
                Paused
              </h2>
            </div>
            <div className="p-5 space-y-2.5">
              <button
                type="button"
                onClick={onResume}
                className="soldat-btn-primary w-full py-2.5 rounded text-xs font-bold uppercase tracking-widest text-white cursor-pointer"
              >
                Resume Game
              </button>
              <button
                type="button"
                onClick={onOpenWeapons}
                className="soldat-btn w-full py-2 rounded text-xs font-bold uppercase tracking-widest text-[#d4dcd2] cursor-pointer"
              >
                Change Weapons
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="soldat-btn w-full py-2 rounded text-xs font-bold uppercase tracking-widest text-[#d4dcd2] cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={onNextMap}
                className="soldat-btn w-full py-2 rounded text-xs font-bold uppercase tracking-widest text-[#d4dcd2] cursor-pointer"
              >
                Next Map
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="soldat-btn w-full py-2 rounded text-xs font-bold uppercase tracking-widest text-[#e09e8c] cursor-pointer"
              >
                Exit to Menu
              </button>
              <div className="pt-2 border-t border-white/10 text-center font-mono-hud text-[10px] text-[#7f8d7f]">
                WM Checksum: {hud.wmChecksum}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* END OF MATCH SCREEN */}
      {hud.phase === 'ended' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
          <div className="soldat-panel w-full max-w-[520px] rounded-md overflow-hidden">
            <div className="px-6 py-4 border-b border-white/10 text-center bg-black/40">
              <div
                className="text-2xl font-bold tracking-[0.14em] uppercase"
                style={{ color: hud.winnerTeam ? TEAM_COLORS[hud.winnerTeam].light : '#f4c76c' }}
              >
                {hud.winnerText}
              </div>
              <div className="text-xs font-mono-hud text-[#9aa898] mt-1">
                {hud.mapName.toUpperCase()} · {hud.mode.toUpperCase()}
              </div>
            </div>

            <div className="max-h-[260px] overflow-y-auto">
              <table className="w-full text-xs font-mono-hud">
                <thead>
                  <tr className="text-[#8e9e8c] text-[10px] uppercase border-b border-white/10 bg-black/25">
                    <th className="py-1.5 px-4 text-left">Player</th>
                    {showCaps && <th className="py-1.5 px-2 text-center">Pts</th>}
                    <th className="py-1.5 px-2 text-center">Kills</th>
                    <th className="py-1.5 px-4 text-right">Deaths</th>
                  </tr>
                </thead>
                <tbody>
                  {hud.scoreboard.map((row) => (
                    <tr
                      key={row.id}
                      className={`border-b border-white/5 ${
                        row.isMe ? 'bg-[#e07d2a]/20 text-white' : 'text-[#d4dcd2]'
                      }`}
                    >
                      <td className="py-1.5 px-4 flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: TEAM_COLORS[row.team].primary }}
                        />
                        <span className="font-bold">{row.name}</span>
                      </td>
                      {showCaps && (
                        <td className="py-1.5 px-2 text-center text-[#ffd873] font-bold">
                          {row.captures}
                        </td>
                      )}
                      <td className="py-1.5 px-2 text-center font-bold">{row.kills}</td>
                      <td className="py-1.5 px-4 text-right text-[#9aa898]">{row.deaths}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-white/10 grid grid-cols-3 gap-2.5 bg-black/35">
              <button
                type="button"
                onClick={onRestart}
                className="soldat-btn-primary py-2.5 rounded text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                Rematch
              </button>
              <button
                type="button"
                onClick={onNextMap}
                className="soldat-btn py-2.5 rounded text-xs font-bold uppercase tracking-wider text-[#e2e8e0] cursor-pointer"
              >
                Next Map
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="soldat-btn py-2.5 rounded text-xs font-bold uppercase tracking-wider text-[#cbd4c8] cursor-pointer"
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
