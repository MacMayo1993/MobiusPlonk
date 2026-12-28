/**
 * The reeded glass as a height field, a plain function of position, and the slope and roughness
 * maps made from it. Real normal maps: one texture read where a bump map takes three,
 * and no faceting when the camera is close.
 */
export type Height = (u: number, v: number) => number;

const TAU = Math.PI * 2;
const wrap = (n: number, size: number): number => ((n % size) + size) % size;

/** Rounded flutes with a narrow valley between them, as pressed glass has. Tiles. */
export function reeded(flutes: number): Height {
  return (u) => {
    const x = wrap(u * flutes, 1) * 2 - 1;
    return Math.sqrt(1 - 0.96 * x * x);
  };
}

/**
 * How thick a pearl's film is, in green: broad folded bands, so the colour drifts across a surface
 * where one thickness would paint it a single flat green. Tiles.
 */
export function nacre(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      const v = (y / size) * TAU;
      const fold = u + 1.1 * Math.sin(v) + 0.5 * Math.sin(2 * v + u);
      const film = 0.5 + 0.5 * Math.sin(fold + 0.8 * Math.sin(2 * u - v));
      data.set([0, Math.round(255 * film), 0, 255], 4 * (y * size + x));
    }
  return data;
}

function write(data: Uint8Array, at: number, sx: number, sy: number): void {
  const scale = 127 / Math.sqrt(sx * sx + sy * sy + 1);
  data[at] = Math.round(128 - sx * scale);
  data[at + 1] = Math.round(128 - sy * scale);
  data[at + 2] = Math.round(128 + scale);
  data[at + 3] = 255;
}

/**
 * Slopes and roughness from a height field. `depth` is the relief's height in texels. Roughness
 * is in green, where three.js reads it: low ground holds polish and wear, so it is `worn` rougher.
 */
export function bakeRelief(
  height: Height,
  size: number,
  depth: number,
  worn = 0.3,
): { normal: Uint8Array; rough: Uint8Array } {
  const field = new Float32Array(size * size);
  let low = Infinity;
  let high = -Infinity;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const h = height((x + 0.5) / size, (y + 0.5) / size);
      field[y * size + x] = h;
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  const span = high - low || 1;
  const normal = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const at = (x: number, y: number): number => field[wrap(y, size) * size + wrap(x, size)]!;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      write(
        normal,
        i,
        ((at(x + 1, y) - at(x - 1, y)) / 2 / span) * depth,
        ((at(x, y + 1) - at(x, y - 1)) / 2 / span) * depth,
      );
      const polish = (field[y * size + x]! - low) / span;
      rough[i] = rough[i + 2] = 0;
      rough[i + 1] = Math.round(255 * (1 - worn * polish));
      rough[i + 3] = 255;
    }
  return { normal, rough };
}
