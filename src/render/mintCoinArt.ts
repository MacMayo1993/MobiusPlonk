import { TIERS, type Face } from '../core/index.ts';
import { TIER_FINISHES } from './palette.ts';

// Dies share a 100-unit face so the hopper, rack and both sides of a flying coin
// carry precisely the same silhouette, including under a cosmetic finish.
const dies = {
  bronze: 'M50 28a22 22 0 1 1 0 44a22 22 0 1 1 0-44 M50 40a10 10 0 1 0 0 20a10 10 0 1 0 0-20',
  silver: 'M62 26A25 25 0 1 0 73 63A24 24 0 0 1 62 26Z',
  gold: 'M50 22l6 14 13-5-5 13 14 6-14 6 5 13-13-5-6 14-6-14-13 5 5-13-14-6 14-6-5-13 13 5Z',
  sapphire: 'M50 25L76 70H24Z M50 43l-9 16h18Z',
  ruby: 'M50 24C48 35 30 44 30 57a20 20 0 0 0 40 0c0-13-16-23-20-33Z',
  amethyst: 'M50 21l16 15v29L50 79 34 65V36Z M48 34v32l5-5V39Z',
  emerald: 'M37 29h26l10 11v20L63 71H37L27 60V40Z M40 41v18h20V41Z',
  diamond: 'M24 43l13-15h26l13 15-26 32Z M40 44l10 18 10-18Z',
  mobius:
    'M24 50c0-19 19-23 32-7 11 13 16 14 16 7 0-8-6-11-13-3l-6-7c13-16 29-9 29 10 0 17-16 22-30 7-13-15-18-19-18-7 0 9 8 9 15 1l6 7c-14 18-31 12-31-8Z',
} satisfies Record<(typeof TIERS)[number]['id'], string>;

export function mintFaceCanvas(finish: number, face: Face): HTMLCanvasElement {
  const def = TIER_FINISHES[finish]!;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 200;
  const g = canvas.getContext('2d')!;
  g.scale(2, 2);
  const circle = (radius: number, fill: string) => {
    g.beginPath();
    g.arc(50, 50, radius, 0, 2 * Math.PI);
    g.fillStyle = fill;
    g.fill();
  };
  circle(50, def.trim ?? '#353335');
  circle(47.5, face === 0 ? '#2b67ad' : '#c3624a');
  // A pip or twin bars remain readable on the polarity band as the chip rolls.
  g.fillStyle = '#fff6da';
  for (const y of [6, 94]) {
    if (face === 0) {
      g.beginPath();
      g.arc(50, y, 2.4, 0, 2 * Math.PI);
      g.fill();
    } else {
      for (const x of [45, 52]) g.fillRect(x, y - 2, 3, 4);
    }
  }
  circle(41, '#302c31');
  circle(39.5, def.ring[0]!);
  const die = new Path2D(dies[TIERS[def.tier]!.id]);
  g.translate(0, 1.4);
  g.strokeStyle = '#fff1d2';
  g.lineWidth = 2.2;
  g.lineJoin = 'round';
  g.stroke(die);
  g.translate(0, -1.4);
  g.fillStyle = '#242331';
  g.fill(die, 'evenodd');
  return canvas;
}

const portraits = new Map<number, string>();
export function mintRackPortrait(finish: number): string {
  let url = portraits.get(finish);
  if (!url) {
    url = mintFaceCanvas(finish, 0).toDataURL();
    portraits.set(finish, url);
  }
  return url;
}
