import * as THREE from 'three';
import type { CabinetSurfaces } from '../cabinetView.ts';
import type { ChipSurface } from '../discsView.ts';
import type { Look } from './catalogue.ts';
import {
  bakeRelief,
  flakeSlopes,
  guilloche,
  hammered,
  nacre,
  reeded,
  type Height,
} from './relief.ts';
import type { Dress, Wardrobe } from './wardrobe.ts';

/** The PBR texture sets and the clear coats, as recipes laid over the game's own materials. */

type TextureId = NonNullable<Look['texture']>;
type CoatId = NonNullable<Look['coat']>;

function dataMap(data: Uint8Array, size: number): THREE.DataTexture {
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

/** The same picture at another scale; three uploads the shared source once. */
function repeat(map: THREE.Texture, x: number, y: number): THREE.Texture {
  const next = map.clone();
  next.repeat.set(x, y);
  return next;
}

interface Relief {
  readonly normal: THREE.Texture;
  readonly rough: THREE.Texture;
}
function relief(height: Height, size: number, depth: number, worn?: number): Relief {
  const { normal, rough } = bakeRelief(height, size, depth, worn);
  return { normal: dataMap(normal, size), rough: dataMap(rough, size) };
}
const at = (map: Relief, x: number, y: number, normalScale: number): Dress => ({
  normalMap: repeat(map.normal, x, y),
  roughnessMap: repeat(map.rough, x, y),
  normalScale,
});

/** Built on first use, then kept: a phone bakes only the set it is shown. */
function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

export function createFinishes(wardrobe: Wardrobe, board: CabinetSurfaces) {
  const { width, height } = board.size;
  const sets: Record<TextureId, () => { glass: Dress; brass: Dress; stone: Dress }> = {
    reeded: once(() => {
      const map = relief(reeded(4), 128, 11);
      return {
        glass: at(map, 6, 1, 1.3),
        brass: at(map, 14, 14, 0.8),
        stone: { ...at(map, 5, 5, 1), roughness: 0.36, shine: 1.6 },
      };
    }),
    guilloche: once(() => {
      const dial = relief(guilloche(15, 18, height / width), 1024, 8);
      const fine = relief(guilloche(12, 12, 1), 512, 3);
      return {
        glass: at(dial, 1, 1, 0.62),
        brass: at(fine, 6, 6, 0.8),
        stone: { ...at(fine, 3, 3, 1), roughness: 0.38, shine: 1.6 },
      };
    }),
    hammered: once(() => {
      const map = relief(hammered(9), 512, 40);
      return {
        glass: at(map, 1, height / width, 1.1),
        brass: at(map, 3, 3, 1.1),
        stone: { ...at(map, 2, 2, 1.2), roughness: 0.36, shine: 1.6 },
      };
    }),
  };

  const flake = once(() => dataMap(flakeSlopes(256, 4), 256));
  /** Chips are worn close to the camera, so their flake is finer than the case's. */
  const flakes = once(() => ({ chip: repeat(flake(), 1.4, 1.4), case: repeat(flake(), 3, 3) }));
  const film = once(() => dataMap(nacre(128), 128));
  const pearl = (thin: number, thick: number): Dress => ({
    iridescence: 1,
    iridescenceIOR: 2.1,
    iridescenceThicknessRange: [thin, thick],
    iridescenceThicknessMap: film(),
  });
  interface Glaze {
    /** See `CabinetSurfaces.coverGloss`. */
    readonly gloss: number;
    /** How far the lacquer on a part swells at its middle, as a slope at its rim. */
    readonly dome: number;
    /** How strongly that lacquer reflects, without brightening the paint under it. */
    readonly polish: number;
  }
  type Surface = ChipSurface | 'jewel' | 'enamel' | 'case' | 'cover';
  const coats: Record<CoatId, () => Record<Surface, Dress> & Glaze> = {
    piano: () => ({
      face: { clearcoat: 1, clearcoatRoughness: 0.02, roughness: 0.4, shine: 1.7 },
      edge: { clearcoat: 1, clearcoatRoughness: 0.03, shine: 2.4 },
      bezel: { clearcoat: 1, clearcoatRoughness: 0.04, roughness: 0.2, shine: 1.6 },
      jewel: { clearcoatRoughness: 0.01, shine: 3 },
      enamel: { clearcoat: 1, clearcoatRoughness: 0.02 },
      case: { clearcoat: 1, clearcoatRoughness: 0.03, roughness: 0.5, shine: 2.6 },
      cover: { clearcoatRoughness: 0.01, shine: 2.6 },
      gloss: 0.7,
      dome: 0.8,
      polish: 4.5,
    }),
    pearl: () => ({
      face: {
        ...pearl(180, 520),
        clearcoatRoughness: 0.1,
        roughness: 0.2,
        metalness: 0.5,
        shine: 1.8,
      },
      edge: { ...pearl(180, 520), clearcoat: 1, metalness: 0.4, shine: 1.6 },
      bezel: { ...pearl(180, 420), clearcoat: 0.7, shine: 1.4 },
      jewel: { ...pearl(180, 520), shine: 2.2 },
      enamel: { iridescence: 1, iridescenceIOR: 2, clearcoat: 0.7, shine: 1.4 },
      case: { ...pearl(160, 560), clearcoat: 0.8, metalness: 0.4, shine: 1.5 },
      cover: { ...pearl(150, 640), roughness: 0.16, clearcoat: 0.3, shine: 1 },
      gloss: 0.5,
      dome: 0.8,
      polish: 1.5,
    }),
    flake: () => {
      const { chip, case: plate } = flakes();
      const paint: Dress = { metalness: 0.7, roughness: 0.28, clearcoat: 1 };
      return {
        face: { ...paint, normalMap: chip, normalScale: 0.8, clearcoatRoughness: 0.03, shine: 2.6 },
        edge: { clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.4, shine: 2 },
        bezel: { clearcoat: 1, clearcoatRoughness: 0.03, shine: 1.5 },
        jewel: { normalMap: chip, normalScale: 0.4, metalness: 0.35, shine: 2 },
        enamel: { clearcoat: 1, clearcoatRoughness: 0.03, shine: 1.4 },
        case: {
          ...paint,
          normalMap: plate,
          normalScale: 0.8,
          clearcoatRoughness: 0.04,
          shine: 2.2,
        },
        cover: {},
        gloss: 0,
        dome: 0.5,
        polish: 2,
      };
    },
  };

  /**
   * Parts and pegs share one material, without UVs, on flat faces square to the player, which have
   * nothing to reflect but the dark behind the camera. So their lacquer is domed, as enamel badges
   * are: its slope follows from where each point sits on the part. Flake and film do too. The
   * shader is borrowed; the part's own goes back with the coat.
   */
  const { enamel } = board;
  const ownShader = enamel.onBeforeCompile;
  const ownKey = enamel.customProgramCacheKey;
  const glaze = {
    dome: { value: 0 },
    flake: { value: 0 },
    film: { value: 0 },
    polish: { value: 1 },
  };
  const glazed: typeof ownShader = (shader, renderer) => {
    ownShader.call(enamel, shader, renderer);
    Object.assign(shader.uniforms, glaze);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vPart;
        uniform float dome, flake, film, polish;
        vec2 plate(vec2 cell) {
          return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5) - 0.5;
        }`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `#include <clearcoat_normal_fragment_maps>
        vec2 swell = vPart * dome;
        clearcoatNormal = normalize(clearcoatNormal + vec3(swell, 0.0));
        if (flake > 0.0) {
          normal = normalize(normal + vec3(swell * 0.5 + plate(floor(vPart * 140.0 + 0.8 * sin(vPart.yx * 230.0))) * flake, 0.0));
          metalnessFactor = max(metalnessFactor, 0.55);
        }
        if (film > 0.0) normal = normalize(normal + vec3(swell, 0.0));`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
        #ifdef USE_IRIDESCENCE
          material.iridescenceThickness = 330.0 + 190.0 * sin(dot(swell, vec2(2.6, 1.7)) + 0.6);
        #endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        'clearcoatRadiance *= polish;\n#include <lights_fragment_end>',
      );
  };
  const setGlaze = (id: CoatId | null, over: Glaze | null): void => {
    glaze.dome.value = (over?.dome ?? 0) / (board.partSize * 0.9);
    glaze.polish.value = over?.polish ?? 1;
    glaze.flake.value = id === 'flake' ? 0.9 : 0;
    glaze.film.value = id === 'pearl' ? 1 : 0;
    enamel.onBeforeCompile = id ? glazed : ownShader;
    enamel.customProgramCacheKey = id ? () => 'glazed-enamel' : ownKey;
    enamel.needsUpdate = true;
  };

  let coat: ReturnType<(typeof coats)[CoatId]> | null = null;
  return {
    apply(look: Look): void {
      wardrobe.strip();
      board.coverGloss.value = 0;
      setGlaze(null, null);
      coat = look.coat ? coats[look.coat]() : null;
      if (look.texture) {
        const set = sets[look.texture]();
        wardrobe.wear(board.glass, set.glass);
        for (const metal of board.metals) wardrobe.wear(metal, set.brass);
        for (const stone of board.stones) wardrobe.wear(stone, set.stone);
      }
      if (coat) {
        for (const jewel of board.jewels) wardrobe.wear(jewel, coat.jewel);
        wardrobe.wear(board.enamel, coat.enamel);
        wardrobe.wear(board.cover, coat.cover);
        board.coverGloss.value = coat.gloss;
        setGlaze(look.coat, coat);
        // A texture set already gives the case its relief: keep it, under this coat.
        const { normalMap, normalScale, ...smooth } = coat.case;
        const over = look.texture ? smooth : { normalMap, normalScale, ...smooth };
        for (const stone of board.stones)
          wardrobe.wear(
            stone,
            Object.fromEntries(Object.entries(over).filter(([, v]) => v !== undefined)) as Dress,
          );
      }
    },
    /** Every chip material, as it is made or when the coat changes. */
    chip(material: THREE.MeshPhysicalMaterial, surface: ChipSurface): void {
      if (coat) wardrobe.wear(material, coat[surface]);
    },
  };
}
export type Finishes = ReturnType<typeof createFinishes>;
