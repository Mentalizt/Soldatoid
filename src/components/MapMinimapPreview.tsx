import React, { useEffect, useState } from 'react';
import { onAssetPackChange } from '../game/assetPack';
import type { MapDef, PolyType } from '../game/types';

const THUMB_WIDTH = 240;
const THUMB_HEIGHT = 104;
const THUMB_CACHE = new Map<string, string>();
let cacheEpoch = 0;

onAssetPackChange(() => {
  THUMB_CACHE.clear();
  cacheEpoch++;
});

function isBackgroundPoly(t: PolyType): boolean {
  return t === 'backgroundWall' || t === 'backgroundTransition';
}

function getPolyColor(type: PolyType, fill: string): string {
  if (type === 'deadly' || type === 'bloodyDeadly' || type === 'lava') {
    return '#b83222';
  }
  if (type === 'ice') {
    return '#6ca8c8';
  }
  if (type === 'bouncy') {
    return '#5e8f3c';
  }
  if (type === 'onlyBullets') {
    return 'rgba(130, 148, 128, 0.45)';
  }
  if (type === 'onlyPlayers') {
    return 'rgba(176, 146, 98, 0.55)';
  }
  if (isBackgroundPoly(type)) {
    return 'rgba(42, 52, 46, 0.45)';
  }
  if (fill && fill !== '#000000' && fill !== 'rgba(0,0,0,0)') {
    return fill;
  }
  return '#748678';
}

export function renderMapMinimapDataUrl(map: MapDef): string | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${cacheEpoch}:${map.id}:${map.width}x${map.height}:${map.polys.length}`;
  const cached = THUMB_CACHE.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, THUMB_HEIGHT);
  grad.addColorStop(0, map.theme.skyTop || '#12181c');
  grad.addColorStop(1, map.theme.skyBottom || '#090c0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);

  const ox = map.minX ?? 0;
  const oy = map.minY ?? 0;
  const w = Math.max(1, map.width);
  const h = Math.max(1, map.height);
  const sx = THUMB_WIDTH / w;
  const sy = THUMB_HEIGHT / h;

  // Draw background polygons first, then foreground polygons like the in-game minimap
  for (let pass = 0; pass < 2; pass++) {
    const drawBg = pass === 0;
    for (const poly of map.polys) {
      if (poly.hidden || poly.points.length < 3) continue;
      const bg = isBackgroundPoly(poly.type);
      if (bg !== drawBg) continue;
      ctx.beginPath();
      for (let i = 0; i < poly.points.length; i++) {
        const pt = poly.points[i];
        if (i === 0) ctx.moveTo((pt.x - ox) * sx, (pt.y - oy) * sy);
        else ctx.lineTo((pt.x - ox) * sx, (pt.y - oy) * sy);
      }
      ctx.closePath();
      ctx.fillStyle = getPolyColor(poly.type, poly.fill);
      ctx.fill();
      if (!bg) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
  }

  // Flag markers (Alpha / Bravo / Center / Rambo)
  const markers: { x: number; y: number; color: string }[] = [];
  if (map.flagSpawns.alpha) markers.push({ ...map.flagSpawns.alpha, color: '#ff3838' });
  if (map.flagSpawns.bravo) markers.push({ ...map.flagSpawns.bravo, color: '#3b7cff' });
  if (map.flagSpawns.center) markers.push({ ...map.flagSpawns.center, color: '#ffe040' });
  if (map.flagSpawns.rambo) markers.push({ ...map.flagSpawns.rambo, color: '#ffffff' });

  for (const mk of markers) {
    ctx.fillStyle = mk.color;
    ctx.fillRect((mk.x - ox) * sx - 2.5, (mk.y - oy) * sy - 2.5, 5, 5);
  }

  try {
    const url = canvas.toDataURL('image/png');
    THUMB_CACHE.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

interface MapMinimapPreviewProps {
  map: MapDef;
  className?: string;
}

export const MapMinimapPreview: React.FC<MapMinimapPreviewProps> = ({ map, className = '' }) => {
  const [src, setSrc] = useState<string | null>(() => renderMapMinimapDataUrl(map));

  useEffect(() => {
    setSrc(renderMapMinimapDataUrl(map));
  }, [map.id, map.polys.length, map.width, map.height]);

  if (!src) {
    return (
      <div
        className={className}
        style={{
          background: `linear-gradient(180deg, ${map.theme.skyTop} 0%, ${map.theme.skyBottom} 100%)`,
        }}
      />
    );
  }

  return (
    <img
      src={src}
      alt={map.name}
      draggable={false}
      className={`block w-full h-full object-fill ${className}`}
    />
  );
};
