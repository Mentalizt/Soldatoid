import React, { useEffect, useRef } from 'react';

interface SpriteIconProps {
  sprite: HTMLImageElement | HTMLCanvasElement | null;
  width?: number;
  height?: number;
  className?: string;
  stretch?: boolean;
}

export const SpriteIcon: React.FC<SpriteIconProps> = ({
  sprite,
  width = 48,
  height = 20,
  className = '',
  stretch = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (!sprite) return;
    const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
    const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
    if (sw <= 0 || sh <= 0) return;
    if (stretch) {
      ctx.drawImage(sprite, 0, 0, width, height);
      return;
    }
    const scale = Math.min(width / sw, height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(sprite, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
  }, [sprite, width, height, stretch]);

  if (!sprite) return null;

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className}
      aria-hidden="true"
    />
  );
};

interface SpriteBarProps {
  sprite: HTMLImageElement | HTMLCanvasElement | null;
  ratio: number;
  width: number;
  height: number;
  leftAlign?: boolean;
  className?: string;
}

/**
 * Exact OpenSoldat RenderBar (client/InterfaceGraphics.pas:529-573):
 * crops the texture horizontally via source rectangle so bar patterns never stretch.
 */
export const SpriteBar: React.FC<SpriteBarProps> = ({
  sprite,
  ratio,
  width,
  height,
  leftAlign = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clamped = Math.max(0, Math.min(1, ratio));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    if (!sprite || clamped <= 0.001) return;
    const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
    const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
    if (sw <= 0 || sh <= 0) return;

    const srcW = sw * clamped;
    const dstW = width * clamped;
    if (leftAlign) {
      ctx.drawImage(sprite, 0, 0, srcW, sh, 0, 0, dstW, height);
    } else {
      const srcX = sw * (1 - clamped);
      const dstX = width * (1 - clamped);
      ctx.drawImage(sprite, srcX, 0, srcW, sh, dstX, 0, dstW, height);
    }
  }, [sprite, clamped, width, height, leftAlign]);

  if (!sprite) return null;

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className}
      aria-hidden="true"
    />
  );
};
