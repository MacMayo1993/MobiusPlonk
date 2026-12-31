import { el } from './dom.ts';

/**
 * Light and paper thrown over the menus and pages: tumbling PLONKS and foil, sparks, rings and
 * rays. One canvas serves every caller. It joins the page for a burst and leaves when the last
 * piece fades, takes no taps, and draws nothing under Reduced motion.
 */
export type SparkleShape = 'disc' | 'foil' | 'spark';

export interface Shower {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  /** A disc shows the first colour on one side and the second on the other. */
  readonly colours: readonly string[];
  readonly shape?: SparkleShape;
  /** Pixels per second. */
  readonly speed?: number;
  /** Centre of the spray in radians (up is -PI / 2) and its half-width. */
  readonly angle?: number;
  readonly spread?: number;
  readonly gravity?: number;
  readonly life?: number;
  readonly size?: number;
  /** Start anywhere within this many pixels to either side, and above or below. */
  readonly wide?: number;
  readonly tall?: number;
}

/** The two sides of a PLONK. */
export const PLONK_INKS = ['#4fa3e8', '#ef6f49'] as const;
export const GOLD_INKS = ['#ffd873', '#fff3cf', '#d99a2e'] as const;

/** The most pieces in the air at once. The oldest make room. */
const CAPACITY = 260;
/** Extra pixels blur nothing here, and a full-screen canvas is costly to fill on a phone. */
const MAX_RATIO = 1.5;
const TURN = Math.PI * 2;

interface Piece {
  live: boolean;
  shape: SparkleShape;
  front: string;
  back: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  age: number;
  life: number;
  size: number;
  /** Where it is in its tumble and how fast that turns; the same for its spin on the page. */
  flip: number;
  flipRate: number;
  spin: number;
  spinRate: number;
}
interface Glow {
  kind: 'ring' | 'rays';
  x: number;
  y: number;
  /** Six-digit hex, so the light can fade out in its own colour. */
  colour: string;
  reach: number;
  /** Behind figures the player is reading: dimmer, with nothing bright at the middle. */
  soft: boolean;
  age: number;
  life: number;
}

const still = () =>
  typeof window === 'undefined' || document.documentElement.dataset.motion !== 'full';
/** Rings and rays are flashes of light. Paper and sparks stay when Flashes is off. */
const dark = () => document.documentElement.hasAttribute('data-no-flashes');

/**
 * Draw one two-sided token. Its width follows the turn, and it shows its other colour as it goes
 * past edge-on, so a PLONK's two sides really are seen to change places.
 */
export function drawToken(
  g: CanvasRenderingContext2D,
  shape: 'disc' | 'foil',
  x: number,
  y: number,
  size: number,
  flip: number,
  spin: number,
  front: string,
  back: string,
  matrix: { readonly ratio: number; readonly glint?: boolean },
): void {
  const facing = Math.cos(flip);
  const across = Math.max(0.1, Math.abs(facing));
  const c = Math.cos(spin) * matrix.ratio;
  const s = Math.sin(spin) * matrix.ratio;
  g.setTransform(c, s, -s * across, c * across, x * matrix.ratio, y * matrix.ratio);
  g.fillStyle = facing > 0 ? front : back;
  g.beginPath();
  if (shape === 'disc') g.arc(0, 0, size, 0, TURN);
  else g.rect(-size, -size * 0.62, size * 2, size * 1.24);
  g.fill();
  // It catches the light for the moment it faces the lamp.
  const glint = matrix.glint === false ? 0 : Math.max(0, Math.cos(flip - 0.5)) ** 14;
  if (glint > 0.05) {
    const before = g.globalAlpha;
    g.globalAlpha = before * glint * 0.85;
    g.fillStyle = '#ffffff';
    g.fill();
    g.globalAlpha = before;
  }
}

const pool: Piece[] = Array.from({ length: CAPACITY }, () => ({
  live: false,
  shape: 'spark',
  front: '',
  back: '',
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  gravity: 0,
  age: 0,
  life: 0,
  size: 0,
  flip: 0,
  flipRate: 0,
  spin: 0,
  spinRate: 0,
}));
const glows: Glow[] = [];
let next = 0;
let canvas: HTMLCanvasElement | null = null;
let pen: CanvasRenderingContext2D | null = null;
let handle = 0;
let last = 0;
const page = { ratio: 1, glint: true };

