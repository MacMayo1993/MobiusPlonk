/**
 * The visual upgrades under trial: five techniques, three designs each, chosen one per
 * technique. `null` is the game as it ships. Nothing here reaches the simulation.
 */
export const TECHNIQUES = {
  instancing: {
    label: 'Instancing',
    variants: {
      compass: {
        name: 'Compass field',
        note: 'Brass needles in the glass swing round each PLÖNK as it falls.',
      },
      geyser: {
        name: 'Coin geyser',
        note: 'A catcher throws up struck coins when a PLÖNK lands. Cash and jackpots throw more.',
      },
      bowlers: {
        name: 'Falling bowlers',
        note: 'Bowler hats hang in the sky and turn over when a PLÖNK crosses the seam.',
      },
    },
  },
  texture: {
    label: 'PBR textures',
    variants: {
      reeded: {
        name: 'Reeded glass',
        note: 'Upright flutes in the board bend the band behind it into stripes.',
      },
      guilloche: {
        name: 'Guilloché',
        note: 'Rose-engine engraving under the glass, like a watch dial.',
      },
      hammered: {
        name: 'Hammered',
        note: 'Hand-planished dimples in the glass, brass and case.',
      },
    },
  },
  coat: {
    label: 'Clear coat',
    variants: {
      piano: {
        name: 'Piano lacquer',
        note: 'A deep, mirror-sharp coat on chips, jewels and case.',
      },
      pearl: {
        name: 'Pearl',
        note: 'A thin film that shifts color with the angle, on chips, jewels and cover glass.',
      },
      flake: {
        name: 'Candy flake',
        note: 'Metal flake under a smooth coat. It sparkles as the board sways.',
      },
    },
  },
  grade: {
    label: 'Color grade',
    variants: {
      gallery: {
        name: 'Gallery',
        note: 'A soft film curve, with shadows and lights tinted from each level’s painting.',
      },
      technicolor: {
        name: 'Three-strip',
        note: 'Rich dyes: deeper cobalt and vermilion, creamy whites.',
      },
      nocturne: {
        name: 'Nocturne',
        note: 'Low light, blue-green shadows and brass highlights.',
      },
    },
  },
  shafts: {
    label: 'Light shafts',
    variants: {
      catcher: {
        name: 'Catcher beam',
        note: 'A shaft falls on the catcher a PLÖNK lands in. Rising PLÖNKs are lit from below.',
      },
      window: {
        name: 'Window light',
        note: 'Sun through a tall window crosses the board, and floods it when you make the goal.',
      },
      seam: {
        name: 'Seam fan',
        note: 'Rays spread from both rail mouths on a crossing, in the two face colours.',
      },
    },
  },
} as const;

export type Technique = keyof typeof TECHNIQUES;
export type Variant<T extends Technique> = keyof (typeof TECHNIQUES)[T]['variants'] & string;
export type Look = { readonly [T in Technique]: Variant<T> | null };

export const TECHNIQUE_IDS = Object.keys(TECHNIQUES) as readonly Technique[];

/** The game as it ships. */
export const PLAIN: Look = {
  instancing: null,
  texture: null,
  coat: null,
  grade: null,
  shafts: null,
};

/** The set that reads best together and costs least. */
export const SUGGESTED: Look = {
  instancing: 'compass',
  texture: 'reeded',
  coat: 'pearl',
  grade: 'gallery',
  shafts: 'catcher',
};

export function variantsOf(technique: Technique): readonly string[] {
  return Object.keys(TECHNIQUES[technique].variants);
}

export function describeVariant(technique: Technique, id: string): { name: string; note: string } {
  const variants: Readonly<Record<string, { name: string; note: string }>> =
    TECHNIQUES[technique].variants;
  return variants[id]!;
}

/** `coat:pearl,grade:gallery`. The plain look is the empty string. */
export function formatLook(look: Look): string {
  return TECHNIQUE_IDS.flatMap((id) => (look[id] ? [`${id}:${look[id]}`] : [])).join(',');
}

/** Read a look back, dropping anything this build doesn't know. */
export function parseLook(text: string | null | undefined): Look {
  const look: Record<Technique, string | null> = { ...PLAIN };
  for (const pair of (text ?? '').split(',')) {
    const [technique, variant] = pair.split(':') as [Technique, string | undefined];
    if (TECHNIQUE_IDS.includes(technique) && variant && variantsOf(technique).includes(variant))
      look[technique] = variant;
  }
  return look as Look;
}
