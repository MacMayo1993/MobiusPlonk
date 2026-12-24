import { el } from './dom.ts';

/** Sampled dots of lettering. Enough to read as the word, few enough for a phone. */
const MOTES = 340;
const FLIGHT_MS = 620;
const STAGGER_MS = 170;
export const SCATTER_MS = FLIGHT_MS + STAGGER_MS;

interface Mote {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  readonly target: number;
  readonly delay: number;
  /** Sideways reach of its arc, in pixels. */
  readonly bend: number;
}

/** Where a mote is on its way: it hangs for a moment, then falls in along an arc. */
export function scatterPoint(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  bend: number,
  t: number,
  out: { x: number; y: number },
): void {
  const k = Math.min(1, Math.max(0, t));
  const ease = k * k * (3 - 2 * k) * (0.35 + 0.65 * k);
  const arc = Math.sin(Math.PI * k) * bend;
  out.x = from.x + (to.x - from.x) * ease + arc;
  out.y = from.y + (to.y - from.y) * ease - Math.abs(arc) * 0.6;
}

/** Read the lettering back as coloured points, thinned evenly to the budget. */
function sample(letters: readonly HTMLElement[], targets: number): Mote[] {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const g = sheet.getContext('2d', { willReadFrequently: true });
  if (!g || !targets) return [];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let left = width,
    top = height,
    right = 0,
    bottom = 0;
  for (const letter of letters) {
    const box = letter.getBoundingClientRect();
    const style = getComputedStyle(letter);
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    // The Ö is two clipped halves. Both hold the whole glyph.
    g.fillText(
      (letter.textContent ?? '').slice(0, 1),
      box.x + box.width / 2,
      box.y + box.height / 2,
    );
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.right);
    bottom = Math.max(bottom, box.bottom);
  }
  left = Math.max(0, Math.floor(left));
  top = Math.max(0, Math.floor(top));
  const w = Math.min(width, Math.ceil(right)) - left;
  const h = Math.min(height, Math.ceil(bottom)) - top;
  if (w <= 0 || h <= 0) return [];
  const { data } = g.getImageData(left, top, w, h);
  const inked: number[] = [];
  for (let y = 0; y < h; y += 3)
    for (let x = 0; x < w; x += 3) if (data[(y * w + x) * 4 + 3]! > 120) inked.push(y * w + x);
  const count = Math.min(MOTES, inked.length);
  return Array.from({ length: count }, (_, i) => {
    const at = inked[Math.floor((i * inked.length) / count)]!;
    const x = at % w;
    const across = x / w;
    return {
      x: left + x,
      y: top + Math.floor(at / w),
      // Blue to the left of the seam and red to the right, with plaster between.
      colour: i % 3 === 0 ? '#fff6e2' : across < 0.5 ? '#6db4ee' : '#f0825c',
      // A stride that shares no factor with a normal board spreads the dots over every peg.
      target: (i * 37) % targets,
      delay: across * STAGGER_MS * 0.6 + ((i * 53) % 100) * STAGGER_MS * 0.004,
      bend: (((i * 71) % 200) - 100) * 0.7,
    };
  });
}

/**
 * The wordmark breaks into dots and each one falls onto a peg. `place` gives a peg's current
 * position, so the dots still meet the board while the camera is moving. Returns a cancel.
 */
export function scatterTitle(
  letters: readonly HTMLElement[],
  targets: number,
  place: (index: number, out: { x: number; y: number }) => void,
  onLand: (index: number) => void,
): () => void {
  const motes = sample(letters, targets);
  if (!motes.length) return () => {};
  const canvas = el('canvas', 'title-scatter');
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  document.body.append(canvas);
  const g = canvas.getContext('2d')!;
  g.lineCap = 'round';
  const pegs = Array.from({ length: targets }, () => ({ x: 0, y: 0 }));
  const lit = new Uint8Array(targets);
  const now = { x: 0, y: 0 };
  const tail = { x: 0, y: 0 };
  let ms = 0;
  let last = -1;
  let handle = 0;
  function draw(time: number): void {
    // Building the run can hold up a frame. The dots wait for it instead of skipping ahead.
    if (last >= 0) ms += Math.max(0, Math.min(time - last, 40));
    last = time;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < targets; i++) place(i, pegs[i]!);
    for (const mote of motes) {
      const t = (ms - mote.delay) / FLIGHT_MS;
      if (t >= 1) {
        if (!lit[mote.target]) {
          lit[mote.target] = 1;
          onLand(mote.target);
        }
        continue;
      }
      const peg = pegs[mote.target]!;
      scatterPoint(mote, peg, mote.bend, t, now);
      scatterPoint(mote, peg, mote.bend, t - 0.05, tail);
      g.strokeStyle = mote.colour;
      g.lineWidth = 3.4 - 1.6 * Math.max(0, t);
      g.beginPath();
      g.moveTo(tail.x, tail.y);
      g.lineTo(now.x, now.y + 0.01);
      g.stroke();
    }
    if (ms < SCATTER_MS + 20) handle = requestAnimationFrame(draw);
    else canvas.remove();
  }
  // The word is on screen now, so its dots must be too.
  draw(performance.now());
  return () => {
    cancelAnimationFrame(handle);
    canvas.remove();
  };
}
