import React, { useEffect, useRef, useState } from 'react';
import { getAssetSummary, importGameFiles, onAssetPackChange } from '../game/assetPack';
import { MAPS } from '../game/maps';
import type { GameConfig, GameMode, TeamId } from '../game/types';
import { getWeaponDef } from '../game/weapons';
import { GameFilesModal } from './GameFilesModal';

interface MainMenuProps {
  config: GameConfig;
  onChange: (partial: Partial<GameConfig>) => void;
  onStart: () => void;
  onOpenWeapons: () => void;
}

const MODES: { id: GameMode; label: string; desc: string }[] = [
  { id: 'dm', label: 'DM', desc: 'Deathmatch' },
  { id: 'pm', label: 'PM', desc: 'Pointmatch' },
  { id: 'tm', label: 'TM', desc: 'Team Match' },
  { id: 'ctf', label: 'CTF', desc: 'Capture Flag' },
  { id: 'inf', label: 'INF', desc: 'Infiltration' },
  { id: 'htf', label: 'HTF', desc: 'Hold the Flag' },
  { id: 'rambo', label: 'RAMBO', desc: 'Rambo Match' },
];

export const MainMenu: React.FC<MainMenuProps> = ({
  config,
  onChange,
  onStart,
}) => {
  const isTeam =
    config.mode === 'tm' || config.mode === 'ctf' || config.mode === 'inf' || config.mode === 'htf';
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pmsStatus, setPmsStatus] = useState<{ text: string; isError: boolean } | null>(null);
  const [filesOpen, setFilesOpen] = useState(false);
  const [assetSummary, setAssetSummary] = useState(() => getAssetSummary());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  });

  useEffect(() => {
    setAssetSummary(getAssetSummary());
    return onAssetPackChange(() => setAssetSummary(getAssetSummary()));
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        const res = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } else {
        const res =
          root.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions) ??
          root.webkitRequestFullscreen?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      }
    } catch {
      // Ignore fullscreen errors in unsupported browsers or restricted frames
    }
  };

  const handlePmsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const res = await importGameFiles(files);
      e.target.value = '';
      if (res.firstMapId) {
        onChange({ mapId: res.firstMapId });
      }
      setPmsStatus({
        text: res.imported > 0 ? `Loaded ${res.imported} file(s) & saved locally.` : 'No supported OpenSoldat files found.',
        isError: res.imported === 0,
      });
    } catch (err) {
      e.target.value = '';
      setPmsStatus({
        text: err instanceof Error ? err.message : 'Failed to parse file.',
        isError: true,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-1.5 sm:p-4 bg-gradient-to-b from-black/35 via-black/25 to-black/55 backdrop-blur-[1.5px]">
      <div className="soldat-panel w-full max-w-[660px] max-h-[97dvh] flex flex-col rounded-md overflow-hidden">
        {/* Top Banner Header */}
        <div className="px-3 py-2 sm:px-6 sm:py-3.5 border-b border-white/10 flex items-center justify-between bg-black/35 shrink-0">
          <div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-xl sm:text-3xl font-bold tracking-[0.08em] text-[#f2eee0]">
                OPEN<span className="text-[#e07d2a]">SOLDAT</span>
              </h1>
              <span className="font-mono-hud text-[9px] sm:text-[11px] px-1 py-0.5 rounded bg-white/10 text-[#b7c4b4]">
                1.8.0
              </span>
            </div>
            <p className="hidden sm:block text-xs text-[#9aa898] tracking-wide mt-0.5">
              2D Side-View Tactical Arena Shooter
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onChange({ soundEnabled: !config.soundEnabled })}
              className="soldat-btn px-2 py-1 sm:px-3 sm:py-1.5 rounded text-[10px] sm:text-xs font-mono-hud uppercase tracking-wider text-[#cfd9cc] cursor-pointer"
            >
              SFX: {config.soundEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              className={`soldat-btn px-2 py-1 sm:px-3 sm:py-1.5 rounded text-[10px] sm:text-xs font-mono-hud uppercase tracking-wider flex items-center gap-1 cursor-pointer ${
                isFullscreen ? 'border-[#f4b876] text-[#ffe8a3]' : 'text-[#cfd9cc]'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {isFullscreen ? (
                  <>
                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                  </>
                ) : (
                  <>
                    <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                    <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                    <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                    <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                  </>
                )}
              </svg>
              <span>{isFullscreen ? 'Çık' : 'Tam Ekran'}</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-2.5 sm:p-5 space-y-2 sm:space-y-3.5 overflow-y-auto">
          {/* Player Name & Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4">
            <div>
              <label className="block text-[9px] sm:text-[11px] uppercase tracking-widest text-[#9aa898] mb-0.5 sm:mb-1">
                Soldier Name
              </label>
              <input
                type="text"
                maxLength={24}
                value={config.playerName}
                onChange={(e) => onChange({ playerName: e.target.value })}
                className="w-full px-2 py-1 sm:px-3 sm:py-2 rounded bg-black/50 border border-white/15 text-xs sm:text-sm text-[#f4f6f0] focus:outline-none focus:border-[#e07d2a]"
                placeholder="Soldier"
              />
            </div>

            <div>
              <label className="block text-[9px] sm:text-[11px] uppercase tracking-widest text-[#9aa898] mb-0.5 sm:mb-1">
                Game Mode
              </label>
              <div className="flex items-center gap-1">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        mode: m.id,
                        playerTeam:
                          m.id !== 'tm' && (config.playerTeam === 3 || config.playerTeam === 4)
                            ? 1
                            : config.playerTeam,
                        scoreLimit:
                          m.id === 'ctf'
                            ? 10
                            : m.id === 'inf'
                              ? 90
                              : m.id === 'htf'
                                ? 80
                                : m.id === 'tm'
                                  ? 60
                                  : 30,
                      })
                    }
                    title={m.desc}
                    className={`flex-1 min-w-0 px-1 py-2 rounded text-[10px] font-bold tracking-normal border cursor-pointer transition-colors ${
                      m.id === 'rambo' ? 'flex-[1.35]' : ''
                    } ${
                      config.mode === m.id
                        ? 'bg-[#b85d19]/90 border-[#f4b876] text-white'
                        : 'bg-black/40 border-white/12 text-[#b6c2b4] hover:border-white/30'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Map Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[11px] uppercase tracking-widest text-[#9aa898]">
                Arena Map
              </label>
              <div className="flex items-center gap-1">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pms,.smod,.zip"
                  multiple
                  onChange={handlePmsUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="px-2 py-0.5 rounded bg-black/45 border border-white/20 text-[10px] font-mono-hud uppercase tracking-wider text-[#f4c76c] hover:border-[#f4c76c] cursor-pointer"
                >
                  Load .PMS
                </button>
                <button
                  type="button"
                  onClick={() => setFilesOpen(true)}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono-hud uppercase tracking-wider cursor-pointer ${
                    assetSummary.totalFiles > 0
                      ? 'bg-[#2c5c3e]/75 border-[#7ce098]/70 text-[#d8ffdf]'
                      : 'bg-black/45 border-white/20 text-[#cfd9cc] hover:border-[#f4c76c] hover:text-[#f4c76c]'
                  }`}
                >
                  {assetSummary.totalFiles > 0 ? `Files (${assetSummary.totalFiles})` : 'Game Files'}
                </button>
              </div>
            </div>
            {pmsStatus && (
              <div
                className={`mb-2 px-2.5 py-1 rounded text-[11px] font-mono-hud border ${
                  pmsStatus.isError
                    ? 'bg-[#4d1818]/75 border-[#ef4444]/60 text-[#ffc4c4]'
                    : 'bg-[#1a3b28]/75 border-[#4ec95b]/50 text-[#c9ffd2]'
                }`}
              >
                {pmsStatus.text}
              </div>
            )}
            {MAPS.length === 0 ? (
              <div className="rounded border border-dashed border-[#e07d2a]/55 bg-black/45 px-3 py-4 text-center space-y-2">
                <div className="text-xs font-bold text-[#f2eee0]">
                  Henüz oyun dosyası yüklenmedi
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono-hud text-[#9aa898]">
                  Oynamak için kendi OpenSoldat klasörünü, <span className="text-[#f4c76c]">.smod / .zip</span> paketini veya <span className="text-[#f4c76c]">.pms</span> haritanı yükle.
                </p>
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setFilesOpen(true)}
                    className="soldat-btn-primary px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    Oyun Dosyalarını Yükle
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="soldat-btn px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider text-[#f4c76c] cursor-pointer"
                  >
                    .PMS / .SMOD Seç
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1 sm:gap-2 max-h-[120px] sm:max-h-[156px] overflow-y-auto pr-0.5">
                {MAPS.map((m) => {
                  const selected = config.mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChange({ mapId: m.id })}
                      className={`text-left rounded overflow-hidden border cursor-pointer transition-all ${
                        selected
                          ? 'border-[#e07d2a] ring-1 ring-[#e07d2a]/60'
                          : 'border-white/12 hover:border-white/35 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <div
                        className="h-6 sm:h-11 w-full relative"
                        style={{
                          background: `linear-gradient(180deg, ${m.theme.skyTop} 0%, ${m.theme.skyBottom} 100%)`,
                        }}
                      />
                      <div className="px-1.5 py-0.5 sm:px-2.5 sm:py-1 bg-black/55">
                        <div className="text-[10px] sm:text-xs font-bold text-[#eef2ea] truncate">{m.name}</div>
                        <div className="hidden sm:block text-[10px] text-[#8d9c8c] uppercase truncate">
                          {m.polys.length} poly
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Match Options */}
          <div className="grid grid-cols-4 gap-1 sm:gap-3 pt-0.5">
            <div>
              <label className="block text-[11px] uppercase tracking-widest text-[#9aa898] mb-1">
                Bots ({assetSummary.botCount === 0 ? 0 : config.botCount})
              </label>
              {assetSummary.botCount === 0 ? (
                <button
                  type="button"
                  onClick={() => setFilesOpen(true)}
                  className="w-full py-1.5 px-2 rounded bg-black/45 border border-white/15 text-[10px] font-mono-hud text-[#9aa898] hover:text-[#f4c76c] hover:border-[#f4c76c] cursor-pointer text-left truncate"
                >
                  .bot dosyası yok
                </button>
              ) : (
                <input
                  type="range"
                  min={0}
                  max={31}
                  value={config.botCount}
                  onChange={(e) => onChange({ botCount: Number(e.target.value) })}
                  className="w-full accent-[#e07d2a] cursor-pointer mt-1.5"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-widest text-[#9aa898] mb-1">
                {config.mode === 'ctf' ? 'Cap Limit' : config.mode === 'htf' || config.mode === 'inf' ? 'Pt Limit' : 'Frag Limit'}
              </label>
              <select
                value={config.scoreLimit}
                onChange={(e) => onChange({ scoreLimit: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded bg-black/55 border border-white/15 text-xs text-[#f0f2ec] focus:outline-none focus:border-[#e07d2a]"
              >
                {(config.mode === 'ctf' ? [3, 5, 10, 15] : [10, 15, 25, 30, 40, 60, 80, 90]).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-widest text-[#9aa898] mb-1">
                Ruleset
              </label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => onChange({ realistic: false })}
                  className={`py-1.5 rounded text-[11px] font-bold border cursor-pointer ${
                    !config.realistic
                      ? 'bg-[#466344] border-[#8cc284] text-white'
                      : 'bg-black/40 border-white/12 text-[#9aa898]'
                  }`}
                >
                  NORM
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ realistic: true })}
                  className={`py-1.5 rounded text-[11px] font-bold border cursor-pointer ${
                    config.realistic
                      ? 'bg-[#8a3529] border-[#eb8775] text-white'
                      : 'bg-black/40 border-white/12 text-[#9aa898]'
                  }`}
                >
                  REAL
                </button>
              </div>
            </div>

            {isTeam ? (
              <div>
                <label className="block text-[11px] uppercase tracking-widest text-[#9aa898] mb-1">
                  Team
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {(config.mode === 'tm' ? ([1, 2, 3, 4] as TeamId[]) : ([1, 2] as TeamId[])).map((t) => {
                    const activeTeam =
                      config.playerTeam === 0 || (config.mode !== 'tm' && config.playerTeam > 2)
                        ? 1
                        : config.playerTeam;
                    const activeCls =
                      t === 1
                        ? 'bg-[#b32d2d] border-[#ff8686] text-white'
                        : t === 2
                          ? 'bg-[#265eb3] border-[#7fb2ff] text-white'
                          : t === 3
                            ? 'bg-[#9a9a18] border-[#f4f470] text-white'
                            : 'bg-[#1f8a2f] border-[#74ff74] text-white';
                    const label = t === 1 ? 'ALPHA' : t === 2 ? 'BRAVO' : t === 3 ? 'CHARLIE' : 'DELTA';
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onChange({ playerTeam: t })}
                        className={`py-1 rounded text-[10px] font-bold border cursor-pointer ${
                          activeTeam === t ? activeCls : 'bg-black/40 border-white/12 text-[#9aa898]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] uppercase tracking-widest text-[#9aa898] mb-1">
                  Loadout
                </label>
                <div className="text-[11px] font-mono-hud text-[#cfd8cc] bg-black/40 border border-white/12 rounded px-2 py-1.5 truncate">
                  {getWeaponDef(config.primaryWeapon, config.realistic).name} / {getWeaponDef(config.secondaryWeapon, config.realistic).name}
                </div>
              </div>
            )}
          </div>

          {/* Modifiers Row: Survival / Friendly Fire / Bonuses / M2 Guns */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => onChange({ survival: !config.survival })}
              className={`py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                config.survival
                  ? 'bg-[#6b4d1d]/90 border-[#f4c76c] text-[#ffe8a3]'
                  : 'bg-black/35 border-white/12 text-[#8e9e8c] hover:border-white/25'
              }`}
            >
              Survival: {config.survival ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onChange({ friendlyFire: !config.friendlyFire })}
              className={`py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                config.friendlyFire
                  ? 'bg-[#7d2626]/90 border-[#ff7c7c] text-[#ffd4d4]'
                  : 'bg-black/35 border-white/12 text-[#8e9e8c] hover:border-white/25'
              }`}
            >
              Friendly Fire: {config.friendlyFire ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onChange({ bonusesEnabled: !config.bonusesEnabled })}
              className={`py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                config.bonusesEnabled
                  ? 'bg-[#2c5c3e]/85 border-[#7ce098] text-[#d8ffdf]'
                  : 'bg-black/35 border-white/12 text-[#8e9e8c] hover:border-white/25'
              }`}
            >
              Bonuses: {config.bonusesEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onChange({ stationaryGunsEnabled: !config.stationaryGunsEnabled })}
              className={`py-1.5 px-2 rounded text-[11px] font-bold uppercase tracking-wider border cursor-pointer ${
                config.stationaryGunsEnabled
                  ? 'bg-[#5c4a24]/85 border-[#e0c665] text-[#fff0b3]'
                  : 'bg-black/35 border-white/12 text-[#8e9e8c] hover:border-white/25'
              }`}
            >
              M2 Guns: {config.stationaryGunsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Soldier (Gostek) Customization */}
          <div className="p-2.5 rounded bg-black/35 border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-hud text-[#9aa898]">
                <label className="flex items-center gap-1 cursor-pointer">
                  SHIRT
                  <input type="color" value={config.shirtColor} onChange={(e) => onChange({ shirtColor: e.target.value })} className="w-5 h-4 bg-transparent border-0 cursor-pointer" />
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  PANTS
                  <input type="color" value={config.pantsColor} onChange={(e) => onChange({ pantsColor: e.target.value })} className="w-5 h-4 bg-transparent border-0 cursor-pointer" />
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  HAIR
                  <input type="color" value={config.hairColor} onChange={(e) => onChange({ hairColor: e.target.value })} className="w-5 h-4 bg-transparent border-0 cursor-pointer" />
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  JET
                  <input type="color" value={config.jetColor} onChange={(e) => onChange({ jetColor: e.target.value })} className="w-5 h-4 bg-transparent border-0 cursor-pointer" />
                </label>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {(['helmet', 'hat', 'none'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChange({ headStyle: h })}
                  className={`px-2 py-1 rounded text-[10px] uppercase font-bold border cursor-pointer ${
                    config.headStyle === h
                      ? 'bg-[#466344] border-[#8cc284] text-white'
                      : 'bg-black/40 border-white/12 text-[#8e9e8c]'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Action & Compact Controls Line */}
          <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 pt-1.5 sm:pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={MAPS.length === 0}
              onClick={onStart}
              className="soldat-btn-primary w-full sm:flex-1 py-2 sm:py-3 rounded font-bold tracking-[0.14em] text-xs sm:text-sm text-white uppercase cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {MAPS.length === 0 ? 'Önce .PMS Harita Yükle' : 'Join Game'}
            </button>
          </div>

          <div className="hidden sm:flex flex-wrap justify-between gap-x-4 gap-y-1 text-[11px] text-[#98a696] font-mono-hud">
            <span>A/D Move</span>
            <span>W/S/X Jump/Crouch/Prone</span>
            <span>RMB/Shift Jet</span>
            <span>LMB Fire</span>
            <span>E/G Grenade</span>
            <span>R Reload</span>
            <span>Q Switch</span>
            <span>F Drop</span>
            <span>W+S Flag</span>
            <span>T / Chat</span>
            <span>B Weapons</span>
            <span>Tab Scores</span>
          </div>
          <div className="sm:hidden text-center text-[9px] text-[#98a696] font-mono-hud">
            Twin-Stick Touch Ready · Toggle PAD in HUD
          </div>
        </div>
      </div>

      {filesOpen && (
        <GameFilesModal
          selectedMapId={config.mapId}
          onSelectMap={(mapId) => onChange({ mapId })}
          onClose={() => setFilesOpen(false)}
        />
      )}
    </div>
  );
};
