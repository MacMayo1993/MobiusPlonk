import type { Cabinet, Peg } from '../cabinet.ts';
import type { Face } from '../events.ts';

/** What every scoring hook can do. */
export interface ScoreContext {
  addChips(chips: number): void;
  addMult(milli: number): void;
  mulMult(factorMilli: number): void;
}

/** Read-only facts about the disc involved. */
export interface DiscFacts {
  readonly id: number;
  readonly face: Face;
  readonly physicalCrossings: number;
  readonly gateFlips: number;
  /** Times the disc was turned over, by a gate or by rails that twist. */
  readonly faceChanges: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  /** 1 if this disc falls toward larger y, -1 if it rises. "Upward" for a part means -gravityDir. */
  readonly gravityDir: 1 | -1;
  /** Whole rows a rising disc has climbed from the lowest point it reached (0 while falling). */
  readonly risen: number;
}

interface RunFacts {
  /** Run cash before this hit, including cash earned earlier in this drop. */
  readonly wallet: number;
  readonly roundsCleared: number;
  /** Scoring contacts so far this drop, including the current one. */
  readonly contacts: number;
  /** Installed parts on the pegs adjacent to this one. */
  readonly neighbourParts: number;
  /** This is the last drop of the round. */
  readonly lastDrop: boolean;
}

/** A disc touched this part directly. Full capabilities. */
export interface ContactContext extends ScoreContext, RunFacts {
  chargeJackpot(): void;
  readonly cabinet: Cabinet;
  readonly disc: DiscFacts;
  readonly peg: Peg;
  /** This contact caught the disc in a Black Hole's orbit (its first reach of that hole). */
  readonly captured: boolean;
  readonly pegMemory: number;
  setPegMemory(value: number): void;
  chargeBankShot(): void;
  /** True only on a new physical catch by this cup. */
  holdSpring(): boolean;
  /** The way the peg's arrow points, as a unit vector (a Vane Magnet); (0, 0) for other pegs. */
  readonly facing: { readonly x: number; readonly y: number };
  /** Draw from the drop's gameplay stream. */
  random(): number;
  addCash(cash: number): void;
  setVelocity(vx: number, vy: number): void;
  /** True only for an actual gate flip, never a replay or a locked chip. */
  flipFace(): boolean;
  /** Request an opposite-face twin. The simulation enforces once per prism per drop and the live-disc cap. */
  spawnTwin(): void;
  pulseNeighbours(strengthMilli: number): void;
  /** Make the disc's gravity this strong (thousandths of normal) for the rest of the drop. */
  weigh(gravityMilli: number): void;
  /** The next part this disc hits, on another peg, scores twice. */
  echoNext(): void;
  /** Fire the peg just past this one along the disc's gravity, as a full-strength pulse. */
  relay(): void;
  /** Send the disc out of this peg's linked socket (a Wormhole Pair), once per disc and pair. */
  warp(): void;
  /** This part breaks: it plays as a plain peg for the rest of the drop and is then removed. */
  shatter(): void;
  /** Score a plain hit using the face read by this behaviour (opposite for a Mirror Peg). */
  plainHit(face: Face): void;
  /** Charge this Stitch socket for this disc (no effect if already charged). */
  stitchCharge(): boolean;
  /** True if this contact completes a charged pair: partner socket, physically crossed since, vermilion, first time. */
  stitchRelease(): boolean;
}

/**
 * A part was fired by a neighbour's pulse. Score only: a pulse cannot move a disc, pay cash,
 * charge a Stitch or spawn a twin (GDD §6). The type enforces it.
 */
export interface PulseContext extends ScoreContext, RunFacts {
  readonly disc: DiscFacts;
  readonly peg: Peg;
  readonly strengthMilli: number;
  /** The pulsed peg's memory (read-only: a pulse never changes a part). */
  readonly pegMemory: number;
}

/** A relic reacting to an event. */
export interface RelicContext extends ScoreContext {
  readonly disc: DiscFacts;
  /** Scoring contacts so far this drop, including the current one. */
  readonly contacts: number;
  /** The card's frame, counted from the left from 0 (rules/gallery.ts). */
  readonly slot: number;
  /**
   * The way the gallery is being read: +1 left to right (a blue chip), −1 right to left (red).
   * `slot + step` is the card read next; `slot − step` the card read just before.
   */
  readonly step: 1 | -1;
  addCash(cash: number): void;
}
