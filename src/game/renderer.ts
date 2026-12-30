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
  getSceneryAnimation,
  getSceneryImage,
  pickAnimatedSceneryFrame,
  getSparkSprite,
  getEdgeTextureImage,
  getTextureImage,
  getTexturePattern,
  getWeaponBulletSprite,
  getWeaponBulletStem,
  getWeaponClipSprite,
  getWeaponClipStem,
  getWeaponShellSprite,
  getWeaponShellStem,
  getWeaponSprite,
  getWeaponSpriteByName,
  getWeaponSpriteForFacing,
  onAssetPackChange,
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
  TICK_RATE,
  WEP_RESTRICT_HEIGHT,
  WEP_RESTRICT_WIDTH,
} from './constants';
import { SoldatEngine } from './engine';
import { hasLineOfSight } from './geometry';
import { GOSTEK_ID, GOSTEK_SPRITES, type GostekSpriteDef } from './gostekData';
import { ANIM_ID, createGostekSkeleton, getPlayerMoveAcc, updateGostekJoints } from './physics';
import type { FlagState, MapPoly, MapSceneryItem, ParticleSystemState, Player, PolyType, Ragdoll, StationaryGun, WeaponId } from './types';
import { getWeaponDef } from './weapons';

// Exact Things.pas:180-185, 223-538 ground weapon base stems & Tex2 clip eligibility
const GROUND_WEAPON_STEMS: Partial<Record<WeaponId, string>> = {
  eagle: 'n-deserteagle',
  mp5: 'mp5',
  ak74: 'ak74',
  steyr: 'steyraug',
  spas12: 'spas12',
  ruger: 'ruger77',
  m79: 'm79',
  barrett: 'barretm82',
  m249: 'm249',
  minigun: 'minigun',
  colt: 'n-colt1911',
  knife: 'knife',
  chainsaw: 'chainsaw',
  law: 'law',
  bow: 'n-bow',
  bow2: 'n-bow',
  flamer: 'flamer',
};

const GROUND_WEAPON_HAS_CLIP = new Set<WeaponId>(['mp5', 'ak74', 'steyr', 'barrett', 'm249']);

// Exact client/Gfx.pas:1508, 2304-2317 (GfxSpriteVertices / GfxDrawSprite):
// m = T(tx, ty) * T(rx, ry) * R(rVert) * T(-rx, -ry) * S(sc, sc), where rVert = -r_call
function drawGfxSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  tx: number,
  ty: number,
  rx: number,
  ry: number,
  rVert: number,
  sc: number
): void {
  const sw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const sh = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (sw <= 0 || sh <= 0) return;
  ctx.save();
  ctx.translate(tx, ty);
  ctx.translate(rx, ry);
  if (rVert !== 0) ctx.rotate(rVert);
  ctx.translate(-rx, -ry);
  ctx.scale(sc, sc);
  ctx.drawImage(img, 0, 0, sw, sh);
  ctx.restore();
}

function isBackgroundPolyType(t: PolyType): boolean {
  // Exact client/MapGraphics.pas:206 BACKPOLY = [POLY_TYPE_BACKGROUND, POLY_TYPE_BACKGROUND_TRANSITION]
  // POLY_TYPE_DOESNT ('background', code 3) is rendered in foreground layer 1 with texture.
  return t === 'backgroundWall' || t === 'backgroundTransition';
}

