/** House visitors have their own rounds so an existing boss or Hard Closing never gets replaced. */
export const VISITORS = {
  bookmaker: {
    name: 'The Bookmaker',
    text: 'The house bets on your best paying column from the previous drop. Land there and lose 30% of mult. Dodge it for $2.',
  },
  curator: {
    name: 'The Curator',
    text: 'Two gallery cards sit out each drop. The covers move one frame after every launch.',
  },
  cartographer: {
    name: 'The Cartographer',
    text: 'Land in the two marked columns in order, from either row. Until the route is complete, lose 20% of mult on drops that make no progress.',
  },
  collector: {
    name: 'The Collector',
    text: 'Your highest scoring installed peg from the last drop becomes plain for one drop. Its partner rests too.',
  },
  illusionist: {
    name: 'The Illusionist',
    text: 'Top and bottom catcher rewards trade places on every second drop. Watch the printed rewards.',
  },
  mimic: {
    name: 'The Mimic',
    text: 'The largest scoring event from the last drop comes back as a deduction, capped at 35% of this drop.',
  },
  mathematician: {
    name: 'The Mathematician',
    text: 'Finish with 10 to 100 PLONKS per unit of mult. Outside that range you lose 25% of mult.',
  },
  auctioneer: {
    name: 'The Auctioneer',
    text: 'The house takes 25% of mult. Buy a one-drop pass or a premium pass that also adds 25% mult. Prices rise with each drop in a stage.',
  },
} as const;
export type Visitor = keyof typeof VISITORS;
export const VISITOR_IDS = Object.keys(VISITORS) as Visitor[];
export const MACHINES = {
  pendulum: {
    name: 'Pendulum',
    text: 'The brass weight sweeps across the board, knocking chips sideways.',
  },
  horizon: { name: 'Event Horizon', text: 'The pulsing circle pulls chips toward its center.' },
  guillotine: { name: 'Guillotine', text: 'The sliding glass blade reflects approaching chips.' },
  eclipse: {
    name: 'Eclipse',
    text: 'Special pegs inside the moving shadow become plain until it passes.',
  },
  compass: {
    name: 'Compass',
    text: 'Inside the dial, a rotating force pushes chips along the needle.',
  },
  entropy: {
    name: 'Entropy',
    text: 'The stain spreads, halving direct peg rewards inside it. Strike the brass center to clear it for this drop.',
  },
} as const;
export type Machine = keyof typeof MACHINES;
export const MACHINE_IDS = Object.keys(MACHINES) as Machine[];
export const PLANS = {
  incline: {
    name: 'Inclined Plane',
    price: 3,
    text: 'Slide down a straight ramp and leave at speed.',
  },
  spiral: {
    name: 'Archimedes’ Spiral',
    price: 5,
    text: 'Wind around the inlet and accelerate toward the exit.',
  },
  parallel: {
    name: 'Parallel Lines',
    price: 4,
    text: 'A glass channel carries chips in either direction.',
  },
  parabola: {
    name: 'Parabola',
    price: 4,
    text: 'Arc over intervening pegs and dive toward the exit.',
  },
  vesica: {
    name: 'Vesica Piscis',
    price: 4,
    text: 'Two overlapping wells pull each chip toward their shared center for up to one second.',
  },
  bisector: {
    name: 'Bisector',
    price: 4,
    text: 'Funnel chips to the exit, kicking left then right on alternate uses.',
  },
  tangent: {
    name: 'Tangent',
    price: 3,
    text: 'Slide to the exit and kick toward its nearer rail.',
  },
  strip: {
    name: 'Möbius Strip',
    price: 6,
    text: 'Ride an inner twist and invert gravity at the exit. No rail bonus.',
  },
} as const;
export type PlanId = keyof typeof PLANS;
export const PLAN_IDS = Object.keys(PLANS) as PlanId[];
export const DRAWING = {
  slots: 2,
  life: 3,
  reach: 340,
  entry: 34,
  lensReach: 155,
  lensRatio: 0.72,
  lensSeconds: 1,
};
export const HOUSE_RULES = {
  firstRound: 3,
  firstVisitor: 4,
  secondVisitor: 8,
  interval: 5,
  bookTax: 700,
  dodge: 2,
  mapTax: 800,
  mimicLimit: 350,
  balanceTax: 750,
  lowRatio: 10,
  highRatio: 100,
  auctionTax: 750,
  premium: 1250,
  bid: 3,
  premiumExtra: 4,
};
export const MOTION = {
  period: 360,
  sweep: 160,
  blade: 68,
  bob: 24,
  well: 102,
  needle: 120,
  shadow: 86,
  pressure: 1140,
  rebound: 360,
  spreadTicks: 7,
  spreadMax: 210,
};
