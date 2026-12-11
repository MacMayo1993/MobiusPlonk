import { PART_COLORS, PIN_GOLD } from './palette.ts';
import * as THREE from 'three';
import {
  PART_IDS,
  type DiscId,
  buildPegs,
  chuteX,
  type Cabinet,
  type MeterZone,
  type Face,
} from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';

/**
 * Procedural textures drawn on 2D canvases at startup, so the game ships no image files.
 * Each uses a fixed-seed generator: the cabinet looks the same on every load.
 */

function surface(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas unavailable');
  return [canvas, context];
}

/** Mulberry32. Texture grain only; never gameplay. */
function grain(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colourTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A greyscale map (roughness, bump): sampled as data, not colour. */
function dataTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Concentric plating on the tube, with clear glass exposed at the edges and between bands. */
export function platedTubeTextures() {
  const height = 128;
  const [colour, paint] = surface(1, height);
  const [finish, mask] = surface(1, height);
  const gold = '#' + PIN_GOLD.toString(16);
  for (let y = 0; y < height; y++) {
    // Torus v wraps across the tube. Its cosine gives the radial offset seen from the front.
    const offset = Math.abs(Math.cos(((y + 0.5) / height) * Math.PI * 2));
    const silver = offset < 0.32;
    const plated = silver || (offset > 0.39 && offset < 0.97);
    paint.fillStyle = plated ? (silver ? '#e1e3e6' : gold) : '#ffffff';
    paint.fillRect(0, y, 1, 1);
    // Three samples transmission from red and metalness from blue.
    mask.fillStyle = plated ? '#0000ff' : '#ff0000';
    mask.fillRect(0, y, 1, 1);
  }
  return { colour: colourTexture(colour), finish: dataTexture(finish) };
}

/**
 * Turning marks for lathe-made metal: rows of slightly different roughness, one per pass of the
 * tool. On a LatheGeometry v runs along the profile, so the rows become concentric rings on
 * flat faces and fine grooves round the barrel, which is how a turned pin catches light.
 * `base` is the mean roughness the material will scale (the map multiplies `roughness`).
 */
export function turnedRoughnessTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(64, 1024);
  const random = grain(0x7a11);
  for (let y = 0; y < 1024; y++) {
    // Mostly 0.88–1, with the odd rougher scratch ring: fine enough to read as a finish, not as
    // contour lines.
    const v = 0.88 + random() * 0.12 + (random() < 0.02 ? 0.1 : 0);
    const shade = Math.round(Math.min(1, v) * 255);
    g.fillStyle = `rgb(${shade},${shade},${shade})`;
    g.fillRect(0, y, 64, 1);
  }
  return dataTexture(canvas);
}

/**
 * Brushed metal: fine streaks along one direction with a little cross-scatter, for flat brass
 * stock (blades, lips, inlays). Multiplies `roughness`.
 */
export function brushedRoughnessTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 256);
  g.fillStyle = 'rgb(205,205,205)';
  g.fillRect(0, 0, 256, 256);
  const random = grain(0xb125);
  for (let i = 0; i < 1400; i++) {
    const y = random() * 256;
    const shade = Math.round(150 + random() * 105);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.55)`;
    g.fillRect(random() * 256 - 64, y, 40 + random() * 200, 1);
  }
  return dataTexture(canvas);
}

/**
 * A powder-coat or bead-blasted grain: tiny lumps at a scale under a millimetre, used as a bump
 * map so a matte black surface has a texture to catch light on without any added sheen.
 */
export function powderCoatTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, g] = surface(size, size);
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, size, size);
  const random = grain(0x90d3);
  for (let i = 0; i < 9000; i++) {
    const shade = Math.round(90 + random() * 80);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.6)`;
    const r = 0.6 + random() * 1.4;
    g.beginPath();
    g.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  return dataTexture(canvas);
}

/**
 * Fine acid-etched / sandblasted grain for electrochromic smoked glass: subtle micro-roughness
 * variation so the resting frosted slab catches studio light like real laboratory glass.
 */
export function frostedGlassTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, g] = surface(size, size);
  g.fillStyle = 'rgb(228,228,228)';
  g.fillRect(0, 0, size, size);
  const random = grain(0x51a7);
  for (let i = 0; i < 16000; i++) {
    const shade = Math.round(196 + random() * 59);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
    g.fillRect(random() * size, random() * size, 1.5, 1.5);
  }
  const texture = dataTexture(canvas);
  texture.repeat.set(3, 4);
  return texture;
}

/**
 * Ultra-subtle optical polish variation for the front tempered glass cover pane: keeps reflections
 * razor-clean while breaking up CG uniformity with whisper-faint mineral coating variance.
 */
