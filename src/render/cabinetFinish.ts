import * as THREE from 'three';
import { ROUNDS, type Cabinet } from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';

// The cabinet follows the Contract, even when Endless starts reusing the daylight paintings.
const finishes = {
  brass: { metal: '#dab474', enamel: '#24394a', light: '#96c5da' },
  copper: { metal: '#f1a56d', enamel: '#103e3e', light: '#72e0c4' },
  lapis: { metal: '#f4c563', enamel: '#142855', light: '#70bfff' },
  eclipse: { metal: '#ffcf70', enamel: '#241936', light: '#ef9c58' },
  endless: { metal: '#c5eaff', enamel: '#13253d', light: '#7ff4ec' },
};
type Finish = keyof typeof finishes;
const turn = Math.PI * 2;

export function cabinetFinish(level: number): Finish {
  if (level > ROUNDS.length) return 'endless';
  if (level === ROUNDS.length) return 'eclipse';
  if (level >= 7) return 'lapis';
  if (level >= 4) return 'copper';
  return 'brass';
}

export function finishPalette(level: number) {
  return finishes[cabinetFinish(level)];
}

function plate(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { g, texture };
}

// A single milled strip runs along the stiles and turns sideways across both caps.
function border(g: CanvasRenderingContext2D, finish: Finish) {
  const { metal, enamel, light } = finishes[finish];
  const { width, height } = g.canvas;
  const bevel = g.createLinearGradient(0, 0, width, 0);
  bevel.addColorStop(0, '#171415');
  bevel.addColorStop(0.09, metal);
  bevel.addColorStop(0.18, '#fff1bf');
  bevel.addColorStop(0.26, '#654327');
  bevel.addColorStop(0.32, '#090e1c');
  bevel.addColorStop(0.62, enamel);
  bevel.addColorStop(0.7, metal);
  bevel.addColorStop(0.84, '#775833');
  bevel.addColorStop(1, '#12121a');
  g.fillStyle = bevel;
  g.fillRect(0, 0, width, height);
  const glint = g.createLinearGradient(0, 0, 0, height);
  for (const stop of [0, 0.5]) {
    glint.addColorStop(stop, '#080812aa');
    glint.addColorStop(stop + 0.14, '#130f2000');
    glint.addColorStop(stop + 0.19, '#fff9d666');
    glint.addColorStop(stop + 0.27, '#ffeacf00');
  }
  glint.addColorStop(1, '#080812aa');
  g.fillStyle = glint;
  g.fillRect(0, 0, width, height);

  // Streaks follow the cut. A few paired hairlines break up the reflected
  // highlight, always in the same places when the cabinet is repainted.
  let seed = 861;
  const grain = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 260; i++) {
    const x = grain() < 0.5 ? 2 + grain() * 6 : 22 + grain() * 6;
    g.fillStyle = i % 3 ? '#ffe8be29' : '#341a0e3e';
    g.fillRect(x, grain() * height, 0.85, 6 + grain() * 80);
  }
  for (let i = 0; i < 22; i++) {
    const x = grain() * width,
      y = grain() * height;
    g.fillStyle = '#39241473';
    g.fillRect(x, y, 1.3, 16);
    g.fillStyle = '#fff6d59c';
    g.fillRect(x + 1.3, y + 1, 0.7, 14);
  }

  // Repeat the late-game motif outside the peg field, even on a fully equipped board.
  if (finish === 'endless') {
    g.save();
    g.fillStyle = enamel;
    g.fillRect(3, 0, width - 6, height);
    for (const side of [-1, 1]) {
      g.strokeStyle = side === 1 ? metal : light;
      g.lineWidth = 5;
      g.beginPath();
      for (let y = 0; y <= height; y += 2) {
        g.lineTo(width / 2 + side * 10 * Math.sin((turn * 9 * y) / height), y);
      }
      g.stroke();
    }
    g.restore();
    return;
  }
  // Pierced lozenges become closer together as the setting gains ornament.
  const count = finish === 'brass' ? 4 : finish === 'copper' ? 8 : 12;
  for (let i = 0; i < count; i++) {
    const y = (height * (i + 0.5)) / count;
    if (finish === 'eclipse') {
      const corona = g.createRadialGradient(16, y, 8, 16, y, 33);
      corona.addColorStop(0, '#fff5ac');
      corona.addColorStop(0.3, light);
      corona.addColorStop(1, '#ff770000');
      g.fillStyle = corona;
      g.fillRect(0, y - 33, width, 66);
      g.fillStyle = enamel;
      g.beginPath();
      g.arc(16, y, 9, 0, turn);
      g.fill();
      continue;
    }
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(16, y - 23);
    g.lineTo(29, y);
    g.lineTo(16, y + 23);
    g.lineTo(3, y);
    g.closePath();
    g.fill();
    g.fillStyle = enamel;
    g.fillRect(9, y - 8, 14, 16);
    g.fillStyle = light;
    g.fillRect(12, y - 5, 8, 10);
  }
}

