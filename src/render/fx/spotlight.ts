import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * The peg showcase's spotlight: the view dims round a soft-edged pool on one point of the
 * board, ringed by a gilt hairline. One full-screen triangle drawn last, in clip space, so the
 * pool stays round at any zoom and needs no geometry sized to the room.
 *
 * The pool follows the camera that draws it (`onBeforeRender`), not the camera of the frame
 * before: the stage moves the camera after the frame callbacks run, and a close-up moves it fast.
 *
 * Normal blending: the room is lit, so dimming lays umber over the view; nothing is added light.
 * It exists, hidden, from start-up, so the shader is built with everything else.
 */
export interface Spotlight {
  readonly mesh: THREE.Mesh;
  /** Close the pool in on a world point, `radius` world units across its lit middle. */
  show(at: THREE.Vector3, radius: number): void;
  /** Open the pool out and fade away; `now` removes it at once (leaving the screen). */
  hide(now?: boolean): void;
  /** Showing, or still fading away. */
  active(): boolean;
  update(dt: number): void;
}

/**
 * How dark the room gets outside the pool. Blending happens in linear light, so this reads
 * about half as dark as it sounds: 0.56 only took a third off the sky.
 */
const DIM = 0.76;
/** The gilt hairline round the pool. */
const RIM = 0.42;
/** The pool closes in from this many times its final radius. */
const IRIS = 3.4;
const IN_SECONDS = 0.7;
const OUT_SECONDS = 0.45;

const VERTEX = /* glsl */ `
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec2 centre;
  uniform float radius;
  uniform float aspect;
  uniform float dim;
  uniform float rim;
  uniform vec3 shade;
  uniform vec3 gilt;
  varying vec2 vNdc;
  void main() {
    vec2 d = (vNdc - centre) * vec2(aspect, 1.0);
    float r = length(d);
    float feather = radius * 0.55;
    float outside = smoothstep(radius, radius + feather, r);
    float band = (r - radius * 1.03) / max(radius * 0.022, 0.0012);
    float ring = exp(-band * band) * rim;
    float shadeAlpha = outside * dim;
    float alpha = max(shadeAlpha, ring);
    if (alpha < 0.002) discard;
    vec3 colour = mix(shade, gilt, ring / max(alpha, 1e-4));
    gl_FragColor = vec4(colour, alpha);
    #include <colorspace_fragment>
  }
`;

const _centre = new THREE.Vector3();
const _edge = new THREE.Vector3();
const _right = new THREE.Vector3();
const _viewport = new THREE.Vector4();

/** The finale borrows the pool with a lighter shade, under its gold catchers. */
export interface SpotlightLook {
  readonly name?: string;
  readonly dim?: number;
  readonly rim?: number;
  readonly order?: number;
}

export function createSpotlight(prefs: Prefs, look: SpotlightLook = {}): Spotlight {
  // One triangle that covers clip space: no diagonal seam, a third fewer vertices than a quad.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const uniforms = {
    centre: { value: new THREE.Vector2() },
    radius: { value: 0.2 },
    aspect: { value: 1 },
    dim: { value: 0 },
    rim: { value: 0 },
    shade: { value: new THREE.Color(0x0d0906) },
    gilt: { value: new THREE.Color(0xe2bf6a) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = look.name ?? 'peg-spotlight';
  mesh.frustumCulled = false;
  mesh.renderOrder = look.order ?? 1000;
  mesh.visible = false;

  const target = new THREE.Vector3();
  let worldRadius = 0.3;
  let goal = 0;
  /** 0 hidden … 1 fully closed in. */
  let amount = 0;

  mesh.onBeforeRender = (renderer, _scene, camera) => {
    const perspective = camera as THREE.PerspectiveCamera;
    // The pool's middle and its edge, both projected by the camera drawing this frame.
    _centre.copy(target).project(perspective);
    _right.setFromMatrixColumn(perspective.matrixWorld, 0);
    _edge.copy(target).addScaledVector(_right, worldRadius).project(perspective);
    // NDC spans the viewport being drawn. The camera's own aspect is the stage's virtual frame
    // (setViewOffset) whenever the board slot is off the window's middle, and would squash the
    // pool into an ellipse.
    renderer.getCurrentViewport(_viewport);
    const aspect = _viewport.w > 0 ? _viewport.z / _viewport.w : perspective.aspect;
    const radius = Math.max(0.01, Math.abs(_edge.x - _centre.x) * aspect);
    const ease = amount * amount * (3 - 2 * amount);
    // Reduced motion fades the pool in where it ends; it does not close in.
    const iris = prefs.reducedMotion ? 1 : ease;
    uniforms.centre.value.set(_centre.x, _centre.y);
    uniforms.aspect.value = aspect;
    uniforms.radius.value = radius * (IRIS + (1 - IRIS) * iris);
    uniforms.dim.value = (look.dim ?? DIM) * ease;
    uniforms.rim.value = (look.rim ?? RIM) * ease * ease;
  };

  return {
    mesh,
    show(at, radius) {
      target.copy(at);
      worldRadius = radius;
      goal = 1;
      mesh.visible = true;
    },
    hide(now = false) {
      goal = 0;
      if (!now) return;
      amount = 0;
      mesh.visible = false;
    },
    active: () => mesh.visible,
    update(dt) {
      if (!mesh.visible) return;
      const seconds = goal > 0 ? IN_SECONDS : OUT_SECONDS;
      const fast = prefs.reducedMotion ? 3 : 1;
      amount = THREE.MathUtils.clamp(amount + ((goal > 0 ? dt : -dt) * fast) / seconds, 0, 1);
      if (goal === 0 && amount === 0) mesh.visible = false;
    },
  };
}
