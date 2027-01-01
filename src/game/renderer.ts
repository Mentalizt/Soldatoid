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
import { getPolySpatialIndex as getPhysicsPolySpatialIndex, hasLineOfSight } from './geometry';
import { GOSTEK_ID, GOSTEK_SPRITES, type GostekSpriteDef } from './gostekData';
import { ANIM_ID, createGostekSkeleton, getPlayerMoveAcc, updateGostekJoints } from './physics';
import type { FlagState, MapDef, MapPoly, MapSceneryItem, ParticleSystemState, Player, PolyType, Ragdoll, StationaryGun, WeaponId } from './types';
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
  if (map.polys !== lastRenderedPolys) {
    clearShadedPolyCache();
    lastRenderedPolys = map.polys;
  }
  frameBakeCount = 0;
  frameBakeStartMs = -1;
  const mapTexImg = getTextureImage(map.textureName);
  const mapTexPattern = getTexturePattern(ctx, map.textureName);
  const edgeTexImg = engine.config.smoothEdges ? getEdgeTextureImage(map.textureName) : null;
  const texFilter = engine.config.textureFilter ?? 2;
  const seamWidth = Math.min(2, Math.max(0.15, 0.7 * invZoom));
  const bgVis = collectVisiblePolys(map.polys, true, viewL, viewR, viewT, viewB);
  for (let i = 0; i < bgVis.count; i++) {
    drawPolygon(ctx, map.polys[bgVis.indices[i]], mapTexPattern, mapTexImg, seamWidth, texFilter);
  }
  if (edgeTexImg) {
    drawMapEdges(ctx, map.polys, edgeTexImg, 0, viewL, viewR, viewT, viewB);
  }

  // Exact GameRendering.pas:1001: if r_animations.Value then UpdateProps(TimeElapsed)
  const animationsEnabled = engine.config.animations !== false;
  if (animationsEnabled) {
    lastSceneryAnimTimeSec = (engine.ticks + alpha) / TICK_RATE;
  }

  // 2. Background .PMS scenery (level 0, exact GameRendering.pas:1018 r_renderbackground)
  if (map.scenery && engine.config.renderBackground !== false) {
    drawSceneryLayer(ctx, map.scenery, 0, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec, animationsEnabled);
  }

  // Reusable player lookup map for realistic-mode visibility checks
  const me = engine.getMyPlayer();
  if (engine.config.realistic) {
    RENDER_PLAYER_BY_ID.clear();
    for (const pl of engine.players) RENDER_PLAYER_BY_ID.set(pl.id, pl);
  }

  // 3. Bullets & projectiles (cull far off-screen bullets before realistic-mode raycast; keeps exact Bullets.pas:802-808 LOS)
  const bulletMargin = 400;
  for (const b of engine.bullets) {
    if (
      b.x < viewL - bulletMargin ||
      b.x > viewR + bulletMargin ||
      b.y < viewT - bulletMargin ||
      b.y > viewB + bulletMargin
    ) {
      continue;
    }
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
          } else if (st === 30) {
            // Exact Sparks.pas:332: GfxDrawSprite(GFX_SPARKS_PIN, _p.x, _p.y, 0, 0, degtorad(l * 4))
            drawImgScaled(ctx, spImg, `sparks-gfx/${spName}`, pt.x, pt.y, 1, 1, (l * 4 * Math.PI) / 180);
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
    drawSceneryLayer(ctx, map.scenery, 1, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec, animationsEnabled);
  }

  // 9. Foreground polygons (all non-BACKPOLY including POLY_TYPE_DOESNT = 3, exact GameRendering.pas:1053)
  const fgVis = collectVisiblePolys(map.polys, false, viewL, viewR, viewT, viewB);
  for (let i = 0; i < fgVis.count; i++) {
    drawPolygon(ctx, map.polys[fgVis.indices[i]], mapTexPattern, mapTexImg, seamWidth, texFilter);
  }
  if (edgeTexImg) {
    drawMapEdges(ctx, map.polys, edgeTexImg, 1, viewL, viewR, viewT, viewB);
  }


  // 10. Foreground .PMS scenery (level 2, exact GameRendering.pas:1057)
  if (map.scenery) {
    drawSceneryLayer(ctx, map.scenery, 2, viewL, viewR, viewT, viewB, lastSceneryAnimTimeSec, animationsEnabled);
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

  // Thin aim line from gun hand to aim target on both PC and mobile
  if (showUi && engine.phase === 'playing' && !engine.weaponMenuOpen && me && me.alive) {
    drawAimLine(ctx, me, camPose, width, height, mouseX, mouseY, engine.touchMode, alpha);
  }

  // Player indicator above own head (InterfaceGraphics.pas:2383-2409 ui_playerindicator)
  if (showUi && engine.phase === 'playing' && me && me.alive && !engine.isSpectating() && engine.config.showPlayerIndicator !== false) {
    drawPlayerIndicator(ctx, me, camPose, width, height, engine.ticks, engine.config.survival, alpha);
  }

  // Offscreen teammate names (or all team names in spectator mode, InterfaceGraphics.pas:1894-1955)
  if (showUi && engine.phase === 'playing') {
    drawPlayerNames(ctx, engine, me, camPose, width, height, alpha);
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
const POLY_UV_MATRIX_CACHE = new WeakMap<
  MapPoly,
  { tw: number; th: number; p0x: number; p0y: number; matrix: DOMMatrix | null }
>();
const CSS_RGBA_CACHE = new Map<string, [number, number, number, number]>();
const TEXTURE_ALPHA_CACHE = new WeakMap<HTMLImageElement | HTMLCanvasElement, boolean>();
const IMAGE_UID_MAP = new WeakMap<HTMLImageElement | HTMLCanvasElement, number>();
let nextImageUid = 1;
interface TintedTextureEntry {
  canvas: HTMLCanvasElement;
  patCtx: CanvasRenderingContext2D | null;
  pat: CanvasPattern | null;
}
const TINTED_TEXTURE_CACHE = new Map<string, TintedTextureEntry>();
const MAX_TINTED_TEXTURE_CACHE = 256;
interface BaryCanvasEntry {
  canvas: HTMLCanvasElement;
  patCtx: CanvasRenderingContext2D | null;
  pat: CanvasPattern | null;
}
const BARY_CANVAS_CACHE = new Map<string, BaryCanvasEntry>();
interface ShadedPolyEntry {
  canvas: HTMLCanvasElement;
  pixels: number;
  texImg: HTMLImageElement | HTMLCanvasElement;
  texFilter: number;
  isOpaque: boolean;
  patMatrix: DOMMatrix;
  patCtx: CanvasRenderingContext2D | null;
  pat: CanvasPattern | null;
}
const SHADED_POLY_CACHE = new Map<MapPoly, ShadedPolyEntry>();
const MAX_BARY_CACHE = 512;
const MAX_SHADED_POLY_CACHE = 2048;
const MAX_SHADED_POLY_PIXELS = 24_000_000;
const MAX_BAKES_PER_FRAME = 24;
const MAX_BAKE_MS_PER_FRAME = 3.5;
let shadedPolyTotalPixels = 0;
let frameBakeCount = 0;
let frameBakeStartMs = -1;
let lastRenderedPolys: MapPoly[] | null = null;
const RENDER_PLAYER_BY_ID = new Map<number, Player>();
let cachedSkyCtx: CanvasRenderingContext2D | null = null;
let cachedSkyH = -1;
let cachedSkyTop = '';
let cachedSkyBottom = '';
let cachedSkyGrad: CanvasGradient | null = null;

const SPATIAL_CELL = 256;
function spatialCellKey(cx: number, cy: number): number {
  return (cx + 32768) * 65536 + (cy + 32768);
}

function sortInt32Asc(arr: Int32Array, count: number): void {
  if (count > 32) {
    arr.subarray(0, count).sort();
    return;
  }
  for (let i = 1; i < count; i++) {
    const v = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > v) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = v;
  }
}

interface PolySpatialIndex {
  length: number;
  boxes: Float32Array;
  bgCells: Map<number, number[]>;
  fgCells: Map<number, number[]>;
  hugeBg: number[];
  hugeFg: number[];
  visitStamp: Uint32Array;
  stamp: number;
  scratchOut: Int32Array;
}

const POLY_SPATIAL_CACHE = new WeakMap<MapPoly[], PolySpatialIndex>();

function getPolySpatialIndex(polys: MapPoly[]): PolySpatialIndex {
  let idx = POLY_SPATIAL_CACHE.get(polys);
  if (idx && idx.length === polys.length) return idx;

  const n = polys.length;
  const boxes = new Float32Array(n * 4);
  const bgCells = new Map<number, number[]>();
  const fgCells = new Map<number, number[]>();
  const hugeBg: number[] = [];
  const hugeFg: number[] = [];

  for (let i = 0; i < n; i++) {
    const poly = polys[i];
    const box = poly.hidden ? null : getPolyAabb(poly);
    const bOff = i * 4;
    if (!box) {
      boxes[bOff] = 1;
      boxes[bOff + 1] = 1;
      boxes[bOff + 2] = -1;
      boxes[bOff + 3] = -1;
      continue;
    }
    boxes[bOff] = box.minX;
    boxes[bOff + 1] = box.minY;
    boxes[bOff + 2] = box.maxX;
    boxes[bOff + 3] = box.maxY;

    const isBack = isBackgroundPolyType(poly.type);
    const cMinX = Math.floor(box.minX / SPATIAL_CELL);
    const cMaxX = Math.floor(box.maxX / SPATIAL_CELL);
    const cMinY = Math.floor(box.minY / SPATIAL_CELL);
    const cMaxY = Math.floor(box.maxY / SPATIAL_CELL);
    const span = (cMaxX - cMinX + 1) * (cMaxY - cMinY + 1);
    if (span > 64) {
      (isBack ? hugeBg : hugeFg).push(i);
    } else {
      const target = isBack ? bgCells : fgCells;
      for (let cy = cMinY; cy <= cMaxY; cy++) {
        for (let cx = cMinX; cx <= cMaxX; cx++) {
          const k = spatialCellKey(cx, cy);
          let list = target.get(k);
          if (!list) {
            list = [];
            target.set(k, list);
          }
          list.push(i);
        }
      }
    }
  }

  idx = {
    length: n,
    boxes,
    bgCells,
    fgCells,
    hugeBg,
    hugeFg,
    visitStamp: new Uint32Array(n),
    stamp: 0,
    scratchOut: new Int32Array(n),
  };
  POLY_SPATIAL_CACHE.set(polys, idx);
  return idx;
}

function collectVisiblePolys(
  polys: MapPoly[],
  isBackground: boolean,
  viewL: number,
  viewR: number,
  viewT: number,
  viewB: number
): { count: number; indices: Int32Array } {
  const sp = getPolySpatialIndex(polys);
  sp.stamp++;
  if (sp.stamp === 0xffffffff) {
    sp.visitStamp.fill(0);
    sp.stamp = 1;
  }
  const stamp = sp.stamp;
  const boxes = sp.boxes;
  const out = sp.scratchOut;
  let count = 0;

  const huge = isBackground ? sp.hugeBg : sp.hugeFg;
  for (let i = 0; i < huge.length; i++) {
    const pIdx = huge[i];
    const bOff = pIdx * 4;
    if (boxes[bOff + 2] >= viewL && boxes[bOff] <= viewR && boxes[bOff + 3] >= viewT && boxes[bOff + 1] <= viewB) {
      sp.visitStamp[pIdx] = stamp;
      out[count++] = pIdx;
    }
  }

  const cells = isBackground ? sp.bgCells : sp.fgCells;
  if (cells.size > 0) {
    const cMinX = Math.floor(viewL / SPATIAL_CELL);
    const cMaxX = Math.floor(viewR / SPATIAL_CELL);
    const cMinY = Math.floor(viewT / SPATIAL_CELL);
    const cMaxY = Math.floor(viewB / SPATIAL_CELL);
    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const list = cells.get(spatialCellKey(cx, cy));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const pIdx = list[j];
          if (sp.visitStamp[pIdx] === stamp) continue;
          sp.visitStamp[pIdx] = stamp;
          const bOff = pIdx * 4;
          if (
            boxes[bOff + 2] >= viewL &&
            boxes[bOff] <= viewR &&
            boxes[bOff + 3] >= viewT &&
            boxes[bOff + 1] <= viewB
          ) {
            out[count++] = pIdx;
          }
        }
      }
    }
  }

  if (count > 1) {
    sortInt32Asc(out, count);
  }
  return { count, indices: out };
}

