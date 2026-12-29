import React, { useEffect, useRef, useState } from 'react';
import { onAssetPackChange } from '../game/assetPack';
import { renderPlayerPreview } from '../game/renderer';
import type { WeaponId } from '../game/types';

interface PlayerPreviewProps {
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  jetColor: string;
  hairStyle: number;
  chainStyle: number;
  headStyle: 'helmet' | 'hat' | 'none';
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
}

export const PlayerPreview: React.FC<PlayerPreviewProps> = (props) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasSprites, setHasSprites] = useState(true);
  const [assetRev, setAssetRev] = useState(0);

  useEffect(() => {
    return onAssetPackChange(() => setAssetRev((r) => r + 1));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 96;
    const h = 96;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const drew = renderPlayerPreview(ctx, w, h, props);
    setHasSprites(drew);
  }, [
    assetRev,
    props.shirtColor,
    props.pantsColor,
    props.skinColor,
    props.hairColor,
    props.jetColor,
    props.hairStyle,
    props.chainStyle,
    props.headStyle,
    props.primaryWeapon,
    props.secondaryWeapon,
  ]);

  return (
    <div
      className={
        hasSprites
          ? 'w-24 h-24 shrink-0 bg-black/50 border border-white/15 flex items-center justify-center'
          : 'hidden'
      }
    >
      <canvas ref={canvasRef} className="w-24 h-24 block" />
    </div>
  );
};