function wake(): void {
  if (handle) return;
  if (!canvas) {
    canvas = el('canvas', 'sparkle-layer');
    canvas.setAttribute('aria-hidden', 'true');
    pen = canvas.getContext('2d');
  }
  if (!pen) return;
  sizeCanvas();
  window.addEventListener?.('resize', sizeCanvas);
  document.body.append(canvas);
  last = -1;
  handle = requestAnimationFrame(draw);
}
function sizeCanvas() {
  if (!canvas) return;
  page.ratio = Math.min(
    MAX_RATIO,
    window.devicePixelRatio || 1,
    Math.sqrt(2_000_000 / Math.max(1, window.innerWidth * window.innerHeight)),
  );
  const width = Math.round(window.innerWidth * page.ratio);
  const height = Math.round(window.innerHeight * page.ratio);
  // Setting either throws the whole buffer away and makes another, which is a hitch at every
  // launch. The buffer outlives the burst, so wipe whatever a cancelled one left on it.
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  } else {
    pen?.setTransform(1, 0, 0, 1, 0, 0);
    pen?.clearRect(0, 0, width, height);
  }
}
function sleep(): void {
  if (handle) window.removeEventListener?.('resize', sizeCanvas);
  handle = 0;
  canvas?.remove();
}

function draw(time: number): void {
  if (still()) return clearSparkle();
  page.glint = !dark();
  if (!page.glint) glows.length = 0;
  const g = pen!;
  const dt = last < 0 ? 1 / 60 : Math.min(0.04, Math.max(0, (time - last) / 1000));
  last = time;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, canvas!.width, canvas!.height);
  let busy = false;
  g.globalCompositeOperation = 'lighter';
  for (let i = glows.length - 1; i >= 0; i--) {
    const glow = glows[i]!;
    glow.age += dt;
    const t = glow.age / glow.life;
    if (t >= 1) {
      glows.splice(i, 1);
      continue;
    }
    busy = true;
    drawGlow(g, glow, t);
  }
  g.globalCompositeOperation = 'source-over';
  const drag = Math.exp(-dt * 1.9);
  for (const piece of pool) {
    if (!piece.live) continue;
    piece.age += dt;
    const t = piece.age / piece.life;
    if (t >= 1 || piece.y > window.innerHeight + 40) {
      piece.live = false;
      continue;
    }
    busy = true;
    piece.vx *= drag;
    piece.vy = piece.vy * drag + piece.gravity * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.flip += piece.flipRate * dt;
    piece.spin += piece.spinRate * dt;
    g.globalAlpha = Math.min(1, (1 - t) * 2.6);
    if (piece.shape !== 'spark') {
      drawToken(
        g,
        piece.shape,
        piece.x,
        piece.y,
        piece.size,
        piece.flip,
        piece.spin,
        piece.front,
        piece.back,
        page,
      );
      continue;
    }
    // A spark is as long as it is fast.
    g.setTransform(page.ratio, 0, 0, page.ratio, 0, 0);
    g.strokeStyle = piece.front;
    g.lineCap = 'round';
    g.lineWidth = piece.size * (1 - t * 0.6);
    g.beginPath();
    g.moveTo(piece.x, piece.y);
    g.lineTo(piece.x - piece.vx * 0.035, piece.y - piece.vy * 0.035 + 0.01);
    g.stroke();
  }
  if (busy) handle = requestAnimationFrame(draw);
  else sleep();
}