interface ScenerySpatialIndex {
  length: number;
  rads: Float32Array;
  cells: [Map<number, number[]>, Map<number, number[]>, Map<number, number[]>];
  huge: [number[], number[], number[]];
  visitStamp: Uint32Array;
  stamp: number;
  scratchOut: Int32Array;
}

const SCENERY_SPATIAL_CACHE = new WeakMap<MapSceneryItem[], ScenerySpatialIndex>();

function getScenerySpatialIndex(scenery: MapSceneryItem[]): ScenerySpatialIndex {
  let idx = SCENERY_SPATIAL_CACHE.get(scenery);
  if (idx && idx.length === scenery.length) return idx;

  const n = scenery.length;
  const rads = new Float32Array(n);
  const cells: [Map<number, number[]>, Map<number, number[]>, Map<number, number[]>] = [
    new Map(),
    new Map(),
    new Map(),
  ];
  const huge: [number[], number[], number[]] = [[], [], []];

  for (let i = 0; i < n; i++) {
    const item = scenery[i];
    const lvl = item.level;
    if (lvl !== 0 && lvl !== 1 && lvl !== 2) continue;
    if (item.width <= 0 || item.height <= 0) {
      rads[i] = -1;
      huge[lvl].push(i);
      continue;
    }
    const rad = Math.hypot(item.width * Math.abs(item.scaleX), item.height * Math.abs(item.scaleY));
    rads[i] = rad;
    const cMinX = Math.floor((item.x - rad) / SPATIAL_CELL);
    const cMaxX = Math.floor((item.x + rad) / SPATIAL_CELL);
    const cMinY = Math.floor((item.y - rad) / SPATIAL_CELL);
    const cMaxY = Math.floor((item.y + rad) / SPATIAL_CELL);
    const span = (cMaxX - cMinX + 1) * (cMaxY - cMinY + 1);
    if (span > 64) {
      huge[lvl].push(i);
    } else {
      const target = cells[lvl];
      for (let cy = cMinY; cy <= cMaxY; cy++) {
        for (let cx = cMinX; cx <= cMaxX; cx++) {
          const k = spatialCellKey(cx, cy);
          let list = target.get(k);
          if (!list) {
            list = [];
            target.set(k, list);
          }
          list.push(i);
        }
      }
    }
  }

  idx = {
    length: n,
    rads,
    cells,
    huge,
    visitStamp: new Uint32Array(n),
    stamp: 0,
    scratchOut: new Int32Array(n),
  };
  SCENERY_SPATIAL_CACHE.set(scenery, idx);
  return idx;
}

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

function getPolyAabb(poly: MapPoly): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const pts = poly.points;
  if (pts.length < 3) return null;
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
  return box;
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function clearShadedPolyCache(): void {
  for (const entry of SHADED_POLY_CACHE.values()) {
    releaseCanvas(entry.canvas);
  }
  SHADED_POLY_CACHE.clear();
  shadedPolyTotalPixels = 0;
}

export function clearRenderCaches(): void {
  for (const canvas of SCENERY_TINT_CACHE.values()) {
    releaseCanvas(canvas);
  }
  SCENERY_TINT_CACHE.clear();
  clearShadedPolyCache();
  for (const entry of TINTED_TEXTURE_CACHE.values()) {
    releaseCanvas(entry.canvas);
  }
  TINTED_TEXTURE_CACHE.clear();
  for (const entry of BARY_CANVAS_CACHE.values()) {
    releaseCanvas(entry.canvas);
  }
  BARY_CANVAS_CACHE.clear();
  cachedSkyGrad = null;
}

