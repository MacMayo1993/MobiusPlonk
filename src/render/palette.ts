import type { Face, HazardId, PartId, StampId } from '../core/index.ts';

/** Colours from the design document's art direction. Presentation-only. */
export const PALETTE = {
  brass: 0xd4a94f,
  cobalt: 0x1f5ae0,
  vermilion: 0xe8431f,
  /** Money and "go": the cash bins, open sockets. */
  mint: 0x179a62,
  /** The cabinet's frame: pale enamel (GDD §8). */
  enamel: 0xf2ead9,
  /** The room the cabinet stands in. */
  room: 0xe8e1d3,
  /** Printing ink: the markings on the glass, rail grooves, the tunnel's frames. */
  ink: 0x272a33,
  /** Brass light, for flashes. */
  spark: 0xf0b445,
  /** A struck brass peg's flare: hotter and deeper than `spark`, so it reads on pale glass. */
  flare: 0xff8a00,
} as const;

/** Face colours as surfaces, indexed by `Face`. */
export const FACE_COLORS: Readonly<Record<Face, number>> = {
  0: PALETTE.cobalt,
  1: PALETTE.vermilion,
};

/** Face colours for trails, washes and flashes: a little brighter than the enamel. */
export const FACE_GLOW: Readonly<Record<Face, number>> = { 0: 0x3d7bff, 1: 0xff5a36 };

/** Enamel colours of the parts: distinct hues that read on the glass and on paper cards. */
export const PART_COLORS: Record<PartId, number> = {
  mint: 0x2fc98a,
  furnace: 0xff5a24,
  seamMagnet: 0xb44dff,
  parityAmplifier: 0xffa514,
  splitterPrism: 0x34c6f4,
  brassBumper: 0xc9973a,
  chiralBumper: 0xe0559b,
  inverterGate: 0x13b3a2,
  oneSidedPeg: PALETTE.vermilion,
  chainBell: 0xf5d03b,
  ledgerPeg: 0x7ccf3a,
  scalingCore: 0xe0244f,
  stitchPair: 0x4a6cff,
  vaneMagnet: 0xf032c8,
  /** The accretion glow; the hole itself is drawn black. */
  turnstile: 0x13a48c,
  springCup: 0x448dc5,
  escrowPeg: 0xecab43,
  bankShot: 0xe55a8e,
  blackHole: 0x7b4dff,
  abacusPeg: 0x3aa0ff,
  tallyPeg: 0x1e88b8,
  plumbBob: 0x6c8aa8,
  keystone: 0xa38f6a,
  ballast: 0x5b6472,
  emberPeg: 0xff7a1a,
  climber: 0xff8fa3,
  lantern: 0xffc94a,
  evenPeg: 0xff6f91,
  oddPeg: 0x4fc3f7,
  mobiusKnot: 0x2ee6d6,
  antipode: 0xd94cff,
  glassPeg: 0xb8f1ff,
  duskLamp: 0xc26a2e,
  fusePeg: 0xff3b3b,
  echoChamber: 0x7fd1c7,
  relay: 0x5ad16b,
  tracingPeg: 0x9cc3ff,
  mirrorPeg: 0xd8dde6,
  crucible: 0xb3471d,
  sugarPeg: 0xffd1e8,
  tollPeg: 0x8e9b3a,
  twoFacedPeg: 0xc04dbf,
  wormholePair: 0x3b358f,
  quotientPeg: 0x26c281,
  shadowPeg: 0x3a3a48,
};

/** Stamps (core/content/stamps.ts): luminous seal ring & foot-collar colours on dark glass. */
export const STAMP_COLORS: Record<StampId, number> = {
  foil: 0x7cd4ff,
  lacquer: 0xff6250,
  gilt: 0xffd95a,
  goldLeaf: 0xf2c444,
  echoSeal: 0xc285ff,
  steel: 0xb8cde4,
};

/** Hazards the house plants (core/content/hazards.ts): the colour each flares and glows in. */
export const HAZARD_COLORS: Record<HazardId, number> = {
  rift: 0xd0122f,
  rustPeg: 0xb4561e,
  leechPeg: 0x86b51f,
};

/** A hazard peg's post, as a tint over the brass, and its jewel. */
export const HAZARD_LOOKS: Record<
  Exclude<HazardId, 'rift'>,
  { readonly post: readonly [number, number, number]; readonly jewel: number }
