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

interface GameFilesModalProps {
  mode?: GameMode;
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onClose?: () => void;
  mandatory?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const GameFilesModal: React.FC<GameFilesModalProps> = ({
  mode = 'ctf',
  selectedMapId,
  onSelectMap,
  onClose,
  mandatory = false,
}) => {
  const folderRef = useRef<HTMLInputElement | null>(null);
  const filesRef = useRef<HTMLInputElement | null>(null);
  const [summary, setSummary] = useState<AssetPackSummary>(() => getAssetSummary());
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    setSummary(getAssetSummary());
    return onAssetPackChange(() => setSummary(getAssetSummary()));
  }, []);

  const handleImport = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setStatus(null);
    setProgress({ done: 0, total: files.length, current: 'Hazırlanıyor...' });
    try {
      const res = await importGameFiles(files, (p) => setProgress(p));
      setProgress(null);
      if (res.imported === 0) {
        setStatus({
          text: 'Desteklenen OpenSoldat dosyası bulunamadı (.smod, .zip, .pms, .ini, .poa, .po, .bot, .png, .bmp, .tga, .wav, .ogg).',
          isError: true,
        });
      } else {
        const nextSum = getAssetSummary();
        const needsMap = mandatory && nextSum.maps.length === 0;
        setStatus({
          text: needsMap
            ? `${res.imported} dosya yüklendi. Oyunu başlatmak için en az 1 .pms harita dosyası yükleyin.`
            : `${res.imported} dosya yüklendi ve tarayıcıya kaydedildi${res.skipped > 0 ? ` (${res.skipped} atlandı)` : ''}.`,
          isError: false,
        });
        if (res.firstMapId) {
          const preferred = pickPreferredMapForMode(MAPS, mode, selectedMapId);
          onSelectMap(preferred?.id ?? res.firstMapId);
        }
      }
    } catch (err) {
      setProgress(null);
      setStatus({
        text: err instanceof Error ? err.message : 'Dosyalar yüklenirken hata oluştu.',
        isError: true,
      });
    }
  };

  const handleClear = async () => {
    const wasCustom = summary.maps.some((m) => m.id === selectedMapId);
    await clearAssetPack();
    if (wasCustom) onSelectMap('');
    setStatus({ text: 'Yüklü tüm oyun dosyaları temizlendi.', isError: false });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleImport(e.dataTransfer.files);
    }
  };

  const canClose = !mandatory || summary.maps.length > 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={() => {
        if (canClose && onClose) onClose();
      }}
    >
      <div
        className="soldat-panel w-full max-w-[540px] max-h-[92dvh] flex flex-col rounded-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3 py-2 sm:px-4 sm:py-2.5 border-b border-white/10 bg-black/45 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold tracking-[0.08em] text-[#f2eee0] uppercase">
              {mandatory ? 'OpenSoldat Dosyalarını Yükle' : 'Oyun Dosyaları'}{' '}
              <span className="text-[#e07d2a]">(Yerel Paket)</span>
            </h2>
            <p className="text-[10px] text-[#9aa898] font-mono-hud">
              {mandatory
                ? 'Oyun başlamadan önce .smod / .zip arşivi, OpenSoldat klasörü veya .pms harita yükle'
                : 'Tarayıcıda yerel saklanır (IndexedDB) · Tek sefer yükle, direkt oyna'}
            </p>
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="soldat-btn px-2 py-1 rounded text-[11px] font-mono-hud text-[#d4ded2] cursor-pointer"
            >
              KAPAT
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-2.5 sm:p-4 space-y-2.5 overflow-y-auto">
          {/* Upload / Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded border border-dashed p-3 text-center transition-colors ${
              dragActive
                ? 'border-[#f4c76c] bg-[#e07d2a]/15'
                : 'border-white/20 bg-black/35'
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

            <p className="text-[11px] sm:text-xs text-[#dce5d8] font-medium mb-2">
              OpenSoldat klasörünü, <span className="text-[#f4c76c]">.smod / .zip</span> arşivini veya tekil dosyaları buraya bırak
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                disabled={progress !== null}
                onClick={() => folderRef.current?.click()}
                className="soldat-btn-primary px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50"
              >
                Klasör Seç
              </button>
              <button
                type="button"
                disabled={progress !== null}
                onClick={() => filesRef.current?.click()}
                className="soldat-btn px-3 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider text-[#f4c76c] cursor-pointer disabled:opacity-50"
              >
                .SMOD / Dosya Seç
              </button>
            </div>
            <p className="mt-2 text-[9px] sm:text-[10px] text-[#8d9c8c] font-mono-hud">
              .pms · textures/ · scenery-gfx/ · weapons-gfx/ · gostek-gfx/ · interface-gfx/ · anims/*.poa · objects/*.po · sfx/ · bots/*.bot · weapons.ini
            </p>
          </div>

          {/* Progress */}
          {progress && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono-hud text-[#cfd9cc]">
                <span className="truncate pr-2">{progress.current}</span>
                <span className="shrink-0">
                  {progress.done}/{progress.total || '?'}
                </span>
              </div>
              <div className="h-1.5 w-full rounded bg-black/60 overflow-hidden">
                <div
                  className="h-full bg-[#e07d2a] transition-all"
                  style={{
                    width: progress.total > 0 ? `${Math.min(100, (progress.done / progress.total) * 100)}%` : '35%',
                  }}
                />
              </div>
            </div>
          )}

          {/* Status Banner */}
          {status && (
            <div
              className={`px-2.5 py-1.5 rounded text-[11px] font-mono-hud border ${
                status.isError
                  ? 'bg-[#4d1818]/75 border-[#ef4444]/60 text-[#ffc4c4]'
                  : 'bg-[#1a3b28]/75 border-[#4ec95b]/50 text-[#c9ffd2]'
              }`}
            >
              {status.text}
            </div>
          )}

          {/* Loaded Asset Summary Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-1 text-center font-mono-hud">
            <StatCell label="Harita" value={summary.maps.length} />
            <StatCell label="Doku" value={summary.textureCount} />
            <StatCell label="Scenery" value={summary.sceneryCount} />
            <StatCell label="Silah" value={summary.weaponGfxCount} />
            <StatCell label="Gostek" value={summary.gostekGfxCount} />
            <StatCell label="UI" value={summary.interfaceGfxCount} />
            <StatCell label="POA" value={summary.poaCount} />
            <StatCell label="PO" value={summary.poCount} />
            <StatCell label="Ses" value={summary.soundCount} />
            <StatCell label="Bot" value={summary.botCount} />
            <StatCell
              label="INI"
              value={`${(summary.hasWeaponsIni ? 1 : 0) + (summary.hasWeaponsRealisticIni ? 1 : 0) + (summary.hasModIni ? 1 : 0)}/3`}
            />
          </div>

          {(summary.gostekGfxCount > 0 || summary.weaponGfxCount > 0) && !summary.hasModIni && (
            <div className="px-2.5 py-1.5 rounded text-[10px] font-mono-hud border bg-[#3d2e10]/70 border-[#f4c76c]/45 text-[#fde6a8]">
              mod.ini yüklenmedi — yüksek çözünürlüklü görseller doğru ölçeklenmeyebilir.
            </div>
          )}

          {/* Custom Maps List */}
          {summary.maps.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-widest text-[#9aa898] mb-1">
                Yüklü Haritalar ({summary.maps.length})
              </div>
              <div className="max-h-[140px] overflow-y-auto space-y-1 pr-0.5">
                {summary.maps.map((m) => {
                  const active = m.id === selectedMapId;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between px-2 py-1 rounded border text-xs ${
                        active
                          ? 'bg-[#b85d19]/25 border-[#e07d2a] text-white'
                          : 'bg-black/40 border-white/10 text-[#d0d9ce]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold truncate">{m.name}</div>
                        <div className="text-[9px] font-mono-hud text-[#9aa898] truncate">
                          {m.fileName} · {m.polys} poly
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMap(m.id);
                          onClose?.();
                        }}
                        className="ml-2 px-2 py-0.5 rounded bg-black/50 border border-white/20 text-[10px] font-mono-hud text-[#f4c76c] hover:border-[#f4c76c] cursor-pointer shrink-0"
                      >
                        {active ? 'SEÇİLİ' : 'SEÇ'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer info & clear */}
          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px] font-mono-hud text-[#8d9c8c]">
            <span>
              Toplam: {summary.totalFiles} dosya ({formatBytes(summary.totalBytes)})
            </span>
            {summary.totalFiles > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="px-2 py-0.5 rounded bg-[#4d1818]/65 border border-[#ef4444]/40 text-[#ffb5b5] hover:border-[#ef4444] cursor-pointer"
              >
                Tümünü Temizle
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const StatCell: React.FC<{ label: string; value: number | string }> = ({ label, value }) => (
  <div className="rounded bg-black/45 border border-white/10 py-1 px-1">
    <div className="text-xs font-bold text-[#f4c76c]">{value}</div>
    <div className="text-[9px] text-[#8d9c8c] uppercase">{label}</div>
  </div>
);
