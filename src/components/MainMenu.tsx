import React, { useEffect, useRef, useState } from 'react';
import { getAssetSummary, getLoadedBots, importGameFiles, onAssetPackChange } from '../game/assetPack';
import { BOTS_DIFFICULTY, DEFAULT_MAX_GRENADES, DEFAULT_SKINCOLOR, INF_REDAWARD } from '../game/constants';
import {
  filterMapsBySearch,
  getDefaultMapFilterForMode,
  MAPS,
  pickPreferredMapForMode,
} from '../game/maps';
import type { GameConfig, GameMode, TeamId, WeaponId } from '../game/types';
import { getWeaponDef, PRIMARY_WEAPON_IDS, SECONDARY_WEAPON_IDS } from '../game/weapons';
import { GameFilesPanel } from './GameFilesModal';
import { MapMinimapPreview } from './MapMinimapPreview';
import { PlayerPreview } from './PlayerPreview';

interface MainMenuProps {
  config: GameConfig;
  onChange: (partial: Partial<GameConfig>) => void;
  onStart: () => void;
  onOpenWeapons: () => void;
}

type MenuTab = 'game' | 'player' | 'options' | 'files';

const MODES: { id: GameMode; label: string; desc: string; defaultScore: number }[] = [
  { id: 'dm', label: 'DM', desc: 'Deathmatch', defaultScore: 30 },
  { id: 'pm', label: 'PM', desc: 'Pointmatch', defaultScore: 30 },
  { id: 'tm', label: 'TM', desc: 'Teammatch', defaultScore: 60 },
  { id: 'ctf', label: 'CTF', desc: 'Capture the Flag', defaultScore: 10 },
  { id: 'rambo', label: 'RAMBO', desc: 'Rambomatch', defaultScore: 30 },
  { id: 'inf', label: 'INF', desc: 'Infiltration', defaultScore: 90 },
  { id: 'htf', label: 'HTF', desc: 'Hold the Flag', defaultScore: 80 },
];

const BOT_DIFFICULTIES: { value: number; label: string }[] = [
  { value: 300, label: 'Very Easy' },
  { value: 200, label: 'Easy' },
  { value: 100, label: 'Normal' },
  { value: 50, label: 'Hard' },
  { value: 10, label: 'Impossible' },
];

const TIME_LIMITS_MIN = [3, 5, 10, 15, 20, 30];

const HAIR_STYLES: { value: number; label: string }[] = [
  { value: 0, label: 'None' },
  { value: 4, label: 'Normal' },
  { value: 1, label: 'Dreadlocks' },
  { value: 2, label: 'Punk' },
  { value: 3, label: 'Mr. T' },
];

const CHAIN_STYLES: { value: number; label: string }[] = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Silver' },
  { value: 2, label: 'Gold' },
];

const BONUS_FREQUENCIES: { value: number; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
];

