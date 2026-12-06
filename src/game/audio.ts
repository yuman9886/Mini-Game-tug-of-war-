// Lightweight procedural Web Audio synthesizer (zero external assets, crash-safe)
class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastAt: Record<string, number> = {};
  private feverStep = 0;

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

  public fireFever(): void {
    if (!this.canPlay('fireFever', 55)) return;
    const scale = [880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093];
    const freq = scale[this.feverStep % scale.length];
    this.feverStep++;
    this.tone(195, 72, 0.055, 'triangle', 0.095);
    this.tone(freq, freq * 1.18, 0.075, 'sine', 0.065);
    this.tone(freq * 1.5, freq * 1.5, 0.055, 'triangle', 0.04, 0.018);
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
    if (!this.canPlay('bossWarn', 400)) return;
    this.tone(140, 220, 0.26, 'sawtooth', 0.075, 0);
  }

  public behemothSlam(): void {
    if (!this.canPlay('behemothSlam', 250)) return;
    this.tone(110, 32, 0.38, 'triangle', 0.15, 0);
    this.tone(190, 55, 0.18, 'sawtooth', 0.09, 0.03);
  }

  public summonerCast(): void {
    if (!this.canPlay('summonerCast', 350)) return;
    this.tone(420, 680, 0.16, 'sine', 0.08, 0);
    this.tone(680, 340, 0.28, 'triangle', 0.08, 0.11);
  }

  public voidLand(): void {
    if (!this.canPlay('voidLand', 220)) return;
    this.tone(320, 95, 0.22, 'sawtooth', 0.1, 0);
    this.tone(780, 420, 0.16, 'sine', 0.07, 0.02);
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
    const delays = [0, 0.085, 0.165, 0.255, 0.35];
    const sweeps: ReadonlyArray<[number, number, number]> = [
      [520, 760, 480],
      [580, 860, 510],
      [640, 930, 540],
      [690, 990, 560],
      [760, 1140, 620],
    ];
    let noiseBuf: AudioBuffer | null = null;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * 0.028));
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let j = 0; j < len; j++) data[j] = Math.random() * 2 - 1;
    } catch {
      noiseBuf = null;
    }

    for (let i = 0; i < delays.length; i++) {
      const t0 = now + delays[i];
      const [fStart, fPeak, fEnd] = sweeps[i];
      const isLast = i === delays.length - 1;
      const dur = isLast ? 0.062 : 0.072;
      try {
        const osc = c.createOscillator();
        const f1 = c.createBiquadFilter();
        const f2 = c.createBiquadFilter();
        const g1 = c.createGain();
        const g2 = c.createGain();
        const master = c.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(fStart, t0);
        osc.frequency.exponentialRampToValueAtTime(fPeak, t0 + 0.028);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

        f1.type = 'bandpass';
        f1.frequency.setValueAtTime(880 + i * 42, t0);
        f1.Q.setValueAtTime(4.0, t0);

        f2.type = 'bandpass';
        f2.frequency.setValueAtTime(2250 + i * 100, t0);
        f2.Q.setValueAtTime(5.0, t0);

        g1.gain.setValueAtTime(0.85, t0);
        g2.gain.setValueAtTime(0.65, t0);

        master.gain.setValueAtTime(0.0001, t0);
        master.gain.linearRampToValueAtTime(0.115, t0 + 0.009);
        master.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(f1);
        osc.connect(f2);
        f1.connect(g1);
        f2.connect(g2);
        g1.connect(master);
        g2.connect(master);
        master.connect(c.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.015);

        if (noiseBuf) {
          const src = c.createBufferSource();
          src.buffer = noiseBuf;
          const nf = c.createBiquadFilter();
          nf.type = 'bandpass';
          nf.frequency.setValueAtTime(2800, t0);
          nf.Q.setValueAtTime(2.5, t0);
          const ng = c.createGain();
          ng.gain.setValueAtTime(0.0001, t0);
          ng.gain.linearRampToValueAtTime(0.035, t0 + 0.005);
          ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
          src.connect(nf);
          nf.connect(ng);
          ng.connect(c.destination);
          src.start(t0);
          src.stop(t0 + 0.028);
        }
      } catch {
        // ignore audio errors
      }
    }
    this.tone(1975, 2637, 0.085, 'sine', 0.058, 0.43);
    this.tone(2637, 3520, 0.11, 'sine', 0.048, 0.49);
  }

  public goblinKill(): void {
    if (!this.canPlay('goblinKill', 300)) return;
    const notes = [587, 784, 1046, 1568];
    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      const d = i * 0.065;
      const dur = i === notes.length - 1 ? 0.24 : 0.11;
      this.tone(f, f * 1.02, dur, 'triangle', 0.095, d);
      this.tone(f * 2, f * 2, dur * 0.85, 'sine', 0.045, d + 0.01);
    }
  }

  public synergyEvolve(): void {
    if (!this.canPlay('synergyEvolve', 300)) return;
    const notes = [523, 659, 784, 1046];
    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      const d = i * 0.068;
      const dur = i === notes.length - 1 ? 0.34 : 0.14;
      this.tone(f, f * 1.015, dur, 'triangle', 0.095, d);
      this.tone(f * 2, f * 2, dur * 0.85, 'sine', 0.05, d + 0.01);
    }
  }

  public chainLightning(): void {
    if (!this.canPlay('chainLightning', 160)) return;
    this.tone(1450, 520, 0.11, 'sawtooth', 0.07, 0);
    this.tone(2200, 980, 0.09, 'triangle', 0.055, 0.025);
  }

  public bannerRally(): void {
    if (!this.canPlay('bannerRally', 280)) return;
    this.tone(440, 554, 0.18, 'triangle', 0.075, 0);
    this.tone(659, 880, 0.18, 'sine', 0.075, 0.04);
  }

  public gateSwap(): void {
    if (!this.canPlay('gateSwap', 300)) return;
    this.tone(520, 780, 0.09, 'sine', 0.065, 0);
    this.tone(780, 1040, 0.11, 'triangle', 0.065, 0.07);
  }

  public twinBossWarn(): void {
    if (!this.canPlay('twinBossWarn', 600)) return;
    this.tone(110, 82, 0.42, 'sawtooth', 0.12, 0);
    this.tone(165, 124, 0.42, 'triangle', 0.1, 0);
    this.tone(98, 73, 0.45, 'sawtooth', 0.13, 0.36);
    this.tone(147, 110, 0.45, 'triangle', 0.1, 0.36);
  }

  public lose(): void {
    if (!this.canPlay('lose', 400)) return;
    this.tone(330, 294, 0.16, 'sawtooth', 0.09, 0);
    this.tone(277, 220, 0.2, 'sawtooth', 0.09, 0.16);
    this.tone(196, 130, 0.34, 'triangle', 0.1, 0.34);
  }
}

export const sfx = new SoundFX();
