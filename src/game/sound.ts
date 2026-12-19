import { WeaponId } from './types';

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public getAudioStreamTrack(): MediaStreamTrack | null {
    const ctx = this.ensureContext(true);
    if (!ctx || typeof ctx.createMediaStreamDestination !== 'function') return null;
    if (!this.recordDest) {
      try {
        this.recordDest = ctx.createMediaStreamDestination();
      } catch {
        return null;
      }
    }
    return this.recordDest.stream.getAudioTracks()[0] ?? null;
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if (this.muted && !allowWhenMuted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);

    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    if (this.recordDest) {
      gain.connect(this.recordDest);
    }
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  private playNoise(duration: number, filterFreq: number, volume: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(120, t0 + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    if (this.recordDest) {
      gain.connect(this.recordDest);
    }
    src.start(t0);
    src.stop(t0 + duration + 0.01);
  }

  public playShoot(weapon: WeaponId): void {
    switch (weapon) {
      case 'R':
        this.playTone(540, 140, 0.08, 'square', 0.08);
        this.playNoise(0.05, 1800, 0.06);
        break;
      case 'S':
        this.playTone(320, 70, 0.14, 'sawtooth', 0.11);
        this.playNoise(0.11, 1400, 0.11);
        break;
      case 'M':
        this.playTone(680, 190, 0.055, 'square', 0.065);
        this.playNoise(0.04, 2400, 0.05);
        break;
      case 'L':
        this.playTone(1250, 280, 0.18, 'sawtooth', 0.09);
        this.playTone(900, 180, 0.15, 'triangle', 0.07);
        break;
    }
  }

  public playDroneShoot(): void {
    this.playTone(1120, 420, 0.06, 'sine', 0.045);
    this.playTone(840, 320, 0.05, 'triangle', 0.03);
  }

  public playDogShoot(): void {
    this.playTone(420, 130, 0.065, 'square', 0.048);
    this.playNoise(0.035, 1600, 0.035);
  }

  public playDash(): void {
    this.playNoise(0.14, 900, 0.08);
    this.playTone(260, 120, 0.12, 'triangle', 0.06);
  }

  public playGrenadeThrow(): void {
    this.playTone(240, 520, 0.11, 'sine', 0.07);
  }

  public playExplosion(big = false): void {
    this.playNoise(big ? 0.55 : 0.3, big ? 950 : 1200, big ? 0.22 : 0.15);
    this.playTone(big ? 140 : 180, 32, big ? 0.45 : 0.25, 'sawtooth', big ? 0.18 : 0.12);
  }

  public playHit(crit = false): void {
    if (crit) {
      this.playTone(980, 1480, 0.09, 'square', 0.08);
    } else {
      this.playTone(220, 110, 0.045, 'triangle', 0.06);
    }
  }

  public playPlayerHurt(): void {
    this.playTone(190, 65, 0.18, 'sawtooth', 0.14);
    this.playNoise(0.12, 800, 0.1);
  }

  public playPickup(): void {
    this.playTone(587, 880, 0.09, 'square', 0.07);
    this.playTone(880, 1174, 0.1, 'square', 0.07, 0.06);
  }

  public playHeal(): void {
    this.playTone(440, 554, 0.1, 'triangle', 0.09);
    this.playTone(554, 659, 0.1, 'triangle', 0.09, 0.08);
    this.playTone(659, 880, 0.16, 'triangle', 0.1, 0.16);
  }

  public playLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.14, 'square', 0.085, idx * 0.09);
    });
  }

  public playQuestComplete(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.16, 'triangle', 0.1, idx * 0.085);
    });
  }

  public playBossWarning(): void {
    for (let i = 0; i < 3; i++) {
      this.playTone(220, 440, 0.18, 'sawtooth', 0.1, i * 0.24);
    }
  }

  public playLightning(): void {
    this.playTone(1600, 480, 0.08, 'sawtooth', 0.055);
    this.playTone(1100, 1900, 0.06, 'square', 0.04, 0.03);
  }

  public playOverdrive(): void {
    this.playTone(220, 880, 0.28, 'sawtooth', 0.14);
    this.playTone(440, 1320, 0.25, 'square', 0.1, 0.12);
    this.playNoise(0.4, 1500, 0.14, 0.18);
  }

  public playAirdrop(): void {
    this.playTone(660, 880, 0.12, 'triangle', 0.09);
    this.playTone(880, 1100, 0.16, 'triangle', 0.09, 0.12);
  }

  public playShieldPulse(): void {
    this.playTone(480, 960, 0.18, 'sine', 0.08);
    this.playTone(720, 1280, 0.15, 'triangle', 0.06, 0.05);
  }

  public playDogPounce(): void {
    this.playTone(340, 140, 0.12, 'sawtooth', 0.09);
    this.playTone(580, 920, 0.14, 'triangle', 0.07, 0.05);
  }

  public playUiClick(): void {
    this.playTone(620, 480, 0.04, 'square', 0.05);
  }
}

export const soundEngine = new RetroSoundEngine();
