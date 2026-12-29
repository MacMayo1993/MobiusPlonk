import * as THREE from 'three';
import type { Quality } from '../adaptiveQuality.ts';
import type { CabinetSurfaces } from '../cabinetView.ts';
import type { ChipSurface, createDiscFactory } from '../discsView.ts';
import { bakeRelief, nacre, reeded } from './relief.ts';

/** Reeded glass, brass and case, and a pearl coat over chips, jewels, parts and the cover pane. */

type Dress = Partial<
  Pick<
    THREE.MeshPhysicalMaterial,
    | 'metalness'
    | 'roughness'
    | 'normalMap'
    | 'roughnessMap'
    | 'clearcoat'
    | 'clearcoatRoughness'
    | 'iridescence'
    | 'iridescenceIOR'
    | 'iridescenceThicknessMinimum'
    | 'iridescenceThicknessMaximum'
    | 'iridescenceThicknessMap'
  >
> & {
  readonly normalScale?: number;
  /**
   * Strength of the room's reflection. three.js takes `envMapIntensity` only from a material with
   * its own `envMap`; one lit by `scene.environment` ignores it. So this gives it that same map.
   */
  readonly shine?: number;
};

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

function bakeMaps() {
  const { normal, rough } = bakeRelief(reeded(4), 128, 11);
  const slopes = dataMap(normal, 128);
  const polish = dataMap(rough, 128);
  const flutes = (x: number, y: number, normalScale: number): Dress => ({
    normalMap: repeat(slopes, x, y),
    roughnessMap: repeat(polish, x, y),
    normalScale,
  });
  return {
    glass: flutes(6, 1, 1.3),
    brass: flutes(14, 14, 0.8),
    stone: flutes(5, 5, 1),
    film: dataMap(nacre(128), 128),
  };
}
/** The live board and the replay's wear the same maps. */
let maps: ReturnType<typeof bakeMaps> | null = null;

/** A PLÖNK's flakes of film are thick and thin by turns, so its colour drifts instead of sitting. */
const pearl = (film: THREE.Texture, thin: number, thick: number): Dress => ({
  iridescence: 1,
  iridescenceIOR: 2.1,
  iridescenceThicknessMinimum: thin,
  iridescenceThicknessMaximum: thick,
  iridescenceThicknessMap: film,
});

/**
 * Parts and pegs share one material, without UVs, on flat faces square to the player, which have
 * nothing to reflect but the dark behind the camera. So their lacquer is domed, as enamel badges
 * are: its slope follows from where each point sits on the part, and so does the film. Metal goes
 * without the film, which turned gold to mud and made the icons hard to read.
 */
const DOME = 0.8;
/** How strongly that lacquer reflects, without brightening the paint under it. */
const POLISH = 1.5;
function dome(enamel: THREE.MeshPhysicalMaterial, partSize: number): void {
  const own = enamel.onBeforeCompile;
  const swell = (DOME / (partSize * 0.9)).toFixed(4);
  enamel.onBeforeCompile = (shader, renderer) => {
    own.call(enamel, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPart;')
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `#include <clearcoat_normal_fragment_maps>
        vec2 swell = vPart * ${swell};
        clearcoatNormal = normalize(clearcoatNormal + vec3(swell, 0.0));
        normal = normalize(normal + vec3(swell * (1.0 - metalnessFactor), 0.0));`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
        material.iridescence *= 1.0 - metalnessFactor;
        material.iridescenceThickness = 330.0 + 190.0 * sin(dot(swell, vec2(2.6, 1.7)) + 0.6);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `clearcoatRadiance *= ${POLISH.toFixed(2)};\n#include <lights_fragment_end>`,
      );
  };
  enamel.customProgramCacheKey = () => `domed-enamel-${swell}`;
}

/**
 * The flutes catch the light but do not bend what is behind them. Refracted through each flute, the
 * dark round a peg jumps sideways at every groove: a blur on a coarse screen, but on a phone's fine
 * one a patchwork of hard-edged blocks.
 */
export function seeStraight(glass: THREE.MeshPhysicalMaterial): void {
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <transmission_fragment>',
      THREE.ShaderChunk.transmission_fragment.replace(
        /(vec3 n = \w+\( )normal,/,
        '$1nonPerturbedNormal,',
      ),
    );
  };
  glass.customProgramCacheKey = () => 'fluted-glass';
}

export function createFinishes(
  board: CabinetSurfaces,
  makeDisc: Pick<ReturnType<typeof createDiscFactory>, 'setDresser'>,
  room: THREE.Texture | null,
) {
  const shining = new Map<THREE.MeshPhysicalMaterial, number>();
  let level = 1;
  const wear = (
    material: THREE.MeshPhysicalMaterial,
    { normalScale, shine, ...rest }: Dress,
  ): void => {
    Object.assign(material, rest);
    if (normalScale !== undefined) material.normalScale.setScalar(normalScale);
    if (shine !== undefined) {
      shining.set(material, shine);
      material.envMap = room;
      material.envMapIntensity = shine * level;
    }
    material.needsUpdate = true;
  };

  const { glass, brass, stone, film } = (maps ??= bakeMaps());
  wear(board.glass, glass);
  seeStraight(board.glass);
  for (const metal of board.metals) wear(metal, brass);
  for (const each of board.stones)
    wear(each, {
      ...stone,
      ...pearl(film, 160, 560),
      roughness: 0.36,
      clearcoat: 0.8,
      metalness: 0.4,
      shine: 1.5,
    });
  for (const jewel of board.jewels) wear(jewel, { ...pearl(film, 180, 520), shine: 2.2 });
  dome(board.enamel, board.partSize);
  wear(board.enamel, { iridescence: 1, iridescenceIOR: 2, clearcoat: 0.7, shine: 1.4 });
  wear(board.cover, { ...pearl(film, 150, 640), roughness: 0.16, clearcoat: 0.3, shine: 1 });

  const chips: Record<ChipSurface, Dress> = {
    face: {
      ...pearl(film, 180, 520),
      clearcoatRoughness: 0.1,
      roughness: 0.2,
      metalness: 0.5,
      shine: 1.8,
    },
    edge: { ...pearl(film, 180, 520), clearcoat: 1, metalness: 0.4, shine: 1.6 },
    bezel: { ...pearl(film, 180, 420), clearcoat: 0.7, shine: 1.4 },
  };
  makeDisc.setDresser((material, surface) => wear(material, chips[surface]));

  // The cover fills the board, so its film is the dearest. The slowest phones drop it, onto a
  // shader this hidden twin has already had built.
  const twin = board.cover.clone();
  twin.onBeforeCompile = board.cover.onBeforeCompile;
  twin.iridescence = 0;
  const warm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), twin);
  warm.name = 'Plain cover, warmed';
  warm.visible = false;

  return {
    warm,
    setQuality(quality: Quality): void {
      board.cover.iridescence = quality === 'light' ? 0 : 1;
    },
    /** Follow the room as it dims: their own map cuts these materials off from the scene's light. */
    light(next: number): void {
      if (next === level) return;
      level = next;
      for (const [material, shine] of shining) material.envMapIntensity = shine * level;
    },
  };
}
