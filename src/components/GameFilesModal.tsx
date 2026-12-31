import React, { useEffect, useRef, useState } from 'react';
import {
  clearAssetPack,
  getAssetSummary,
  importGameFiles,
  onAssetPackChange,
  type AssetPackSummary,
  type ImportProgress,
} from '../game/assetPack';
import { MAPS, pickPreferredMapForMode } from '../game/maps';
import type { GameMode } from '../game/types';

const SMOD_REPO_URL = 'https://github.com/Mentalizt/Soldatoid';

interface GameFilesPanelProps {
  mode?: GameMode;
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onAfterSelectMap?: () => void;
}

interface GameFilesModalProps {
  mode?: GameMode;
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onClose?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const GameFilesPanel: React.FC<GameFilesPanelProps> = ({
  mode = 'ctf',
  selectedMapId,
  onSelectMap,
  onAfterSelectMap,
}) => {
  const folderRef = useRef<HTMLInputElement | null>(null);
  const filesRef = useRef<HTMLInputElement | null>(null);
  const [summary, setSummary] = useState<AssetPackSummary>(() => getAssetSummary());
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setSummary(getAssetSummary());
    return onAssetPackChange(() => setSummary(getAssetSummary()));
  }, []);

  const handleImport = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setStatus(null);
    setConfirmClear(false);
    setProgress({ done: 0, total: files.length, current: 'Preparing...' });
    try {
      const res = await importGameFiles(files, (p) => setProgress(p));
      setProgress(null);
      if (res.imported === 0) {
        setStatus({
          text: res.errors.length > 0 ? res.errors[0] : 'No supported OpenSoldat files found.',
          isError: true,
        });
        return;
      }
      const errSuffix =
        res.errors.length > 0
          ? ` Errors (${res.errors.length}): ${res.errors[0]}`
          : '';
      setStatus({
        text: `${res.imported} file(s) imported${res.skipped > 0 ? ` (${res.skipped} skipped)` : ''}.${errSuffix}`,
        isError: false,
      });
      if (res.firstMapId) {
        const preferred = pickPreferredMapForMode(MAPS, mode, selectedMapId);
        onSelectMap(preferred?.id ?? res.firstMapId);
      }
    } catch (err) {
      setProgress(null);
      setStatus({
        text: err instanceof Error ? err.message : 'An error occurred while loading files.',
        isError: true,
      });
    }
  };

  const handleConfirmClear = async () => {
    const hadSelected = summary.maps.some((m) => m.id === selectedMapId);
    setConfirmClear(false);
    await clearAssetPack();
    if (hadSelected) onSelectMap('');
    setStatus({ text: 'All loaded files cleared.', isError: false });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleImport(e.dataTransfer.files);
    }
  };

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  const isImporting = progress !== null;

  const stats: { label: string; value: number }[] = [
    { label: 'Maps', value: summary.maps.length },
    { label: 'Bots', value: summary.botCount },
    { label: 'Sounds', value: summary.soundCount },
    { label: 'Textures', value: summary.textureCount + summary.sceneryCount },
    { label: 'Weapons', value: summary.weaponGfxCount },
    { label: 'Characters', value: summary.gostekGfxCount },
    { label: 'Interface', value: summary.interfaceGfxCount },
    { label: 'Animations', value: summary.poaCount + summary.poCount },
  ];

  return (
    <div className="space-y-2.5">
      {/* Header summary */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-bold text-[#f2eee0]">Local Game Files</h2>
        <span className="text-[11px] text-[#9aa898] font-mono-hud tabular-nums">
          {summary.totalFiles > 0
            ? `${summary.totalFiles} files · ${formatBytes(summary.totalBytes)}`
            : 'No files loaded'}
        </span>
      </div>

      {/* Upload / Drop Zone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setDragActive(false);
        }}
        onDrop={handleDrop}
        className={`border border-dashed p-2.5 space-y-2 transition-colors ${
          dragActive
            ? 'border-[#f4c76c] bg-[#e07d2a]/12'
            : 'border-white/20 bg-[#080808]'
        }`}
      >
        <input
          ref={(el) => {
            folderRef.current = el;
            if (el) {
              el.setAttribute('webkitdirectory', '');
              el.setAttribute('directory', '');
            }
          }}
          type="file"
          multiple
          onChange={(e) => {
            if (e.target.files) void handleImport(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={filesRef}
          type="file"
          multiple
          accept=".smod,.zip,.pms,.ini,.bot,.poa,.po,.txt,.png,.bmp,.tga,.jpg,.jpeg,.webp,.wav,.ogg,.mp3"
          onChange={(e) => {
            if (e.target.files) void handleImport(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        <p className="text-xs text-[#cfd9cc] text-center">
          Add a <span className="text-[#f4c76c]">.smod</span>, .zip, .pms, .bot file or game folder.
        </p>

        <div className="grid grid-cols-2 gap-1.5 max-w-[360px] mx-auto">
          <button
            type="button"
            disabled={isImporting}
            onClick={() => filesRef.current?.click()}
            className="soldat-btn-primary min-h-[34px] px-3 text-xs font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c76c]"
          >
            Select Files
          </button>
          <button
            type="button"
            disabled={isImporting}
            onClick={() => folderRef.current?.click()}
            className="soldat-btn min-h-[34px] px-3 text-xs font-bold text-[#dce5d8] whitespace-nowrap cursor-pointer disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c76c]"
          >
            Select Folder
          </button>
        </div>

        {progress && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between gap-3 text-[11px] font-mono-hud text-[#cfd9cc]">
              <span className="truncate">{progress.current}</span>
              <span className="shrink-0 tabular-nums">
                {progress.done}/{progress.total || '?'}
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#e07d2a] transition-transform duration-150 ease-out origin-left"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
          </div>
        )}

        {status && (
          <p
            role={status.isError ? 'alert' : 'status'}
            className={`text-xs text-center ${
              status.isError ? 'text-[#ffb5b5]' : 'text-[#b7f0be]'
            }`}
          >
            {status.text}
          </p>
        )}
      </section>

      {/* Loaded content summary */}
      {summary.totalFiles > 0 && (
        <section className="space-y-1.5 pt-1.5 border-t border-white/10">
          <div className="grid grid-cols-4 [@media(min-width:560px)]:grid-cols-8 border border-white/15 bg-[#080808] divide-x divide-y [@media(min-width:560px)]:divide-y-0 divide-white/10">
            {stats.map((item) => (
              <div key={item.label} className="px-1.5 py-1.5 text-center">
                <div className="text-xs font-bold font-mono-hud tabular-nums text-[#f4c76c]">
                  {item.value}
                </div>
                <div className="text-[10px] text-[#9aa898] truncate">{item.label}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9aa898]">
            <span>weapons.ini: {summary.hasWeaponsIni ? 'Yes' : 'No'}</span>
            <span aria-hidden="true">·</span>
            <span>weapons_realistic.ini: {summary.hasWeaponsRealisticIni ? 'Yes' : 'No'}</span>
            <span aria-hidden="true">·</span>
            <span>mod.ini: {summary.hasModIni ? 'Yes' : 'No'}</span>
          </div>

          {(summary.gostekGfxCount > 0 || summary.weaponGfxCount > 0) && !summary.hasModIni && (
            <p className="text-xs text-[#fde6a8]">
              mod.ini is not loaded; high-resolution graphics render at default scale.
            </p>
          )}
        </section>
      )}

      {/* Footer: Releases link + safe clear */}
      <section className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
        <a
          href={SMOD_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#f4c76c] underline underline-offset-4 hover:text-[#ffe09e] truncate max-w-full"
        >
          .smod packages (Releases)
        </a>

        {summary.totalFiles > 0 && (
          confirmClear ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#ffb5b5]">Delete all files?</span>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="min-h-[38px] px-3 text-xs font-bold text-white bg-[#992626] border border-[#ef4444]/70 whitespace-nowrap cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[38px] px-3 text-xs font-bold text-[#d4ded2] bg-black/45 border border-white/20 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[38px] px-3 text-xs font-bold text-[#ffb5b5] bg-[#4d1818]/55 border border-[#ef4444]/40 hover:border-[#ef4444] whitespace-nowrap cursor-pointer"
            >
              Clear All
            </button>
          )
        )}
      </section>
    </div>
  );
};

export const GameFilesModal: React.FC<GameFilesModalProps> = ({
  mode = 'ctf',
  selectedMapId,
  onSelectMap,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-black/80"
      onClick={() => onClose?.()}
    >
      <div
        className="soldat-panel w-full max-w-[600px] max-h-[92dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-white/10 bg-black/45 flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-sm font-bold text-[#f2eee0]">Files</h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="soldat-btn min-h-[38px] px-3 text-xs font-bold text-[#d4ded2] whitespace-nowrap cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
        <div className="p-4 overflow-y-auto">
          <GameFilesPanel
            mode={mode}
            selectedMapId={selectedMapId}
            onSelectMap={onSelectMap}
            onAfterSelectMap={onClose}
          />
        </div>
      </div>
    </div>
  );
};
