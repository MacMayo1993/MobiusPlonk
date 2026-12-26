import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * The painted sky as the band sees it: on a crossing it turns over like a ribbon, one edge
 * after the other, and shows its mirrored back in the colour of the new face. It draws in place
 * of the scene background only while it is turned, so the resting board costs nothing extra.
 */
export interface SkyTwist {
  readonly mesh: THREE.Mesh;
  /**
   * Turn to `face`'s side, sweeping from the rail the PLONK reached. A sky still on its way back
   * turns round where it is.
   */
  turn(face: 0 | 1, from: 'left' | 'right'): void;
  /** Turn the old painting over to show a new one on its back. */
  reveal(from: THREE.Texture, to: THREE.Texture): void;
  /** Sweep back the way it came, to the resting sky. */
  turnBack(): void;
  /** Covering the background right now. */
  active(): boolean;
  setPainting(texture: THREE.Texture): void;
  update(dt: number, intensity: number): void;
}

const TURN_SECONDS = 1.5;
const FADE_SECONDS = 0.8;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform mat3 frame;
  uniform sampler2D nextMap;
  uniform mat3 nextFrame;
  uniform float reveal;
  uniform float turn;
  uniform float side;
  uniform float mixBack;
  uniform float flat2d;
  uniform float level;
  uniform vec3 tint;
  uniform float glow;
  varying vec2 vUv;
  vec3 paint(float x) {
    // Reflect at the edges so the turning ribbon always has sky behind it.
    float u = abs(mod(x + 1.0, 2.0) - 1.0);
    return texture2D(map, (frame * vec3(u, vUv.y, 1.0)).xy).rgb;
  }
  vec3 next(float x) {
    float u = abs(mod(x + 1.0, 2.0) - 1.0);
    return texture2D(nextMap, (nextFrame * vec3(u, vUv.y, 1.0)).xy).rgb;
  }
  vec3 dye(vec3 c) {
    float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return mix(c, tint * (light * 1.25 + 0.03), 0.62);
  }
  void main() {
    vec3 front = paint(vUv.x);
    vec3 colour;
    if (flat2d > 0.5) {
      colour = mix(front, dye(paint(1.0 - vUv.x)), mixBack);
    } else {
      // The turn runs up the ribbon: the bottom leads and the top follows.
      float lead = clamp(turn * 1.7 - vUv.y * 0.7, 0.0, 1.0);
      float angle = 3.14159265 * lead * lead * (3.0 - 2.0 * lead);
      float c = cos(angle);
      float wide = max(abs(c), 0.09);
      float x = 0.5 + (vUv.x - 0.5 + side * sin(angle) * 0.12) / (c < 0.0 ? -wide : wide);
      // A new painting is mirrored on the back, so it reads the right way once it has turned.
      if (c >= 0.0) colour = paint(x);
      else colour = reveal > 0.5 ? next(1.0 - x) : dye(paint(x));
      // Shade the ribbon as it goes edge on. Light runs up it with the fold: a wide bloom in the
      // new face's colour, a hot line at the edge itself, and silk threads that show the turn.
      float fold = 1.0 - abs(c);
      float bloom = fold * fold * fold;
      float core = pow(fold, 14.0);
      float threads = 0.5 + 0.5 * sin(vUv.x * 30.0 + vUv.y * 14.0 + side * angle * 2.0);
      float across = 1.0 - smoothstep(0.1, 0.75, abs(vUv.x - 0.5));
      colour *= 0.38 + 0.62 * abs(c);
      colour += glow * tint * bloom * (0.24 + 0.2 * threads * threads);
      colour += glow * mix(tint, vec3(1.0, 0.95, 0.82), 0.7) * core * across * 0.55;
      colour = mix(front, colour, mixBack);
    }
    gl_FragColor = vec4(colour * level, 1.0);
    #include <colorspace_fragment>
  }
