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
import { GameFilesModal } from './GameFilesModal';
import { PlayerPreview } from './PlayerPreview';

interface MainMenuProps {
  config: GameConfig;
  onChange: (partial: Partial<GameConfig>) => void;
  onStart: () => void;
  onOpenWeapons: () => void;
}

type MenuTab = 'game' | 'player' | 'options' | 'files';

const MODES: { id: GameMode; label: string; desc: string; defaultScore: number }[] = [
  { id: 'dm', label: 'DM', desc: 'Ölüm Maçı', defaultScore: 30 },
  { id: 'pm', label: 'PM', desc: 'Nokta Maçı', defaultScore: 30 },
  { id: 'tm', label: 'TM', desc: 'Takım Maçı', defaultScore: 60 },
  { id: 'ctf', label: 'CTF', desc: 'Bayrak Kapmaca', defaultScore: 10 },
  { id: 'rambo', label: 'RAMBO', desc: 'Rambo Maçı', defaultScore: 30 },
  { id: 'inf', label: 'INF', desc: 'Sızma', defaultScore: 90 },
  { id: 'htf', label: 'HTF', desc: 'Bayrak Tutma', defaultScore: 80 },
];

const BOT_DIFFICULTIES: { value: number; label: string }[] = [
  { value: 300, label: 'Çok Kolay' },
  { value: 200, label: 'Kolay' },
  { value: 100, label: 'Normal' },
  { value: 50, label: 'Zor' },
  { value: 10, label: 'İmkansız' },
];

const TIME_LIMITS_MIN = [3, 5, 10, 15, 20, 30];

const HAIR_STYLES: { value: number; label: string }[] = [
  { value: 0, label: 'Yok' },
  { value: 4, label: 'Normal' },
  { value: 1, label: 'Rasta' },
  { value: 2, label: 'Punk' },
  { value: 3, label: 'Mr. T' },
];

const CHAIN_STYLES: { value: number; label: string }[] = [
  { value: 0, label: 'Yok' },
  { value: 1, label: 'Gümüş' },
  { value: 2, label: 'Altın' },
];

