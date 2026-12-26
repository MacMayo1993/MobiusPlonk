import { el } from './dom.ts';
import { drawToken, PLONK_INKS, rays, ripple, shower } from './sparkle.ts';

/** Sampled dots of lettering. Enough to read as the word, few enough for a phone. */
const MOTES = 320;
const FLIGHT_MS = 720;
const STAGGER_MS = 130;
const SCATTER_MS = FLIGHT_MS + STAGGER_MS;

interface Mote {
  readonly x: number;
  readonly y: number;
  readonly target: number;
  readonly delay: number;
  /** Sideways reach of its arc, in pixels. */
  readonly bend: number;
  /** How far the burst throws it before it turns for its peg, in pixels. */
  readonly kick: { readonly x: number; readonly y: number };
  readonly size: number;
  readonly turn: number;
  /** Most are little PLONKS, blue on one side and red on the other. The rest are foil. */
  readonly foil: boolean;
}

const STILL = { x: 0, y: 0 };

/** Where a mote is on its way: the burst throws it out, then it falls in along an arc. */
export function scatterPoint(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  bend: number,
  t: number,
  out: { x: number; y: number },
  kick: { readonly x: number; readonly y: number } = STILL,
): void {
  const k = Math.min(1, Math.max(0, t));
  const ease = k * k * (3 - 2 * k) * (0.35 + 0.65 * k);
  const arc = Math.sin(Math.PI * k) * bend;
  // Fully out a third of the way through, and home at both ends.
  const thrown = 6.75 * k * (1 - k) ** 2;
  out.x = from.x + (to.x - from.x) * ease + arc + kick.x * thrown;
  out.y = from.y + (to.y - from.y) * ease - Math.abs(arc) * 0.6 + kick.y * thrown;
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
    const y = Math.floor(at / w);
    const across = x / w;
    const dx = x - w / 2;
    const dy = y - h * 0.62;
    const force = (70 + ((i * 97) % 130)) / Math.max(24, Math.hypot(dx, dy));
    return {
      x: left + x,
      y: top + y,
      // A stride that shares no factor with a normal board spreads the dots over every peg.
      target: (i * 37) % targets,
      delay: ((i * 53) % 100) * STAGGER_MS * 0.01,
      bend: (((i * 71) % 200) - 100) * 0.4,
      kick: { x: dx * force, y: dy * force - 40 },
      size: 2.4 + ((i * 29) % 10) * 0.24,
      // Blue faces out to the left of the seam and red to the right, until they tumble.
      turn: across < 0.5 ? 0 : Math.PI,
      foil: i % 5 === 0,
    };
  });
}

/**
 * The wordmark breaks into dots and each one falls onto a peg. `place` gives a peg's current
 * position, so the dots still meet the board while the camera is moving. `onDone` runs once, after
 * the last dot lands: a slow frame stretches the flight, so a timer would not know. Returns a cancel.
 */
export function scatterTitle(
  letters: readonly HTMLElement[],
  targets: number,
  place: (index: number, out: { x: number; y: number }) => void,
  onLand: (index: number) => void,
  onDone: () => void = () => {},
): () => void {
  const motes = sample(letters, targets);
  if (!motes.length) {
    // Still after the caller has finished setting up, as with a real flight.
    queueMicrotask(onDone);
    return () => {};
  }
  const canvas = el('canvas', 'title-scatter');
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  document.body.append(canvas);
  const g = canvas.getContext('2d')!;
  const pegs = Array.from({ length: targets }, () => ({ x: 0, y: 0 }));
  const lit = new Uint8Array(targets);
  const now = { x: 0, y: 0 };
  const matrix = { ratio, glint: true };
  const startsMoving = document.documentElement.dataset.motion === 'full';
  let midX = 0;
  let midY = 0;
  for (const mote of motes) {
    midX += mote.x / motes.length;
    midY += mote.y / motes.length;
  }
  const wide = window.innerWidth;
  rays(midX, midY, '#ffd27a', wide * 0.62, 0.75);
  ripple(midX, midY, '#ffe9b8', wide * 0.7, 0.7);
  let ms = 0;
  let last = -1;
  let handle = 0;
  function draw(time: number): void {
    // A single compilation stall shouldn't skip the throw. When frames stay slow,
    // let the flight catch up instead of blocking the next page for several seconds.
    if (last >= 0) ms += Math.max(0, Math.min(time - last, ms < 120 ? 40 : 100));
    if (startsMoving && document.documentElement.dataset.motion === 'reduced') {
      canvas.remove();
      onDone();
      return;
    }
    matrix.glint = !document.documentElement.hasAttribute?.('data-no-flashes');
    last = time;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < targets; i++) place(i, pegs[i]!);
    for (const mote of motes) {
      const t = (ms - mote.delay) / FLIGHT_MS;
      if (t >= 1) {
        if (!lit[mote.target]) {
          lit[mote.target] = 1;
          onLand(mote.target);
          // Every other peg spits, so a full board stays readable.
          if (mote.target % 2 === 0) {
            const { x, y } = pegs[mote.target]!;
            shower({ x, y, count: 3, colours: ['#fff3cf', ...PLONK_INKS], speed: 150, life: 0.35 });
          }
        }
        continue;
      }
      const peg = pegs[mote.target]!;
      scatterPoint(mote, peg, mote.bend, t, now, mote.kick);
      const k = Math.max(0, t);
      drawToken(
        g,
        mote.foil ? 'foil' : 'disc',
        now.x,
        now.y,
        mote.size * (1 + 0.7 * Math.sin(Math.PI * k)),
        mote.turn + k * (9 + (mote.target % 7)),
        mote.bend * 0.05 * k,
        mote.foil ? '#ffe7ae' : PLONK_INKS[0],
        mote.foil ? '#d99a2e' : PLONK_INKS[1],
        matrix,
      );
    }
    if (ms < SCATTER_MS + 20) handle = requestAnimationFrame(draw);
    else {
      canvas.remove();
      onDone();
    }
  }
  // The word is on screen now, so its dots must be too.
  draw(performance.now());
  return () => {
    cancelAnimationFrame(handle);
    canvas.remove();
  };
}
