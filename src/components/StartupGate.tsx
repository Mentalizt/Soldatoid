import React, { useRef, useState } from 'react';
import { getAssetSummary, importGameFiles, type ImportProgress } from '../game/assetPack';
import { MAPS, pickPreferredMapForMode } from '../game/maps';
import type { GameMode } from '../game/types';

const SMOD_REPO_URL = 'https://github.com/Mentalizt/Soldatoid';

interface StartupGateProps {
  phase: 'loading' | 'upload';
  restoreProgress: ImportProgress | null;
  mode: GameMode;
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onPrewarm?: (mapId: string, onProgress: (p: ImportProgress) => void) => Promise<void>;
}

export const StartupGate: React.FC<StartupGateProps> = ({
  phase,
  restoreProgress,
  mode,
  selectedMapId,
  onSelectMap,
  onPrewarm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleImport = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setErrorText(null);
    setImportProgress({ done: 0, total: files.length, current: '' });
    try {
      const res = await importGameFiles(files, (p) => setImportProgress(p));
      const nextSum = getAssetSummary();
      if (res.imported === 0) {
        setImportProgress(null);
        setErrorText(res.errors.length > 0 ? res.errors[0] : 'No valid .smod file found.');
        return;
      }
      if (nextSum.maps.length === 0) {
        setImportProgress(null);
        setErrorText('No maps found in the uploaded package.');
        return;
      }
      const preferred = pickPreferredMapForMode(MAPS, mode, selectedMapId);
      const targetMapId = preferred?.id || res.firstMapId || nextSum.maps[0].id;
      if (targetMapId) {
        onSelectMap(targetMapId);
      }
      if (onPrewarm && targetMapId) {
        await onPrewarm(targetMapId, (p) => setImportProgress(p));
      }
      setImportProgress(null);
    } catch (err) {
      setImportProgress(null);
      setErrorText(err instanceof Error ? err.message : 'An error occurred while loading the file.');
    }
  };

  if (phase === 'loading') {
    const hasProgress = restoreProgress && restoreProgress.total > 0;
    const pct = hasProgress
      ? Math.min(100, Math.round((restoreProgress.done / restoreProgress.total) * 100))
      : 0;

    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center px-6 bg-[#0e1114] text-[#e8ece8]">
        <div className="w-full max-w-[320px] space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold tracking-wide text-[#f2eee0]">
              Loading game
            </span>
            {hasProgress && (
              <span className="text-xs font-mono-hud tabular-nums text-[#b8c4b6]">
                {pct}%
              </span>
            )}
          </div>
          <div className="h-1.5 w-full bg-white/10 overflow-hidden">
            {hasProgress ? (
              <div
                className="h-full bg-[#e07d2a] transition-transform duration-150 ease-out origin-left"
                style={{ transform: `scaleX(${pct / 100})` }}
              />
            ) : (
              <div className="h-full w-1/3 bg-[#e07d2a]/70 animate-pulse" />
            )}
          </div>
        </div>
      </div>
    );
  }

  const isImporting = importProgress !== null;
  const importPct =
    importProgress && importProgress.total > 0
      ? Math.min(100, Math.round((importProgress.done / importProgress.total) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0e1114] text-[#e8ece8]">
      <div
        className={`soldat-panel w-full max-w-[440px] p-6 sm:p-8 space-y-6 transition-colors ${
          dragActive ? 'border-[#f4b876]' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setDragActive(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void handleImport(e.dataTransfer.files);
          }
        }}
      >
        <div className="space-y-4">
          <h1 className="text-xl font-bold tracking-wide text-[#f2eee0]">
            Load .smod
          </h1>

          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            onChange={(e) => {
              if (e.target.files) void handleImport(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="soldat-btn-primary w-full min-h-[48px] px-6 py-3 text-sm font-bold text-white whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c76c]"
          >
            {isImporting ? `Loading · ${importPct}%` : 'Select .smod file'}
          </button>

          {isImporting && (
            <div className="h-1.5 w-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#e07d2a] transition-transform duration-150 ease-out origin-left"
                style={{ transform: `scaleX(${importPct / 100})` }}
              />
            </div>
          )}

          {errorText && (
            <p className="text-xs text-[#ffb5b5]" role="alert">
              {errorText}
            </p>
          )}
        </div>

        <div className="pt-5 border-t border-white/10 space-y-1.5 text-sm leading-relaxed text-[#b8c4b6]">
          <p>You can download the .smod file from the Releases section of this link:</p>
          <a
            href={SMOD_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block max-w-full break-all text-[#f4c76c] underline underline-offset-4 hover:text-[#ffe09e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c76c]"
          >
            {SMOD_REPO_URL}
          </a>
        </div>
      </div>
    </div>
  );
};
