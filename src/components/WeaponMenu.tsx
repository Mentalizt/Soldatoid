import React, { useEffect, useState } from 'react';
import { getInterfaceGunSprite, getInterfaceSprite, onAssetPackChange } from '../game/assetPack';
import type { WeaponId } from '../game/types';
import { getWeaponDef, PRIMARY_WEAPON_IDS, SECONDARY_WEAPON_IDS } from '../game/weapons';
import { SpriteIcon } from './SpriteIcon';

interface WeaponMenuProps {
  primaryId: WeaponId;
  secondaryId: WeaponId;
  realistic: boolean;
  disabledWeapons?: WeaponId[];
  onConfirm: (primary: WeaponId, secondary: WeaponId) => void;
  onClose: () => void;
}

const WEAPON_MENU_DATA_URL_CACHE = new WeakMap<HTMLCanvasElement, string>();

function getSpriteDataUrl(sprite: HTMLImageElement | HTMLCanvasElement | null): string | null {
  if (!sprite) return null;
  if (sprite instanceof HTMLImageElement) return sprite.src || null;
  const cached = WEAPON_MENU_DATA_URL_CACHE.get(sprite);
  if (cached !== undefined) return cached || null;
  try {
    const url = sprite.toDataURL();
    WEAPON_MENU_DATA_URL_CACHE.set(sprite, url);
    return url;
  } catch {
    return null;
  }
}