function interpolateSkeleton(sk: ParticleSystemState, alpha: number): ParticleSystemState {
  if (alpha >= 0.9999 || !sk.oldPos || sk.oldPos.length !== sk.pos.length) return sk;
  const pos = sk.pos.map((pt, i) => {
    const oldPt = sk.oldPos[i];
    if (!oldPt) return pt;
    return {
      x: oldPt.x + (pt.x - oldPt.x) * alpha,
      y: oldPt.y + (pt.y - oldPt.y) * alpha,
    };
  });
  return { ...sk, pos };
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  width: number,
  height: number,
  mouseX: number,
  mouseY: number,
  interpAlpha = 1
): void {
  const { map, camera, prevCamera } = engine;
  const { theme } = map;
  const alpha =
    engine.phase === 'paused' || engine.phase === 'ended'
      ? 1
      : Math.max(0, Math.min(1, interpAlpha));
  const camX = prevCamera ? prevCamera.x + (camera.x - prevCamera.x) * alpha : camera.x;
  const camY = prevCamera ? prevCamera.y + (camera.y - prevCamera.y) * alpha : camera.y;
  const camZoom = prevCamera ? prevCamera.zoom + (camera.zoom - prevCamera.zoom) * alpha : camera.zoom;
  const camPose = { x: camX, y: camY, zoom: camZoom };

  ctx.save();
  ctx.imageSmoothingEnabled = (engine.config.textureFilter ?? 2) !== 1;

  // If no .PMS map is loaded yet, keep canvas neutral and blank
  if (!map.id || map.polys.length === 0) {
    ctx.fillStyle = '#0d1013';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  // 1. Authentic .PMS Sky gradient (or OpenSoldat forceBg override) — cached across frames
  const skyTop = engine.config.forceBg ? engine.config.forceBgColor1 || '#0000ff' : theme.skyTop;
  const skyBottom = engine.config.forceBg ? engine.config.forceBgColor2 || '#0000ff' : theme.skyBottom;
  ctx.fillStyle = getSkyGradient(ctx, height, skyTop, skyBottom);
  ctx.fillRect(0, 0, width, height);

  // Compute visible world bounds once per frame for frustum culling
  const invZoom = camZoom > 1e-4 ? 1 / camZoom : 1;
  const viewHalfW = width * 0.5 * invZoom;
  const viewHalfH = height * 0.5 * invZoom;
  const viewL = camX - viewHalfW - 16;
  const viewR = camX + viewHalfW + 16;
  const viewT = camY - viewHalfH - 16;
  const viewB = camY + viewHalfH + 16;

  // 4. Enter world camera space
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-camX, -camY);

  // Exact client/GameRendering.pas:1010-1058 draw order:
  // 1. Background polys (BACKPOLY: 24, 25)
  const mapTexImg = getTextureImage(map.textureName);
  const mapTexPattern = getTexturePattern(ctx, map.textureName);
  const edgeTexImg = engine.config.smoothEdges ? getEdgeTextureImage(map.textureName) : null;
  for (const poly of map.polys) {
    if (isBackgroundPolyType(poly.type) && isPolyInView(poly, viewL, viewR, viewT, viewB)) {
      drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
    }
  }
  if (edgeTexImg) {
    drawMapEdges(ctx, map.polys, edgeTexImg, 0, viewL, viewR, viewT, viewB);
  }

  // Exact GameRendering.pas:1001: if r_animations.Value then UpdateProps(TimeElapsed)
  if (engine.config.animations !== false) {
    lastSceneryAnimTimeSec = (engine.ticks + alpha) / TICK_RATE;
  }

  // 2. Background .PMS scenery (level 0, exact GameRendering.pas:1018 r_renderbackground)
  if (map.scenery && engine.config.renderBackground !== false) {
    drawSceneryLayer(ctx, map.scenery, 0, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec);
  }

  // Reusable player lookup map for realistic-mode visibility checks
  const me = engine.getMyPlayer();
  if (engine.config.realistic) {
    RENDER_PLAYER_BY_ID.clear();
    for (const pl of engine.players) RENDER_PLAYER_BY_ID.set(pl.id, pl);
  }

  // 3. Bullets & projectiles
  for (const b of engine.bullets) {
    if (engine.config.realistic && me) {
      const owner = RENDER_PLAYER_BY_ID.get(b.ownerId);
      if (owner && (owner.visible ?? 45) === 0 && !hasLineOfSight(b.x, b.y, me.x, me.y - 18, map.polys, width)) {
        continue;
      }
    }
    drawBullet(ctx, b, engine.ticks, alpha);
  }

  // 5. Soldiers (Gosteks) & ragdolls
  for (const r of engine.ragdolls) {
    drawRagdoll(ctx, r, engine.config.realistic, alpha);
  }
  for (const p of engine.players) {
    if (!p.alive) continue;
    drawSoldier(ctx, p, engine, me, alpha);
  }

  // 6. Things: pickups, dropped weapons, flags, stationary M2 turrets
  for (const item of engine.pickups) {
    if (!item.active) continue;
    drawPickup(ctx, item.kind, item.x, item.y, item.skeleton, item.timeOut);
  }
  for (const w of engine.droppedWeapons) {
    if (w.life < 300 && (w.life % 6) < 3) continue;
    const baseStem = GROUND_WEAPON_STEMS[w.weaponId];
    if (!baseStem) continue;
    const f: 1 | -1 = w.facing === -1 ? -1 : 1;
    const candidates =
      f === -1
        ? baseStem === 'knife' || baseStem === 'chainsaw'
          ? [`${baseStem}2`, baseStem]
          : [`${baseStem}-2`, baseStem]
        : [baseStem];
    const sprite = getWeaponSpriteByName(candidates);
    if (!sprite) continue;
    const sw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
    const sh = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
    if (sw <= 0 || sh <= 0) continue;

    // Exact Things.pas:180-185: _p = (Pos1.X, Pos1.Y - 3), _ra = (0, 2), Roto = Angle2Points(Pos1, Pos2), GfxDrawSprite(..., -Roto)
    const p1 = w.skeleton?.pos[1];
    const p2 = w.skeleton?.pos[2];
    const px = p1 ? p1.x : w.x;
    const py = (p1 ? p1.y : w.y) - 3;
    const roto = p1 && p2 ? Math.atan2(p2.y - p1.y, p2.x - p1.x) : w.rot;
    const modStem = `weapons-gfx/${baseStem}`;
    const sc = computeSpriteScale(sw, sh, modStem, false, isRestrictedWeaponStem(modStem, sprite), sprite);
    drawGfxSprite(ctx, sprite, px, py, 0, 2, roto, sc);

    if (w.showClip && GROUND_WEAPON_HAS_CLIP.has(w.weaponId)) {
      const clipSprite = getWeaponClipSprite(w.weaponId, f);
      if (clipSprite) {
        const cw = clipSprite instanceof HTMLImageElement ? clipSprite.naturalWidth : clipSprite.width;
        const ch = clipSprite instanceof HTMLImageElement ? clipSprite.naturalHeight : clipSprite.height;
        if (cw > 0 && ch > 0) {
          const cSc = computeSpriteScale(cw, ch, getWeaponClipStem(w.weaponId), false, false, clipSprite);
          drawGfxSprite(ctx, clipSprite, px, py, 0, 2, roto, cSc);
        }
      }
    }
  }
  for (const flag of engine.flags) {
    if (engine.config.realistic && flag.carrierId !== null) {
      const carrier = RENDER_PLAYER_BY_ID.get(flag.carrierId);
      if (carrier && (carrier.visible ?? 45) === 0) continue;
    }
    drawFlag(ctx, flag, engine.config.mode, engine.ticks);
  }
  for (const gun of engine.stationaryGuns) {
    drawStationaryGun(ctx, gun, engine.ticks);
  }

  // 7. Sparks / particles & explosions (cull off-screen particles before ctx.save)
  const ptMargin = 160;
  for (const pt of engine.particles) {
    if (pt.x < viewL - ptMargin || pt.x > viewR + ptMargin || pt.y < viewT - ptMargin || pt.y > viewB + ptMargin) {
      continue;
    }
    const progress = pt.life / Math.max(1, pt.maxLife);
    const alphaFade = pt.alpha * (1 - progress);
    const l = Math.max(0, pt.maxLife - pt.life);
    const safeL = Math.max(1, l);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alphaFade);

    if (pt.kind === 'flash') {
      // Exact Sparks.pas:242-300, 321-331 explosion frames, dual-frame ghost trail & alpha
      const st = pt.sparkStyle ?? 17;
      const exScale = pt.scale ?? (st === 12 ? 0.75 : st === 13 ? 0.3 : st === 14 ? 2 : st === 15 ? 3 : st === 28 ? 0.5 : 1);
      const ox = st === 12 ? -19 : st === 13 ? -8 : st === 14 ? -50 : st === 15 ? -75 : st === 28 ? -15 : -25;
      const oy = st === 12 ? -38 : st === 13 ? -17 : st === 14 ? -100 : st === 15 ? -150 : st === 28 ? -37 : -50;
      const div = st === 12 || st === 17 ? 4 : 3;
      const frame = Math.max(1, Math.min(16, 16 - Math.round(l / div)));
      if (st === 29) {
        const spark = getSparkSprite('bigsmoke');
        if (spark) {
          const iw = spark instanceof HTMLImageElement ? spark.naturalWidth : spark.width;
          const ih = spark instanceof HTMLImageElement ? spark.naturalHeight : spark.height;
          if (iw > 0 && ih > 0) {
            const baseSc = computeSpriteScale(iw, ih, 'sparks-gfx/bigsmoke', false, false, spark);
            const sx = 0.5 * (0.6 + (75 / safeL) / 96);
            const sy = 0.5 * (0.6 + (75 / safeL) / 90);
            ctx.globalAlpha = Math.max(0, Math.min(1, Math.trunc(2.5 * l) / 255));
            ctx.drawImage(spark, pt.x - 22 * sx, pt.y - 48 + safeL / 1.5, iw * baseSc * sx, ih * baseSc * sy);
          }
        }
      } else {
        const hasGhost = st === 12 || st === 14 || st === 15 || st === 17;
        if (hasGhost && frame - 1 >= 1) {
          const prevSpark = getSparkSprite(`explosion/explode${frame - 1}`);
          if (prevSpark) {
            const piw = prevSpark instanceof HTMLImageElement ? prevSpark.naturalWidth : prevSpark.width;
            const pih = prevSpark instanceof HTMLImageElement ? prevSpark.naturalHeight : prevSpark.height;
            if (piw > 0 && pih > 0) {
              const pSc = computeSpriteScale(piw, pih, `sparks-gfx/explosion/explode${frame - 1}`, false, false, prevSpark);
              const ghostTint = st === 17 ? '#aaaaaa' : '#adadad';
              const drawnGhost = tintSprite(prevSpark, `exp_ghost_${frame - 1}_${ghostTint}`, ghostTint) ?? prevSpark;
              ctx.globalAlpha = 100 / 255;
              ctx.drawImage(drawnGhost, pt.x + ox, pt.y + oy, piw * pSc * exScale, pih * pSc * exScale);
            }
          }
        }
        const spark = getSparkSprite(`explosion/explode${frame}`);
        if (spark) {
          const iw = spark instanceof HTMLImageElement ? spark.naturalWidth : spark.width;
          const ih = spark instanceof HTMLImageElement ? spark.naturalHeight : spark.height;
          if (iw > 0 && ih > 0) {
            const baseSc = computeSpriteScale(iw, ih, `sparks-gfx/explosion/explode${frame}`, false, false, spark);
            const expAlpha =
              st === 12 || st === 17
                ? (255 - 16 * 5 + l) / 255
                : (255 - 2 * l) / 255;
            ctx.globalAlpha = Math.max(0, Math.min(1, expAlpha));
            ctx.drawImage(spark, pt.x + ox, pt.y + oy, iw * baseSc * exScale, ih * baseSc * exScale);
          }
        }
      }
    } else if (pt.kind === 'shell') {
      const shellSprite = getWeaponShellSprite(pt.weaponId);
      const shellStem = getWeaponShellStem(pt.weaponId);
      if (shellSprite) {
        let toDraw: HTMLImageElement | HTMLCanvasElement = shellSprite;
        const genericShell = getWeaponShellSprite(undefined);
        let sx = 1;
        let sy = 1;
        // Exact Sparks.pas:236-237, 267, 273-274 shell scale overrides
        if (shellSprite === genericShell) {
          if (pt.weaponId === 'spas12') {
            sx = 1.1; sy = 1.2;
            toDraw = tintSprite(shellSprite, 'shell_spas12', '#ff3333') ?? shellSprite;
          } else if (pt.weaponId === 'm79') {
            sx = 1; sy = 2;
            toDraw = tintSprite(shellSprite, 'shell_m79', '#8877ff') ?? shellSprite;
          } else if (pt.weaponId === 'ruger') {
            sx = 1.1; sy = 1;
          } else if (pt.weaponId === 'barrett') {
            sx = 1.3; sy = 1;
          }
        }
        drawImgScaled(ctx, toDraw, shellStem, pt.x, pt.y, sx, sy, pt.rot ?? 0);
      }
    } else if (pt.kind === 'clip') {
      const clipSprite = pt.weaponId ? getWeaponClipSprite(pt.weaponId, 1) : null;
      const clipStem = getWeaponClipStem(pt.weaponId);
      if (clipSprite) {
        drawImgScaled(ctx, clipSprite, clipStem, pt.x, pt.y, 1, 1, pt.rot ?? 0);
      }
    } else if (pt.kind === 'debris' || pt.kind === 'gib' || pt.kind === 'spark') {
      if (pt.sparkKind === 'helmet' || pt.sparkKind === 'hat') {
        const gKey = pt.sparkKind === 'hat' ? 'kap' : 'helm';
        const gSprite = getGostekSprite([gKey]);
        if (gSprite) {
          const tinted = tintSprite(gSprite, `debris_${gKey}_${pt.color}`, pt.color) ?? gSprite;
          drawImgScaled(ctx, tinted, `gostek-gfx/${gKey}`, pt.x, pt.y, 1, 1, pt.rot ?? 0, 1, false, true);
        }
      } else {
        const spName = pt.sparkKind ?? (pt.kind === 'gib' ? 'stuff' : 'odprysk');
        const spImg = getSparkSprite(spName) ?? (pt.kind === 'debris' ? getSparkSprite('odprysk') : null);
        if (spImg) {
          const st = pt.sparkStyle ?? 0;
          if (st === 38 || st === 39 || st === 53) {
            ctx.globalAlpha = 105 / 255;
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, 0);
          } else if (st === 26 || st === 27) {
            const col = st === 26 ? '#fffe35' : '#aaaaaa';
            const tinted = tintSprite(spImg, `spark_${spName}_${col}`, col) ?? spImg;
            ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(l * 3 + 154, 255) / 255));
            drawImgScaled(ctx, tinted, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
          } else if (st >= 40 && st <= 43) {
            ctx.globalAlpha = Math.max(0, Math.min(1, Math.trunc(l + 10) / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, (l * 8 * Math.PI) / 180);
          } else if (st >= 44 && st <= 47) {
            ctx.globalAlpha = Math.max(0, Math.min(1, (Math.trunc(l * 2) + 15) / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 0.7, 0.7, pt.rot ?? 0);
          } else if (st === 2) {
            ctx.globalAlpha = Math.max(0, Math.min(1, l / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
          } else if (st === 64) {
            const sc64 = safeL / 35;
            ctx.globalAlpha = Math.max(0, Math.min(1, Math.min(l * 2 + 185, 255) / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y - 1 / sc64, sc64, sc64, pt.rot ?? 0);
          } else if (st === 3) {
            ctx.globalAlpha = Math.max(0, Math.min(1, (l * 3 + 10) / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
          } else if (st === 1) {
            ctx.globalAlpha = Math.max(0, Math.min(1, (l + 10) / 255));
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
          } else {
            const needsTint = spName === 'skrawek' || spName === 'odprysk';
            const toDraw = needsTint ? (tintSprite(spImg, `spark_${spName}_${pt.color}`, pt.color) ?? spImg) : spImg;
            drawImgScaled(ctx, toDraw, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, pt.rot ?? 0);
          }
        }
      }
    } else if (pt.kind === 'smoke' || pt.kind === 'fire' || pt.kind === 'jet') {
      const st = pt.sparkStyle ?? 0;
      if (st === 54) {
        const frame = Math.max(1, Math.min(10, 10 - Math.round(l / 4)));
        const ox = pt.x - 26;
        const oy = pt.y - 48;
        if (frame - 1 >= 1) {
          const prevKey = frame - 1 <= 9 ? `explosion/smoke${frame - 1}` : 'minismoke';
          const prevImg = getSparkSprite(prevKey);
          if (prevImg) {
            const tintedPrev = tintSprite(prevImg, `s54_p_${prevKey}`, '#cccccc') ?? prevImg;
            ctx.globalAlpha = Math.max(0, Math.min(1, (2 * l + 10) / 255));
            drawImgScaled(ctx, tintedPrev, `sparks-gfx/${prevKey}`, ox, oy, 1, 1, 0);
          }
        }
        const curKey = frame <= 9 ? `explosion/smoke${frame}` : 'minismoke';
        const curImg = getSparkSprite(curKey);
        if (curImg) {
          const tintedCur = tintSprite(curImg, `s54_c_${curKey}`, '#dddddd') ?? curImg;
          ctx.globalAlpha = Math.max(0, Math.min(1, (3 * l + 10) / 255));
          drawImgScaled(ctx, tintedCur, `sparks-gfx/${curKey}`, ox, oy, 1, 1, 0);
        }
      } else if (st === 60) {
        const sc60 = 0.5 + 16 / (safeL + 50);
        const sx60 = pt.x - 14 * sc60;
        const sy60 = pt.y - 30;
        const bs = getSparkSprite('bigsmoke');
        if (bs) {
          ctx.globalAlpha = Math.max(0, Math.min(1, Math.trunc(l / 3.3) / 255));
          drawImgScaled(ctx, bs, 'sparks-gfx/bigsmoke', sx60, sy60, sc60, sc60, 0);
        }
        const bs2 = getSparkSprite('bigsmoke2');
        if (bs2) {
          const tintCol = l > 30 ? '#666666' : '#bfbfbf';
          const drawnBs2 = tintSprite(bs2, `s60_${tintCol}`, tintCol) ?? bs2;
          const a2 = l > 30 ? Math.trunc((255 - l) / 9) / 255 : Math.trunc(l) / 255;
          ctx.globalAlpha = Math.max(0, Math.min(1, a2));
          drawImgScaled(ctx, drawnBs2, 'sparks-gfx/bigsmoke2', sx60, sy60, sc60, sc60, 0);
        }
      } else if (st === 24) {
        const bs = getSparkSprite('bigsmoke');
        if (bs) {
          const sx = 0.6 + (75 / safeL) / 126;
          const sy = 0.6 + (75 / safeL) / 120;
          ctx.globalAlpha = Math.max(0, Math.min(1, Math.trunc(3 * l) / 255));
          drawImgScaled(ctx, bs, 'sparks-gfx/bigsmoke', pt.x - 22 * sx, pt.y - 64 + l / 2, sx, sy, 0);
        }
      } else if (st === 59) {
        const sm = getSparkSprite('smoke');
        if (sm) {
          const s59 = 1.5 + (620 / safeL) / 50;
          ctx.globalAlpha = Math.max(0, Math.min(1, (l * 2) / 255));
          drawImgScaled(ctx, sm, 'sparks-gfx/smoke', pt.x, pt.y - (50 - l), s59, s59, 0);
        }
      } else {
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
            pt.scale !== undefined
              ? pt.scale
              : pt.sparkKind === 'spawnspark'
                ? 0.5
                : pt.sparkKind === 'bigsmoke'
                  ? 0.6 + (75 / safeL) / 126
                  : pt.sparkKind === 'plomyk'
                    ? safeL / 35
                    : pt.sparkKind === 'blacksmoke'
                      ? safeL / 75
                      : 1;
          const toDraw =
            pt.kind === 'jet' || pt.sparkKind === 'spawnspark'
              ? (tintSprite(spark, `spark_${sparkKey}_${pt.color}`, pt.color) ?? spark)
              : spark;
          if (pt.sparkKind === 'spawnspark') {
            const off = sMul >= 1 ? 20 : 10;
            const iw = toDraw instanceof HTMLImageElement ? toDraw.naturalWidth : toDraw.width;
            const ih = toDraw instanceof HTMLImageElement ? toDraw.naturalHeight : toDraw.height;
            if (iw > 0 && ih > 0) {
              const baseSc = computeSpriteScale(iw, ih, `sparks-gfx/${sparkKey}`, false, false, spark);
              ctx.translate(pt.x - off, pt.y - off);
              ctx.rotate(pt.rot ?? 0);
              ctx.drawImage(toDraw, 0, 0, iw * baseSc * sMul, ih * baseSc * sMul);
            }
          } else {
            drawImgScaled(ctx, toDraw, `sparks-gfx/${sparkKey}`, pt.x, pt.y, sMul, sMul, pt.rot ?? 0);
          }
        }
      }
    } else {
      const bloodKey = pt.sparkKind === 'splat' ? 'splat' : pt.size > 2.2 ? 'blood' : 'lilblood';
      const bloodSpark = pt.kind === 'blood' ? getSparkSprite(bloodKey) : null;
      if (bloodSpark) {
        // Exact Sparks.pas:224-232, 396: lilblood=0.75, blood=(l>10 ? 0.33 + 10/l : 1), splat=(l>20 ? 0.63 + 10/l : 1)
        const bMul =
          bloodKey === 'lilblood'
            ? 0.75
            : bloodKey === 'splat'
              ? (l > 20 ? 0.63 + 10 / l : 1)
              : l > 10
                ? 0.33 + 10 / l
                : 1;
        drawImgScaled(ctx, bloodSpark, `sparks-gfx/${bloodKey}`, pt.x, pt.y, bMul, bMul, pt.rot ?? 0);
      }
    }
    ctx.restore();
  }

  // 8. Middle .PMS scenery (level 1, exact GameRendering.pas:1040)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 1, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec);
  }

  // 9. Foreground polygons (all non-BACKPOLY including POLY_TYPE_DOESNT = 3, exact GameRendering.pas:1053)
  for (const poly of map.polys) {
    if (!isBackgroundPolyType(poly.type) && isPolyInView(poly, viewL, viewR, viewT, viewB)) {
      drawPolygon(ctx, poly, mapTexPattern, mapTexImg);
    }
  }
  if (edgeTexImg) {
    drawMapEdges(ctx, map.polys, edgeTexImg, 1, viewL, viewR, viewT, viewB);
  }


  // 10. Foreground .PMS scenery (level 2, exact GameRendering.pas:1057)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 2, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec);
  }

  ctx.restore(); // exit world camera space

  const showUi = engine.config.renderUi !== false;

  // Bonus screen overlay (InterfaceGraphics.pas:2116 ui_bonuscolors)
  if (showUi && engine.phase === 'playing' && me && me.bonus !== 'none' && engine.config.bonusColors !== false) {
    const overlayColor =
      me.bonus === 'flamegod'
        ? '#ffff00'
        : me.bonus === 'predator'
          ? '#fe00dc'
          : '#fe0000';
    const overlayAlpha = me.bonus === 'flamegod' ? 62 / 255 : 82 / 255;
    const overlaySprite = getInterfaceSprite(['overlay']);
    if (overlaySprite) {
      ctx.save();
      ctx.globalAlpha = overlayAlpha;
      const tinted = tintSprite(overlaySprite, `overlay_${me.bonus}`, overlayColor) ?? overlaySprite;
      ctx.drawImage(tinted, 0, 0, width, height);
      ctx.restore();
    }
  }

  // Offscreen arrows for flags, Rambo bow, and teammates during team play (InterfaceGraphics.pas)
  if (showUi && engine.phase === 'playing' && me && engine.config.showPlayerIndicator !== false) {
    drawOffscreenIndicators(ctx, engine, width, height, me, camPose);
  }

  // Minimap
  if (showUi && engine.phase === 'playing' && (engine.config.minimapAlpha ?? 90) > 0) {
    drawMinimap(ctx, engine, width, height);
  }

  // Custom dynamic OpenSoldat crosshair (desktop mouse only; touch uses directional world-space reticle)
  if (showUi && engine.phase === 'playing' && !engine.weaponMenuOpen && !engine.touchMode && me) {
    const sniperLine = engine.svSniperLine && engine.uiSniperLine;
    if (sniperLine) {
      drawSniperLine(ctx, me, camPose, width, height, mouseX, mouseY, alpha);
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
const POLY_AABB_CACHE = new WeakMap<MapPoly, { minX: number; minY: number; maxX: number; maxY: number }>();
const RENDER_PLAYER_BY_ID = new Map<number, Player>();
let cachedSkyCtx: CanvasRenderingContext2D | null = null;
let cachedSkyH = -1;
let cachedSkyTop = '';
let cachedSkyBottom = '';
let cachedSkyGrad: CanvasGradient | null = null;

function getSkyGradient(
  ctx: CanvasRenderingContext2D,
  height: number,
  top: string,
  bottom: string
): CanvasGradient {
  if (
    cachedSkyGrad &&
    cachedSkyCtx === ctx &&
    cachedSkyH === height &&
    cachedSkyTop === top &&
    cachedSkyBottom === bottom
  ) {
    return cachedSkyGrad;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  cachedSkyCtx = ctx;
  cachedSkyH = height;
  cachedSkyTop = top;
  cachedSkyBottom = bottom;
  cachedSkyGrad = grad;
  return grad;
}

function isPolyInView(
  poly: MapPoly,
  viewL: number,
  viewR: number,
  viewT: number,
  viewB: number
): boolean {
  const pts = poly.points;
  if (pts.length < 3) return false;
  let box = POLY_AABB_CACHE.get(poly);
  if (!box) {
    let minX = pts[0].x;
    let maxX = minX;
    let minY = pts[0].y;
    let maxY = minY;
    for (let i = 1; i < pts.length; i++) {
      const px = pts[i].x;
      const py = pts[i].y;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    box = { minX, minY, maxX, maxY };
    POLY_AABB_CACHE.set(poly, box);
  }
  return box.maxX >= viewL && box.minX <= viewR && box.maxY >= viewT && box.minY <= viewB;
}

export function clearRenderCaches(): void {
  SCENERY_TINT_CACHE.clear();
  cachedSkyGrad = null;
}

onAssetPackChange(clearRenderCaches);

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
  if (cached) {
    // Refresh recency for LRU eviction
    SCENERY_TINT_CACHE.delete(cacheKey);
    SCENERY_TINT_CACHE.set(cacheKey, cached);
    return cached;
  }
  if (SCENERY_TINT_CACHE.size >= 1200) {
    const oldest = SCENERY_TINT_CACHE.keys().next().value;
    if (oldest !== undefined) SCENERY_TINT_CACHE.delete(oldest);
  }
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

let lastSceneryAnimTimeSec = 0;

function drawSceneryLayer(
  ctx: CanvasRenderingContext2D,
  scenery: MapSceneryItem[],
  level: number,
  viewL: number,
  viewR: number,
  viewT: number,
  viewB: number,
  animTimeSec = 0
): void {
  for (const item of scenery) {
    if (item.level !== level) continue;
    const anim = getSceneryAnimation(item.name);
    let img: HTMLImageElement | HTMLCanvasElement | null = null;
    let cacheKey = item.name;
    if (anim) {
      const picked = pickAnimatedSceneryFrame(anim, animTimeSec, true);
      img = picked.frame;
      cacheKey = `${item.name}#f${picked.frameIndex}`;
    } else {
      img = getSceneryImage(item.name);
    }
    if (!img) continue;
    const w = item.width || (img instanceof HTMLImageElement ? img.naturalWidth : img.width);
    const h = item.height || (img instanceof HTMLImageElement ? img.naturalHeight : img.height);
    if (w <= 0 || h <= 0) continue;

    // Rotation-safe bounding-circle frustum check before ctx.save/tint lookup
    const rad = Math.hypot(w * Math.abs(item.scaleX), h * Math.abs(item.scaleY));
    if (item.x + rad < viewL || item.x - rad > viewR || item.y + rad < viewT || item.y - rad > viewB) {
      continue;
    }

    ctx.save();
    // Exact client/MapGraphics.pas:587-588 & client/Gfx.pas:2312:
    // m = T(x,y) * T(0,1) * R(-rotation) * T(0,-1) * S(scaleX,scaleY)
    ctx.translate(item.x, item.y);
    ctx.translate(0, 1);
    ctx.rotate(-item.rotation);
    ctx.translate(0, -1);
    ctx.scale(item.scaleX, item.scaleY);
    ctx.globalAlpha = item.alpha;
    const sprite = getTintedSprite(img, cacheKey, item.color, w, h);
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

interface MapEdgeSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  level: 0 | 1;
}

const MAP_EDGE_CACHE = new WeakMap<MapPoly[], MapEdgeSeg[]>();

function pointInPolyTriangle(px: number, py: number, pts: { x: number; y: number }[]): boolean {
  const ax = pts[0].x;
  const ay = pts[0].y;
  const bx = pts[1].x;
  const by = pts[1].y;
  const cx = pts[2].x;
  const cy = pts[2].y;
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < -0.01 || d2 < -0.01 || d3 < -0.01;
  const hasPos = d1 > 0.01 || d2 > 0.01 || d3 > 0.01;
  return !(hasNeg && hasPos);
}

function getMapEdges(polys: MapPoly[]): MapEdgeSeg[] {
  const cached = MAP_EDGE_CACHE.get(polys);
  if (cached) return cached;
  const out: MapEdgeSeg[] = [];
  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    if (poly.hidden || poly.points.length !== 3) continue;
    const isBack = isBackgroundPolyType(poly.type);
    const level: 0 | 1 = isBack ? 0 : 1;
    let j = 2;
    for (let k = 0; k < 3; k++) {
      const a = poly.points[k];
      const b = poly.points[j];
      const mx = a.x + (b.x - a.x) * 0.5;
      const my = a.y + (b.y - a.y) * 0.5;
      let covered = false;
      for (let m = 0; m < polys.length; m++) {
        if (m === i) continue;
        const other = polys[m];
        if (other.hidden || other.points.length !== 3) continue;
        if (isBackgroundPolyType(other.type) !== isBack) continue;
        if (pointInPolyTriangle(mx, my, other.points)) {
          covered = true;
          break;
        }
      }
      if (!covered) {
        out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, level });
      }
      j = k;
    }
  }
  MAP_EDGE_CACHE.set(polys, out);
  return out;
}

// Exact client/MapGraphics.pas:464-493, 619-675 r_smoothedges edge strip drawing
function drawMapEdges(
  ctx: CanvasRenderingContext2D,
  polys: MapPoly[],
  edgeImg: HTMLImageElement | HTMLCanvasElement,
  level: 0 | 1,
  viewL: number,
  viewR: number,
  viewT: number,
  viewB: number
): void {
  const eh = edgeImg instanceof HTMLImageElement ? edgeImg.naturalHeight : edgeImg.height;
  if (eh <= 0) return;
  const pad = eh;
  const edges = getMapEdges(polys);
  for (const e of edges) {
    if (e.level !== level) continue;
    const minX = e.ax < e.bx ? e.ax : e.bx;
    const maxX = e.ax > e.bx ? e.ax : e.bx;
    const minY = e.ay < e.by ? e.ay : e.by;
    const maxY = e.ay > e.by ? e.ay : e.by;
    if (maxX + pad < viewL || minX - pad > viewR || maxY + pad < viewT || minY - pad > viewB) {
      continue;
    }
    const dx = e.bx - e.ax;
    const dy = e.by - e.ay;
    const sx = Math.hypot(dx, dy) / 90;
    if (sx <= 1e-4) continue;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(e.ax, e.ay);
    ctx.rotate(ang);
    ctx.scale(sx, 1);
    ctx.drawImage(edgeImg, 0, -eh * 0.5);
    ctx.restore();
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
        const sc = computeSpriteScale(sw, sh, modPath, false, kind === 'bow' && !groundBowSprite, sprite);
        if (sk && kind === 'bow') {
          // Exact Things.pas:1149-1161: _p = (Pos1.X, Pos1.Y - 3), _ra = (0, 2), Roto = Angle2Points(Pos1, Pos2), GfxDrawSprite(..., -Roto)
          const roto = Math.atan2(sk[2].y - sk[1].y, sk[2].x - sk[1].x);
          drawGfxSprite(ctx, sprite, sk[1].x, sk[1].y - 3, 0, 2, roto, sc);
        } else {
          const dw = sw * sc;
          const dh = sh * sc;
          ctx.translate(cx, cy);
          ctx.drawImage(sprite, -dw * 0.5, -dh * 0.5, dw, dh);
        }
      }
      ctx.restore();
      return;
    }
  }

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
  isRestrictedWeapon = false,
  isGostekBody = false
): void {
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  if (iw <= 0 || ih <= 0) return;
  const baseScale = computeSpriteScale(iw, ih, fallbackPath, isGostekBody, isRestrictedWeapon, img);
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
    const leftCandidates = left
      ? baseName.endsWith('-clip')
        ? [`${baseName}2`, `${baseName}-2`]
        : [leftName]
      : [];
    const leftImg = leftCandidates.length > 0 ? getWeaponSpriteByName(leftCandidates) : null;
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

function drawRagdoll(ctx: CanvasRenderingContext2D, r: Ragdoll, realistic: boolean, alphaScale = 1): void {
  const alpha = Math.min(1, (r.maxLife - r.life) / 90);
  if (alpha <= 0) return;
  const dir = r.facing;
  const dmgThreshold = 90 - (realistic ? 40 : 0);
  const rHp = r.health ?? 0;
  const bloodAlpha = rHp <= dmgThreshold ? Math.max(0, Math.min(1, (200 - Math.round(rHp)) / 255)) : 0;

  const sk = r.skeleton ? interpolateSkeleton(r.skeleton, alphaScale) : undefined;
  if (!sk || sk.pos.length <= 20) return;

  ctx.save();
  renderGostekFromSkeleton(ctx, {
    sk,
    facing: dir,
    team: r.team,
    shirtColor: r.shirtColor,
    pantsColor: r.pantsColor,
    skinColor: r.skinColor,
    hairColor: r.hairColor,
    hairStyle: r.hairStyle ?? 0,
    chainStyle: r.chainStyle ?? 0,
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
    }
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
    }
  }

  ctx.restore();
}

function drawStationaryGun(
  ctx: CanvasRenderingContext2D,
  gun: StationaryGun,
  _ticks: number
): void {
  const sk = gun.skeleton && gun.skeleton.pos.length > 4 ? gun.skeleton : null;
  const p1 = sk?.pos[1];
  const p2 = sk?.pos[2];
  const p3 = sk?.pos[3];
  const p4 = sk?.pos[4];

  ctx.save();

  const m2StatSprite = getWeaponSpriteByName(['m2-stat']);
  if (m2StatSprite) {
    const sw = m2StatSprite instanceof HTMLImageElement ? m2StatSprite.naturalWidth : m2StatSprite.width;
    const sh = m2StatSprite instanceof HTMLImageElement ? m2StatSprite.naturalHeight : m2StatSprite.height;
    if (sw > 0 && sh > 0) {
      const sc = computeSpriteScale(sw, sh, 'weapons-gfx/m2-stat', false, false, m2StatSprite);
      const dw = sw * sc;
      const dh = sh * sc;
      if (p2 && p3) {
        // Exact Things.pas:1218-1223: _p = (Pos3.X, Pos3.Y - 20), Roto = Angle2Points(Pos3, Pos2)
        const baseAngle = Math.atan2(p2.y - p3.y, p2.x - p3.x);
        ctx.save();
        ctx.translate(p3.x, p3.y - 20);
        ctx.rotate(baseAngle);
        ctx.drawImage(m2StatSprite, 0, 0, dw, dh);
        ctx.restore();
      } else {
        ctx.drawImage(m2StatSprite, gun.x - dw * 0.5, gun.y - dh, dw, dh);
      }
    }
  }

  // Exact Things.pas:1224-1235: _p = (Pos1.X, Pos1.Y - 13), _ra = (5, 4), Roto = Angle2Points(Pos4, Pos1), GfxDrawSprite(..., +Roto)
  const pivotX = p1 ? p1.x : gun.x;
  const pivotY = p1 ? p1.y - 13 : gun.y - 13;
  const roto = p1 && p4 ? Math.atan2(p1.y - p4.y, p1.x - p4.x) : -gun.angle;
  const m2Facing: 1 | -1 = p1 && p4 ? (p4.x >= p1.x ? -1 : 1) : Math.cos(gun.angle) >= 0 ? 1 : -1;
  const m2Sprite = getWeaponSpriteForFacing('m2', m2Facing);
  if (m2Sprite) {
    const sw = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalWidth : m2Sprite.width;
    const sh = m2Sprite instanceof HTMLImageElement ? m2Sprite.naturalHeight : m2Sprite.height;
    if (sw > 0 && sh > 0) {
      const m2Stem = m2Facing === -1 ? 'weapons-gfx/m2-2' : 'weapons-gfx/m2';
      const sc = computeSpriteScale(sw, sh, m2Stem, false, false, m2Sprite);
      const cg = Math.max(0, 255 - 10 * gun.heat);
      const cb = Math.max(0, 255 - 13 * gun.heat);
      const m2Color = `rgb(255,${cg},${cb})`;
      const drawnM2 =
        gun.heat > 0
          ? (tintSprite(m2Sprite, `m2_${m2Facing}_${m2Color}`, m2Color) ?? m2Sprite)
          : m2Sprite;
      drawGfxSprite(ctx, drawnM2, pivotX, pivotY, 5, 4, -roto, sc);
    }
  }

  ctx.restore();
}

function drawSoldier(
  ctx: CanvasRenderingContext2D,
  p: Player,
  engine: SoldatEngine,
  me: Player | undefined,
  interpAlpha = 1
): void {
  const isMe = p.id === engine.myPlayerId;
  const activeSlot = engine.getActiveSlot(p);
  const backSlot = p.activeSlot === 'primary' ? p.secondary : p.primary;
  const px = p.prevX !== undefined ? p.prevX + (p.x - p.prevX) * interpAlpha : p.x;
  const py = p.prevY !== undefined ? p.prevY + (p.y - p.prevY) * interpAlpha : p.y;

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
  const rawSk = p.skeleton && p.skeleton.pos.length > 20 ? p.skeleton : null;
  const sk = rawSk ? interpolateSkeleton(rawSk, interpAlpha) : null;

  if (sk) {
    renderGostekFromSkeleton(ctx, {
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

  // Parachute (Things.pas:1164-1215): draw gostek-gfx/para-rope and para/para2 from ParaSkeleton (para.po)
  if (p.hasParachute) {
    const psk = p.paraSkeleton && p.paraSkeleton.pos.length > 4 ? p.paraSkeleton : null;
    const pp1 = psk?.pos[1];
    const pp2 = psk?.pos[2];
    const pp3 = psk?.pos[3];
    const pp4 = psk?.pos[4];
    const ax = pp4?.x ?? sk?.pos[12]?.x ?? px;
    const ay = pp4?.y ?? sk?.pos[12]?.y ?? py - 19.5;
    const canopyY = ay - 25;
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
        const targets =
          pp1 && pp2 && pp3 && pp4
            ? [
                { x: pp2.x, y: pp2.y, rotOff: 0 },
                { x: pp3.x, y: pp3.y, rotOff: -5 * (Math.PI / 180) },
                { x: pp1.x, y: pp1.y, rotOff: 0 },
              ]
            : [
                { x: ax - 25, y: canopyY, rotOff: 0 },
                { x: ax + 25, y: canopyY, rotOff: -5 * (Math.PI / 180) },
                { x: ax, y: canopyY, rotOff: 0 },
              ];
        for (const t of targets) {
          const dx = t.x - ax;
          const dy = t.y - ay;
          const len = Math.hypot(dx, dy);
          if (len <= 0.1) continue;
          const ang = Math.atan2(dy, dx) + t.rotOff;
          ctx.save();
          ctx.translate(ax, ay - 0.55);
          ctx.rotate(ang);
          ctx.drawImage(ropeImg, 0, -rh * sc * 0.55, len, rh * sc);
          ctx.restore();
        }
      }
    }
    if (paraImg && para2Img) {
      const pw = paraImg instanceof HTMLImageElement ? paraImg.naturalWidth : paraImg.width;
      const ph = paraImg instanceof HTMLImageElement ? paraImg.naturalHeight : paraImg.height;
      const p2w = para2Img instanceof HTMLImageElement ? para2Img.naturalWidth : para2Img.width;
      const p2h = para2Img instanceof HTMLImageElement ? para2Img.naturalHeight : para2Img.height;
      if (pp1 && pp2 && pp3) {
        // Exact Things.pas:1185-1208: canopy scale = Length(Pos2 - Pos3) / 45.83 (skip if > 2)
        const chuteScale = Math.hypot(pp2.x - pp3.x, pp2.y - pp3.y) / 45.83;
        if (chuteScale <= 2) {
          const sc1 = computeSpriteScale(pw, ph, 'gostek-gfx/para', false, false, paraImg) * chuteScale;
          const sc2 = computeSpriteScale(p2w, p2h, 'gostek-gfx/para2', false, false, para2Img) * chuteScale;
          const leftAng = Math.atan2(pp1.y - pp2.y, pp1.x - pp2.x);
          const rightAng = Math.atan2(pp3.y - pp1.y, pp3.x - pp1.x);
          // Chute 1 (left half: Pos2 -> Pos1)
          ctx.save();
          ctx.translate(pp2.x, pp2.y);
          ctx.rotate(leftAng);
          ctx.drawImage(paraImg, 0, -ph * sc1 * 0.5, pw * sc1, ph * sc1);
          ctx.restore();
          // Chute 2 (right half: Pos1 -> Pos3)
          ctx.save();
          ctx.translate(pp1.x, pp1.y);
          ctx.rotate(rightAng);
          ctx.drawImage(para2Img, 0, -p2h * sc2 * 0.5, p2w * sc2, p2h * sc2);
          ctx.restore();
        }
      } else {
        const sc1 = computeSpriteScale(pw, ph, 'gostek-gfx/para', false, false, paraImg);
        const sc2 = computeSpriteScale(p2w, p2h, 'gostek-gfx/para2', false, false, para2Img);
        const dw1 = pw * sc1;
        const dh1 = ph * sc1;
        const dw2 = p2w * sc2;
        const dh2 = p2h * sc2;
        ctx.drawImage(para2Img, ax, canopyY - dh2 * 0.5, dw2, dh2);
        ctx.drawImage(paraImg, ax - dw1, canopyY - dh1 * 0.5, dw1, dh1);
      }
    } else if (paraImg) {
      drawImgScaled(ctx, paraImg, 'gostek-gfx/para', ax, canopyY);
    }
    ctx.restore();
  }

  // Teammate name above head in team modes (OpenSoldat never draws floating names on enemies)
  if (!isMe && me && me.team !== 0 && p.team === me.team && p.bonus !== 'predator') {
    const tc = TEAM_COLORS[p.team];
    const labelX = sk?.pos[12] ? sk.pos[12].x : px;
    const labelY = sk?.pos[12] ? sk.pos[12].y - 16 : py - 42;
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

function drawBulletTrailSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  velLen: number,
  divisor: number,
  scaleY: number,
  alpha: number,
  color: string,
  _lineWidth: number,
  sprite?: HTMLImageElement | HTMLCanvasElement | null,
  stemPath = 'weapons-gfx/bullet'
): void {
  if (velLen <= 1e-4 || !sprite) return;
  const iw = sprite instanceof HTMLImageElement ? sprite.naturalWidth : sprite.width;
  const ih = sprite instanceof HTMLImageElement ? sprite.naturalHeight : sprite.height;
  if (iw <= 0 || ih <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const toDraw =
    color.toLowerCase() !== '#ffffff'
      ? (tintSprite(sprite, `btrail_${stemPath}_${color}`, color) ?? sprite)
      : sprite;
  const sc = computeSpriteScale(iw, ih, stemPath, false, false, sprite);
  const drawLen = iw * sc * Math.abs(velLen / divisor);
  const dh = ih * sc * scaleY;
  ctx.translate(x, y);
  ctx.rotate(ang + Math.PI);
  ctx.drawImage(toDraw, 0, -dh * 0.5, drawLen, dh);
  ctx.restore();
}

export function drawBullet(
  ctx: CanvasRenderingContext2D,
  b: SoldatEngine['bullets'][number],
  ticks: number,
  interpAlpha = 1
): void {
  const degToRad = Math.PI / 180;
  const alpha = Math.max(0, Math.min(1, interpAlpha));
  const bx = b.px + (b.x - b.px) * alpha;
  const by = b.py + (b.y - b.py) * alpha;
  const bvx = (b.pvx ?? b.vx) + (b.vx - (b.pvx ?? b.vx)) * alpha;
  const bvy = (b.pvy ?? b.vy) + (b.vy - (b.pvy ?? b.vy)) * alpha;
  const timeoutReal = (b.prevTimeout ?? b.timeout) + (b.timeout - (b.prevTimeout ?? b.timeout)) * alpha;
  const velLen = Math.hypot(bvx, bvy);
  const ang = Math.atan2(bvy, bvx);

  if (b.style === 'fragnade') {
    if (timeoutReal < GRENADE_TIMEOUT - 3) {
      drawBulletTrailSegment(
        ctx,
        bx - 1,
        by - 4,
        ang,
        velLen,
        3,
        1,
        Math.round(BULLETALPHA * 0.75) / 255,
        '#64ff64',
        1.6,
        getWeaponSpriteByName(['bullet']),
        'weapons-gfx/bullet'
      );
    }
    ctx.save();
    ctx.translate(bx - 1, by - 4);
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
    }
    ctx.restore();
    return;
  }

  if (b.style === 'clusternade' || b.style === 'cluster') {
    ctx.save();
    if (b.style === 'clusternade') {
      ctx.translate(bx, by - 3);
      ctx.rotate(-timeoutReal * 5 * degToRad * (bvx < 0 ? -1 : 1));
    } else {
      ctx.translate(bx, by - 2);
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
    }
    ctx.restore();
    return;
  }

  if (b.style === 'm79') {
    if (timeoutReal < BULLET_TIMEOUT - 2) {
      if (timeoutReal < BULLET_TIMEOUT - 4) {
        drawBulletTrailSegment(
          ctx,
          bx,
          by,
          ang,
          velLen,
          5,
          1,
          Math.round(BULLETALPHA * 0.75) / 255,
          '#ffff55',
          1.8,
          getWeaponSpriteByName(['bullet']),
          'weapons-gfx/bullet'
        );
      }

      const projSprite = getWeaponSpriteByName(['m79-bullet']);
      if (projSprite) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang + Math.PI);
        if (Math.cos(ang) > 0) ctx.scale(1, -1);
        ctx.globalAlpha = 252 / 255;
        const iw = projSprite instanceof HTMLImageElement ? projSprite.naturalWidth : projSprite.width;
        const ih = projSprite instanceof HTMLImageElement ? projSprite.naturalHeight : projSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/m79-bullet', false, false, projSprite);
          const dw = iw * sc;
          const dh = ih * sc;
          ctx.drawImage(projSprite, -dw * 0.5, -dh * 0.5, dw, dh);
        }
        ctx.restore();
      }
    }
    return;
  }

  if (b.style === 'law') {
    if (timeoutReal < BULLET_TIMEOUT - 2) {
      const projSprite = getWeaponSpriteByName(['missile']);
      if (projSprite) {
        const px = bx + bvx;
        const py = by + bvy;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI);
        if (Math.cos(ang) > 0) ctx.scale(1, -1);
        const iw = projSprite instanceof HTMLImageElement ? projSprite.naturalWidth : projSprite.width;
        const ih = projSprite instanceof HTMLImageElement ? projSprite.naturalHeight : projSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/missile', false, false, projSprite);
          const dh = ih * sc;
          ctx.drawImage(projSprite, 0, -dh * 0.5, iw * sc, dh);
        }
        ctx.restore();
      }

      if (timeoutReal < BULLET_TIMEOUT - 7) {
        drawBulletTrailSegment(
          ctx,
          bx,
          by,
          ang,
          velLen,
          3,
          1,
          Math.trunc(BULLETALPHA / 5) / 255,
          '#ffffff',
          1.6,
          getWeaponSpriteByName(['bullet']),
          'weapons-gfx/bullet'
        );
      }
    }
    return;
  }

  if (b.style === 'thrownknife') {
    // Exact Bullets.pas:1063-1073: pivot (4, 1), GfxDrawSprite negates Roto
    const leftKnife = bvx < 0 ? getWeaponSpriteByName(['knife2']) : null;
    const knifeSprite = leftKnife ?? getWeaponSpriteByName(['knife']);
    if (knifeSprite) {
      const roto = timeoutReal / Math.PI;
      ctx.save();
      ctx.translate(b.stuck ? bx : bx + bvx, b.stuck ? by : by + bvy);
      const isLeftSprite = Boolean(leftKnife && knifeSprite === leftKnife);
      ctx.rotate(b.stuck ? (isLeftSprite ? ang + Math.PI : ang) : bvx >= 0 ? -roto : roto);
      const iw = knifeSprite instanceof HTMLImageElement ? knifeSprite.naturalWidth : knifeSprite.width;
      const ih = knifeSprite instanceof HTMLImageElement ? knifeSprite.naturalHeight : knifeSprite.height;
      if (iw > 0 && ih > 0) {
        const stem = isLeftSprite ? 'weapons-gfx/knife2' : 'weapons-gfx/knife';
        const sc = computeSpriteScale(iw, ih, stem, false, true, knifeSprite);
        const dh = ih * sc;
        ctx.drawImage(knifeSprite, -4, -dh * 0.5, iw * sc, dh);
      }
      ctx.restore();
    }
    return;
  }

  if (b.style === 'arrow' || b.style === 'flamearrow') {
    if (timeoutReal < BULLET_TIMEOUT - 2) {
      const arrowSprite = getWeaponSpriteByName(['arrow']);
      if (arrowSprite) {
        const px = bx + bvx;
        const py = by + bvy;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI);
        const iw = arrowSprite instanceof HTMLImageElement ? arrowSprite.naturalWidth : arrowSprite.width;
        const ih = arrowSprite instanceof HTMLImageElement ? arrowSprite.naturalHeight : arrowSprite.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/arrow', false, false, arrowSprite);
          const dh = ih * sc;
          ctx.drawImage(arrowSprite, 0, -dh * 0.5, iw * sc, dh);
        }
        ctx.restore();
      }

      if (b.style === 'arrow' && timeoutReal > ARROW_RESIST) {
        drawBulletTrailSegment(
          ctx,
          bx,
          by,
          ang,
          velLen,
          3,
          1,
          Math.trunc(BULLETALPHA / 7) / 255,
          '#ffffff',
          1.2,
          getWeaponSpriteByName(['bullet']),
          'weapons-gfx/bullet'
        );
      }
    }
    return;
  }

  if (b.style === 'flame') {
    // Exact Bullets.pas:982-989: (x - 8, y - 17), sparks-gfx/flames/explode{16 - trunc(timeout / 2)}
    const frame = Math.max(1, Math.min(16, 16 - Math.trunc(timeoutReal / 2)));
    const flameSprite = getSparkSprite(`flames/explode${frame}`);
    if (flameSprite) {
      const iw = flameSprite instanceof HTMLImageElement ? flameSprite.naturalWidth : flameSprite.width;
      const ih = flameSprite instanceof HTMLImageElement ? flameSprite.naturalHeight : flameSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, `sparks-gfx/flames/explode${frame}`, false, false, flameSprite);
        ctx.drawImage(flameSprite, bx - 8, by - 17, iw * sc, ih * sc);
      }
    }
    return;
  }

  if (b.style === 'shotgun') {
    // Exact Bullets.pas:925-946: skip first 3 ticks while inside barrel, draw from BulletPos + BulletVel
    if (timeoutReal < BULLET_TIMEOUT - 2) {
      const px = bx + bvx;
      const py = by + bvy;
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
      }
      if (timeoutReal < BULLET_TIMEOUT - 3) {
        drawBulletTrailSegment(
          ctx,
          bx,
          by,
          ang,
          velLen,
          9,
          1,
          Math.trunc(BULLETALPHA / 5) / 255,
          '#ffffff',
          1.4,
          getWeaponSpriteByName(['bullet']),
          'weapons-gfx/bullet'
        );
      }
    }
    return;
  }

  if (b.style === 'm2') {
    // Exact Bullets.pas:1075-1106: skip first 3 ticks, draw from BulletPos + BulletVel
    if (timeoutReal < M2BULLET_TIMEOUT - 2) {
      const px = bx + bvx;
      const py = by + bvy;
      const bulletSprite = getWeaponSpriteByName(['bullet']);
      const scaleX = Math.abs(velLen / BULLETTRAIL);
      if (bulletSprite) {
        const tinted = tintSprite(bulletSprite, 'bullet_m2', '#ffbf77') ?? bulletSprite;
        const iw = tinted instanceof HTMLImageElement ? tinted.naturalWidth : tinted.width;
        const ih = tinted instanceof HTMLImageElement ? tinted.naturalHeight : tinted.height;
        if (iw > 0 && ih > 0) {
          const sc = computeSpriteScale(iw, ih, 'weapons-gfx/bullet', false, false, bulletSprite);
          const drawLen = iw * sc * scaleX;
          const dh = ih * sc * 1.2;
          ctx.save();
          ctx.globalAlpha = Math.min(255, BULLETALPHA * 2) / 255;
          ctx.translate(px, py);
          ctx.rotate(ang + Math.PI);
          ctx.drawImage(tinted, 0, -dh * 0.5, drawLen, dh);
          ctx.restore();
        }
      }

      if (timeoutReal < M2BULLET_TIMEOUT - 13) {
        drawBulletTrailSegment(
          ctx,
          bx,
          by,
          ang,
          velLen,
          3,
          1,
          Math.trunc(BULLETALPHA / 5) / 255,
          '#ffffff',
          1.5,
          bulletSprite,
          'weapons-gfx/bullet'
        );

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
            ctx.translate(bx, by);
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
  if (timeoutReal < BULLET_TIMEOUT - 2) {
    const px = bx + bvx;
    const py = by + bvy;
    const scaleX = velLen / BULLETTRAIL;
    const rawAlpha = ((b.hitMultiply * scaleX * scaleX) / 4.63) * 255;
    const alphaByte = Math.max(50, Math.min(230, Math.round(rawAlpha)));
    const plainStem = getWeaponBulletStem(b.weaponId);
    const plainSprite = getWeaponBulletSprite(b.weaponId);
    if (plainSprite) {
      const iw = plainSprite instanceof HTMLImageElement ? plainSprite.naturalWidth : plainSprite.width;
      const ih = plainSprite instanceof HTMLImageElement ? plainSprite.naturalHeight : plainSprite.height;
      if (iw > 0 && ih > 0) {
        const sc = computeSpriteScale(iw, ih, plainStem, false, false, plainSprite);
        const drawLen = iw * sc * scaleX;
        const dh = ih * sc;
        ctx.save();
        ctx.globalAlpha = alphaByte / 255;
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI);
        ctx.drawImage(plainSprite, 0, -dh * 0.5, drawLen, dh);
        ctx.restore();
      }
    }
    if (timeoutReal < BULLET_TIMEOUT - 7) {
      const hitBody = (b.hitBodyId ?? 0) > 0;
      drawBulletTrailSegment(
        ctx,
        bx,
        by,
        ang,
        velLen,
        hitBody ? 4 : 3.5,
        1,
        Math.trunc(BULLETALPHA / 2) / 255,
        hitBody ? '#ffdddd' : '#ffffff',
        1.4,
        plainSprite,
        plainStem
      );
    }
  }
}

function drawOffscreenIndicators(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  width: number,
  height: number,
  me: Player,
  camera: { x: number; y: number; zoom: number } = engine.camera
): void {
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

    const arrowUi = getInterfaceSprite(['arrow']);
    if (!arrowUi) continue;
    const tinted = tintSprite(arrowUi, `arrow_${t.color}`, t.color) ?? arrowUi;
    const aw = arrowUi instanceof HTMLImageElement ? arrowUi.naturalWidth : arrowUi.width;
    const ah = arrowUi instanceof HTMLImageElement ? arrowUi.naturalHeight : arrowUi.height;
    if (aw <= 0 || ah <= 0) continue;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(ang);
    const uiScale = height / DEFAULT_HEIGHT;
    const sc = computeSpriteScale(aw, ah, 'interface-gfx/arrow', false, false, arrowUi) * uiScale;
    ctx.drawImage(tinted, -aw * sc * 0.5, -ah * sc * 0.5, aw * sc, ah * sc);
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
  if (engine.map.width <= 0 || engine.map.height <= 0) return;
  const minimapAlpha = Math.min(1, Math.max(0, (engine.config.minimapAlpha ?? 90) / 100));
  if (minimapAlpha <= 0) return;
  const mw = isSmall ? 104 : 176;
  const mh = isSmall ? 46 : 80;
  const useTopCenterAuto = isSmall || engine.touchMode;
  const mx =
    engine.config.minimapPosX !== undefined
      ? Math.max(0, Math.min(width - mw, (engine.config.minimapPosX / 640) * width))
      : useTopCenterAuto
        ? Math.max(0, Math.min(width - mw, Math.round((width - mw) / 2)))
        : width - mw - 14;
  const my =
    engine.config.minimapPosY !== undefined
      ? Math.max(0, Math.min(height - mh, (engine.config.minimapPosY / 480) * height))
      : useTopCenterAuto
        ? width < 520
          ? 34
          : 4
        : height - mh - 14;
  const ox = Number.isFinite(engine.map.minX) ? (engine.map.minX ?? 0) : 0;
  const oy = Number.isFinite(engine.map.minY) ? (engine.map.minY ?? 0) : 0;
  const sx = mw / engine.map.width;
  const sy = mh / engine.map.height;

  ctx.save();
  ctx.globalAlpha = minimapAlpha;
  ctx.translate(mx, my);

  ctx.fillStyle = 'rgba(10, 14, 18, 0.9)';
  ctx.strokeStyle = 'rgba(148, 174, 148, 0.45)';
  ctx.lineWidth = 1;
  ctx.fillRect(0, 0, mw, mh);
  ctx.strokeRect(0, 0, mw, mh);

  // Terrain polys on minimap
  for (const poly of engine.map.polys) {
    if (isBackgroundPolyType(poly.type)) continue;
    ctx.beginPath();
    poly.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo((pt.x - ox) * sx, (pt.y - oy) * sy);
      else ctx.lineTo((pt.x - ox) * sx, (pt.y - oy) * sy);
    });
    ctx.closePath();
    ctx.fillStyle =
      poly.type === 'deadly' || poly.type === 'bloodyDeadly' || poly.type === 'lava'
        ? '#cc3b22'
        : 'rgba(116, 134, 120, 0.65)';
    ctx.fill();
  }

  // Exact InterfaceGraphics.pas:2498: sv_minimap_locations gates flags, Rambo bow, and player dots on minimap
  if (engine.config.minimapLocations !== false) {
    // Flags on minimap (InterfaceGraphics.pas:2505-2525): only show home flag in CTF/INF and uncarried flag in HTF
    const mMode = engine.config.mode;
    for (const f of engine.flags) {
      if (f.carrierId !== null) continue;
      if ((mMode === 'ctf' || mMode === 'inf') && !f.atHome) continue;
      ctx.fillStyle = f.team === 1 ? '#ff0000' : f.team === 2 ? '#1313ff' : '#ffff00';
      ctx.fillRect((f.x - ox) * sx - 2.5, (f.y - oy) * sy - 2.5, 5, 5);
    }

    // Rambo bow on minimap (InterfaceGraphics.pas:2527-2532)
    if (mMode === 'rambo') {
      for (const pk of engine.pickups) {
        if (pk.active && pk.kind === 'bow') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect((pk.x - ox) * sx - 2, (pk.y - oy) * sy - 2, 4, 4);
        }
      }
    }

    // Players on minimap: InterfaceGraphics.pas:2536-2565 renders only self & teammates (all alive players when spectating)
    const me = engine.getMyPlayer();
    const isSpec = engine.isSpectating();
    const specId = isSpec ? (engine.spectateTargetId ?? null) : null;
    for (const p of engine.players) {
      if (!p.alive) continue;
      const isSelf = p.id === engine.myPlayerId;
      const isTeammate = me && me.team !== 0 && p.team === me.team;
      if (!isSpec && !isSelf && !isTeammate) continue;
      const isFollowed = isSpec && specId !== null && p.id === specId;
      ctx.fillStyle =
        p.carryingFlag !== 0 || p.carryingYellowFlag
          ? '#ffff00'
          : isSelf || isFollowed
            ? '#ffffff'
            : p.team === 1
              ? '#ff0000'
              : p.team === 2
                ? '#1313ff'
                : p.team === 3
                  ? '#ffff00'
                  : p.team === 4
                    ? '#00ff00'
                    : '#99df99';
      ctx.beginPath();
      ctx.arc((p.x - ox) * sx, (p.y - oy) * sy, isSelf || isFollowed ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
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
  mouseY: number,
  interpAlpha = 1
): void {
  const rawHand = me.skeleton?.pos[15];
  const oldHand = me.skeleton?.oldPos?.[15];
  const handPos = rawHand
    ? oldHand && interpAlpha < 0.9999
      ? {
          x: oldHand.x + (rawHand.x - oldHand.x) * interpAlpha,
          y: oldHand.y + (rawHand.y - oldHand.y) * interpAlpha,
        }
      : rawHand
    : { x: me.x, y: me.y - 18 };
  const sx = (handPos.x - camera.x) * camera.zoom + width / 2;
  const sy = (handPos.y - camera.y) * camera.zoom + height / 2;
  const len = Math.hypot(mouseX - sx, mouseY - sy);
  if (len <= 0 || len >= 1200) return;

  const ang = Math.atan2(mouseY - sy, mouseX - sx);
  const sightSprite = getInterfaceSprite(['sight']);
  if (!sightSprite) return;
  const alpha = Math.min(1, ((len / 240) * 32) / 255);
  ctx.save();
  ctx.translate(sx - 1, sy - 1);
  ctx.rotate(ang);
  ctx.globalAlpha = alpha;
  const iw = sightSprite instanceof HTMLImageElement ? sightSprite.naturalWidth : sightSprite.width;
  const ih = sightSprite instanceof HTMLImageElement ? sightSprite.naturalHeight : sightSprite.height;
  const uiScale = height / DEFAULT_HEIGHT;
  const sc = computeSpriteScale(iw, ih, 'interface-gfx/sight', false, false, sightSprite);
  const drawH = Math.max(1, ih * sc * uiScale * (len / DEFAULT_HEIGHT));
  ctx.drawImage(sightSprite, 0, -drawH * 0.5, len, drawH);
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

export function renderPlayerPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: {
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
): boolean {
  ctx.clearRect(0, 0, width, height);
  const sk = createGostekSkeleton(0, 18, 1);
  const standAnim = { id: ANIM_ID.STAND, currFrame: 1, count: 0 };
  updateGostekJoints(sk, 0, 18, 0, 0, 1, 80, 4, standAnim, standAnim, 0);
  ctx.save();
  ctx.translate(width / 2, height * 0.56);
  const scale = Math.min(width, height) / 42;
  ctx.scale(scale, scale);
  const drew = renderGostekFromSkeleton(ctx, {
    sk,
    facing: 1,
    team: 0,
    shirtColor: opts.shirtColor,
    pantsColor: opts.pantsColor,
    skinColor: opts.skinColor,
    hairColor: opts.hairColor,
    hairStyle: opts.hairStyle,
    chainStyle: opts.chainStyle,
    headStyle: opts.headStyle,
    helmetOn: opts.headStyle !== 'none',
    hasCigar: 0,
    health: 150,
    vest: 0,
    jetting: false,
    jetFuel: 100,
    primaryWeaponId: opts.primaryWeapon,
    primaryAmmo: 10,
    primaryReloadTimer: 0,
    secondaryWeaponId: opts.secondaryWeapon,
    hasKnife: opts.secondaryWeapon === 'knife',
    grenadeIsCluster: false,
    grenadeAmmo: 2,
    bodyAnimId: ANIM_ID.STAND,
    bodyAnimFrame: 1,
    fired: 0,
    baseAlpha: 1,
    bloodAlpha: 0,
    realistic: false,
    deadMeat: false,
    headLost: false,
  });
  ctx.restore();
  return drew;
}