const BONUS_FREQUENCIES: { value: number; label: string }[] = [
  { value: 0, label: 'Kapalı' },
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
      <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="6 4 20 12 6 20 6 4" fill={active ? '#e07d2a' : 'none'} />
      </svg>
    );
  }
  if (id === 'player') {
    return (
      <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
      </svg>
    );
  }
  if (id === 'options') {
    return (
      <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="4" y1="6" x2="20" y2="6" />
        <circle cx="9" cy="6" r="2" fill="#121614" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <circle cx="15" cy="12" r="2" fill="#121614" />
        <line x1="4" y1="18" x2="20" y2="18" />
        <circle cx="11" cy="18" r="2" fill="#121614" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
  const [filesOpen, setFilesOpen] = useState(false);
  const [weaponsExpanded, setWeaponsExpanded] = useState(false);
  const [botListMode, setBotListMode] = useState<boolean>(() => {
    if (!config.selectedBots || config.selectedBots.length === 0) return false;
    const loadedNames = new Set(getLoadedBots().map((b) => b.name));
    return config.selectedBots.some((name) => loadedNames.has(name));
  });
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
    if (config.teamBotMode || !config.selectedBots || config.selectedBots.length === 0) return;
    const loadedNames = new Set(getLoadedBots().map((b) => b.name));
    if (config.selectedBots.some((name) => loadedNames.has(name))) {
      setBotListMode(true);
    }
  }, [assetSummary, config.selectedBots, config.teamBotMode]);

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
            ? `${res.imported} dosya yüklendi ve yerel olarak kaydedildi.`
            : 'Desteklenen OpenSoldat dosyası bulunamadı.',
        isError: res.imported === 0,
      });
    } catch (err) {
      e.target.value = '';
      setPmsStatus({
        text: err instanceof Error ? err.message : 'Dosya okunamadı.',
        isError: true,
      });
    }
  };

  const selectedMap = MAPS.find((m) => m.id === config.mapId);
  const currentMode = MODES.find((m) => m.id === config.mode) ?? MODES[0];
  const currentBotDifficulty = config.botDifficulty ?? BOTS_DIFFICULTY;
  const currentMaxGrenades = config.maxGrenades ?? DEFAULT_MAX_GRENADES;
  const currentRespawnSec = config.respawnTimeSec ?? 3;
  const currentWaveRespawnSec = config.waveRespawnTimeSec ?? 4;
  const currentHealthCooldownSec = config.healthCooldownSec ?? 2;
  const currentBonusFrequency = config.bonusFrequency ?? (config.bonusesEnabled ? 3 : 0);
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
  const loadedBotNames = new Set(loadedBots.map((b) => b.name));
  const rawSelectedBots = config.selectedBots ?? [];
  const currentSelectedBots = rawSelectedBots.filter((n) => loadedBotNames.has(n));
  const loadedMapIds = new Set(MAPS.map((m) => m.id));
  const filteredMaps = filterMapsBySearch(MAPS, mapSearch);
  const currentMapRotation = (config.mapRotation ?? []).filter((id) => loadedMapIds.has(id));
  const currentDisabledWeapons = config.disabledWeapons ?? [];
  const currentTeamBotMode = Boolean(config.teamBotMode && isTeam && !botListMode);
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

  const toggleSelectedBot = (name: string) => {
    const exists = currentSelectedBots.includes(name);
    const next = exists
      ? currentSelectedBots.filter((n) => n !== name)
      : [...currentSelectedBots, name];
    onChange({ selectedBots: next, botCount: next.length });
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
    { id: 'game', label: 'Oyun' },
    { id: 'player', label: 'Oyuncu' },
    { id: 'options', label: 'Ayarlar' },
    { id: 'files', label: 'Dosyalar' },
  ];

  const renderToggleRow = (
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
      className="w-full min-h-[48px] px-3 py-2 flex items-center justify-between gap-3 border-b border-white/10 text-left cursor-pointer active:bg-white/5 transition-colors"
    >
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[#f2eee0] truncate">{label}</span>
        <span className="block text-[11px] text-[#9aa898] truncate">{desc}</span>
      </span>
      <span
        className={`shrink-0 px-3 py-1.5 text-[11px] font-bold border whitespace-nowrap ${
          enabled ? activeTone : 'bg-black/45 border-white/20 text-[#9aa898]'
        }`}
      >
        {enabled ? 'Açık' : 'Kapalı'}
      </span>
    </button>
  );

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#0e1210]/82 backdrop-blur-[2px] text-[#e8ece8] select-none">
      {/* Compact Mobile Top Bar */}
      <header className="min-h-[48px] [@media(max-height:520px)]:min-h-[42px] px-3 py-1 border-b border-white/15 bg-black/55 flex items-center justify-between gap-2 shrink-0">
        <h1 className="text-lg font-bold tracking-[0.06em] text-[#f2eee0] whitespace-nowrap shrink-0 leading-none">
          OPEN<span className="text-[#e07d2a]">SOLDAT</span>
        </h1>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            className={`min-h-[40px] [@media(max-height:520px)]:min-h-[34px] px-2.5 bg-black/50 border text-[11px] flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              isFullscreen ? 'border-[#f4b876] text-[#ffe8a3]' : 'border-white/25 text-[#d8e0d8]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 shrink-0"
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
        </div>
      </header>

      {/* Hidden shared file input */}
      <input
        ref={fileRef}
        type="file"
        accept=".pms,.smod,.zip"
        multiple
        onChange={handlePmsUpload}
        className="hidden"
      />

      {/* Scrollable Middle Zone */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 [@media(max-height:520px)]:py-2">
        <div className="w-full max-w-[760px] mx-auto space-y-4 [@media(max-height:520px)]:space-y-2.5">
          {pmsStatus && (
            <div
              className={`px-3 py-2 text-xs border flex items-center justify-between gap-2 ${
                pmsStatus.isError
                  ? 'bg-[#4d1818]/80 border-[#ef4444]/60 text-[#ffc4c4]'
                  : 'bg-[#1a3b28]/80 border-[#4ec95b]/50 text-[#c9ffd2]'
              }`}
            >
              <span>{pmsStatus.text}</span>
              <button
                type="button"
                onClick={() => setPmsStatus(null)}
                className="text-[11px] font-bold px-2 py-1 opacity-80 cursor-pointer"
                aria-label="Bildirimi kapat"
              >
                Kapat
              </button>
            </div>
          )}

          {tab === 'game' && (
            <>
              {/* Game Mode */}
              <section className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-[13px] font-bold text-[#f2eee0]">Oyun Modu</h2>
                  <span className="text-xs text-[#9aa898]">{currentMode.desc}</span>
                </div>
                <div className="grid grid-cols-4 [@media(min-width:560px)]:grid-cols-7 gap-1.5">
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
                      className={`min-h-[44px] [@media(max-height:520px)]:min-h-[38px] text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                        config.mode === m.id
                          ? 'bg-[#b85d19] border-[#f4b876] text-white'
                          : 'bg-black/45 border-white/15 text-[#c2cec0]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Mode Type & Team */}
              <section className="grid grid-cols-1 [@media(min-width:560px)]:grid-cols-2 gap-3 pt-1 border-t border-white/10">
                <div className="space-y-1.5">
                  <div className="text-[13px] font-bold text-[#f2eee0]">Oyun Tipi</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChange({ realistic: false })}
                      className={`min-h-[44px] [@media(max-height:520px)]:min-h-[38px] text-xs font-bold border whitespace-nowrap cursor-pointer ${
                        !config.realistic
                          ? 'bg-[#466344] border-[#8cc284] text-white'
                          : 'bg-black/45 border-white/15 text-[#9aa898]'
                      }`}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange({ realistic: true })}
                      className={`min-h-[44px] [@media(max-height:520px)]:min-h-[38px] text-xs font-bold border whitespace-nowrap cursor-pointer ${
                        config.realistic
                          ? 'bg-[#8a3529] border-[#eb8775] text-white'
                          : 'bg-black/45 border-white/15 text-[#9aa898]'
                      }`}
                    >
                      Gerçekçi
                    </button>
                  </div>
                </div>

                {isTeam && (
                  <div className="space-y-1.5">
                    <div className="text-[13px] font-bold text-[#f2eee0]">Takım</div>
                    <div className={`grid gap-1.5 ${config.mode === 'tm' ? 'grid-cols-4' : 'grid-cols-2'}`}>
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
                            className={`min-h-[44px] [@media(max-height:520px)]:min-h-[38px] text-xs font-bold border whitespace-nowrap truncate px-1 cursor-pointer ${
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
              </section>

              {/* Map Selection */}
              <section className="space-y-2 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-[13px] font-bold text-[#f2eee0] truncate">
                      Harita {selectedMap ? `· ${selectedMap.name}` : ''}
                    </h2>
                    {MAPS.length > 0 && (
                      <div className="text-[11px] text-[#9aa898] tabular-nums">
                        {currentMapRotation.length > 0
                          ? `Rotasyon: ${currentMapRotation.length} harita`
                          : 'Rotasyon: tüm haritalar'}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {currentMapRotation.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onChange({ mapRotation: [] })}
                        className="min-h-[36px] px-2 text-[11px] font-bold text-[#b8c4b6] border border-white/20 bg-black/40 whitespace-nowrap cursor-pointer"
                      >
                        Temizle
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="min-h-[36px] px-2.5 text-xs font-bold text-[#f4c76c] border border-[#f4c76c]/45 bg-black/40 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Dosya Yükle
                    </button>
                  </div>
                </div>

                {MAPS.length === 0 ? (
                  <div className="border border-dashed border-[#e07d2a]/60 bg-black/45 px-4 py-5 text-center space-y-2.5">
                    <div className="text-sm font-bold text-[#f2eee0]">Henüz harita yüklenmedi</div>
                    <p className="text-xs text-[#9aa898]">
                      OpenSoldat <span className="text-[#f4c76c]">.smod / .zip</span> paketi veya <span className="text-[#f4c76c]">.pms</span> harita yükleyin.
                    </p>
                    <button
                      type="button"
                      onClick={() => setFilesOpen(true)}
                      className="soldat-btn-primary min-h-[44px] px-5 text-xs font-bold text-white cursor-pointer"
                    >
                      Oyun Dosyalarını Aç
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={mapSearch}
                        onChange={(e) => setMapSearch(e.target.value)}
                        placeholder="Harita ara..."
                        aria-label="Harita filtrele"
                        className="flex-1 min-w-0 min-h-[36px] px-2.5 bg-black/55 border border-white/15 text-xs text-[#f2eee0] placeholder-[#7f8d7d] focus:outline-none focus:border-[#f4b876]"
                      />
                      {mapSearch !== '' && (
                        <button
                          type="button"
                          onClick={() => setMapSearch('')}
                          aria-label="Harita filtresini temizle"
                          className="min-h-[36px] px-2.5 text-[11px] font-bold text-[#b8c4b6] border border-white/20 bg-black/40 whitespace-nowrap cursor-pointer"
                        >
                          Temizle
                        </button>
                      )}
                    </div>
                    <div className="max-h-[196px] [@media(max-height:520px)]:max-h-[140px] overflow-y-auto border border-white/15 bg-black/50 divide-y divide-white/10">
                      {filteredMaps.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-[#9aa898]">
                          Harita bulunamadı
                        </div>
                      ) : (
                        filteredMaps.map((m) => {
                          const selected = config.mapId === m.id;
                          const inRotation = currentMapRotation.includes(m.id);
                          return (
                            <div
                              key={m.id}
                              className={`flex items-stretch ${selected ? 'bg-[#e07d2a]/28' : ''}`}
                            >
                              <button
                                type="button"
                                onClick={() => onChange({ mapId: m.id })}
                                className={`flex-1 min-w-0 min-h-[46px] px-3 py-2 flex items-center gap-2.5 text-left cursor-pointer ${
                                  selected ? 'text-white font-bold' : 'text-[#d0dad0]'
                                }`}
                              >
                                <span
                                  className="w-4 h-4 shrink-0 border border-white/25"
                                  style={{
                                    background: `linear-gradient(180deg, ${m.theme.skyTop} 0%, ${m.theme.skyBottom} 100%)`,
                                  }}
                                />
                                <span className="text-sm truncate">{m.name}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleMapRotation(m.id)}
                                aria-pressed={inRotation}
                                aria-label={`${m.name} haritasını rotasyona ${inRotation ? 'çıkar' : 'ekle'}`}
                                title={inRotation ? 'Rotasyondan çıkar' : 'Rotasyona ekle'}
                                className={`min-w-[46px] min-h-[46px] px-2 border-l border-white/10 text-[11px] font-bold flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                  inRotation
                                    ? 'bg-[#2c5c3e] text-[#c9ffd2]'
                                    : 'bg-black/30 text-[#8a9888]'
                                }`}
                              >
                                {inRotation ? '✓' : '+'}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Match Settings */}
              <section className="space-y-3 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Maç Ayarları</h2>
                <div className="grid grid-cols-2 [@media(min-width:560px)]:grid-cols-3 gap-2.5">
                  <div className="col-span-2 [@media(min-width:560px)]:col-span-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#b8c4b6]">
                      <span>
                        {botListMode && loadedBots.length > 0
                          ? 'Seçili Botlar'
                          : currentTeamBotMode
                            ? 'Takım Botları'
                            : 'Bot Sayısı'}
                      </span>
                      <span className="font-mono-hud tabular-nums font-bold text-[#f2eee0]">
                        {loadedBots.length === 0
                          ? 0
                          : botListMode
                            ? currentSelectedBots.length
                            : currentTeamBotMode
                              ? currentTeamBotTotal
                              : config.botCount}
                      </span>
                    </div>
                    {loadedBots.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setFilesOpen(true)}
                        className="w-full min-h-[44px] px-3 bg-black/45 border border-white/15 text-xs text-[#f4c76c] text-left cursor-pointer truncate"
                      >
                        .bot dosyası yükle
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className={`grid gap-1 ${isTeam ? 'grid-cols-3' : 'grid-cols-2'}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setBotListMode(false);
                              const patch: Partial<GameConfig> = { teamBotMode: false };
                              if (rawSelectedBots.length > 0) patch.selectedBots = [];
                              onChange(patch);
                            }}
                            className={`min-h-[36px] text-[11px] font-bold border cursor-pointer truncate px-1 ${
                              !botListMode && !currentTeamBotMode
                                ? 'bg-[#b85d19] border-[#f4b876] text-white'
                                : 'bg-black/45 border-white/15 text-[#9aa898]'
                            }`}
                          >
                            Rastgele
                          </button>
                          {isTeam && (
                            <button
                              type="button"
                              onClick={() => {
                                setBotListMode(false);
                                const patch: Partial<GameConfig> = { teamBotMode: true };
                                if (rawSelectedBots.length > 0) patch.selectedBots = [];
                                onChange(patch);
                              }}
                              className={`min-h-[36px] text-[11px] font-bold border cursor-pointer truncate px-1 ${
                                currentTeamBotMode
                                  ? 'bg-[#466344] border-[#8cc284] text-white'
                                  : 'bg-black/45 border-white/15 text-[#9aa898]'
                              }`}
                            >
                              Takım
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setBotListMode(true);
                              if (config.teamBotMode) onChange({ teamBotMode: false });
                            }}
                            className={`min-h-[36px] text-[11px] font-bold border cursor-pointer truncate px-1 ${
                              botListMode
                                ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                                : 'bg-black/45 border-white/15 text-[#9aa898]'
                            }`}
                          >
                            Liste
                          </button>
                        </div>
                        {!botListMode && !currentTeamBotMode ? (
                          <input
                            type="range"
                            min={0}
                            max={32}
                            value={config.botCount}
                            onChange={(e) => onChange({ botCount: Number(e.target.value) })}
                            className="w-full accent-[#e07d2a] cursor-pointer h-10"
                          />
                        ) : currentTeamBotMode ? (
                          <div className="min-h-[40px] px-2.5 bg-black/45 border border-white/15 flex items-center text-[11px] text-[#c9ffd2]">
                            Aşağıdan takım botlarını ayarlayın
                          </div>
                        ) : (
                          <div className="min-h-[40px] px-2.5 bg-black/45 border border-white/15 flex items-center text-[11px] text-[#c9ffd2]">
                            {currentSelectedBots.length > 0
                              ? `${currentSelectedBots.length} bot seçili`
                              : 'Aşağıdan bot seçin'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">Bot Zorluğu</span>
                    <select
                      value={currentBotDifficulty}
                      onChange={(e) => onChange({ botDifficulty: Number(e.target.value) })}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] focus:outline-none focus:border-[#e07d2a]"
                    >
                      {BOT_DIFFICULTIES.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                      {!BOT_DIFFICULTIES.some((d) => d.value === currentBotDifficulty) && (
                        <option value={currentBotDifficulty}>Özel ({currentBotDifficulty})</option>
                      )}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">
                      {config.mode === 'ctf' ? 'Bayrak Limiti' : config.mode === 'htf' || config.mode === 'inf' ? 'Puan Limiti' : 'Skor Limiti'}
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
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                    >
                      {Array.from(
                        new Set([
                          ...(config.mode === 'ctf' ? [3, 5, 10, 15, 20] : [10, 15, 25, 30, 40, 60, 80, 90, 120]),
                          config.scoreLimit,
                        ])
                      )
                        .sort((a, b) => a - b)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">Süre Limiti</span>
                    <select
                      value={Number.isFinite(currentTimeMin) && currentTimeMin > 0 ? currentTimeMin : 10}
                      onChange={(e) => onChange({ timeLimitSec: Number(e.target.value) * 60 })}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                    >
                      {mergeSortedNums(
                        TIME_LIMITS_MIN,
                        Number.isFinite(currentTimeMin) && currentTimeMin > 0 ? currentTimeMin : 10
                      ).map((min) => (
                        <option key={min} value={min}>
                          {min} dk
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">
                      {isTeam ? 'Dalga Doğma Süresi' : 'Doğma Süresi'}
                    </span>
                    <select
                      value={isTeam ? currentWaveRespawnSec : currentRespawnSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChange(isTeam ? { waveRespawnTimeSec: val } : { respawnTimeSec: val });
                      }}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                    >
                      {mergeSortedNums(
                        isTeam ? [0, 1, 2, 3, 4, 5, 6, 8, 10, 15] : [0, 1, 2, 3, 4, 5, 6, 8, 10],
                        isTeam ? currentWaveRespawnSec : currentRespawnSec
                      ).map((s) => (
                        <option key={s} value={s}>
                          {s} sn
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">Maks. Bomba</span>
                    <select
                      value={currentMaxGrenades}
                      onChange={(e) => onChange({ maxGrenades: Number(e.target.value) })}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                    >
                      {mergeSortedNums([0, 1, 2, 3, 4, 5], currentMaxGrenades).map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">Sağlık Bekleme</span>
                    <select
                      value={currentHealthCooldownSec}
                      onChange={(e) => onChange({ healthCooldownSec: Number(e.target.value) })}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                    >
                      {mergeSortedNums([0, 1, 2, 3, 5, 10], currentHealthCooldownSec).map((s) => (
                        <option key={s} value={s}>
                          {s} sn
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="block text-xs text-[#b8c4b6]">Bonus Sıklığı</span>
                    <select
                      value={currentBonusFrequency}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onChange({ bonusFrequency: val, bonusesEnabled: val > 0 });
                      }}
                      className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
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
                      <label className="block space-y-1">
                        <span className="block text-xs text-[#b8c4b6]">INF Kırmızı Ödül</span>
                        <select
                          value={currentInfRedAward}
                          onChange={(e) => onChange({ infRedAward: Number(e.target.value) })}
                          className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                        >
                          {mergeSortedNums([10, 20, 30, 40, 50], currentInfRedAward).map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-xs text-[#b8c4b6]">INF Mavi Süre</span>
                        <select
                          value={currentInfBlueLimitSec}
                          onChange={(e) => onChange({ infBlueLimitSec: Number(e.target.value) })}
                          className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                        >
                          {mergeSortedNums([1, 2, 3, 5, 10, 15, 20, 30], currentInfBlueLimitSec).map((s) => (
                            <option key={s} value={s}>
                              {s} sn
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}

                  {config.mode === 'htf' && (
                    <label className="block space-y-1">
                      <span className="block text-xs text-[#b8c4b6]">HTF Puan Süresi</span>
                      <select
                        value={currentHtfPointsTimeSec}
                        onChange={(e) => onChange({ htfPointsTimeSec: Number(e.target.value) })}
                        className="w-full min-h-[44px] px-2.5 bg-black/60 border border-white/20 text-sm text-[#f0f2ec] tabular-nums focus:outline-none focus:border-[#e07d2a]"
                      >
                        {mergeSortedNums([1, 2, 3, 5, 10, 15, 20, 30], currentHtfPointsTimeSec).map((s) => (
                          <option key={s} value={s}>
                            {s} sn
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {botListMode && loadedBots.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#b8c4b6]">
                        Bot Listesi ({currentSelectedBots.length}/{loadedBots.length})
                      </span>
                      {currentSelectedBots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onChange({ selectedBots: [], botCount: 0 })}
                          className="min-h-[32px] px-2 text-[11px] font-bold text-[#b8c4b6] border border-white/20 bg-black/40 cursor-pointer"
                        >
                          Temizle
                        </button>
                      )}
                    </div>
                    <div className="max-h-[180px] overflow-y-auto border border-white/15 bg-black/50 divide-y divide-white/10 grid grid-cols-1 [@media(min-width:480px)]:grid-cols-2">
                      {loadedBots.map((b) => {
                        const active = currentSelectedBots.includes(b.name);
                        return (
                          <button
                            key={b.name}
                            type="button"
                            onClick={() => toggleSelectedBot(b.name)}
                            aria-pressed={active}
                            className={`w-full min-h-[44px] px-3 flex items-center justify-between gap-2 text-left text-xs cursor-pointer border-r border-white/5 ${
                              active ? 'bg-[#2c5c3e]/55 text-white font-bold' : 'text-[#c2cec0]'
                            }`}
                          >
                            <span className="truncate">{b.name}</span>
                            <span className="shrink-0 font-bold text-[11px]">
                              {active ? '✓' : '+'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {currentTeamBotMode && loadedBots.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-xs font-semibold text-[#b8c4b6]">Takıma Göre Botlar</div>
                    <div className={`grid gap-2 ${config.mode === 'tm' ? 'grid-cols-2 [@media(min-width:560px)]:grid-cols-4' : 'grid-cols-2'}`}>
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
                        <div key={tb.key} className={`bg-black/45 border ${tb.tone} p-1.5 flex items-center justify-between gap-1`}>
                          <button
                            type="button"
                            onClick={() => onChange({ [tb.key]: Math.max(0, tb.value - 1) })}
                            aria-label={`${tb.label} bot azalt`}
                            className="w-10 min-h-[42px] bg-black/50 border border-white/15 text-base font-bold text-white cursor-pointer"
                          >
                            -
                          </button>
                          <div className="text-center min-w-0">
                            <div className="text-[10px] font-bold uppercase truncate">{tb.label}</div>
                            <div className="font-mono-hud tabular-nums text-sm font-bold text-white">{tb.value}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onChange({ [tb.key]: Math.min(32, tb.value + 1) })}
                            aria-label={`${tb.label} bot artır`}
                            className="w-10 min-h-[42px] bg-black/50 border border-white/15 text-base font-bold text-white cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {currentBonusFrequency > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <div className="text-xs font-semibold text-[#b8c4b6]">Bonus Türleri</div>
                    <div className="grid grid-cols-3 [@media(min-width:560px)]:grid-cols-5 gap-1.5">
                      {(
                        [
                          { key: 'bonusBerserker' as const, label: 'Berserker', active: Boolean(config.bonusBerserker) },
                          { key: 'bonusPredator' as const, label: 'Predator', active: Boolean(config.bonusPredator) },
                          { key: 'bonusFlamegod' as const, label: 'Flame God', active: Boolean(config.bonusFlamegod) },
                          { key: 'bonusVest' as const, label: 'Yelek', active: Boolean(config.bonusVest) },
                          { key: 'bonusCluster' as const, label: 'Cluster', active: Boolean(config.bonusCluster) },
                        ]
                      ).map((b) => (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => onChange({ [b.key]: !b.active })}
                          aria-pressed={b.active}
                          className={`min-h-[42px] px-2 text-xs font-bold border whitespace-nowrap truncate cursor-pointer ${
                            b.active
                              ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                              : 'bg-black/45 border-white/15 text-[#8a9888]'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Modifiers */}
              <section className="pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0] mb-1">Kurallar</h2>
                <div className="bg-black/35 border border-white/10 divide-y divide-white/10">
                  {renderToggleRow(
                    'Hayatta Kalma',
                    'Ölen oyuncular tur bitene kadar bekler',
                    config.survival,
                    () => onChange({ survival: !config.survival }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {renderToggleRow(
                    'Advance Modu',
                    'Oyuncular ikincil silahla başlar; yeterli öldürmede birincil silah açılır',
                    Boolean(config.advanceMode),
                    () => onChange({ advanceMode: !config.advanceMode }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {config.advanceMode && (
                    <div className="min-h-[52px] px-3 py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#f2eee0]">Advance Öldürme</div>
                        <div className="text-[11px] text-[#9aa898] mt-0.5">Birincil silah için gereken öldürme sayısı</div>
                      </div>
                      <select
                        value={currentAdvanceAmount}
                        onChange={(e) => onChange({ advanceAmount: Number(e.target.value) })}
                        className="min-h-[42px] px-3 bg-black/55 border border-white/20 text-xs font-bold text-[#ffe8a3] cursor-pointer shrink-0"
                        aria-label="Advance Öldürme"
                      >
                        {mergeSortedNums([1, 2, 3, 4, 5], currentAdvanceAmount).map((n) => (
                          <option key={n} value={n} className="bg-[#121614] text-[#f2eee0]">
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {renderToggleRow(
                    'Dost Ateşi',
                    'Takım arkadaşlarına hasar verilebilir',
                    config.friendlyFire,
                    () => onChange({ friendlyFire: !config.friendlyFire }),
                    'bg-[#7d2626] border-[#ff7c7c] text-[#ffd4d4]'
                  )}
                  {renderToggleRow(
                    'Sabit M2 Tüfeği',
                    'Haritadaki sabit makineli tüfekleri etkinleştir',
                    config.stationaryGunsEnabled,
                    () => onChange({ stationaryGunsEnabled: !config.stationaryGunsEnabled }),
                    'bg-[#5c4a24] border-[#e0c665] text-[#fff0b3]'
                  )}
                  {renderToggleRow(
                    'Bullet Time',
                    'Tüm oyuncular ekrandayken öldürmelerde kısa ağır çekim',
                    Boolean(config.bulletTime),
                    () => onChange({ bulletTime: !config.bulletTime }),
                    'bg-[#466344] border-[#8cc284] text-white'
                  )}
                  {renderToggleRow(
                    'Bot Sohbeti',
                    'Botların oyun içi sohbet mesajlarını göster',
                    config.botsChat !== false,
                    () => onChange({ botsChat: config.botsChat === false })
                  )}
                  {renderToggleRow(
                    'Silah Çarpışması',
                    'Yerdeki silahlar mermi ve patlamalardan savrulsun',
                    Boolean(config.gunsCollide),
                    () => onChange({ gunsCollide: !config.gunsCollide })
                  )}
                </div>
              </section>

              {/* Allowed Weapons */}
              <section className="pt-1 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => setWeaponsExpanded((v) => !v)}
                  aria-expanded={weaponsExpanded}
                  className="w-full min-h-[48px] px-3 bg-black/40 border border-white/15 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-[13px] font-bold text-[#f2eee0]">İzinli Silahlar</span>
                  <span className="text-xs font-mono-hud tabular-nums text-[#ffe8a3] whitespace-nowrap">
                    {enabledWeaponsCount}/{totalWeaponsCount} {weaponsExpanded ? '▲' : '▼'}
                  </span>
                </button>
                {weaponsExpanded && (
                  <div className="bg-black/35 border border-white/10 p-3 space-y-3">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[#b8c4b6]">Birincil</div>
                      <div className="grid grid-cols-2 [@media(min-width:560px)]:grid-cols-3 gap-1.5">
                        {PRIMARY_WEAPON_IDS.map((id) => {
                          const enabled = !currentDisabledWeapons.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleWeaponAllowed(id, 'primary')}
                              aria-pressed={enabled}
                              className={`min-h-[42px] px-2 text-xs font-bold border text-left truncate cursor-pointer ${
                                enabled
                                  ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                                  : 'bg-black/45 border-white/15 text-[#7f8e7d] line-through'
                              }`}
                            >
                              {getWeaponDef(id, config.realistic).name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="text-[11px] font-bold text-[#b8c4b6]">İkincil</div>
                      <div className="grid grid-cols-2 [@media(min-width:560px)]:grid-cols-4 gap-1.5">
                        {SECONDARY_WEAPON_IDS.map((id) => {
                          const enabled = !currentDisabledWeapons.includes(id);
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleWeaponAllowed(id, 'secondary')}
                              aria-pressed={enabled}
                              className={`min-h-[42px] px-2 text-xs font-bold border text-left truncate cursor-pointer ${
                                enabled
                                  ? 'bg-[#2c5c3e] border-[#7ce098] text-white'
                                  : 'bg-black/45 border-white/15 text-[#7f8e7d] line-through'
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
            <div className="space-y-4">
              <section className="flex items-end gap-3">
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
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label className="block text-[13px] font-bold text-[#f2eee0]" htmlFor="player-name-input">
                    Oyuncu Adı
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={24}
                    value={config.playerName}
                    onChange={(e) => onChange({ playerName: e.target.value })}
                    className="w-full min-h-[46px] px-3 bg-black/55 border border-white/20 text-sm text-[#f4f6f0] focus:outline-none focus:border-[#e07d2a]"
                    placeholder="Major"
                  />
                </div>
              </section>

              <section className="pt-1 border-t border-white/10">
                <div className="min-h-[56px] py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#f2eee0]">Varsayılan Silahlar</div>
                    <div className="text-xs text-[#9aa898] truncate mt-0.5">
                      {getWeaponDef(config.primaryWeapon, config.realistic).name} · {getWeaponDef(config.secondaryWeapon, config.realistic).name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenWeapons}
                    className="min-h-[44px] px-4 bg-black/55 border border-[#e07d2a]/80 text-xs font-bold text-[#ffe8a3] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Silah Seç
                  </button>
                </div>
              </section>

              <section className="space-y-2 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Karakter Renkleri</h2>
                <div className="grid grid-cols-2 [@media(min-width:560px)]:grid-cols-3 gap-2">
                  {[
                    { label: 'Gömlek', value: config.shirtColor, key: 'shirtColor' as const },
                    { label: 'Pantolon', value: config.pantsColor, key: 'pantsColor' as const },
                    { label: 'Saç', value: config.hairColor, key: 'hairColor' as const },
                    { label: 'Ten', value: currentSkinColor, key: 'skinColor' as const },
                    { label: 'Jet', value: config.jetColor, key: 'jetColor' as const },
                  ].map((c) => (
                    <label
                      key={c.key}
                      className="min-h-[46px] px-3 bg-black/45 border border-white/15 flex items-center justify-between gap-2 text-xs text-[#e0e8de] cursor-pointer"
                    >
                      <span>{c.label}</span>
                      <input
                        type="color"
                        value={c.value}
                        onChange={(e) => onChange({ [c.key]: e.target.value })}
                        className="w-8 h-7 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </section>

              <section className="space-y-2 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Başlık Tipi</h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'helmet', label: 'Kask' },
                      { id: 'hat', label: 'Şapka' },
                      { id: 'none', label: 'Yok' },
                    ] as const
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onChange({ headStyle: h.id })}
                      className={`min-h-[44px] text-xs font-bold border whitespace-nowrap cursor-pointer ${
                        config.headStyle === h.id
                          ? 'bg-[#466344] border-[#8cc284] text-white'
                          : 'bg-black/45 border-white/15 text-[#9aa898]'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-2 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Saç Stili</h2>
                <div className="grid grid-cols-3 [@media(min-width:560px)]:grid-cols-5 gap-1.5">
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs.value}
                      type="button"
                      onClick={() => onChange({ hairStyle: hs.value })}
                      className={`min-h-[44px] text-xs font-bold border whitespace-nowrap cursor-pointer ${
                        currentHairStyle === hs.value
                          ? 'bg-[#b85d19] border-[#f4b876] text-white'
                          : 'bg-black/45 border-white/15 text-[#9aa898]'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-2 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Zincir / Künye</h2>
                <div className="grid grid-cols-3 gap-1.5">
                  {CHAIN_STYLES.map((cs) => (
                    <button
                      key={cs.value}
                      type="button"
                      onClick={() => onChange({ chainStyle: cs.value })}
                      className={`min-h-[44px] text-xs font-bold border whitespace-nowrap cursor-pointer ${
                        currentChainStyle === cs.value
                          ? 'bg-[#5c4a24] border-[#e0c665] text-[#fff0b3]'
                          : 'bg-black/45 border-white/15 text-[#9aa898]'
                      }`}
                    >
                      {cs.label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'options' && (
            <div className="space-y-4">
              <section className="space-y-2">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Ses</h2>
                <div className="bg-black/35 border border-white/10 divide-y divide-white/10">
                  {renderToggleRow(
                    'Ses Efektleri',
                    'Yüklü .wav / .ogg oyun seslerini çal',
                    config.soundEnabled,
                    () => onChange({ soundEnabled: !config.soundEnabled })
                  )}
                  <div className="px-3 py-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#f2eee0] font-semibold">Ses Seviyesi</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">%{currentSoundVolume}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={currentSoundVolume}
                      onChange={(e) => onChange({ soundVolume: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-8"
                    />
                  </div>
                  {renderToggleRow(
                    'Patlama Efekti',
                    'Yakın patlamada kulak çınlaması ve ses boğuklaşması',
                    Boolean(config.explosionEffect),
                    () => onChange({ explosionEffect: !config.explosionEffect })
                  )}
                  {renderToggleRow(
                    'Uzak Çatışma Sesleri',
                    'Uzak mesafedeki silah ve patlama ortam seslerini çal',
                    Boolean(config.distantBattle),
                    () => onChange({ distantBattle: !config.distantBattle })
                  )}
                </div>
              </section>

              <section className="space-y-2 pt-1 border-t border-white/10">
                <h2 className="text-[13px] font-bold text-[#f2eee0]">Görünüm</h2>
                <div className="bg-black/35 border border-white/10 divide-y divide-white/10">
                  {renderToggleRow(
                    'Mini Harita',
                    'Oyun sırasında köşede küçük haritayı göster',
                    config.showMinimap,
                    () => onChange({ showMinimap: !config.showMinimap })
                  )}
                  {config.showMinimap && (
                    <div className="px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#f2eee0] font-semibold">Mini Harita Saydamlığı</span>
                        <span className="font-mono-hud tabular-nums text-[#ffe8a3]">%{currentMinimapAlpha}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={currentMinimapAlpha}
                        onChange={(e) => onChange({ minimapAlpha: Number(e.target.value) })}
                        className="w-full accent-[#e07d2a] cursor-pointer h-8"
                      />
                    </div>
                  )}
                  <div className="px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#f2eee0] font-semibold">Kamera Yakınlaştırma</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">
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
                      className="w-full accent-[#e07d2a] cursor-pointer h-8"
                    />
                  </div>
                  {renderToggleRow(
                    'Oyuncu İsimleri',
                    'Takım arkadaşlarının isimlerini başlarında göster',
                    config.showNames,
                    () => onChange({ showNames: !config.showNames })
                  )}
                  {renderToggleRow(
                    'Öldürme Listesi',
                    'Sağ üstteki öldürme kayıtlarını göster',
                    config.showKillFeed !== false,
                    () => onChange({ showKillFeed: config.showKillFeed === false })
                  )}
                  {config.showKillFeed !== false && (
                    <div className="px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#f2eee0] font-semibold">Öldürme Listesi Satır Sayısı</span>
                        <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentKillFeedLength}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={currentKillFeedLength}
                        onChange={(e) => onChange({ killFeedLength: Number(e.target.value) })}
                        className="w-full accent-[#e07d2a] cursor-pointer h-8"
                      />
                    </div>
                  )}
                  {renderToggleRow(
                    'Sohbet Konsolu',
                    'Sol üstteki sistem ve bot mesajlarını göster',
                    config.showChat !== false,
                    () => onChange({ showChat: config.showChat === false })
                  )}
                  {config.showChat !== false && (
                    <div className="px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#f2eee0] font-semibold">Sohbet Satır Sayısı</span>
                        <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentChatLength}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={currentChatLength}
                        onChange={(e) => onChange({ chatLength: Number(e.target.value) })}
                        className="w-full accent-[#e07d2a] cursor-pointer h-8"
                      />
                    </div>
                  )}
                  {renderToggleRow(
                    'Ekran Dışı Göstergeler',
                    'Bayrak ve takım arkadaşı yön oklarını göster',
                    config.showPlayerIndicator !== false,
                    () => onChange({ showPlayerIndicator: config.showPlayerIndicator === false })
                  )}
                  {renderToggleRow(
                    'Hava Efektleri',
                    'Yağmur, kar ve kum fırtınası efektlerini göster',
                    config.weatherEffects !== false,
                    () => onChange({ weatherEffects: config.weatherEffects === false })
                  )}
                  {renderToggleRow(
                    'Yumuşak Kenarlar',
                    'Harita poligon kenarlarını kenar dokusuyla yumuşat',
                    Boolean(config.smoothEdges),
                    () => onChange({ smoothEdges: !config.smoothEdges })
                  )}
                  <div className="px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#f2eee0] font-semibold">Parçacık Limiti</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">{currentMaxParticles}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={557}
                      step={1}
                      value={currentMaxParticles}
                      onChange={(e) => onChange({ maxParticles: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-8"
                    />
                  </div>
                  {renderToggleRow(
                    'Sniper Çizgisi',
                    'Nişan hattında kılavuz çizgisi göster',
                    Boolean(config.sniperLine),
                    () => onChange({ sniperLine: !config.sniperLine }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  {renderToggleRow(
                    'Ekran Sarsıntısı',
                    'Ateş ederken kamerayı sars',
                    Boolean(config.screenShake),
                    () => onChange({ screenShake: !config.screenShake }),
                    'bg-[#6b4d1d] border-[#f4c76c] text-[#ffe8a3]'
                  )}
                  <div className="px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#f2eee0] font-semibold">HUD Saydamlığı</span>
                      <span className="font-mono-hud tabular-nums text-[#ffe8a3]">%{currentStatusAlpha}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentStatusAlpha}
                      onChange={(e) => onChange({ statusAlpha: Number(e.target.value) })}
                      className="w-full accent-[#e07d2a] cursor-pointer h-8"
                    />
                  </div>
                  {renderToggleRow(
                    'Özel Arka Plan',
                    'Harita gökyüzü yerine sabit renk geçişi kullan',
                    Boolean(config.forceBg),
                    () => onChange({ forceBg: !config.forceBg }),
                    'bg-[#466344] border-[#8cc284] text-white'
                  )}
                  {config.forceBg && (
                    <div className="px-3 py-2.5 grid grid-cols-2 gap-2">
                      <label className="min-h-[44px] px-2.5 bg-black/45 border border-white/15 flex items-center justify-between gap-2 text-xs text-[#e0e8de] cursor-pointer">
                        <span>Üst Renk</span>
                        <input
                          type="color"
                          value={currentForceBgColor1}
                          onChange={(e) => onChange({ forceBgColor1: e.target.value })}
                          className="w-8 h-7 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                      <label className="min-h-[44px] px-2.5 bg-black/45 border border-white/15 flex items-center justify-between gap-2 text-xs text-[#e0e8de] cursor-pointer">
                        <span>Alt Renk</span>
                        <input
                          type="color"
                          value={currentForceBgColor2}
                          onChange={(e) => onChange({ forceBgColor2: e.target.value })}
                          className="w-8 h-7 bg-transparent border-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {tab === 'files' && (
            <div className="space-y-4">
              <section className="space-y-3 bg-black/40 border border-white/15 p-3.5">
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-[#f2eee0]">Yerel Oyun Dosyaları</h2>
                  <p className="text-xs text-[#a8b6a6] tabular-nums">
                    {assetSummary.totalFiles > 0
                      ? `${assetSummary.totalFiles} dosya · ${MAPS.length} harita · ${assetSummary.botCount} bot`
                      : 'Henüz yerel paket yüklenmedi.'}
                  </p>
                </div>
                <div className="grid grid-cols-1 [@media(min-width:480px)]:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFilesOpen(true)}
                    className="soldat-btn-primary min-h-[48px] px-4 text-xs font-bold text-white cursor-pointer"
                  >
                    Oyun Dosyalarını Yönet
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="min-h-[48px] px-4 bg-black/55 border border-[#f4c76c]/60 text-xs font-bold text-[#f4c76c] cursor-pointer"
                  >
                    .PMS / .SMOD Yükle
                  </button>
                </div>
                <p className="text-[11px] text-[#8f9d8e]">
                  Tüm .smod, .zip, .pms, .bot ve ses dosyaları sadece cihazınızda saklanır.
                </p>
              </section>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Thumb Zone: Start CTA + 4-tab Nav */}
      <footer className="border-t border-white/15 bg-black/75 shrink-0 pb-[env(safe-area-inset-bottom)]">
        <div className="flex flex-col [@media(max-height:520px)]:flex-row-reverse [@media(max-height:520px)]:items-stretch">
          <div className="px-3 pt-2 pb-1.5 [@media(max-height:520px)]:p-1.5 [@media(max-height:520px)]:w-[190px] [@media(max-height:520px)]:shrink-0 [@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center">
            {MAPS.length === 0 ? (
              <button
                type="button"
                onClick={() => setFilesOpen(true)}
                className="soldat-btn-primary w-full min-h-[48px] [@media(max-height:520px)]:min-h-[42px] px-3 text-sm font-bold tracking-[0.04em] text-white whitespace-nowrap cursor-pointer"
              >
                Dosya Yükle
              </button>
            ) : (
              <button
                type="button"
                onClick={onStart}
                className="soldat-btn-primary w-full min-h-[48px] [@media(max-height:520px)]:min-h-[42px] px-3 text-sm font-bold tracking-[0.06em] text-white whitespace-nowrap cursor-pointer"
              >
                Oyunu Başlat
              </button>
            )}
          </div>

          <nav
            aria-label="Ana menü"
            className="grid grid-cols-4 border-t border-white/10 [@media(max-height:520px)]:border-t-0 [@media(max-height:520px)]:flex-1"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[54px] [@media(max-height:520px)]:min-h-[50px] px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#e07d2a]/18 text-[#ffe8a3] border-t-2 [@media(max-height:520px)]:border-t-0 [@media(max-height:520px)]:border-b-2 border-[#e07d2a]'
                      : 'text-[#9aa898] border-t-2 [@media(max-height:520px)]:border-t-0 [@media(max-height:520px)]:border-b-2 border-transparent'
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

      {filesOpen && (
        <GameFilesModal
          mode={config.mode}
          selectedMapId={config.mapId}
          onSelectMap={(mapId) => onChange({ mapId })}
          onClose={() => setFilesOpen(false)}
        />
      )}
    </div>
  );
};
