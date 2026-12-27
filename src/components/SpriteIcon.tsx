import React, { useEffect, useRef } from 'react';

interface SpriteIconProps {
  sprite: HTMLImageElement | HTMLCanvasElement | null;
  width?: number;
  height?: number;
  className?: string;
}

export const SpriteIcon: React.FC<SpriteIconProps> = ({
  sprite,
  width = 48,
  height = 20,
  className = '',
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
    const scale = Math.min(width / sw, height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(sprite, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
  }, [sprite, width, height]);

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
