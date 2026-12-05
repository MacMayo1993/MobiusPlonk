import type { DiscId, PartId, RelicId } from '../core/index.ts';

export type WorkshopItem = PartId | RelicId | DiscId;
type Plate = { body: string; cuts?: string; engraving?: string; enamel: string };

// Die outlines, pierced openings, and inset lines in a common 64-unit die.
const dies = {
  mint: {
    body: 'M32 5 54 18 54 44 32 57 10 44 10 18Z',
    engraving: 'M19 39V23L26 31 32 21 39 31 45 23V39 M21 44H43',
    enamel: '#52b989',
  },
  furnace: {
    body: 'M12 52 14 28 23 20 23 10 31 17 39 5 43 22 51 31 51 52Z',
    cuts: 'M24 44Q19 35 30 25Q31 34 36 30Q45 40 37 44Z',
    engraving: 'M17 48H47',
    enamel: '#dd6338',
  },
  seamMagnet: {
    body: 'M11 10H24V33Q32 46 40 33V10H53V34Q52 56 32 56Q12 55 11 34Z',
    engraving: 'M12 22H23 M41 22H52',
    enamel: '#5789bd',
  },
  parityAmplifier: {
    body: 'M7 24H18L39 10V53L18 39H7Z M45 19Q59 31 45 45L42 41Q51 32 42 24Z',
    engraving: 'M19 25V38 M32 21V42',
    enamel: '#9e79bc',
  },
  splitterPrism: {
    body: 'M32 6 58 49 32 56 6 49Z',
    engraving: 'M32 8 22 44 7 49 M22 44 57 49 M22 44 32 55',
    enamel: '#7bc9d8',
  },
  brassBumper: {
    body: 'M9 32Q11 10 32 10Q53 10 55 32L49 43H15Z M20 45H44V53H20Z',
    engraving: 'M14 31Q20 17 29 17 M17 37H48',
    enamel: '#dbac47',
  },
  chiralBumper: {
    body: 'M5 36 19 14 32 27 45 14 59 36 45 50 32 37 19 50Z',
    engraving: 'M12 34 20 23 29 31 M35 34 45 24 53 35',
    enamel: '#df7c5e',
  },
  inverterGate: {
    body: 'M9 53V18L21 9H43L55 18V53H44V23H20V53Z',
    engraving: 'M16 17H47 M25 34H39L34 29 M39 42H25L30 47',
    enamel: '#a08dcb',
  },
  oneSidedPeg: {
    body: 'M32 7A25 25 0 1 1 31.9 7Z',
    cuts: 'M32 17A15 15 0 0 0 32 47Z',
    engraving: 'M39 18Q52 29 42 42',
    enamel: '#ec8a69',
  },
  chainBell: {
    body: 'M25 12Q25 4 32 4Q39 4 39 12Q48 17 47 31Q47 38 54 43V47H10V43Q17 37 17 31Q16 17 25 12Z M26 50H38Q36 60 28 55Z',
    engraving: 'M18 39H46 M23 27Q24 19 29 18',
    enamel: '#deaf57',
  },
  ledgerPeg: {
    body: 'M13 9H49L53 14V54H16L10 49V14Z',
    engraving: 'M19 12V48H49 M26 20H43 M26 28H43 M26 36H37',
    enamel: '#90ac8a',
  },
  scalingCore: {
    body: 'M13 38 32 29 52 38V44L32 54 13 44Z M13 28 32 19 52 28 32 38Z M13 18 32 8 52 18 32 28Z',
    engraving: 'M17 41 32 48 48 41',
    enamel: '#7ca9ce',
  },
  stitchPair: {
    body: 'M9 15Q16 8 22 15L49 46L54 56L44 50Z M47 9Q56 8 55 17L23 47L12 53L18 42Z',
    cuts: 'M15 16 18 19 16 21 13 18Z M49 14 52 13 51 17 48 18Z',
    enamel: '#a3b8be',
  },
  vaneMagnet: {
    body: 'M33 5 37 21 56 14 43 31 53 43 35 39 24 57 24 39 7 38 23 26 16 14 30 20Z',
    engraving: 'M32 23 39 31 32 38 25 31Z',
    enamel: '#78b5a1',
  },
  blackHole: {
    body: 'M32 7C58 7 64 43 40 53C21 62 0 45 10 25C20 5 49 13 47 33C46 47 24 48 23 33C23 26 31 23 35 27C25 26 27 38 35 36C47 32 40 14 26 18C6 23 15 50 34 48C56 45 56 16 32 7Z',
    enamel: '#9185c8',
  },
  turnstile: {
    body: 'M27 9H37L36 24 48 16 55 24 40 33 55 42 49 50 33 39 20 53 12 47 25 32 9 23 15 15 28 24Z',
    engraving: 'M27 32A5 5 0 1 0 37 32A5 5 0 1 0 27 32',
    enamel: '#79aaa5',
  },
  springCup: {
    body: 'M7 12H57L52 24 39 30H25L12 24Z M20 49H44L49 55H15Z',
    engraving: 'M15 18H49 M23 30 42 34 22 39 42 43 24 48',
    enamel: '#8fb0cc',
  },
  escrowPeg: {
    body: 'M8 17H56V48L49 54H15L8 48Z',
    engraving: 'M12 26H52 M24 16H40 M31 33A4 4 0 1 1 30.9 33 M31 40V44',
    enamel: '#7fa994',
  },
  bankShot: {
    body: 'M9 48 21 36 28 42 42 20 34 20 49 8 54 28 48 25 29 53 22 46 15 54Z',
    engraving: 'M8 12V34 M55 32V50',
    enamel: '#d0ad55',
  },
  twistedRibbon: {
    body: 'M6 34C6 15 21 12 34 28C46 42 56 39 57 26C65 49 47 55 31 38C17 21 10 24 8 38Z M8 31Q12 53 29 35L34 40Q13 62 8 40Z M33 25Q51 3 57 24Q53 15 39 31Z',
    enamel: '#99b6ce',
  },
  twinHopper: {
    body: 'M5 13H30L23 29V43H15V29Z M34 13H59L51 29V43H43V29Z',
    engraving: 'M9 18H26 M38 18H54 M17 48V54 M46 48V54',
    enamel: '#94b49c',
  },
  brassResonance: {
    body: 'M16 7H23V26Q32 38 41 26V7H48V26Q48 38 36 41V56H28V41Q16 38 16 26Z',
    engraving: 'M9 15V23 M55 15V23',
    enamel: '#e5b65a',
  },
  polarityPolish: {
    body: 'M25 7H39V15H42V23L50 30V50L44 55H20L14 50V30L22 23V15H25Z',
    engraving: 'M24 18H40 M17 35H47 M30 37 26 45H32L30 50 39 41H33L35 37',
    enamel: '#80b9b5',
  },
  pocketMagnet: {
    body: 'M15 11H26V32Q32 40 38 32V11H49V34Q48 51 32 53Q16 51 15 34Z',
    engraving: 'M16 21H25 M39 21H48 M24 45Q32 51 40 44',
    enamel: '#d67c6a',
  },
  extraToken: {
    body: 'M30 9A23 23 0 1 1 29.9 9Z',
    engraving: 'M30 15A17 17 0 1 1 29.9 15Z M22 32H38 M30 24V40',
    enamel: '#deaa4c',
  },
  steadyHand: {
    body: 'M13 30Q10 23 15 23L23 30V13Q25 8 28 13V25L30 8Q34 5 36 10L35 26L40 13Q44 10 46 16L41 30L48 23Q54 22 50 31L42 46 39 54H24L19 44Z',
    engraving: 'M25 38Q28 32 36 32',
    enamel: '#cb9f76',
  },
  gildedNotch: {
    body: 'M8 38 15 16 26 31 32 8 39 31 50 16 56 38 50 50H15Z',
    engraving: 'M14 40H51 M19 45H46',
    enamel: '#eac15a',
  },
  groundingStrap: {
    body: 'M14 8H25V29Q25 42 39 40L44 34 54 39 49 47Q33 58 20 46Q14 39 14 28Z',
    engraving: 'M16 17H24 M18 24H24 M44 40 48 43',
    enamel: '#97a289',
  },
  lookingGlass: {
    body: 'M28 6A20 20 0 1 1 18 44L11 56 5 52 13 39A20 20 0 0 1 28 6Z',
    engraving: 'M29 12A14 14 0 1 1 28.9 12Z M20 29 32 16 M24 32 36 19',
    enamel: '#9dcad0',
  },
  fullHouse: {
    body: 'M9 20 31 7 55 21V26H50V52H13V26H8Z',
    engraving: 'M21 32H27V38H21Z M35 32H41V38H35Z M21 42H27V48H21Z M35 42H41V48H35Z',
    enamel: '#c2836b',
  },
  bookends: {
    body: 'M9 13H18V43H28V51H8Z M46 13H55V51H36V43H46Z M23 17 31 15 41 38 32 41Z',
    enamel: '#97ac97',
  },
  carbonCopy: {
    body: 'M11 18 35 8 50 26 27 38Z M12 32 27 42 51 30 54 37 27 53 8 40Z',
    engraving: 'M18 20 32 14 M27 47 46 37',
    enamel: '#7ca8be',
  },
  flywheel: {
    body: 'M32 6A25 25 0 1 1 31.9 6Z',
    cuts: 'M28 14V25L18 32Q15 20 28 14Z M38 15Q48 19 50 31L38 25Z M22 42 32 35 43 42Q32 51 22 42Z',
    engraving: 'M30 29H34V33H30Z',
    enamel: '#cf9365',
  },
  washer: {
    body: 'M32 7A24 24 0 1 1 31.9 7Z',
    cuts: 'M32 21A10 10 0 1 1 31.9 21Z',
    engraving: 'M14 27Q17 15 28 13 M40 48 45 44',
    enamel: '#d7af5f',
  },
  loadedDie: {
    body: 'M8 20 32 6 56 20V44L32 57 8 43Z',
    engraving:
      'M8 20 32 33 56 20 M32 33V55 M27 19h2 M35 22h2 M16 30h1 M24 41h1 M39 36h1 M45 40h1 M49 29h1',
    enamel: '#ac9bc1',
  },
} satisfies Record<WorkshopItem, Plate>;

