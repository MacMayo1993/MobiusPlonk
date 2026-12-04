import * as THREE from 'three';
import { buildPegs, type Cabinet } from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';

/**
 * Procedural textures drawn on 2D canvases at startup, so the game ships no image files.
 * Each uses a fixed-seed generator: the board looks the same on every load.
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

/**
 * The enamel playfield between the rails: warm paper grain, a vignette, peg sockets, seam
 * chevrons along both rails and a faint Möbius emblem behind the peg field.
 */
export function boardTexture(cabinet: Cabinet, frame: CabinetFrame): THREE.CanvasTexture {
  const playWidth = cabinet.railRight - cabinet.railLeft;
  const boardHeight = frame.bottom - frame.top;
  const scale = 1024 / boardHeight;
  const [canvas, g] = surface(Math.round(playWidth * scale), 1024);
  const px = (x: number): number => (x - cabinet.railLeft) * scale;
  const py = (y: number): number => (y - frame.top) * scale;
  const w = canvas.width;
  const h = canvas.height;
  const random = grain(0x5eed);

  const base = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, h * 0.75);
  base.addColorStop(0, '#f8f3e6');
  base.addColorStop(0.65, '#efe6d0');
  base.addColorStop(1, '#d9ccad');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  // Paper grain.
  for (let i = 0; i < 9000; i++) {
    const shade = random() < 0.5 ? '90,70,40' : '255,255,255';
    g.fillStyle = `rgba(${shade},${0.025 + random() * 0.05})`;
    g.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5);
  }

  // Möbius emblem: the boundary of a twisted ring, seen at a tilt.
  g.save();
  g.translate(w / 2, py((cabinet.launchY + cabinet.binTop) / 2));
  g.strokeStyle = 'rgba(140,104,35,0.10)';
  g.lineWidth = 5;
  const radius = w * 0.3;
  g.beginPath();
  for (let i = 0; i <= 720; i++) {
    const u = (i / 720) * 4 * Math.PI;
    const ring = 1 + 0.42 * Math.cos(u / 2);
    const x = ring * Math.cos(u);
    const y = ring * Math.sin(u) * 0.55 + 0.42 * Math.sin(u / 2) * 0.8;
    if (i === 0) g.moveTo(x * radius, y * radius);
    else g.lineTo(x * radius, y * radius);
  }
  g.stroke();
  g.lineWidth = 2;
  for (let i = 0; i < 28; i++) {
    const u = (i / 28) * 2 * Math.PI;
    g.beginPath();
    for (const v of [-0.42, 0.42]) {
      const ring = 1 + v * Math.cos(u / 2);
      const x = ring * Math.cos(u);
      const y = ring * Math.sin(u) * 0.55 + v * Math.sin(u / 2) * 0.8;
      if (v < 0) g.moveTo(x * radius, y * radius);
      else g.lineTo(x * radius, y * radius);
    }
    g.stroke();
  }
  g.restore();

  // Seam chevrons: both rails lead off the board and around the band.
  g.strokeStyle = 'rgba(140,104,35,0.22)';
  g.lineWidth = 3;
  const chevron = 10;
  for (let y = py(cabinet.launchY) + 20; y < py(cabinet.binTop) - 10; y += 34) {
    for (const [x, dir] of [
      [14, -1],
      [w - 14, 1],
    ] as const) {
      g.beginPath();
      g.moveTo(x - dir * chevron * 0.6, y - chevron);
      g.lineTo(x + dir * chevron * 0.4, y);
      g.lineTo(x - dir * chevron * 0.6, y + chevron);
      g.stroke();
    }
  }

  // Peg sockets: a pressed ring under every peg grounds the brass posts.
  for (const peg of buildPegs(cabinet)) {
    const cx = px(peg.x);
    const cy = py(peg.y);
    const r = (cabinet.pegRadius + 5) * scale;
    const socket = g.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
    socket.addColorStop(0, 'rgba(80,60,30,0.20)');
    socket.addColorStop(0.8, 'rgba(80,60,30,0.10)');
    socket.addColorStop(1, 'rgba(80,60,30,0)');
    g.fillStyle = socket;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  }

  // Edge vignette.
  const shade = g.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, 'rgba(60,40,10,0.22)');
  shade.addColorStop(0.08, 'rgba(60,40,10,0)');
  shade.addColorStop(0.92, 'rgba(60,40,10,0)');
  shade.addColorStop(1, 'rgba(60,40,10,0.22)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);

  return colourTexture(canvas);
}

/**
 * Emissive pattern for the Möbius band: rulings across the band (they show the twist), two
 * edge lines and chevrons down the middle. u runs along the band, v across it.
 */
export function bandTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(512, 256);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 2;
  for (let x = 0; x < 512; x += 32) {
    g.beginPath();
    g.moveTo(x + 1, 0);
    g.lineTo(x + 1, 256);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 4;
  for (const y of [10, 246]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.lineWidth = 7;
  g.lineJoin = 'round';
  for (let x = 32; x < 512; x += 128) {
    g.beginPath();
    g.moveTo(x, 96);
    g.lineTo(x + 30, 128);
    g.lineTo(x, 160);
    g.stroke();
  }
  const texture = colourTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Soft white radial falloff for additive glows and halos. */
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

/** The void around the cabinet: a deep green-black with a lift behind the board. */
export function backdropTexture(): THREE.CanvasTexture {
  const [canvas, g] = surface(512, 512);
  const sky = g.createRadialGradient(256, 236, 0, 256, 256, 380);
  sky.addColorStop(0, '#1d3d36');
  sky.addColorStop(0.45, '#0e201c');
  sky.addColorStop(1, '#040807');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  // Dither so the gradient does not band.
  const random = grain(0xd17);
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = `rgba(255,255,255,${random() * 0.025})`;
    g.fillRect(random() * 512, random() * 512, 1, 1);
  }
  return colourTexture(canvas);
}
