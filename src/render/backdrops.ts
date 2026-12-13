import { skyFor } from './sky.ts';
import * as THREE from 'three';

export interface BackdropSpec {
  readonly key: string;
  readonly sky: ReturnType<typeof skyFor>;
  readonly url: string;
  readonly chiralFlip: boolean;
  readonly keyHex: number;
  readonly keyIntensity: number;
  readonly rimHex: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
}

interface LevelPalette {
  readonly file: string;
  readonly keyHex: number;
  readonly keyIntensity: number;
  readonly rimHex: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
}

/**
 * 10-Level Surrealist & Non-Euclidean Time-of-Day Arc (Morning -> Noon -> Golden Hour -> Eclipse).
 * Paintings live in `public/backdrops/level-01.webp` .. `level-10.webp`.
 */
const LEVELS: readonly LevelPalette[] = [
  // L1 Morning — Morning Mirror (Magritte)
  {
    file: 'level-01.webp',
    keyHex: 0xfff0d6,
    keyIntensity: 1.95,
    rimHex: 0xcbe2fa,
    hemiSky: 0xc4ddf5,
    hemiGround: 0x3b3530,
  },
  // L2 Late Morning — The Floating Window (Magritte)
  {
    file: 'level-02.webp',
    keyHex: 0xffedd0,
    keyIntensity: 1.9,
    rimHex: 0xd2e5fa,
    hemiSky: 0xc0daf2,
    hemiGround: 0x423a30,
  },
  // L3 High Noon — Chiral Colonnade (de Chirico · Escher)
  {
    file: 'level-03.webp',
    keyHex: 0xfff3db,
    keyIntensity: 2.0,
    rimHex: 0xd0e6f2,
    hemiSky: 0xbcd8e6,
    hemiGround: 0x524536,
  },
  // L4 Afternoon — The Inverted Horizon (Magritte)
  {
    file: 'level-04.webp',
    keyHex: 0xffe4c0,
    keyIntensity: 1.9,
    rimHex: 0xd8d2ec,
    hemiSky: 0xb6cfe8,
    hemiGround: 0x4a3b34,
  },
  // L5 Boss — Empire of Light (Magritte)
  {
    file: 'level-05.webp',
    keyHex: 0xffd59c,
    keyIntensity: 1.85,
    rimHex: 0x9ec0e6,
    hemiSky: 0xa8c6e4,
    hemiGround: 0x1e202c,
  },
  // L6 Late Afternoon — The Clouded Gallery (Magritte)
  {
    file: 'level-06.webp',
    keyHex: 0xf7e1c2,
    keyIntensity: 1.8,
    rimHex: 0xd4dfee,
    hemiSky: 0xb8c8db,
    hemiGround: 0x3e3830,
  },
  // L7 Golden Hour — Salt Flat Mirage (Dalí)
  {
    file: 'level-07.webp',
    keyHex: 0xffc88a,
    keyIntensity: 1.95,
    rimHex: 0xe6c8b5,
    hemiSky: 0xdcc0a6,
    hemiGround: 0x593a28,
  },
  // L8 Dusk — Weightless Boulder (Magritte)
  {
    file: 'level-08.webp',
    keyHex: 0xf0cbb0,
    keyIntensity: 1.75,
    rimHex: 0xbecbe0,
    hemiSky: 0xb6b8cc,
    hemiGround: 0x363136,
  },
  // L9 Deep Twilight — Curtain of Night (Magritte)
  {
    file: 'level-09.webp',
    keyHex: 0xd4e0f5,
    keyIntensity: 1.65,
    rimHex: 0x99b3db,
    hemiSky: 0x6f86b0,
    hemiGround: 0x262028,
  },
  // L10 Boss — Eclipse Paradox (Magritte · Dalí)
  {
    file: 'level-10.webp',
    keyHex: 0xffda94,
    keyIntensity: 1.85,
    rimHex: 0x92b4e0,
    hemiSky: 0x8ea9cc,
    hemiGround: 0x1e1d24,
  },
];

export const BACKDROP_COUNT = LEVELS.length;

export function backdropFor(mode: 'menu' | 'mint' | 'game', round = 1): BackdropSpec {
  const base = import.meta.env.BASE_URL ?? './';
  let index: number;
  let chiralFlip = false;
  if (mode === 'mint') {
    index = 1;
  } else {
    const r = Math.max(1, Math.floor(round));
    index = (r - 1) % LEVELS.length;
    chiralFlip = mode === 'game' && Math.floor((r - 1) / LEVELS.length) % 2 === 1;
  }
  const lv = LEVELS[index]!;
  const sky = skyFor(mode === 'game' ? round : 1);
  const night = sky === 'celestial';
  return {
    sky,
    key: `${sky}:${lv.file}:${chiralFlip ? 'flip' : 'norm'}`,
    url: `${base}backdrops/${lv.file}`,
    chiralFlip,
    keyHex: night ? 0xd4e5ff : lv.keyHex,
    keyIntensity: lv.keyIntensity,
    rimHex: night ? 0x7debe9 : lv.rimHex,
    hemiSky: night ? 0x748abf : lv.hemiSky,
    hemiGround: lv.hemiGround,
  };
}

/**
 * Crop a texture (9:16 portrait or square) to cover any viewport without stretching,
 * with optional horizontal chiral mirror flip.
 */
export function fitBackdropCover(
  texture: THREE.Texture,
  viewWidth: number,
  viewHeight: number,
  chiralFlip = false,
): void {
  const img = texture.image as { width?: number; height?: number } | undefined;
  const imgW = img?.width || 1;
  const imgH = img?.height || 1;
  const viewAspect = viewWidth / Math.max(1, viewHeight);
  const imgAspect = imgW / Math.max(1, imgH);
  let rx = 1;
  let ry = 1;
  if (viewAspect > imgAspect) {
    ry = imgAspect / viewAspect;
  } else {
    rx = viewAspect / imgAspect;
  }
  const ox = (1 - rx) / 2;
  const oy = (1 - ry) / 2;
  if (chiralFlip) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.set(-rx, ry);
    texture.offset.set(1 - ox, oy);
  } else {
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.repeat.set(rx, ry);
    texture.offset.set(ox, oy);
  }
}
