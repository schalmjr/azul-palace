import { getPreferences, subscribeToPreferences } from '../preferences';

const SOUND_ENABLED_KEY = 'azul-palace-sound-enabled';

/**
 * Zero-asset Web Audio API ceramic & Iberian acoustic synthesizer.
 * Produces tactile porcelain clacks, cascading tile sweeps, harmonic wall snaps,
 * terracotta floor thuds, and gentle ambient guitar/harp chords.
 */
class CeramicSoundEngine {
  private ctx: AudioContext | null = null;
  private fxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private enabled = true;
  private musicTimer: number | undefined;

  constructor() {
    try {
      const saved = localStorage.getItem(SOUND_ENABLED_KEY);
      if (saved !== null) this.enabled = saved === 'true';
    } catch {
      // Ignore
    }
    if (typeof document === 'undefined') return;
    subscribeToPreferences(() => {
      this.applyVolumes();
      this.syncMusic();
    });
    const wake = () => {
      if (this.ensureContext()) this.syncMusic();
    };
    document.addEventListener('pointerdown', wake, { passive: true });
    document.addEventListener('keydown', wake, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else if (this.enabled) void this.ctx.resume();
    });
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    try {
      localStorage.setItem(SOUND_ENABLED_KEY, String(next));
    } catch {
      // Ignore
    }
    if (next) {
      this.playTileSelect();
      this.syncMusic();
    } else {
      window.clearInterval(this.musicTimer);
      this.musicTimer = undefined;
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.fxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.fxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.fxGain || !this.musicGain) return;
    const prefs = getPreferences();
    const now = this.ctx.currentTime;
    this.fxGain.gain.setTargetAtTime((prefs.fxVolume / 100) ** 2 * 0.65, now, 0.04);
    this.musicGain.gain.setTargetAtTime((prefs.musicVolume / 100) ** 2 * 0.22, now, 0.08);
  }

  private syncMusic(): void {
    const prefs = getPreferences();
    if (!this.enabled || prefs.musicVolume <= 0) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = undefined;
      return;
    }
    if (this.musicTimer !== undefined) return;
    // Gentle Iberian / Portuguese Fado-inspired arpeggio every 3.4s
    const chords = [
      [220, 261.63, 329.63, 440],     // Am
      [196, 246.94, 293.66, 392],     // G
      [174.61, 220, 261.63, 349.23],  // F
      [164.81, 207.65, 246.94, 329.63], // E
    ];
    let step = 0;
    this.musicTimer = window.setInterval(() => {
      if (document.hidden || !this.enabled || !this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
      const chord = chords[step % chords.length];
      step++;
      const base = this.ctx.currentTime + 0.02;
      chord.forEach((freq, i) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, base + i * 0.22);
        gain.gain.setValueAtTime(0.0001, base + i * 0.22);
        gain.gain.linearRampToValueAtTime(0.18, base + i * 0.22 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, base + i * 0.22 + 1.9);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(base + i * 0.22);
        osc.stop(base + i * 0.22 + 2.0);
      });
    }, 3400);
  }

  /** Crisp ceramic tap when selecting a tile color. */
  public playTileSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Satisfying multi-tile ceramic clack cascade when placing onto a Pattern Line. */
  public playTilePlace(count = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fxGain) return;
    const n = Math.min(Math.max(1, count), 5);
    const now = ctx.currentTime;
    for (let i = 0; i < n; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const pitch = 520 + i * 75;
      osc.frequency.setValueAtTime(pitch * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.06);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.35, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.fxGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  /** Low terracotta thud when tiles overflow onto the Floor Line. */
  public playFloorDrop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Rising crystalline chime on wall tiling / scoring (higher pitch for bigger combos!). */
  public playWallScore(points = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fxGain) return;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const notes = Math.min(Math.max(1, points), 5);
    for (let i = 0; i < notes; i++) {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(scale[Math.min(i + Math.floor(points / 2), scale.length - 1)], t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.fxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  /** Celebratory Iberian fanfare when finishing a match. */
  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.fxGain) return;
    const now = ctx.currentTime;
    const arpeggio = [392, 493.88, 587.33, 783.99, 987.77];
    arpeggio.forEach((freq, i) => {
      const t = now + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.3, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.fxGain!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}

export const soundFx = new CeramicSoundEngine();
