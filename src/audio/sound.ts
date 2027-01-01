import { createMusic, STEP, type Music, type MusicNote } from './music.ts';
import { impactAccent, rhythms } from './accents.ts';
import { materialAttacks, materialOf } from './materials.ts';
import { buildPegs, type Cabinet, type LedgerEvent } from '../core/index.ts';

/**
 * Synthesised sound (docs/architecture.md §5.3): no samples, just oscillators and filtered
 * noise in a generated room. Contacts are pentatonic plucks panned to the peg; a seam crossing
 * is a two-note phrase that travels across the stereo field from the exit rail to the entry
 * rail; settlement is a ticket punch (GDD §8). Driven by ledger events as they play, so it
 * never touches the rules.
 */
export interface Sound {
  /** Browsers only start audio after a user gesture; call from one. */
  unlock(): void;
  /** Re-read volume and mute. */
  refresh(): void;
  event(event: LedgerEvent, comboDepth?: number): void;
  cue(cue: UiCue): void;
  /** The bed under a drop. Silent with Sound or Music off. */
  readonly music: Music;
  /** One part of the drop's score landing: `rise` climbs the scale, `weight` 0–1 hits harder. */
  count(rise: number, weight: number, last: boolean): void;
  /** Everything the game plays, as a track to record. Null with Sound off or before a gesture. */
  listen(): { readonly track: MediaStreamTrack; stop(): void } | null;
}

export type UiCue =
  | 'release'
  | 'latch'
  | 'detent'
  | 'lock'
  | 'forge'
  | 'click'
  | 'flip'
  | 'shuffle'
  | 'buy'
  | 'place'
  | 'combo'
  | 'guard'
  | 'deny'
  | 'punch'
  | 'clear'
  | 'win'
  | 'lose'
  | 'round'
  | 'crit'
  | 'nega'
  | 'goal'
  | 'boss'
  | 'miss';

/** Read on every sound, so settings apply at once. */
export interface SoundPrefs {
  readonly sound: boolean;
  readonly music?: boolean;
  readonly reducedMotion?: boolean;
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

/** Resolve on the octave, then repeat the upper phrase without climbing out of range. */
export function chainDegree(depth: number) {
  return depth < 9 ? 2 + depth : 7 + ((depth - 9) % 6);
}

/** Simultaneous voices allowed before contact ticks start dropping out. */
const VOICE_BUDGET = 14;

/** The room: seconds for the tail to fall 60 dB, and the gap before it starts. */
const ROOM_DECAY = 1.25;
const ROOM_PREDELAY = 0.014;
/** How much of a voice goes to the room unless it says otherwise. UI cues stay dry. */
const ROOM_SEND = 0.2;
/** The room's return into the mix (about +3.5 dB). Tune by ear with ROOM_SEND and ROOM_DECAY. */
const ROOM_RETURN = 1.5;

interface ToneOptions {
  readonly type?: OscillatorType;
  readonly at?: number;
  readonly duration?: number;
  readonly gain?: number;
  readonly pan?: number;
  readonly attack?: number;
  readonly glideTo?: number;
  /** Share sent to the room, 0..1. */
  readonly wet?: number;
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
  /** Share sent to the room, 0..1. */
  readonly wet?: number;
}

/**
 * The room as an impulse response: stereo noise that dies away and loses its top end as it
 * goes, the way air and soft walls take the highs first. Two independent channels, so a mono
 * voice comes back wide. Generated, so the room costs no download.
 */
function roomImpulse(audio: BaseAudioContext): AudioBuffer {
  const rate = audio.sampleRate;
  const predelay = Math.round(rate * ROOM_PREDELAY);
  const length = predelay + Math.round(rate * ROOM_DECAY);
  const impulse = audio.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let low = 0;
    for (let i = predelay; i < length; i++) {
      const t = (i - predelay) / (length - predelay);
      // A one-pole lowpass that closes as the tail fades: bright at first, dull at the end.
      low += (0.9 - 0.8 * t) * (Math.random() * 2 - 1 - low);
      data[i] = low * Math.exp(-6.9 * t);
    }
  }
  return impulse;
}