onAssetPackChange(clearRenderCaches);

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export async function prewarmMapRenderCaches(
  ctx: CanvasRenderingContext2D | null,
  maps: MapDef[],
  activeMapId?: string,
  texFilter = 2,
  onProgress?: (done: number, total: number, current: string) => void
): Promise<void> {
  if (maps.length === 0) return;
  const activeMap = (activeMapId ? maps.find((m) => m.id === activeMapId) : undefined) ?? maps[0];
  const activeSceneryCount = activeMap.scenery?.length ?? 0;
  const activePolyCount = activeMap.polys.length;
  const totalWork = Math.max(1, maps.length + activeSceneryCount + activePolyCount);
  let done = 0;
  let sliceStart = typeof performance !== 'undefined' ? performance.now() : 0;

  const maybeYield = async (label: string) => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - sliceStart >= 12) {
      onProgress?.(done, totalWork, label);
      await yieldToMainThread();
      sliceStart = typeof performance !== 'undefined' ? performance.now() : 0;
    }
  };

  // 1. Prewarm CPU spatial indexes, texture alpha readbacks, and CanvasPatterns for all maps
  for (let i = 0; i < maps.length; i++) {
    const map = maps[i];
    if (map.polys.length > 0) {
      getPhysicsPolySpatialIndex(map.polys);
      getPolySpatialIndex(map.polys);
      getMapEdgeSpatialIndex(map.polys);
    }
    if (map.scenery && map.scenery.length > 0) {
      getScenerySpatialIndex(map.scenery);
    }
    if (map.textureName) {
      const texImg = getTextureImage(map.textureName);
      if (texImg) {
        textureHasAlpha(texImg);
      }
      if (ctx) {
        getTexturePattern(ctx, map.textureName);
      }
    }
    done++;
    await maybeYield(map.name || map.id);
  }

  // 2. Prewarm tinted scenery sprites for the selected/active map (capped to avoid mobile RAM bloat)
  if (activeMap.scenery && activeMap.scenery.length > 0 && typeof document !== 'undefined') {
    const maxSceneryWarm = Math.min(activeMap.scenery.length, 400);
    for (let i = 0; i < maxSceneryWarm; i++) {
      const item = activeMap.scenery[i];
      if (item.alpha > 0.001) {
        const anim = getSceneryAnimation(item.name);
        if (anim) {
          const picked = pickAnimatedSceneryFrame(anim, 0, false);
          const img = picked.frame;
          if (img) {
            const natW = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
            const natH = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
            const w = item.width || natW;
            const h = item.height || natH;
            if (w > 0 && h > 0) {
              getTintedSprite(img, `${item.name}#f${picked.frameIndex}`, item.color, natW > 0 ? natW : w, natH > 0 ? natH : h);
            }
          }
        } else {
          const img = getSceneryImage(item.name);
          if (img) {
            const natW = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
            const natH = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
            const w = item.width || natW;
            const h = item.height || natH;
            if (w > 0 && h > 0) {
              getTintedSprite(img, item.name, item.color, natW > 0 ? natW : w, natH > 0 ? natH : h);
            }
          }
        }
      }
      done++;
      await maybeYield(activeMap.name || activeMap.id);
    }
    done += activeMap.scenery.length - maxSceneryWarm;
  }

  // 3. Prebake UV matrices, tinted texture patterns, barycentric canvases, and shaded polys for active map
  if (activeMap.polys.length > 0 && typeof document !== 'undefined') {
    const mapTexImg = getTextureImage(activeMap.textureName);
    const mapTexPattern = ctx ? getTexturePattern(ctx, activeMap.textureName) : null;
    if (mapTexImg) {
      textureHasAlpha(mapTexImg);
    }
    if (lastRenderedPolys !== activeMap.polys) {
      clearShadedPolyCache();
      lastRenderedPolys = activeMap.polys;
    }

    const pixelBudget = Math.floor(MAX_SHADED_POLY_PIXELS * 0.75);
    const maxPrebakePolys = Math.floor(MAX_SHADED_POLY_CACHE * 0.75);
    let prebakedCount = 0;

    for (let i = 0; i < activeMap.polys.length; i++) {
      const poly = activeMap.polys[i];
      if (!poly.hidden && poly.points.length >= 3) {
        const pts = poly.points;
        const vc = poly.vertexColors && pts.length === 3 ? poly.vertexColors : null;
        const c0 = vc ? parseCssRgba(vc[0]) : null;
        const c1 = vc ? parseCssRgba(vc[1]) : null;
        const c2 = vc ? parseCssRgba(vc[2]) : null;
        const allZeroAlpha = Boolean(c0 && c1 && c2 && c0[3] === 0 && c1[3] === 0 && c2[3] === 0);
        if (!allZeroAlpha) {
          let uvMatrix: DOMMatrix | null = null;
          if (mapTexPattern && mapTexImg && poly.uvs && pts.length === 3) {
            const tw = mapTexImg instanceof HTMLImageElement ? mapTexImg.naturalWidth : mapTexImg.width;
            const th = mapTexImg instanceof HTMLImageElement ? mapTexImg.naturalHeight : mapTexImg.height;
            uvMatrix = getCachedUvMatrix(poly, pts, tw, th);
          }

          if (c0 && c1 && c2) {
            const isUniformRgb =
              c0[0] === c1[0] && c1[0] === c2[0] &&
              c0[1] === c1[1] && c1[1] === c2[1] &&
              c0[2] === c1[2] && c1[2] === c2[2];
            const isUniformAlpha = c0[3] === c1[3] && c1[3] === c2[3];
            const isWhiteRgb = isUniformRgb && c0[0] === 255 && c0[1] === 255 && c0[2] === 255;

            if (mapTexPattern && mapTexImg && ctx) {
              if (!isWhiteRgb && isUniformRgb && isUniformAlpha) {
                getTintedTexturePattern(ctx, mapTexImg, c0[0], c0[1], c0[2]);
              } else if (
                (!isWhiteRgb || !isUniformAlpha) &&
                prebakedCount < maxPrebakePolys &&
                shadedPolyTotalPixels < pixelBudget
              ) {
                frameBakeCount = 0;
                frameBakeStartMs = -1;
                const entry = getShadedPolyEntry(poly, mapTexPattern, mapTexImg, uvMatrix, c0, c1, c2, texFilter);
                if (entry) {
                  prebakedCount++;
                  if (entry.patCtx !== ctx && typeof ctx.createPattern === 'function') {
                    entry.patCtx = ctx;
                    entry.pat = ctx.createPattern(entry.canvas, 'no-repeat');
                  }
                }
              }
            } else if (!isUniformRgb || !isUniformAlpha) {
              getBarycentricEntry(c0, c1, c2, 'rgba');
            }
          }
        }
      }
      done++;
      await maybeYield(activeMap.name || activeMap.id);
    }
    frameBakeCount = 0;
    frameBakeStartMs = -1;
  }

  onProgress?.(totalWork, totalWork, activeMap.name || activeMap.id);
}

