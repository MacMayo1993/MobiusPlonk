import type { Face, HazardId, PartId, StampId } from '../core/index.ts';

/** Colours from the design document's art direction. Presentation-only. */
export const PALETTE = {
  brass: 0xc19f66,
  cobalt: 0x437bb3,
  vermilion: 0xb85637,
  /** Money and "go": the cash bins, open sockets. */
  mint: 0x638f3a,
  /** The cabinet's frame: pale enamel (GDD §8). */
  enamel: 0xf2ead9,
  /** The room the cabinet stands in. */
  room: 0xe8e1d3,
  /** Printing ink: the markings on the glass, rail grooves, the tunnel's frames. */
  ink: 0x272a33,
  /** Brass light, for flashes. */
  spark: 0xe2b873,
} as const;

/** Face colours as surfaces, indexed by `Face`. */
export const FACE_COLORS: Readonly<Record<Face, number>> = {
  0: PALETTE.cobalt,
  1: PALETTE.vermilion,
};

/** Face colours for trails, washes and flashes: a little brighter than the enamel. */
export const FACE_GLOW: Readonly<Record<Face, number>> = { 0: 0x6da8d9, 1: 0xd9815e };

/** Enamel colours of the parts: distinct hues that read on the glass and on paper cards. */
export const PART_COLORS: Record<PartId, number> = {
  mint: 0x6bc195,
  furnace: 0xdc7a5e,
  seamMagnet: 0x9a7db6,
  parityAmplifier: 0xe9af68,
  splitterPrism: 0x6ac2e3,
  brassBumper: 0xbf9a5b,
  chiralBumper: 0xc67097,
  inverterGate: 0x50aea0,
  oneSidedPeg: PALETTE.vermilion,
  chainBell: 0xe5ce79,
  ledgerPeg: 0x94c774,
  scalingCore: 0xbd5862,
  stitchPair: 0x5e79cb,
  vaneMagnet: 0xb87ea6,
  /** The accretion glow; the hole itself is drawn black. */
  turnstile: 0x489f8c,
  springCup: 0x568cb8,
  escrowPeg: 0xdeb06e,
  bankShot: 0xcb7390,
  blackHole: 0x776bc1,
  abacusPeg: 0x65a1de,
  tallyPeg: 0x4286ab,
  plumbBob: 0x6c8aa8,
  keystone: 0xa38f6a,
  ballast: 0x5b6472,
  emberPeg: 0xe28e60,
  climber: 0xed9ca8,
  lantern: 0xedc97c,
  evenPeg: 0xe38798,
  oddPeg: 0x73c0e6,
  mobiusKnot: 0x76ded2,
  antipode: 0xb087bd,
  glassPeg: 0xabe3f1,
  duskLamp: 0xb3734c,
  fusePeg: 0xd56e65,
  echoChamber: 0x86d0c6,
  relay: 0x82c888,
  tracingPeg: 0xa2c3f6,
  mirrorPeg: 0xd8dde6,
  crucible: 0xa0573e,
  sugarPeg: 0xffd1e8,
  tollPeg: 0x8f9956,
  twoFacedPeg: 0xa270a0,
  wormholePair: 0x3c3d7a,
  quotientPeg: 0x65ba8d,
  jackpotPeg: 0x5d90d2,
  shadowPeg: 0x3a3a48,
  monolith: 0x4e5285,
  ouroboros: 0x3e9e8c,
  bellows: 0xd48342,
  debtCollector: 0x9e3e58,
  pendulumWeight: 0xc9a34a,
};

/** Styles (core/content/stamps.ts): luminous seal ring & foot-collar colours on dark glass. */
export const STAMP_COLORS: Record<StampId, number> = {
  nonEuclidean: 0x8fc9b0,
  euclidean: 0x8dd2f5,
  surreal: 0xf08cb4,
  abstract: 0xff9a5c,
  renaissance: 0xe6c779,
  fractal: 0xb498d4,
  minimalist: 0xe8e4da,
};

/** Hazards the house plants (core/content/hazards.ts): the colour each flares and glows in. */
export const HAZARD_COLORS: Record<HazardId, number> = {
  rift: 0x8b262f,
  toll: 0xc29750,
  wetInk: 0x8d799f,
  crowdGate: 0xca7351,
  shutter: 0x63959e,
  counterweight: 0xb8956f,
  rustPeg: 0xa4613f,
  leechPeg: 0x90b05f,
};