export function createSound(cabinet: Cabinet, prefs: SoundPrefs): Sound {
  const pegs = buildPegs(cabinet);
  const rowCount = cabinet.rows.length;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let output: AudioNode | null = null;
  let room: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let musicBus: GainNode | null = null;

  const voiceEnds: number[] = [];

  const panFor = (x: number): number => Math.max(-0.8, Math.min(0.8, (x / cabinet.width) * 2 - 1));
  const panAt = (pegId: number): number => panFor(pegs[pegId]?.x ?? cabinet.width / 2);
  /** Pentatonic degree of a peg: higher toward the top of the board and to the right. */
  const degreeOf = (pegId: number): number => {
    const peg = pegs[pegId];
    return peg ? rowCount - 1 - peg.row + peg.col : 0;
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

  /**
   * Sends a voice's last node out: panned to the dry mix, and (before the pan, so the room
   * stays wide round it) a share of it to the room.
   */
  const route = (audio: AudioContext, voice: AudioNode, pan: number, wet: number): void => {
    if (pan === 0) {
      voice.connect(master!);
    } else {
      const panner = audio.createStereoPanner();
      panner.pan.value = pan;
      voice.connect(panner).connect(master!);
    }
    if (wet > 0 && room) {
      const send = audio.createGain();
      send.gain.value = wet;
      voice.connect(send).connect(room);
    }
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
    osc.connect(gain);
    route(audio, gain, options.pan ?? 0, options.wet ?? ROOM_SEND);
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
    source.connect(filter).connect(gain);
    route(audio, gain, options.pan ?? 0, options.wet ?? ROOM_SEND);
    source.start(start, Math.random() * 0.5);
    source.stop(start + duration + 0.02);
  };

  /** A plucked peg: pitch rises toward the top of the board and with the column. */
  const pluck = (pegId: number, loud: number, essential: boolean): void => {
    if (!pegs[pegId]) return;
    const frequency = note(degreeOf(pegId)) * (1 + (Math.random() - 0.5) * 0.006);
    const pan = panAt(pegId);
    tone(frequency, { type: 'triangle', duration: 0.22, gain: 0.11 * loud, pan }, essential);
    tone(frequency * 2, { type: 'sine', duration: 0.12, gain: 0.04 * loud, pan }, false);
  };

  /** A struck steel bar: inharmonic partials (a free bar's 1 : 2.76 : 5.40), highs dying first. */
  const bell = (frequency: number, pan: number, gain: number): void => {
    tone(frequency, { type: 'sine', duration: 1.1, gain, pan, wet: 0.45 });
    tone(
      frequency * 2.76,
      { type: 'sine', duration: 0.5, gain: gain * 0.45, pan, wet: 0.45 },
      false,
    );
    tone(
      frequency * 5.4,
      { type: 'sine', duration: 0.2, gain: gain * 0.25, pan, wet: 0.45 },
      false,
    );
  };

  const coin = (at = 0, pan = 0, wet = 0.12): void => {
    tone(1568, { type: 'square', at, duration: 0.07, gain: 0.04, pan, wet });
    tone(2093, { type: 'square', at: at + 0.06, duration: 0.18, gain: 0.05, pan, wet });
  };

  // New sockets on the same chip play a rising phrase. Each material
  // keeps its attack. Dense simultaneous chords share one short onset.
  let nextNote = 0;
  const melody = (pegId: number, depth: number) => {
    const audio = ready();
    if (!audio || !depth || audio.currentTime < nextNote) return;
    nextNote = audio.currentTime + 0.065;
    const pan = panAt(pegId);
    const degree = chainDegree(depth);
    tone(note(degree), { type: 'sine', duration: 0.33, gain: 0.105, pan, wet: 0.38 }, false);
    if (depth >= 3)
      tone(
        note(degree - 2),
        { type: 'triangle', at: 0.016, duration: 0.29, gain: 0.056, pan },
        false,
      );
    if (depth >= 5)
      tone(note(degree - 10), { type: 'sine', duration: 0.35, gain: 0.14, pan: pan * 0.35 }, false);
  };

  // Two partials per strike. Optional voices share the contact budget so even
  // a full board cannot queue a wall of long-lived oscillators.
  const strike = (material: NonNullable<ReturnType<typeof materialOf>>, id: number) => {
    const at = materialAttacks[material];
    const pan = panAt(id),
      f = note(degreeOf(id) % 7);
    switch (material) {
      case 'glass':
        tone(f * 2, { type: 'sine', duration: 0.43, gain: 0.092, pan, wet: 0.36 }, false);
        tone(f * 5.16, { at: at[1]!, type: 'sine', duration: 0.17, gain: 0.035, pan }, false);
        break;
      case 'brass':
        tone(f * 0.75, { type: 'triangle', duration: 0.16, gain: 0.13, pan }, false);
        tone(f * 1.53, { at: at[1]!, type: 'sine', duration: 0.28, gain: 0.052, pan }, false);
        break;
      case 'magnet':
        tone(
          130,
          { type: 'sine', glideTo: f, duration: 0.25, attack: 0.009, gain: 0.13, pan },
          false,
        );
        tone(
          134,
          {
            at: at[1]!,
            type: 'sine',
            glideTo: f + 9,
            duration: 0.22,
            attack: 0.009,
            gain: 0.063,
            pan,
          },
          false,
        );
        tone(f, { at: at[2]!, duration: 0.12, gain: 0.055, pan }, false);
        break;
      case 'spring':
        tone(f * 1.5, { glideTo: f * 0.4, duration: 0.105, gain: 0.13, pan }, false);
        tone(f * 0.4, { at: at[1]!, glideTo: f * 1.3, duration: 0.14, gain: 0.1, pan }, false);
        break;
      case 'relic':
        for (const [i, d] of [8, 12, 15].entries())
          tone(
            note(d),
            { type: 'sine', at: at[i]!, duration: 0.48, gain: 0.072, wet: 0.48 },
            false,
          );
        break;
    }
  };

  // A dense volley shares one short phrase. Reserve its voices so the second
  // strike cannot disappear halfway through a paired haptic pattern.
  let nextAccent = 0;
  const playAccent = (event: LedgerEvent) => {
    const cue = impactAccent(event);
    if (!cue) return false;
    const audio = ready();
    if (!audio || audio.currentTime < nextAccent) return true;
    const pan = panAt(
      event.kind === 'guard' ? event.hazardId : 'pegId' in event ? event.pegId : -1,
    );
    // The whole phrase, whatever the motion setting: only the paired vibration is cut to one
    // pulse under reduced motion (haptics.ts), since that is motion felt in the hand.
    const count = cue.at.length;
    nextAccent =
      audio.currentTime + cue.at[count - 1]! + cue.pattern[2 * count - 2]! / 1000 + 0.055;
    for (let i = 0; i < count; i++) {
      const hz = note(cue.degrees[i]!);
      const falling = cue.bend < 0.9;
      tone(hz, {
        at: cue.at[i]!,
        type: cue.wave,
        glideTo: hz * cue.bend,
        pan,
        gain: cue.wave === 'sawtooth' ? 0.052 : i === 0 ? 0.14 : 0.105,
        duration: i === count - 1 ? (falling ? 0.21 : 0.36) : 0.115,
        wet: falling ? 0.07 : 0.32,
      });
    }
    return true;
  };

  const arpeggio = (degrees: readonly number[], gap: number, gain: number, wet = 0.4): void => {
    degrees.forEach((degree, i) =>
      tone(note(degree), { type: 'triangle', at: i * gap, duration: 0.5, gain, wet }),
    );
  };

  // Music keeps its own few voices off the contact budget, so a busy board never thins it and it
  // never swallows a peg hit.
  const playNote = ({ voice, degree, gain: peak, length }: MusicNote, at: number): void => {
    const audio = ready();
    if (!audio || !master) return;
    if (!musicBus) {
      musicBus = audio.createGain();
      musicBus.connect(master);
    }
    const duration = length * STEP;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + (voice === 'pad' ? duration * 0.35 : 0.008));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(musicBus);
    if (voice === 'tick') {
      if (!noiseBuffer) return;
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      source.buffer = noiseBuffer;
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      source.connect(filter).connect(gain);
      source.start(at, Math.random() * 0.5);
      source.stop(at + duration + 0.02);
      return;
    }
    const osc = audio.createOscillator();
    osc.type = voice === 'pluck' || voice === 'bass' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(note(degree), at);
    if (voice === 'heart') osc.frequency.exponentialRampToValueAtTime(42, at + duration);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  };
  const music = createMusic(
    () => (prefs.music === false ? null : (ready()?.currentTime ?? null)),
    playNote,
    (level, seconds) => {
      if (ctx && musicBus) musicBus.gain.setTargetAtTime(level, ctx.currentTime, seconds / 3);
    },
  );

  return {
    music,
    count(rise, weight, last) {
      if (!last) {
        noise({ filter: 'highpass', frequency: 3000, duration: 0.03, gain: 0.12, wet: 0 });
        tone(note(6 + rise), { type: 'triangle', duration: 0.16, gain: 0.11, wet: 0.1 });
        return;
      }
      // The final figure: a weight on a wooden table, and a chord that opens with the score.
      noise({ filter: 'lowpass', frequency: 620, duration: 0.14, gain: 0.16 + 0.2 * weight });
      tone(118, { type: 'sine', glideTo: 46, duration: 0.3, gain: 0.14 + 0.2 * weight });
      const chord = weight > 0.7 ? [0, 2, 4, 7] : weight > 0.35 ? [0, 2, 4] : [0, 2];
      for (const degree of chord)
        tone(note(6 + rise + degree), {
          type: 'triangle',
          at: 0.02 * degree,
          duration: 0.35 + 0.5 * weight,
          gain: 0.08,
          wet: 0.35,
        });
    },
    listen() {
      const audio = ready();
      const from = output;
      if (!audio || !from) return null;
      const tap = audio.createMediaStreamDestination();
      // The player's volume is for their room. A clip is recorded near full level, then limited.
      const lift = audio.createGain();
      lift.gain.value = Math.min(6, 2.2 / Math.max(0.1, prefs.volume));
      const limit = audio.createDynamicsCompressor();
      limit.threshold.value = -5;
      limit.ratio.value = 20;
      limit.attack.value = 0.002;
      from.connect(lift).connect(limit).connect(tap);
      return { track: tap.stream.getAudioTracks()[0]!, stop: () => from.disconnect(lift) };
    },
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
        output = compressor;
        master = ctx.createGain();
        master.connect(compressor);
        // One shared room behind every voice: a fixed cost however busy the drop gets. Its
        // return goes through the master, so volume, mute and the compressor all apply.
        try {
          const convolver = ctx.createConvolver();
          convolver.buffer = roomImpulse(ctx);
          room = ctx.createGain();
          room.channelCount = 1;
          room.channelCountMode = 'explicit';
          const level = ctx.createGain();
          level.gain.value = ROOM_RETURN;
          room.connect(convolver).connect(level).connect(master);
        } catch {
          room = null; // Dry is fine: the room is only a flourish.
        }
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      this.refresh();
      if (ctx.state === 'suspended') void ctx.resume();
    },
    refresh() {
      if (master && ctx)
        master.gain.setTargetAtTime(prefs.sound ? prefs.volume * 0.9 : 0, ctx.currentTime, 0.02);
    },
    event(event, comboDepth = 0) {
      if (playAccent(event)) {
        if (event.kind === 'contact' && event.cash > 0) coin(0.03, panAt(event.pegId));
        return;
      }
      if (event.kind === 'contact' && event.part && !event.passed && !event.hazard)
        melody(event.pegId, comboDepth);
      const material = materialOf(event);
      if (material && event.kind === 'contact') {
        strike(material, event.pegId);
        if (event.cash > 0) coin(0.03, panAt(event.pegId));
        return;
      }
      switch (event.kind) {
        case 'launch':
          noise({ filter: 'lowpass', frequency: 900, duration: 0.08, gain: 0.08, wet: 0.1 });
          tone(196, { type: 'sine', duration: 0.12, gain: 0.08, wet: 0.1 });
          if (event.dive) {
            // Into the twist: a falling rush.
            noise({
              filter: 'bandpass',
              frequency: 2400,
              sweepTo: 300,
              q: 2,
              duration: 0.4,
              gain: 0.12,
              wet: 0.4,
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
              pan: panAt(event.pegId),
            });
          } else if (event.hazard) {
            // The guard or remote mechanism supplies its own response.
            if (!event.guarded) pluck(event.pegId, 0.42, false);
          } else if (event.part === 'blackHole' && event.ops.some((op) => op.kind === 'addMult')) {
            // Caught: a whirl rising round the hole.
            tone(note(5), { type: 'sine', duration: 0.45, gain: 0.1, glideTo: note(12), wet: 0.4 });
            noise({
              filter: 'bandpass',
              frequency: 500,
              sweepTo: 1800,
              q: 4,
              duration: 0.45,
              gain: 0.08,
              wet: 0.4,
            });
          } else {
            pluck(event.pegId, comboDepth ? 0.85 : 1, false);
          }
          if (event.cash > 0) coin(0.03, panAt(event.pegId));
          break;
        case 'pulse':
          pluck(event.pegId, 0.5, false);
          break;
        case 'stamp':
          // A Minimalist peg the PLONKS went round pays at the end: the untouched pin rings once.
          bell(note(degreeOf(event.pegId) + 5), panAt(event.pegId), 0.09);
          if (event.cash > 0) coin(0.05, panAt(event.pegId));
          break;
        case 'warp': {
          // Down into one socket, up out of the other, with a rush between them.
          const from = panAt(event.pegId);
          const to = panAt(event.toPegId);
          tone(note(12), { type: 'sine', duration: 0.16, gain: 0.1, glideTo: note(7), pan: from });
          noise({
            filter: 'bandpass',
            frequency: 3200,
            sweepTo: 700,
            q: 3,
            duration: 0.16,
            gain: 0.07,
            pan: (from + to) / 2,
            wet: 0.5,
          });
          tone(note(7), {
            type: 'sine',
            at: 0.1,
            duration: 0.24,
            gain: 0.11,
            glideTo: note(12),
            pan: to,
            wet: 0.5,
          });
          break;
        }
        case 'shatter': {
          // The glass goes: a bright crack, then shards ringing as they scatter.
          const pan = panAt(event.pegId);
          noise({ filter: 'highpass', frequency: 3200, duration: 0.09, gain: 0.22, pan, wet: 0.3 });
          noise({
            filter: 'bandpass',
            frequency: 5200,
            sweepTo: 2500,
            q: 1.5,
            duration: 0.35,
            gain: 0.06,
            pan,
            wet: 0.4,
          });
          for (let i = 0; i < 5; i++) {
            const spread = Math.max(-0.8, Math.min(0.8, pan + (Math.random() - 0.5) * 0.6));
            tone(
              2600 + Math.random() * 2600,
              {
                type: 'sine',
                at: 0.02 + i * 0.035 + Math.random() * 0.02,
                duration: 0.09,
                gain: 0.03,
                pan: spread,
                wet: 0.4,
              },
              false,
            );
          }
          break;
        }
        case 'cross': {
          // The set piece: the phrase that travels round the band gets the most room.
          const from = event.from === 'left' ? -0.8 : 0.8;
          const rising = event.face === 1;
          const first = rising ? note(7) : note(9);
          // Rails without the twist: the phrase comes back on the note it left with.
          const second = event.straight ? first : rising ? note(9) : note(7);
          noise({
            filter: 'bandpass',
            frequency: 600,
            sweepTo: 3200,
            q: 3,
            duration: 0.35,
            gain: 0.12,
            pan: from,
            wet: 0.5,
          });
          tone(first, { type: 'sine', duration: 0.3, gain: 0.16, pan: from, wet: 0.5 });
          tone(second, {
            type: 'sine',
            at: rhythms.cross.at[1]!,
            duration: 0.45,
            gain: 0.18,
            pan: -from,
            wet: 0.5,
          });
          tone(second * 1.5, {
            type: 'sine',
            at: rhythms.cross.at[1]!,
            duration: 0.4,
            gain: 0.05,
            pan: -from,
            wet: 0.5,
          });
          break;
        }
        case 'wrap':
          // Out at one end, in at the other: one note leaves and its octave arrives.
          tone(note(event.from === 'bottom' ? 2 : 9), {
            type: 'sine',
            duration: 0.22,
            gain: 0.12,
            wet: 0.4,
          });
          tone(note(event.from === 'bottom' ? 9 : 2), {
            type: 'sine',
            at: 0.09,
            duration: 0.3,
            gain: 0.13,
            wet: 0.5,
          });
          break;
        case 'gateFlip':
          tone(event.face === 1 ? 520 : 780, {
            type: 'sine',
            duration: 0.16,
            gain: 0.12,
            glideTo: event.face === 1 ? 780 : 520,
            wet: 0.25,
          });
          break;
        case 'split':
          pluck(event.pegId, 1.2, true);
          tone(note(12), { type: 'triangle', at: 0.05, duration: 0.2, gain: 0.08, wet: 0.3 });
          break;
        case 'stitchCharge':
          tone(note(5), { type: 'sine', duration: 0.18, gain: 0.08, wet: 0.3 });
          break;
        case 'stitchRelease':
          arpeggio([10, 12, 14], 0.04, 0.09, 0.35);
          break;
        case 'verdict':
        case 'upgrade':
          break;
        case 'relic':
          if (event.fusion) {
            tone(note(5), {
              type: 'sine',
              duration: 0.19,
              gain: 0.08,
              pan: -0.55,
              glideTo: note(10),
            });
            tone(note(14), {
              type: 'sine',
              duration: 0.19,
              gain: 0.08,
              pan: 0.55,
              glideTo: note(10),
            });
            bell(note(10), 0, 0.1);
            break;
          }
          if (material === 'relic') {
            strike(material, 0);
            break;
          }
          tone(note(14), { type: 'sine', duration: 0.6, gain: 0.07, wet: 0.45 });
          tone(note(16), { type: 'sine', at: 0.03, duration: 0.5, gain: 0.05, wet: 0.45 });
          break;
        case 'bin': {
          // A clack close to the glass: mostly dry.
          const bin = event.row === 'bottom' ? cabinet.bins : (cabinet.topBins?.bins ?? []);
          const x = ((event.bin + 0.5) / Math.max(1, bin.length)) * cabinet.width;
          noise({
            filter: 'bandpass',
            frequency: 1900,
            q: 2,
            duration: 0.07,
            gain: 0.25,
            pan: panFor(x),
            wet: 0.12,
          });
          // A short body note under the glass clack. Multiplier and jackpot slabs ring lower.
          const heavy = bin[event.bin]?.effect.kind === 'mult' || !!event.jackpotCollected;
          tone(heavy ? 148 : 190, {
            type: 'sine',
            glideTo: heavy ? 74 : 110,
            duration: heavy ? 0.18 : 0.1,
            gain: 0.18,
            pan: panFor(x),
            wet: 0.12,
          });
          // A light rim note answers a heavy catch. The jackpot resolves
          // up another fifth. Optional tails yield to a crowded landing.
          if (event.jackpotCollected) {
            tone(
              note(8),
              {
                type: 'sine',
                at: rhythms.jackpot.at[1]!,
                duration: 0.28,
                gain: 0.095,
                pan: panFor(x),
              },
              false,
            );
            tone(
              note(11),
              {
                type: 'sine',
                at: rhythms.jackpot.at[2]!,
                duration: 0.43,
                gain: 0.09,
                pan: panFor(x),
              },
              false,
            );
          } else if (heavy) {
            tone(
              note(3),
              {
                type: 'triangle',
                at: rhythms.mult.at[1]!,
                duration: 0.19,
                gain: 0.075,
                pan: panFor(x),
              },
              false,
            );
          }
          if (event.cash > 0) coin(rhythms.cash.at[1]!, panFor(x));
          break;
        }
        case 'guard':
        case 'house': // Accents above voice the actual guard or mechanism.
          break;
        case 'fling':
          noise({
            filter: 'highpass',
            frequency: 1800,
            sweepTo: 5000,
            duration: 0.18,
            gain: 0.12,
            wet: 0.25,
          });
          tone(note(12), {
            type: 'triangle',
            duration: 0.15,
            gain: 0.08,
            glideTo: note(15),
            wet: 0.25,
          });
          break;
        case 'eject':
          // The gulp rebounds as the Rift spits the disc out.
          tone(75, { type: 'sine', duration: 0.24, gain: 0.2, glideTo: 220 });
          noise({ filter: 'lowpass', frequency: 300, duration: 0.4, gain: 0.15 });
          break;
        case 'settle':
          this.cue('punch');
          break;
        case 'bandBounce':
          tone(note(5), { type: 'sine', duration: 0.17, gain: 0.12, glideTo: note(17) });
          break;
        case 'transfer': // The initiating peg already has its own impact sound.
        case 'loopRelease':
          // The last flip and the upcoming catcher already have distinct cues.
          break;
        case 'cap':
          // The drop was cut short: the settle that follows is the sound.
          break;
        default: {
          // A new ledger event must choose its sound (or its silence) here.
          const unvoiced: never = event;
          return unvoiced;
        }
      }
    },
    cue(cue) {
      // Interface cues are dry, in the player's hand; verdicts get the room.
      switch (cue) {
        case 'release':
          nextNote = 0;
          nextAccent = 0;
          noise({
            filter: 'bandpass',
            frequency: 2450,
            sweepTo: 950,
            duration: 0.035,
            gain: 0.14,
            wet: 0,
          });
          tone(310, {
            type: 'triangle',
            glideTo: 630,
            at: 0.018,
            duration: 0.085,
            gain: 0.08,
            wet: 0,
          });
          break;
        case 'latch':
          noise({
            filter: 'bandpass',
            frequency: 1800,
            q: 1.8,
            duration: 0.052,
            gain: 0.19,
            wet: 0.04,
          });
          tone(152, { type: 'triangle', glideTo: 62, duration: 0.18, gain: 0.27, wet: 0.04 });
          noise({ filter: 'highpass', frequency: 3100, at: 0.055, duration: 0.048, gain: 0.1 });
          break;
        case 'detent':
          tone(990, { glideTo: 600, duration: 0.038, gain: 0.055, wet: 0 }, false);
          break;
        case 'lock':
        case 'forge': {
          const press = cue === 'forge';
          const at = prefs.reducedMotion ? 0 : press ? 0.12 : 0.19;
          noise({
            filter: 'bandpass',
            frequency: press ? 680 : 1200,
            sweepTo: 2400,
            duration: at + 0.04,
            gain: 0.052,
            wet: 0,
          });
          noise({
            filter: 'bandpass',
            frequency: press ? 1100 : 2300,
            at,
            duration: 0.065,
            gain: 0.22,
            wet: 0.12,
          });
          tone(press ? 182 : 280, { at, glideTo: press ? 64 : 132, duration: 0.17, gain: 0.2 });
          tone(note(press ? 7 : 10), {
            type: 'sine',
            at: at + 0.025,
            duration: 0.36,
            gain: 0.074,
            wet: 0.4,
          });
          break;
        }
        case 'click':
          tone(1200, { type: 'sine', duration: 0.04, gain: 0.05, wet: 0 });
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
            wet: 0,
          });
          break;
        case 'shuffle': {
          // The deck squared, riffled, then three cards dealt, in time with the shelf (cardFlight).
          const swish = (at: number, frequency: number, duration: number, gain: number) =>
            noise({
              filter: 'bandpass',
              frequency,
              sweepTo: frequency * 0.45,
              q: 1.4,
              at,
              duration,
              gain,
              wet: 0,
            });
          coin(0, 0, 0.06);
          if (prefs.reducedMotion) {
            swish(0, 2400, 0.09, 0.07);
            break;
          }
          for (let i = 0; i < 9; i++) swish(0.24 + i * 0.019, 3300 - i * 130, 0.022, 0.055);
          for (let i = 0; i < 3; i++) swish(0.46 + i * 0.075, 2500 + i * 180, 0.08, 0.075);
          break;
        }
        case 'buy':
          coin(0, 0, 0.08);
          break;
        case 'place':
          noise({ filter: 'lowpass', frequency: 700, duration: 0.1, gain: 0.15, wet: 0.1 });
          tone(note(9), { type: 'triangle', at: 0.04, duration: 0.3, gain: 0.12, wet: 0.25 });
          tone(note(11), { type: 'triangle', at: 0.1, duration: 0.35, gain: 0.1, wet: 0.25 });
          break;
        case 'combo':
          // Two notes meet, then ring together an octave up.
          for (const [degree, at] of [
            [5, 0],
            [8, 0.09],
            [10, 0.2],
            [13, 0.2],
          ] as const)
            tone(note(degree), { type: 'triangle', at, duration: 0.7, gain: 0.1, wet: 0.45 });
          break;
        case 'guard':
          // A bolt shoots home on the post, then the hazard's low note lifts to a clear one.
          noise({ filter: 'bandpass', frequency: 1500, sweepTo: 600, duration: 0.07, gain: 0.16 });
          tone(96, { type: 'square', duration: 0.1, gain: 0.07, wet: 0.1 });
          tone(note(3), { type: 'triangle', at: 0.06, duration: 0.34, gain: 0.1, wet: 0.35 });
          tone(note(10), { type: 'triangle', at: 0.16, duration: 0.7, gain: 0.1, wet: 0.45 });
          break;
        case 'deny':
          tone(140, { type: 'sawtooth', duration: 0.18, gain: 0.05, wet: 0 });
          break;
        case 'punch':
          noise({ filter: 'highpass', frequency: 2500, duration: 0.05, gain: 0.3, wet: 0.08 });
          tone(90, { type: 'square', at: 0.01, duration: 0.09, gain: 0.08, wet: 0.08 });
          break;
        case 'clear':
          arpeggio([5, 7, 9, 10], 0.09, 0.12);
          break;
        case 'goal':
          // A desk bell, struck once: a hard click, then two partials ringing in the room.
          noise({ filter: 'highpass', frequency: 5200, duration: 0.018, gain: 0.09 });
          tone(note(14), { type: 'sine', duration: 1.1, gain: 0.15, wet: 0.45 });
          tone(note(14) * 2.76, { type: 'sine', duration: 0.5, gain: 0.05, wet: 0.45 });
          break;
        case 'boss':
          // A drum under a low brass fifth.
          tone(92, { type: 'sine', glideTo: 38, duration: 0.6, gain: 0.34, wet: 0.4 });
          noise({ filter: 'lowpass', frequency: 420, duration: 0.3, gain: 0.2 });
          for (const hz of [98, 147])
            tone(hz, { type: 'sawtooth', at: 0.06, attack: 0.05, duration: 1, gain: 0.05 });
          break;
        case 'miss':
          tone(note(2), { type: 'sine', glideTo: note(0), duration: 0.9, gain: 0.08, wet: 0.5 });
          break;
        case 'win':
          arpeggio([5, 7, 9, 10, 12, 14, 15], 0.1, 0.12, 0.5);
          break;
        case 'lose':
          [9, 7, 6, 4].forEach((degree, i) =>
            tone(note(degree) * 0.94, {
              type: 'triangle',
              at: i * 0.16,
              duration: 0.5,
              gain: 0.1,
              wet: 0.4,
            }),
          );
          break;
        case 'round':
          tone(note(7), { type: 'sine', duration: 0.4, gain: 0.1, wet: 0.4 });
          tone(note(10), { type: 'sine', at: 0.12, duration: 0.6, gain: 0.1, wet: 0.4 });
          break;
        case 'crit':
          // The gold notch: a bright rising chime and a second coin for the extra disc.
          arpeggio([10, 12, 14, 17], rhythms.crit.at[1]!, 0.1, 0.35);
          coin(0.12);
          break;
        case 'nega':
          // A red zone: a low falling buzz, the drop going the wrong way.
          tone(220, { type: 'sawtooth', duration: 0.45, gain: 0.06, glideTo: 82, wet: 0.25 });
          tone(110, {
            type: 'square',
            at: rhythms.nega.at[1]!,
            duration: 0.3,
            gain: 0.04,
            glideTo: 55,
            wet: 0.25,
          });
          break;
        default: {
          const unvoiced: never = cue;
          return unvoiced;
        }
      }
    },
  };
}