function getTintedSprite(
  img: HTMLImageElement | HTMLCanvasElement,
  key: string,
  color: string,
  w: number,
  h: number
): HTMLImageElement | HTMLCanvasElement {
  if (!color || color === 'rgb(255, 255, 255)' || color === '#ffffff') return img;
  const rgba = parseCssRgba(color);
  if (rgba[0] >= 255 && rgba[1] >= 255 && rgba[2] >= 255) return img;
  const cacheKey = `${key}|${color}|${w}x${h}`;
  const cached = SCENERY_TINT_CACHE.get(cacheKey);
  if (cached) {
    if (SCENERY_TINT_CACHE.size >= 1200) {
      SCENERY_TINT_CACHE.delete(cacheKey);
      SCENERY_TINT_CACHE.set(cacheKey, cached);
    }
    return cached;
  }
  if (SCENERY_TINT_CACHE.size >= 1500) {
    const oldest = SCENERY_TINT_CACHE.keys().next().value;
    if (oldest !== undefined) {
      const oldCanvas = SCENERY_TINT_CACHE.get(oldest);
      if (oldCanvas) releaseCanvas(oldCanvas);
      SCENERY_TINT_CACHE.delete(oldest);
    }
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
  animTimeSec = 0,
  animationsEnabled = true
): void {
  if (level !== 0 && level !== 1 && level !== 2) return;
  const sp = getScenerySpatialIndex(scenery);
  sp.stamp++;
  if (sp.stamp === 0xffffffff) {
    sp.visitStamp.fill(0);
    sp.stamp = 1;
  }
  const stamp = sp.stamp;
  const out = sp.scratchOut;
  let count = 0;

  const huge = sp.huge[level];
  for (let i = 0; i < huge.length; i++) {
    const sIdx = huge[i];
    sp.visitStamp[sIdx] = stamp;
    out[count++] = sIdx;
  }

  const cells = sp.cells[level];
  if (cells.size > 0) {
    const cMinX = Math.floor(viewL / SPATIAL_CELL);
    const cMaxX = Math.floor(viewR / SPATIAL_CELL);
    const cMinY = Math.floor(viewT / SPATIAL_CELL);
    const cMaxY = Math.floor(viewB / SPATIAL_CELL);
    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const list = cells.get(spatialCellKey(cx, cy));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const sIdx = list[j];
          if (sp.visitStamp[sIdx] === stamp) continue;
          sp.visitStamp[sIdx] = stamp;
          out[count++] = sIdx;
        }
      }
    }
  }

  if (count === 0) return;
  if (count > 1) sortInt32Asc(out, count);

  for (let i = 0; i < count; i++) {
    const item = scenery[out[i]];
    if (item.alpha <= 0.001) continue;
    const anim = getSceneryAnimation(item.name);
    let img: HTMLImageElement | HTMLCanvasElement | null = null;
    let cacheKey = item.name;
    if (anim) {
      const picked = pickAnimatedSceneryFrame(anim, animTimeSec, animationsEnabled);
      img = picked.frame;
      cacheKey = `${item.name}#f${picked.frameIndex}`;
    } else {
      img = getSceneryImage(item.name);
    }
    if (!img) continue;
    const natW = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
    const natH = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
    const w = item.width || natW;
    const h = item.height || natH;
    if (w <= 0 || h <= 0) continue;

    // Rotation-safe bounding-circle frustum check before ctx.save/tint lookup
    const rad = sp.rads[out[i]] >= 0 ? sp.rads[out[i]] : Math.hypot(w * Math.abs(item.scaleX), h * Math.abs(item.scaleY));
    if (item.x + rad < viewL || item.x - rad > viewR || item.y + rad < viewT || item.y - rad > viewB) {
      continue;
    }

    const tintW = natW > 0 ? natW : w;
    const tintH = natH > 0 ? natH : h;
    const sprite = getTintedSprite(img, cacheKey, item.color, tintW, tintH);

    if (item.rotation === 0 && item.scaleX === 1 && item.scaleY === 1 && item.alpha >= 0.999) {
      ctx.drawImage(sprite, item.x, item.y, w, h);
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
    ctx.drawImage(sprite, 0, 0, w, h);
    ctx.restore();
  }
}

const BARY_SPAN = 32;
const BARY_PAD = 6;
const BARY_DIM = BARY_SPAN + 1 + BARY_PAD * 2; // 45x45 canonical triangle + 18.75% margin

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

export function parseCssRgba(css: string): [number, number, number, number] {
  const cached = CSS_RGBA_CACHE.get(css);
  if (cached) return cached;
  let res: [number, number, number, number] = [255, 255, 255, 255];
  const s = css.trim();
  const m = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(s);
  if (m) {
    res = [
      clampByte(Number(m[1])),
      clampByte(Number(m[2])),
      clampByte(Number(m[3])),
      m[4] !== undefined ? clampByte(Number(m[4]) * 255) : 255,
    ];
  } else if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 6) {
      res = [
        parseInt(hex.slice(0, 2), 16) || 0,
        parseInt(hex.slice(2, 4), 16) || 0,
        parseInt(hex.slice(4, 6), 16) || 0,
        255,
      ];
    } else if (hex.length === 3) {
      res = [
        parseInt(hex[0] + hex[0], 16) || 0,
        parseInt(hex[1] + hex[1], 16) || 0,
        parseInt(hex[2] + hex[2], 16) || 0,
        255,
      ];
    }
  }
  if (CSS_RGBA_CACHE.size >= 2048) CSS_RGBA_CACHE.clear();
  CSS_RGBA_CACHE.set(css, res);
  return res;
}

export function sampleBarycentricVertexColor(
  c0: readonly [number, number, number, number],
  c1: readonly [number, number, number, number],
  c2: readonly [number, number, number, number],
  u: number,
  v: number
): [number, number, number, number] {
  const w0 = 1 - u - v;
  return [
    clampByte(w0 * c0[0] + u * c1[0] + v * c2[0]),
    clampByte(w0 * c0[1] + u * c1[1] + v * c2[1]),
    clampByte(w0 * c0[2] + u * c1[2] + v * c2[2]),
    clampByte(w0 * c0[3] + u * c1[3] + v * c2[3]),
  ];
}

function getBarycentricEntry(
  c0: readonly [number, number, number, number],
  c1: readonly [number, number, number, number],
  c2: readonly [number, number, number, number],
  mode: 'rgb' | 'alpha' | 'rgba'
): BaryCanvasEntry | null {
  if (typeof document === 'undefined') return null;
  const key =
    mode === 'alpha'
      ? `a|${c0[3]}|${c1[3]}|${c2[3]}`
      : mode === 'rgb'
        ? `rgb|${c0[0]},${c0[1]},${c0[2]}|${c1[0]},${c1[1]},${c1[2]}|${c2[0]},${c2[1]},${c2[2]}`
        : `rgba|${c0.join(',')}|${c1.join(',')}|${c2.join(',')}`;
  const cached = BARY_CANVAS_CACHE.get(key);
  if (cached) {
    BARY_CANVAS_CACHE.delete(key);
    BARY_CANVAS_CACHE.set(key, cached);
    return cached;
  }
  if (BARY_CANVAS_CACHE.size >= MAX_BARY_CACHE) {
    const oldest = BARY_CANVAS_CACHE.keys().next().value;
    if (oldest !== undefined) {
      const oldEntry = BARY_CANVAS_CACHE.get(oldest);
      if (oldEntry) releaseCanvas(oldEntry.canvas);
      BARY_CANVAS_CACHE.delete(oldest);
    }
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = BARY_DIM;
    canvas.height = BARY_DIM;
    const octx = canvas.getContext('2d');
    if (!octx) return null;
    const imgData = octx.createImageData(BARY_DIM, BARY_DIM);
    const data = imgData.data;
    let idx = 0;
    for (let py = 0; py < BARY_DIM; py++) {
      const v = (py - BARY_PAD) / BARY_SPAN;
      for (let px = 0; px < BARY_DIM; px++) {
        const u = (px - BARY_PAD) / BARY_SPAN;
        const w0 = 1 - u - v;
        if (mode === 'alpha') {
          data[idx++] = 255;
          data[idx++] = 255;
          data[idx++] = 255;
          data[idx++] = clampByte(w0 * c0[3] + u * c1[3] + v * c2[3]);
        } else if (mode === 'rgb') {
          data[idx++] = clampByte(w0 * c0[0] + u * c1[0] + v * c2[0]);
          data[idx++] = clampByte(w0 * c0[1] + u * c1[1] + v * c2[1]);
          data[idx++] = clampByte(w0 * c0[2] + u * c1[2] + v * c2[2]);
          data[idx++] = 255;
        } else {
          data[idx++] = clampByte(w0 * c0[0] + u * c1[0] + v * c2[0]);
          data[idx++] = clampByte(w0 * c0[1] + u * c1[1] + v * c2[1]);
          data[idx++] = clampByte(w0 * c0[2] + u * c1[2] + v * c2[2]);
          data[idx++] = clampByte(w0 * c0[3] + u * c1[3] + v * c2[3]);
        }
      }
    }
    octx.putImageData(imgData, 0, 0);
    const entry: BaryCanvasEntry = { canvas, patCtx: null, pat: null };
    BARY_CANVAS_CACHE.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

function computeBarycentricMatrix(pts: { x: number; y: number }[]): DOMMatrix | null {
  if (typeof DOMMatrix === 'undefined' || pts.length < 3) return null;
  const dx1 = pts[1].x - pts[0].x;
  const dy1 = pts[1].y - pts[0].y;
  const dx2 = pts[2].x - pts[0].x;
  const dy2 = pts[2].y - pts[0].y;
  const cross = dx1 * dy2 - dy1 * dx2;
  if (!Number.isFinite(cross) || Math.abs(cross) < 1e-4) return null;

  const a = dx1 / BARY_SPAN;
  const b = dy1 / BARY_SPAN;
  const c = dx2 / BARY_SPAN;
  const d = dy2 / BARY_SPAN;
  const offset = BARY_PAD + 0.5;
  const e = pts[0].x - offset * (a + c);
  const f = pts[0].y - offset * (b + d);
  if (!Number.isFinite(e) || !Number.isFinite(f)) return null;
  return new DOMMatrix([a, b, c, d, e, f]);
}

function textureHasAlpha(img: HTMLImageElement | HTMLCanvasElement): boolean {
  const cached = TEXTURE_ALPHA_CACHE.get(img);
  if (cached !== undefined) return cached;
  let hasAlpha = false;
  if (typeof document !== 'undefined') {
    try {
      const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
      const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
      const sw = Math.min(64, Math.max(1, iw));
      const sh = Math.min(64, Math.max(1, ih));
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const cctx = c.getContext('2d');
      if (cctx) {
        cctx.drawImage(img, 0, 0, sw, sh);
        const px = cctx.getImageData(0, 0, sw, sh).data;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] < 252) {
            hasAlpha = true;
            break;
          }
        }
      }
    } catch {
      hasAlpha = false;
    }
  }
  TEXTURE_ALPHA_CACHE.set(img, hasAlpha);
  return hasAlpha;
}