export const WeaponMenu: React.FC<WeaponMenuProps> = ({
  primaryId,
  secondaryId,
  realistic,
  disabledWeapons = [],
  onConfirm,
  onClose,
}) => {
  const disabledSet = new Set(disabledWeapons);
  const firstPrimary = PRIMARY_WEAPON_IDS.find((w) => !disabledSet.has(w)) ?? primaryId;
  const firstSecondary = SECONDARY_WEAPON_IDS.find((w) => !disabledSet.has(w)) ?? secondaryId;
  const [selectedPrimary, setSelectedPrimary] = useState<WeaponId>(
    disabledSet.has(primaryId) ? firstPrimary : primaryId
  );
  const [selectedSecondary, setSelectedSecondary] = useState<WeaponId>(
    disabledSet.has(secondaryId) ? firstSecondary : secondaryId
  );
  const [, setAssetRev] = useState(0);

  useEffect(() => {
    return onAssetPackChange(() => setAssetRev((r) => r + 1));
  }, []);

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
        if (wId && !disabledWeapons.includes(wId)) {
          e.preventDefault();
          setSelectedPrimary(wId);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPrimary, selectedSecondary, onConfirm, disabledWeapons]);

  const textShadowStyle: React.CSSProperties = {
    textShadow: '1px 1px 0 rgba(0,0,0,0.95)',
  };

  const backSpriteUrl = getSpriteDataUrl(getInterfaceSprite(['back']));
  const panelStyle: React.CSSProperties | undefined = backSpriteUrl
    ? {
        backgroundImage: `url("${backSpriteUrl}")`,
        backgroundSize: '100% 100%',
      }
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:items-start sm:justify-start sm:pl-[5.5%] sm:pt-[14%] [@media(max-height:560px)]:items-center [@media(max-height:560px)]:justify-start [@media(max-height:560px)]:pl-3 [@media(max-height:560px)]:pt-1 [@media(max-height:560px)]:pb-1 p-2 [@media(max-height:560px)]:p-1 bg-black/40 sm:bg-transparent pointer-events-auto">
      {/* OpenSoldat LimboMenu (GameMenus.pas:160-170, InterfaceGraphics.pas:652-711) */}
      <div
        className="w-full max-w-[300px] sm:w-[270px] [@media(max-height:560px)]:w-[440px] [@media(max-height:560px)]:max-w-[92vw] max-h-[96dvh] flex flex-col bg-black/74 border border-white/20 font-mono-hud px-3 py-2.5 [@media(max-height:560px)]:px-2.5 [@media(max-height:560px)]:py-1.5 overflow-y-auto"
        style={panelStyle}
      >
        <div className="flex items-center justify-between mb-1.5 pb-1 [@media(max-height:560px)]:mb-1 [@media(max-height:560px)]:pb-0.5 border-b border-white/15">
          <span className="text-[11px] [@media(max-height:560px)]:text-[10px] font-bold text-[#eaeaea]" style={textShadowStyle}>
            Primary Weapon:
          </span>
          <div className="flex items-center gap-2">
            {realistic && (
              <span className="text-[9px] text-[#cc5e5e] uppercase font-bold" style={textShadowStyle}>
                Realistic
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-[10px] text-[#b0bcb0] hover:text-white cursor-pointer"
              style={textShadowStyle}
            >
              [ESC]
            </button>
          </div>
        </div>

        <div className="flex flex-col [@media(max-height:560px)]:grid [@media(max-height:560px)]:grid-cols-2 [@media(max-height:560px)]:gap-x-2 [@media(max-height:560px)]:gap-y-[1px]">
          {PRIMARY_WEAPON_IDS.map((id, idx) => {
            const w = getWeaponDef(id, realistic);
            const isDisabled = disabledSet.has(id);
            const selected = selectedPrimary === id && !isDisabled;
            return (
              <button
                key={id}
                type="button"
                disabled={isDisabled}
                onClick={() => !isDisabled && setSelectedPrimary(id)}
                onDoubleClick={() => !isDisabled && onConfirm(id, selectedSecondary)}
                className={`flex items-center gap-2 [@media(max-height:560px)]:gap-1.5 py-[3px] [@media(max-height:560px)]:py-[2px] px-1 text-left transition-transform ${
                  isDisabled ? 'opacity-30 cursor-not-allowed line-through' : 'cursor-pointer hover:translate-x-[1px] hover:-translate-y-[1px]'
                }`}
                style={{
                  color: selected ? '#37a537' : '#ffffff',
                  ...textShadowStyle,
                }}
              >
                <span className="w-[38px] [@media(max-height:560px)]:w-[30px] flex items-center justify-center shrink-0">
                  <SpriteIcon sprite={getInterfaceGunSprite(id)} width={32} height={13} />
                </span>
                <span className="text-[12px] [@media(max-height:560px)]:text-[10.5px] leading-tight font-bold truncate flex-1">
                  {(idx + 1) % 10} {w.name}
                </span>
                <span className="text-[10px] [@media(max-height:560px)]:text-[9px] opacity-70 shrink-0">{w.ammo}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5 mb-1 pt-1.5 [@media(max-height:560px)]:mt-1 [@media(max-height:560px)]:mb-0.5 [@media(max-height:560px)]:pt-1 border-t border-white/15">
          <span className="text-[11px] [@media(max-height:560px)]:text-[10px] font-bold text-[#d6d6d6]" style={textShadowStyle}>
            Secondary Weapon:
          </span>
        </div>

        <div className="flex flex-col [@media(max-height:560px)]:grid [@media(max-height:560px)]:grid-cols-2 [@media(max-height:560px)]:gap-x-2 [@media(max-height:560px)]:gap-y-[1px]">
          {SECONDARY_WEAPON_IDS.map((id) => {
            const w = getWeaponDef(id, realistic);
            const isDisabled = disabledSet.has(id);
            const selected = selectedSecondary === id && !isDisabled;
            return (
              <button
                key={id}
                type="button"
                disabled={isDisabled}
                onClick={() => !isDisabled && setSelectedSecondary(id)}
                onDoubleClick={() => !isDisabled && onConfirm(selectedPrimary, id)}
                className={`flex items-center gap-2 [@media(max-height:560px)]:gap-1.5 py-[3px] [@media(max-height:560px)]:py-[2px] px-1 text-left transition-transform ${
                  isDisabled ? 'opacity-30 cursor-not-allowed line-through' : 'cursor-pointer hover:translate-x-[1px] hover:-translate-y-[1px]'
                }`}
                style={{
                  color: selected ? '#37a537' : '#ffffff',
                  ...textShadowStyle,
                }}
              >
                <span className="w-[38px] [@media(max-height:560px)]:w-[30px] flex items-center justify-center shrink-0">
                  <SpriteIcon sprite={getInterfaceGunSprite(id)} width={28} height={13} />
                </span>
                <span className="text-[12px] [@media(max-height:560px)]:text-[10.5px] leading-tight font-bold truncate flex-1">{w.name}</span>
                <span className="text-[10px] [@media(max-height:560px)]:text-[9px] opacity-70 shrink-0">{id === 'knife' ? '—' : w.ammo}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 pt-2 [@media(max-height:560px)]:mt-1.5 [@media(max-height:560px)]:pt-1 border-t border-white/15 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 [@media(max-height:560px)]:py-0.5 text-[11px] [@media(max-height:560px)]:text-[10px] bg-black/50 border border-white/20 text-[#d4dcd2] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(selectedPrimary, selectedSecondary)}
            className="soldat-btn-primary px-3.5 py-1 [@media(max-height:560px)]:py-0.5 text-[11px] [@media(max-height:560px)]:text-[10px] font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            Equip
          </button>
        </div>
      </div>
    </div>
  );
};