const cache = new Map<WorkshopItem, string>();

export function itemArt(id: WorkshopItem): HTMLImageElement {
  let source = cache.get(id);
  if (!source) {
    const die: Plate = dies[id];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 144;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    ctx.translate(4, 4);
    const plate = new Path2D(die.body);
    if (die.cuts) plate.addPath(new Path2D(die.cuts));
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(0, 3);
    ctx.fillStyle = '#594735';
    ctx.strokeStyle = '#453b31';
    ctx.lineWidth = 3;
    ctx.fill(plate, 'evenodd');
    ctx.stroke(plate);
    ctx.restore();
    const enamel = ctx.createLinearGradient(12, 8, 42, 56);
    enamel.addColorStop(0, '#fff3d3');
    enamel.addColorStop(0.32, die.enamel);
    enamel.addColorStop(0.64, die.enamel);
    enamel.addColorStop(1, '#866a4c');
    ctx.fillStyle = enamel;
    ctx.fill(plate, 'evenodd');
    ctx.strokeStyle = '#493e34';
    ctx.lineWidth = 1.8;
    ctx.stroke(plate);
    if (die.engraving) {
      const lines = new Path2D(die.engraving);
      ctx.save();
      ctx.translate(0, 1.2);
      ctx.strokeStyle = '#ffedc6';
      ctx.lineWidth = 2.2;
      ctx.stroke(lines);
      ctx.restore();
      ctx.strokeStyle = '#514335';
      ctx.lineWidth = 1.8;
      ctx.stroke(lines);
    }
    source = canvas.toDataURL();
    cache.set(id, source);
  }
  const img = document.createElement('img');
  img.className = 'item-art';
  img.alt = '';
  img.src = source;
  img.draggable = false;
  img.width = img.height = 72;
  return img;
}
