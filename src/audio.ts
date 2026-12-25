import { Result } from './sim/press';
import { Rng } from './sim/rng';
import { TUNING } from './tuning';

const A = TUNING.sound;
const LOOP_RATE = 22050;
const LOOP_SECONDS = 2.6;

type Paint = (d: Float32Array, rng: Rng) => void;

/** Add a ringing blip to a loop, wrapping round its end so the loop has no gap. */
function blip(d: Float32Array, at: number, from: number, to: number, tail: number, level: number): void {
  const n = Math.min(d.length, Math.floor(tail * 5 * LOOP_RATE));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / LOOP_RATE;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / tail))) / LOOP_RATE;
    const k = (at + i) % d.length;
    d[k] = d[k]! + Math.sin(phase) * Math.exp(-t / tail) * Math.min(1, i / 24) * level;
  }
}

/** Two one-pole filters: keeps what lies between `low` and `high`, both 0 to 1. */
function hush(d: Float32Array, rng: Rng, low: number, high: number, level: (t: number) => number): void {
  let a = 0;
  let b = 0;
  // Run once round first, so the filters join up at the seam closely enough.
  for (let i = -2000; i < d.length; i++) {
    const n = rng.next() * 2 - 1;
    a += (n - a) * high;
    b += (a - b) * low;
    if (i >= 0) d[i] = d[i]! + (a - b) * level(i / d.length);
  }
}

const LOOPS: Paint[] = [
  // Sand: filtered noise that breathes a little
  (d, rng) => hush(d, rng, 0.25, 0.75, (t) => 0.7 + 0.12 * Math.sin(t * Math.PI * 6)),
  // Water: soft bubbles over a low rush
  (d, rng) => {
    hush(d, rng, 0.02, 0.09, () => 0.9);
    for (let i = 0; i < 46; i++) {
      const f = rng.range(320, 900);
      blip(d, rng.int(d.length), f, f * rng.range(1.5, 2.1), rng.range(0.018, 0.04), rng.range(0.1, 0.34));
    }
  },
  // Seeds: small wooden ticks
  (d, rng) => {
    for (let i = 0; i < 74; i++) {
      const f = rng.range(620, 1500);
      const at = rng.int(d.length);
      const level = rng.range(0.15, 0.5);
      blip(d, at, f * 1.3, f, 0.007, level);
      blip(d, at, f * 2.7, f * 2.6, 0.003, level * 0.5);
    }
  },
];

