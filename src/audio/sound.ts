import { buildPegs, type Cabinet, type LedgerEvent } from '../core/index.ts';

/**
 * Synthesised sound (docs/architecture.md §5.3): no samples, just oscillators and filtered
 * noise. Peg contacts are pentatonic chimes pitched strictly by row height (high at the top, low
 * at the bottom) and panned by column, so falling cobalt discs descend and rising vermilion discs
 * climb back up; each seam crossing lifts a disc's key by a whole step. Driven by ledger events
 * as they play, so it never touches the rules.
 */
export interface Sound {
  /** Browsers only start audio after a user gesture; call from one. */
  unlock(): void;
  /** Re-read volume and mute. */
  refresh(): void;
  event(event: LedgerEvent): void;
  cue(cue: UiCue): void;
}

export type UiCue =
  | 'click'
  | 'flip'
  | 'buy'
  | 'place'
  | 'deny'
  | 'punch'
  | 'clear'
  | 'win'
  | 'lose'
  | 'round'
  | 'crit'
  | 'nega';

/** Read on every sound, so settings apply at once. */
export interface SoundPrefs {
  readonly sound: boolean;
  /** 0..1 */
  readonly volume: number;
}

/** C major pentatonic, from C4. */
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0];
const note = (degree: number): number => {
  const octave = Math.floor(degree / PENTATONIC.length);
  const step = degree - octave * PENTATONIC.length;
  return PENTATONIC[step]! * 2 ** octave;
};

/** Simultaneous voices allowed before contact ticks start dropping out. */
const VOICE_BUDGET = 14;
/** Maximum whole-step key lifts a single disc can accumulate from seam crossings. */
const MAX_KEY_LIFTS = 4;
const WHOLE_STEP = 2 ** (2 / 12);

interface ToneOptions {
  readonly type?: OscillatorType;
  readonly at?: number;
  readonly duration?: number;
  readonly gain?: number;
  readonly pan?: number;
  readonly attack?: number;
  readonly glideTo?: number;
}

interface NoiseOptions {
  readonly at?: number;
  readonly duration?: number;
  readonly gain?: number;
  readonly pan?: number;
  readonly filter: BiquadFilterType;
  readonly frequency: number;
  readonly q?: number;
  readonly sweepTo?: number;
}

