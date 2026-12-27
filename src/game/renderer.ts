import {
  getGostekSprite,
  getInterfaceSprite,
  getPoaAnimation,
  getSceneryImage,
  getTextureImage,
  getTexturePattern,
  getWeaponSprite,
} from './assetPack';
import {
  PREDATORALPHA,
  TEAM_COLORS,
  TEAM_SHIRT_ALPHA,
  TEAM_SHIRT_BRAVO,
  TEAM_SHIRT_CHARLIE,
  TEAM_SHIRT_DELTA,
} from './constants';
import { SoldatEngine } from './engine';
import { getPlayerMoveAcc } from './physics';
import type { FlagState, MapPoly, MapSceneryItem, Player, PolyType, Ragdoll, StationaryGun, WeaponDef } from './types';
import { getWeaponDef } from './weapons';

const FALLBACK_BARREL_LENGTH: Record<WeaponDef['id'], number> = {
  eagle: 16, mp5: 20, ak74: 28, steyr: 24, spas12: 26, ruger: 31, m79: 21, barrett: 38,
  m249: 30, minigun: 32, colt: 14, knife: 12, chainsaw: 22, law: 28, bow: 22, bow2: 22,
  flamer: 24, m2: 34, noweapon: 8, fragnade: 6, clusternade: 6, cluster: 5, thrownknife: 12,
};

function isBackgroundPolyType(t: PolyType): boolean {
  return t === 'background' || t === 'backgroundWall' || t === 'backgroundTransition';
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  width: number,
  height: number,
  mouseX: number,
  mouseY: number
): void {
  const { map, camera } = engine;
  const { theme } = map;

  ctx.save();

  // If no .PMS map is loaded yet, keep canvas neutral and blank
  if (!map.id || map.polys.length === 0) {
    ctx.fillStyle = '#0d1013';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  // 1. Authentic .PMS Sky gradient (bgColorTop -> bgColorBottom)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 4. Enter world camera space
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  // Background .PMS scenery (level 0 = behind polys)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 0);
  }

  // Background polys first
  const mapTexImg = getTextureImage(map.textureName);
  const mapTexPattern = getTexturePattern(ctx, map.textureName);
  for (const poly of map.polys) {
    if (isBackgroundPolyType(poly.type)) drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
  }

  // Flag home base pedestals
  if (engine.config.mode === 'ctf' || engine.config.mode === 'inf' || engine.config.mode === 'pm' || engine.config.mode === 'htf') {
    for (const flag of engine.flags) {
      const col = TEAM_COLORS[flag.team];
      ctx.save();
      ctx.strokeStyle = col.primary;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(flag.homeX, flag.homeY, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col.primary;
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.restore();
    }
    // INF Alpha return base ring (Alpha has no flag entity in INF)
    if (engine.config.mode === 'inf' && map.flagSpawns.alpha) {
      const aBase = map.flagSpawns.alpha;
      const col = TEAM_COLORS[1];
      ctx.save();
      ctx.strokeStyle = col.primary;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(aBase.x, aBase.y, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col.primary;
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.restore();
    }
  }

  // Solid foreground polygons
  for (const poly of map.polys) {
    if (!isBackgroundPolyType(poly.type)) drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
  }

  // Middle .PMS scenery (level 1 = over polys, behind soldiers)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 1);
  }

  // Persistent blood & scorch decals
  for (const d of engine.decals) {
    ctx.globalAlpha = d.alpha;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.r, d.r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Pickups
  for (const item of engine.pickups) {
    if (!item.active) continue;
    drawPickup(ctx, item.kind, item.x, item.y);
  }

  // Dropped weapons
  for (const w of engine.droppedWeapons) {
    const def = getWeaponDef(w.weaponId, engine.config.realistic);
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.rot);
    drawWeaponSilhouette(ctx, def, 0, 0, 1);
    ctx.restore();
  }

  // Gostek Ragdolls (Verlet skeleton joints 1..20 with severable limbs, else minimal fallback)
  for (const r of engine.ragdolls) {
    drawRagdoll(ctx, r);
  }

  // Flags (Verlet 4-particle cloth/pole when available)
  for (const flag of engine.flags) {
    drawFlag(ctx, flag, engine.ticks);
  }

  // Soldiers (Gosteks)
  const me = engine.getMyPlayer();
  for (const p of engine.players) {
    if (!p.alive) continue;
    drawSoldier(ctx, p, engine, me);
  }

  // Stationary M2 .50 cal MG turrets
  for (const gun of engine.stationaryGuns) {
    drawStationaryGun(ctx, gun, engine.ticks);
  }

  // Bullets & projectiles
  for (const b of engine.bullets) {
    drawBullet(ctx, b, engine.ticks);
  }

  // Particles & explosions
  for (const pt of engine.particles) {
    const progress = pt.life / pt.maxLife;
    const alpha = pt.alpha * (1 - progress);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);

    if (pt.kind === 'shockwave') {
      const r = pt.size * (0.2 + progress * 0.9);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1, 6 * (1 - progress));
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'flash') {
      const r = pt.size * (1 - progress * 0.35);
      const grad = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#ffda78');
      grad.addColorStop(1, 'rgba(255, 130, 30, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'shell' || pt.kind === 'clip') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot ?? 0);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'clip') {
        ctx.fillRect(-pt.size * 0.7, -pt.size * 1.1, pt.size * 1.4, pt.size * 2.2);
      } else {
        ctx.fillRect(-pt.size, -pt.size * 0.45, pt.size * 2, pt.size * 0.9);
      }
    } else if (pt.kind === 'debris' || pt.kind === 'gib') {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot ?? 0);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
    } else if (pt.kind === 'smoke' || pt.kind === 'fire' || pt.kind === 'jet') {
      const sz = pt.kind === 'smoke' ? pt.size * (0.75 + progress * 1.1) : pt.size * (1 - progress * 0.4);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, sz, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Weather drops (rain / snow / ash)
  if (theme.weather !== 'none') {
    ctx.save();
    for (const d of engine.weatherDrops) {
      if (theme.weather === 'rain') {
        ctx.strokeStyle = 'rgba(186, 218, 240, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.drift * 1.2, d.y - d.len);
        ctx.stroke();
      } else if (theme.weather === 'snow') {
        ctx.fillStyle = 'rgba(240, 248, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.len, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 215, 165, 0.35)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.len * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Foreground .PMS scenery (level 2 = in front of players & bullets)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 2);
  }

  ctx.restore(); // exit world camera space

  // Offscreen arrows for flags, Rambo bow, and teammates during team play (InterfaceGraphics.pas)
  if (engine.phase === 'playing' && me) {
    drawOffscreenIndicators(ctx, engine, width, height, me);
  }

  // Minimap
  if (engine.phase === 'playing' && engine.config.showMinimap) {
    drawMinimap(ctx, engine, width, height);
  }

  // Custom dynamic OpenSoldat crosshair (desktop mouse only; touch uses directional world-space reticle)
  if (engine.phase === 'playing' && !engine.weaponMenuOpen && !engine.touchMode && me) {
    drawCrosshair(
      ctx,
      me,
      mouseX,
      mouseY,
      engine.config.realistic,
      engine.cursorText,
      engine.cursorFriendly
    );
  }

  ctx.restore();
}


const SCENERY_TINT_CACHE = new Map<string, HTMLCanvasElement>();

function getTintedSprite(
  img: HTMLImageElement | HTMLCanvasElement,
  key: string,
  color: string,
  w: number,
  h: number
): HTMLImageElement | HTMLCanvasElement {
  if (!color || color === 'rgb(255, 255, 255)' || color === '#ffffff') return img;
  const cacheKey = `${key}|${color}|${w}x${h}`;
  const cached = SCENERY_TINT_CACHE.get(cacheKey);
  if (cached) return cached;
  if (SCENERY_TINT_CACHE.size > 240) SCENERY_TINT_CACHE.clear();
  try {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w));
    off.height = Math.max(1, Math.round(h));
    const octx = off.getContext('2d');
    if (!octx) return img;
    octx.drawImage(img, 0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'multiply';
    octx.fillStyle = color;
    octx.fillRect(0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(img, 0, 0, off.width, off.height);
    SCENERY_TINT_CACHE.set(cacheKey, off);
    return off;
  } catch {
    return img;
  }
}

function tintSprite(
  img: HTMLImageElement | HTMLCanvasElement | null,
  key: string,
  color: string
): HTMLImageElement | HTMLCanvasElement | null {
  if (!img) return null;
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (w <= 0 || h <= 0) return img;
  return getTintedSprite(img, key, color, w, h);
}

function drawSceneryLayer(
  ctx: CanvasRenderingContext2D,
  scenery: MapSceneryItem[],
  level: number
): void {
  for (const item of scenery) {
    if (item.level !== level) continue;
    const img = getSceneryImage(item.name);
    if (!img) continue;
    const w = item.width || (img instanceof HTMLImageElement ? img.naturalWidth : img.width);
    const h = item.height || (img instanceof HTMLImageElement ? img.naturalHeight : img.height);
    if (w <= 0 || h <= 0) continue;

    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(-item.rotation);
    ctx.scale(item.scaleX, item.scaleY);
    ctx.globalAlpha = item.alpha;
    const sprite = getTintedSprite(img, item.name, item.color, w, h);
    ctx.drawImage(sprite, 0, 0, w, h);
    ctx.restore();
  }
}

function computeUvMatrix(
  pts: { x: number; y: number }[],
  uvs: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }],
  texW: number,
  texH: number
): DOMMatrix | null {
  if (typeof DOMMatrix === 'undefined' || texW <= 0 || texH <= 0) return null;
  const u0 = uvs[0].x * texW;
  const v0 = uvs[0].y * texH;
  const du1 = uvs[1].x * texW - u0;
  const dv1 = uvs[1].y * texH - v0;
  const du2 = uvs[2].x * texW - u0;
  const dv2 = uvs[2].y * texH - v0;

  const det = du1 * dv2 - dv1 * du2;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-4) return null;

  const dx1 = pts[1].x - pts[0].x;
  const dy1 = pts[1].y - pts[0].y;
  const dx2 = pts[2].x - pts[0].x;
  const dy2 = pts[2].y - pts[0].y;

  const a = (dx1 * dv2 - dx2 * dv1) / det;
  const c = (dx2 * du1 - dx1 * du2) / det;
  const b = (dy1 * dv2 - dy2 * dv1) / det;
  const d = (dy2 * du1 - dy1 * du2) / det;
  const e = pts[0].x - a * u0 - c * v0;
  const f = pts[0].y - b * u0 - d * v0;

  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) {
    return null;
  }
  return new DOMMatrix([a, b, c, d, e, f]);
}

