import { TUNING } from './tuning';

const A = TUNING.sound;

/** Sounds made on the spot. M4 has the thump and the cord's click; the rest arrive in M6. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: AudioNode;
  private noise!: AudioBuffer;
  private curve!: Float32Array<ArrayBuffer>;

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock(): void {
    if (!this.ctx) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 3;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      const level = ctx.createGain();
      level.gain.value = A.level;
      limiter.connect(level).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.curve = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) this.curve[i] = Math.tanh((i / 512 - 1) * A.thumpDrive) / Math.tanh(A.thumpDrive);
      this.out = limiter;
      this.ctx = ctx;
    }
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  pause(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx) this.unlock();
  }

  /** Booked ahead by `delay` seconds, so it lands on the exact moment and not on the next frame. */
  thump(delay: number): void {
    const { ctx } = this;
    // May still be waking up if the cord was the very first touch (iPhone). Its clock
    // waits too, so book the thump anyway: better a moment late than missing.
    if (!ctx) return;
    const t = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(A.thumpFrom, t);
    osc.frequency.exponentialRampToValueAtTime(A.thumpTo, t + A.thumpFall);
    const drive = ctx.createWaveShaper();
    drive.curve = this.curve;
    const body = ctx.createGain();
    body.gain.setValueAtTime(0, t);
    body.gain.linearRampToValueAtTime(A.thumpLevel, t + 0.004);
    body.gain.setValueAtTime(A.thumpLevel, t + 0.07);
    body.gain.exponentialRampToValueAtTime(0.001, t + A.thumpTail);
    osc.connect(drive).connect(body).connect(this.out);
    osc.start(t);
    osc.stop(t + A.thumpTail);

    this.hiss(t, A.burstFilter, A.burstLevel, A.burstTime, 'lowpass');
  }

  click(): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    this.hiss(ctx.currentTime, 1900, A.clickLevel, 0.035, 'bandpass');
  }

  private hiss(t: number, freq: number, level: number, time: number, type: BiquadFilterType): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + time);
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
    src.stop(t + time);
  }
}
