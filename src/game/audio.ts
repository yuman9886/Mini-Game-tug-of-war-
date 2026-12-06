// Lightweight procedural Web Audio synthesizer (zero external assets, crash-safe)
class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastAt: Record<string, number> = {};

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const c = this.ensureCtx();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    if (this.muted) return false;
    const now = performance.now ? performance.now() : Date.now();
    const prev = this.lastAt[key] ?? -1e9;
    if (now - prev < minGapMs) return false;
    this.lastAt[key] = now;
    return true;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0,
  ): void {
    const c = this.ensureCtx();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), t0);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // ignore audio scheduling glitches
    }
  }

  public uiClick(): void {
    if (!this.canPlay('ui', 40)) return;
    this.tone(520, 680, 0.055, 'triangle', 0.08);
  }

  public fire(): void {
    if (!this.canPlay('fire', 110)) return;
    this.tone(210, 95, 0.075, 'triangle', 0.06);
  }

  public hit(): void {
    if (!this.canPlay('hit', 95)) return;
    this.tone(360 + Math.random() * 110, 180, 0.045, 'sine', 0.035);
  }

  public gate(): void {
    if (!this.canPlay('gate', 150)) return;
    this.tone(520, 780, 0.085, 'sine', 0.065);
  }

  public ropeBreak(): void {
    if (!this.canPlay('rope', 120)) return;
    this.tone(280, 560, 0.12, 'sawtooth', 0.08);
    this.tone(560, 880, 0.16, 'triangle', 0.09, 0.06);
  }

  public artillery(): void {
    if (!this.canPlay('artillery', 180)) return;
    this.tone(150, 52, 0.22, 'sawtooth', 0.11);
    this.tone(95, 42, 0.26, 'triangle', 0.1, 0.04);
  }

  public heroSpawn(): void {
    if (!this.canPlay('heroSpawn', 250)) return;
    this.tone(392, 392, 0.11, 'triangle', 0.1, 0);
    this.tone(523, 523, 0.12, 'triangle', 0.1, 0.09);
    this.tone(659, 784, 0.22, 'triangle', 0.11, 0.18);
  }

  public heroSwipe(): void {
    if (!this.canPlay('heroSwipe', 160)) return;
    this.tone(640, 210, 0.13, 'sawtooth', 0.075);
  }

  public bossWarn(): void {
    if (!this.canPlay('bossWarn', 500)) return;
    this.tone(220, 165, 0.24, 'sawtooth', 0.11, 0);
    this.tone(220, 145, 0.3, 'sawtooth', 0.12, 0.26);
  }

  public overlordWarn(): void {
    if (!this.canPlay('overlordWarn', 500)) return;
    this.tone(130, 92, 0.34, 'sawtooth', 0.13, 0);
    this.tone(195, 138, 0.34, 'triangle', 0.11, 0.04);
    this.tone(110, 74, 0.44, 'sawtooth', 0.14, 0.32);
    this.tone(260, 185, 0.38, 'sawtooth', 0.1, 0.34);
  }

  public bossKill(): void {
    if (!this.canPlay('bossKill', 250)) return;
    this.tone(330, 660, 0.14, 'triangle', 0.11, 0);
    this.tone(494, 988, 0.22, 'triangle', 0.11, 0.1);
  }

  public skillFreeze(): void {
    if (!this.canPlay('skFreeze', 200)) return;
    this.tone(980, 520, 0.18, 'sine', 0.1, 0);
    this.tone(1320, 880, 0.24, 'triangle', 0.09, 0.06);
  }

  public skillPoison(): void {
    if (!this.canPlay('skPoison', 200)) return;
    this.tone(240, 140, 0.16, 'triangle', 0.1, 0);
    this.tone(360, 210, 0.18, 'sine', 0.09, 0.08);
    this.tone(480, 290, 0.2, 'sine', 0.08, 0.16);
  }

  public skillMeteor(): void {
    if (!this.canPlay('skMeteor', 200)) return;
    this.tone(320, 68, 0.32, 'sawtooth', 0.13, 0);
    this.tone(180, 48, 0.36, 'triangle', 0.12, 0.08);
  }

  public cardOffer(): void {
    if (!this.canPlay('cardOffer', 220)) return;
    this.tone(440, 554, 0.11, 'triangle', 0.09, 0);
    this.tone(554, 659, 0.12, 'triangle', 0.09, 0.08);
    this.tone(659, 880, 0.18, 'sine', 0.1, 0.16);
  }

  public cardPick(): void {
    if (!this.canPlay('cardPick', 120)) return;
    this.tone(587, 784, 0.09, 'triangle', 0.1, 0);
    this.tone(880, 1175, 0.16, 'sine', 0.11, 0.07);
  }

  public win(): void {
    if (!this.canPlay('win', 400)) return;
    this.tone(523, 523, 0.12, 'triangle', 0.1, 0);
    this.tone(659, 659, 0.12, 'triangle', 0.1, 0.1);
    this.tone(784, 784, 0.14, 'triangle', 0.11, 0.2);
    this.tone(1046, 1046, 0.3, 'triangle', 0.12, 0.32);
  }

  public goblinLaugh(): void {
    if (!this.canPlay('goblinLaugh', 800)) return;
    const c = this.ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const delays = [0, 0.095, 0.19, 0.29];
    const sweeps: ReadonlyArray<[number, number, number]> = [
      [480, 690, 430],
      [540, 770, 460],
      [600, 840, 500],
      [520, 730, 390],
    ];
    for (let i = 0; i < delays.length; i++) {
      const t0 = now + delays[i];
      const [fStart, fPeak, fEnd] = sweeps[i];
      try {
        const osc = c.createOscillator();
        const flt = c.createBiquadFilter();
        const gain = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(fStart, t0);
        osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + 0.03);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + 0.075);

        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(1350 + i * 140, t0);
        flt.Q.setValueAtTime(5.5, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);

        osc.connect(flt);
        flt.connect(gain);
        gain.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + 0.082);
      } catch {
        // ignore audio errors
      }
    }
    this.tone(1760, 2340, 0.08, 'sine', 0.055, 0.35);
    this.tone(2340, 3120, 0.1, 'sine', 0.045, 0.41);
  }

  public lose(): void {
    if (!this.canPlay('lose', 400)) return;
    this.tone(330, 294, 0.16, 'sawtooth', 0.09, 0);
    this.tone(277, 220, 0.2, 'sawtooth', 0.09, 0.16);
    this.tone(196, 130, 0.34, 'triangle', 0.1, 0.34);
  }
}

export const sfx = new SoundFX();