export function opticalGlassRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, g] = surface(size, size);
  g.fillStyle = 'rgb(218,218,218)';
  g.fillRect(0, 0, size, size);
  const random = grain(0x3e89);
  for (let i = 0; i < 650; i++) {
    const shade = Math.round(182 + random() * 73);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.16)`;
    const r = 10 + random() * 28;
    g.beginPath();
    g.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    g.fill();
  }
  const texture = dataTexture(canvas);
  texture.repeat.set(2, 3);
  return texture;
}

/**
 * Machined height map for the Möbius band's track channels and cross-milled ribs: dark grooves
 * with crisp bevelled shoulders so specular light breaks physically across the curved twist.
 */
export function bandGrooveBumpTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 512);
  g.fillStyle = 'rgb(150,150,150)';
  g.fillRect(0, 0, 256, 512);
  // Subtle directional brushed grain along u (canvas x).
  const random = grain(0x4c91);
  for (let i = 0; i < 900; i++) {
    const y = random() * 512;
    const shade = Math.round(132 + random() * 38);
    g.fillStyle = `rgba(${shade},${shade},${shade},0.4)`;
    g.fillRect(random() * 256 - 48, y, 36 + random() * 160, 1);
  }
  // Fine transverse milled ribs across the band (make the 180° twist catch specular highlights).
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = 'rgb(76,76,76)';
    g.fillRect(x, 0, 4, 512);
    g.fillStyle = 'rgb(206,206,206)';
    g.fillRect(x + 4, 0, 3, 512);
  }
  // Twin recessed guideway rails running along the band.
  for (const y of [128, 384]) {
    g.fillStyle = 'rgb(52,52,52)';
    g.fillRect(0, y - 8, 256, 16);
    g.fillStyle = 'rgb(220,220,220)';
    g.fillRect(0, y - 11, 256, 3);
    g.fillRect(0, y + 8, 256, 3);
  }
  // Raised shoulder rims along both outer edges.
  g.fillStyle = 'rgb(230,230,230)';
  g.fillRect(0, 0, 256, 14);
  g.fillRect(0, 498, 256, 14);
  g.fillStyle = 'rgb(70,70,70)';
  g.fillRect(0, 14, 256, 4);
  g.fillRect(0, 494, 256, 4);
  return dataTexture(canvas);
}

/** Surface and glow colours of the two faces, as CSS. */
const FACE_CSS: Record<Face, { base: string; deep: string; light: string }> = {
  0: { base: '#437bb3', deep: '#043365', light: '#75a7e3' },
  1: { base: '#b85637', deep: '#6d2b1a', light: '#e8987b' },
};

/**
 * Markings etched into the glass board, white on transparent: a fine dot field, a ring round
 * every peg socket, chute ticks under the launch line, the seam lanes along both rails with
 * outward chevrons, and a frame line. Drawn as light so it catches the bloom faintly.
 */
/**
 * The shadow a casing throws into its own cavity: clear in the middle, darkening into every
 * edge. Laid over the slab, it is what makes the board read as sunk into the case rather than
 * printed on its front.
 */
export function cavityShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const [canvas, g] = surface(size, size);
  const edge = size * 0.17;
  const band = (
    x: number,
    y: number,
    w: number,
    h: number,
    gx0: number,
    gy0: number,
    gx1: number,
    gy1: number,
  ): void => {
    const grad = g.createLinearGradient(gx0, gy0, gx1, gy1);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.10)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
  };
  band(0, 0, size, edge, 0, 0, 0, edge);
  band(0, size - edge, size, edge, 0, size, 0, size - edge);
  band(0, 0, edge, size, 0, 0, edge, 0);
  band(size - edge, 0, edge, size, size, 0, size - edge, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function etchTexture(cabinet: Cabinet, frame: CabinetFrame): THREE.CanvasTexture {
  const playWidth = cabinet.railRight - cabinet.railLeft;
  const boardHeight = frame.bottom - frame.top;
  const scale = 2048 / boardHeight;
  const [canvas, g] = surface(Math.round(playWidth * scale), 2048);
  const px = (x: number): number => (x - cabinet.railLeft) * scale;
  const py = (y: number): number => (y - frame.top) * scale;
  const w = canvas.width;
  const h = canvas.height;

  // Translucent petrol enamel under the engraving. The tint follows the curved shoulders
  // into the two bin banks; the centre stays clear for the chip and the Möbius reveal.
  const enamel = g.createLinearGradient(0, 0, w, h);
  enamel.addColorStop(0, 'rgba(58, 92, 112, 0.82)');
  enamel.addColorStop(0.35, 'rgba(28, 48, 63, 0.70)');
  enamel.addColorStop(0.72, 'rgba(16, 31, 42, 0.65)');
  enamel.addColorStop(1, 'rgba(58, 57, 52, 0.68)');
  g.fillStyle = enamel;
  g.fillRect(0, 0, w, h);

  // Paired engine-turned fans, mirrored at the return bank. Fine brass and blue lines
  // converge at each pocket bank, leaving open space between the rows of hardware.
  const topBank = py(cabinet.topBins?.bottom ?? cabinet.launchY);
  const bottomBank = py(cabinet.binTop);
  const span = bottomBank - topBank;
  for (const bank of [topBank, bottomBank]) {
    const dir = bank === topBank ? 1 : -1;
    for (const edge of [0, w]) {
      const inward = edge === 0 ? 1 : -1;
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        g.strokeStyle = i === 0 ? 'rgba(185,160,107,.46)' : 'rgba(130,175,171,.24)';
        g.lineWidth = (i === 0 ? 1.7 : 0.85) * scale;
        g.beginPath();
        g.moveTo(edge + inward * w * (0.05 + 0.41 * t), bank);
        g.bezierCurveTo(
          edge + inward * w * (0.05 + 0.25 * t),
          bank + dir * span * 0.08,
          edge + inward * w * (0.016 + 0.045 * t),
          bank + dir * span * 0.17,
          edge + inward * 4 * scale,
          bank + dir * span * (0.2 + 0.2 * t),
        );
        g.stroke();
      }
    }
  }

  // Etch only the socket lip so the board remains visible through an empty glass ring.
  const pegs = buildPegs(cabinet);
  for (const peg of pegs) {
    const cx = px(peg.x);
    const cy = py(peg.y);
    const radius = cabinet.pegRadius * 1.38 * scale;
    const seat = g.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    seat.addColorStop(0, '#9fbfbc');
    seat.addColorStop(0.32, '#566a78');
    seat.addColorStop(0.55, '#16232d');
    seat.addColorStop(1, '#60737a');
    g.beginPath();
    g.arc(cx, cy + 1.5 * scale, radius + scale, 0, 2 * Math.PI);
    g.strokeStyle = 'rgba(3,7,13,0.48)';
    g.lineWidth = 1.5 * scale;
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, radius - scale, 0, 2 * Math.PI);
    g.strokeStyle = seat;
    g.lineWidth = 2 * scale;
    g.stroke();
  }

  // Chute ticks under the launch line.
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 3;
  for (let i = 0; i < cabinet.chutes; i++) {
    const cx = px(chuteX(cabinet, i));
    const cy = py(cabinet.launchY + cabinet.discRadius + 10);
    g.beginPath();
    g.moveTo(cx - 12, cy);
    g.lineTo(cx, cy + 12);
    g.lineTo(cx + 12, cy);
    g.stroke();
  }
  g.setLineDash([10, 14]);
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, py(cabinet.launchY));
  g.lineTo(w, py(cabinet.launchY));
  g.stroke();
  g.setLineDash([]);

  // Seam lanes: a dashed line inside each rail, chevrons pointing out through it.
  for (const side of [-1, 1]) {
    const x = side < 0 ? 18 * scale : w - 18 * scale;
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 2;
    g.setLineDash([6, 10]);
    g.beginPath();
    g.moveTo(x, py(cabinet.launchY));
    g.lineTo(x, py(cabinet.binTop));
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,255,255,0.32)';
    g.lineWidth = 3;
    for (let y = cabinet.launchY + 40; y < cabinet.binTop - 20; y += 62) {
      const cy = py(y);
      const tip = side < 0 ? 6 * scale : w - 6 * scale;
      const back = side < 0 ? 12 * scale : w - 12 * scale;
      g.beginPath();
      g.moveTo(back, cy - 10);
      g.lineTo(tip, cy);
      g.lineTo(back, cy + 10);
      g.stroke();
    }
  }

  // The reference curve a Galton board is printed with: the binomial these rows of pegs would
  // produce from a centre launch, normalised to its own peak. It is the instrument's prediction
  // to read landings against, not a forecast of payouts, so it stays faint. Drawn against both
  // bin rows, because a disc's face decides which way it falls.
  {
    const steps = new Set(pegs.map((peg) => peg.row)).size;
    // The normal a binomial over this many rows tends to: standard deviation sqrt(steps)/2 in
    // steps, so steps/(2*sqrt(steps)) across the width. Smooth, because interpolating the
    // coefficients themselves draws a tent at this few rows.
    const sd = 0.5 / Math.sqrt(steps);
    const at = (t: number): number => {
      const z = (t - 0.5) / sd;
      return Math.exp(-0.5 * z * z);
    };
    const rise = 132 * scale;
    const curve = (baseY: number, sign: number): void => {
      g.beginPath();
      for (let i = 0; i <= 192; i++) {
        const t = i / 192;
        const x = t * w;
        const y = baseY + sign * at(t) * rise;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    };
    g.strokeStyle = 'rgba(172,195,197,0.32)';
    g.lineWidth = 2.5;
    curve(py(cabinet.binTop) - 6 * scale, -1);
    if (cabinet.topBins) curve(py(cabinet.topBins.bottom) + 6 * scale, 1);
  }

  // Frame line.
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 2;
  g.strokeRect(6, 6, w - 12, h - 12);
  const texture = colourTexture(canvas);
  texture.generateMipmaps = true;
  return texture;
}

/**
 * Light pattern for the band's surface, one repeat: rulings across the band (they make the twist
 * legible), a pair of bright edge lines, faint lanes along it and two dotted runway lines.
 * u (canvas x) runs along the band, v (canvas y) across it; one repeat is a quarter of the band's
 * width long, hence the tall canvas.
 */
/**
 * The enclosure's floor and ceiling: ribs in two greys with a lit edge and a shadowed edge on
 * each, running along v. Laid with v pointing back into the box, perspective fans them out from
 * the middle, so on screen they are diagonal lines converging behind the board. Ribs laid at 45°
 * on the floor instead foreshortened into near-horizontal hairlines, the direction the frosted
 * glass blurs most, and vanished. Contrast is drawn heavy for the same reason.
 */
export function ribbedPlateTexture(tiles = 4): THREE.CanvasTexture {
  const size = 256;
  const period = size / tiles;
  const band = period * 0.5;
  const [canvas, g] = surface(size, size);
  g.fillStyle = '#2a2c31';
  g.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += period) {
    g.fillStyle = '#5a5f69';
    g.fillRect(x, 0, band, size);
    g.fillStyle = '#8d929d';
    g.fillRect(x, 0, 5, size);
    g.fillStyle = '#18191c';
    g.fillRect(x + band - 4, 0, 4, size);
  }
  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function tunnelTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 1024);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, 256, 1024);
  g.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 128; y < 1024; y += 128) g.fillRect(0, y - 1, 256, 2);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 3, 1024);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (const y of [256, 768]) {
    for (let x = 16; x < 256; x += 32) g.fillRect(x - 3, y - 3, 6, 6);
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fillRect(0, 10, 256, 6);
  g.fillRect(0, 1008, 256, 6);
  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Both sides of Violet Fusion carry the relic's combined dot and bars. The large cuts
 * and two sweeping inlays stay distinct even when the face is only twenty pixels across. */
export function fusionFaceTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 256);
  g.translate(128, 128);
  const turn = Math.PI * 2;
  const body = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  body.addColorStop(0, '#6120bc');
  body.addColorStop(0.47, '#8b39e7');
  body.addColorStop(0.76, '#531397');
  body.addColorStop(1, '#210d43');
  g.fillStyle = body;
  g.fillRect(-128, -128, 256, 256);

  // A ring of triangular amethyst facets around the darker central table.
  const cut = turn / 12;
  const crown = g.createLinearGradient(0, -60, 0, -99);
  crown.addColorStop(0, '#deaeff');
  crown.addColorStop(0.55, '#9b49fa');
  crown.addColorStop(1, '#460883');
  const pavilion = g.createLinearGradient(0, -60, 0, -99);
  pavilion.addColorStop(0, '#3a0976');
  pavilion.addColorStop(0.72, '#8728ef');
  pavilion.addColorStop(1, '#dfbfff');
  for (let i = 0; i < 12; i++) {
    g.save();
    g.rotate(i * cut);
    g.fillStyle = i % 2 ? crown : pavilion;
    g.beginPath();
    g.moveTo(0, -60);
    g.lineTo(-26, -99);
    g.lineTo(26, -99);
    g.fill();
    g.fillStyle = i % 2 ? pavilion : crown;
    g.beginPath();
    g.moveTo(0, -60);
    g.lineTo(26, -99);
    g.lineTo(30, -52);
    g.fill();
    g.restore();
  }

  // Each parent's colour sweeps into violet at the opposite tip of the gold setting.
  for (const colour of ['#1eacff', '#ff4628']) {
    const inlay = g.createLinearGradient(0, -112, 0, 112);
    inlay.addColorStop(0, '#f2caff');
    inlay.addColorStop(0.18, colour);
    inlay.addColorStop(0.8, colour);
    inlay.addColorStop(1, '#8735ef');
    g.beginPath();
    g.arc(0, 0, 107, -Math.PI / 2 + 0.045, Math.PI / 2 - 0.045);
    g.lineWidth = 26;
    g.strokeStyle = '#f9d186';
    g.stroke();
    g.lineWidth = 19;
    g.strokeStyle = inlay;
    g.stroke();
    g.rotate(Math.PI);
  }

  // Polished ivory in a recessed gold setting. The curved mesh supplies the moving glint.
  g.beginPath();
  g.arc(0, 0, 59, 0, turn);
  g.lineWidth = 4;
  g.strokeStyle = '#ffdd99';
  g.stroke();
  g.fillStyle = '#fff9e4';
  g.shadowColor = '#240335';
  g.shadowBlur = 7;
  g.shadowOffsetY = 3;
  g.beginPath();
  g.arc(0, 0, 21, 0, turn);
  g.fill();
  for (const x of [-38, 38]) {
    g.beginPath();
    g.roundRect(x - 8, -29, 16, 58, 7);
    g.fill();
  }
  return colourTexture(canvas);
}

/**
 * One face of a chip: enamel in the face colour, twelve white edge inserts, an inlaid brass
 * ring, fine engraving, and the face's mark in white (GDD §8: cobalt one dot, vermilion two
 * bars). The canvas edge is the face's edge.
 */
export function chipFaceTexture(
  face: Face,
  ring: readonly string[] = ['#e7c685'],
  /** Paint the face this colour instead of cobalt or vermilion (the solid black negadisc). */
  solid?: string,
  design?: DiscId,
  mark = 0,
): THREE.CanvasTexture {
  const size = 256;
  const c = size / 2;
  const [canvas, g] = surface(size, size);
  const colours = solid ? { light: '#34343c', base: solid, deep: '#000000' } : FACE_CSS[face];
  // Deeper enamel at the perimeter. The moving highlight comes from the curved surface.
  const body = g.createRadialGradient(c, c, 0, c, c, c);
  body.addColorStop(0, colours.base);
  body.addColorStop(0.56, colours.base);
  body.addColorStop(1, colours.deep);
  g.fillStyle = body;
  g.beginPath();
  g.arc(c, c, c, 0, Math.PI * 2);
  g.fill();

  // Edge inserts.
  g.fillStyle = solid ? '#2a2a31' : '#e8d7b2';
  for (let i = 0; i < 12; i++) {
    g.save();
    g.translate(c, c);
    g.rotate((i / 12) * Math.PI * 2);
    g.beginPath();
    g.roundRect(-c * 0.07, -c * 0.96, c * 0.14, c * 0.16, 2);
    g.fill();
    g.restore();
  }
  // Inlaid ring (brass, or a Mint tier's colours, each taking an equal arc) and engraving.
  g.lineWidth = ring.length > 1 || ring[0] !== '#e7c685' ? 22 : 4;
  ring.forEach((colour, i) => {
    g.strokeStyle = colour;
    g.beginPath();
    const turn = (Math.PI * 2) / ring.length;
    g.arc(c, c, c * 0.7, -Math.PI / 2 + i * turn, -Math.PI / 2 + (i + 1) * turn);
    g.stroke();
  });
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 2;
  for (const r of [0.62, 0.76]) {
    g.beginPath();
    g.arc(c, c, c * r, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * c * 0.38, c + Math.sin(a) * c * 0.38);
    g.lineTo(c + Math.cos(a) * c * 0.58, c + Math.sin(a) * c * 0.58);
    g.stroke();
  }

  // The face's mark: on a solid face only a faint emboss, so the disc reads as all black.
  g.fillStyle = solid ? '#3b3b44' : '#ffffff';
  g.shadowColor = 'rgba(0,0,0,0.35)';
  g.shadowBlur = 6;
  if (design === 'loadedDie') {
    const n = Math.max(1, mark);
    const pips: number[][] = [];
    if (n % 2 === 1) pips.push([0, 0]);
    if (n >= 2) pips.push([-1, -1], [1, 1]);
    if (n >= 4) pips.push([1, -1], [-1, 1]);
    if (n === 6) pips.push([-1, 0], [1, 0]);
    for (const [x, y] of pips) {
      g.beginPath();
      g.arc(c + x! * c * 0.32, c + y! * c * 0.32, c * 0.115, 0, Math.PI * 2);
      g.fill();
    }
  } else if (design === 'flywheel') {
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i * 2 * Math.PI) / 3);
      g.fillStyle = i < mark ? '#eade9f' : '#433f45';
      g.fillRect(-c * 0.1, -c * 0.55, c * 0.2, c * 0.55);
      g.restore();
    }
  } else if (design === 'seamTwin') {
    g.strokeStyle = '#fff5dc';
    g.lineWidth = c * 0.12;
    g.beginPath();
    g.moveTo(c, c * 1.52);
    g.lineTo(c, c);
    g.lineTo(c * 0.62, c * 0.55);
    g.moveTo(c, c);
    g.lineTo(c * 1.38, c * 0.55);
    g.stroke();
  } else if (design === 'switchback' || design === 'deadeye' || design === 'honeycomb') {
    g.strokeStyle = '#fff5dc';
    g.lineWidth = c * 0.095;
    g.beginPath();
    if (design === 'switchback') {
      g.moveTo(c * 1.35, c * 0.5);
      g.lineTo(c * 0.66, c);
      g.lineTo(c * 1.35, c * 1.5);
    } else if (design === 'deadeye') {
      g.arc(c, c, c * 0.48, 0, Math.PI * 2);
      g.moveTo(c * 1.1, c);
      g.arc(c, c, c * 0.1, 0, Math.PI * 2);
    } else {
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        g.lineTo(c + Math.cos(angle) * c * 0.52, c + Math.sin(angle) * c * 0.52);
      }
      g.closePath();
    }
    g.stroke();
  } else if (design === 'carbonCopy') {
    const part = PART_IDS[mark - 2];
    g.strokeStyle = '#eadbad';
    g.lineWidth = 8;
    g.strokeRect(c * 0.54, c * 0.56, c * 0.72, c * 0.72);
    g.fillStyle = part
      ? '#' + PART_COLORS[part].toString(16).padStart(6, '0')
      : mark
        ? '#e9c789'
        : '#524e5a';
    g.fillRect(c * 0.72, c * 0.76, c * 0.72, c * 0.72);
    g.strokeRect(c * 0.72, c * 0.76, c * 0.72, c * 0.72);
  } else if (face === 0) {
    g.beginPath();
    g.arc(c, c, c * 0.2, 0, Math.PI * 2);
    g.fill();
  } else {
    for (const dx of [-0.17, 0.17]) {
      g.beginPath();
      g.roundRect(c + dx * c - c * 0.065, c - c * 0.3, c * 0.13, c * 0.6, 5);
      g.fill();
    }
  }
  return colourTexture(canvas);
}

/**
 * The chip's edge, wrapped round its rim: the front half cobalt, the back half vermilion, a
 * brass seam between them, and eight white inserts across both. A chip seen edge-on shows both
 * faces at once.
 */
export function chipRimTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(512, 64);
  // Canvas top is the front (+z) side once wrapped.
  g.fillStyle = FACE_CSS[0].base;
  g.fillRect(0, 0, 512, 32);
  g.fillStyle = FACE_CSS[1].base;
  g.fillRect(0, 32, 512, 32);
  g.fillStyle = '#e7c685';
  g.fillRect(0, 30, 512, 4);
  g.fillStyle = '#f6f1e6';
  for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 18, 14, 28, 36);
  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Soft white radial falloff for washes, halos and soft shadows. */
export function glowTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(128, 128);
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  return colourTexture(canvas);
}

/** Three overlapping wisps with feathered edges, tinted by the chip at emission. */
export function airPuffTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(64, 64);
  for (const [x, y, radius] of [
    [23, 34, 20],
    [37, 25, 21],
    [44, 38, 16],
  ] as const) {
    const wisp = g.createRadialGradient(x, y, 0, x, y, radius);
    wisp.addColorStop(0, 'rgba(255,255,255,0.76)');
    wisp.addColorStop(0.5, 'rgba(255,255,255,0.42)');
    wisp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = wisp;
    g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return colourTexture(canvas);
}

/** A disc-shaped shadow with a soft edge, for projected silhouettes. */
export function shadowTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(128, 128);
  const shadow = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  shadow.addColorStop(0, 'rgba(255,255,255,1)');
  shadow.addColorStop(0.72, 'rgba(255,255,255,0.95)');
  shadow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = shadow;
  g.fillRect(0, 0, 128, 128);
  return colourTexture(canvas);
}

/** The sky the cabinet hangs in: its size in pixels, square so it can cover any screen. */
const BACKDROP_SIZE = 1536;

/**
 * A painted day sky: cerulean deepening toward the top, paling to a warm haze lower down, with
 * crisp-topped cumulus shaded underneath, the way a surrealist paints a sky behind an object
 * that should not be floating in it. Square, cropped to cover the screen by the stage. The grain
 * seed is fixed, so the sky is the same on every visit.
 */
export function backdropTexture(): THREE.CanvasTexture {
  const size = BACKDROP_SIZE;
  const [canvas, g] = surface(size, size);
  const sky = g.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#3d6c9c');
  sky.addColorStop(0.32, '#6a97c2');
  sky.addColorStop(0.66, '#a9c3d6');
  sky.addColorStop(0.9, '#ddd5c3');
  sky.addColorStop(1, '#e8dcc4');
  g.fillStyle = sky;
  g.fillRect(0, 0, size, size);

  const random = grain(0x5ca1e);
  /** One cumulus: a flat base, a heaped top, lit from the upper left, blue-grey underneath. */
  const cloud = (cx: number, cy: number, width: number, height: number): void => {
    const [puffCanvas, p] = surface(Math.ceil(width * 1.3), Math.ceil(height * 1.6));
    const ox = width * 0.15;
    const base = height * 1.25;
    const puffs: [number, number, number][] = [];
    const count = 7 + Math.floor(random() * 5);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      // Heaped in the middle, low at the ends.
      const swell = Math.sin(t * Math.PI);
      const r = height * (0.22 + 0.42 * swell) * (0.85 + random() * 0.3);
      const x = ox + t * width + (random() - 0.5) * width * 0.06;
      const y = base - r * (0.55 + random() * 0.35);
      puffs.push([x, y, r]);
    }
    // Shadowed underside first, then the lit body over it, nudged up and left.
    p.fillStyle = '#9fb0c2';
    for (const [x, y, r] of puffs) {
      p.beginPath();
      p.arc(x, y, r, 0, Math.PI * 2);
      p.fill();
    }
    for (const [x, y, r] of puffs) {
      const light = p.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
      light.addColorStop(0, '#fffdf8');
      light.addColorStop(0.6, '#f1eee8');
      light.addColorStop(1, 'rgba(214,222,229,0)');
      p.fillStyle = light;
      p.beginPath();
      p.arc(x - r * 0.06, y - r * 0.1, r * 0.94, 0, Math.PI * 2);
      p.fill();
    }
    // A flat base: everything below it fades out.
    p.globalCompositeOperation = 'destination-out';
    const cut = p.createLinearGradient(0, base - height * 0.08, 0, base + height * 0.06);
    cut.addColorStop(0, 'rgba(0,0,0,0)');
    cut.addColorStop(1, 'rgba(0,0,0,1)');
    p.fillStyle = cut;
    p.fillRect(0, base - height * 0.08, puffCanvas.width, puffCanvas.height);
    g.save();
    g.filter = 'blur(1.2px)';
    g.drawImage(puffCanvas, cx - ox - width / 2, cy - base);
    g.restore();
  };
  // Placed so a phone in portrait sees clouds above and below the board, and a wide screen sees
  // them on either side; smaller and fainter toward the haze, as distance would have it.
  const clouds: readonly (readonly [number, number, number])[] = [
    [0.5, 0.17, 0.3],
    [0.2, 0.09, 0.26],
    [0.83, 0.13, 0.22],
    [0.08, 0.36, 0.18],
    [0.92, 0.42, 0.2],
    [0.13, 0.62, 0.15],
    [0.88, 0.7, 0.14],
    [0.4, 0.86, 0.17],
    [0.7, 0.92, 0.12],
  ];
  for (const [x, y, w] of clouds) cloud(x * size, y * size, w * size, w * size * 0.36);

  // Fine paint grain, so the flat sky reads as a painted surface and does not band.
  for (let i = 0; i < 60000; i++) {
    const light = random() < 0.5;
    g.fillStyle = light
      ? `rgba(255,252,244,${random() * 0.035})`
      : `rgba(40,48,60,${random() * 0.03})`;
    g.fillRect(random() * size, random() * size, 1.5, 1.5);
  }
  return colourTexture(canvas);
}

/** A soft column of light, brightest at the top: the aiming beam under the idle chip. */
export function beamTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(64, 256);
  const across = g.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0, 'rgba(255,255,255,0)');
  across.addColorStop(0.5, 'rgba(255,255,255,1)');
  across.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = across;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const down = g.createLinearGradient(0, 0, 0, 256);
  down.addColorStop(0, 'rgba(0,0,0,1)');
  down.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = down;
  g.fillRect(0, 0, 64, 256);
  return colourTexture(canvas);
}

/** Two broad diagonal reflections, as a window would leave on a sheet of glass. */
export function sheenTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 512);
  const bands: [number, number, number][] = [
    [0.18, 0.1, 0.5],
    [0.34, 0.035, 0.8],
    [0.72, 0.16, 0.35],
  ];
  for (const [at, width, strength] of bands) {
    const shine = g.createLinearGradient(0, 0, 256, 512);
    shine.addColorStop(Math.max(0, at - width), 'rgba(255,255,255,0)');
    shine.addColorStop(at, `rgba(255,255,255,${strength})`);
    shine.addColorStop(Math.min(1, at + width), 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.fillRect(0, 0, 256, 512);
  }
  return colourTexture(canvas);
}

/** Reflection and internal edge on a payout slab, shared across both rows. */
export function slabReflectionTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(256, 192);
  const pane = g.createLinearGradient(0, 0, 256, 100);
  for (const [at, colour] of [
    [0, 'rgba(108,184,182,0.22)'],
    [0.25, 'rgba(113,186,186,0.07)'],
    [0.26, 'rgba(255,255,255,0.62)'],
    [0.39, 'rgba(255,255,255,0.22)'],
    [0.4, 'rgba(97,169,169,0.12)'],
    [0.74, 'rgba(107,178,177,0.17)'],
    [0.75, 'rgba(255,255,255,0.48)'],
    [0.78, 'rgba(255,255,255,0.26)'],
    [0.79, 'rgba(118,189,186,0.24)'],
    [1, 'rgba(93,167,166,0.27)'],
  ] as const)
    pane.addColorStop(at, colour);
  g.beginPath();
  g.roundRect(2, 2, 252, 188, 13);
  g.fillStyle = pane;
  g.fill();
  const bevel = g.createLinearGradient(0, 0, 60, 192);
  bevel.addColorStop(0, 'rgba(255,255,255,0.96)');
  bevel.addColorStop(0.4, 'rgba(161,190,188,0.8)');
  bevel.addColorStop(1, 'rgba(71,142,140,0.68)');
  g.strokeStyle = bevel;
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(4, 4, 248, 184, 11);
  g.stroke();
  return colourTexture(canvas);
}

/** Height of the drop meter's texture; its width is `METER_TEXTURE_WIDTH`. */
export const METER_TEXTURE_WIDTH = 1024;
export const METER_TEXTURE_HEIGHT = 72;

/**
 * The drop meter along the launch line: an inked groove with a tick every tenth, gold crit
 * notches marked "+1", and red zones hatched like warning tape with a minus sign. `zones` are in
 * meter positions, 0..`span`, and the texture spans the whole line.
 */
export function meterTexture(zones: readonly MeterZone[], span: number): THREE.CanvasTexture {
  const W = METER_TEXTURE_WIDTH;
  const H = METER_TEXTURE_HEIGHT;
  const [canvas, g] = surface(W, H);
  const mid = H / 2;
  const x = (at: number): number => (at / span) * W;
  const plate = (x0: number, x1: number, height: number): void => {
    g.beginPath();
    g.roundRect(x0 + 1.5, mid - height / 2, Math.max(4, x1 - x0 - 3), height, 6);
  };

  // The groove the chip rides in, with a tick every tenth of the line.
  g.fillStyle = 'rgba(35,33,28,0.32)';
  g.beginPath();
  g.roundRect(0, mid - 5, W, 10, 5);
  g.fill();
  g.fillStyle = 'rgba(35,33,28,0.4)';
  for (let i = 0; i <= 10; i++) {
    const tx = Math.min(W - 4, Math.max(0, x((i * span) / 10) - 2));
    g.fillRect(tx, mid - (i % 5 === 0 ? 18 : 12), 4, i % 5 === 0 ? 36 : 24);
  }

  for (const zone of zones) {
    const x0 = x(zone.from);
    const x1 = x(zone.to);
    const cx = (x0 + x1) / 2;
    if (zone.kind === 'void') {
      plate(x0, x1, 56);
      g.fillStyle = '#070709';
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.lineWidth = 6;
      for (let hx = x0 - H; hx < x1 + H; hx += 18) {
        g.beginPath();
        g.moveTo(hx, mid + 30);
        g.lineTo(hx + 50, mid - 30);
        g.stroke();
      }
      g.restore();
      plate(x0, x1, 56);
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = 2;
      g.stroke();
    } else if (zone.kind === 'red') {
      plate(x0, x1, 54);
      g.fillStyle = '#8b262f';
      g.fill();
      // Warning-tape hatching, clipped to the plate.
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 7;
      for (let hx = x0 - H; hx < x1 + H; hx += 20) {
        g.beginPath();
        g.moveTo(hx, mid + 30);
        g.lineTo(hx + 50, mid - 30);
        g.stroke();
      }
      g.restore();
      plate(x0, x1, 54);
      g.strokeStyle = '#622117';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(cx - 12, mid - 4, 24, 8, 4);
      g.fill();
    } else {
      plate(x0, x1, 68);
      g.fillStyle = '#dfb459';
      g.fill();
      g.strokeStyle = '#835d28';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = '#23211c';
      g.font = '900 46px "Alegreya Sans", "Trebuchet MS", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('+1', cx, mid + 2);
    }
  }
  return colourTexture(canvas);
}

/**
 * Escher-inspired continuous etched perspective & diamond-facet tessellation lines for the
 * dichroic crystal Möbius band. Drawn as crisp white/silver frost on black so it drives both
 * emissive etch lines and subtle glass surface refraction.
 */
export function escherTessellationTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const [canvas, g] = surface(W, H);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, W, H);

  // Fine continuous longitudinal guide tracks along the ribbon's single edge.
  g.strokeStyle = 'rgba(255,255,255,0.68)';
  g.lineWidth = 3;
  for (const y of [16, H - 16]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(220,238,255,0.28)';
  g.lineWidth = 1.5;
  for (const f of [0.16, 0.34, 0.5, 0.66, 0.84]) {
    const y = f * H;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }

  // Crisp cross-ribs that make the 180° half-twist immediately legible behind the glass.
  g.strokeStyle = 'rgba(255,255,255,0.44)';
  g.lineWidth = 2;
  for (const x of [0, W / 2]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }

  // Delicate Escher diamond-prism facet lattice inside the tracks.
  g.strokeStyle = 'rgba(215,235,255,0.24)';
  g.lineWidth = 1.5;
  const stepY = H / 4;
  for (let row = 0; row < 4; row++) {
    const y0 = row * stepY;
    const ym = y0 + stepY / 2;
    const y1 = y0 + stepY;
    g.beginPath();
    g.moveTo(0, ym);
    g.lineTo(W / 2, y0);
    g.lineTo(W, ym);
    g.lineTo(W / 2, y1);
    g.closePath();
    g.stroke();
  }

  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  return texture;
}

/**
 * Honed Roman travertine limestone albedo texture: warm alabaster/sand strata with fine organic
 * mineral veining for the de Chirico arch alcoves and Galton board stone frame.
 */
export function travertineTexture(): THREE.CanvasTexture {
  const S = 512;
  const [canvas, g] = surface(S, S);
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, '#e3e0da');
  grad.addColorStop(0.5, '#d6d2ca');
  grad.addColorStop(1, '#cbc6bc');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);

  // Subtle diagonal pale Carrara marble mineral veining (zero horizontal wood-like bands).
  for (let i = 0; i < 28; i++) {
    const startX = ((i * 37) % S) - S * 0.25;
    const alpha = 0.04 + (i % 4) * 0.014;
    g.strokeStyle = i % 3 === 0 ? `rgba(116,120,126,${alpha})` : `rgba(255,254,250,${alpha * 1.4})`;
    g.lineWidth = 1.5 + (i % 4) * 1.1;
    g.beginPath();
    g.moveTo(startX, 0);
    for (let y = 0; y <= S; y += 32) {
      g.lineTo(startX + y * 0.52 + Math.sin(y * 0.025 + i * 1.3) * 11, y);
    }
    g.stroke();
  }

  // Fine pale limestone mineral flecks.
  for (let i = 0; i < 240; i++) {
    const hx = (Math.sin(i * 127.1 + 31.7) * 43758.5453) % 1;
    const hy = (Math.sin(i * 269.5 + 18.3) * 43758.5453) % 1;
    g.fillStyle = i % 2 === 0 ? 'rgba(112,116,122,0.12)' : 'rgba(255,255,255,0.16)';
    g.fillRect(Math.abs(hx) * S, Math.abs(hy) * S, 2 + (i % 3), 1.4);
  }

  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.generateMipmaps = true;
  return texture;
}

/** Matching micro-bump map for honed travertine stone pores and veining. */
export function travertineBumpTexture(): THREE.CanvasTexture {
  const S = 256;
  const [canvas, g] = surface(S, S);
  g.fillStyle = '#888888';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * S;
    g.fillStyle = i % 2 === 0 ? 'rgba(90,90,90,0.22)' : 'rgba(165,165,165,0.18)';
    g.fillRect(0, y, S, 2 + (i % 4));
  }
  for (let i = 0; i < 240; i++) {
    const hx = (Math.sin(i * 93.7 + 12.1) * 43758.5453) % 1;
    const hy = (Math.sin(i * 211.3 + 47.9) * 43758.5453) % 1;
    g.fillStyle = 'rgba(40,40,40,0.38)';
    g.fillRect(Math.abs(hx) * S, Math.abs(hy) * S, 3 + (i % 4), 1.5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.needsUpdate = true;
  return texture;
}
