import type { WeaponId } from './types';

/**
 * Pure file-driven audio player for OpenSoldat .wav / .ogg / .mp3 sound files.
 * Zero synthesized/oscillator placeholder audio: if a sound file has not been
 * uploaded by the user, playback stays silent.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 1;
  private masterGain: GainNode | null = null;
  private lastJetTick = 0;
  private grenadeEffectTimer = 0;
  private distantBattle = false;

  private rawSoundBytes = new Map<string, ArrayBuffer>();
  private decodedSounds = new Map<string, AudioBuffer>();
  private decodingPromises = new Map<string, Promise<void>>();
  private failedDecodeKeys = new Set<string>();

  public setGrenadeEffectTimer(timer: number): void {
    this.grenadeEffectTimer = Math.max(0, timer);
  }

  public getGrenadeEffectTimer(): number {
    return this.grenadeEffectTimer;
  }

  /**
   * Exact client/Sound.pas:465-469 attenuation dampening when ear-ringing is active.
   * Input attenuation = clamp(1 - Dist, 0, 1); SFX_HUM bypasses dampening.
   */
  public applyGrenadeEffect(attenuation: number, isHum = false): number {
    const att = Math.min(1, Math.max(0, attenuation));
    if (att <= 0) return 0;
    if (this.grenadeEffectTimer <= 0 || isHum) return att;
    let distRatio = 1 - att;
    distRatio = distRatio + (1 - distRatio) * Math.sqrt(this.grenadeEffectTimer / 280);
    if (distRatio > 1) return 0;
    return Math.max(0, 1 - distRatio);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.45 * this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  public setVolume(vol01: number): void {
    this.volume = Math.min(1, Math.max(0, vol01));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.45 * this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  public setDistantBattle(enabled: boolean): void {
    this.distantBattle = enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.45 * this.volume : 0;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        this.masterGain = null;
        return null;
      }
    }
    return this.ctx;
  }

  public registerCustomSound(stem: string, data: ArrayBuffer): void {
    const key = stem.replace(/\\/g, '/').toLowerCase();
    this.rawSoundBytes.set(key, data.slice(0));
    this.decodedSounds.delete(key);
    this.decodingPromises.delete(key);
    this.failedDecodeKeys.delete(key);
    if (this.ctx) {
      void this.decodeKey(key);
    }
  }

  public clearCustomSounds(): void {
    this.rawSoundBytes.clear();
    this.decodedSounds.clear();
    this.decodingPromises.clear();
    this.failedDecodeKeys.clear();
  }

  private decodeKey(key: string): Promise<void> {
    if (!this.ctx || this.decodedSounds.has(key) || this.failedDecodeKeys.has(key)) {
      return Promise.resolve();
    }
    const existing = this.decodingPromises.get(key);
    if (existing) return existing;
    const raw = this.rawSoundBytes.get(key);
    if (!raw) return Promise.resolve();

    const task = (async () => {
      try {
        const buf = await this.ctx!.decodeAudioData(raw.slice(0));
        if (this.rawSoundBytes.get(key) === raw) {
          this.decodedSounds.set(key, buf);
        }
      } catch {
        if (this.rawSoundBytes.get(key) === raw) {
          this.failedDecodeKeys.add(key);
        }
        console.warn(`[Sound] Unable to load file sfx/${key}`);
      } finally {
        if (this.rawSoundBytes.get(key) === raw) {
          this.decodingPromises.delete(key);
        }
      }
    })();

    this.decodingPromises.set(key, task);
    return task;
  }

  public async decodeAll(
    onProgress?: (done: number, total: number, key: string) => void
  ): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const keys = Array.from(this.rawSoundBytes.keys()).filter(
      (k) => !this.decodedSounds.has(k) && !this.failedDecodeKeys.has(k)
    );
    const total = keys.length;
    if (total === 0) return;

    let done = 0;
    const batchSize = 6;
    for (let i = 0; i < total; i += batchSize) {
      const batch = keys.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (key) => {
          await this.decodeKey(key);
          done++;
          onProgress?.(done, total, key);
        })
      );
    }
  }

  private playCustom(candidates: string[], volume: number, rate = 1, isHum = false): boolean {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return false;
    }
    const effectiveVol = this.applyGrenadeEffect(Math.min(1, Math.max(0, volume)), isHum);
    if (effectiveVol <= 0) return false;
    for (const c of candidates) {
      const key = c.toLowerCase();
      const buf = this.decodedSounds.get(key);
      if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        if (rate !== 1) src.playbackRate.value = rate;
        const gain = this.ctx.createGain();
        gain.gain.value = Math.min(1.4, Math.max(0, effectiveVol));
        src.connect(gain);
        gain.connect(this.masterGain);
        src.start();
        return true;
      }
      if (this.rawSoundBytes.has(key) && !this.decodingPromises.has(key)) {
        void this.decodeKey(key);
      }
    }
    return false;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const key of this.rawSoundBytes.keys()) {
      if (!this.decodedSounds.has(key) && !this.decodingPromises.has(key)) {
        void this.decodeKey(key);
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private getWeaponSoundKeys(weaponId: WeaponId): string[] {
    switch (weaponId) {
      case 'eagle': return ['deserteagle-fire'];
      case 'colt': return ['colt1911-fire'];
      case 'mp5': return ['mp5-fire'];
      case 'ak74': return ['ak74-fire'];
      case 'steyr': return ['steyraug-fire'];
      case 'spas12': return ['spas12-fire'];
      case 'ruger': return ['ruger77-fire'];
      case 'barrett': return ['barretm82-fire'];
      case 'm249': return ['m249-fire'];
      case 'minigun': return ['minigun-fire'];
      case 'm79': return ['m79-fire'];
      case 'law': return ['law'];
      case 'bow':
      case 'bow2': return ['bow-fire'];
      case 'flamer': return ['flamer'];
      case 'knife': return ['slash'];
      case 'chainsaw': return ['chainsaw-r'];
      case 'm2': return ['m2fire'];
      default: return [];
    }
  }

  public playShoot(weaponId: WeaponId, attenuation = 1): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation);
    this.playCustom(this.getWeaponSoundKeys(weaponId), vol * 0.92);
  }

  public playChainsawIdle(empty: boolean, attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom([empty ? 'chainsaw-o' : 'chainsaw-m'], Math.min(1, attenuation) * 0.65);
  }

  public playExplosion(attenuation = 1, kind: 'fragnade' | 'm79' | 'cluster' | 'clustergrenade' | 'm2' = 'fragnade'): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation);
    const keys =
      kind === 'm79'
        ? ['m79-explosion']
        : kind === 'cluster'
          ? ['cluster-explosion']
          : kind === 'clustergrenade'
            ? ['clustergrenade']
            : kind === 'm2'
              ? ['m2explode']
              : ['grenade-explosion'];
    this.playCustom(keys, vol);
  }

  public playHit(vest = false, attenuation = 1, isDead = false): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation);
    if (isDead) {
      this.playCustom(['dead-hit'], vol);
    } else if (vest) {
      this.playCustom(['vesthit'], vol);
    } else {
      const picks = ['hit-arg', 'hit-arg2', 'hit-arg3'];
      const pick = picks[Math.floor(Math.random() * picks.length)];
      this.playCustom([pick], vol * 0.9);
    }
  }

  public playDeath(
    mode: 'normal' | 'headchop' | 'brutal',
    opts?: {
      weaponId?: WeaponId;
      zone?: 'head' | 'chest' | 'legs';
      isMyKill?: boolean;
      isBerserkerKill?: boolean;
      attenuation?: number;
    }
  ): void {
    const att = Math.min(1, Math.max(0, opts?.attenuation ?? 1));
    if (att > 0) {
      if (mode === 'normal') {
        const picks = ['death', 'death2', 'death3'];
        this.playCustom([picks[Math.floor(Math.random() * picks.length)]], att * 0.8);
      } else if (mode === 'headchop') {
        if (
          opts?.zone === 'head' &&
          opts.weaponId === 'barrett'
        ) {
          this.playCustom(['bryzg'], att * 0.85);
        }
        this.playCustom(['headchop'], att * 0.85);
      } else if (mode === 'brutal') {
        this.playCustom(['bryzg'], att * 0.85);
      }
      if (opts?.isBerserkerKill) {
        this.playCustom(['killberserk'], att * 0.85);
      }
    }
    if (
      mode === 'headchop' &&
      opts?.zone === 'head' &&
      (opts.weaponId === 'barrett' || opts.weaponId === 'ruger') &&
      opts.isMyKill
    ) {
      this.playCustom(['boomheadshot'], 0.7);
    }
  }

  public playPlayerDeath(): void {
    this.playCustom(['playerdeath'], 0.7);
  }

  public playReload(weaponId?: WeaponId, attenuation = 1): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation) * 0.55;
    const byWeapon: Partial<Record<WeaponId, string>> = {
      eagle: 'deserteagle-reload',
      colt: 'colt1911-reload',
      mp5: 'mp5-reload',
      ak74: 'ak74-reload',
      steyr: 'steyraug-reload',
      spas12: 'spas12-reload',
      ruger: 'ruger77-reload',
      barrett: 'barretm82-reload',
      m249: 'm249-reload',
      minigun: 'minigun-reload',
      m79: 'm79-reload',
    };
    const candidates = weaponId && byWeapon[weaponId]
      ? [byWeapon[weaponId]!]
      : [
          'ak74-reload',
          'mp5-reload',
          'deserteagle-reload',
          'colt1911-reload',
          'steyraug-reload',
          'spas12-reload',
          'ruger77-reload',
          'barretm82-reload',
          'm249-reload',
          'minigun-reload',
          'm79-reload',
        ];
    this.playCustom(candidates, vol);
  }

  public playBounce(attenuation = 0.6): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation);
    this.playCustom(['bounce'], vol * 0.8);
  }

  public playGrenadeBounce(attenuation = 0.6): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation);
    this.playCustom(['grenade-bounce'], vol * 0.8);
  }

  public playFall(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['fall'], Math.min(1, attenuation) * 0.55);
  }

  public playFallHard(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['fall-hard'], Math.min(1, attenuation) * 0.65);
  }

  public playExplosionErg(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['explosion-erg'], Math.min(1, attenuation) * 0.75);
  }

  public playBulletBy(whizz = false, attenuation = 1): void {
    if (attenuation <= 0) return;
    if (whizz) {
      const picks = ['bulletby2', 'bulletby3', 'bulletby4', 'bulletby5'];
      this.playCustom([picks[Math.floor(Math.random() * picks.length)]], Math.min(1, attenuation) * 0.55);
    } else {
      this.playCustom(['bulletby'], Math.min(1, attenuation) * 0.5);
    }
  }

  public playJump(): void {
    this.playCustom(['jump'], 0.45);
  }

  public playRoll(): void {
    this.playCustom(['roll'], 0.45);
  }

  public playJet(): void {
    const now = performance.now();
    if (now - this.lastJetTick < 55) return;
    this.lastJetTick = now;
    this.playCustom(['rocketz'], 0.35);
  }

  public playPickup(
    kind?: 'medkit' | 'grenades' | 'clusters' | 'vest' | 'bow' | 'flamegod' | 'predator' | 'berserker' | 'weapon',
    attenuation = 1
  ): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation) * 0.6;
    const map: Record<string, string[]> = {
      medkit: ['takemedikit'],
      grenades: ['pickupgun'],
      clusters: ['pickupgun'],
      vest: ['vesttake'],
      bow: ['takebow'],
      flamegod: ['godflame'],
      predator: ['predator'],
      berserker: ['berserker'],
      weapon: ['takegun'],
    };
    this.playCustom(
      (kind && map[kind]) || ['pickupgun', 'takegun', 'takemedikit', 'vesttake', 'takebow'],
      vol
    );
  }

  public playFlagEvent(capture: boolean, isInf = false): void {
    if (capture) {
      this.playCustom(isInf ? ['infiltmus'] : ['ctf'], 0.72);
    } else {
      this.playCustom(['capture'], 0.6);
    }
  }

  public playWeaponSwitch(weaponId?: WeaponId, attenuation = 1): void {
    if (attenuation <= 0) return;
    const key =
      weaponId === 'colt'
        ? 'changespin'
        : weaponId === 'knife'
          ? 'knife'
          : weaponId === 'chainsaw'
            ? 'chainsaw-d'
            : 'changeweapon';
    this.playCustom([key], Math.min(1, attenuation) * 0.45);
  }

  public playThrowGun(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['throwgun'], Math.min(1, attenuation) * 0.5);
  }

  public playM2Use(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['m2use'], Math.min(1, attenuation) * 0.6);
  }

  public playM2Overheat(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['m2overheat'], Math.min(1, attenuation) * 0.6);
  }

  public playGrenadePullout(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['grenade-pullout'], Math.min(1, attenuation) * 0.55);
  }

  public playGrenadeThrow(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['grenade-throw'], Math.min(1, attenuation) * 0.55);
  }

  public playStepForFrame(mapSteps: number, weather: string, attenuation = 0.2): void {
    const keys = mapSteps === 1 ? ['step5', 'step6', 'step7', 'step8'] : ['step', 'step2', 'step3', 'step4'];
    const pick = keys[Math.floor(Math.random() * keys.length)];
    this.playCustom([pick], attenuation * 0.85);
    if (weather === 'rain') {
      this.playCustom(['water-step'], attenuation * 0.75);
    }
  }

  public playCrouchMove(attenuation = 0.2): void {
    if (Math.floor(Math.random() * 2) === 0) {
      this.playCustom(['crouch-move'], attenuation * 0.7);
    } else if (Math.floor(Math.random() * 2) === 0) {
      this.playCustom(['crouch-movel'], attenuation * 0.7);
    }
  }

  public playProneMove(attenuation = 0.2): void {
    this.playCustom(['prone-move'], attenuation * 0.7);
  }

  public playGoProne(): void {
    this.playCustom(['goprone'], 0.45);
  }

  public playStandUp(): void {
    this.playCustom(['standup'], 0.45);
  }

  public playCrouch(): void {
    this.playCustom(['crouch'], 0.4);
  }

  public playStop(): void {
    this.playCustom(['stop'], 0.35);
  }

  public playSpawn(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['spawn'], Math.min(1, attenuation) * 0.65);
  }

  public playRoar(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['roar'], Math.min(1, attenuation) * 0.7);
  }

  public playBurn(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['burn'], Math.min(1, attenuation) * 0.7);
  }

  public playHeadchop(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['headchop'], Math.min(1, attenuation) * 0.7);
  }

  public playInfiltPoint(): void {
    this.playCustom(['infilt-point'], 0.7);
  }

  public playMenuClick(): void {
    this.playCustom(['menuclick'], 0.5);
  }

  public playSpecialPoly(kind: 'arg' | 'lava' | 'regenerate', attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom([kind], Math.min(1, attenuation) * 0.6);
  }

  public playWindUp(weaponId: WeaponId, attenuation = 1): void {
    if (attenuation <= 0) return;
    const key = weaponId === 'minigun' ? 'minigun-start' : weaponId === 'law' || weaponId === 'barrett' ? 'law-start' : '';
    if (key) this.playCustom([key], Math.min(1, attenuation) * 0.65);
  }

  public playWindDown(weaponId: WeaponId, attenuation = 1): void {
    if (attenuation <= 0) return;
    const key = weaponId === 'minigun' ? 'minigun-end' : weaponId === 'law' ? 'law-end' : '';
    if (key) this.playCustom([key], Math.min(1, attenuation) * 0.65);
  }

  public playRicochet(attenuation = 1): void {
    if (attenuation <= 0) return;
    const picks = ['ric', 'ric2', 'ric3', 'ric4'];
    this.playCustom([picks[Math.floor(Math.random() * picks.length)]], Math.min(1, attenuation) * 0.55);
  }

  public playRicochetSpark(attenuation = 1): void {
    if (attenuation <= 0) return;
    const picks = ['ric5', 'ric6', 'ric7'];
    this.playCustom([picks[Math.floor(Math.random() * picks.length)]], Math.min(1, attenuation) * 0.55);
  }

  public playColliderHit(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['colliderhit'], Math.min(1, attenuation) * 0.6);
  }

  public playWeaponHit(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['weaponhit'], Math.min(1, attenuation) * 0.5);
  }

  public playKitFall(attenuation = 1): void {
    if (attenuation <= 0) return;
    const picks = ['kit-fall', 'kit-fall2'];
    this.playCustom([picks[Math.floor(Math.random() * picks.length)]], Math.min(1, attenuation) * 0.5);
  }

  public playOnFire(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['onfire'], Math.min(1, attenuation) * 0.5);
  }

  public playFireCrack(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['firecrack'], Math.min(1, attenuation) * 0.45);
  }

  public playFlagDrop(attenuation = 1): void {
    if (attenuation <= 0) return;
    const picks = ['flag', 'flag2'];
    this.playCustom([picks[Math.floor(Math.random() * picks.length)]], Math.min(1, attenuation) * 0.55);
  }

  public playBodyFall(crack = false, attenuation = 1): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation) * 0.55;
    this.playCustom(['bodyfall'], vol);
    if (crack) {
      this.playCustom(['bonecrack'], vol);
    }
  }

  public playShell(isShotgun = false, attenuation = 1): void {
    if (attenuation <= 0) return;
    const vol = Math.min(1, attenuation) * 0.35;
    if (isShotgun) {
      this.playCustom(['gaugeshell'], vol);
    } else {
      const picks = ['shell', 'shell2'];
      this.playCustom([picks[Math.floor(Math.random() * picks.length)]], vol);
    }
  }

  public playClipFall(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['clipfall'], Math.min(1, attenuation) * 0.4);
  }

  public playTs(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['ts'], Math.min(1, attenuation) * 0.35);
  }

  public playDistGun(distRatio: number): void {
    if (!this.distantBattle || distRatio <= 0.5) return;
    const att = distRatio > 1 ? distRatio - 1 : 1 - 2 * distRatio;
    if (att > 1) return;
    const vol = Math.min(1, 1 - Math.max(0, att));
    if (vol <= 0) return;
    const pick = `dist-gun${1 + Math.floor(Math.random() * 4)}`;
    this.playCustom([pick], vol * 0.55);
  }

  public playDistExplosion(kind: 'fragnade' | 'm79' | 'cluster' | 'clustergrenade' | 'm2', distRatio: number): void {
    if (!this.distantBattle || distRatio <= 0.5 || kind === 'm2') return;
    const att = distRatio > 1 ? distRatio - 1 : 1 - 2 * distRatio;
    if (att > 1) return;
    const vol = Math.min(1, 1 - Math.max(0, att));
    if (vol <= 0) return;
    this.playCustom([kind === 'm79' ? 'dist-m79' : 'dist-grenade'], vol * 0.7);
  }

  public playHum(): void {
    this.playCustom(['hum'], 0.85, 1, true);
  }

  public playMatch(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['match'], Math.min(1, attenuation) * 0.55);
  }

  public playSmoke(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['smoke'], Math.min(1, attenuation) * 0.5);
  }

  public playSpit(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['spit'], Math.min(1, attenuation) * 0.5);
  }

  public playStuff(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['stuff'], Math.min(1, attenuation) * 0.5);
  }

  public playMercy(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['mercy'], Math.min(1, attenuation) * 0.7);
  }

  public playPiss(attenuation = 1): void {
    if (attenuation <= 0) return;
    this.playCustom(['piss'], Math.min(1, attenuation) * 0.6);
  }

  public playRespawnMusic(): void {
    this.playCustom(['wermusic'], 0.7);
  }

  public playScope(): void {
    this.playCustom(['scope'], 0.6);
  }

  public playScopeRun(): void {
    this.playCustom(['scoperun'], 0.5);
  }

  public playScopeBack(): void {
    this.playCustom(['scopeback'], 0.6);
  }

  public playSignal(): void {
    this.playCustom(['signal'], 0.7);
  }
}

export const sound = new SoundEngine();