export function createSound(cabinet: Cabinet, prefs: SoundPrefs): Sound {
  const pegs = buildPegs(cabinet);
  const rowCount = cabinet.rows.length;
  const topRowY = cabinet.rows[0]?.y ?? cabinet.launchY;
  const bottomRowY = cabinet.rows[rowCount - 1]?.y ?? cabinet.binTop;
  const rowSpanY = Math.max(1, bottomRowY - topRowY);
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  const voiceEnds: number[] = [];
  /** Physical seam crossings per active disc, used to lift that disc's musical key. */
  const crossingsByDisc = new Map<number, number>();

  const panFor = (x: number): number => Math.max(-0.8, Math.min(0.8, (x / cabinet.width) * 2 - 1));
  const keyFactor = (discId: number): number => WHOLE_STEP ** (crossingsByDisc.get(discId) ?? 0);
  const rowDegreeAtY = (y: number): number => {
    const t = Math.max(0, Math.min(1, (y - topRowY) / rowSpanY));
    return Math.round((1 - t) * (rowCount - 1));
  };

  const ready = (): AudioContext | null => {
    if (!prefs.sound || !ctx || !master || ctx.state !== 'running') return null;
    return ctx;
  };

  const claimVoice = (now: number, end: number, essential: boolean): boolean => {
    for (let i = voiceEnds.length - 1; i >= 0; i--)
      if (voiceEnds[i]! <= now) voiceEnds.splice(i, 1);
    if (!essential && voiceEnds.length >= VOICE_BUDGET) return false;
    voiceEnds.push(end);
    return true;
  };

  const output = (audio: AudioContext, pan: number): AudioNode => {
    if (pan === 0) return master!;
    const panner = audio.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(master!);
    return panner;
  };

  const tone = (frequency: number, options: ToneOptions = {}, essential = true): void => {
    const audio = ready();
    if (!audio) return;
    const start = audio.currentTime + (options.at ?? 0);
    const duration = options.duration ?? 0.25;
    if (!claimVoice(audio.currentTime, start + duration, essential)) return;
    const osc = audio.createOscillator();
    osc.type = options.type ?? 'triangle';
    osc.frequency.setValueAtTime(frequency, start);
    if (options.glideTo)
      osc.frequency.exponentialRampToValueAtTime(options.glideTo, start + duration);
    const gain = audio.createGain();
    const peak = options.gain ?? 0.2;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + (options.attack ?? 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(output(audio, options.pan ?? 0));
    osc.start(start);
    osc.stop(start + duration + 0.02);
  };

  const noise = (options: NoiseOptions): void => {
    const audio = ready();
    if (!audio || !noiseBuffer) return;
    const start = audio.currentTime + (options.at ?? 0);
    const duration = options.duration ?? 0.1;
    if (!claimVoice(audio.currentTime, start + duration, true)) return;
    const source = audio.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = audio.createBiquadFilter();
    filter.type = options.filter;
    filter.frequency.setValueAtTime(options.frequency, start);
    if (options.sweepTo)
      filter.frequency.exponentialRampToValueAtTime(options.sweepTo, start + duration);
    filter.Q.value = options.q ?? 1;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      options.gain ?? 0.2,
      start + Math.min(0.02, duration / 4),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source
      .connect(filter)
      .connect(gain)
      .connect(output(audio, options.pan ?? 0));
    source.start(start, Math.random() * 0.5);
    source.stop(start + duration + 0.02);
  };

  /**
   * A struck peg: pitch is mapped strictly to row height (high on top, low at bottom) and lifted
   * by the disc's seam crossings; column only controls stereo pan. Cobalt rings crisper like
   * struck steel; vermilion and installed parts ring warmer and fuller.
   */
  const pluck = (
    pegId: number,
    loud: number,
    essential: boolean,
    discId: number,
    warm: boolean,
  ): void => {
    const peg = pegs[pegId];
    if (!peg) return;
    const degree = rowCount - 1 - peg.row;
    const frequency = note(degree) * keyFactor(discId) * (1 + (Math.random() - 0.5) * 0.004);
    const pan = panFor(peg.x);
    const isPart = loud > 1;
    const duration = isPart ? 0.28 : warm ? 0.24 : 0.2;
    const overtoneRatio = warm || isPart ? 2 : 2.76;
    const overtoneGain = warm || isPart ? 0.045 : 0.032;
    tone(
      frequency,
      { type: warm || isPart ? 'triangle' : 'sine', duration, gain: 0.12 * loud, pan },
      essential,
    );
    tone(
      frequency * overtoneRatio,
      { type: 'sine', duration: duration * 0.55, gain: overtoneGain * loud, pan },
      false,
    );
  };

  const coin = (at = 0, pan = 0): void => {
    tone(1568, { type: 'square', at, duration: 0.07, gain: 0.04, pan });
    tone(2093, { type: 'square', at: at + 0.06, duration: 0.18, gain: 0.05, pan });
  };

  const arpeggio = (degrees: readonly number[], gap: number, gain: number): void => {
    degrees.forEach((degree, i) =>
      tone(note(degree), { type: 'triangle', at: i * gap, duration: 0.5, gain }),
    );
  };

  return {
    unlock() {
      if (!ctx) {
        try {
          ctx = new AudioContext();
        } catch {
          return;
        }
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.ratio.value = 4;
        compressor.connect(ctx.destination);
        master = ctx.createGain();
        master.connect(compressor);
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.refresh();
      if (ctx.state === 'suspended') void ctx.resume();
    },
    refresh() {
      if (master && ctx) master.gain.setTargetAtTime(prefs.volume * 0.9, ctx.currentTime, 0.02);
    },
    event(event) {
      switch (event.kind) {
        case 'launch':
          if (event.discId === 0) crossingsByDisc.clear();
          crossingsByDisc.delete(event.discId);
          noise({ filter: 'lowpass', frequency: 900, duration: 0.08, gain: 0.08 });
          tone(196, { type: 'sine', duration: 0.12, gain: 0.08 });
          if (event.dive) {
            // Into the twist: a falling rush.
            noise({
              filter: 'bandpass',
              frequency: 2400,
              sweepTo: 300,
              q: 2,
              duration: 0.4,
              gain: 0.12,
            });
          }
          break;
        case 'contact':
          if (event.passed) {
            // Through an open peg: a soft brush instead of a strike.
            noise({
              filter: 'bandpass',
              frequency: 1400,
              sweepTo: 2600,
              q: 2,
              duration: 0.12,
              gain: 0.06,
              pan: panFor(pegs[event.pegId]?.x ?? cabinet.width / 2),
            });
          } else if (event.hazard) {
            // A hazard: a dull, sour knock instead of a note.
            const pan = panFor(pegs[event.pegId]?.x ?? cabinet.width / 2);
            noise({ filter: 'lowpass', frequency: 500, duration: 0.12, gain: 0.2, pan });
            tone(event.hazard === 'rift' ? 70 : 123, {
              type: 'sawtooth',
              duration: 0.22,
              gain: 0.06,
              glideTo: event.hazard === 'rift' ? 40 : 98,
              pan,
            });
          } else if (event.part === 'blackHole' && event.ops.some((op) => op.kind === 'addMult')) {
            // Caught: a whirl rising round the hole.
            tone(note(5), { type: 'sine', duration: 0.45, gain: 0.1, glideTo: note(12) });
            noise({
              filter: 'bandpass',
              frequency: 500,
              sweepTo: 1800,
              q: 4,
              duration: 0.45,
              gain: 0.08,
            });
          } else {
            pluck(
              event.pegId,
              event.part ? 1.4 : 1,
              event.part !== null,
              event.discId,
              event.face === 1,
            );
          }
          if (event.cash > 0) coin(0.03, panFor(pegs[event.pegId]?.x ?? cabinet.width / 2));
          break;
        case 'pulse':
          pluck(event.pegId, 0.5, false, event.discId, false);
          break;
        case 'cross': {
          const prevLifts = crossingsByDisc.get(event.discId) ?? 0;
          const nextLifts = Math.min(MAX_KEY_LIFTS, prevLifts + 1);
          if (crossingsByDisc.size > 32) crossingsByDisc.clear();
          crossingsByDisc.set(event.discId, nextLifts);
          const from = event.from === 'left' ? -0.8 : 0.8;
          const rising = event.face === 1;
          const baseDegree = rowDegreeAtY(event.y);
          const first = note(baseDegree) * WHOLE_STEP ** prevLifts;
          const second = note(baseDegree + (rising ? 1 : -1)) * WHOLE_STEP ** nextLifts;
          noise({
            filter: 'bandpass',
            frequency: 600,
            sweepTo: 3200,
            q: 3,
            duration: 0.35,
            gain: 0.12,
            pan: from,
          });
          tone(first, { type: 'sine', duration: 0.3, gain: 0.16, pan: from });
          tone(second, { type: 'sine', at: 0.14, duration: 0.45, gain: 0.18, pan: -from });
          tone(second * 1.5, { type: 'sine', at: 0.14, duration: 0.4, gain: 0.05, pan: -from });
          break;
        }
        case 'gateFlip':
          tone(event.face === 1 ? 520 : 780, {
            type: 'sine',
            duration: 0.16,
            gain: 0.12,
            glideTo: event.face === 1 ? 780 : 520,
          });
          break;
        case 'split': {
          const parentLifts = crossingsByDisc.get(event.discId);
          if (parentLifts !== undefined) crossingsByDisc.set(event.twinId, parentLifts);
          pluck(event.pegId, 1.2, true, event.discId, event.twinFace === 1);
          tone(note(12) * keyFactor(event.discId), {
            type: 'triangle',
            at: 0.05,
            duration: 0.2,
            gain: 0.08,
          });
          break;
        }
        case 'stitchCharge':
          tone(note(5), { type: 'sine', duration: 0.18, gain: 0.08 });
          break;
        case 'stitchRelease':
          arpeggio([10, 12, 14], 0.04, 0.09);
          break;
        case 'relic':
          tone(note(14), { type: 'sine', duration: 0.6, gain: 0.07 });
          tone(note(16), { type: 'sine', at: 0.03, duration: 0.5, gain: 0.05 });
          break;
        case 'bin': {
          crossingsByDisc.delete(event.discId);
          const bin = event.row === 'bottom' ? cabinet.bins : (cabinet.topBins?.bins ?? []);
          const x = ((event.bin + 0.5) / Math.max(1, bin.length)) * cabinet.width;
          noise({
            filter: 'bandpass',
            frequency: 1900,
            q: 2,
            duration: 0.07,
            gain: 0.25,
            pan: panFor(x),
          });
          tone(110, { type: 'sine', duration: 0.18, gain: 0.2, pan: panFor(x) });
          if (event.cash > 0) coin(0.05, panFor(x));
          break;
        }
        case 'fling':
          noise({ filter: 'highpass', frequency: 1800, sweepTo: 5000, duration: 0.18, gain: 0.12 });
          tone(note(12), { type: 'triangle', duration: 0.15, gain: 0.08, glideTo: note(15) });
          break;
        case 'eject':
          // The gulp rebounds as the Rift spits the disc out.
          tone(75, { type: 'sine', duration: 0.24, gain: 0.2, glideTo: 220 });
          noise({ filter: 'lowpass', frequency: 300, duration: 0.4, gain: 0.15 });
          break;
        case 'settle':
          crossingsByDisc.clear();
          this.cue('punch');
          break;
        case 'cap':
          break;
      }
    },
    cue(cue) {
      switch (cue) {
        case 'click':
          tone(1200, { type: 'sine', duration: 0.04, gain: 0.05 });
          break;
        case 'flip':
          // A card turned over: a short swish of card stock.
          noise({
            filter: 'bandpass',
            frequency: 2400,
            sweepTo: 900,
            q: 1.5,
            duration: 0.09,
            gain: 0.07,
          });
          break;
        case 'buy':
          coin();
          break;
        case 'place':
          noise({ filter: 'lowpass', frequency: 700, duration: 0.1, gain: 0.15 });
          tone(note(9), { type: 'triangle', at: 0.04, duration: 0.3, gain: 0.12 });
          tone(note(11), { type: 'triangle', at: 0.1, duration: 0.35, gain: 0.1 });
          break;
        case 'deny':
          tone(140, { type: 'sawtooth', duration: 0.18, gain: 0.05 });
          break;
        case 'punch':
          noise({ filter: 'highpass', frequency: 2500, duration: 0.05, gain: 0.3 });
          tone(90, { type: 'square', at: 0.01, duration: 0.09, gain: 0.08 });
          break;
        case 'clear':
          arpeggio([5, 7, 9, 10], 0.09, 0.12);
          break;
        case 'win':
          arpeggio([5, 7, 9, 10, 12, 14, 15], 0.1, 0.12);
          break;
        case 'lose':
          [9, 7, 6, 4].forEach((degree, i) =>
            tone(note(degree) * 0.94, { type: 'triangle', at: i * 0.16, duration: 0.5, gain: 0.1 }),
          );
          break;
        case 'round':
          tone(note(7), { type: 'sine', duration: 0.4, gain: 0.1 });
          tone(note(10), { type: 'sine', at: 0.12, duration: 0.6, gain: 0.1 });
          break;
        case 'crit':
          // The gold notch: a bright rising chime and a second coin for the extra disc.
          arpeggio([10, 12, 14, 17], 0.035, 0.1);
          coin(0.12);
          break;
        case 'nega':
          // A red zone: a low falling buzz, the drop going the wrong way.
          tone(220, { type: 'sawtooth', duration: 0.45, gain: 0.06, glideTo: 82 });
          tone(110, { type: 'square', at: 0.02, duration: 0.3, gain: 0.04, glideTo: 55 });
          break;
      }
    },
  };
}