function drawPolygon(
  ctx: CanvasRenderingContext2D,
  poly: MapPoly,
  texturePattern?: CanvasPattern | null,
  textureImg?: HTMLImageElement | HTMLCanvasElement | null
): void {
  if (poly.hidden) return;
  const pts = poly.points;
  if (pts.length < 3) return;

  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of pts) {
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();

  if (texturePattern && !isBackgroundPolyType(poly.type)) {
    if (poly.uvs && pts.length === 3 && textureImg && typeof texturePattern.setTransform === 'function') {
      const tw = textureImg instanceof HTMLImageElement ? textureImg.naturalWidth : textureImg.width;
      const th = textureImg instanceof HTMLImageElement ? textureImg.naturalHeight : textureImg.height;
      const m = computeUvMatrix(pts, poly.uvs, tw, th);
      texturePattern.setTransform(m ?? undefined);
    } else if (typeof texturePattern.setTransform === 'function') {
      texturePattern.setTransform(undefined);
    }
    ctx.fillStyle = texturePattern;
    ctx.fill();
    if (poly.vertexColors && pts.length === 3) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.72;
      const g = ctx.createLinearGradient(pts[0].x, pts[0].y, (pts[1].x + pts[2].x) * 0.5, (pts[1].y + pts[2].y) * 0.5);
      g.addColorStop(0, poly.vertexColors[0]);
      g.addColorStop(0.55, poly.vertexColors[1]);
      g.addColorStop(1, poly.vertexColors[2]);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  } else if (poly.vertexColors && pts.length === 3) {
    const g = ctx.createLinearGradient(pts[0].x, pts[0].y, (pts[1].x + pts[2].x) * 0.5, (pts[1].y + pts[2].y) * 0.5);
    g.addColorStop(0, poly.vertexColors[0]);
    g.addColorStop(0.55, poly.vertexColors[1]);
    g.addColorStop(1, poly.vertexColors[2]);
    ctx.fillStyle = g;
    ctx.fill();
  } else if (poly.shade && !isBackgroundPolyType(poly.type)) {
    const g = ctx.createLinearGradient(0, minY, 0, maxY);
    g.addColorStop(0, poly.fill);
    g.addColorStop(1, poly.shade);
    ctx.fillStyle = g;
    ctx.fill();
  } else {
    ctx.fillStyle = poly.fill;
    ctx.fill();
  }

  if (isBackgroundPolyType(poly.type)) return;

  // Crisp subtle edge only when no texture is loaded (or special interactive poly hint)
  if (!texturePattern) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (
    poly.type === 'bouncy' ||
    poly.type === 'regenerates' ||
    poly.type === 'hurts' ||
    poly.type === 'lava' ||
    poly.type === 'hurtFlaggers' ||
    poly.type === 'explosive' ||
    poly.type === 'deadly' ||
    poly.type === 'bloodyDeadly' ||
    poly.type === 'ice'
  ) {
    ctx.strokeStyle =
      poly.type === 'ice'
        ? 'rgba(200, 240, 255, 0.55)'
        : poly.type === 'bouncy'
          ? 'rgba(77, 224, 255, 0.65)'
          : poly.type === 'regenerates'
            ? 'rgba(88, 232, 120, 0.65)'
            : poly.type === 'explosive'
              ? 'rgba(255, 157, 46, 0.65)'
              : 'rgba(255, 85, 51, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function drawPickup(
  ctx: CanvasRenderingContext2D,
  kind: string,
  x: number,
  y: number
): void {
  ctx.save();
  ctx.translate(x, y);

  // Use authentic interface-gfx sprite if loaded
  const keys =
    kind === 'medkit' ? ['medikit', 'medkit']
      : kind === 'vest' ? ['vest']
        : kind === 'grenades' ? ['grenade', 'grenades']
          : kind === 'clusters' ? ['cluster', 'clusters']
            : kind === 'berserker' ? ['berserker', 'berzerker']
              : kind === 'predator' ? ['predator']
                : kind === 'flamegod' ? ['flamegod']
                  : kind === 'bow' ? ['bow', 'rambobow']
                    : [];
  const sprite = getInterfaceSprite(keys);
  if (sprite) {
    const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
    const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
    if (sw > 0 && sh > 0) {
      const scale = Math.min(22 / sw, 22 / sh);
      ctx.drawImage(sprite, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);
      ctx.restore();
      return;
    }
  }

  // Minimal neutral marker when interface-gfx sprite is not uploaded
  const label =
    kind === 'medkit' ? '+' : kind === 'vest' ? 'V' : kind === 'grenades' ? 'G'
      : kind === 'clusters' ? 'C' : kind === 'berserker' ? 'B' : kind === 'predator' ? 'P'
        : kind === 'flamegod' ? 'F' : 'R';
  ctx.fillStyle = 'rgba(20,24,28,0.75)';
  ctx.strokeStyle = 'rgba(220,228,220,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2f5f0';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, 3.5);

  ctx.restore();
}