/** Every sound is made here from maths; there are no audio files. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  /** Straight to the limiter: the thump and the chord. */
  private out!: GainNode;
  /** Everything the Breath hushes. */
  private world!: GainNode;
  private noise!: AudioBuffer;
  private curve!: Float32Array<ArrayBuffer>;
  private readonly pours: GainNode[] = [];
  private creakOsc!: OscillatorNode;
  private creakTone!: BiquadFilterNode;
  private creakGain!: GainNode;
  private pourNow = -1;
  private creakNow = 0;
  private readonly rng = new Rng(0x50f7); // sound only, never the simulation

  /** Browsers only allow sound after a touch, so call this from one. */
  unlock(): void {
    if (!this.ctx) this.build();
    if (this.ctx && this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  private build(): void {
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 3;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : A.level;
    this.out.connect(limiter);
    this.world = ctx.createGain();
    this.world.connect(this.out);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.rng.next() * 2 - 1;
    this.curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) this.curve[i] = Math.tanh((i / 512 - 1) * A.thumpDrive) / Math.tanh(A.thumpDrive);

    // The pours are loops that always run; only their volume changes.
    for (const paint of LOOPS) {
      const b = ctx.createBuffer(1, Math.floor(LOOP_RATE * LOOP_SECONDS), LOOP_RATE);
      paint(b.getChannelData(0), this.rng);
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.world);
      src.start();
      this.pours.push(g);
    }

    // Rope on wood: a slow buzz through a narrow filter, heard only while the cord moves.
    this.creakOsc = ctx.createOscillator();
    this.creakOsc.type = 'sawtooth';
    this.creakOsc.frequency.value = A.creakFrom;
    this.creakTone = ctx.createBiquadFilter();
    this.creakTone.type = 'bandpass';
    this.creakTone.Q.value = 5;
    this.creakTone.frequency.value = 340;
    this.creakGain = ctx.createGain();
    this.creakGain.gain.value = 0;
    this.creakOsc.connect(this.creakTone).connect(this.creakGain).connect(this.world);
    this.creakOsc.start();
    this.ctx = ctx;
  }

  setMuted(on: boolean): void {
    this.muted = on;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : A.level, this.ctx.currentTime, 0.02);
  }

  pause(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx) this.unlock();
  }

  private get live(): AudioContext | null {
    return this.ctx?.state === 'running' ? this.ctx : null;
  }

  /** Call every frame with the material leaving a jar: 1, 2, 3, or 0 for none. */
  pour(type: number): void {
    const ctx = this.live;
    if (!ctx || type === this.pourNow) return;
    this.pourNow = type;
    this.pours.forEach((g, i) => g.gain.setTargetAtTime(i === type - 1 ? A.pourLevels[i]! : 0, ctx.currentTime, A.pourFade));
  }

  /** Call every frame with the cord's progress and its speed in full pulls a second. */
  creak(progress: number, speed: number): void {
    const ctx = this.live;
    if (!ctx) return;
    const level = Math.min(1, Math.abs(speed) * 1.4) * A.creakLevel * (0.4 + 0.6 * progress);
    if (level < 0.001 && this.creakNow === 0) return;
    this.creakNow = level < 0.001 ? 0 : level;
    const t = ctx.currentTime;
    this.creakGain.gain.setTargetAtTime(this.creakNow, t, 0.04);
    this.creakOsc.frequency.setTargetAtTime(A.creakFrom + (A.creakTo - A.creakFrom) * progress, t, 0.03);
    this.creakTone.frequency.setTargetAtTime(340 + 420 * progress, t, 0.05);
  }

  /** A blob lands: a round plop. */
  plop(type: number): void {
    const ctx = this.live;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = A.plopPitches[type - 1]! * this.rng.range(1 - A.plopSpread, 1 + A.plopSpread);
    const osc = ctx.createOscillator();
    if (type === 2) {
      osc.frequency.setValueAtTime(f * 0.8, t);
      osc.frequency.exponentialRampToValueAtTime(f * 2.1, t + 0.11);
    } else {
      osc.frequency.setValueAtTime(f * 2, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.75, t + 0.13);
    }
    this.fade(osc, t, A.plopLevel, 0.006, 0.24, this.world);
    this.hiss(t, type === 3 ? 1500 : 800, A.plopLevel * 0.35, 0.09, 'lowpass', this.world);
  }

  /** The whole Press, booked on the audio clock so it cannot drift from the hit. */
  press(results: readonly Result[], slam: number, reveal: number): void {
    // May still be waking up if the cord was the very first touch (iPhone). Its clock
    // waits too, so book it anyway: better a moment late than missing.
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const g = this.world.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(A.breathLevel, t + A.breathTime);
    this.thump(t + slam);
    const level = A.noteLevel / Math.sqrt(Math.max(1, results.length * 0.6));
    results.forEach((r, i) => this.note(t + reveal + i * A.noteGap, r, level));
  }

  /** Soft airy puff, and the world is loud again. */
  newDay(): void {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime;
    const g = this.world.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1, t, 0.05);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(320, t);
    f.frequency.exponentialRampToValueAtTime(1100, t + A.puffTime * 0.45);
    f.frequency.exponentialRampToValueAtTime(420, t + A.puffTime);
    const v = ctx.createGain();
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(A.puffLevel, t + A.puffTime * 0.4);
    v.gain.linearRampToValueAtTime(0, t + A.puffTime);
    src.connect(f).connect(v).connect(this.out);
    src.start(t);
    src.stop(t + A.puffTime);
  }

  click(): void {
    const ctx = this.live;
    if (ctx) this.hiss(ctx.currentTime, 1900, A.clickLevel, 0.035, 'bandpass', this.world);
  }

  private thump(t: number): void {
    const ctx = this.ctx!;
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
    this.hiss(t, A.burstFilter, A.burstLevel, A.burstTime, 'lowpass', this.out);
  }

  /** A soft mallet note. Overtones let small speakers carry the low ones. */
  private note(t: number, r: Result, level: number): void {
    const f = A.notes[r]!;
    const opal = r === Result.Opal;
    const tail = opal ? A.shimmerTail : A.noteTail;
    this.tone(t, f, level, tail);
    this.tone(t, f * 2, level * (f < 250 ? 0.5 : 0.22), tail * 0.6);
    this.tone(t, f * 3, level * (f < 250 ? 0.22 : 0.07), tail * 0.3);
    if (!opal) return;
    // Pairs a few Hz apart beat against each other: the shimmer.
    for (const [k, off] of [[1, 3.1], [2, -4.3], [3, 5.2], [4, -6.1]] as const) this.tone(t + 0.05 * k, f * k + off, level * 0.24, tail);
  }

  private tone(t: number, f: number, level: number, tail: number): void {
    const osc = this.ctx!.createOscillator();
    osc.frequency.value = f;
    this.fade(osc, t, level, 0.008, tail, this.out);
  }

  private fade(osc: OscillatorNode, t: number, level: number, attack: number, tail: number, to: AudioNode): void {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + tail);
    osc.connect(g).connect(to);
    osc.start(t);
    osc.stop(t + tail);
  }

  private hiss(t: number, freq: number, level: number, time: number, type: BiquadFilterType, to: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + time);
    src.connect(f).connect(g).connect(to);
    src.start(t);
    src.stop(t + time);
  }
}
