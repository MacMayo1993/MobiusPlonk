import * as THREE from 'three';

/**
 * Behind the board the band is drawn only while something lights it. At rest it runs in behind the
 * case and stops there; on a crossing it opens from both rails toward the twist, then closes again.
 *
 * What the board covers is worked out by looking through it: each point is carried along its line of
 * sight onto the board's plane, and hidden if it lands inside the window. The window's edge lies in
 * the middle of the side walls, so the cut is behind the case from any camera, and the band beside
 * the board is always whole. Fragments inside the window are dropped before they are shaded, and
 * `trim` leaves out the segments that lie wholly inside it.
 */

/** The window takes this long to open, and to close, in seconds. */
const OPENS = 0.16;
const CLOSES = 0.5;
/** How wide the moving edge dissolves, in board units. */
const SOFT = 1.6;
/** Past this much of a turn the case is seen from the side, so what is inside it has to be there. */
const TURN_FROM = 0.16;
const TURN_WHOLE = 0.42;

/**
 * Reorder a strip's triangles to run from both ends in to the middle, so one draw range holds the
 * two ends and nothing between. Each part lists `segments` blocks of equal size.
 */
export function inwardIndex(parts: readonly ArrayLike<number>[], segments: number): number[] {
  const index: number[] = [];
  for (let i = 0; i < segments; i++) {
    const k = i % 2 ? segments - 1 - (i >> 1) : i >> 1;
    for (const part of parts) {
      const size = part.length / segments;
      for (let j = k * size; j < (k + 1) * size; j++) index.push(part[j]!);
    }
  }
  return index;
}

export interface BandReveal {
  /** Make a material leave out whatever the window hides. */
  cut<T extends THREE.Material>(material: T): T;
  /** The same test for a hand-written shader: declarations, and the line that drops a fragment. */
  readonly glsl: { readonly vertex: string; readonly fragment: string; readonly test: string };
  readonly uniforms: { readonly uWindow: { value: THREE.Vector4 } };
  /** Draw a strip indexed by `inwardIndex` only as deep as it shows. */
  trim(mesh: THREE.Mesh, segments: number): void;
  /** Whether any of the band behind the board shows. */
  showing(): boolean;
  update(dt: number, lit: boolean): void;
  close(): void;
}

export function createBandReveal(
  root: THREE.Object3D,
  options: {
    /** Points along the band's middle, evenly spaced from the left rail to the right. */
    readonly path: readonly THREE.Vector3[];
    /** How far any part of the band stands off that line. */
    readonly spread: number;
    /** Half the window's width, and the plane it lies in. */
    readonly half: number;
    readonly plane: number;
  },
): BandReveal {
  const { path, spread, half, plane } = options;
  const middle = (path.length - 1) / 2;
  /** The eye's x and z, the window's half width now, and its plane. */
  const uWindow = { value: new THREE.Vector4(0, 10, half, plane) };
  const strips: { geometry: THREE.BufferGeometry; segments: number; all: number }[] = [];
  let open = 0;
  let turn = 0;

  const shows = (point: THREE.Vector3): boolean => {
    const { x: ex, y: ez, z: edge } = uWindow.value;
    const z = point.z + spread;
    if (z >= ez) return true;
    const x = point.x + Math.sign(point.x) * spread;
    return Math.abs(ex + ((x - ex) * (ez - plane)) / (ez - z)) > edge;
  };

  const eye = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const look = (camera: THREE.Camera): void => {
    eye
      .setFromMatrixPosition(camera.matrixWorld)
      .applyMatrix4(inverse.copy(root.matrixWorld).invert());
    turn =
      eye.z <= plane
        ? 1
        : THREE.MathUtils.smoothstep(Math.abs(eye.x) / (eye.z - plane), TURN_FROM, TURN_WHOLE);
    const wide = Math.max(open * open * (3 - 2 * open), turn);
    const edge = half * (1 - wide);
    const seen = uWindow.value;
    if (seen.x === eye.x && seen.y === eye.z && seen.z === edge) return;
    seen.set(eye.x, eye.z, edge, plane);
    let depth = middle;
    if (wide < 1)
      while (depth > 0 && !shows(path[depth]!) && !shows(path[path.length - 1 - depth]!)) depth--;
    const share = Math.min(1, (depth + 1) / middle);
    for (const { geometry, segments, all } of strips) {
      const pairs = Math.min(segments / 2, Math.ceil((share * segments) / 2));
      geometry.setDrawRange(0, (all / segments) * 2 * pairs);
    }
  };

  const glsl = {
    vertex: 'varying vec2 vBehind;',
    fragment: 'uniform vec4 uWindow;\nvarying vec2 vBehind;',
    // While it moves, the edge dissolves instead of sweeping across as a hard line. At rest, and
    // once fully open, `soft` is nothing and the cut is exact.
    test: /* glsl */ `
      if (vBehind.y < uWindow.y) {
        float past = abs(uWindow.x + (vBehind.x - uWindow.x)
          * (uWindow.y - uWindow.w) / (uWindow.y - vBehind.y)) - uWindow.z;
        float soft = min(${SOFT.toFixed(2)}, min(uWindow.z, ${half.toFixed(4)} - uWindow.z));
        float grain = fract(52.9829189
          * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (past < soft * grain) discard;
      }`,
  };

  return {
    glsl,
    uniforms: { uWindow },
    cut(material) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms['uWindow'] = uWindow;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${glsl.vertex}`)
          .replace(
            '#include <begin_vertex>',
            /* glsl */ `#include <begin_vertex>
            #ifdef USE_INSTANCING
              vBehind = (instanceMatrix * vec4(position, 1.0)).xz;
            #else
              vBehind = position.xz;
            #endif`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${glsl.fragment}`)
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>\n${glsl.test}`,
          );
      };
      material.customProgramCacheKey = () => 'behind-the-board';
      return material;
    },
    trim(mesh, segments) {
      strips.push({ geometry: mesh.geometry, segments, all: mesh.geometry.index!.count });
      mesh.onBeforeRender = (_renderer, _scene, camera) => look(camera);
    },
    showing: () => open > 0 || turn > 0,
    update(dt, lit) {
      open = lit ? Math.min(1, open + dt / OPENS) : Math.max(0, open - dt / CLOSES);
    },
    close() {
      open = 0;
    },
  };
}
