import {
  getGostekCenterOverride,
  getGostekDamageOverlayWithVariant,
  getGostekSprite,
  getGostekSpriteWithVariant,
  getImageRelPath,
  getImageScaleForSprite,
  getInterfaceSprite,
  getObjectSprite,
  getObjectsGfxSprite,
  getSceneryImage,
  getSparkSprite,
  getTextureImage,
  getTexturePattern,
  getWeaponBulletSprite,
  getWeaponClipSprite,
  getWeaponClipStem,
  getWeaponShellSprite,
  getWeaponShellStem,
  getWeaponSprite,
  getWeaponSpriteByName,
  getWeaponSpriteForFacing,
} from './assetPack';
import {
  ARROW_RESIST,
  BULLETALPHA,
  BULLET_TIMEOUT,
  BULLETTRAIL,
  DEFAULT_CEASEFIRE_TIME,
  DEFAULT_HEIGHT,
  GOS_RESTRICT_HEIGHT,
  GOS_RESTRICT_WIDTH,
  GRENADE_TIMEOUT,
  M2BULLET_TIMEOUT,
  PREDATORALPHA,
  TEAM_COLORS,
  WEP_RESTRICT_HEIGHT,
  WEP_RESTRICT_WIDTH,
} from './constants';
import { SoldatEngine } from './engine';
import { hasLineOfSight } from './geometry';
import { GOSTEK_ID, GOSTEK_SPRITES, type GostekSpriteDef } from './gostekData';
import { ANIM_ID, getPlayerMoveAcc } from './physics';
import type { FlagState, MapPoly, MapSceneryItem, ParticleSystemState, Player, PolyType, Ragdoll, StationaryGun, WeaponDef, WeaponId } from './types';
import { getWeaponDef } from './weapons';

const FALLBACK_BARREL_LENGTH: Record<WeaponDef['id'], number> = {
  eagle: 16, mp5: 20, ak74: 28, steyr: 24, spas12: 26, ruger: 31, m79: 21, barrett: 38,
  m249: 30, minigun: 32, colt: 14, knife: 12, chainsaw: 22, law: 28, bow: 22, bow2: 22,
  flamer: 24, m2: 34, noweapon: 8, fragnade: 6, clusternade: 6, cluster: 5, thrownknife: 12,
};

