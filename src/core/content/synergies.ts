import type { PartId } from './parts.ts';

export const PAIR_RULES = {
  quasar: {
    name: 'Quasar',
    a: 'supernovaPeg',
    b: 'blackHole',
    color: 0x947bff,
    detail:
      'Hits around the Black Hole charge Supernova. At 400, both sockets pulse and the PLONK earns the landing bonus. Once per drop.',
  },
  slingshot: {
    name: 'Slingshot',
    a: 'rubberBandPeg',
    b: 'springCup',
    color: 0x38dfeb,
    detail: 'Band rebounds and Spring Cup releases launch the PLONK across the board.',
  },
  screenPrint: {
    name: 'Screen Print',
    a: 'wetPaintPeg',
    b: 'stencilPeg',
    color: 0x26d2a4,
    detail:
      'The first scoring special hit on dry paint repeats its positive score effects once per drop. Prints and cash stay single.',
  },
  bloodline: {
    name: 'Bloodline',
    a: 'vampirePeg',
    b: 'inheritancePeg',
    color: 0xf34c6a,
    detail:
      'Every child of a PLONK that steals base gets a copy of the stolen base. Children cannot pass the same gift on.',
  },
  hall: {
    name: 'Hall of Mirrors',
    a: 'mirrorPeg',
    b: 'tracingPeg',
    color: 0xda89ff,
    detail:
      'Hit either peg to alternate between Mirror and Tracing. The first hit uses the peg you struck.',
  },
  molten: {
    name: 'Molten Glass',
    a: 'furnace',
    b: 'glassPeg',
    color: 0xff8b3a,
    detail: 'When the Glass shatters it releases a double-strength pulse to the surrounding pegs.',
  },
} as const satisfies Record<
  string,
  { name: string; a: PartId; b: PartId; color: number; detail: string }
>;
export type Synergy = keyof typeof PAIR_RULES;
export const PAIR_IDS = Object.keys(PAIR_RULES) as Synergy[];
export const PAIR_EFFECT = { launch: 550, moltenPulseMilli: 2000 };