function drawImgCentered(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  maxDim: number,
  facing = 1,
  rot = 0
): void {
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (iw <= 0 || ih <= 0) return;
  const sc = maxDim / Math.max(iw, ih);
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  ctx.scale(facing, 1);
  ctx.drawImage(img, (-iw * sc) / 2, (-ih * sc) / 2, iw * sc, ih * sc);
  ctx.restore();
}

function drawLimbSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement | null,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  fallbackColor: string,
  lineWidth = 1.6
): boolean {
  if (img) {
    const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
    const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
    if (iw > 0 && ih > 0) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(4, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      const sc = len / iw;
      ctx.save();
      ctx.translate((x1 + x2) * 0.5, (y1 + y2) * 0.5);
      ctx.rotate(ang);
      ctx.drawImage(img, -len * 0.5, (-ih * sc) * 0.5, len, ih * sc);
      ctx.restore();
      return true;
    }
  }
  ctx.strokeStyle = fallbackColor;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  return false;
}

function drawRagdoll(ctx: CanvasRenderingContext2D, r: Ragdoll): void {
  const alpha = Math.min(1, (r.maxLife - r.life) / 90);
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const dir = r.facing;
  const teamHelmCol =
    r.team === 1
      ? TEAM_SHIRT_ALPHA
      : r.team === 2
        ? TEAM_SHIRT_BRAVO
        : r.team === 3
          ? TEAM_SHIRT_CHARLIE
          : r.team === 4
            ? TEAM_SHIRT_DELTA
            : r.shirtColor;
  const thighImg = tintSprite(getGostekSprite(['udo', 'thigh']), 'udo', r.pantsColor);
  const calfImg = tintSprite(getGostekSprite(['lydka', 'calf']), 'lydka', r.pantsColor);
  const torsoImg = tintSprite(getGostekSprite(['klata', 'chest', 'torso']), 'klata', r.shirtColor);
  const headImg = getGostekSprite(['glowa', 'head', 'gostek-head']);
  const helmImg =
    r.helmetOn && r.headStyle === 'helmet'
      ? tintSprite(getGostekSprite(['helm', 'helmet']), 'helm', teamHelmCol)
      : r.helmetOn && r.headStyle === 'hat'
        ? tintSprite(getGostekSprite(['kapelusz', 'hat']), 'kapelusz', teamHelmCol)
        : null;
  const armImg = tintSprite(getGostekSprite(['ramie', 'upperarm']), 'ramie', r.shirtColor);
  const foreImg = tintSprite(getGostekSprite(['przedramie', 'forearm']), 'przedramie', r.shirtColor);

  const sk = r.skeleton;
  if (sk && sk.pos.length > 20) {
    const p = sk.pos;
    const cActive = (idx: number) => sk.constraints[idx]?.active ?? true;

    // Legs (constraints: 1=L shin, 2=L thigh, 3=R shin, 4=R thigh)
    drawLimbSprite(ctx, calfImg, p[1].x, p[1].y, p[3].x, p[3].y, r.pantsColor, 1.6);
    if (cActive(2)) drawLimbSprite(ctx, thighImg, p[3].x, p[3].y, p[5].x, p[5].y, r.pantsColor, 1.8);
    drawLimbSprite(ctx, calfImg, p[2].x, p[2].y, p[4].x, p[4].y, r.pantsColor, 1.6);
    if (cActive(4)) drawLimbSprite(ctx, thighImg, p[4].x, p[4].y, p[6].x, p[6].y, r.pantsColor, 1.8);

    // Torso
    const tx = (p[5].x + p[6].x + p[9].x) / 3;
    const ty = (p[5].y + p[6].y + p[9].y) / 3;
    const torsoAng = Math.atan2(p[9].y - (p[5].y + p[6].y) * 0.5, p[9].x - (p[5].x + p[6].x) * 0.5) + Math.PI * 0.5;
    if (torsoImg) {
      drawImgCentered(ctx, torsoImg, tx, ty, 15, dir, torsoAng);
    } else {
      ctx.strokeStyle = r.shirtColor;
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((p[5].x + p[6].x) * 0.5, (p[5].y + p[6].y) * 0.5);
      ctx.lineTo(p[9].x, p[9].y);
      ctx.stroke();
    }

    // Arms (constraints: 21=R upper, 22=R fore, 23=L upper, 24=L fore)
    if (cActive(21)) drawLimbSprite(ctx, armImg, p[16].x, p[16].y, p[13].x, p[13].y, r.shirtColor, 1.5);
    drawLimbSprite(ctx, foreImg, p[13].x, p[13].y, p[15].x, p[15].y, r.shirtColor, 1.4);
    if (cActive(23)) drawLimbSprite(ctx, armImg, p[20].x, p[20].y, p[14].x, p[14].y, r.shirtColor, 1.5);
    drawLimbSprite(ctx, foreImg, p[14].x, p[14].y, p[19].x, p[19].y, r.shirtColor, 1.4);

    // Head (constraint 20 = neck->head)
    if (!r.headLost && cActive(20)) {
      const headAng = Math.atan2(p[12].y - p[9].y, p[12].x - p[9].x) + Math.PI * 0.5;
      if (headImg) {
        drawImgCentered(ctx, headImg, p[12].x, p[12].y, 13, dir, headAng);
        if (helmImg) drawImgCentered(ctx, helmImg, p[12].x, p[12].y - 1.5, 14, dir, headAng);
      } else {
        ctx.strokeStyle = r.skinColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p[12].x, p[12].y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  if (torsoImg || headImg) {
    if (thighImg) drawImgCentered(ctx, thighImg, -8 * dir, 1, 10, dir);
    if (torsoImg) drawImgCentered(ctx, torsoImg, 0, 0, 14, dir);
    if (!r.headLost && headImg) {
      drawImgCentered(ctx, headImg, 12 * dir, 0, 12, dir);
      if (helmImg) drawImgCentered(ctx, helmImg, 12 * dir, -2, 13, dir);
    }
  } else {
    ctx.strokeStyle = r.shirtColor;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * dir, 0);
    ctx.lineTo(7 * dir, 0);
    ctx.moveTo(-4 * dir, 0);
    ctx.lineTo(-16 * dir, 3);
    ctx.moveTo(-4 * dir, 0);
    ctx.lineTo(-15 * dir, -2);
    ctx.moveTo(4 * dir, 0);
    ctx.lineTo(10 * dir, 6);
    ctx.stroke();
    if (!r.headLost) {
      ctx.strokeStyle = r.skinColor;
      ctx.beginPath();
      ctx.arc(12 * dir, 0, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  flag: FlagState,
  _ticks: number
): void {
  const col = TEAM_COLORS[flag.team];
  const specificFlag =
    flag.team === 1
      ? getInterfaceSprite(['flag-alpha', 'flag1'])
      : flag.team === 2
        ? getInterfaceSprite(['flag-bravo', 'flag2'])
        : null;
  const genericFlag = specificFlag ? null : getInterfaceSprite(['flag', 'flaga']);
  const flagSprite = specificFlag ?? (genericFlag ? tintSprite(genericFlag, `flag_${flag.team}`, col.primary) : null);

  const sk = flag.skeleton;
  if (sk && sk.pos.length >= 5) {
    const p1 = sk.pos[1];
    const p2 = sk.pos[2];
    const p3 = sk.pos[3];
    const p4 = sk.pos[4];
    if (flagSprite) {
      const iw = flagSprite instanceof HTMLImageElement ? flagSprite.naturalWidth : flagSprite.width;
      const ih = flagSprite instanceof HTMLImageElement ? flagSprite.naturalHeight : flagSprite.height;
      if (iw > 0 && ih > 0) {
        const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x) + Math.PI * 0.5;
        const sc = 48 / ih;
        ctx.save();
        ctx.translate(p1.x, p1.y);
        ctx.rotate(ang);
        ctx.drawImage(flagSprite, -iw * sc * 0.2, -48, iw * sc, 48);
        ctx.restore();
        return;
      }
    }
    ctx.save();
    ctx.strokeStyle = '#d4d8dc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.fillStyle = col.primary;
    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(flag.x, flag.y);

  if (flagSprite) {
    const iw = flagSprite instanceof HTMLImageElement ? flagSprite.naturalWidth : flagSprite.width;
    const ih = flagSprite instanceof HTMLImageElement ? flagSprite.naturalHeight : flagSprite.height;
    if (iw > 0 && ih > 0) {
      const sc = 48 / ih;
      ctx.drawImage(flagSprite, -iw * sc * 0.2, -48, iw * sc, 48);
      ctx.restore();
      return;
    }
  }

  // Minimal bare pole + flat triangle when interface-gfx flag is not uploaded
  ctx.strokeStyle = '#d4d8dc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -44);
  ctx.stroke();

  ctx.fillStyle = col.primary;
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.lineTo(22, -37);
  ctx.lineTo(0, -30);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawStationaryGun(
  ctx: CanvasRenderingContext2D,
  gun: StationaryGun,
  _ticks: number
): void {
  ctx.save();
  ctx.translate(gun.x, gun.y);

  // Minimal tripod lines
  ctx.strokeStyle = '#4a5258';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(-12, 0);
  ctx.moveTo(0, -24);
  ctx.lineTo(12, 0);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -24);
  ctx.rotate(gun.angle);
  const m2Sprite = getWeaponSprite('m2');
  if (m2Sprite) {
    const sw = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalWidth : m2Sprite.width;
    const sh = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalHeight : m2Sprite.height;
    if (sw > 0 && sh > 0) {
      const targetLen = 36;
      const sc = targetLen / sw;
      ctx.drawImage(m2Sprite, -10, (-sh * sc) * 0.5, targetLen, sh * sc);
    }
  } else {
    // Plain geometric barrel bar when weapons-gfx/m2 sprite is not uploaded
    ctx.fillStyle = gun.overheated ? '#b84b35' : '#3a4248';
    ctx.fillRect(-8, -2.5, 34, 5);
    ctx.strokeStyle = '#8b969e';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-8, -2.5, 34, 5);
  }
  if (gun.muzzleFlash > 0) {
    ctx.fillStyle = '#ffe594';
    ctx.fillRect(26, -2, 8, 4);
  }
  ctx.restore();

  ctx.restore();
}

function getActivePoaName(p: Player): string[] {
  if (p.rolling > 0) return ['roll', 'turlaj', 'przewrot'];
  if (p.prone) return ['lez', 'prone', 'lezenie'];
  if (p.crouching) return ['kuc', 'crouch', 'kucanie'];
  if (p.jetting) return ['jetpack', 'jet', 'skok'];
  if (!p.onGround) return ['skok', 'fall', 'jump', 'powietrze'];
  if (Math.abs(p.vx) > 0.35) return ['biegnij', 'run', 'bieg'];
  return ['stoj', 'stand', 'idle'];
}

function drawSoldier(
  ctx: CanvasRenderingContext2D,
  p: Player,
  engine: SoldatEngine,
  me: Player | undefined
): void {
  const isMe = p.id === engine.myPlayerId;
  const activeSlot = engine.getActiveSlot(p);
  const wDef = getWeaponDef(activeSlot.id, engine.config.realistic);

  ctx.save();
  ctx.translate(p.x, p.y);

  if (p.bonus === 'predator') {
    ctx.globalAlpha = PREDATORALPHA / 255;
  }
  if (p.invulnTimer > 0 && Math.floor(engine.ticks / 4) % 2 === 0) {
    ctx.globalAlpha *= 0.65;
  }

  if (p.rolling > 0 && !p.skeleton) {
    ctx.translate(0, -14);
    ctx.rotate((1 - p.rolling / 22) * Math.PI * 2 * p.rollDir);
    ctx.translate(0, 14);
  }

  const facing = p.facing;
  const crouchDrop = p.prone ? 14 : p.crouching ? 7 : 0;
  const hipY = -12 + crouchDrop * 0.65;
  const torsoY = -19 + crouchDrop * 0.85;
  const shoulderY = p.prone ? -9 : torsoY - 3;
  const headX = p.prone ? facing * 10 : 0;
  const headY = -27 + crouchDrop * 0.8;

  // Sample authentic .POA keyframe animation if user uploaded anims/*.poa
  const poaAnim = getPoaAnimation(getActivePoaName(p));
  const poaFrame =
    poaAnim && poaAnim.frames.length > 0
      ? poaAnim.frames[Math.floor(engine.ticks * 0.25) % poaAnim.frames.length]
      : null;

  // Slung backup weapon on back (only rendered with sprite or minimal bar)
  const backSlot = p.activeSlot === 'primary' ? p.secondary : p.primary;
  if (!p.prone && !(backSlot.id === 'knife' && !p.hasKnife) && getWeaponSprite(backSlot.id)) {
    const backDef = getWeaponDef(backSlot.id, engine.config.realistic);
    ctx.save();
    ctx.translate(-facing * 5, torsoY - 1);
    ctx.rotate(facing === 1 ? -1.15 : Math.PI + 1.15);
    ctx.scale(0.82, 0.82);
    drawWeaponSilhouette(ctx, backDef, -4, 0, facing);
    ctx.restore();
  }

  // Query authentic OpenSoldat gostek-gfx/ sprites & apply player/team tints
  const flashWhite = p.hitFlash > 0;
  const teamHelmColor =
    p.team === 1
      ? TEAM_SHIRT_ALPHA
      : p.team === 2
        ? TEAM_SHIRT_BRAVO
        : p.team === 3
          ? TEAM_SHIRT_CHARLIE
          : p.team === 4
            ? TEAM_SHIRT_DELTA
            : p.shirtColor;
  const pantsTint = flashWhite ? '#ffffff' : p.pantsColor;
  const shirtTint = flashWhite ? '#ffffff' : p.shirtColor;

  const jetSprite = getGostekSprite(['plecak', 'jetpack', 'jet']);
  const thighSprite = tintSprite(getGostekSprite(['udo', 'thigh']), 'udo', pantsTint);
  const calfSprite = tintSprite(getGostekSprite(['lydka', 'calf']), 'lydka', pantsTint);
  const footSprite = getGostekSprite(['stopa', 'foot']);
  const chestSprite = tintSprite(getGostekSprite(['klata', 'chest', 'torso']), 'klata', shirtTint);
  const vestSprite = getGostekSprite(['kamizelka', 'vest']);
  const headSprite = getGostekSprite(['glowa', 'head', 'gostek-head']);
  const helmetSprite = tintSprite(getGostekSprite(['helm', 'helmet']), 'helm', teamHelmColor);
  const hatSprite = tintSprite(getGostekSprite(['kapelusz', 'hat']), 'kapelusz', teamHelmColor);
  const hairSprite = tintSprite(getGostekSprite(['wlosy', 'hair']), 'wlosy', p.hairColor);
  const upperArmSprite = tintSprite(getGostekSprite(['ramie', 'upperarm']), 'ramie', shirtTint);
  const forearmSprite = tintSprite(getGostekSprite(['przedramie', 'forearm']), 'przedramie', shirtTint);
  const handSprite = getGostekSprite(['dlon', 'hand']);

  // Helper to read bounded .POA joint offsets (OpenSoldat Gostek skeleton: 0..19)
  const samplePoa = (idx: number): { x: number; y: number } | null => {
    if (!poaFrame || idx >= poaFrame.length) return null;
    const pt = poaFrame[idx];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
    if (Math.hypot(pt.x, pt.y) > 42) return null;
    return pt;
  };

  const sk = p.skeleton && p.skeleton.pos.length > 20 ? p.skeleton.pos : null;
  const rel = (idx: number) => ({ x: sk![idx].x - p.x, y: sk![idx].y - p.y });

  const poaHip = samplePoa(0);
  const poaChest = samplePoa(8) ?? samplePoa(6);
  const poaHead = samplePoa(11) ?? samplePoa(9);
  const effHipY = sk ? (rel(5).y + rel(6).y) * 0.5 : poaHip ? -12 + poaHip.y : hipY;
  const effTorsoX = sk ? rel(10).x : poaChest ? poaChest.x * facing * 0.45 : 0;
  const effTorsoY = sk ? rel(10).y : poaChest ? -12 + poaChest.y * 0.9 : torsoY;
  const effShoulderY = sk ? rel(16).y : poaChest ? effTorsoY - 3 : shoulderY;
  const effHeadX = sk ? rel(12).x : poaHead && !p.prone ? poaHead.x * facing * 0.5 : headX;
  const effHeadY = sk ? rel(12).y : poaHead && !p.prone ? -14 + poaHead.y * 0.85 : headY;
  const torsoTilt = sk
    ? Math.atan2(rel(9).y - effHipY, rel(9).x - (rel(5).x + rel(6).x) * 0.5) + Math.PI * 0.5
    : poaChest && poaHip
      ? Math.max(-0.45, Math.min(0.45, Math.atan2((poaChest.x - poaHip.x) * facing, Math.max(4, poaHip.y - poaChest.y)) * 0.6))
      : 0;

  // Jetpack sprite behind back
  if (jetSprite) {
    drawImgCentered(ctx, jetSprite, effTorsoX - facing * 7, effTorsoY, 13, facing, torsoTilt);
  }

  // Joint positions (prefer live Verlet/animated Gostek skeleton -> .poa -> procedural fallback)
  const moving = p.onGround && Math.abs(p.vx) > 0.35;
  const phase = p.runCycle;

  const legPoint = (off: number) => {
    if (sk) {
      const h = rel(off === 0 ? 6 : 5);
      const k = rel(off === 0 ? 4 : 3);
      const f = rel(off === 0 ? 2 : 1);
      return { hx: h.x, hy: h.y, kx: k.x, ky: k.y, fx: f.x, fy: f.y };
    }
    if (poaFrame && poaFrame.length >= 16) {
      const idxBase = off === 0 ? 1 : 4;
      const hip = samplePoa(0);
      const knee = samplePoa(idxBase);
      const foot = samplePoa(idxBase + 1);
      if (hip && knee && foot) {
        return {
          hx: hip.x * facing,
          hy: -12 + hip.y,
          kx: knee.x * facing,
          ky: -12 + knee.y,
          fx: foot.x * facing,
          fy: -12 + foot.y,
        };
      }
    }
    if (p.prone) {
      return { hx: -facing * 4, hy: -5, kx: -facing * 10, ky: -5, fx: -facing * 16, fy: -2 };
    }
    const s = moving ? Math.sin(phase + off) * 7 : !p.onGround ? (off === 0 ? 3.5 : -3) : (off === 0 ? 2 : -2);
    const lift = moving ? Math.max(0, Math.cos(phase + off)) * 4 : 0;
    return {
      hx: 0,
      hy: effHipY,
      kx: s * 0.45 + facing * (p.crouching ? 4 : 1.8),
      ky: effHipY + (-2 - lift - effHipY) * 0.52,
      fx: s,
      fy: -2 - lift,
    };
  };

  // Legs (back then front)
  const backLeg = legPoint(Math.PI);
  const frontLeg = legPoint(0);
  const legColor = flashWhite ? '#ffffff' : p.pantsColor;
  for (const leg of [backLeg, frontLeg]) {
    drawLimbSprite(ctx, thighSprite, leg.hx, leg.hy, leg.kx, leg.ky, legColor, 1.8);
    drawLimbSprite(ctx, calfSprite, leg.kx, leg.ky, leg.fx, leg.fy, legColor, 1.6);
    if (footSprite) {
      drawImgCentered(ctx, footSprite, leg.fx + facing * 1.5, leg.fy, 8, facing);
    }
    if (p.jetting) {
      ctx.fillStyle = p.jetColor;
      ctx.fillRect(leg.fx - 1.2, leg.fy + 1.5, 2.4, 4 + Math.random() * 2);
    }
  }

  // Torso (gostek-gfx chest sprite, else bare wireframe spine line)
  if (chestSprite) {
    drawImgCentered(
      ctx,
      chestSprite,
      effTorsoX,
      effTorsoY,
      p.prone ? 18 : 16,
      facing,
      p.prone ? facing * Math.PI * 0.45 : torsoTilt
    );
  } else {
    ctx.strokeStyle = flashWhite ? '#ffffff' : p.shirtColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    if (sk) {
      const hipMidX = (rel(5).x + rel(6).x) * 0.5;
      const neck = rel(9);
      ctx.moveTo(hipMidX, effHipY);
      ctx.lineTo(neck.x, neck.y);
    } else if (p.prone) {
      ctx.moveTo(-facing * 8, -7);
      ctx.lineTo(facing * 6, -9);
    } else {
      ctx.moveTo(0, effHipY);
      ctx.lineTo(effTorsoX, effShoulderY);
    }
    ctx.stroke();
  }

  // Vest sprite (only if uploaded)
  if (p.vest > 0 && vestSprite && !p.prone) {
    drawImgCentered(ctx, vestSprite, effTorsoX, effTorsoY, 15, facing, torsoTilt);
  }

  // Head (gostek-gfx sprites, else plain bare wireframe circle)
  const rawTilt = facing === 1 ? p.aimAngle : p.aimAngle > 0 ? p.aimAngle - Math.PI : p.aimAngle + Math.PI;
  const headTilt = Math.max(-0.42, Math.min(0.42, rawTilt * 0.38));
  ctx.save();
  ctx.translate(effHeadX, effHeadY);
  ctx.rotate(headTilt);

  if (headSprite) {
    drawImgCentered(ctx, headSprite, 0, 0, 14, facing);
  } else {
    ctx.strokeStyle = flashWhite ? '#ffffff' : p.skinColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.helmetOn && p.headStyle === 'helmet' && helmetSprite) {
    drawImgCentered(ctx, helmetSprite, 0, -2, 15, facing);
  } else if (p.helmetOn && p.headStyle === 'hat' && hatSprite) {
    drawImgCentered(ctx, hatSprite, 0, -3.5, 16, facing);
  } else if (hairSprite) {
    drawImgCentered(ctx, hairSprite, 0, -1.5, 14, facing);
  }
  ctx.restore();

  // Aiming arm & active weapon
  const knifeGone = wDef.id === 'knife' && !p.hasKnife;
  ctx.save();
  ctx.translate(effTorsoX, effShoulderY);
  ctx.rotate(p.aimAngle);

  const wLen = FALLBACK_BARREL_LENGTH[wDef.id] ?? 18;

  if (!knifeGone) {
    if (wDef.id === 'eagle') {
      drawWeaponSilhouette(ctx, wDef, 2, -2.5 * facing, facing);
      drawWeaponSilhouette(ctx, wDef, 4, 2.5 * facing, facing);
    } else {
      drawWeaponSilhouette(ctx, wDef, 3, 0, facing);
    }
  }

  const armColor = flashWhite ? '#ffffff' : p.shirtColor;
  drawLimbSprite(ctx, upperArmSprite, 0, 0, 4, 2.5 * facing, armColor, 1.5);
  drawLimbSprite(ctx, forearmSprite, 4, 2.5 * facing, 9, 1 * facing, armColor, 1.4);
  if (handSprite) {
    drawImgCentered(ctx, handSprite, 9, 1 * facing, 6, 1);
  }

  if (p.muzzleFlash > 0 && wDef.bulletStyle !== 'knife' && wDef.bulletStyle !== 'punch' && !knifeGone) {
    ctx.fillStyle = '#ffe594';
    ctx.fillRect(wLen + 3, -2, 8, 4);
  }

  ctx.restore();

  // Teammate name above head in team modes (OpenSoldat never draws floating names on enemies)
  if (!isMe && me && me.team !== 0 && p.team === me.team && engine.config.showNames && p.bonus !== 'predator') {
    const tc = TEAM_COLORS[p.team];
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(p.name, 1, headY - 14);
    ctx.fillStyle = tc.light;
    ctx.fillText(p.name, 0, headY - 15);
  }

  ctx.restore();
}

function drawWeaponSilhouette(
  ctx: CanvasRenderingContext2D,
  wDef: WeaponDef,
  ox: number,
  oy: number,
  facing: number
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(1, facing);

  const wLen = FALLBACK_BARREL_LENGTH[wDef.id] ?? 18;
  const customSprite = getWeaponSprite(wDef.id);
  if (customSprite) {
    const sw = customSprite instanceof HTMLImageElement ? customSprite.naturalWidth : customSprite.width;
    const sh = customSprite instanceof HTMLImageElement ? customSprite.naturalHeight : customSprite.height;
    if (sw > 0 && sh > 0) {
      const targetLen = Math.max(14, wLen * 1.15);
      const scale = targetLen / sw;
      const drawH = sh * scale;
      ctx.drawImage(customSprite, -4, -drawH * 0.5, targetLen, drawH);
      ctx.restore();
      return;
    }
  }

  // Minimal geometric barrel line when weapons-gfx sprite has not been uploaded
  ctx.fillStyle = '#252b2f';
  ctx.fillRect(-3, -2, wLen + 2, 4);
  ctx.strokeStyle = '#9aa8a0';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-3, -2, wLen + 2, 4);

  ctx.restore();
}

function drawBullet(ctx: CanvasRenderingContext2D, b: SoldatEngine['bullets'][number], ticks: number): void {
  if (b.style === 'fragnade' || b.style === 'clusternade' || b.style === 'cluster') {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ticks * 0.25);
    const nadeSprite = getWeaponSprite(b.style === 'fragnade' ? 'fragnade' : 'clusternade');
    if (nadeSprite) {
      drawImgCentered(ctx, nadeSprite, 0, 0, b.style === 'cluster' ? 8 : 11);
    } else {
      ctx.fillStyle = b.style === 'clusternade' ? '#d4a334' : b.style === 'cluster' ? '#e85d22' : '#4a5c3f';
      ctx.strokeStyle = '#141a12';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.style === 'cluster' ? 3.5 : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Flashing fuse tip when close to detonation
    if (b.timeout < 45 && Math.floor(ticks / 4) % 2 === 0) {
      ctx.fillStyle = '#ff4422';
      ctx.beginPath();
      ctx.arc(0, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (b.style === 'm79' || b.style === 'law') {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);
    ctx.fillStyle = b.style === 'law' ? '#ff9d2e' : '#f0c854';
    ctx.beginPath();
    ctx.ellipse(-4, 0, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2e30';
    ctx.fillRect(-3, -2.5, 9, 5);
    ctx.restore();
    return;
  }

  if (b.style === 'arrow' || b.style === 'flamearrow' || b.style === 'thrownknife') {
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.style === 'thrownknife' && !b.stuck ? ticks * 0.45 : ang);
    if (b.style === 'thrownknife') {
      const knifeSprite = getWeaponSprite('knife');
      if (knifeSprite) {
        drawImgCentered(ctx, knifeSprite, 0, 0, 15);
      } else {
        ctx.fillStyle = '#2b241d';
        ctx.fillRect(-7, -1.6, 5, 3.2);
        ctx.fillStyle = b.stuck ? '#b7c7d1' : '#f0f7fa';
        ctx.beginPath();
        ctx.moveTo(-2, -2);
        ctx.lineTo(9, 0);
        ctx.lineTo(-2, 2);
        ctx.closePath();
        ctx.fill();
      }
      if (b.stuck) {
        ctx.strokeStyle = 'rgba(255, 232, 160, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 7 + Math.sin(ticks * 0.14) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = b.style === 'flamearrow' ? '#ff9624' : '#e6eef2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (b.style === 'flame') {
    ctx.fillStyle = Math.random() > 0.4 ? 'rgba(255, 130, 28, 0.85)' : 'rgba(255, 232, 95, 0.9)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 7 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Crisp glowing tracer line
  if (b.trail.length >= 2) {
    const first = b.trail[0];
    const grad = ctx.createLinearGradient(first.x, first.y, b.x, b.y);
    grad.addColorStop(0, 'rgba(255, 224, 130, 0)');
    grad.addColorStop(1, b.weaponId === 'barrett' ? '#ffffff' : '#ffe38c');
    ctx.strokeStyle = grad;
    ctx.lineWidth = b.weaponId === 'barrett' ? 2.6 : 1.7;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawOffscreenIndicators(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  width: number,
  height: number,
  me: Player
): void {
  const { camera } = engine;
  const pad = 28;

  const targets: { x: number; y: number; color: string; label?: string }[] = [];
  if (
    engine.config.mode === 'ctf' ||
    engine.config.mode === 'inf' ||
    engine.config.mode === 'pm' ||
    engine.config.mode === 'htf'
  ) {
    for (const flag of engine.flags) {
      targets.push({ x: flag.x, y: flag.y - 24, color: '#dcdc33', label: 'F' });
    }
  } else if (engine.config.mode === 'rambo') {
    for (const pk of engine.pickups) {
      if (pk.active && pk.kind === 'bow') {
        targets.push({ x: pk.x, y: pk.y - 12, color: '#dcdc33' });
      }
    }
  }
  // InterfaceGraphics.pas:1928-1955: only teammates in team modes (never enemies)
  if (me.team !== 0) {
    for (const p of engine.players) {
      if (!p.alive || p.id === me.id || p.team !== me.team || p.bonus === 'predator') continue;
      targets.push({ x: p.x, y: p.y - 18, color: '#99df99' });
    }
  }

  for (const t of targets) {
    const sx = (t.x - camera.x) * camera.zoom + width / 2;
    const sy = (t.y - camera.y) * camera.zoom + height / 2;
    if (sx > 16 && sx < width - 16 && sy > 16 && sy < height - 16) continue;

    const ang = Math.atan2(sy - height / 2, sx - width / 2);
    const ix = Math.max(pad, Math.min(width - pad, sx));
    const iy = Math.max(pad + 42, Math.min(height - pad - 56, sy));

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(ang);
    ctx.fillStyle = t.color;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  width: number,
  height: number
): void {
  const isSmall = width < 640 || height < 480;
  if (isSmall && engine.touchMode) {
    return; // Keep mobile screen uncluttered around twin-stick touch controls
  }
  const mw = isSmall ? 108 : 176;
  const mh = isSmall ? 48 : 80;
  const mx = width - mw - (isSmall ? 6 : 14);
  const my = isSmall ? 28 : height - mh - 14;
  const sx = mw / engine.map.width;
  const sy = mh / engine.map.height;

  ctx.save();
  ctx.translate(mx, my);

  ctx.fillStyle = 'rgba(10, 14, 18, 0.72)';
  ctx.strokeStyle = 'rgba(148, 174, 148, 0.35)';
  ctx.lineWidth = 1;
  ctx.fillRect(0, 0, mw, mh);
  ctx.strokeRect(0, 0, mw, mh);

  // Terrain polys on minimap
  for (const poly of engine.map.polys) {
    if (isBackgroundPolyType(poly.type)) continue;
    ctx.beginPath();
    poly.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x * sx, pt.y * sy);
      else ctx.lineTo(pt.x * sx, pt.y * sy);
    });
    ctx.closePath();
    ctx.fillStyle =
      poly.type === 'deadly' || poly.type === 'bloodyDeadly' || poly.type === 'lava'
        ? '#cc3b22'
        : 'rgba(116, 134, 120, 0.65)';
    ctx.fill();
  }

  // Flags on minimap (InterfaceGraphics.pas:2511-2524)
  for (const f of engine.flags) {
    ctx.fillStyle = f.team === 1 ? '#ff0000' : f.team === 2 ? '#1313ff' : '#ffff00';
    ctx.fillRect(f.x * sx - 2.5, f.y * sy - 2.5, 5, 5);
  }

  // Rambo bow on minimap (InterfaceGraphics.pas:2526)
  for (const pk of engine.pickups) {
    if (pk.active && pk.kind === 'bow') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pk.x * sx - 2, pk.y * sy - 2, 4, 4);
    }
  }

  // Players on minimap: InterfaceGraphics.pas:2530-2555 renders only self & teammates (never enemies)
  const me = engine.getMyPlayer();
  for (const p of engine.players) {
    if (!p.alive) continue;
    const isSelf = p.id === engine.myPlayerId;
    const isTeammate = me && me.team !== 0 && p.team === me.team;
    if (!isSelf && !isTeammate) continue;
    ctx.fillStyle = isSelf
      ? '#ffffff'
      : p.carryingFlag !== 0 || p.carryingYellowFlag
        ? '#ffff00'
        : p.team === 1
          ? '#ff0000'
          : p.team === 2
            ? '#1313ff'
            : TEAM_COLORS[p.team].light;
    ctx.beginPath();
    ctx.arc(p.x * sx, p.y * sy, isSelf ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  me: Player,
  mouseX: number,
  mouseY: number,
  realistic: boolean,
  cursorText: string,
  cursorFriendly: boolean
): void {
  // Exact InterfaceGraphics.pas:2300-2332, 3026-3034 crosshair scaling, color & CursorText
  const activeSlot = me.activeSlot === 'primary' ? me.primary : me.secondary;
  const effId = activeSlot.id === 'knife' && !me.hasKnife ? 'noweapon' : activeSlot.id;
  const moveAccBase = getWeaponDef(effId, realistic).movementAcc;
  const moveAcc = getPlayerMoveAcc(me, moveAccBase);
  const inaccuracy = me.binkAccum + moveAcc * 100;
  const cursorScale = inaccuracy > 0 ? 1 + Math.pow(inaccuracy, 0.6) / 20 : 1;
  const color = cursorText ? (cursorFriendly ? '#33ff33' : '#ff3333') : '#ffffff';

  ctx.save();
  ctx.translate(mouseX, mouseY);

  const cursorSprite = getInterfaceSprite(['cursor', 'crosshair', 'sight']);
  if (cursorSprite) {
    drawImgCentered(ctx, cursorSprite, 0, 0, 20 * cursorScale);
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    drawCrossLines(ctx, 6 * cursorScale);
  }

  if (cursorText) {
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.47)';
    ctx.fillText(cursorText, 0, 16);
  }

  ctx.restore();
}

function drawCrossLines(ctx: CanvasRenderingContext2D, spread: number): void {
  const len = 6;
  ctx.beginPath();
  ctx.moveTo(-spread - len, 0); ctx.lineTo(-spread, 0);
  ctx.moveTo(spread, 0); ctx.lineTo(spread + len, 0);
  ctx.moveTo(0, -spread - len); ctx.lineTo(0, -spread);
  ctx.moveTo(0, spread); ctx.lineTo(0, spread + len);
  ctx.stroke();
}