function isBackgroundPolyType(t: PolyType): boolean {
  // Exact client/MapGraphics.pas:206 BACKPOLY = [POLY_TYPE_BACKGROUND, POLY_TYPE_BACKGROUND_TRANSITION]
  // POLY_TYPE_DOESNT ('background', code 3) is rendered in foreground layer 1 with texture.
  return t === 'backgroundWall' || t === 'backgroundTransition';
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

  // Exact client/GameRendering.pas:1010-1058 draw order:
  // 1. Background polys (BACKPOLY: 24, 25)
  const mapTexImg = getTextureImage(map.textureName);
  const mapTexPattern = getTexturePattern(ctx, map.textureName);
  for (const poly of map.polys) {
    if (isBackgroundPolyType(poly.type)) drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
  }

  // 2. Background .PMS scenery (level 0)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 0);
  }

  // 3. Persistent blood & scorch decals
  for (const d of engine.decals) {
    ctx.globalAlpha = d.alpha;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.r, d.r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 4. Bullets & projectiles
  const me = engine.getMyPlayer();
  for (const b of engine.bullets) {
    if (engine.config.realistic && me) {
      const owner = engine.players.find((pl) => pl.id === b.ownerId);
      if (owner && (owner.visible ?? 45) === 0 && !hasLineOfSight(b.x, b.y, me.x, me.y - 18, map.polys, width)) {
        continue;
      }
    }
    drawBullet(ctx, b, engine.ticks);
  }

  // 5. Soldiers (Gosteks) & ragdolls
  for (const r of engine.ragdolls) {
    drawRagdoll(ctx, r, engine.config.realistic);
  }
  for (const p of engine.players) {
    if (!p.alive) continue;
    drawSoldier(ctx, p, engine, me);
  }

  // 6. Things: pickups, dropped weapons, flags, stationary M2 turrets
  for (const item of engine.pickups) {
    if (!item.active) continue;
    drawPickup(ctx, item.kind, item.x, item.y, item.skeleton, item.timeOut);
  }
  for (const w of engine.droppedWeapons) {
    if (w.life < 300 && (w.life % 6) < 3) continue;
    const def = getWeaponDef(w.weaponId, engine.config.realistic);
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.rot);
    drawWeaponSilhouette(ctx, def, 0, 0, w.facing ?? 1, Boolean(w.showClip), true);
    ctx.restore();
  }
  for (const flag of engine.flags) {
    if (engine.config.realistic && flag.carrierId !== null) {
      const carrier = engine.players.find((pl) => pl.id === flag.carrierId);
      if (carrier && (carrier.visible ?? 45) === 0) continue;
    }
    drawFlag(ctx, flag, engine.config.mode, engine.ticks);
  }
  for (const gun of engine.stationaryGuns) {
    drawStationaryGun(ctx, gun, engine.ticks);
  }

  // 7. Sparks / particles & explosions
  for (const pt of engine.particles) {
    const progress = pt.life / pt.maxLife;
    const alpha = pt.alpha * (1 - progress);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);

    if (pt.kind === 'flash') {
      const frame = Math.max(1, Math.min(16, Math.floor(progress * 16) + 1));
      const spark = getSparkSprite(`explosion/explode${frame}`);
      if (spark) {
        drawImgScaled(ctx, spark, `sparks-gfx/explosion/explode${frame}`, pt.x, pt.y, 1, 1);
      } else {
        const r = pt.size * (1 - progress * 0.35);
        const grad = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.5, '#ffda78');
        grad.addColorStop(1, 'rgba(255, 130, 30, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pt.kind === 'shell') {
      const shellSprite = getWeaponShellSprite(pt.weaponId);
      const shellStem = getWeaponShellStem(pt.weaponId);
      if (shellSprite) {
        let toDraw: HTMLImageElement | HTMLCanvasElement = shellSprite;
        const genericShell = getWeaponShellSprite(undefined);
        if (shellSprite === genericShell && (pt.weaponId === 'spas12' || pt.weaponId === 'm79')) {
          const tintCol = pt.weaponId === 'spas12' ? '#ff3333' : '#8877ff';
          toDraw = tintSprite(shellSprite, `shell_${pt.weaponId}`, tintCol) ?? shellSprite;
        }
        drawImgScaled(ctx, toDraw, shellStem, pt.x, pt.y, 1, 1, pt.rot ?? 0);
      } else {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot ?? 0);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size, -pt.size * 0.45, pt.size * 2, pt.size * 0.9);
      }
    } else if (pt.kind === 'clip') {
      const clipSprite = pt.weaponId ? getWeaponClipSprite(pt.weaponId, 1) : null;
      const clipStem = getWeaponClipStem(pt.weaponId);
      if (clipSprite) {
        drawImgScaled(ctx, clipSprite, clipStem, pt.x, pt.y, 1, 1, pt.rot ?? 0);
      } else {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot ?? 0);
        ctx.fillStyle = pt.color;
        ctx.fillRect(-pt.size * 0.7, -pt.size * 1.1, pt.size * 1.4, pt.size * 2.2);
      }
    } else if (pt.kind === 'debris' || pt.kind === 'gib' || pt.kind === 'spark') {
      if (pt.sparkKind === 'helmet' || pt.sparkKind === 'hat') {
        const gKey = pt.sparkKind === 'hat' ? 'kap' : 'helm';
        const gSprite = getGostekSprite([gKey]);
        if (gSprite) {
          const tinted = tintSprite(gSprite, `debris_${gKey}_${pt.color}`, pt.color) ?? gSprite;
          drawImgScaled(ctx, tinted, `gostek-gfx/${gKey}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
        } else {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot ?? 0);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        }
      } else {
        const spName = pt.sparkKind ?? (pt.kind === 'gib' ? 'stuff' : 'odprysk');
        const spImg = getSparkSprite(spName) ?? (pt.kind === 'debris' ? getSparkSprite('odprysk') : null);
        if (spImg) {
          const needsTint = spName === 'skrawek' || spName === 'odprysk';
          const toDraw = needsTint ? (tintSprite(spImg, `spark_${spName}_${pt.color}`, pt.color) ?? spImg) : spImg;
          drawImgScaled(ctx, toDraw, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
        } else {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot ?? 0);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        }
      }
    } else if (pt.kind === 'smoke' || pt.kind === 'fire' || pt.kind === 'jet') {
      const explicitSpark = pt.sparkKind ? getSparkSprite(pt.sparkKind) : null;
      const sparkKey =
        explicitSpark && pt.sparkKind
          ? pt.sparkKind
          : pt.kind === 'smoke'
            ? `explosion/smoke${Math.max(1, Math.min(9, Math.floor(progress * 9) + 1))}`
            : pt.kind === 'fire'
              ? `flames/explode${Math.max(1, Math.min(16, Math.floor(progress * 16) + 1))}`
              : 'jetfire';
      const spark =
        explicitSpark ??
        (pt.kind === 'smoke'
          ? getSparkSprite(sparkKey) ?? getSparkSprite('bigsmoke') ?? getSparkSprite('smoke')
          : pt.kind === 'fire'
            ? getSparkSprite(sparkKey) ?? getSparkSprite('lilfire')
            : getSparkSprite('jetfire'));
      if (spark) {
        const sMul =
          pt.sparkKind === 'spawnspark'
            ? 1 - progress * 0.35
            : pt.kind === 'smoke'
              ? 0.65 + progress * 0.65
              : pt.kind === 'fire'
                ? 0.6 + (1 - progress) * 0.35
                : 1;
        const toDraw =
          pt.kind === 'jet' || pt.sparkKind === 'spawnspark'
            ? (tintSprite(spark, `spark_${sparkKey}_${pt.color}`, pt.color) ?? spark)
            : spark;
        drawImgScaled(ctx, toDraw, `sparks-gfx/${sparkKey}`, pt.x, pt.y, sMul, sMul, pt.rot ?? 0);
      } else {
        const sz = pt.kind === 'smoke' ? pt.size * (0.75 + progress * 1.1) : pt.size * (1 - progress * 0.4);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const bloodKey = pt.size > 2.2 ? 'blood' : 'lilblood';
      const bloodSpark = pt.kind === 'blood' ? getSparkSprite(bloodKey) : null;
      if (bloodSpark) {
        const bMul = bloodKey === 'lilblood' ? 0.75 : 1;
        drawImgScaled(ctx, bloodSpark, `sparks-gfx/${bloodKey}`, pt.x, pt.y, bMul, bMul, pt.rot ?? 0);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 8. Middle .PMS scenery (level 1, exact GameRendering.pas:1040)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 1);
  }

  // 9. Foreground polygons (all non-BACKPOLY including POLY_TYPE_DOESNT = 3, exact GameRendering.pas:1053)
  for (const poly of map.polys) {
    if (!isBackgroundPolyType(poly.type)) drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
  }

  // Weather drops (rain / snow / sandstorm)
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

  // 10. Foreground .PMS scenery (level 2, exact GameRendering.pas:1057)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 2);
  }

  ctx.restore(); // exit world camera space

  // Bonus screen overlay (InterfaceGraphics.pas)
  if (engine.phase === 'playing' && me && me.bonus !== 'none') {
    const overlayColor =
      me.bonus === 'flamegod'
        ? '#ffff00'
        : me.bonus === 'predator'
          ? '#fe00dc'
          : '#fe0000';
    const overlayAlpha = me.bonus === 'flamegod' ? 62 / 255 : 82 / 255;
    ctx.save();
    ctx.globalAlpha = overlayAlpha;
    const overlaySprite = getInterfaceSprite(['overlay']);
    if (overlaySprite) {
      const tinted = tintSprite(overlaySprite, `overlay_${me.bonus}`, overlayColor) ?? overlaySprite;
      ctx.drawImage(tinted, 0, 0, width, height);
    } else {
      ctx.fillStyle = overlayColor;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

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
    const sniperLine = engine.svSniperLine && engine.uiSniperLine;
    if (sniperLine) {
      drawSniperLine(ctx, me, engine.camera, width, height, mouseX, mouseY);
    }
    drawCrosshair(
      ctx,
      me,
      mouseX,
      mouseY,
      height,
      engine.config.realistic,
      engine.cursorText,
      engine.cursorFriendly,
      sniperLine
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
    // Exact client/MapGraphics.pas:587-588 & client/Gfx.pas:2312:
    // m = T(x,y) * T(0,1) * R(-rotation) * T(0,-1) * S(scaleX,scaleY)
    ctx.translate(item.x, item.y);
    ctx.translate(0, 1);
    ctx.rotate(-item.rotation);
    ctx.translate(0, -1);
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

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();

  if (texturePattern) {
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
  } else {
    ctx.fillStyle = poly.fill;
    ctx.fill();
  }
}

const GOSTEK_BASE_VISIBLE: readonly number[] = GOSTEK_SPRITES.filter((s) => s.visible).map((s) => s.index);

const WEAPON_LEFT_NO_HYPHEN_STEMS = new Set([
  'weapons-gfx/knife',
  'weapons-gfx/chainsaw',
  'weapons-gfx/ak74-clip',
  'weapons-gfx/m249-clip',
  'weapons-gfx/mp5-clip',
  'weapons-gfx/m79-clip',
  'weapons-gfx/deserteagle-clip',
  'weapons-gfx/steyraug-clip',
  'weapons-gfx/barretm82-clip',
  'weapons-gfx/colt1911-clip',
]);

// Weapons constrained to WEP_RESTRICT_WIDTH/HEIGHT (GameRendering.pas:1189-1208)
const RESTRICTED_WEAPON_STEMS = new Set([
  'weapons-gfx/ak74',
  'weapons-gfx/ak74-fire',
  'weapons-gfx/m249',
  'weapons-gfx/ruger77',
  'weapons-gfx/mp5',
  'weapons-gfx/spas12',
  'weapons-gfx/m79',
  'weapons-gfx/deserteagle',
  'weapons-gfx/n-deserteagle',
  'weapons-gfx/steyraug',
  'weapons-gfx/barretm82',
  'weapons-gfx/minigun',
  'weapons-gfx/colt1911',
  'weapons-gfx/n-colt1911',
  'weapons-gfx/bow',
  'weapons-gfx/bow-s',
  'weapons-gfx/flamer',
  'weapons-gfx/knife',
  'weapons-gfx/chainsaw',
]);

function isRestrictedWeaponStem(stemPath: string, img?: HTMLImageElement | HTMLCanvasElement): boolean {
  if (RESTRICTED_WEAPON_STEMS.has(stemPath)) return true;
  if (!img) return false;
  const rel = getImageRelPath(img);
  if (!rel) return false;
  const noExt = rel.replace(/\.[^/.]+$/, '').toLowerCase();
  if (RESTRICTED_WEAPON_STEMS.has(noExt)) return true;
  const stripped = noExt.replace(/(-2|2)$/, '');
  return RESTRICTED_WEAPON_STEMS.has(stripped);
}

// Exact OpenSoldat WeaponNumToIndex order relative to EAGLE..FLAMER (GostekGraphics.pas:355-401)
const WEAPON_ID_TO_GOSTEK_OFFSET: Partial<Record<WeaponId, number>> = {
  eagle: 0,
  mp5: 1,
  ak74: 2,
  steyr: 3,
  spas12: 4,
  ruger: 5,
  m79: 6,
  barrett: 7,
  m249: 8,
  minigun: 9,
  colt: 10,
  knife: 11,
  chainsaw: 12,
  law: 13,
  bow2: 14,
  bow: 15,
  flamer: 16,
};

/**
 * Exact client/GameRendering.pas:1267-1278 sprite scale formula:
 * mod.ini [SCALE] value is a DIVISOR (1 / ImageScale[i]), clamped to
 * GOS_RESTRICT_WIDTH/HEIGHT (16) for gostek-gfx or WEP_RESTRICT_WIDTH/HEIGHT (64) for weapons.
 */
function computeSpriteScale(
  iw: number,
  ih: number,
  stemPath: string,
  isGostekBody: boolean,
  isRestrictedWeapon: boolean,
  img?: HTMLImageElement | HTMLCanvasElement
): number {
  const rawDiv = img ? getImageScaleForSprite(img, stemPath) : 1;
  let scale = rawDiv > 0 ? 1 / rawDiv : 1;
  if (isGostekBody || isRestrictedWeapon) {
    const maxW = isGostekBody ? GOS_RESTRICT_WIDTH : WEP_RESTRICT_WIDTH;
    const maxH = isGostekBody ? GOS_RESTRICT_HEIGHT : WEP_RESTRICT_HEIGHT;
    if (iw * scale > maxW || ih * scale > maxH) {
      if (iw / ih > maxW / maxH) scale = maxW / iw;
      else scale = maxH / ih;
    }
  }
  return scale;
}

/**
 * Exact 2-triangle affine UV quad matching OpenSoldat GfxDrawQuad:
 * p0 = TL (0,0), p1 = BL (0,1), p2 = BR (1,1), p3 = TR (1,0).
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  x0: number, y0: number, u0: number, v0: number,
  x1: number, y1: number, u1: number, v1: number,
  x2: number, y2: number, u2: number, v2: number
): void {
  const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-4) return;
  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
  const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / det;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
  const d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / det;
  const e = x0 - a * u0 - c * v0;
  const f = y0 - b * u0 - d * v0;
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function drawTexturedQuad(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number }
): void {
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (iw <= 0 || ih <= 0) return;
  drawTexturedTriangle(ctx, img, p0.x, p0.y, 0, 0, p1.x, p1.y, 0, ih, p2.x, p2.y, iw, ih);
  drawTexturedTriangle(ctx, img, p0.x, p0.y, 0, 0, p2.x, p2.y, iw, ih, p3.x, p3.y, iw, 0);
}

function drawPickup(
  ctx: CanvasRenderingContext2D,
  kind: string,
  x: number,
  y: number,
  skeleton?: ParticleSystemState,
  timeOut?: number
): void {
  if (kind === 'bow' && timeOut !== undefined && timeOut < 300 && (timeOut % 6) < 3) return;
  const objKey =
    kind === 'medkit'
      ? 'medikit'
      : kind === 'vest'
        ? 'vestkit'
        : kind === 'grenades'
          ? 'grenadekit'
          : kind === 'clusters'
            ? 'clusterkit'
            : kind === 'berserker'
              ? 'berserkerkit'
              : kind === 'predator'
                ? 'predatorkit'
                : kind === 'flamegod'
                  ? 'flamerkit'
                  : null;

  // Exact textures/objects/* sprites from shared/gfx.inc.in:384-394 (bow ground n-bow -> bow)
  const groundBowSprite = kind === 'bow' ? getWeaponSpriteByName(['n-bow']) : null;
  const sprite = kind === 'bow' ? (groundBowSprite ?? getWeaponSprite('bow')) : objKey ? getObjectSprite([objKey]) : null;
  const sk = skeleton && skeleton.pos.length >= 5 ? skeleton.pos : null;
  const cx = sk ? (sk[1].x + sk[2].x + sk[3].x + sk[4].x) * 0.25 : x;
  const cy = sk ? (sk[1].y + sk[2].y + sk[3].y + sk[4].y) * 0.25 : y;

  ctx.save();
  if (sprite) {
    const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
    const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
    if (sw > 0 && sh > 0) {
      if (sk && kind !== 'bow') {
        // Exact Things.pas:1333-1338 quad mapping: v0=Pos2 (TL), v1=Pos1 (BL), v2=Pos4 (BR), v3=Pos3 (TR)
        drawTexturedQuad(ctx, sprite, sk[2], sk[1], sk[4], sk[3]);
      } else {
        const modPath = kind === 'bow' ? (groundBowSprite ? 'weapons-gfx/n-bow' : 'weapons-gfx/bow') : `textures/objects/${objKey}`;
        const sc = computeSpriteScale(sw, sh, modPath, false, kind === 'bow', sprite);
        const dw = sw * sc;
        const dh = sh * sc;
        ctx.translate(cx, cy);
        if (sk && kind === 'bow') {
          ctx.rotate(Math.atan2(sk[2].y - sk[1].y, sk[2].x - sk[1].x));
        }
        ctx.drawImage(sprite, -dw * 0.5, -dh * 0.5, dw, dh);
      }
      ctx.restore();
      return;
    }
  }

  // Minimal neutral marker when textures/objects sprite is not uploaded
  ctx.translate(cx, cy);
  if (sk) {
    ctx.rotate(Math.atan2(sk[2].y - sk[1].y, sk[2].x - sk[1].x));
  }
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

function drawImgScaled(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  fallbackPath: string,
  x: number,
  y: number,
  scaleX = 1,
  scaleY = 1,
  rot = 0,
  facing = 1,
  isRestrictedWeapon = false
): void {
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (iw <= 0 || ih <= 0) return;
  const baseScale = computeSpriteScale(iw, ih, fallbackPath, false, isRestrictedWeapon, img);
  const dw = iw * baseScale * scaleX;
  const dh = ih * baseScale * scaleY;
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  if (facing !== 1) ctx.scale(facing, 1);
  ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
  ctx.restore();
}

function drawGostekSpriteExact(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  x: number,
  y: number,
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  r: number,
  w: number,
  h: number,
  alpha: number
): void {
  if (alpha <= 0.001 || w <= 0 || h <= 0) return;
  // Exact client/GostekGraphics.pas:176-210 DrawGostekSprite 2D matrix
  const c = Math.cos(r);
  const s = Math.sin(r);
  const m0 = c * sx;
  const m1 = s * sx;
  const m3 = -s * sy;
  const m4 = c * sy;
  const tx = x - cy * m3 - cx * m0;
  const ty = y - cy * m4 - cx * m1;

  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  ctx.transform(m0, m1, m3, m4, tx, ty);
  ctx.drawImage(img, 0, 0, w, h);
  ctx.restore();
}

function resolveGostekSpriteImage(
  gs: GostekSpriteDef,
  facing: 1 | -1,
  team2: boolean
): {
  img: HTMLImageElement | HTMLCanvasElement;
  stemPath: string;
  isGostekBody: boolean;
  isRestrictedWeapon: boolean;
  usedLeftVariant: boolean;
} | null {
  if (!gs.stem) return null;
  const left = facing !== 1 && gs.flip;
  if (gs.stem.startsWith('gostek-gfx/')) {
    const key = gs.stem.replace(/^gostek-gfx\/(?:ranny\/)?/, '');
    const isDmg = gs.alpha === 'BLOOD';
    const hit = isDmg
      ? getGostekDamageOverlayWithVariant([key], { team2, left })
      : getGostekSpriteWithVariant([key], { team2, left });
    if (!hit) return null;
    const isGostekBody = gs.index >= GOSTEK_ID.LEFT_THIGH && gs.index <= GOSTEK_ID.RIGHT_HAND;
    return {
      img: hit.img,
      stemPath: gs.stem,
      isGostekBody,
      isRestrictedWeapon: false,
      usedLeftVariant: hit.usedLeftVariant,
    };
  }
  if (gs.stem.startsWith('weapons-gfx/')) {
    const baseName = gs.stem.slice('weapons-gfx/'.length);
    const noHyphen = WEAPON_LEFT_NO_HYPHEN_STEMS.has(gs.stem);
    const leftName = noHyphen ? `${baseName}2` : `${baseName}-2`;
    const leftImg = left ? getWeaponSpriteByName([leftName]) : null;
    const img = leftImg ?? getWeaponSpriteByName([baseName]);
    if (!img) return null;
    return {
      img,
      stemPath: gs.stem,
      isGostekBody: false,
      isRestrictedWeapon: isRestrictedWeaponStem(gs.stem, img),
      usedLeftVariant: Boolean(leftImg),
    };
  }
  return null;
}

function isGostekConstraintActive(sk: ParticleSystemState, idx: number): boolean {
  return sk.constraints[idx]?.active ?? true;
}

interface RenderGostekParams {
  sk: ParticleSystemState;
  facing: 1 | -1;
  team: number;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle: number;
  chainStyle: number;
  headStyle: 'helmet' | 'hat' | 'none';
  helmetOn: boolean;
  hasCigar: number;
  health: number;
  vest: number;
  jetting: boolean;
  jetFuel: number;
  primaryWeaponId: WeaponId;
  primaryAmmo: number;
  primaryReloadTimer: number;
  secondaryWeaponId: WeaponId;
  hasKnife: boolean;
  grenadeIsCluster: boolean;
  grenadeAmmo: number;
  bodyAnimId: number;
  bodyAnimFrame: number;
  fired: number;
  baseAlpha: number;
  bloodAlpha: number;
  realistic: boolean;
  deadMeat: boolean;
  headLost: boolean;
}

/**
 * Exact client/GostekGraphics.pas:212-486 RenderGostek implementation over all 131
 * GOSTEK_SPRITES entries from client/GostekGraphics.inc.
 */
function renderGostekFromSkeleton(ctx: CanvasRenderingContext2D, prm: RenderGostekParams): boolean {
  const { sk, facing } = prm;
  if (!sk || sk.pos.length <= 20) return false;

  const visible = new Set<number>(GOSTEK_BASE_VISIBLE);
  const team2 = prm.team === 2 || prm.team === 4;

  const colorMap: Record<GostekSpriteDef['color'], string> = {
    NONE: '#ffffff',
    MAIN: prm.shirtColor,
    PANTS: prm.pantsColor,
    SKIN: prm.skinColor,
    HAIR: prm.hairColor,
    CYGAR: prm.hasCigar === 5 ? '#616161' : '#ffffff',
    HEADBLOOD: '#aca9a8',
  };

  const alphaMap: Record<GostekSpriteDef['alpha'], number> = {
    BASE: prm.baseAlpha,
    BLOOD: prm.bloodAlpha,
    NADES: prm.baseAlpha * 0.75,
  };

  // Blood overlays (GostekGraphics.pas:266-275)
  if (alphaMap.BLOOD > 0) {
    visible.add(GOSTEK_ID.LEFT_THIGH_DMG);
    visible.add(GOSTEK_ID.LEFT_LOWERLEG_DMG);
    visible.add(GOSTEK_ID.LEFT_FOREARM_DMG);
    visible.add(GOSTEK_ID.LEFT_ARM_DMG);
    visible.add(GOSTEK_ID.CHEST_DMG);
    visible.add(GOSTEK_ID.HIP_DMG);
    visible.add(GOSTEK_ID.HEAD_DMG);
    visible.add(GOSTEK_ID.RIGHT_THIGH_DMG);
    visible.add(GOSTEK_ID.RIGHT_LOWERLEG_DMG);
    visible.add(GOSTEK_ID.RIGHT_FOREARM_DMG);
    visible.add(GOSTEK_ID.RIGHT_ARM_DMG);
  }

  // Jet boots (GostekGraphics.pas:278-282)
  if (!prm.deadMeat && prm.jetting && prm.jetFuel > 0) {
    visible.delete(GOSTEK_ID.LEFT_FOOT);
    visible.delete(GOSTEK_ID.RIGHT_FOOT);
    visible.add(GOSTEK_ID.LEFT_JETFOOT);
    visible.add(GOSTEK_ID.RIGHT_JETFOOT);
  }

  // Vest (GostekGraphics.pas:285-286)
  if (prm.vest > 0) visible.add(GOSTEK_ID.VEST);

  // Hip grenades (GostekGraphics.pas:289-297)
  if (!prm.deadMeat) {
    const gStart = prm.grenadeIsCluster ? GOSTEK_ID.CLUSTER_GRENADE1 : GOSTEK_ID.FRAG_GRENADE1;
    const gCount = Math.min(5, prm.grenadeAmmo - (prm.bodyAnimId === ANIM_ID.THROW ? 1 : 0));
    for (let i = 0; i < gCount; i++) visible.add(gStart + i);
  }

  // Chains & pendant (GostekGraphics.pas:300-305)
  if (prm.chainStyle === 1) {
    visible.add(GOSTEK_ID.SILVER_LCHAIN);
    visible.add(GOSTEK_ID.SILVER_RCHAIN);
    visible.add(GOSTEK_ID.SILVER_PENDANT);
  } else if (prm.chainStyle === 2) {
    visible.add(GOSTEK_ID.GOLDEN_LCHAIN);
    visible.add(GOSTEK_ID.GOLDEN_RCHAIN);
    visible.add(GOSTEK_ID.GOLDEN_PENDANT);
  }

  // Cigar (GostekGraphics.pas:308-309)
  if (prm.hasCigar === 5 || prm.hasCigar === 10) {
    visible.add(GOSTEK_ID.CIGAR);
  }

  // Head & hair (GostekGraphics.pas:312-351)
  if (prm.deadMeat) {
    visible.delete(GOSTEK_ID.HEAD);
    visible.delete(GOSTEK_ID.HEAD_DMG);
    visible.add(GOSTEK_ID.HEAD_DEAD);
    visible.add(GOSTEK_ID.HEAD_DEAD_DMG);
  }

  const isRamboBow = prm.primaryWeaponId === 'bow' || prm.primaryWeaponId === 'bow2';
  if (isRamboBow) {
    visible.add(GOSTEK_ID.RAMBO_BADGE);
  } else {
    const grabbed =
      !prm.deadMeat &&
      (prm.bodyAnimId === ANIM_ID.WIPE || prm.bodyAnimId === ANIM_ID.TAKE_OFF) &&
      prm.bodyAnimFrame > 4;
    if (prm.helmetOn) {
      if (prm.headStyle === 'helmet') {
        visible.add(grabbed ? GOSTEK_ID.GRABBED_HELMET : GOSTEK_ID.HELMET);
      } else if (prm.headStyle === 'hat') {
        visible.add(grabbed ? GOSTEK_ID.GRABBED_HAT : GOSTEK_ID.HAT);
      }
    }
    if (grabbed || !prm.helmetOn || prm.headStyle === 'none' || prm.hairStyle === 3) {
      if (prm.hairStyle === 1) {
        for (let i = 0; i <= 5; i++) visible.add(GOSTEK_ID.HAIR_DREADLOCKS + i);
      } else if (prm.hairStyle === 2) {
        visible.add(GOSTEK_ID.HAIR_PUNK);
      } else if (prm.hairStyle === 3) {
        visible.add(GOSTEK_ID.MR_T);
      } else if (prm.hairStyle === 4) {
        visible.add(GOSTEK_ID.HAIR_NORMAL);
      }
    }
  }

  // Severed limbs on ragdolls (constraints 2=L thigh, 4=R thigh, 20=head, 21=R upper, 23=L upper)
  if (prm.deadMeat) {
    if (!isGostekConstraintActive(sk, 2)) {
      visible.delete(GOSTEK_ID.RIGHT_THIGH);
      visible.delete(GOSTEK_ID.RIGHT_THIGH_DMG);
    }
    if (!isGostekConstraintActive(sk, 4)) {
      visible.delete(GOSTEK_ID.LEFT_THIGH);
      visible.delete(GOSTEK_ID.LEFT_THIGH_DMG);
    }
    if (!isGostekConstraintActive(sk, 21)) {
      visible.delete(GOSTEK_ID.RIGHT_ARM);
      visible.delete(GOSTEK_ID.RIGHT_ARM_DMG);
    }
    if (!isGostekConstraintActive(sk, 23)) {
      visible.delete(GOSTEK_ID.LEFT_ARM);
      visible.delete(GOSTEK_ID.LEFT_ARM_DMG);
    }
    if (prm.headLost || !isGostekConstraintActive(sk, 20)) {
      for (const hIdx of [
        GOSTEK_ID.HEAD, GOSTEK_ID.HEAD_DMG, GOSTEK_ID.HEAD_DEAD, GOSTEK_ID.HEAD_DEAD_DMG,
        GOSTEK_ID.HELMET, GOSTEK_ID.HAT, GOSTEK_ID.GRABBED_HELMET, GOSTEK_ID.GRABBED_HAT,
        GOSTEK_ID.RAMBO_BADGE, GOSTEK_ID.CIGAR,
        GOSTEK_ID.MR_T, GOSTEK_ID.HAIR_PUNK, GOSTEK_ID.HAIR_NORMAL,
        GOSTEK_ID.HAIR_DREADLOCKS, GOSTEK_ID.HAIR_DREADLOCK1, GOSTEK_ID.HAIR_DREADLOCK2,
        GOSTEK_ID.HAIR_DREADLOCK3, GOSTEK_ID.HAIR_DREADLOCK4, GOSTEK_ID.HAIR_DREADLOCK5,
      ]) {
        visible.delete(hIdx);
      }
    }
  }

  // Secondary weapon on back (GostekGraphics.pas:353-358: not gated by DeadMeat)
  if (!(prm.secondaryWeaponId === 'knife' && !prm.hasKnife)) {
    const secOff = WEAPON_ID_TO_GOSTEK_OFFSET[prm.secondaryWeaponId];
    if (secOff !== undefined) {
      visible.add(GOSTEK_ID.SECONDARY_DEAGLES + secOff);
    }
  }

  // Primary weapon (GostekGraphics.pas:362-416)
  if (!prm.deadMeat && !(prm.primaryWeaponId === 'knife' && !prm.hasKnife)) {
    if (prm.primaryWeaponId === 'minigun') {
      visible.add(GOSTEK_ID.PRIMARY_MINIGUN);
      const showClip = prm.primaryAmmo > 0 || (prm.primaryAmmo === 0 && prm.primaryReloadTimer < 65);
      if (showClip) visible.add(GOSTEK_ID.PRIMARY_MINIGUN_CLIP);
      if (prm.fired > 0) visible.add(GOSTEK_ID.PRIMARY_MINIGUN_FIRE);
    } else if (isRamboBow) {
      if (prm.primaryAmmo === 0) visible.add(GOSTEK_ID.PRIMARY_BOW_ARROW_RELOAD);
      else visible.add(GOSTEK_ID.PRIMARY_BOW_ARROW);
      if (prm.bodyAnimId === ANIM_ID.RELOAD_BOW) {
        visible.add(GOSTEK_ID.PRIMARY_BOW_RELOAD);
        visible.add(GOSTEK_ID.PRIMARY_BOW_STRING_RELOAD);
      } else {
        visible.add(GOSTEK_ID.PRIMARY_BOW);
        visible.add(GOSTEK_ID.PRIMARY_BOW_STRING);
      }
      if (prm.fired > 0) visible.add(GOSTEK_ID.PRIMARY_BOW_FIRE);
    } else {
      const pOff = WEAPON_ID_TO_GOSTEK_OFFSET[prm.primaryWeaponId];
      if (pOff !== undefined) {
        const relIdx = prm.primaryWeaponId === 'flamer'
          ? GOSTEK_ID.PRIMARY_FLAMER - GOSTEK_ID.PRIMARY_DEAGLES
          : 3 * pOff;
        const baseIdx = GOSTEK_ID.PRIMARY_DEAGLES + relIdx;
        visible.add(baseIdx);
        const wDef = getWeaponDef(prm.primaryWeaponId, prm.realistic);
        const clipOutTime = wDef.clipReload ? Math.trunc(wDef.reloadTime * 0.8) : 0;
        const clipInTime = wDef.clipReload ? Math.trunc(wDef.reloadTime * 0.3) : 0;
        const showClip =
          wDef.clipReload &&
          (prm.primaryAmmo > 0 ||
            (prm.primaryAmmo === 0 &&
              (prm.primaryReloadTimer < clipInTime || prm.primaryReloadTimer > clipOutTime)));
        if (showClip) visible.add(baseIdx + 1);
        if (prm.fired > 0) visible.add(baseIdx + 2);
      }
    }
  }

  // Head rotation matrix for dreadlocks (GostekGraphics.pas:425-433)
  let m00 = 1, m01 = 0, m10 = 0, m11 = 1;
  if (visible.has(GOSTEK_ID.HAIR_DREADLOCKS)) {
    const hp1 = sk.pos[GOSTEK_SPRITES[GOSTEK_ID.HEAD].p1];
    const hp2 = sk.pos[GOSTEK_SPRITES[GOSTEK_ID.HEAD].p2];
    if (hp1 && hp2) {
      const hr = Math.atan2(hp2.y - hp1.y, hp2.x - hp1.x) - Math.PI * 0.5;
      m00 = Math.cos(hr);
      m01 = -Math.sin(hr);
      m10 = Math.sin(hr);
      m11 = Math.cos(hr);
    }
  }

  let drawnAny = false;
  for (let i = 0; i < GOSTEK_SPRITES.length; i++) {
    if (!visible.has(i)) continue;
    const gs = GOSTEK_SPRITES[i];
    if (!gs.stem) continue;
    const resolved = resolveGostekSpriteImage(gs, facing, team2);
    if (!resolved) continue;

    const pt1 = sk.pos[gs.p1];
    const pt2 = sk.pos[gs.p2];
    if (!pt1 || !pt2) continue;

    const iw = resolved.img instanceof HTMLImageElement ? resolved.img.naturalWidth : resolved.img.width;
    const ih = resolved.img instanceof HTMLImageElement ? resolved.img.naturalHeight : resolved.img.height;
    if (iw <= 0 || ih <= 0) continue;

    const scale = computeSpriteScale(
      iw,
      ih,
      resolved.stemPath,
      resolved.isGostekBody,
      resolved.isRestrictedWeapon,
      resolved.img
    );
    const w = iw * scale;
    const h = ih * scale;

    const ovr = getGostekCenterOverride(gs.id);
    let cxNorm = ovr?.cx ?? gs.cx;
    let cyNorm = ovr?.cy ?? gs.cy;
    if (ovr && w > 0 && h > 0) {
      // Exact client/GostekGraphics.pas:164-172 ApplyGostekConstraints
      if (w * Math.abs(cxNorm + 0.5) > w + GOS_RESTRICT_WIDTH) {
        const sgn = cxNorm + 0.5 >= 0 ? 1 : -1;
        cxNorm = 0.5 + sgn * ((w + GOS_RESTRICT_WIDTH) / w);
      }
      if (h * Math.abs(cyNorm + 0.5) > h + GOS_RESTRICT_HEIGHT) {
        const sgn = cyNorm + 0.5 >= 0 ? 1 : -1;
        cyNorm = 0.5 + sgn * ((h + GOS_RESTRICT_HEIGHT) / h);
      }
    }

    let x1 = pt1.x;
    let y1 = pt1.y;
    const r = Math.atan2(pt2.y - pt1.y, pt2.x - pt1.x);
    let sx = 1;
    let sy = 1;

    if (facing !== 1) {
      if (gs.flip && resolved.usedLeftVariant) {
        cyNorm = 1 - cyNorm;
      } else {
        sy = -1;
      }
    }

    let cx = cxNorm * w;
    let cy = cyNorm * h;

    if (i >= GOSTEK_ID.HAIR_DREADLOCK1 && i <= GOSTEK_ID.HAIR_DREADLOCK5) {
      const vx = -cy * facing;
      const vy = cx;
      x1 += m00 * vx + m01 * vy;
      y1 += m10 * vx + m11 * vy;
      cx = 0;
      cy = 0.5 * h;
      sx = 0.75 + ((1 - 0.75) / 5) * (i - GOSTEK_ID.HAIR_DREADLOCK1);
    } else if (gs.flex > 0) {
      sx = Math.min(1.5, Math.hypot(pt2.x - pt1.x, pt2.y - pt1.y) / gs.flex);
    }

    const col = colorMap[gs.color];
    const spriteToDraw = tintSprite(resolved.img, `g_${i}_${resolved.stemPath}_${facing}_${team2}_${col}`, col) ?? resolved.img;
    const a = alphaMap[gs.alpha];

    drawGostekSpriteExact(ctx, spriteToDraw, x1, y1 + 1, sx, sy, cx, cy, r, w, h, a);
    drawnAny = true;
  }

  return drawnAny;
}

function drawWireframeSkeleton(
  ctx: CanvasRenderingContext2D,
  sk: ParticleSystemState,
  shirtColor: string,
  pantsColor: string,
  skinColor: string,
  headLost = false
): void {
  const p = sk.pos;
  const cActive = (idx: number) => isGostekConstraintActive(sk, idx);
  const seg = (a: number, b: number, color: string, lw: number) => {
    if (!p[a] || !p[b]) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p[a].x, p[a].y);
    ctx.lineTo(p[b].x, p[b].y);
    ctx.stroke();
  };
  seg(1, 3, pantsColor, 1.6);
  if (cActive(2)) seg(3, 5, pantsColor, 1.8);
  seg(2, 4, pantsColor, 1.6);
  if (cActive(4)) seg(4, 6, pantsColor, 1.8);
  seg(5, 6, shirtColor, 1.8);
  seg(5, 10, shirtColor, 2.0);
  seg(6, 11, shirtColor, 2.0);
  seg(10, 11, shirtColor, 2.0);
  if (cActive(21)) seg(10, 13, shirtColor, 1.5);
  seg(13, 16, shirtColor, 1.4);
  if (cActive(23)) seg(11, 14, shirtColor, 1.5);
  seg(14, 15, shirtColor, 1.4);
  if (!headLost && cActive(20) && p[12]) {
    ctx.strokeStyle = skinColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p[12].x, p[12].y, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRagdoll(ctx: CanvasRenderingContext2D, r: Ragdoll, realistic: boolean): void {
  const alpha = Math.min(1, (r.maxLife - r.life) / 90);
  if (alpha <= 0) return;
  const dir = r.facing;
  const dmgThreshold = 90 - (realistic ? 40 : 0);
  const rHp = r.health ?? 0;
  const bloodAlpha = rHp <= dmgThreshold ? Math.max(0, Math.min(1, (200 - Math.round(rHp)) / 255)) : 0;

  ctx.save();
  const sk = r.skeleton;
  if (sk && sk.pos.length > 20) {
    const drawn = renderGostekFromSkeleton(ctx, {
      sk,
      facing: dir,
      team: r.team,
      shirtColor: r.shirtColor,
      pantsColor: r.pantsColor,
      skinColor: r.skinColor,
      hairColor: r.hairColor,
      hairStyle: 0,
      chainStyle: 0,
      headStyle: r.headStyle,
      helmetOn: r.helmetOn,
      hasCigar: 0,
      health: rHp,
      vest: 0,
      jetting: false,
      jetFuel: 0,
      primaryWeaponId: 'noweapon',
      primaryAmmo: 0,
      primaryReloadTimer: 0,
      secondaryWeaponId: 'noweapon',
      hasKnife: false,
      grenadeIsCluster: false,
      grenadeAmmo: 0,
      bodyAnimId: ANIM_ID.STAND,
      bodyAnimFrame: 1,
      fired: 0,
      baseAlpha: alpha,
      bloodAlpha: bloodAlpha * alpha,
      realistic,
      deadMeat: true,
      headLost: r.headLost,
    });
    if (!drawn) {
      ctx.globalAlpha = alpha;
      drawWireframeSkeleton(ctx, sk, r.shirtColor, r.pantsColor, r.skinColor, r.headLost);
    }
    ctx.restore();
    return;
  }

  ctx.globalAlpha = alpha;
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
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
  ctx.restore();
}

function drawFlag(
  ctx: CanvasRenderingContext2D,
  flag: FlagState,
  mode: string,
  ticks: number
): void {
  const col = TEAM_COLORS[flag.team];
  // Exact shared/gfx.inc.in:384-385,394 & Things.pas:1122-1137,1321-1338
  const rawFlag = getObjectSprite([mode === 'inf' ? 'infflag' : 'flag']);
  const flagSprite = rawFlag ? tintSprite(rawFlag, `flag_${mode}_${flag.team}`, col.primary) : null;
  const handleSprite = getObjectsGfxSprite('flag');
  const ilumSprite = getObjectsGfxSprite('ilum');

  const sk = flag.skeleton;
  if (sk && sk.pos.length >= 5) {
    const p1 = sk.pos[1];
    const p2 = sk.pos[2];
    const p3 = sk.pos[3];
    const p4 = sk.pos[4];
    const midX = p1.x + (p2.x - p1.x) * 0.5;
    const midY = p1.y + (p2.y - p1.y) * 0.5;
    const poleAng = Math.atan2(p2.y - p1.y, p2.x - p1.x);

    // Flag handle from objects-gfx/flag (Things.pas:1128)
    if (handleSprite) {
      const hw = handleSprite instanceof HTMLImageElement ? handleSprite.naturalWidth : handleSprite.width;
      const hh = handleSprite instanceof HTMLImageElement ? handleSprite.naturalHeight : handleSprite.height;
      if (hw > 0 && hh > 0) {
        const sc = computeSpriteScale(hw, hh, 'objects-gfx/flag', false, false, handleSprite);
        ctx.save();
        ctx.translate(p1.x, p1.y);
        ctx.rotate(poleAng);
        ctx.drawImage(handleSprite, 0, -hh * sc * 0.5, hw * sc, hh * sc);
        ctx.restore();
      }
    }

    // Pulsing base glow from objects-gfx/ilum when flag.atHome (Things.pas:1130-1136)
    if (flag.atHome && ilumSprite) {
      const ilumAlpha = Math.abs(5 + 20 * Math.sin(5.1 * (ticks / 60))) / 255;
      const iw = ilumSprite instanceof HTMLImageElement ? ilumSprite.naturalWidth : ilumSprite.width;
      const ih = ilumSprite instanceof HTMLImageElement ? ilumSprite.naturalHeight : ilumSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, 'objects-gfx/ilum', false, false, ilumSprite);
        ctx.save();
        ctx.globalAlpha = ilumAlpha;
        ctx.drawImage(ilumSprite, midX - iw * sc * 0.5, midY - ih * sc * 0.5, iw * sc, ih * sc);
        ctx.restore();
      }
    }

    if (flagSprite) {
      // Exact Things.pas:1322-1338 live cloth quad: v0=Pos2 (TL), v1=mid (BL), v2=Pos4 (BR), v3=Pos3 (TR)
      drawTexturedQuad(ctx, flagSprite, p2, { x: midX, y: midY }, p4, p3);
      return;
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
    ctx.lineTo(midX, midY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(flag.x, flag.y);

  if (flag.atHome && ilumSprite) {
    const ilumAlpha = Math.abs(5 + 20 * Math.sin(5.1 * (ticks / 60))) / 255;
    const iw = ilumSprite instanceof HTMLImageElement ? ilumSprite.naturalWidth : ilumSprite.width;
    const ih = ilumSprite instanceof HTMLImageElement ? ilumSprite.naturalHeight : ilumSprite.height;
    if (iw > 0 && ih > 0) {
      const sc = computeSpriteScale(iw, ih, 'objects-gfx/ilum', false, false, ilumSprite);
      ctx.save();
      ctx.globalAlpha = ilumAlpha;
      ctx.drawImage(ilumSprite, -iw * sc * 0.5, -24 - ih * sc * 0.5, iw * sc, ih * sc);
      ctx.restore();
    }
  }

  if (flagSprite) {
    const iw = flagSprite instanceof HTMLImageElement ? flagSprite.naturalWidth : flagSprite.width;
    const ih = flagSprite instanceof HTMLImageElement ? flagSprite.naturalHeight : flagSprite.height;
    if (iw > 0 && ih > 0) {
      const sc = computeSpriteScale(iw, ih, mode === 'inf' ? 'textures/objects/infflag' : 'textures/objects/flag', false, false, rawFlag ?? flagSprite);
      ctx.drawImage(flagSprite, -iw * sc * 0.2, -ih * sc, iw * sc, ih * sc);
      ctx.restore();
      return;
    }
  }

  // Minimal bare pole + flat triangle when objects sprite is not uploaded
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

  // Stationary gun tripod: weapons-gfx/m2-stat if uploaded, else minimal tripod lines
  const m2StatSprite = getWeaponSpriteByName(['m2-stat']);
  if (m2StatSprite) {
    const sw = m2StatSprite instanceof HTMLImageElement ? m2StatSprite.naturalWidth : m2StatSprite.width;
    const sh = m2StatSprite instanceof HTMLImageElement ? m2StatSprite.naturalHeight : m2StatSprite.height;
    if (sw > 0 && sh > 0) {
      const sc = computeSpriteScale(sw, sh, 'weapons-gfx/m2-stat', false, false, m2StatSprite);
      const dw = sw * sc;
      const dh = sh * sc;
      ctx.drawImage(m2StatSprite, -dw * 0.5, -dh, dw, dh);
    }
  } else {
    ctx.strokeStyle = '#4a5258';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(-12, 0);
    ctx.moveTo(0, -24);
    ctx.lineTo(12, 0);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -24);
  ctx.rotate(gun.angle);
  const m2Facing: 1 | -1 = Math.cos(gun.angle) >= 0 ? 1 : -1;
  const m2Sprite = getWeaponSpriteForFacing('m2', m2Facing);
  if (m2Sprite) {
    const sw = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalWidth : m2Sprite.width;
    const sh = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalHeight : m2Sprite.height;
    if (sw > 0 && sh > 0) {
      const m2Stem = m2Facing === -1 ? 'weapons-gfx/m2-2' : 'weapons-gfx/m2';
      const sc = computeSpriteScale(sw, sh, m2Stem, false, false, m2Sprite);
      const dw = sw * sc;
      const dh = sh * sc;
      const cg = Math.max(0, 255 - 10 * gun.heat);
      const cb = Math.max(0, 255 - 13 * gun.heat);
      const m2Color = `rgb(255,${cg},${cb})`;
      const drawnM2 =
        gun.heat > 0
          ? (tintSprite(m2Sprite, `m2_${m2Facing}_${gun.heat}`, m2Color) ?? m2Sprite)
          : m2Sprite;
      ctx.save();
      if (m2Facing === -1 && m2Sprite === getWeaponSprite('m2')) {
        ctx.scale(1, -1);
      }
      ctx.drawImage(drawnM2, -5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  } else {
    // Plain geometric barrel bar matching engine.ts muzzle distance (32) when weapons-gfx/m2 is not uploaded
    ctx.fillStyle = gun.overheated ? '#b84b35' : '#3a4248';
    ctx.fillRect(-8, -2.5, 40, 5);
    ctx.strokeStyle = '#8b969e';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-8, -2.5, 40, 5);
  }
  ctx.restore();

  ctx.restore();
}

function drawSoldier(
  ctx: CanvasRenderingContext2D,
  p: Player,
  engine: SoldatEngine,
  me: Player | undefined
): void {
  const isMe = p.id === engine.myPlayerId;
  const activeSlot = engine.getActiveSlot(p);
  const backSlot = p.activeSlot === 'primary' ? p.secondary : p.primary;
  const wDef = getWeaponDef(activeSlot.id, engine.config.realistic);

  const ceaseFireMax = engine.config.survival ? DEFAULT_CEASEFIRE_TIME * 3 : DEFAULT_CEASEFIRE_TIME;
  if (p.invulnTimer > ceaseFireMax - 5) return;
  const vis = engine.config.realistic ? (p.visible ?? 45) : 45;
  if (engine.config.realistic && vis === 0) return;

  let baseAlpha = 1;
  if (p.bonus === 'predator') {
    baseAlpha = PREDATORALPHA / 255;
  } else if (p.invulnTimer > 0) {
    baseAlpha = Math.abs(100 + 70 * Math.sin(engine.ticks * 0.085)) / 255;
  }
  const dmgThreshold = 90 - (engine.config.realistic ? 40 : 0);
  const showDmg = p.health <= dmgThreshold;
  let bloodAlpha = showDmg ? Math.max(0, Math.min(1, (200 - Math.round(p.health)) / 255)) : 0;
  if (engine.config.realistic && vis > 0 && vis < 45 && baseAlpha > 60 / 255) {
    baseAlpha = (3 * vis) / 255;
    bloodAlpha = 0;
  }

  ctx.save();
  const sk = p.skeleton && p.skeleton.pos.length > 20 ? p.skeleton : null;
  let drawnExact = false;

  if (sk) {
    drawnExact = renderGostekFromSkeleton(ctx, {
      sk,
      facing: p.facing,
      team: p.team,
      shirtColor: p.shirtColor,
      pantsColor: p.pantsColor,
      skinColor: p.skinColor,
      hairColor: p.hairColor,
      hairStyle: p.hairStyle ?? 0,
      chainStyle: p.chainStyle ?? 0,
      headStyle: p.headStyle,
      helmetOn: p.helmetOn,
      hasCigar: p.hasCigar ?? 0,
      health: p.health,
      vest: p.vest,
      jetting: p.jetting,
      jetFuel: p.jetFuel,
      primaryWeaponId: activeSlot.id,
      primaryAmmo: activeSlot.ammo,
      primaryReloadTimer: activeSlot.reloadTimer,
      secondaryWeaponId: backSlot.id,
      hasKnife: p.hasKnife,
      grenadeIsCluster: p.hasClusters,
      grenadeAmmo: p.grenades,
      bodyAnimId: p.bodyAnimId ?? ANIM_ID.STAND,
      bodyAnimFrame: p.bodyAnimFrame ?? 1,
      fired: p.fired ?? 0,
      baseAlpha,
      bloodAlpha,
      realistic: engine.config.realistic,
      deadMeat: false,
      headLost: false,
    });
  }

  // Parachute (Things.pas:1164-1215): draw gostek-gfx/para-rope and para/para2 when active
  if (p.hasParachute) {
    const ax = sk?.pos[10]?.x ?? p.x;
    const ay = (sk?.pos[10]?.y ?? p.y - 22);
    const canopyY = ay - 46;
    const ropeImg = getGostekSprite(['para-rope']);
    const paraImg = getGostekSprite(['para']);
    const para2Img = getGostekSprite(['para2']);
    ctx.save();
    ctx.globalAlpha = baseAlpha;
    if (ropeImg) {
      const rw = ropeImg instanceof HTMLImageElement ? ropeImg.naturalWidth : ropeImg.width;
      const rh = ropeImg instanceof HTMLImageElement ? ropeImg.naturalHeight : ropeImg.height;
      if (rw > 0 && rh > 0) {
        const sc = computeSpriteScale(rw, rh, 'gostek-gfx/para-rope', false, false, ropeImg);
        for (const tx of [-22, 0, 22]) {
          const ang = Math.atan2(canopyY - ay, tx);
          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(ang);
          ctx.drawImage(ropeImg, 0, -rh * sc * 0.5, Math.hypot(tx, canopyY - ay), rh * sc);
          ctx.restore();
        }
      }
    } else {
      ctx.strokeStyle = 'rgba(220,220,210,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const tx of [-22, 0, 22]) {
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + tx, canopyY);
      }
      ctx.stroke();
    }
    if (paraImg && para2Img) {
      const pw = paraImg instanceof HTMLImageElement ? paraImg.naturalWidth : paraImg.width;
      const ph = paraImg instanceof HTMLImageElement ? paraImg.naturalHeight : paraImg.height;
      const sc = computeSpriteScale(pw, ph, 'gostek-gfx/para', false, false, paraImg);
      const dw = pw * sc;
      const dh = ph * sc;
      ctx.drawImage(para2Img, ax, canopyY - dh * 0.5, dw, dh);
      ctx.drawImage(paraImg, ax - dw, canopyY - dh * 0.5, dw, dh);
    } else if (paraImg) {
      drawImgScaled(ctx, paraImg, 'gostek-gfx/para', ax, canopyY);
    } else {
      ctx.fillStyle = p.shirtColor;
      ctx.beginPath();
      ctx.arc(ax, canopyY + 6, 24, Math.PI, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  if (!drawnExact) {
    ctx.globalAlpha = baseAlpha;
    if (sk) {
      drawWireframeSkeleton(ctx, sk, p.shirtColor, p.pantsColor, p.skinColor, false);
      const knifeGone = wDef.id === 'knife' && !p.hasKnife;
      if (!knifeGone && sk.pos[15] && sk.pos[16]) {
        const ang = Math.atan2(sk.pos[15].y - sk.pos[16].y, sk.pos[15].x - sk.pos[16].x);
        ctx.save();
        ctx.translate(sk.pos[16].x, sk.pos[16].y);
        ctx.rotate(ang);
        drawWeaponSilhouette(ctx, wDef, 0, 0, p.facing);
        ctx.restore();
      }
    } else {
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = p.shirtColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.strokeStyle = p.skinColor;
      ctx.beginPath();
      ctx.arc(0, -27, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.translate(0, -18);
      ctx.rotate(p.aimAngle);
      drawWeaponSilhouette(ctx, wDef, 0, 0, p.facing);
    }
  }

  // Teammate name above head in team modes (OpenSoldat never draws floating names on enemies)
  if (!isMe && me && me.team !== 0 && p.team === me.team && engine.config.showNames && p.bonus !== 'predator') {
    const tc = TEAM_COLORS[p.team];
    const labelX = sk?.pos[12] ? sk.pos[12].x : p.x;
    const labelY = sk?.pos[12] ? sk.pos[12].y - 16 : p.y - 42;
    ctx.globalAlpha = baseAlpha;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(p.name, labelX + 1, labelY + 1);
    ctx.fillStyle = tc.light;
    ctx.fillText(p.name, labelX, labelY);
  }

  ctx.restore();
}

function drawWeaponSpriteImage(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLImageElement | HTMLCanvasElement,
  stemPath: string,
  ox: number,
  oy: number,
  facing: number,
  flipY: boolean
): void {
  const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
  const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
  if (sw <= 0 || sh <= 0) return;
  const scale = computeSpriteScale(sw, sh, stemPath, false, isRestrictedWeaponStem(stemPath, sprite), sprite);
  const drawW = sw * scale;
  const drawH = sh * scale;
  ctx.save();
  ctx.translate(ox, oy);
  if (flipY && facing === -1) ctx.scale(1, -1);
  ctx.drawImage(sprite, -drawW * 0.25, -drawH * 0.5, drawW, drawH);
  ctx.restore();
}

function drawWeaponSilhouette(
  ctx: CanvasRenderingContext2D,
  wDef: WeaponDef,
  ox: number,
  oy: number,
  facing: number,
  drawClip = false,
  isGroundDrop = false
): void {
  ctx.save();
  ctx.translate(ox, oy);

  const wLen = FALLBACK_BARREL_LENGTH[wDef.id] ?? 18;
  const f: 1 | -1 = facing === -1 ? -1 : 1;
  const groundKeyMap: Partial<Record<WeaponId, string>> = {
    colt: 'n-colt1911',
    eagle: 'n-deserteagle',
    bow: 'n-bow',
  };
  const nBase = isGroundDrop ? groundKeyMap[wDef.id] : undefined;
  const groundSprite = nBase
    ? getWeaponSpriteByName(f === -1 ? [`${nBase}-2`, nBase] : [nBase])
    : null;
  const customSprite = groundSprite ?? getWeaponSpriteForFacing(wDef.id, f);
  if (customSprite) {
    const isUnflipped = groundSprite
      ? f === -1 && groundSprite === getWeaponSpriteByName([nBase!])
      : f === -1 && customSprite === getWeaponSprite(wDef.id);
    const stemPath = groundSprite && nBase ? `weapons-gfx/${nBase}` : `weapons-gfx/${wDef.id}`;
    drawWeaponSpriteImage(ctx, customSprite, stemPath, 0, 0, f, isUnflipped);
    if (drawClip && wDef.clipReload) {
      const clipSprite = getWeaponClipSprite(wDef.id, f);
      if (clipSprite) {
        drawWeaponSpriteImage(ctx, clipSprite, getWeaponClipStem(wDef.id), 0, 0, f, isUnflipped);
      }
    }
    ctx.restore();
    return;
  }

  ctx.scale(1, facing);
  // Minimal geometric barrel line when weapons-gfx sprite has not been uploaded
  ctx.fillStyle = '#252b2f';
  ctx.fillRect(-3, -2, wLen + 2, 4);
  ctx.strokeStyle = '#9aa8a0';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-3, -2, wLen + 2, 4);

  ctx.restore();
}

export function drawBullet(ctx: CanvasRenderingContext2D, b: SoldatEngine['bullets'][number], ticks: number): void {
  const degToRad = Math.PI / 180;
  const velLen = Math.hypot(b.vx, b.vy);
  const ang = Math.atan2(b.vy, b.vx);

  if (b.style === 'fragnade') {
    if (b.timeout < GRENADE_TIMEOUT - 3 && b.trail.length >= 2) {
      const ox = b.vy > 0 ? -1 : 1;
      const oy = b.vx > 0 ? 1 : -1;
      ctx.save();
      ctx.globalAlpha = Math.round(BULLETALPHA * 0.75) / 255;
      ctx.strokeStyle = '#64ff64';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(b.trail[0].x + ox, b.trail[0].y - 3 + oy);
      ctx.lineTo(b.x + ox, b.y - 3 + oy);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(b.x, b.y - 2);
    const nadeSprite = getWeaponSprite('fragnade');
    if (nadeSprite) {
      const iw = nadeSprite instanceof HTMLImageElement ? nadeSprite.naturalWidth : nadeSprite.width;
      const ih = nadeSprite instanceof HTMLImageElement ? nadeSprite.naturalHeight : nadeSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, 'weapons-gfx/frag-grenade', false, false, nadeSprite);
        const dw = iw * sc;
        const dh = ih * sc;
        ctx.drawImage(nadeSprite, -dw * 0.5, -dh * 0.5, dw, dh);
      }
    } else {
      ctx.fillStyle = '#4a5c3f';
      ctx.strokeStyle = '#141a12';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (b.style === 'clusternade' || b.style === 'cluster') {
    ctx.save();
    if (b.style === 'clusternade') {
      ctx.translate(b.x, b.y - 2);
      ctx.rotate(-b.timeout * 5 * degToRad * (b.vx < 0 ? -1 : 1));
    } else {
      ctx.translate(b.x, b.y - 2);
    }
    const nadeSprite = getWeaponSprite(b.style === 'cluster' ? 'cluster' : 'clusternade');
    if (nadeSprite) {
      const iw = nadeSprite instanceof HTMLImageElement ? nadeSprite.naturalWidth : nadeSprite.width;
      const ih = nadeSprite instanceof HTMLImageElement ? nadeSprite.naturalHeight : nadeSprite.height;
      if (iw > 0 && ih > 0) {
        const stem = b.style === 'cluster' ? 'weapons-gfx/cluster' : 'weapons-gfx/cluster-grenade';
        const sc = computeSpriteScale(iw, ih, stem, false, false, nadeSprite);
        const dw = iw * sc;
        const dh = ih * sc;
        ctx.drawImage(nadeSprite, -dw * 0.5, -dh * 0.5, dw, dh);
      }
    } else {
      ctx.fillStyle = b.style === 'clusternade' ? '#d4a334' : '#e85d22';
      ctx.strokeStyle = '#141a12';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.style === 'cluster' ? 3.5 : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (b.style === 'm79') {
    if (b.timeout < BULLET_TIMEOUT - 2) {
      ctx.save();
      ctx.translate(b.x, b.y + 1);
      ctx.rotate(-b.timeout * 6 * degToRad);
      ctx.globalAlpha = 252 / 255;
      const projSprite = getWeaponSpriteByName(['m79-bullet']);
      if (projSprite) {
        const iw = projSprite instanceof HTMLImageElement ? projSprite.naturalWidth : projSprite.width;
        const ih = projSprite instanceof HTMLImageElement ? projSprite.naturalHeight : projSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/m79-bullet', false, false, projSprite);
          const dw = iw * sc;
          const dh = ih * sc;
          ctx.drawImage(projSprite, -dw * 0.5, -dh * 0.5, dw, dh);
        }
      } else {
        ctx.fillStyle = '#f0c854';
        ctx.beginPath();
        ctx.ellipse(-4, 0, 5, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2e30';
        ctx.fillRect(-3, -2.5, 9, 5);
      }
      ctx.restore();

      if (b.timeout < BULLET_TIMEOUT - 4 && b.trail.length >= 2) {
        const ox = b.vy > 0 ? -1 : 1;
        const oy = b.vx > 0 ? 1 : -1;
        ctx.save();
        ctx.globalAlpha = BULLETALPHA / 255;
        ctx.strokeStyle = '#ffff55';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x + ox, b.trail[0].y + oy);
        ctx.lineTo(b.x + ox, b.y + oy);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  if (b.style === 'law') {
    if (b.timeout < BULLET_TIMEOUT - 2) {
      const px = b.x + b.vx;
      const py = b.y + b.vy;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + Math.PI);
      const projSprite = getWeaponSpriteByName(['missile']);
      if (projSprite) {
        const iw = projSprite instanceof HTMLImageElement ? projSprite.naturalWidth : projSprite.width;
        const ih = projSprite instanceof HTMLImageElement ? projSprite.naturalHeight : projSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/missile', false, false, projSprite);
          const dh = ih * sc;
          ctx.drawImage(projSprite, 0, -dh * 0.5, iw * sc, dh);
        }
      } else {
        ctx.fillStyle = '#ff9d2e';
        ctx.beginPath();
        ctx.ellipse(4, 0, 5, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a2e30';
        ctx.fillRect(-6, -2.5, 9, 5);
      }
      ctx.restore();

      if (b.timeout < BULLET_TIMEOUT - 7 && b.trail.length >= 2) {
        ctx.save();
        ctx.globalAlpha = Math.trunc(BULLETALPHA / 5) / 255;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  if (b.style === 'thrownknife') {
    // Exact Bullets.pas:1063-1073: pivot (4, 1), GfxDrawSprite negates Roto
    const roto = b.timeout / Math.PI;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.stuck ? ang : b.vx >= 0 ? -roto : roto);
    const knifeSprite = getWeaponSpriteByName(b.vx >= 0 ? ['knife'] : ['knife2', 'knife']);
    if (knifeSprite) {
      const iw = knifeSprite instanceof HTMLImageElement ? knifeSprite.naturalWidth : knifeSprite.width;
      const ih = knifeSprite instanceof HTMLImageElement ? knifeSprite.naturalHeight : knifeSprite.height;
      if (iw > 0 && ih > 0) {
        const stem = b.vx >= 0 ? 'weapons-gfx/knife' : 'weapons-gfx/knife2';
        const sc = computeSpriteScale(iw, ih, stem, false, true, knifeSprite);
        const dh = ih * sc;
        ctx.drawImage(knifeSprite, -4, -dh * 0.5, iw * sc, dh);
      }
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
    ctx.restore();
    return;
  }

  if (b.style === 'arrow' || b.style === 'flamearrow') {
    if (b.timeout < BULLET_TIMEOUT - 2) {
      const px = b.x + b.vx;
      const py = b.y + b.vy;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + Math.PI);
      const arrowSprite = getWeaponSpriteByName(['arrow']);
      if (arrowSprite) {
        const iw = arrowSprite instanceof HTMLImageElement ? arrowSprite.naturalWidth : arrowSprite.width;
        const ih = arrowSprite instanceof HTMLImageElement ? arrowSprite.naturalHeight : arrowSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/arrow', false, false, arrowSprite);
          const dh = ih * sc;
          ctx.drawImage(arrowSprite, 0, -dh * 0.5, iw * sc, dh);
        }
      } else {
        ctx.strokeStyle = b.style === 'flamearrow' ? '#ff9624' : '#e6eef2';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(16, 0);
        ctx.stroke();
      }
      ctx.restore();

      if (b.style === 'arrow' && b.timeout > ARROW_RESIST && b.trail.length >= 2) {
        ctx.save();
        ctx.globalAlpha = Math.trunc(BULLETALPHA / 7) / 255;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  if (b.style === 'flame') {
    // Exact Bullets.pas:982-989: (x - 8, y - 17), sparks-gfx/flames/explode{16 - trunc(timeout / 2)}
    const frame = Math.max(1, Math.min(16, 16 - Math.trunc(b.timeout / 2)));
    const flameSprite = getSparkSprite(`flames/explode${frame}`);
    if (flameSprite) {
      const iw = flameSprite instanceof HTMLImageElement ? flameSprite.naturalWidth : flameSprite.width;
      const ih = flameSprite instanceof HTMLImageElement ? flameSprite.naturalHeight : flameSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, `sparks-gfx/flames/explode${frame}`, false, false, flameSprite);
        ctx.drawImage(flameSprite, b.x - 8, b.y - 17, iw * sc, ih * sc);
      }
    } else {
      ctx.fillStyle = frame > 8 ? 'rgba(255, 130, 28, 0.85)' : 'rgba(255, 232, 95, 0.9)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(4, 12 - b.timeout * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (b.style === 'shotgun') {
    // Exact Bullets.pas:925-946: skip first 3 ticks while inside barrel, draw from BulletPos + BulletVel
    if (b.timeout < BULLET_TIMEOUT - 2) {
      const px = b.x + b.vx;
      const py = b.y + b.vy;
      const spasSprite = getWeaponSpriteByName(['spas12-bullet']);
      if (spasSprite) {
        const iw = spasSprite instanceof HTMLImageElement ? spasSprite.naturalWidth : spasSprite.width;
        const ih = spasSprite instanceof HTMLImageElement ? spasSprite.naturalHeight : spasSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/spas12-bullet', false, false, spasSprite);
          const drawLen = iw * sc;
          const dh = ih * sc;
          ctx.save();
          ctx.globalAlpha = 150 / 255;
          ctx.translate(px, py);
          ctx.rotate(ang + Math.PI);
          ctx.drawImage(spasSprite, 0, -dh * 0.5, drawLen, dh);
          ctx.restore();
        }
      } else {
        const tailLen = Math.max(velLen, 6);
        const tx = px - Math.cos(ang) * tailLen;
        const ty = py - Math.sin(ang) * tailLen;
        ctx.save();
        ctx.globalAlpha = 180 / 255;
        ctx.strokeStyle = '#ffdf9a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
      }
      if (b.timeout < BULLET_TIMEOUT - 3 && b.trail.length >= 2) {
        ctx.save();
        ctx.globalAlpha = Math.trunc(BULLETALPHA / 5) / 255;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  if (b.style === 'm2') {
    // Exact Bullets.pas:1075-1106: skip first 3 ticks, draw from BulletPos + BulletVel
    if (b.timeout < M2BULLET_TIMEOUT - 2) {
      const px = b.x + b.vx;
      const py = b.y + b.vy;
      const bulletSprite = getWeaponSpriteByName(['bullet']);
      const scaleX = Math.abs(velLen / BULLETTRAIL);
      ctx.save();
      ctx.globalAlpha = Math.min(255, BULLETALPHA * 2) / 255;
      if (bulletSprite) {
        const tinted = tintSprite(bulletSprite, 'bullet_m2', '#ffbf77') ?? bulletSprite;
        const iw = tinted instanceof HTMLImageElement ? tinted.naturalWidth : tinted.width;
        const ih = tinted instanceof HTMLImageElement ? tinted.naturalHeight : tinted.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/bullet', false, false, bulletSprite);
          const drawLen = iw * sc * scaleX;
          const dh = ih * sc * 1.2;
          ctx.translate(px, py);
          ctx.rotate(ang + Math.PI);
          ctx.drawImage(tinted, 0, -dh * 0.5, drawLen, dh);
        }
      } else {
        const tailLen = Math.max(velLen, 10);
        const tx = px - Math.cos(ang) * tailLen;
        const ty = py - Math.sin(ang) * tailLen;
        ctx.strokeStyle = '#ffbf77';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.restore();

      if (b.timeout < M2BULLET_TIMEOUT - 13 && b.trail.length >= 2) {
        ctx.save();
        ctx.globalAlpha = Math.trunc(BULLETALPHA / 5) / 255;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(b.trail[0].x, b.trail[0].y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();

        const smudge = getWeaponSpriteByName(['smudge']);
        if (smudge) {
          const iw = smudge instanceof HTMLImageElement ? smudge.naturalWidth : smudge.width;
          const ih = smudge instanceof HTMLImageElement ? smudge.naturalHeight : smudge.height;
          if (iw > 0 && ih > 0) {
            const sVar = 1 + 0.35 * Math.sin(ticks * 0.25);
            const sc = computeSpriteScale(iw, ih, 'weapons-gfx/smudge', false, false, smudge);
            const sx = Math.abs(velLen / (sVar + 2.5));
            const dh = ih * sc * sVar;
            ctx.save();
            ctx.globalAlpha = Math.trunc(BULLETALPHA / 6) / 255;
            ctx.translate(b.x, b.y);
            ctx.rotate(ang + Math.PI);
            ctx.drawImage(smudge, 0, -dh * 0.5, iw * sc * sx, dh);
            ctx.restore();
          }
        }
      }
    }
    return;
  }

  // Exact Bullets.pas:814-890: BULLET_STYLE_PLAIN — skip first 3 ticks while inside barrel, draw from BulletPos + BulletVel
  if (b.timeout < BULLET_TIMEOUT - 2) {
    const px = b.x + b.vx;
    const py = b.y + b.vy;
    const scaleX = velLen / BULLETTRAIL;
    const rawAlpha = ((b.hitMultiply * scaleX * scaleX) / 4.63) * 255;
    const alphaByte = Math.max(50, Math.min(230, Math.round(rawAlpha)));
    const plainSprite = getWeaponBulletSprite(b.weaponId);
    if (plainSprite) {
      const iw = plainSprite instanceof HTMLImageElement ? plainSprite.naturalWidth : plainSprite.width;
      const ih = plainSprite instanceof HTMLImageElement ? plainSprite.naturalHeight : plainSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, `weapons-gfx/${b.weaponId}-bullet`, false, false, plainSprite);
        const drawLen = iw * sc * scaleX;
        const dh = ih * sc;
        ctx.save();
        ctx.globalAlpha = alphaByte / 255;
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI);
        ctx.drawImage(plainSprite, 0, -dh * 0.5, drawLen, dh);
        ctx.restore();
      }
    } else {
      const tailLen = Math.max(velLen, 10);
      const tx = px - Math.cos(ang) * tailLen;
      const ty = py - Math.sin(ang) * tailLen;
      ctx.save();
      ctx.globalAlpha = alphaByte / 255;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = b.weaponId === 'barrett' ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.restore();
    }
    if (b.trail.length >= 2 && b.timeout < BULLET_TIMEOUT - 7) {
      ctx.save();
      ctx.globalAlpha = Math.trunc(BULLETALPHA / 2) / 255;
      ctx.strokeStyle = (b.hitBodyId ?? 0) > 0 ? '#ffdddd' : '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(b.trail[0].x, b.trail[0].y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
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

  const targets: { x: number; y: number; color: string }[] = [];
  if (
    engine.config.mode === 'ctf' ||
    engine.config.mode === 'inf' ||
    engine.config.mode === 'pm' ||
    engine.config.mode === 'htf'
  ) {
    for (const flag of engine.flags) {
      targets.push({ x: flag.x, y: flag.y - 24, color: '#dcdc33' });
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
    const arrowUi = getInterfaceSprite(['arrow']);
    if (arrowUi) {
      const tinted = tintSprite(arrowUi, `arrow_${t.color}`, t.color) ?? arrowUi;
      const aw = arrowUi instanceof HTMLImageElement ? arrowUi.naturalWidth : arrowUi.width;
      const ah = arrowUi instanceof HTMLImageElement ? arrowUi.naturalHeight : arrowUi.height;
      if (aw > 0 && ah > 0) {
        const uiScale = height / DEFAULT_HEIGHT;
        const sc = computeSpriteScale(aw, ah, 'interface-gfx/arrow', false, false, arrowUi) * uiScale;
        ctx.drawImage(tinted, -aw * sc * 0.5, -ah * sc * 0.5, aw * sc, ah * sc);
      }
    } else {
      ctx.fillStyle = t.color;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -5);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
    }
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

  // Flags on minimap (InterfaceGraphics.pas:2505-2525): only show home flag in CTF/INF and uncarried flag in HTF
  const mMode = engine.config.mode;
  for (const f of engine.flags) {
    if (f.carrierId !== null) continue;
    if ((mMode === 'ctf' || mMode === 'inf') && !f.atHome) continue;
    ctx.fillStyle = f.team === 1 ? '#ff0000' : f.team === 2 ? '#1313ff' : '#ffff00';
    ctx.fillRect(f.x * sx - 2.5, f.y * sy - 2.5, 5, 5);
  }

  // Rambo bow on minimap (InterfaceGraphics.pas:2527-2532)
  if (mMode === 'rambo') {
    for (const pk of engine.pickups) {
      if (pk.active && pk.kind === 'bow') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pk.x * sx - 2, pk.y * sy - 2, 4, 4);
      }
    }
  }

  // Players on minimap: InterfaceGraphics.pas:2536-2565 renders only self & teammates (never enemies)
  const me = engine.getMyPlayer();
  for (const p of engine.players) {
    if (!p.alive) continue;
    const isSelf = p.id === engine.myPlayerId;
    const isTeammate = me && me.team !== 0 && p.team === me.team;
    if (!isSelf && !isTeammate) continue;
    ctx.fillStyle =
      p.carryingFlag !== 0 || p.carryingYellowFlag
        ? '#ffff00'
        : isSelf
          ? '#ffffff'
          : p.team === 1
            ? '#ff0000'
            : p.team === 2
              ? '#1313ff'
              : p.team === 3
                ? '#ffff00'
                : '#00ff00';
    ctx.beginPath();
    ctx.arc(p.x * sx, p.y * sy, isSelf ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSniperLine(
  ctx: CanvasRenderingContext2D,
  me: Player,
  camera: { x: number; y: number; zoom: number },
  width: number,
  height: number,
  mouseX: number,
  mouseY: number
): void {
  const handPos = me.skeleton?.pos[15] ?? { x: me.x, y: me.y - 18 };
  const sx = (handPos.x - camera.x) * camera.zoom + width / 2;
  const sy = (handPos.y - camera.y) * camera.zoom + height / 2;
  const len = Math.hypot(mouseX - sx, mouseY - sy);
  if (len <= 0 || len >= 1200) return;

  const ang = Math.atan2(mouseY - sy, mouseX - sx);
  const sightSprite = getInterfaceSprite(['sight']);
  const alpha = Math.min(1, ((len / 240) * 32) / 255);
  ctx.save();
  ctx.translate(sx - 1, sy - 1);
  ctx.rotate(ang);
  ctx.globalAlpha = alpha;
  if (sightSprite) {
    const iw = sightSprite instanceof HTMLImageElement ? sightSprite.naturalWidth : sightSprite.width;
    const ih = sightSprite instanceof HTMLImageElement ? sightSprite.naturalHeight : sightSprite.height;
    const uiScale = height / DEFAULT_HEIGHT;
    const sc = computeSpriteScale(iw, ih, 'interface-gfx/sight', false, false, sightSprite);
    const drawH = Math.max(1, ih * sc * uiScale * (len / DEFAULT_HEIGHT));
    ctx.drawImage(sightSprite, 0, -drawH * 0.5, len, drawH);
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  me: Player,
  mouseX: number,
  mouseY: number,
  height: number,
  realistic: boolean,
  cursorText: string,
  cursorFriendly: boolean,
  sniperLine = false
): void {
  // Exact InterfaceGraphics.pas:2289-2332, 3026-3034 crosshair scaling, color & CursorText
  const activeSlot = me.activeSlot === 'primary' ? me.primary : me.secondary;
  const effId = activeSlot.id === 'knife' && !me.hasKnife ? 'noweapon' : activeSlot.id;
  const moveAccBase = getWeaponDef(effId, realistic).movementAcc;
  const moveAcc = getPlayerMoveAcc(me, moveAccBase);
  const inaccuracy = me.binkAccum + moveAcc * 100;
  const baseScale = sniperLine ? 0.5 : 1;
  const cursorScale = (inaccuracy > 0 ? 1 + Math.pow(inaccuracy, 0.6) / 20 : 1) * baseScale;
  const uiScale = height / DEFAULT_HEIGHT;
  const color = cursorText ? (cursorFriendly ? '#33ff33' : '#ff3333') : '#ffffff';

  ctx.save();
  ctx.translate(mouseX, mouseY);
  if (sniperLine && !cursorText) {
    ctx.globalAlpha = 0.5;
  }

  const cursorSprite = getInterfaceSprite(['cursor']);
  if (cursorSprite) {
    const tinted = tintSprite(cursorSprite, `cursor_${color}`, color) ?? cursorSprite;
    const cw = cursorSprite instanceof HTMLImageElement ? cursorSprite.naturalWidth : cursorSprite.width;
    const ch = cursorSprite instanceof HTMLImageElement ? cursorSprite.naturalHeight : cursorSprite.height;
    if (cw > 0 && ch > 0) {
      const sc = computeSpriteScale(cw, ch, 'interface-gfx/cursor', false, false, cursorSprite) * cursorScale * uiScale;
      ctx.drawImage(tinted, -cw * sc * 0.5, -ch * sc * 0.5, cw * sc, ch * sc);
    }
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    drawCrossLines(ctx, 6 * cursorScale);
  }

  if (cursorText) {
    ctx.globalAlpha = 1;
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