function engraving(g: CanvasRenderingContext2D, finish: Finish, radius: number) {
  const { metal, light } = finishes[finish];
  g.save();
  g.scale(radius, radius);
  const ring = (r: number) => {
    g.beginPath();
    g.arc(0, 0, r, 0, turn);
    g.stroke();
  };
  g.strokeStyle = metal;
  g.lineWidth = 0.008;
  g.globalAlpha = 0.43;
  ring(1);
  ring(0.91);
  g.fillStyle = metal;
  for (let i = 0; i < 72; i++) {
    g.fillRect(-0.004, -0.987, 0.008, i % 6 === 0 ? 0.066 : 0.025);
    g.rotate(turn / 72);
  }
  g.globalAlpha = 0.31;
  g.strokeStyle = light;
  // Intersecting compass circles give way to the eclipse and finally a twisted double loop.
  if (finish === 'copper') {
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(0.44, 0, 0.44, 0, turn);
      g.stroke();
      g.rotate(turn / 6);
    }
  } else if (finish === 'endless') {
    g.globalAlpha = 0.5;
    for (let j = -2; j <= 2; j++) {
      g.beginPath();
      for (let i = 0; i <= 192; i++) {
        const t = (turn * i) / 192;
        g.lineTo(
          0.79 * Math.sin(t) + j * 0.04 * Math.cos(t),
          0.42 * Math.sin(2 * t) + j * 0.04 * Math.sin(t),
        );
      }
      g.stroke();
    }
  } else {
    for (const tilt of [-0.52, 0.52]) {
      g.beginPath();
      g.ellipse(0, 0, 0.9, 0.42, tilt, 0, turn);
      g.stroke();
    }
    if (finish === 'eclipse') {
      const sun = g.createRadialGradient(0, 0, 0.36, 0, 0, 0.78);
      sun.addColorStop(0, '#ffb341');
      sun.addColorStop(1, '#ff9b1500');
      g.fillStyle = sun;
      g.fillRect(-1, -1, 2, 2);
      g.fillStyle = '#080418';
      g.globalAlpha = 0.8;
      g.beginPath();
      g.arc(0, 0, 0.36, 0, turn);
      g.fill();
      g.strokeStyle = metal;
      g.lineWidth = 0.018;
      ring(0.36);
    }
  }
  g.restore();
}

/** Print the inner shadow, reflected edge light and level engraving together on the existing
 * cavity plane. All coordinates remain in cabinet space, including on legacy layouts. */
function well(g: CanvasRenderingContext2D, finish: Finish, cabinet: Cabinet, frame: CabinetFrame) {
  const { enamel, light, metal } = finishes[finish];
  const w = g.canvas.width;
  const h = g.canvas.height;
  g.clearRect(0, 0, w, h);
  const y = (p: number) => (h * (p - frame.top)) / (frame.bottom - frame.top);
  const top = y(cabinet.topBins?.bottom ?? cabinet.launchY);
  const bottom = y(cabinet.binTop);
  const field = g.createLinearGradient(0, 0, w, h);
  field.addColorStop(0, light + '48');
  field.addColorStop(0.38, enamel + '35');
  field.addColorStop(0.78, enamel + '99');
  field.addColorStop(1, metal + '40');
  g.fillStyle = field;
  g.fillRect(0, 0, w, h);
  if (finish !== 'brass') {
    g.save();
    g.translate(w / 2, (top + bottom) / 2);
    engraving(g, finish, Math.min(w, bottom - top) * 0.428);
    g.restore();
  }
  // Deep lip under the upper-left key, a bounced highlight on the opposite bevel.
  for (const side of [-1, 1]) {
    g.save();
    if (side === 1) {
      g.translate(w, h);
      g.rotate(Math.PI);
    }
    const edge = g.createLinearGradient(0, 0, w * 0.17, 0);
    edge.addColorStop(0, '#030710fa');
    edge.addColorStop(0.12, side === 1 ? '#050b16be' : '#071221eb');
    edge.addColorStop(0.2, light + (side === 1 ? 'bf' : '73'));
    edge.addColorStop(0.25, enamel + 'a8');
    edge.addColorStop(1, enamel + '00');
    g.fillStyle = edge;
    g.fillRect(0, 0, w * 0.17, h);
    g.restore();
  }
  for (const bank of [top, bottom]) {
    const dir = bank === top ? 1 : -1;
    const shade = g.createLinearGradient(0, bank, 0, bank + dir * w * 0.11);
    shade.addColorStop(0, '#030812ce');
    shade.addColorStop(0.4, '#04091752');
    shade.addColorStop(1, '#03081200');
    g.fillStyle = shade;
    g.fillRect(0, bank, w, dir * w * 0.11);
    g.fillStyle = metal;
    g.fillRect(0, bank, w, 2);
  }
}

/** Reuse both GPU allocations. A render of the same finish never repaints the canvases. */
export function createCabinetInlay(cabinet: Cabinet, frame: CabinetFrame) {
  const strip = plate(32, 1024);
  const field = plate(
    768,
    Math.round((768 * (frame.bottom - frame.top)) / (cabinet.railRight - cabinet.railLeft)),
  );
  let current: Finish | undefined;
  return {
    trim: strip.texture,
    cavity: field.texture,
    apply(level: number) {
      const finish = cabinetFinish(level);
      if (finish === current) return;
      current = finish;
      border(strip.g, finish);
      well(field.g, finish, cabinet, frame);
      strip.texture.needsUpdate = true;
      field.texture.needsUpdate = true;
      return finishes[finish];
    },
  };
}