function getImageUid(img: HTMLImageElement | HTMLCanvasElement): number {
  let id = IMAGE_UID_MAP.get(img);
  if (!id) {
    id = nextImageUid++;
    IMAGE_UID_MAP.set(img, id);
  }
  return id;
}

function getTintedTexturePattern(
  ctx: CanvasRenderingContext2D,
  texImg: HTMLImageElement | HTMLCanvasElement,
  r: number,
  g: number,
  b: number
): CanvasPattern | null {
  if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
  const tw = texImg instanceof HTMLImageElement ? texImg.naturalWidth : texImg.width;
  const th = texImg instanceof HTMLImageElement ? texImg.naturalHeight : texImg.height;
  if (tw <= 0 || th <= 0) return null;

  const key = `${getImageUid(texImg)}|${r},${g},${b}`;
  let entry = TINTED_TEXTURE_CACHE.get(key);
  if (!entry) {
    if (TINTED_TEXTURE_CACHE.size >= MAX_TINTED_TEXTURE_CACHE) {
      const oldest = TINTED_TEXTURE_CACHE.keys().next().value;
      if (oldest !== undefined) {
        const oldEntry = TINTED_TEXTURE_CACHE.get(oldest);
        if (oldEntry) releaseCanvas(oldEntry.canvas);
        TINTED_TEXTURE_CACHE.delete(oldest);
      }
    }
    try {
      const off = document.createElement('canvas');
      off.width = tw;
      off.height = th;
      const octx = off.getContext('2d');
      if (!octx) return null;
      octx.drawImage(texImg, 0, 0, tw, th);
      octx.globalCompositeOperation = 'multiply';
      octx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      octx.fillRect(0, 0, tw, th);
      if (textureHasAlpha(texImg)) {
        octx.globalCompositeOperation = 'destination-in';
        octx.drawImage(texImg, 0, 0, tw, th);
      }
      entry = { canvas: off, patCtx: null, pat: null };
      TINTED_TEXTURE_CACHE.set(key, entry);
    } catch {
      return null;
    }
  }
  if (entry.patCtx !== ctx) {
    entry.patCtx = ctx;
    entry.pat = ctx.createPattern(entry.canvas, 'repeat');
  }
  return entry.pat;
}

function getCachedUvMatrix(
  poly: MapPoly,
  pts: { x: number; y: number }[],
  tw: number,
  th: number
): DOMMatrix | null {
  if (!poly.uvs || pts.length !== 3 || typeof DOMMatrix === 'undefined') return null;
  const p0x = pts[0].x;
  const p0y = pts[0].y;
  const cached = POLY_UV_MATRIX_CACHE.get(poly);
  if (cached && cached.tw === tw && cached.th === th && cached.p0x === p0x && cached.p0y === p0y) {
    return cached.matrix;
  }
  const matrix = computeUvMatrix(pts, poly.uvs, tw, th);
  POLY_UV_MATRIX_CACHE.set(poly, { tw, th, p0x, p0y, matrix });
  return matrix;
}

function getShadedPolyEntry(
  poly: MapPoly,
  texturePattern: CanvasPattern,
  textureImg: HTMLImageElement | HTMLCanvasElement,
  uvMatrix: DOMMatrix | null,
  c0: readonly [number, number, number, number],
  c1: readonly [number, number, number, number],
  c2: readonly [number, number, number, number],
  texFilter: number
): ShadedPolyEntry | null {
  if (typeof document === 'undefined' || typeof DOMMatrix === 'undefined') return null;
  const existing = SHADED_POLY_CACHE.get(poly);
  if (existing && existing.texImg === textureImg && existing.texFilter === texFilter) {
    if (SHADED_POLY_CACHE.size >= MAX_SHADED_POLY_CACHE * 0.85) {
      SHADED_POLY_CACHE.delete(poly);
      SHADED_POLY_CACHE.set(poly, existing);
    }
    return existing;
  }

  // Enforce per-frame offscreen baking budget during fast camera pans
  if (frameBakeCount >= MAX_BAKES_PER_FRAME) return null;
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (frameBakeStartMs < 0) frameBakeStartMs = now;
  if (frameBakeCount >= 1 && now - frameBakeStartMs >= MAX_BAKE_MS_PER_FRAME) {
    return null;
  }

  const iw = textureImg instanceof HTMLImageElement ? textureImg.naturalWidth : textureImg.width;
  const ih = textureImg instanceof HTMLImageElement ? textureImg.naturalHeight : textureImg.height;
  if (iw <= 0 || ih <= 0) return null;

  const box = getPolyAabb(poly);
  if (!box) return null;
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  if (w <= 0.01 || h <= 0.01) return null;

  const resScale = Math.min(1, 512 / Math.max(w, h));
  const padWorld = 3 / resScale;
  const padPx = 3;
  const cw = Math.max(8, Math.ceil(w * resScale) + padPx * 2);
  const ch = Math.max(8, Math.ceil(h * resScale) + padPx * 2);
  const pixels = cw * ch;
  const originX = box.minX - padWorld;
  const originY = box.minY - padWorld;
  const spanW = cw / resScale;
  const spanH = ch / resScale;

  while (
    SHADED_POLY_CACHE.size >= MAX_SHADED_POLY_CACHE ||
    (SHADED_POLY_CACHE.size > 0 && shadedPolyTotalPixels + pixels > MAX_SHADED_POLY_PIXELS)
  ) {
    const oldestKey = SHADED_POLY_CACHE.keys().next().value;
    if (oldestKey === undefined) break;
    const oldEntry = SHADED_POLY_CACHE.get(oldestKey);
    if (oldEntry) {
      shadedPolyTotalPixels -= oldEntry.pixels;
      releaseCanvas(oldEntry.canvas);
    }
    SHADED_POLY_CACHE.delete(oldestKey);
  }

  try {
    frameBakeCount++;
    const off = document.createElement('canvas');
    off.width = cw;
    off.height = ch;
    const octx = off.getContext('2d');
    if (!octx) return null;

    octx.setTransform(resScale, 0, 0, resScale, padPx - box.minX * resScale, padPx - box.minY * resScale);
    octx.imageSmoothingEnabled = texFilter !== 1;
    if (typeof texturePattern.setTransform === 'function') {
      texturePattern.setTransform(uvMatrix ?? undefined);
    }
    octx.fillStyle = texturePattern;
    octx.fillRect(originX, originY, spanW, spanH);

    const isUniformRgb =
      c0[0] === c1[0] && c1[0] === c2[0] &&
      c0[1] === c1[1] && c1[1] === c2[1] &&
      c0[2] === c1[2] && c1[2] === c2[2];
    const isWhiteRgb = isUniformRgb && c0[0] === 255 && c0[1] === 255 && c0[2] === 255;

    if (!isWhiteRgb) {
      octx.save();
      octx.globalCompositeOperation = 'multiply';
      octx.imageSmoothingEnabled = true;
      if (isUniformRgb) {
        octx.fillStyle = `rgb(${c0[0]}, ${c0[1]}, ${c0[2]})`;
        octx.fillRect(originX, originY, spanW, spanH);
      } else {
        const baryRgb = getBarycentricEntry(c0, c1, c2, 'rgb');
        const m = computeBarycentricMatrix(poly.points);
        if (baryRgb && m) {
          octx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
          octx.drawImage(baryRgb.canvas, 0, 0);
        } else {
          octx.fillStyle = poly.fill;
          octx.fillRect(originX, originY, spanW, spanH);
        }
      }
      octx.restore();

      if (textureHasAlpha(textureImg)) {
        octx.save();
        octx.globalCompositeOperation = 'destination-in';
        octx.imageSmoothingEnabled = texFilter !== 1;
        if (typeof texturePattern.setTransform === 'function') {
          texturePattern.setTransform(uvMatrix ?? undefined);
        }
        octx.fillStyle = texturePattern;
        octx.fillRect(originX, originY, spanW, spanH);
        octx.restore();
      }
    }

    const allOpaqueVerts = c0[3] >= 253 && c1[3] >= 253 && c2[3] >= 253;
    if (!allOpaqueVerts) {
      octx.save();
      octx.globalCompositeOperation = 'destination-in';
      octx.imageSmoothingEnabled = true;
      const isUniformAlpha = c0[3] === c1[3] && c1[3] === c2[3];
      if (isUniformAlpha) {
        octx.fillStyle = `rgba(255, 255, 255, ${(c0[3] / 255).toFixed(4)})`;
        octx.fillRect(originX, originY, spanW, spanH);
      } else {
        const baryAlpha = getBarycentricEntry(c0, c1, c2, 'alpha');
        const m = computeBarycentricMatrix(poly.points);
        if (baryAlpha && m) {
          octx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
          octx.drawImage(baryAlpha.canvas, 0, 0);
        }
      }
      octx.restore();
    }

    const isOpaque = allOpaqueVerts && !textureHasAlpha(textureImg);
    const invScale = 1 / resScale;
    const entry: ShadedPolyEntry = {
      canvas: off,
      pixels,
      texImg: textureImg,
      texFilter,
      isOpaque,
      patMatrix: new DOMMatrix([invScale, 0, 0, invScale, originX, originY]),
      patCtx: null,
      pat: null,
    };
    SHADED_POLY_CACHE.set(poly, entry);
    shadedPolyTotalPixels += pixels;
    return entry;
  } catch {
    return null;
  }
}

