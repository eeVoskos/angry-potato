import {
  musicPath,
  musicPlaybackRate,
  sameScore,
  fighterCue,
  sfxPath,
  CORE_SFX,
  type MusicTrackId,
  type SfxId,
} from '../data/audioManifest';
import type { SaveData, VeggieKind } from '../types';

const VOCAL_MIX = {
  mob:    { gain: .58, priority: 1, rest: 1.6 },
  potato: { gain: .80, priority: 2, rest: 1 },
  boss:   { gain: 1,   priority: 3, rest: 1 },
};

function fetchMusicMix(id: MusicTrackId) {
  const request = new AbortController();
  const blob = fetch(musicPath(id), { signal: request.signal, cache: 'no-cache' })
    .then(response => response.ok ? response.blob() : null)
    .catch(() => null);
  return { id, request, blob };
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private sfxBuffers = new Map<SfxId, AudioBuffer>();
  private lastFighterCue = new Map<SfxId, number>();
  private vocal: { source: AudioBufferSourceNode; gain: GainNode; priority: number } | null = null;
  private nextVocal = new Map<string, number>();
  private loadingPromises = new Map<string, Promise<AudioBuffer | null>>();

  private currentMusicEl: HTMLAudioElement | null = null;
  private currentMusicId: MusicTrackId | null = null;
  private mixFrom: HTMLAudioElement | null = null;
  private mixRequest: AbortController | null = null;
  private preparedMix: ReturnType<typeof fetchMusicMix> | null = null;
  private musicPaused = false;
  private fadingOut = new Set<HTMLAudioElement>();
  private unlocked = false;

  private volumes: SaveData['volumes'] = {
    master: 0.85,
    music: 0.55,
    sfx: 0.9,
  };

  setVolumes(volumes: SaveData['volumes']): void {
    this.volumes = { ...volumes };
    this.applyVolumes();
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyVolumes();
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.preloadCoreSfx();
    }
    this.resumeCurrentTrack();
  }

  private resumeCurrentTrack(): void {
    const audio = this.currentMusicEl;
    if (this.musicPaused || !this.unlocked || !audio || !audio.paused || audio.ended) return;
    if (this.mixFrom) {
      const from = this.mixFrom;
      if (from.paused) void from.play().catch(() => {});
      if (audio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
      // Both arrangements have the same bar count, tempo and loop boundary.
      // Keep the current phrase playing until the incoming mix actually starts.
      audio.currentTime = from.currentTime % audio.duration;
      audio.playbackRate = from.playbackRate;
      audio.volume = 0;
      void audio.play().then(() => {
        if (this.currentMusicEl !== audio || this.musicPaused || this.mixFrom !== from) return;
        this.retireMix();
        this.fadeIn(audio);
      }).catch(() => {}); // A fresh gesture or resume can retry the hand-off.
      return;
    }
    audio.playbackRate = audio.defaultPlaybackRate;
    audio.volume = this.getEffectiveMusicVolume();
    void audio.play().catch(() => {}); // Retry on the next permitted gesture.
  }

  pauseMusic(): void {
    this.musicPaused = true;
    this.fadeVocal();
    this.currentMusicEl?.pause();
    this.mixFrom?.pause();
    for (const outgoing of this.fadingOut) outgoing.pause();
  }

  resumeMusic(): void {
    if (!this.musicPaused) return;
    this.musicPaused = false;
    this.resumeCurrentTrack();
  }

  private getEffectiveMusicVolume(): number {
    const base = this.volumes.master * this.volumes.music * 0.72;
    return Math.max(0, Math.min(1, base));
  }

  private applyVolumes(): void {
    if (this.masterGain) this.masterGain.gain.value = this.volumes.master;
    if (this.musicGain) this.musicGain.gain.value = this.volumes.music;
    if (this.sfxGain) this.sfxGain.gain.value = this.volumes.sfx * 0.85;
    if (this.currentMusicEl && !this.mixFrom) {
      this.currentMusicEl.volume = this.getEffectiveMusicVolume();
    }
    if (this.mixFrom) this.mixFrom.volume = this.getEffectiveMusicVolume();
  }

  private preloadCoreSfx(): void {
    for (const id of CORE_SFX) this.preloadSfx(id);
  }

  preloadFighter(kind: VeggieKind, boss: boolean): void {
    this.preloadSfx(fighterCue(kind, 'strike'));
    this.preloadSfx(fighterCue(kind, 'out'));
    if (boss) {
      this.preloadSfx(fighterCue(kind, 'boss'));
      this.preloadSfx(`vocals/boss-${kind}-call`);
      this.preloadSfx(`vocals/boss-${kind}-effort`);
    } else {
      this.preloadSfx(`vocals/mob-${kind}-hurt`);
    }
  }

  private preloadSfx(id: SfxId): void {
    if (!this.ctx || this.sfxBuffers.has(id)) return;
    void this.loadBuffer(sfxPath(id)).then(buf => { if (buf) this.sfxBuffers.set(id, buf); });
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const existing = this.loadingPromises.get(url);
    if (existing) return existing;

    const p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.loadingPromises.delete(url);
          return null;
        }
        const arr = await res.arrayBuffer();
        if (!this.ctx) {
          this.loadingPromises.delete(url);
          return null;
        }
        return await this.ctx.decodeAudioData(arr);
      } catch {
        this.loadingPromises.delete(url);
        return null;
      }
    })();

    this.loadingPromises.set(url, p);
    return p;
  }

  prepareMix(id: MusicTrackId): void {
    if (this.preparedMix?.id === id) return;
    this.preparedMix?.request.abort();
    const mix = fetchMusicMix(id);
    this.preparedMix = mix;
    void mix.blob.then(blob => {
      // Retry at the actual transition if the background load failed.
      if (!blob && this.preparedMix === mix) this.preparedMix = null;
    });
  }

  playMusic(id: MusicTrackId, loop = true): void {
    // An explicit track request starts a new scene (including Restart or Title).
    this.musicPaused = false;
    if (this.currentMusicId === id && this.currentMusicEl && (this.mixFrom || !this.currentMusicEl.paused)) {
      this.currentMusicEl.loop = loop;
      if (this.mixFrom) this.resumeCurrentTrack();
      return;
    }

    const oldId = this.currentMusicId;
    const oldEl = this.currentMusicEl;
    this.retireMix();
    if (oldEl && !oldEl.paused && sameScore(oldId, id)) this.mixFrom = oldEl;
    else if (oldEl) this.fadeOutAndStop(oldEl);

    const prepared = this.preparedMix;
    this.preparedMix = null;
    if (prepared && (!this.mixFrom || prepared.id !== id)) prepared.request.abort();
    const audio = this.mixFrom ? new Audio() : new Audio(musicPath(id));
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = musicPlaybackRate(id);
    audio.playbackRate = audio.defaultPlaybackRate;
    audio.loop = loop;
    audio.preload = 'auto';
    audio.volume = 0;
    this.currentMusicEl = audio;
    this.currentMusicId = id;

    if (this.mixFrom) {
      const mix = prepared?.id === id ? prepared : fetchMusicMix(id);
      this.mixRequest = mix.request;
      audio.addEventListener('canplay', () => {
        if (this.currentMusicEl === audio && this.mixFrom) this.resumeCurrentTrack();
      });
      const keepPlayingOriginal = () => {
        if (this.currentMusicEl !== audio || !this.mixFrom) return;
        this.currentMusicEl = this.mixFrom;
        this.currentMusicId = oldId;
        this.mixFrom = null;
        this.mixRequest = null;
        this.releaseSource(audio);
      };
      audio.addEventListener('error', keepPlayingOriginal, { once: true });
      // A plain static host may not support HTTP byte ranges for an MP3.
      // A local blob is seekable even there; the outgoing cue covers the load.
      void mix.blob.then(blob => {
        if (!blob) { keepPlayingOriginal(); return; }
        if (this.currentMusicEl === audio && this.mixFrom) audio.src = URL.createObjectURL(blob);
      }).catch(keepPlayingOriginal);
      return;
    }
    if (!this.unlocked) return;

    audio
      .play()
      .then(() => {
        this.fadeIn(audio);
      })
      .catch(() => {
        // Will resume on next user interaction
      });
  }

  stopMusic(): void {
    this.preparedMix?.request.abort();
    this.preparedMix = null;
    this.retireMix();
    this.musicPaused = false;
    this.currentMusicId = null;
    if (this.currentMusicEl) {
      this.fadeOutAndStop(this.currentMusicEl);
      this.currentMusicEl = null;
    }
  }

  private retireMix(): void {
    this.mixRequest?.abort();
    this.mixRequest = null;
    if (!this.mixFrom) return;
    this.fadeOutAndStop(this.mixFrom);
    this.mixFrom = null;
  }

  private releaseSource(el: HTMLAudioElement): void {
    const url = el.src;
    el.pause();
    el.removeAttribute('src');
    el.load();
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }

  private fadeIn(el: HTMLAudioElement): void {
    const start = performance.now();
    const duration = 450;
    const initialRate = el.playbackRate;
    const step = (now: number) => {
      if (this.currentMusicEl !== el || this.musicPaused || el.paused) return;
      const t = Math.min(1, (now - start) / duration);
      el.volume = this.getEffectiveMusicVolume() * t;
      if (initialRate !== el.defaultPlaybackRate) {
        // Exchange mixes at the same beat and speed; pick up the new tempo
        // as the outgoing instruments fall away.
        el.playbackRate = initialRate + (el.defaultPlaybackRate - initialRate) * t * t;
      }
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private fadeOutAndStop(el: HTMLAudioElement): void {
    this.fadingOut.add(el);
    const startVol = el.volume;
    const start = performance.now();
    const duration = 300;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      el.volume = Math.max(0, startVol * (1 - t));
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        this.releaseSource(el);
        this.fadingOut.delete(el);
      }
    };
    requestAnimationFrame(step);
  }

  playSfx(id: SfxId, opts?: { pitchJitter?: number; gain?: number }): void {
    if (!this.ctx || !this.sfxGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    const buf = this.sfxBuffers.get(id);
    const fighter = id.startsWith('fighters/');
    const vocal = id.startsWith('vocals/');
    const jitter = opts?.pitchJitter ?? (fighter || vocal ? .025 : .08);
    let gainAmount = opts?.gain ?? 1;

    if (buf) {
      if (fighter) {
        // A single blast can drop a whole pack on the same frame. Layering
        // copies of the same recording makes one loud, phasey metallic sound.
        const now = this.ctx.currentTime;
        if (now - (this.lastFighterCue.get(id) ?? -Infinity) < .065) return;
        this.lastFighterCue.set(id, now);
      }
      let priority = 0;
      if (vocal) {
        const role = id.startsWith('vocals/boss-') ? 'boss' : id.startsWith('vocals/mob-') ? 'mob' : 'potato';
        const mix = VOCAL_MIX[role];
        priority = mix.priority;
        if (id === 'vocals/potato-hurt') priority = 3;
        if (id.endsWith('-call') || id === 'vocals/potato-ko') priority = 4;
        // One crowd reaction, even if a swing catches several species. Potato's
        // hurt reaction can interrupt his effort without waiting for its cooldown.
        const key = role === 'mob' ? 'crowd' : id;
        const now = this.ctx.currentTime;
        if (now < (this.nextVocal.get(key) ?? 0) || (this.vocal && this.vocal.priority >= priority)) return;
        this.fadeVocal();
        this.nextVocal.set(key, now + buf.duration + mix.rest);
        gainAmount *= mix.gain;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
      const g = this.ctx.createGain();
      g.gain.value = gainAmount;
      src.connect(g);
      g.connect(this.sfxGain);
      if (vocal) {
        this.vocal = { source: src, gain: g, priority };
        src.onended = () => {
          if (this.vocal?.source === src) this.vocal = null;
          src.disconnect();
          g.disconnect();
        };
      }
      src.start();
    } else {
      this.preloadSfx(id);
      // A descending synth note reads as a spring, not a physical impact.
      if (!fighter && !vocal && !id.startsWith('hit_') && !id.startsWith('swing_') && id !== 'player_hurt') {
        this.playSynthFallback(id, gainAmount);
      }
    }
  }

  private fadeVocal(): void {
    if (!this.vocal || !this.ctx) return;
    const { source, gain } = this.vocal;
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + .025);
    source.stop(now + .025);
    this.vocal = null;
  }

  resetVocals(): void {
    this.fadeVocal();
    this.nextVocal.clear();
  }

  private playSynthFallback(id: SfxId, gainScale: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.sfxGain);

    const vol = 0.22 * gainScale;
    switch (id) {
      case 'ui_move':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(660, t + 0.06);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        osc.start(t);
        osc.stop(t + 0.08);
        break;
      case 'ui_select':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523, t);
        osc.frequency.setValueAtTime(784, t + 0.06);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.start(t);
        osc.stop(t + 0.17);
        break;
      case 'ui_back':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, t);
        osc.frequency.exponentialRampToValueAtTime(260, t + 0.1);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.start(t);
        osc.stop(t + 0.13);
        break;
      case 'jump':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(580, t + 0.14);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.start(t);
        osc.stop(t + 0.17);
        break;
      case 'potato_explosion':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, t);
        osc.frequency.exponentialRampToValueAtTime(32, t + 0.65);
        gain.gain.setValueAtTime(vol * 1.8, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
        osc.start(t);
        osc.stop(t + 0.72);
        break;
      default:
        osc.type = 'square';
        osc.frequency.setValueAtTime(260, t);
        osc.frequency.exponentialRampToValueAtTime(90, t + 0.1);
        gain.gain.setValueAtTime(vol * 0.8, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.start(t);
        osc.stop(t + 0.13);
        break;
    }
  }
}
