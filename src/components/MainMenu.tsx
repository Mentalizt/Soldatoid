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

type MenuTab = 'game' | 'player' | 'files';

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
  onOpenWeapons,
}) => {
  const [tab, setTab] = useState<MenuTab>('game');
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

  const selectedMap = MAPS.find((m) => m.id === config.mapId);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-1.5 sm:p-4 bg-gradient-to-b from-black/45 via-black/30 to-black/65">
      <div className="w-full max-w-[640px] max-h-[97dvh] flex flex-col bg-[#121614]/88 border border-white/20 font-mono-hud overflow-hidden shadow-2xl">
        {/* Classic OpenSoldat Header */}
        <div className="px-3 py-2 sm:px-4 sm:py-2.5 border-b border-white/15 flex items-center justify-between gap-2 bg-black/50 shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold tracking-[0.06em] text-[#f2eee0] leading-none">
              OPEN<span className="text-[#e07d2a]">SOLDAT</span>
            </h1>
            <span className="hidden sm:inline text-[10px] uppercase tracking-widest text-[#9aa898]">
              Singleplayer
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onChange({ soundEnabled: !config.soundEnabled })}
              className="px-2 py-1 bg-black/50 border border-white/20 text-[10px] uppercase text-[#d8e0d8] hover:border-white/40 cursor-pointer"
            >
              SFX: {config.soundEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              className={`px-2 py-1 bg-black/50 border text-[10px] uppercase flex items-center gap-1 cursor-pointer ${
                isFullscreen ? 'border-[#f4b876] text-[#ffe8a3]' : 'border-white/20 text-[#d8e0d8] hover:border-white/40'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3 h-3 shrink-0"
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
              <span className="hidden sm:inline">{isFullscreen ? 'Çık' : 'Tam Ekran'}</span>
            </button>
          </div>
        </div>

        {/* Hidden shared file input */}
        <input
          ref={fileRef}
          type="file"
          accept=".pms,.smod,.zip"
          multiple
          onChange={handlePmsUpload}
          className="hidden"
        />

        {/* Responsive Navigation: Horizontal tabs on mobile, left vertical menu on desktop (OpenSoldat classic) */}
        <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-hidden">
          <nav className="grid grid-cols-3 sm:flex sm:flex-col sm:w-[136px] border-b sm:border-b-0 sm:border-r border-white/15 bg-black/40 shrink-0">
            {(
              [
                { id: 'game', label: 'Start Game' },
                { id: 'player', label: 'Player' },
                { id: 'files', label: assetSummary.totalFiles > 0 ? `Files (${assetSummary.totalFiles})` : 'Files' },
              ] as { id: MenuTab; label: string }[]
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-2 py-2.5 sm:px-3 sm:py-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-center sm:text-left border-b-2 sm:border-b-0 sm:border-l-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#e07d2a]/20 text-[#ffe8a3] border-[#e07d2a]'
                      : 'text-[#b6c2b4] border-transparent hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Active Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 space-y-3">
            {pmsStatus && (
              <div
                className={`px-2.5 py-1.5 text-[10px] sm:text-[11px] border ${
                  pmsStatus.isError
                    ? 'bg-[#4d1818]/75 border-[#ef4444]/60 text-[#ffc4c4]'
                    : 'bg-[#1a3b28]/75 border-[#4ec95b]/50 text-[#c9ffd2]'
                }`}
              >
                {pmsStatus.text}
              </div>
            )}

            {tab === 'game' && (
              <>
                {/* Game Mode row */}
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                    Game Mode
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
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
                        className={`py-2 sm:py-1.5 text-[10px] font-bold border cursor-pointer ${
                          config.mode === m.id
                            ? 'bg-[#b85d19]/90 border-[#f4b876] text-white'
                            : 'bg-black/45 border-white/15 text-[#b6c2b4] hover:border-white/35'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Classic OpenSoldat Maps List */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] uppercase tracking-widest text-[#9aa898]">
                      Maps {selectedMap ? `— ${selectedMap.name}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="text-[10px] uppercase text-[#f4c76c] hover:underline cursor-pointer"
                    >
                      + Load .PMS / .SMOD
                    </button>
                  </div>

                  {MAPS.length === 0 ? (
                    <div className="border border-dashed border-[#e07d2a]/60 bg-black/45 px-3 py-4 text-center space-y-2">
                      <div className="text-xs font-bold text-[#f2eee0]">
                        Henüz oyun dosyası yüklenmedi
                      </div>
                      <p className="text-[10px] text-[#9aa898]">
                        Kendi OpenSoldat klasörünü, <span className="text-[#f4c76c]">.smod / .zip</span> paketini veya <span className="text-[#f4c76c]">.pms</span> haritanı yükle.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFilesOpen(true)}
                          className="soldat-btn-primary px-3 py-1.5 text-[10px] font-bold uppercase text-white cursor-pointer"
                        >
                          Game Files
                        </button>
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="px-3 py-1.5 bg-black/50 border border-[#f4c76c]/60 text-[10px] font-bold uppercase text-[#f4c76c] cursor-pointer"
                        >
                          .PMS / .SMOD
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="max-h-[132px] sm:max-h-[146px] overflow-y-auto border border-white/15 bg-black/55 divide-y divide-white/5">
                      {MAPS.map((m) => {
                        const selected = config.mapId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => onChange({ mapId: m.id })}
                            className={`w-full px-2.5 py-2 sm:py-1.5 flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                              selected
                                ? 'bg-[#e07d2a]/30 text-white font-bold'
                                : 'text-[#cbd4c8] hover:bg-white/5'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3.5 h-3.5 shrink-0 border border-white/25"
                                style={{
                                  background: `linear-gradient(180deg, ${m.theme.skyTop} 0%, ${m.theme.skyBottom} 100%)`,
                                }}
                              />
                              <span className="truncate">{m.name}</span>
                            </span>
                            <span className="text-[10px] text-[#8d9c8c] shrink-0">{m.polys.length} poly</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Match Settings */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                      Bots: {assetSummary.botCount === 0 ? 0 : config.botCount}
                    </label>
                    {assetSummary.botCount === 0 ? (
                      <button
                        type="button"
                        onClick={() => setFilesOpen(true)}
                        className="w-full py-1.5 px-2 bg-black/45 border border-white/15 text-[10px] text-[#9aa898] hover:text-[#f4c76c] cursor-pointer text-left truncate"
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
                        className="w-full accent-[#e07d2a] cursor-pointer mt-1"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                      {config.mode === 'ctf' ? 'Cap Limit' : config.mode === 'htf' || config.mode === 'inf' ? 'Pt Limit' : 'Frag Limit'}
                    </label>
                    <select
                      value={config.scoreLimit}
                      onChange={(e) => onChange({ scoreLimit: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 bg-black/60 border border-white/20 text-xs text-[#f0f2ec] focus:outline-none focus:border-[#e07d2a]"
                    >
                      {(config.mode === 'ctf' ? [3, 5, 10, 15] : [10, 15, 25, 30, 40, 60, 80, 90]).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                      Mode Type
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onChange({ realistic: false })}
                        className={`py-1.5 text-[10px] font-bold border cursor-pointer ${
                          !config.realistic
                            ? 'bg-[#466344] border-[#8cc284] text-white'
                            : 'bg-black/45 border-white/15 text-[#9aa898]'
                        }`}
                      >
                        NORM
                      </button>
                      <button
                        type="button"
                        onClick={() => onChange({ realistic: true })}
                        className={`py-1.5 text-[10px] font-bold border cursor-pointer ${
                          config.realistic
                            ? 'bg-[#8a3529] border-[#eb8775] text-white'
                            : 'bg-black/45 border-white/15 text-[#9aa898]'
                        }`}
                      >
                        REAL
                      </button>
                    </div>
                  </div>
                </div>

                {/* Team Selector (if team mode) */}
                {isTeam && (
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                      Team
                    </div>
                    <div className={`grid gap-1 ${config.mode === 'tm' ? 'grid-cols-4' : 'grid-cols-2'}`}>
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
                        const label = t === 1 ? 'Alpha' : t === 2 ? 'Bravo' : t === 3 ? 'Charlie' : 'Delta';
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => onChange({ playerTeam: t })}
                            className={`py-1.5 text-[10px] font-bold uppercase border cursor-pointer ${
                              activeTeam === t ? activeCls : 'bg-black/45 border-white/15 text-[#9aa898]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Modifiers */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChange({ survival: !config.survival })}
                    className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                      config.survival
                        ? 'bg-[#6b4d1d]/90 border-[#f4c76c] text-[#ffe8a3]'
                        : 'bg-black/40 border-white/15 text-[#8e9e8c]'
                    }`}
                  >
                    Survival: {config.survival ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ friendlyFire: !config.friendlyFire })}
                    className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                      config.friendlyFire
                        ? 'bg-[#7d2626]/90 border-[#ff7c7c] text-[#ffd4d4]'
                        : 'bg-black/40 border-white/15 text-[#8e9e8c]'
                    }`}
                  >
                    FF: {config.friendlyFire ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ bonusesEnabled: !config.bonusesEnabled })}
                    className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                      config.bonusesEnabled
                        ? 'bg-[#2c5c3e]/85 border-[#7ce098] text-[#d8ffdf]'
                        : 'bg-black/40 border-white/15 text-[#8e9e8c]'
                    }`}
                  >
                    Bonus: {config.bonusesEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ stationaryGunsEnabled: !config.stationaryGunsEnabled })}
                    className={`py-1.5 px-2 text-[10px] font-bold uppercase border cursor-pointer ${
                      config.stationaryGunsEnabled
                        ? 'bg-[#5c4a24]/85 border-[#e0c665] text-[#fff0b3]'
                        : 'bg-black/40 border-white/15 text-[#8e9e8c]'
                    }`}
                  >
                    M2: {config.stationaryGunsEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </>
            )}

            {tab === 'player' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                    Player Name
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={config.playerName}
                    onChange={(e) => onChange({ playerName: e.target.value })}
                    className="w-full px-2.5 py-2 bg-black/55 border border-white/20 text-xs text-[#f4f6f0] focus:outline-none focus:border-[#e07d2a]"
                    placeholder="Soldier"
                  />
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#9aa898] mb-1.5">
                    Colors
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-black/40 border border-white/15 p-2.5 text-[10px] text-[#cfd8cc]">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>SHIRT</span>
                      <input type="color" value={config.shirtColor} onChange={(e) => onChange({ shirtColor: e.target.value })} className="w-7 h-5 bg-transparent border-0 cursor-pointer" />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>PANTS</span>
                      <input type="color" value={config.pantsColor} onChange={(e) => onChange({ pantsColor: e.target.value })} className="w-7 h-5 bg-transparent border-0 cursor-pointer" />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>HAIR</span>
                      <input type="color" value={config.hairColor} onChange={(e) => onChange({ hairColor: e.target.value })} className="w-7 h-5 bg-transparent border-0 cursor-pointer" />
                    </label>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>JET</span>
                      <input type="color" value={config.jetColor} onChange={(e) => onChange({ jetColor: e.target.value })} className="w-7 h-5 bg-transparent border-0 cursor-pointer" />
                    </label>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#9aa898] mb-1.5">
                    Head Style
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['helmet', 'hat', 'none'] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => onChange({ headStyle: h })}
                        className={`py-2 text-[11px] uppercase font-bold border cursor-pointer ${
                          config.headStyle === h
                            ? 'bg-[#466344] border-[#8cc284] text-white'
                            : 'bg-black/45 border-white/15 text-[#9aa898]'
                        }`}
                      >
                        {h}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-black/40 border border-white/15 p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-widest text-[#9aa898]">
                      Default Loadout
                    </div>
                    <div className="text-xs font-bold text-[#f2eee0] truncate mt-0.5">
                      {getWeaponDef(config.primaryWeapon, config.realistic).name} / {getWeaponDef(config.secondaryWeapon, config.realistic).name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenWeapons}
                    className="px-3 py-1.5 bg-black/60 border border-[#e07d2a]/70 text-[10px] font-bold uppercase text-[#ffe8a3] cursor-pointer shrink-0"
                  >
                    Weapons
                  </button>
                </div>
              </div>
            )}

            {tab === 'files' && (
              <div className="space-y-3">
                <div className="bg-black/45 border border-white/15 p-3 space-y-2">
                  <div className="text-[10px] uppercase tracking-widest text-[#9aa898]">
                    Local OpenSoldat Files
                  </div>
                  <div className="text-xs text-[#d4dcd2]">
                    {assetSummary.totalFiles > 0
                      ? `${assetSummary.totalFiles} dosya yüklü (${MAPS.length} harita, ${assetSummary.botCount} bot).`
                      : 'Henüz yerel paket yüklenmedi.'}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFilesOpen(true)}
                      className="soldat-btn-primary px-3 py-1.5 text-[11px] font-bold uppercase text-white cursor-pointer"
                    >
                      Game Files
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-3 py-1.5 bg-black/50 border border-[#f4c76c]/60 text-[11px] font-bold uppercase text-[#f4c76c] cursor-pointer"
                    >
                      Load .PMS / .SMOD
                    </button>
                  </div>
                </div>

                <div className="bg-black/35 border border-white/10 p-3 space-y-1.5">
                  <div className="text-[10px] uppercase tracking-widest text-[#9aa898]">
                    Controls
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 text-[10px] text-[#b6c2b4]">
                    <span>A/D: Move</span>
                    <span>W/S/X: Jump/Crouch/Prone</span>
                    <span>RMB/Shift: Jet</span>
                    <span>LMB: Fire</span>
                    <span>E/G: Grenade</span>
                    <span>R: Reload</span>
                    <span>Q: Switch</span>
                    <span>F: Drop</span>
                    <span>W+S: Drop Flag</span>
                    <span>B: Weapons</span>
                    <span>Tab: Scores</span>
                    <span>ESC: Menu</span>
                  </div>
                  <div className="text-[10px] text-[#8d9c8c] pt-1">
                    Mobile: Toggle PAD button in-game for left/right touch controls.
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="p-2.5 sm:px-4 sm:py-3 border-t border-white/15 bg-black/55 flex items-center gap-2 shrink-0">
          {MAPS.length === 0 ? (
            <button
              type="button"
              onClick={() => setFilesOpen(true)}
              className="soldat-btn-primary w-full py-2.5 text-xs sm:text-sm font-bold uppercase tracking-[0.12em] text-white cursor-pointer"
            >
              Önce .PMS / Oyun Dosyası Yükle
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              className="soldat-btn-primary w-full py-2.5 text-xs sm:text-sm font-bold uppercase tracking-[0.14em] text-white cursor-pointer"
            >
              Start Game
            </button>
          )}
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