function sealPolygonSeam(ctx: CanvasRenderingContext2D, style: string | CanvasPattern, seamWidth: number): void {
  if (seamWidth <= 0 || typeof ctx.stroke !== 'function') return;
  ctx.strokeStyle = style;
  ctx.lineWidth = seamWidth;
  ctx.lineJoin = 'round';
  ctx.stroke();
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
  textureImg?: HTMLImageElement | HTMLCanvasElement | null,
  seamWidth = 0,
  texFilter = 2
): void {
  if (poly.hidden) return;
  const pts = poly.points;
  if (pts.length < 3) return;

  const vc = poly.vertexColors && pts.length === 3 ? poly.vertexColors : null;
  const c0 = vc ? parseCssRgba(vc[0]) : null;
  const c1 = vc ? parseCssRgba(vc[1]) : null;
  const c2 = vc ? parseCssRgba(vc[2]) : null;
  if (c0 && c1 && c2 && c0[3] === 0 && c1[3] === 0 && c2[3] === 0) return;

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();

  if (texturePattern) {
    let uvMatrix: DOMMatrix | null = null;
    const getUv = (): DOMMatrix | null => {
      if (uvMatrix !== null) return uvMatrix;
      if (poly.uvs && pts.length === 3 && textureImg && typeof texturePattern.setTransform === 'function') {
        const tw = textureImg instanceof HTMLImageElement ? textureImg.naturalWidth : textureImg.width;
        const th = textureImg instanceof HTMLImageElement ? textureImg.naturalHeight : textureImg.height;
        uvMatrix = getCachedUvMatrix(poly, pts, tw, th);
      }
      return uvMatrix;
    };

    if (c0 && c1 && c2) {
      const isUniformRgb =
        c0[0] === c1[0] && c1[0] === c2[0] &&
        c0[1] === c1[1] && c1[1] === c2[1] &&
        c0[2] === c1[2] && c1[2] === c2[2];
      const isWhiteRgb = isUniformRgb && c0[0] === 255 && c0[1] === 255 && c0[2] === 255;
      const isUniformAlpha = c0[3] === c1[3] && c1[3] === c2[3];
      const allOpaque = c0[3] >= 253 && c1[3] >= 253 && c2[3] >= 253;

      if (isWhiteRgb && isUniformAlpha) {
        if (typeof texturePattern.setTransform === 'function') {
          texturePattern.setTransform(getUv() ?? undefined);
        }
        if (allOpaque) {
          ctx.fillStyle = texturePattern;
          ctx.fill();
          if (textureImg && !textureHasAlpha(textureImg)) {
            sealPolygonSeam(ctx, texturePattern, seamWidth);
          }
        } else {
          ctx.save();
          ctx.globalAlpha *= c0[3] / 255;
          ctx.fillStyle = texturePattern;
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      // Fast path for uniform-colored polygons: reuse 1 tinted texture pattern per unique (r,g,b)
      if (isUniformRgb && isUniformAlpha && textureImg) {
        const tintedPat = getTintedTexturePattern(ctx, textureImg, c0[0], c0[1], c0[2]);
        if (tintedPat) {
          if (typeof tintedPat.setTransform === 'function') {
            tintedPat.setTransform(getUv() ?? undefined);
          }
          if (allOpaque) {
            ctx.fillStyle = tintedPat;
            ctx.fill();
            if (!textureHasAlpha(textureImg)) {
              sealPolygonSeam(ctx, tintedPat, seamWidth);
            }
          } else {
            ctx.save();
            ctx.globalAlpha *= c0[3] / 255;
            ctx.fillStyle = tintedPat;
            ctx.fill();
            ctx.restore();
          }
          return;
        }
      }

      if (textureImg) {
        const cachedEntry = SHADED_POLY_CACHE.get(poly);
        const uvForBake =
          cachedEntry && cachedEntry.texImg === textureImg && cachedEntry.texFilter === texFilter
            ? null
            : getUv();
        const entry = getShadedPolyEntry(poly, texturePattern, textureImg, uvForBake, c0, c1, c2, texFilter);
        if (entry) {
          if (entry.patCtx !== ctx && typeof ctx.createPattern === 'function') {
            entry.patCtx = ctx;
            entry.pat = ctx.createPattern(entry.canvas, 'no-repeat');
          }
          if (entry.pat) {
            if (typeof entry.pat.setTransform === 'function') {
              entry.pat.setTransform(entry.patMatrix);
            }
            ctx.fillStyle = entry.pat;
            ctx.fill();
            if (entry.isOpaque) {
              sealPolygonSeam(ctx, entry.pat, seamWidth);
            }
            return;
          }
        }
        // Frame-budget fallback during fast camera pan: draw with average tinted texture for 1-2 frames
        const avgR = Math.round((c0[0] + c1[0] + c2[0]) / 3);
        const avgG = Math.round((c0[1] + c1[1] + c2[1]) / 3);
        const avgB = Math.round((c0[2] + c1[2] + c2[2]) / 3);
        const avgA = Math.round((c0[3] + c1[3] + c2[3]) / 3);
        const fallbackPat = getTintedTexturePattern(ctx, textureImg, avgR, avgG, avgB);
        if (fallbackPat) {
          if (typeof fallbackPat.setTransform === 'function') {
            fallbackPat.setTransform(getUv() ?? undefined);
          }
          if (avgA >= 253) {
            ctx.fillStyle = fallbackPat;
            ctx.fill();
            if (!textureHasAlpha(textureImg)) {
              sealPolygonSeam(ctx, fallbackPat, seamWidth);
            }
          } else {
            ctx.save();
            ctx.globalAlpha *= avgA / 255;
            ctx.fillStyle = fallbackPat;
            ctx.fill();
            ctx.restore();
          }
          return;
        }
      }
    }

    if (typeof texturePattern.setTransform === 'function') {
      texturePattern.setTransform(getUv() ?? undefined);
    }
    ctx.fillStyle = texturePattern;
    ctx.fill();
    if (!vc && (!textureImg || !textureHasAlpha(textureImg))) {
      sealPolygonSeam(ctx, texturePattern, seamWidth);
    }
  } else if (c0 && c1 && c2) {
    const isUniform =
      c0[0] === c1[0] && c1[0] === c2[0] &&
      c0[1] === c1[1] && c1[1] === c2[1] &&
      c0[2] === c1[2] && c1[2] === c2[2] &&
      c0[3] === c1[3] && c1[3] === c2[3];
    const allOpaque = c0[3] >= 253 && c1[3] >= 253 && c2[3] >= 253;

    if (!isUniform) {
      const bary = getBarycentricEntry(c0, c1, c2, 'rgba');
      const m = computeBarycentricMatrix(pts);
      if (bary && m && typeof ctx.createPattern === 'function') {
        if (bary.patCtx !== ctx) {
          bary.patCtx = ctx;
          bary.pat = ctx.createPattern(bary.canvas, 'no-repeat');
        }
        if (bary.pat) {
          if (typeof bary.pat.setTransform === 'function') {
            bary.pat.setTransform(m);
          }
          const prevSmooth = ctx.imageSmoothingEnabled;
          if (!prevSmooth) ctx.imageSmoothingEnabled = true;
          ctx.fillStyle = bary.pat;
          ctx.fill();
          if (allOpaque) {
            sealPolygonSeam(ctx, bary.pat, seamWidth);
          }
          if (!prevSmooth) ctx.imageSmoothingEnabled = false;
          return;
        }
      }
    }

    ctx.fillStyle = poly.fill;
    ctx.fill();
    if (allOpaque) {
      sealPolygonSeam(ctx, poly.fill, seamWidth);
    }
  } else {
    ctx.fillStyle = poly.fill;
    ctx.fill();
    if (parseCssRgba(poly.fill)[3] >= 253) {
      sealPolygonSeam(ctx, poly.fill, seamWidth);
    }
  }
}

interface MapEdgeSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  ang: number;
  sx: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  level: 0 | 1;
}

interface MapEdgeSpatialIndex {
  length: number;
  segs: MapEdgeSeg[];
  cells: [Map<number, number[]>, Map<number, number[]>];
  huge: [number[], number[]];
  visitStamp: Uint32Array;
  stamp: number;
}

const MAP_EDGE_CACHE = new WeakMap<MapPoly[], MapEdgeSpatialIndex>();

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

function getMapEdgeSpatialIndex(polys: MapPoly[]): MapEdgeSpatialIndex {
  const cached = MAP_EDGE_CACHE.get(polys);
  if (cached && cached.length === polys.length) return cached;

  const sp = getPolySpatialIndex(polys);
  const boxes = sp.boxes;
  const segs: MapEdgeSeg[] = [];
  const cells: [Map<number, number[]>, Map<number, number[]>] = [new Map(), new Map()];
  const huge: [number[], number[]] = [[], []];

  const isCoveredInList = (
    list: number[],
    selfIdx: number,
    mx: number,
    my: number
  ): boolean => {
    for (let li = 0; li < list.length; li++) {
      const m = list[li];
      if (m === selfIdx) continue;
      const bOff = m * 4;
      if (mx < boxes[bOff] - 0.1 || mx > boxes[bOff + 2] + 0.1 || my < boxes[bOff + 1] - 0.1 || my > boxes[bOff + 3] + 0.1) {
        continue;
      }
      const other = polys[m];
      if (other.points.length !== 3) continue;
      if (pointInPolyTriangle(mx, my, other.points)) return true;
    }
    return false;
  };

  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    if (poly.hidden || poly.points.length !== 3) continue;
    const isBack = isBackgroundPolyType(poly.type);
    const level: 0 | 1 = isBack ? 0 : 1;
    const polyCells = isBack ? sp.bgCells : sp.fgCells;
    const polyHuge = isBack ? sp.hugeBg : sp.hugeFg;
    let j = 2;
    for (let k = 0; k < 3; k++) {
      const a = poly.points[k];
      const b = poly.points[j];
      const mx = a.x + (b.x - a.x) * 0.5;
      const my = a.y + (b.y - a.y) * 0.5;
      const cellList = polyCells.get(spatialCellKey(Math.floor(mx / SPATIAL_CELL), Math.floor(my / SPATIAL_CELL)));
      const covered =
        (cellList !== undefined && isCoveredInList(cellList, i, mx, my)) ||
        (polyHuge.length > 0 && isCoveredInList(polyHuge, i, mx, my));
      if (!covered) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const sx = Math.hypot(dx, dy) / 90;
        if (sx > 1e-4) {
          const segIdx = segs.length;
          const minX = a.x < b.x ? a.x : b.x;
          const maxX = a.x > b.x ? a.x : b.x;
          const minY = a.y < b.y ? a.y : b.y;
          const maxY = a.y > b.y ? a.y : b.y;
          segs.push({
            ax: a.x,
            ay: a.y,
            bx: b.x,
            by: b.y,
            ang: Math.atan2(dy, dx),
            sx,
            minX,
            minY,
            maxX,
            maxY,
            level,
          });
          const cMinX = Math.floor(minX / SPATIAL_CELL);
          const cMaxX = Math.floor(maxX / SPATIAL_CELL);
          const cMinY = Math.floor(minY / SPATIAL_CELL);
          const cMaxY = Math.floor(maxY / SPATIAL_CELL);
          if ((cMaxX - cMinX + 1) * (cMaxY - cMinY + 1) > 32) {
            huge[level].push(segIdx);
          } else {
            const target = cells[level];
            for (let cy = cMinY; cy <= cMaxY; cy++) {
              for (let cx = cMinX; cx <= cMaxX; cx++) {
                const ck = spatialCellKey(cx, cy);
                let bucket = target.get(ck);
                if (!bucket) {
                  bucket = [];
                  target.set(ck, bucket);
                }
                bucket.push(segIdx);
              }
            }
          }
        }
      }
      j = k;
    }
  }

  const out: MapEdgeSpatialIndex = {
    length: polys.length,
    segs,
    cells,
    huge,
    visitStamp: new Uint32Array(segs.length),
    stamp: 0,
  };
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
  const edgeIdx = getMapEdgeSpatialIndex(polys);
  if (edgeIdx.segs.length === 0) return;

  edgeIdx.stamp++;
  if (edgeIdx.stamp === 0xffffffff) {
    edgeIdx.visitStamp.fill(0);
    edgeIdx.stamp = 1;
  }
  const stamp = edgeIdx.stamp;
  const segs = edgeIdx.segs;

  const drawSeg = (sIdx: number): void => {
    const e = segs[sIdx];
    if (e.maxX + pad < viewL || e.minX - pad > viewR || e.maxY + pad < viewT || e.minY - pad > viewB) {
      return;
    }
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(e.ax, e.ay);
    ctx.rotate(e.ang);
    ctx.scale(e.sx, 1);
    ctx.drawImage(edgeImg, 0, -eh * 0.5);
    ctx.restore();
  };

  const huge = edgeIdx.huge[level];
  for (let i = 0; i < huge.length; i++) {
    const sIdx = huge[i];
    edgeIdx.visitStamp[sIdx] = stamp;
    drawSeg(sIdx);
  }

  const cells = edgeIdx.cells[level];
  if (cells.size > 0) {
    const cMinX = Math.floor((viewL - pad) / SPATIAL_CELL);
    const cMaxX = Math.floor((viewR + pad) / SPATIAL_CELL);
    const cMinY = Math.floor((viewT - pad) / SPATIAL_CELL);
    const cMaxY = Math.floor((viewB + pad) / SPATIAL_CELL);
    for (let cy = cMinY; cy <= cMaxY; cy++) {
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        const list = cells.get(spatialCellKey(cx, cy));
        if (!list) continue;
        for (let j = 0; j < list.length; j++) {
          const sIdx = list[j];
          if (edgeIdx.visitStamp[sIdx] === stamp) continue;
          edgeIdx.visitStamp[sIdx] = stamp;
          drawSeg(sIdx);
        }
      }
    }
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
const GOSTEK_VISIBLE_SCRATCH = new Set<number>();
const GOSTEK_COLOR_MAP: Record<GostekSpriteDef['color'], string> = {
  NONE: '#ffffff',
  MAIN: '#ffffff',
  PANTS: '#ffffff',
  SKIN: '#ffffff',
  HAIR: '#ffffff',
  CYGAR: '#ffffff',
  HEADBLOOD: '#aca9a8',
};
const GOSTEK_ALPHA_MAP: Record<GostekSpriteDef['alpha'], number> = {
  BASE: 1,
  BLOOD: 0,
  NADES: 0.75,
};