function drawGlow(g: CanvasRenderingContext2D, glow: Glow, t: number): void {
  g.setTransform(page.ratio, 0, 0, page.ratio, glow.x * page.ratio, glow.y * page.ratio);
  const out = 1 - (1 - t) ** 3;
  if (glow.kind === 'ring') {
    g.globalAlpha = (1 - t) ** 1.5 * 0.9;
    g.strokeStyle = glow.colour;
    g.lineWidth = 1 + Math.min(9, glow.reach * 0.07) * (1 - t);
    g.beginPath();
    g.arc(0, 0, Math.max(0.1, glow.reach * out), 0, TURN);
    g.stroke();
    return;
  }
  g.globalAlpha = Math.min(1, t * 9) * (1 - t) ** 1.3 * (glow.soft ? 0.34 : 0.75);
  const reach = glow.reach * (0.55 + 0.45 * out);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, reach);
  light.addColorStop(0, glow.soft ? `${glow.colour}00` : '#fffbe8');
  light.addColorStop(0.22, glow.colour);
  // The same ink with no alpha: plain `transparent` is black, and greys the paper on its way out.
  light.addColorStop(1, `${glow.colour}00`);
  g.fillStyle = light;
  g.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TURN + t * 0.5 + (i % 3) * 0.09;
    const half = 0.05 + 0.055 * (i % 2);
    const far = reach * (i % 2 ? 1 : 0.72);
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - half) * far, Math.sin(a - half) * far);
    g.lineTo(Math.cos(a + half) * far, Math.sin(a + half) * far);
    g.closePath();
  }
  g.fill();
  if (glow.soft) return;
  const core = g.createRadialGradient(0, 0, 0, 0, 0, reach * 0.5);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.3, `${glow.colour}8c`);
  core.addColorStop(1, `${glow.colour}00`);
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, reach * 0.5, 0, TURN);
  g.fill();
}

export function shower(options: Shower): void {
  if (still()) return;
  const {
    x,
    y,
    count,
    colours,
    shape = 'spark',
    speed = 260,
    angle = -Math.PI / 2,
    spread = Math.PI,
    gravity = shape === 'spark' ? 260 : 620,
    life = shape === 'spark' ? 0.55 : 1.25,
    size = shape === 'spark' ? 2.4 : 4.5,
    wide = 0,
    tall = 0,
  } = options;
  for (let i = 0; i < count; i++) {
    const piece = pool[next]!;
    next = (next + 1) % CAPACITY;
    const way = angle + (Math.random() * 2 - 1) * spread;
    const pace = speed * (0.35 + Math.random() * 0.75);
    piece.live = true;
    piece.shape = shape;
    piece.front = colours[i % colours.length]!;
    piece.back = colours[(i + 1) % colours.length]!;
    piece.x = x + (Math.random() * 2 - 1) * wide;
    piece.y = y + (Math.random() * 2 - 1) * tall;
    piece.vx = Math.cos(way) * pace;
    piece.vy = Math.sin(way) * pace;
    piece.gravity = gravity;
    piece.age = 0;
    piece.life = life * (0.65 + Math.random() * 0.6);
    piece.size = size * (0.65 + Math.random() * 0.6);
    piece.flip = Math.random() * TURN;
    piece.flipRate = 6 + Math.random() * 11;
    piece.spin = Math.random() * TURN;
    piece.spinRate = (Math.random() - 0.5) * 7;
  }
  wake();
}

function glow(
  kind: Glow['kind'],
  x: number,
  y: number,
  colour: string,
  reach: number,
  life: number,
  soft = false,
) {
  if (still() || dark()) return;
  if (glows.length >= 10) glows.shift();
  glows.push({ kind, x, y, colour, reach, soft, age: 0, life });
  wake();
}
/** One ring of light opening from a point. */
export const ripple = (x: number, y: number, colour: string, reach: number, seconds = 0.5) =>
  glow('ring', x, y, colour, reach, seconds);
/** Shafts of light from a point, turning slowly as they fade. */
export const rays = (
  x: number,
  y: number,
  colour: string,
  reach: number,
  seconds = 0.7,
  soft = false,
) => glow('rays', x, y, colour, reach, seconds, soft);

/** The middle of something on the page, or null while it is not laid out. */
export function middle(
  node: Element | null | undefined,
): { x: number; y: number; w: number } | null {
  const box = node?.getBoundingClientRect();
  return box?.width ? { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width } : null;
}

/** Drop everything in the air, as when a page changes under it. */
export function clearSparkle(): void {
  for (const piece of pool) piece.live = false;
  glows.length = 0;
  if (handle) cancelAnimationFrame(handle);
  sleep();
}