const TabIcon: React.FC<{ id: MenuTab; active: boolean }> = ({ id, active }) => {
  const stroke = active ? '#ffe8a3' : 'currentColor';
  if (id === 'game') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="6 4 20 12 6 20 6 4" fill={active ? '#e07d2a' : 'none'} />
      </svg>
    );
  }
  if (id === 'player') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
      </svg>
    );
  }
  if (id === 'options') {
    return (
      <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="4" y1="6" x2="20" y2="6" />
        <circle cx="9" cy="6" r="2" fill="#000000" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <circle cx="15" cy="12" r="2" fill="#000000" />
        <line x1="4" y1="18" x2="20" y2="18" />
        <circle cx="11" cy="18" r="2" fill="#000000" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
};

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
  const [weaponsExpanded, setWeaponsExpanded] = useState(false);
  const [teamBotTab, setTeamBotTab] = useState<boolean>(() =>
    (config.botsAlpha ?? 0) +
      (config.botsBravo ?? 0) +
      (config.botsCharlie ?? 0) +
      (config.botsDelta ?? 0) >
    0
  );
  const [assetSummary, setAssetSummary] = useState(() => getAssetSummary());
  const [mapSearch, setMapSearch] = useState<string>(() => getDefaultMapFilterForMode(config.mode));
  const prevModeRef = useRef<GameMode>(config.mode);

  useEffect(() => {
    if (prevModeRef.current !== config.mode) {
      prevModeRef.current = config.mode;
      setMapSearch(getDefaultMapFilterForMode(config.mode));
    }
  }, [config.mode]);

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
        const preferred = pickPreferredMapForMode(MAPS, config.mode, config.mapId);
        onChange({ mapId: preferred?.id ?? res.firstMapId });
      }
      setPmsStatus({
        text:
          res.imported > 0
            ? `${res.imported} file(s) imported and saved locally.`
            : 'No supported OpenSoldat files found.',
        isError: res.imported === 0,
      });
    } catch (err) {
      e.target.value = '';
      setPmsStatus({
        text: err instanceof Error ? err.message : 'Could not read file.',
        isError: true,
      });
    }
  };

  const selectedMap = MAPS.find((m) => m.id === config.mapId);
  const currentMode = MODES.find((m) => m.id === config.mode) ?? MODES[0];
  const currentBotDifficulty = config.botDifficulty ?? BOTS_DIFFICULTY;
  const currentMaxGrenades = config.maxGrenades ?? DEFAULT_MAX_GRENADES;
  const currentRespawnSec = config.respawnTimeSec ?? 3;
  const currentMinWaveSec = config.respawnMinWaveSec ?? 2;
  const currentMaxWaveSec = config.respawnMaxWaveSec ?? 4;
  const currentHealthCooldownSec = config.healthCooldownSec ?? 2;
  const currentBonusFrequency = config.bonusFrequency ?? 0;
  const currentInfRedAward = config.infRedAward ?? INF_REDAWARD;
  const currentInfBlueLimitSec = config.infBlueLimitSec ?? 5;
  const currentHtfPointsTimeSec = config.htfPointsTimeSec ?? 5;
  const currentSoundVolume = config.soundVolume ?? 50;
  const currentMinimapAlpha = config.minimapAlpha ?? 90;
  const currentStatusAlpha = config.statusAlpha ?? 78;
  const currentCameraZoom = config.cameraZoom ?? 0;
  const currentForceBgColor1 = config.forceBgColor1 ?? '#0000ff';
  const currentForceBgColor2 = config.forceBgColor2 ?? '#0000ff';
  const currentAdvanceAmount = config.advanceAmount ?? 2;
  const currentMaxParticles = config.maxParticles ?? 557;
  const currentChatLength = config.chatLength ?? 6;
  const currentKillFeedLength = config.killFeedLength ?? 15;
  const loadedBots = getLoadedBots();
  const loadedMapIds = new Set(MAPS.map((m) => m.id));
  const filteredMaps = filterMapsBySearch(MAPS, mapSearch);
  const currentMapRotation = (config.mapRotation ?? []).filter((id) => loadedMapIds.has(id));
  const currentDisabledWeapons = config.disabledWeapons ?? [];
  const currentTeamBotMode = Boolean(teamBotTab && isTeam);
  const currentBotsAlpha = config.botsAlpha ?? 0;
  const currentBotsBravo = config.botsBravo ?? 0;
  const currentBotsCharlie = config.botsCharlie ?? 0;
  const currentBotsDelta = config.botsDelta ?? 0;
  const currentTeamBotTotal =
    config.mode === 'tm'
      ? currentBotsAlpha + currentBotsBravo + currentBotsCharlie + currentBotsDelta
      : currentBotsAlpha + currentBotsBravo;
  const currentTimeMin = Math.round(config.timeLimitSec / 60);
  const currentSkinColor = config.skinColor ?? DEFAULT_SKINCOLOR;
  const currentHairStyle = config.hairStyle ?? 0;
  const currentChainStyle = config.chainStyle ?? 0;

  const mergeSortedNums = (base: number[], extra: number) =>
    Number.isFinite(extra) ? Array.from(new Set([...base, extra])).sort((a, b) => a - b) : base;

  const totalWeaponsCount = PRIMARY_WEAPON_IDS.length + SECONDARY_WEAPON_IDS.length;
  const enabledWeaponsCount =
    totalWeaponsCount -
    currentDisabledWeapons.filter(
      (id) => PRIMARY_WEAPON_IDS.includes(id) || SECONDARY_WEAPON_IDS.includes(id)
    ).length;

  const toggleMapRotation = (mapId: string) => {
    const exists = currentMapRotation.includes(mapId);
    const next = exists
      ? currentMapRotation.filter((id) => id !== mapId)
      : [...currentMapRotation, mapId];
    onChange({ mapRotation: next });
  };

  const toggleWeaponAllowed = (id: WeaponId, category: 'primary' | 'secondary') => {
    const list = category === 'primary' ? PRIMARY_WEAPON_IDS : SECONDARY_WEAPON_IDS;
    const isDisabled = currentDisabledWeapons.includes(id);
    if (!isDisabled) {
      const remaining = list.filter((w) => w !== id && !currentDisabledWeapons.includes(w));
      if (remaining.length === 0) return;
      const nextDisabled = [...currentDisabledWeapons, id];
      const patch: Partial<GameConfig> = { disabledWeapons: nextDisabled };
      if (category === 'primary' && config.primaryWeapon === id) {
        patch.primaryWeapon = remaining[0];
      }
      if (category === 'secondary' && config.secondaryWeapon === id) {
        patch.secondaryWeapon = remaining[0];
      }
      onChange(patch);
    } else {
      onChange({ disabledWeapons: currentDisabledWeapons.filter((w) => w !== id) });
    }
  };

  const navItems: { id: MenuTab; label: string }[] = [
    { id: 'game', label: 'Game' },
    { id: 'player', label: 'Player' },
    { id: 'options', label: 'Options' },
    { id: 'files', label: 'Files' },
  ];

  const renderToggleCell = (
    label: string,
    desc: string,
    enabled: boolean,
    onToggle: () => void,
    activeTone = 'bg-[#2c5c3e] border-[#7ce098] text-white'
  ) => (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={enabled}
      title={desc}
      className={`min-h-[32px] px-2 py-1 border flex items-center justify-between gap-1.5 text-left cursor-pointer transition-colors ${
        enabled
          ? 'bg-[#0f1310] border-white/25'
          : 'bg-[#080808] border-white/12 hover:border-white/25'
      }`}
    >
      <span className="text-[11px] font-semibold text-[#ece8da] truncate">{label}</span>
      <span
        className={`shrink-0 px-1.5 py-0.5 text-[10px] font-bold border leading-none whitespace-nowrap ${
          enabled ? activeTone : 'bg-black border-white/15 text-[#889486]'
        }`}
      >
        {enabled ? 'On' : 'Off'}
      </span>
    </button>
  );

  const selectCls =
    'w-full h-[26px] px-1 bg-black border border-white/15 text-[11px] text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a] cursor-pointer';
  const fieldBoxCls = 'bg-[#080808] border border-white/15 px-1.5 py-1 flex flex-col justify-between gap-0.5';
  const fieldLabelCls = 'block text-[10px] font-semibold text-[#9aa898] leading-tight truncate';

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-black text-[#e8ece8] select-none">
      {/* Compact Black Top Bar */}
      <header className="min-h-[36px] px-2 py-0.5 border-b border-white/15 bg-black flex items-center justify-between gap-2 shrink-0">
        <h1 className="text-base font-bold tracking-[0.06em] text-[#f2eee0] whitespace-nowrap shrink-0 leading-none">
          OPEN<span className="text-[#e07d2a]">SOLDAT</span>
        </h1>
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          className={`min-h-[28px] px-2 bg-[#0a0a0a] border text-[11px] flex items-center gap-1 whitespace-nowrap cursor-pointer ${
            isFullscreen ? 'border-[#f4b876] text-[#ffe8a3]' : 'border-white/20 text-[#d8e0d8]'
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
        </button>
      </header>

      {/* Hidden shared file input */}
      <input
        ref={fileRef}
        type="file"
        accept=".smod,.zip,.pms,.ini,.bot,.poa,.po,.txt,.png,.bmp,.tga,.jpg,.jpeg,.webp,.wav,.ogg,.mp3"
        multiple
        onChange={handlePmsUpload}
        className="hidden"
      />

      {/* Scrollable Dense Middle Zone */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-1.5 bg-black">
        <div className="w-full max-w-[1120px] mx-auto space-y-1.5">
          {pmsStatus && (
            <div
              className={`px-2 py-1 text-[11px] border flex items-center justify-between gap-2 ${
                pmsStatus.isError
                  ? 'bg-[#2a0b0b] border-[#ef4444]/60 text-[#ffc4c4]'
                  : 'bg-[#0d2115] border-[#4ec95b]/50 text-[#c9ffd2]'
              }`}
            >
              <span>{pmsStatus.text}</span>
              <button
                type="button"
                onClick={() => setPmsStatus(null)}
                className="text-[11px] font-bold px-1.5 py-0.5 opacity-85 cursor-pointer"
                aria-label="Close notification"
              >
                Close
              </button>
            </div>
          )}

          {tab === 'game' && (
            <>
              {/* Mode + Type + Team compact multi-column row */}
              <section className="grid grid-cols-1 md:grid-cols-12 gap-1.5">
                <div className={`${isTeam ? 'md:col-span-6' : 'md:col-span-9'} bg-[#060606] border border-white/15 p-1.5 space-y-1`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[11px] font-bold text-[#f2eee0]">Game Mode</h2>
                    <span className="text-[10px] text-[#9aa898] truncate">{currentMode.desc}</span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          const savedLimit = config.modeScoreLimits?.[m.id];
                          const nextFilter = getDefaultMapFilterForMode(m.id);
                          setMapSearch(nextFilter);
                          prevModeRef.current = m.id;
                          const preferredMap = pickPreferredMapForMode(MAPS, m.id, config.mapId);
                          onChange({
                            mode: m.id,
                            playerTeam:
                              m.id !== 'tm' && (config.playerTeam === 3 || config.playerTeam === 4)
                                ? 1
                                : config.playerTeam,
                            scoreLimit: savedLimit !== undefined ? savedLimit : m.defaultScore,
                            ...(preferredMap && preferredMap.id !== config.mapId ? { mapId: preferredMap.id } : {}),
                          });
                        }}
                        className={`min-h-[30px] px-1 text-[11px] font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                          config.mode === m.id
                            ? 'bg-[#b85d19] border-[#f4b876] text-white'
                            : 'bg-[#0c0c0c] border-white/15 text-[#c2cec0] hover:border-white/30'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={`${isTeam ? 'md:col-span-2' : 'md:col-span-3'} bg-[#060606] border border-white/15 p-1.5 space-y-1`}>
                  <div className="text-[11px] font-bold text-[#f2eee0]">Game Type</div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => onChange({ realistic: false })}
                      className={`min-h-[30px] px-1 text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                        !config.realistic
                          ? 'bg-[#466344] border-[#8cc284] text-white'
                          : 'bg-[#0c0c0c] border-white/15 text-[#9aa898] hover:border-white/30'
                      }`}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ realistic: true })}
                      className={`min-h-[30px] px-1 text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                        config.realistic
                          ? 'bg-[#8a3529] border-[#eb8775] text-white'
                          : 'bg-[#0c0c0c] border-white/15 text-[#9aa898] hover:border-white/30'
                      }`}
                    >
                      Realistic
                    </button>
                  </div>
                </div>

                {isTeam && (
                  <div className="md:col-span-4 bg-[#060606] border border-white/15 p-1.5 space-y-1">
                    <div className="text-[11px] font-bold text-[#f2eee0]">Team</div>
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
                            className={`min-h-[30px] text-[11px] font-bold border whitespace-nowrap truncate px-1 cursor-pointer ${
                              activeTeam === t ? activeCls : 'bg-[#0c0c0c] border-white/15 text-[#9aa898] hover:border-white/30'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Map Selection with Minimap Thumbnails */}
              <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <h2 className="text-[11px] font-bold text-[#f2eee0] truncate">
                      Map {selectedMap ? `· ${selectedMap.name}` : ''}
                    </h2>
                    {MAPS.length > 0 && (
                      <span className="text-[10px] text-[#9aa898] tabular-nums whitespace-nowrap">
                        {currentMapRotation.length > 0
                          ? `Rotation: ${currentMapRotation.length}`
                          : 'Rotation: All'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 flex-1 sm:flex-initial justify-end min-w-0">
                    {MAPS.length > 0 && (
                      <input
                        type="text"
                        value={mapSearch}
                        onChange={(e) => setMapSearch(e.target.value)}
                        placeholder="Search maps..."
                        aria-label="Filter maps"
                        className="w-32 sm:w-44 min-w-0 h-[26px] px-1.5 bg-black border border-white/15 text-[11px] text-[#f2eee0] placeholder-[#6c786a] focus:outline-none focus:border-[#f4b876]"
                      />
                    )}
                    {mapSearch !== '' && (
                      <button
                        type="button"
                        onClick={() => setMapSearch('')}
                        aria-label="Clear map filter"
                        className="h-[26px] px-1.5 text-[10px] font-bold text-[#b8c4b6] border border-white/15 bg-[#0c0c0c] whitespace-nowrap cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    {currentMapRotation.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChange({ mapRotation: [] })}
                        className="h-[26px] px-1.5 text-[10px] font-bold text-[#b8c4b6] border border-white/15 bg-[#0c0c0c] whitespace-nowrap cursor-pointer"
                      >
                        Reset Rot.
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="h-[26px] px-2 text-[10px] font-bold text-[#f4c76c] border border-[#f4c76c]/45 bg-[#0c0c0c] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Load Files
                    </button>
                  </div>
                </div>

                {MAPS.length === 0 ? (
                  <div className="border border-dashed border-[#e07d2a]/60 bg-black px-3 py-3 text-center space-y-1.5">
                    <div className="text-xs font-bold text-[#f2eee0]">No maps loaded yet</div>
                    <p className="text-[11px] text-[#9aa898]">
                      Upload an OpenSoldat <span className="text-[#f4c76c]">.smod / .zip</span> package or <span className="text-[#f4c76c]">.pms</span> map files.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('files')}
                      className="soldat-btn-primary min-h-[32px] px-4 text-xs font-bold text-white cursor-pointer"
                    >
                      Open Files Tab
                    </button>
                  </div>
                ) : (
                  <div className="max-h-[246px] [@media(max-height:520px)]:max-h-[160px] overflow-y-auto border border-white/12 bg-black p-1">
                    {filteredMaps.length === 0 ? (
                      <div className="px-2 py-3 text-center text-[11px] text-[#9aa898]">
                        No maps found
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-1">
                        {filteredMaps.map((m) => {
                          const selected = config.mapId === m.id;
                          const inRotation = currentMapRotation.includes(m.id);
                          return (
                            <div
                              key={m.id}
                              className={`relative overflow-hidden border aspect-[240/104] bg-black transition-colors ${
                                selected
                                  ? 'border-[#e07d2a] ring-1 ring-[#e07d2a]'
                                  : 'border-white/15 hover:border-white/40'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onChange({ mapId: m.id })}
                                aria-pressed={selected}
                                className="block w-full h-full relative text-left cursor-pointer"
                              >
                                <MapMinimapPreview map={m} />
                                <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/95 via-black/60 to-transparent pointer-events-none" />
                                <span
                                  className={`absolute inset-x-0 bottom-0 px-1.5 py-0.5 text-[11px] font-bold leading-tight truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                                    selected ? 'text-[#ffe8a3]' : 'text-[#f2eee0]'
                                  }`}
                                >
                                  {m.name}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleMapRotation(m.id);
                                }}
                                aria-pressed={inRotation}
                                aria-label={inRotation ? `Remove ${m.name} from rotation` : `Add ${m.name} to rotation`}
                                title={inRotation ? 'Remove from rotation' : 'Add to rotation'}
                                className={`absolute top-0.5 right-0.5 w-5 h-5 border text-[10px] font-bold flex items-center justify-center cursor-pointer transition-colors ${
                                  inRotation
                                    ? 'bg-[#2c5c3e] border-[#7ce098] text-[#c9ffd2]'
                                    : 'bg-black/80 border-white/25 text-[#9aa898] hover:text-white'
                                }`}
                              >
                                {inRotation ? '✓' : '+'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Match Settings */}
              <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[11px] font-bold text-[#f2eee0]">Match Settings</h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1">
                  {/* Bot Count & Mode */}
                  <div className="col-span-2 bg-[#080808] border border-white/15 px-1.5 py-1 flex flex-col justify-between gap-1">
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-semibold text-[#9aa898]">
                        {currentTeamBotMode ? 'Team Bots' : 'Bot Count'}
                      </span>
                      <span className="font-mono-hud tabular-nums font-bold text-[#f2eee0]">
                        {loadedBots.length === 0
                          ? 0
                          : currentTeamBotMode
                            ? currentTeamBotTotal
                            : config.botCount}
                      </span>
                    </div>

                    {loadedBots.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setTab('files')}
                        className="w-full h-[26px] px-1.5 bg-black border border-white/15 text-[11px] text-[#f4c76c] text-left cursor-pointer truncate"
                      >
                        Load .bot file
                      </button>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {isTeam && (
                          <div className="grid gap-1 grid-cols-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTeamBotTab(false);
                                onChange({
                                  botsAlpha: 0,
                                  botsBravo: 0,
                                  botsCharlie: 0,
                                  botsDelta: 0,
                                });
                              }}
                              className={`h-[24px] text-[10px] font-bold border cursor-pointer truncate px-1 ${
                                !currentTeamBotMode
                                  ? 'bg-[#b85d19] border-[#f4b876] text-white'
                                  : 'bg-black border-white/15 text-[#9aa898]'
                              }`}
                            >
                              Random
                            </button>
                            <button
                              type="button"
                              onClick={() => setTeamBotTab(true)}
                              className={`h-[24px] text-[10px] font-bold border cursor-pointer truncate px-1 ${
                                currentTeamBotMode
                                  ? 'bg-[#466344] border-[#8cc284] text-white'
                                  : 'bg-black border-white/15 text-[#9aa898]'
                              }`}
                            >
                              Team
                            </button>
                          </div>
                        )}

                        {!currentTeamBotMode ? (
                          <input
                            type="range"
                            min={0}
                            max={32}
                            value={config.botCount}
                            onChange={(e) => onChange({ botCount: Number(e.target.value) })}
                            className="w-full accent-[#e07d2a] cursor-pointer h-5"
                          />
                        ) : (
                          <div className="h-[22px] px-1.5 bg-black border border-white/10 flex items-center text-[10px] text-[#c9ffd2] truncate">
                            Adjust team bots below
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>Bot Difficulty</span>
                    <select
                      value={currentBotDifficulty}
                      onChange={(e) => onChange({ botDifficulty: Number(e.target.value) })}
                      className={selectCls}
                    >
                      {BOT_DIFFICULTIES.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                      {!BOT_DIFFICULTIES.some((d) => d.value === currentBotDifficulty) && (
                        <option value={currentBotDifficulty}>Custom ({currentBotDifficulty})</option>
                      )}
                    </select>
                  </label>

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>
                      {config.mode === 'ctf' ? 'Capture Limit' : config.mode === 'htf' || config.mode === 'inf' ? 'Points Limit' : 'Kill Limit'}
                    </span>
                    <select
                      value={config.scoreLimit}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChange({
                          scoreLimit: val,
                          modeScoreLimits: { ...(config.modeScoreLimits ?? {}), [config.mode]: val },
                        });
                      }}
                      className={selectCls}
                    >
                      {Array.from(
                        new Set([
                          0,
                          ...(config.mode === 'ctf' ? [3, 5, 10, 15, 20] : [10, 15, 25, 30, 40, 60, 80, 90, 120]),
                          config.scoreLimit,
                        ])
                      )
                        .sort((a, b) => a - b)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n === 0 ? 'No Limit' : n}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>Time Limit</span>
                    <select
                      value={Number.isFinite(currentTimeMin) && currentTimeMin >= 0 ? currentTimeMin : 10}
                      onChange={(e) => onChange({ timeLimitSec: Number(e.target.value) * 60 })}
                      className={selectCls}
                    >
                      {mergeSortedNums(
                        [0, ...TIME_LIMITS_MIN],
                        Number.isFinite(currentTimeMin) && currentTimeMin >= 0 ? currentTimeMin : 10
                      ).map((min) => (
                        <option key={min} value={min}>
                          {min === 0 ? 'No Limit' : `${min} min`}
                        </option>
                      ))}
                    </select>
                  </label>

                  {isTeam ? (
                    <>
                      <label className={fieldBoxCls}>
                        <span className={fieldLabelCls}>Min Wave Time</span>
                        <select
                          value={currentMinWaveSec}
                          onChange={(e) => onChange({ respawnMinWaveSec: Number(e.target.value) })}
                          className={selectCls}
                        >
                          {mergeSortedNums([0, 1, 2, 3, 4, 5, 6, 8, 10], currentMinWaveSec).map((s) => (
                            <option key={s} value={s}>
                              {s} s
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={fieldBoxCls}>
                        <span className={fieldLabelCls}>Max Wave Time</span>
                        <select
                          value={currentMaxWaveSec}
                          onChange={(e) => onChange({ respawnMaxWaveSec: Number(e.target.value) })}
                          className={selectCls}
                        >
                          {mergeSortedNums([0, 1, 2, 3, 4, 5, 6, 8, 10, 15], currentMaxWaveSec).map((s) => (
                            <option key={s} value={s}>
                              {s} s
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : (
                    <label className={fieldBoxCls}>
                      <span className={fieldLabelCls}>Respawn Time</span>
                      <select
                        value={currentRespawnSec}
                        onChange={(e) => onChange({ respawnTimeSec: Number(e.target.value) })}
                        className={selectCls}
                      >
                        {mergeSortedNums([0, 1, 2, 3, 4, 5, 6, 8, 10], currentRespawnSec).map((s) => (
                          <option key={s} value={s}>
                            {s} s
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>Max Grenades</span>
                    <select
                      value={currentMaxGrenades}
                      onChange={(e) => onChange({ maxGrenades: Number(e.target.value) })}
                      className={selectCls}
                    >
                      {mergeSortedNums([0, 1, 2, 3, 4, 5], currentMaxGrenades).map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>Medikit Cooldown</span>
                    <select
                      value={currentHealthCooldownSec}
                      onChange={(e) => onChange({ healthCooldownSec: Number(e.target.value) })}
                      className={selectCls}
                    >
                      {mergeSortedNums([0, 1, 2, 3, 5, 10], currentHealthCooldownSec).map((s) => (
                        <option key={s} value={s}>
                          {s} s
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={fieldBoxCls}>
                    <span className={fieldLabelCls}>Bonus Frequency</span>
                    <select
                      value={currentBonusFrequency}
                      onChange={(e) => onChange({ bonusFrequency: Number(e.target.value) })}
                      className={selectCls}
                    >
                      {BONUS_FREQUENCIES.map((bf) => (
                        <option key={bf.value} value={bf.value}>
                          {bf.label}
                        </option>
                      ))}
                      {!BONUS_FREQUENCIES.some((bf) => bf.value === currentBonusFrequency) && (
                        <option value={currentBonusFrequency}>{currentBonusFrequency}</option>
                      )}
                    </select>
                  </label>

                  {config.mode === 'inf' && (
                    <>
                      <label className={fieldBoxCls}>
                        <span className={fieldLabelCls}>INF Red Award</span>
                        <select
                          value={currentInfRedAward}
                          onChange={(e) => onChange({ infRedAward: Number(e.target.value) })}
                          className={selectCls}
                        >
                          {mergeSortedNums([10, 20, 30, 40, 50], currentInfRedAward).map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={fieldBoxCls}>
                        <span className={fieldLabelCls}>INF Blue Limit</span>
                        <select
                          value={currentInfBlueLimitSec}
                          onChange={(e) => onChange({ infBlueLimitSec: Number(e.target.value) })}
                          className={selectCls}
                        >
                          {mergeSortedNums([1, 2, 3, 5, 10, 15, 20, 30], currentInfBlueLimitSec).map((s) => (
                            <option key={s} value={s}>
                              {s} s
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}

                  {config.mode === 'htf' && (
                    <label className={fieldBoxCls}>
                      <span className={fieldLabelCls}>HTF Points Time</span>
                      <select
                        value={currentHtfPointsTimeSec}
                        onChange={(e) => onChange({ htfPointsTimeSec: Number(e.target.value) })}
                        className={selectCls}
                      >
                        {mergeSortedNums([1, 2, 3, 5, 10, 15, 20, 30], currentHtfPointsTimeSec).map((s) => (
                          <option key={s} value={s}>
                            {s} s
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {currentTeamBotMode && loadedBots.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-white/10">
                    <div className="text-[11px] font-semibold text-[#b8c4b6]">Bots by Team</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {(
                        [
                          { key: 'botsAlpha' as const, label: 'Alpha', value: currentBotsAlpha, tone: 'border-[#ff8686]/60 text-[#ffb8b8]' },
                          { key: 'botsBravo' as const, label: 'Bravo', value: currentBotsBravo, tone: 'border-[#7fb2ff]/60 text-[#bad5ff]' },
                          ...(config.mode === 'tm'
                            ? [
                                { key: 'botsCharlie' as const, label: 'Charlie', value: currentBotsCharlie, tone: 'border-[#f4f470]/60 text-[#ffffb8]' },
                                { key: 'botsDelta' as const, label: 'Delta', value: currentBotsDelta, tone: 'border-[#74ff74]/60 text-[#b8ffb8]' },
                              ]
                            : []),
                        ]
                      ).map((tb) => (
                        <div key={tb.key} className={`bg-black border ${tb.tone} p-1 flex items-center justify-between gap-1`}>
                          <button
                            type="button"
                            onClick={() => onChange({ [tb.key]: Math.max(0, tb.value - 1) })}
                            aria-label={`Decrease ${tb.label} bots`}
                            className="w-7 h-7 bg-[#121212] border border-white/15 text-sm font-bold text-white cursor-pointer"
                          >
                            -
                          </button>
                          <div className="text-center min-w-0">
                            <div className="text-[9px] font-bold uppercase truncate leading-none">{tb.label}</div>
                            <div className="font-mono-hud tabular-nums text-xs font-bold text-white">{tb.value}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onChange({ [tb.key]: Math.min(32, tb.value + 1) })}
                            aria-label={`Increase ${tb.label} bots`}
                            className="w-7 h-7 bg-[#121212] border border-white/15 text-sm font-bold text-white cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentBonusFrequency > 0 && (
                  <div className="space-y-1 pt-1 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-[#b8c4b6]">Bonus Types</span>
                      {config.realistic || config.survival ? (
                        <span className="text-[10px] text-[#f4b876]">
                          Disabled in {config.realistic ? 'Realistic' : 'Survival'} mode
                        </span>
                      ) : !config.bonusBerserker &&
                        !config.bonusPredator &&
                        !config.bonusFlamegod &&
                        !config.bonusVest &&
                        !config.bonusCluster ? (
                        <span className="text-[10px] text-[#f4b876]">
                          Enable at least one bonus type
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                      {(
                        [
                          { key: 'bonusBerserker' as const, label: 'Berserker', active: Boolean(config.bonusBerserker) },
                          { key: 'bonusPredator' as const, label: 'Predator', active: Boolean(config.bonusPredator) },
                          { key: 'bonusFlamegod' as const, label: 'Flame God', active: Boolean(config.bonusFlamegod) },
                          { key: 'bonusVest' as const, label: 'Vest', active: Boolean(config.bonusVest) },
                          { key: 'bonusCluster' as const, label: 'Cluster', active: Boolean(config.bonusCluster) },
                        ]
                      ).map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => onChange({ [b.key]: !b.active })}
                          aria-pressed={b.active}
                          className={`min-h-[28px] px-1.5 text-[11px] font-bold border whitespace-nowrap truncate cursor-pointer ${
                            b.active
                              ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                              : 'bg-[#0a0a0a] border-white/15 text-[#8a9888]'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Modifiers (Multi-column Compact Grid) */}
              <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                <h2 className="text-[11px] font-bold text-[#f2eee0]">Rules</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1">
                  {renderToggleCell(
                    'Survival',
                    'Dead players wait until the round ends',
                    config.survival,
                    () => onChange({ survival: !config.survival }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {config.survival &&
                    renderToggleCell(
                      'Clear Weapons',
                      'Clear weapons in between survivalmode rounds',
                      Boolean(config.survivalClearWeapons),
                      () => onChange({ survivalClearWeapons: !config.survivalClearWeapons }),
                      'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                    )}
                  {renderToggleCell(
                    'Advance Mode',
                    'Unlock primary weapons on kills and lose them on deaths',
                    Boolean(config.advanceMode),
                    () => onChange({ advanceMode: !config.advanceMode }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {config.advanceMode && (
                    <label className="min-h-[32px] px-2 py-1 bg-[#080808] border border-white/15 flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-[#ece8da] truncate">Advance Kills</span>
                      <select
                        value={currentAdvanceAmount}
                        onChange={(e) => onChange({ advanceAmount: Number(e.target.value) })}
                        className="h-[22px] px-1.5 bg-black border border-white/20 text-[11px] font-bold text-[#ffe8a3] cursor-pointer shrink-0 tabular-nums"
                        aria-label="Advance Kills"
                      >
                        {mergeSortedNums([1, 2, 3, 4, 5], currentAdvanceAmount).map((n) => (
                          <option key={n} value={n} className="bg-black text-[#f2eee0]">
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {renderToggleCell(
                    'Friendly Fire',
                    'Teammates can damage each other',
                    config.friendlyFire,
                    () => onChange({ friendlyFire: !config.friendlyFire }),
                    'bg-[#7d2626] border-[#ff7c7c] text-[#ffd4d4]'
                  )}
                  {renderToggleCell(
                    'Stationary Guns',
                    'Enable mounted M2 machine guns on maps',
                    config.stationaryGunsEnabled,
                    () => onChange({ stationaryGunsEnabled: !config.stationaryGunsEnabled }),
                    'bg-[#5c4a24] border-[#e0c665] text-[#fff0b3]'
                  )}
                  {renderToggleCell(
                    'Bullet Time',
                    'Brief slow motion on kills when all players are on screen',
                    Boolean(config.bulletTime),
                    () => onChange({ bulletTime: !config.bulletTime }),
                    'bg-[#466344] border-[#8cc284] text-white'
                  )}
                  {renderToggleCell(
                    'Bots Chat',
                    'Show in-game chat messages from bots',
                    config.botsChat !== false,
                    () => onChange({ botsChat: config.botsChat === false })
                  )}
                  {renderToggleCell(
                    'Weapons Collide',
                    'Dropped weapons react to bullets and explosions',
                    Boolean(config.gunsCollide),
                    () => onChange({ gunsCollide: !config.gunsCollide })
                  )}
                  {renderToggleCell(
                    'Team Colors',
                    'Overwrites shirt color in team games',
                    config.teamColors !== false,
                    () => onChange({ teamColors: config.teamColors === false })
                  )}
                  {renderToggleCell(
                    'Kits Collide',
                    'Medikits and grenade kits react to bullets',
                    Boolean(config.kitsCollide),
                    () => onChange({ kitsCollide: !config.kitsCollide })
                  )}
                  {renderToggleCell(
                    'Balance Teams',
                    'Enables team balancing when switching teams',
                    Boolean(config.balanceTeams),
                    () => onChange({ balanceTeams: !config.balanceTeams })
                  )}
                  {config.balanceTeams &&
                    renderToggleCell(
                      'Bot Balance',
                      'Count bots in team balance checks',
                      Boolean(config.botBalance),
                      () => onChange({ botBalance: !config.botBalance })
                    )}
                  {renderToggleCell(
                    'Allow Sniper Line',
                    'Enables/disables the Sniper Line rule on server',
                    Boolean(config.sniperLine),
                    () => onChange({ sniperLine: !config.sniperLine }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {renderToggleCell(
                    config.spectatorMode &&
                      config.botCount === 0 &&
                      currentTeamBotTotal === 0
                      ? 'Spectator Mode (No Bots)'
                      : 'Spectator Mode',
                    'Watch matches with player picker, Auto action camera, and drag panning',
                    Boolean(config.spectatorMode),
                    () => onChange({ spectatorMode: !config.spectatorMode }),
                    'bg-[#265eb3] border-[#7fb2ff] text-white'
                  )}
                  {renderToggleCell(
                    config.radioEnabled !== false &&
                      config.mode !== 'ctf' &&
                      config.mode !== 'inf' &&
                      config.mode !== 'htf'
                      ? 'Radio Chat (CTF/INF/HTF)'
                      : 'Radio Chat',
                    'Enables/disables radio chat menu (V key / mobile button) in CTF, INF, HTF',
                    config.radioEnabled !== false,
                    () => onChange({ radioEnabled: config.radioEnabled === false })
                  )}
                </div>
              </section>

              {/* Allowed Weapons */}
              <section className="space-y-1">
                <button
                  type="button"
                  onClick={() => setWeaponsExpanded((v) => !v)}
                  aria-expanded={weaponsExpanded}
                  className="w-full min-h-[32px] px-2 py-1 bg-[#060606] border border-white/15 flex items-center justify-between gap-2 text-left cursor-pointer hover:border-white/30"
                >
                  <span className="text-[11px] font-bold text-[#f2eee0]">Allowed Weapons</span>
                  <span className="text-[11px] font-mono-hud tabular-nums text-[#ffe8a3] whitespace-nowrap">
                    {enabledWeaponsCount}/{totalWeaponsCount} {weaponsExpanded ? '▲' : '▼'}
                  </span>
                </button>
                {weaponsExpanded && (
                  <div className="bg-[#060606] border border-white/15 p-1.5 space-y-1.5">
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold text-[#9aa898]">Primary</div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                        {PRIMARY_WEAPON_IDS.map((id) => {
                          const enabled = !currentDisabledWeapons.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleWeaponAllowed(id, 'primary')}
                              aria-pressed={enabled}
                              className={`min-h-[28px] px-1.5 text-[11px] font-bold border text-left truncate cursor-pointer ${
                                enabled
                                  ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                                  : 'bg-[#0a0a0a] border-white/15 text-[#7f8e7d] line-through'
                              }`}
                            >
                              {getWeaponDef(id, config.realistic).name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-1 pt-1 border-t border-white/10">
                      <div className="text-[10px] font-bold text-[#9aa898]">Secondary</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                        {SECONDARY_WEAPON_IDS.map((id) => {
                          const enabled = !currentDisabledWeapons.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleWeaponAllowed(id, 'secondary')}
                              aria-pressed={enabled}
                              className={`min-h-[28px] px-1.5 text-[11px] font-bold border text-left truncate cursor-pointer ${
                                enabled
                                  ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                                  : 'bg-[#0a0a0a] border-white/15 text-[#7f8e7d] line-through'
                              }`}
                            >
                              {getWeaponDef(id, config.realistic).name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'player' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-1.5">
              {/* Left Column: Preview + Name + Default Weapons */}
              <div className="md:col-span-4 space-y-1.5">
                <section className="bg-[#060606] border border-white/15 p-1.5 flex items-center gap-2">
                  <PlayerPreview
                    shirtColor={config.shirtColor}
                    pantsColor={config.pantsColor}
                    skinColor={currentSkinColor}
                    hairColor={config.hairColor}
                    jetColor={config.jetColor}
                    hairStyle={currentHairStyle}
                    chainStyle={currentChainStyle}
                    headStyle={config.headStyle}
                    primaryWeapon={config.primaryWeapon}
                    secondaryWeapon={config.secondaryWeapon}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <label className="block text-[11px] font-bold text-[#f2eee0]" htmlFor="player-name-input">
                      Player Name
                    </label>
                    <input
                      id="player-name-input"
                      type="text"
                      maxLength={24}
                      value={config.playerName}
                      onChange={(e) => onChange({ playerName: e.target.value })}
                      className="w-full h-[32px] px-2 bg-black border border-white/20 text-xs text-[#f4f6f0] focus:outline-none focus:border-[#e07d2a]"
                      placeholder="Major"
                    />
                  </div>
                </section>

                <section className="bg-[#060606] border border-white/15 p-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#f2eee0]">Default Weapons</div>
                    <div className="text-[11px] text-[#9aa898] truncate">
                      {getWeaponDef(config.primaryWeapon, config.realistic).name} · {getWeaponDef(config.secondaryWeapon, config.realistic).name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenWeapons}
                    className="min-h-[30px] px-2.5 bg-[#0c0c0c] border border-[#e07d2a]/80 text-[11px] font-bold text-[#ffe8a3] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Select Weapons
                  </button>
                </section>
              </div>

              {/* Right Column: Colors + Head + Hair + Chain */}
              <div className="md:col-span-8 space-y-1.5">
                <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[11px] font-bold text-[#f2eee0]">Character Colors</h2>
                    {isTeam && config.teamColors !== false && (
                      <span className="text-[10px] text-[#9aa898] truncate">
                        Shirt overridden by Team Colors
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                    {[
                      { label: 'Shirt', value: config.shirtColor, key: 'shirtColor' as const },
                      { label: 'Pants', value: config.pantsColor, key: 'pantsColor' as const },
                      { label: 'Hair', value: config.hairColor, key: 'hairColor' as const },
                      { label: 'Skin', value: currentSkinColor, key: 'skinColor' as const },
                      { label: 'Jet', value: config.jetColor, key: 'jetColor' as const },
                    ].map((c) => (
                      <label
                        key={c.key}
                        title={
                          c.key === 'shirtColor' && isTeam && config.teamColors !== false
                            ? 'Overridden by Team Colors in team games'
                            : undefined
                        }
                        className="min-h-[32px] px-2 py-0.5 bg-[#0c0c0c] border border-white/15 flex items-center justify-between gap-1.5 text-[11px] text-[#e0e8de] cursor-pointer"
                      >
                        <span className="truncate">{c.label}</span>
                        <input
                          type="color"
                          value={c.value}
                          onChange={(e) => onChange({ [c.key]: e.target.value })}
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </section>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                    <h2 className="text-[11px] font-bold text-[#f2eee0]">Headgear</h2>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'helmet', label: 'Helmet' },
                          { id: 'hat', label: 'Hat' },
                          { id: 'none', label: 'None' },
                        ] as const
                      ).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => onChange({ headStyle: h.id })}
                          className={`min-h-[30px] text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                            config.headStyle === h.id
                              ? 'bg-[#466344] border-[#8cc284] text-white'
                              : 'bg-[#0c0c0c] border-white/15 text-[#9aa898]'
                          }`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                    <h2 className="text-[11px] font-bold text-[#f2eee0]">Chain / Dogtag</h2>
                    <div className="grid grid-cols-3 gap-1">
                      {CHAIN_STYLES.map((cs) => (
                        <button
                          key={cs.value}
                          type="button"
                          onClick={() => onChange({ chainStyle: cs.value })}
                          className={`min-h-[30px] text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                            currentChainStyle === cs.value
                              ? 'bg-[#5c4a24] border-[#e0c665] text-[#fff0b3]'
                              : 'bg-[#0c0c0c] border-white/15 text-[#9aa898]'
                          }`}
                        >
                          {cs.label}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>

                <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                  <h2 className="text-[11px] font-bold text-[#f2eee0]">Hair Style</h2>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {HAIR_STYLES.map((hs) => (
                      <button
                        key={hs.value}
                        type="button"
                        onClick={() => onChange({ hairStyle: hs.value })}
                        className={`min-h-[30px] text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                          currentHairStyle === hs.value
                            ? 'bg-[#b85d19] border-[#f4b876] text-white'
                            : 'bg-[#0c0c0c] border-white/15 text-[#9aa898]'
                        }`}
                      >
                        {hs.label}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {tab === 'options' && (
            <div className="space-y-1.5">
              <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                <h2 className="text-[11px] font-bold text-[#f2eee0]">Audio</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#ece8da] font-semibold">Sound Volume</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentSoundVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={currentSoundVolume}
                      onChange={(e) => onChange({ soundVolume: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>
                  {renderToggleCell(
                    'Explosion Effect',
                    'Ear ringing and muffled audio near explosions',
                    Boolean(config.explosionEffect),
                    () => onChange({ explosionEffect: !config.explosionEffect })
                  )}
                  {renderToggleCell(
                    'Distant Battle',
                    'Play ambient gunfire and explosion sounds from afar',
                    Boolean(config.distantBattle),
                    () => onChange({ distantBattle: !config.distantBattle })
                  )}
                </div>
              </section>

              <section className="bg-[#060606] border border-white/15 p-1.5 space-y-1">
                <h2 className="text-[11px] font-bold text-[#f2eee0]">Display & HUD</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1">
                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">
                        {config.renderUi === false
                          ? 'Minimap Alpha (UI Off)'
                          : currentMinimapAlpha === 0
                            ? 'Minimap Alpha (Hidden)'
                            : 'Minimap Alpha'}
                      </span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentMinimapAlpha}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentMinimapAlpha}
                      onChange={(e) => onChange({ minimapAlpha: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">Minimap X</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3] flex items-center gap-1 shrink-0">
                        {config.minimapPosX !== undefined ? config.minimapPosX : 'Auto'}
                        {config.minimapPosX !== undefined && (
                          <button
                            type="button"
                            onClick={() => onChange({ minimapPosX: undefined })}
                            title="Reset minimap X"
                            className="text-[9px] text-[#9aa898] hover:text-white cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={640}
                      step={5}
                      value={config.minimapPosX ?? 285}
                      onChange={(e) => onChange({ minimapPosX: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">Minimap Y</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3] flex items-center gap-1 shrink-0">
                        {config.minimapPosY !== undefined ? config.minimapPosY : 'Auto'}
                        {config.minimapPosY !== undefined && (
                          <button
                            type="button"
                            onClick={() => onChange({ minimapPosY: undefined })}
                            title="Reset minimap Y"
                            className="text-[9px] text-[#9aa898] hover:text-white cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={480}
                      step={5}
                      value={config.minimapPosY ?? 5}
                      onChange={(e) => onChange({ minimapPosY: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">Camera Zoom</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3] shrink-0">
                        {currentCameraZoom === 0 ? 'Normal' : -currentCameraZoom > 0 ? `+${Math.round(-currentCameraZoom * 100)}%` : `${Math.round(-currentCameraZoom * 100)}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-0.25}
                      max={0.2}
                      step={0.05}
                      value={-currentCameraZoom}
                      onChange={(e) => onChange({ cameraZoom: Number((-Number(e.target.value)).toFixed(2)) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">Max Particles</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentMaxParticles}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={557}
                      step={1}
                      value={currentMaxParticles}
                      onChange={(e) => onChange({ maxParticles: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                    <div className="flex items-center justify-between text-[11px] gap-1">
                      <span className="text-[#ece8da] font-semibold truncate">HUD Alpha</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentStatusAlpha}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentStatusAlpha}
                      onChange={(e) => onChange({ statusAlpha: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-5"
                    />
                  </div>

                  {renderToggleCell(
                    'Kill Console',
                    'Show kill feed in the top right',
                    config.showKillFeed !== false,
                    () => onChange({ showKillFeed: config.showKillFeed === false })
                  )}

                  {config.showKillFeed !== false && (
                    <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                      <div className="flex items-center justify-between text-[11px] gap-1">
                        <span className="text-[#ece8da] font-semibold truncate">Kill Feed Lines</span>
                        <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentKillFeedLength}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={currentKillFeedLength}
                        onChange={(e) => onChange({ killFeedLength: Number(e.target.value) })}
                        className="w-full accent-[#e07d2a] cursor-pointer h-5"
                      />
                    </div>
                  )}

                  {renderToggleCell(
                    'Chat Console',
                    'Show system and bot messages in the top left',
                    config.showChat !== false,
                    () => onChange({ showChat: config.showChat === false })
                  )}

                  {config.showChat !== false && (
                    <div className="bg-[#080808] border border-white/15 px-2 py-1 flex flex-col justify-between gap-0.5">
                      <div className="flex items-center justify-between text-[11px] gap-1">
                        <span className="text-[#ece8da] font-semibold truncate">Chat Lines</span>
                        <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentChatLength}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={currentChatLength}
                        onChange={(e) => onChange({ chatLength: Number(e.target.value) })}
                        className="w-full accent-[#e07d2a] cursor-pointer h-5"
                      />
                    </div>
                  )}

                  {renderToggleCell(
                    'Player Indicator',
                    'Show directional arrows for flags and teammates',
                    config.showPlayerIndicator !== false,
                    () => onChange({ showPlayerIndicator: config.showPlayerIndicator === false })
                  )}
                  {renderToggleCell(
                    'Minimap Locations',
                    'Enables/disables drawing player and object location indicators on minimap',
                    config.minimapLocations !== false,
                    () => onChange({ minimapLocations: config.minimapLocations === false })
                  )}
                  {renderToggleCell(
                    'Bonus Colors',
                    'Show bonus screen color overlay',
                    config.bonusColors !== false,
                    () => onChange({ bonusColors: config.bonusColors === false })
                  )}
                  {renderToggleCell(
                    'Background Scenery',
                    'Render background map scenery',
                    config.renderBackground !== false,
                    () => onChange({ renderBackground: config.renderBackground === false })
                  )}
                  {renderToggleCell(
                    'Animations',
                    'Animate multi-frame map scenery props (r_animations)',
                    config.animations !== false,
                    () => onChange({ animations: config.animations === false })
                  )}
                  {renderToggleCell(
                    'Weather Effects',
                    'Show rain, snow, and sandstorm effects',
                    config.weatherEffects !== false,
                    () => onChange({ weatherEffects: config.weatherEffects === false })
                  )}
                  {renderToggleCell(
                    'Smooth Edges',
                    'Smooth map polygon edges with edge textures',
                    Boolean(config.smoothEdges),
                    () => onChange({ smoothEdges: !config.smoothEdges })
                  )}
                  {renderToggleCell(
                    'Render UI',
                    'Show canvas HUD overlays, minimap, and crosshair',
                    config.renderUi !== false,
                    () => onChange({ renderUi: config.renderUi === false })
                  )}
                  <label className="min-h-[32px] px-2 py-1 bg-[#080808] border border-white/15 flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-semibold text-[#ece8da] truncate">Texture Filter</span>
                    <select
                      value={config.textureFilter ?? 2}
                      onChange={(e) => onChange({ textureFilter: Number(e.target.value) as 1 | 2 })}
                      className="h-[22px] px-1.5 bg-black border border-white/20 text-[11px] font-bold text-[#ffe8a3] cursor-pointer shrink-0"
                      aria-label="Texture Filter"
                    >
                      <option value={1} className="bg-black text-[#f2eee0]">Nearest</option>
                      <option value={2} className="bg-black text-[#f2eee0]">Linear</option>
                    </select>
                  </label>
                  {renderToggleCell(
                    (config.uiSniperLine !== undefined ? config.uiSniperLine : config.sniperLine) && !config.sniperLine
                      ? 'Show Sniper Line (Rule Off)'
                      : 'Show Sniper Line',
                    'Draws a line between the player and the cursor (requires Allow Sniper Line in Game → Rules)',
                    config.uiSniperLine !== undefined ? Boolean(config.uiSniperLine) : Boolean(config.sniperLine),
                    () =>
                      onChange({
                        uiSniperLine: !(config.uiSniperLine !== undefined ? config.uiSniperLine : config.sniperLine),
                      }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {renderToggleCell(
                    'Screen Shake',
                    'Enable screen shake from enemy fire',
                    Boolean(config.screenShake),
                    () => onChange({ screenShake: !config.screenShake }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {renderToggleCell(
                    'Force Background',
                    'Use a custom color gradient instead of map sky',
                    Boolean(config.forceBg),
                    () => onChange({ forceBg: !config.forceBg }),
                    'bg-[#466344] border-[#8cc284] text-white'
                  )}

                  {config.forceBg && (
                    <div className="bg-[#080808] border border-white/15 px-2 py-1 grid grid-cols-2 gap-1.5 items-center">
                      <label className="flex items-center justify-between gap-1 text-[11px] text-[#e0e8de] cursor-pointer">
                        <span>Top</span>
                        <input
                          type="color"
                          value={currentForceBgColor1}
                          onChange={(e) => onChange({ forceBgColor1: e.target.value })}
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1 text-[11px] text-[#e0e8de] cursor-pointer">
                        <span>Bottom</span>
                        <input
                          type="color"
                          value={currentForceBgColor2}
                          onChange={(e) => onChange({ forceBgColor2: e.target.value })}
                          className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {tab === 'files' && (
            <GameFilesPanel
              mode={config.mode}
              selectedMapId={config.mapId}
              onSelectMap={(mapId) => onChange({ mapId })}
            />
          )}
        </div>
      </main>

      {/* Compact Black Bottom Bar: Start CTA + 4-tab Nav */}
      <footer className="border-t border-white/15 bg-black shrink-0 pb-[env(safe-area-inset-bottom)]">
        <div className="flex flex-col [@media(min-width:640px)]:flex-row-reverse [@media(max-height:520px)]:flex-row-reverse [@media(min-width:640px)]:items-stretch [@media(max-height:520px)]:items-stretch">
          <div className="p-1.5 [@media(min-width:640px)]:w-[200px] [@media(max-height:520px)]:w-[180px] shrink-0 flex items-center">
            {MAPS.length === 0 ? (
              <button
                type="button"
                onClick={() => setTab('files')}
                className="soldat-btn-primary w-full min-h-[38px] px-3 text-xs font-bold tracking-[0.04em] text-white whitespace-nowrap cursor-pointer"
              >
                Load Files
              </button>
            ) : (
              <button
                type="button"
                onClick={onStart}
                className="soldat-btn-primary w-full min-h-[38px] px-3 text-xs font-bold tracking-[0.06em] text-white whitespace-nowrap cursor-pointer"
              >
                Start Game
              </button>
            )}
          </div>

          <nav
            aria-label="Main menu"
            className="grid grid-cols-4 border-t border-white/10 [@media(min-width:640px)]:border-t-0 [@media(max-height:520px)]:border-t-0 flex-1"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[42px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#e07d2a]/18 text-[#ffe8a3] border-t-2 [@media(min-width:640px)]:border-t-0 [@media(max-height:520px)]:border-t-0 [@media(min-width:640px)]:border-b-2 [@media(max-height:520px)]:border-b-2 border-[#e07d2a]'
                      : 'text-[#9aa898] border-t-2 [@media(min-width:640px)]:border-t-0 [@media(max-height:520px)]:border-t-0 [@media(min-width:640px)]:border-b-2 [@media(max-height:520px)]:border-b-2 border-transparent hover:text-[#e8ece8]'
                  }`}
                >
                  <TabIcon id={item.id} active={active} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </footer>
    </div>
  );
};