function renderGostekFromSkeleton(ctx: CanvasRenderingContext2D, prm: RenderGostekParams): boolean {
  const { sk, facing } = prm;
  if (!sk || sk.pos.length <= 20) return false;

  const visible = GOSTEK_VISIBLE_SCRATCH;
  visible.clear();
  for (let i = 0; i < GOSTEK_BASE_VISIBLE.length; i++) {
    visible.add(GOSTEK_BASE_VISIBLE[i]);
  }
  const team2 = prm.team === 2 || prm.team === 4;

  const colorMap = GOSTEK_COLOR_MAP;
  colorMap.MAIN = prm.shirtColor;
  colorMap.PANTS = prm.pantsColor;
  colorMap.SKIN = prm.skinColor;
  colorMap.HAIR = prm.hairColor;
  colorMap.CYGAR = prm.hasCigar === 5 ? '#616161' : '#ffffff';

  const alphaMap = GOSTEK_ALPHA_MAP;
  alphaMap.BASE = prm.baseAlpha;
  alphaMap.BLOOD = prm.bloodAlpha;
  alphaMap.NADES = prm.baseAlpha * 0.75;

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

function getInterpolatedJoint(
  p: Player,
  jointIdx: number,
  fallbackX: number,
  fallbackY: number,
  interpAlpha: number
): { x: number; y: number } {
  const cur = p.skeleton?.pos[jointIdx];
  if (!cur) return { x: fallbackX, y: fallbackY };
  const old = p.skeleton?.oldPos?.[jointIdx];
  if (old && interpAlpha < 0.9999) {
    return {
      x: old.x + (cur.x - old.x) * interpAlpha,
      y: old.y + (cur.y - old.y) * interpAlpha,
    };
  }
  return cur;
}

// Exact InterfaceGraphics.pas:2383-2409 ui_playerindicator overhead arrow on local player
function drawPlayerIndicator(
  ctx: CanvasRenderingContext2D,
  me: Player,
  camera: { x: number; y: number; zoom: number },
  width: number,
  height: number,
  ticks: number,
  survival: boolean,
  interpAlpha = 1
): void {
  const arrowUi = getInterfaceSprite(['arrow']);
  if (!arrowUi) return;
  const aw = arrowUi instanceof HTMLImageElement ? arrowUi.naturalWidth : arrowUi.width;
  const ah = arrowUi instanceof HTMLImageElement ? arrowUi.naturalHeight : arrowUi.height;
  if (aw <= 0 || ah <= 0) return;

  const headPos = getInterpolatedJoint(me, 12, me.x, me.y - 26, interpAlpha);
  const uiScale = height / DEFAULT_HEIGHT;
  const sc = computeSpriteScale(aw, ah, 'interface-gfx/arrow', false, false, arrowUi) * uiScale;
  const dw = aw * sc;
  const dh = ah * sc;

  let x = (headPos.x - camera.x) * camera.zoom + width / 2 - dw * 0.5;
  let y = (headPos.y - camera.y) * camera.zoom + height / 2 - dh * 0.5 - 15 * uiScale;

  let alphaByte: number;
  if (me.invulnTimer > 0 && !survival) {
    alphaByte = Math.min(255, me.invulnTimer * 2 + 75);
  } else {
    alphaByte = 100;
    y += 2 * Math.sin(5.1 * (ticks / TICK_RATE)) * uiScale;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alphaByte / 255));
  ctx.drawImage(arrowUi, x, y, dw, dh);
  ctx.restore();
}