> = {
  rustPeg: { post: [0.62, 0.34, 0.22], jewel: 0x7a3216 },
  leechPeg: { post: [0.55, 0.66, 0.3], jewel: 0x7fae17 },
};

/**
 * A plain peg is a nickel steel pin, so the field reads as instrument hardware rather than as a
 * lattice of brass beads. A peg carrying a part (or a hazard, whose corroded tints are mixed
 * against metal) is tinted back to brass per instance, as a multiple of `PIN_STEEL`, so what is
 * installed on the board stands out from what is merely part of it.
 */
export const PIN_STEEL = 0xb0b4bc;
export const PIN_BRASS: readonly [number, number, number] = [1.13, 0.87, 0.44];

/** The dark heart of a Black Hole or a Rift. */
export const HOLE_BLACK = 0x0c0c12;

/**
 * Chip finishes for the Mint's tiers, lowest first (core/content/mint.ts `TIERS`). The faces
 * stay cobalt and vermilion, because the face is the rules; a tier shows in the bezel metal
 * and the ring inlaid in each face. Gem tiers light their ring.
 */
export interface ChipFinish {
  /** Bezel metal. */
  readonly metal: number;
  readonly roughness: number;
  /** Ring inlaid in the face, as CSS: one colour, or two for a ring that turns over. */
  readonly ring: readonly string[];
  /** Light from the ring and bezel (gem tiers). */
  readonly glow: number;
  /** Both faces and the edge painted this colour instead of cobalt and vermilion. */
  readonly solid?: string;
}

export function mintFinish(tier: number, skin: 'aurora' | 'porcelain' | null): number {
  return skin === 'aurora'
    ? TIER_FINISHES.length - 2
    : skin === 'porcelain'
      ? TIER_FINISHES.length - 1
      : tier;
}
export const TIER_FINISHES: readonly ChipFinish[] = [
  { metal: 0xb06a3b, roughness: 0.5, ring: ['#d08a52'], glow: 0 }, // bronze
  { metal: 0xd9dee6, roughness: 0.32, ring: ['#eef2f7'], glow: 0 }, // silver
  { metal: 0xf0bd45, roughness: 0.3, ring: ['#ffd66b'], glow: 0.05 }, // gold
  { metal: 0x8fa2c8, roughness: 0.25, ring: ['#3f7bff'], glow: 0.35 }, // sapphire
  { metal: 0xc9a0a0, roughness: 0.25, ring: ['#ff3157'], glow: 0.35 }, // ruby
  { metal: 0xb7a3d6, roughness: 0.25, ring: ['#b06bff'], glow: 0.4 }, // amethyst
  { metal: 0x9fc9b0, roughness: 0.25, ring: ['#25d47c'], glow: 0.4 }, // emerald
  { metal: 0xf4f8ff, roughness: 0.12, ring: ['#e9fbff'], glow: 0.6 }, // diamond
  { metal: 0x2a2f3a, roughness: 0.15, ring: ['#4d8dff', '#ff6a3d'], glow: 0.7 }, // möbius
  { metal: 0x355b56, roughness: 0.21, ring: ['#41e6b5', '#a883ef'], glow: 0.46 },
  { metal: 0xf3eee4, roughness: 0.16, ring: ['#fff8ea', '#2345ad'], glow: 0.17 },
];

/**
 * A negadisc (a drop stopped in a red zone of the drop meter): solid black, faces, edge and
 * bezel, with only a thin crimson ring, so it reads as a hole in the board's colours. Not a
 * Mint tier: its finish index is `NEGA_FINISH`.
 */
export const NEGA_FINISH = -2;
export const NEGADISC_FINISH: ChipFinish = {
  metal: 0x101013,
  roughness: 0.35,
  ring: ['#d0122f'],
  glow: 0.25,
  solid: '#0b0b0e',
};

/**
 * The drop meter's zones. Red is a deep crimson, well apart from vermilion, which is a face.
 * Gold is the crit notch.
 */
export const METER_COLORS = {
  crit: 0xf2b01e,
  red: 0xc8102e,
} as const;

/** The same finishes as CSS, for the rack. */
export const TIER_CSS: readonly { readonly metal: string; readonly ring: string }[] =
  TIER_FINISHES.map((finish) => ({
    metal: `#${finish.metal.toString(16).padStart(6, '0')}`,
    ring:
      finish.ring.length > 1
        ? `conic-gradient(${finish.ring[0]} 0 50%, ${finish.ring[1]} 50% 100%)`
        : finish.ring[0]!,
  }));