/** A hazard peg's post, as a tint over the brass, and its jewel. */
export const HAZARD_LOOKS: Record<
  Exclude<HazardId, 'rift'>,
  { readonly post: readonly [number, number, number]; readonly jewel: number }
> = {
  toll: { post: [0.65, 0.59, 0.5], jewel: 0xc29750 },
  wetInk: { post: [0.65, 0.59, 0.5], jewel: 0x8d799f },
  crowdGate: { post: [0.65, 0.59, 0.5], jewel: 0xca7351 },
  shutter: { post: [0.65, 0.59, 0.5], jewel: 0x63959e },
  counterweight: { post: [0.65, 0.59, 0.5], jewel: 0xb8956f },
  rustPeg: { post: [0.62, 0.34, 0.22], jewel: 0x723924 },
  leechPeg: { post: [0.55, 0.66, 0.3], jewel: 0x89a959 },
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
 * carry a polarity stripe around a die struck in the tier's colour.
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
  const variant = skin === 'aurora' ? 1 : skin === 'porcelain' ? 2 : 0;
  return tier + variant * BASE_FINISHES.length;
}
const BASE_FINISHES: readonly ChipFinish[] = [
  { metal: 0xa76f4c, roughness: 0.5, ring: ['#c68f65'], glow: 0 }, // bronze
  { metal: 0xd9dee6, roughness: 0.32, ring: ['#bbc4d4'], glow: 0 }, // silver
  { metal: 0xe3c076, roughness: 0.3, ring: ['#edd088'], glow: 0.05 }, // gold
  { metal: 0x8fa2c8, roughness: 0.25, ring: ['#5c83d1'], glow: 0.35 }, // sapphire
  { metal: 0xc9a0a0, roughness: 0.25, ring: ['#d36c72'], glow: 0.35 }, // ruby
  { metal: 0xb7a3d4, roughness: 0.25, ring: ['#a088c3'], glow: 0.4 }, // amethyst
  { metal: 0x9fc9b0, roughness: 0.25, ring: ['#72c991'], glow: 0.4 }, // emerald
  { metal: 0xf4f8ff, roughness: 0.12, ring: ['#93dff2'], glow: 0.6 }, // diamond
  { metal: 0x2a2f3a, roughness: 0.15, ring: ['#77d8cf', '#d0fff3'], glow: 0.7 }, // möbius
];

const trims = [
  null,
  { metal: 0x355b56, enamel: '#a28fcc', roughness: 0.21 },
  { metal: 0xf3eee4, enamel: '#334d8e', roughness: 0.16 },
] as const;
export const TIER_FINISHES = trims.flatMap((trim) =>
  BASE_FINISHES.map((base, tier) => ({
    ...base,
    tier,
    metal: trim?.metal ?? base.metal,
    roughness: trim?.roughness ?? base.roughness,
    trim: trim?.enamel ?? null,
    colour: Number.parseInt(base.ring[0]!.slice(1), 16),
  })),
);

export function mintTrailColour(finish: number | string | undefined): number | undefined {
  return typeof finish === 'number' ? TIER_FINISHES[finish]?.colour : undefined;
}

export function chipTrailColour(face: Face, finish: number | string | undefined): number {
  if (finish === PURPLE_FINISH) return 0xb87cff;
  return mintTrailColour(finish) ?? FACE_GLOW[face];
}

/**
 * A negadisc (a drop stopped in a red zone of the drop meter): solid black, faces, edge and
 * bezel, with only a thin crimson ring, so it reads as a hole in the board's colours. Not a
 * Mint tier: its finish index is `NEGA_FINISH`.
 */
export const NEGA_FINISH = -2;
export const NEGADISC_FINISH: ChipFinish = {
  metal: 0x101013,
  roughness: 0.35,
  ring: ['#8b262f'],
  glow: 0.25,
  solid: '#0b0b0e',
};

/**
 * A fused Purple PLONK (born when a blue and red PLONK collide under Violet Fusion): royal
 * amethyst enamel on both faces behind an antique gold bezel with a luminous violet rim glow.
 */
export const PURPLE_FINISH = -3;
export const PURPLE_DISC_FINISH: ChipFinish = {
  metal: 0xd4ae62,
  roughness: 0.24,
  ring: ['#d6a6ff', '#a85cf5'],
  glow: 0.55,
  solid: '#6f3aa8',
};

/**
 * The drop meter's zones. Red is a deep crimson, well apart from vermilion, which is a face.
 * Gold is the crit notch.
 */
export const METER_COLORS = {
  crit: 0xdfb459,
  red: 0x8b262f,
  void: 0x0b0b0e,
} as const;