// Exact InterfaceGraphics.pas:1894-1955 RenderPlayerName / RenderPlayerNames
function drawPlayerName(
  ctx: CanvasRenderingContext2D,
  p: Player,
  refPos: { x: number; y: number },
  camera: { x: number; y: number; zoom: number },
  actualZoom: number,
  width: number,
  height: number,
  onlyOffscreen: boolean,
  interpAlpha: number
): void {
  const pos = getInterpolatedJoint(p, 7, p.x, p.y - 14, interpAlpha);
  const uiScale = height / DEFAULT_HEIGHT;
  const dyOffset = ((onlyOffscreen ? -10 : 5) + 15) / Math.max(1, actualZoom);
  let sx = (pos.x - camera.x) * camera.zoom + width / 2;
  let sy = (pos.y - camera.y) * camera.zoom + height / 2 + dyOffset * uiScale;

  const isOffscreen = sx < 0 || sx > width || sy < 0 || sy > height;
  if (onlyOffscreen && !isOffscreen) return;

  ctx.save();
  ctx.font = `bold ${Math.max(10, Math.round(10 * uiScale))}px monospace`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const metrics = ctx.measureText(p.name);
  const w = metrics.width;
  const h = Math.max(10, Math.round(11 * uiScale));

  sx = Math.max(0, Math.min(width - w, sx - w / 2));
  sy = Math.max(0, Math.min(height - h, sy - (onlyOffscreen ? 0 : h / 2)));

  const dx = Math.max(Math.abs(refPos.x - pos.x), 1);
  const dy = Math.max(Math.abs(refPos.y - pos.y), 1);
  const alpha = Math.min(255, 50 + Math.round(100000 / (dx + dy / 2))) / 255;

  const color =
    p.carryingFlag !== 0 || p.carryingYellowFlag
      ? '#dcdc33'
      : !p.alive
        ? '#983333'
        : '#99df99';

  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillText(p.name, sx + 1, sy + 1);
  ctx.fillStyle = color;
  ctx.fillText(p.name, sx, sy);
  ctx.restore();
}

function drawPlayerNames(
  ctx: CanvasRenderingContext2D,
  engine: SoldatEngine,
  me: Player | undefined,
  camera: { x: number; y: number; zoom: number },
  width: number,
  height: number,
  interpAlpha = 1
): void {
  const refPos = me ? getInterpolatedJoint(me, 7, me.x, me.y - 14, interpAlpha) : { x: camera.x, y: camera.y };
  const actualZoom = engine.camera.actualZoom ?? 0;
  if (engine.isSpectating()) {
    for (const p of engine.players) {
      if (p.team === 0) continue;
      if (engine.config.realistic && (p.visible ?? 45) === 0) continue;
      drawPlayerName(ctx, p, refPos, camera, actualZoom, width, height, false, interpAlpha);
    }
  } else if (me && me.team !== 0) {
    for (const p of engine.players) {
      if (p.id === me.id || p.team !== me.team) continue;
      drawPlayerName(ctx, p, refPos, camera, actualZoom, width, height, true, interpAlpha);
    }
  }
}

function drawAimLine(
  ctx: CanvasRenderingContext2D,
  me: Player,
  camera: { x: number; y: number; zoom: number },
  width: number,
  height: number,
  mouseX: number,
  mouseY: number,
  touchMode: boolean,
  interpAlpha = 1
): void {
  const pos15 = getInterpolatedJoint(me, 15, me.x, me.y - (me.prone ? 10 : me.crouching ? 20 : 25), interpAlpha);
  const aimX = Math.cos(me.aimAngle);
  const aimY = Math.sin(me.aimAngle);
  // Exact Sprites.pas:4057-4058 bullet spawn origin: Skeleton.Pos[15] - (aim * 4) - (0, 2)
  const muzzleX = pos15.x - aimX * 4;
  const muzzleY = pos15.y - aimY * 4 - 2;
  const ox = (muzzleX - camera.x) * camera.zoom + width / 2;
  const oy = (muzzleY - camera.y) * camera.zoom + height / 2;

  let dx: number;
  let dy: number;
  let fullLen: number;
  if (touchMode) {
    const rayWorldLen = Math.min(340, Math.max(180, (Math.max(width, height) * 0.42) / Math.max(0.25, camera.zoom)));
    fullLen = rayWorldLen * camera.zoom;
    dx = aimX;
    dy = aimY;
  } else {
    const rawDx = mouseX - ox;
    const rawDy = mouseY - oy;
    fullLen = Math.hypot(rawDx, rawDy);
    if (fullLen < 1) return;
    dx = rawDx / fullLen;
    dy = rawDy / fullLen;
  }

  const startOffset = 28 * camera.zoom;
  const endDist = fullLen / 3;
  if (endDist <= startOffset + 4) return;

  const sx = ox + dx * startOffset;
  const sy = oy + dy * startOffset;
  const tx = ox + dx * endDist;
  const ty = oy + dy * endDist;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.5;
  ctx.stroke();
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

  const statusTransparency = 200;
  const cursorAlpha = cursorText
    ? (statusTransparency - 50) / 255
    : sniperLine
      ? Math.floor(statusTransparency / 2) / 255
      : statusTransparency / 255;

  ctx.save();
  ctx.translate(mouseX, mouseY);
  ctx.globalAlpha = Math.max(0, Math.min(1, cursorAlpha));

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
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.47)';
    ctx.fillText(cursorText, 0, 10 * uiScale);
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