`;

const TINTS = [new THREE.Color(0x4aa8ff), new THREE.Color(0xff6a3c)] as const;

export function createSkyTwist(prefs: Prefs): SkyTwist {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    map: { value: null as THREE.Texture | null },
    frame: { value: new THREE.Matrix3() },
    nextMap: { value: null as THREE.Texture | null },
    nextFrame: { value: new THREE.Matrix3() },
    reveal: { value: 0 },
    turn: { value: 0 },
    side: { value: 1 },
    mixBack: { value: 0 },
    flat2d: { value: 0 },
    level: { value: 1 },
    tint: { value: new THREE.Color() },
    /** The band of light on the fold. Screen flashes off turns it out. */
    glow: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky-twist';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.visible = false;
  let turned = false;
  /** Sweeping back from the turned side. */
  let returning = false;
  /** The new painting takes over as the resting sky. */
  const endReveal = () => {
    if (!uniforms.reveal.value) return;
    uniforms.reveal.value = 0;
    uniforms.map.value = uniforms.nextMap.value;
    uniforms.nextMap.value = null;
    uniforms.mixBack.value = 0;
    turned = false;
    mesh.visible = false;
  };
  const isTurned = () => turned && !returning && !uniforms.reveal.value;
  return {
    mesh,
    active: () => mesh.visible,
    setPainting(texture) {
      endReveal();
      uniforms.map.value = texture;
    },
    reveal(from, to) {
      endReveal();
      uniforms.map.value = from;
      uniforms.nextMap.value = to;
      uniforms.reveal.value = 1;
      uniforms.tint.value.setHex(0xffe2a8);
      uniforms.side.value = 1;
      uniforms.turn.value = 0;
      uniforms.flat2d.value = 0;
      uniforms.mixBack.value = 1;
      returning = false;
      turned = true;
      mesh.visible = true;
    },
    turn(face, from) {
      endReveal();
      if (!uniforms.map.value) return;
      uniforms.tint.value.copy(TINTS[face]);
      if (mesh.visible) {
        returning = false;
        turned = true;
        return;
      }
      uniforms.side.value = from === 'left' ? 1 : -1;
      uniforms.turn.value = 0;
      // Reduced motion crossfades to the turned sky; nothing sweeps.
      uniforms.flat2d.value = prefs.reducedMotion ? 1 : 0;
      uniforms.mixBack.value = prefs.reducedMotion ? 0 : 1;
      returning = false;
      turned = true;
      mesh.visible = true;
    },
    turnBack() {
      if (!isTurned()) return;
      // A crossfaded sky, or motion turned off since, fades instead of sweeping.
      if (prefs.reducedMotion || uniforms.flat2d.value) turned = false;
      else returning = true;
    },
    update(dt, intensity) {
      if (!mesh.visible) return;
      const map = uniforms.map.value!;
      map.updateMatrix();
      uniforms.frame.value.copy(map.matrix);
      uniforms.level.value = intensity;
      uniforms.glow.value = prefs.flashes ? 1 : 0;
      uniforms.turn.value = THREE.MathUtils.clamp(
        uniforms.turn.value + (returning ? -dt : dt) / TURN_SECONDS,
        0,
        1,
      );
      if (returning && uniforms.turn.value === 0) {
        returning = turned = false;
        uniforms.mixBack.value = 0;
        mesh.visible = false;
        return;
      }
      if (uniforms.reveal.value) {
        const next = uniforms.nextMap.value!;
        next.updateMatrix();
        uniforms.nextFrame.value.copy(next.matrix);
        if (uniforms.turn.value === 1) endReveal();
        return;
      }
      const step = dt / FADE_SECONDS;
      uniforms.mixBack.value = THREE.MathUtils.clamp(
        uniforms.mixBack.value + (turned ? step : -step),
        0,
        1,
      );
      if (!turned && uniforms.mixBack.value === 0) mesh.visible = false;
    },
  };
}
