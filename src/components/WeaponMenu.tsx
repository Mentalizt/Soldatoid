import React, { useEffect, useState } from 'react';
import { getInterfaceGunSprite } from '../game/assetPack';
import type { WeaponId } from '../game/types';
import { getWeaponDef, PRIMARY_WEAPON_IDS, SECONDARY_WEAPON_IDS } from '../game/weapons';
import { SpriteIcon } from './SpriteIcon';

interface WeaponMenuProps {
  primaryId: WeaponId;
  secondaryId: WeaponId;
  realistic: boolean;
  onConfirm: (primary: WeaponId, secondary: WeaponId) => void;
  onClose: () => void;
}

export const WeaponMenu: React.FC<WeaponMenuProps> = ({
  primaryId,
  secondaryId,
  realistic,
  onConfirm,
  onClose,
}) => {
  const [selectedPrimary, setSelectedPrimary] = useState<WeaponId>(primaryId);
  const [selectedSecondary, setSelectedSecondary] = useState<WeaponId>(secondaryId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
        e.preventDefault();
        onConfirm(selectedPrimary, selectedSecondary);
        return;
      }
      if (e.code.startsWith('Digit')) {
        const digit = parseInt(e.code.replace('Digit', ''), 10);
        const idx = digit === 0 ? 9 : digit - 1;
        const wId = PRIMARY_WEAPON_IDS[idx];
        if (wId) {
          e.preventDefault();
          setSelectedPrimary(wId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPrimary, selectedSecondary, onConfirm]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="soldat-panel w-full max-w-[680px] max-h-[96dvh] flex flex-col rounded-md overflow-hidden">
        <div className="px-3 py-2 sm:px-5 sm:py-3 border-b border-white/10 flex items-center justify-between bg-black/35 shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-[#f0ede0]">
              Weapons
            </h2>
            <span className="text-[9px] sm:text-[10px] font-mono-hud px-1 py-0.5 rounded bg-white/10 text-[#b7c4b4]">
              {realistic ? 'REAL' : 'NORM'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-mono-hud text-[#9aa898] hover:text-white cursor-pointer"
          >
            [X]
          </button>
        </div>

        <div className="p-2 sm:p-4 grid grid-cols-2 gap-2 sm:gap-4 overflow-y-auto">
          {/* Primary Column */}
          <div>
            <div className="text-[9px] sm:text-[10px] font-mono-hud uppercase tracking-widest text-[#e07d2a] mb-1 sm:mb-2">
              Primary (1–0)
            </div>
            <div className="space-y-0.5 sm:space-y-1 max-h-[240px] sm:max-h-[300px] overflow-y-auto pr-0.5">
              {PRIMARY_WEAPON_IDS.map((id, idx) => {
                const w = getWeaponDef(id, realistic);
                const selected = selectedPrimary === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedPrimary(id)}
                    onDoubleClick={() => onConfirm(id, selectedSecondary)}
                    className={`w-full px-3 py-1.5 rounded flex items-center justify-between text-left border text-xs cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#b85d19]/35 border-[#e07d2a] text-white'
                        : 'bg-black/35 border-white/10 text-[#cbd4c8] hover:border-white/28'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-hud text-[10px] text-[#8d9c8c] w-4 shrink-0">
                        {(idx + 1) % 10}
                      </span>
                      <SpriteIcon sprite={getInterfaceGunSprite(id)} width={28} height={14} className="shrink-0" />
                      <span className="font-bold truncate">{w.name}</span>
                    </span>
                    <span className="font-mono-hud text-[10px] text-[#9aa898] shrink-0">
                      {w.ammo} rd
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Secondary Column + Preview */}
          <div className="flex flex-col justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono-hud uppercase tracking-widest text-[#7fb8e0] mb-2">
                Secondary Weapons
              </div>
              <div className="space-y-1">
                {SECONDARY_WEAPON_IDS.map((id) => {
                  const w = getWeaponDef(id, realistic);
                  const selected = selectedSecondary === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedSecondary(id)}
                      className={`w-full px-3 py-1.5 rounded flex items-center justify-between text-left border text-xs cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#2a5e8f]/45 border-[#7fb8e0] text-white'
                          : 'bg-black/35 border-white/10 text-[#cbd4c8] hover:border-white/28'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <SpriteIcon sprite={getInterfaceGunSprite(id)} width={24} height={14} className="shrink-0" />
                        <span className="font-bold truncate">{w.name}</span>
                      </span>
                      <span className="font-mono-hud text-[10px] text-[#9aa898] shrink-0">
                        {id === 'knife' ? 'MELEE' : `${w.ammo} rd`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="px-3 py-2 sm:px-5 sm:py-3 border-t border-white/10 flex items-center justify-end gap-2 bg-black/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="soldat-btn px-4 py-1.5 rounded text-xs font-bold uppercase tracking-wider text-[#cbd4c8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedPrimary, selectedSecondary)}
            className="soldat-btn-primary px-5 py-1.5 rounded text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            Equip Now
          </button>
        </div>
      </div>
    </div>
  );
};
