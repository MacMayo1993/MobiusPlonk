import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { Prefs } from './prefs.ts';
import { backdropTexture } from './textures.ts';

/**
 * Renderer, lights, the render pass, camera rig and frame loop. Knows nothing about the game:
 * callers add objects to `scene` and register per-frame callbacks.
 *
 * The canvas fills the window so the band and the room around the cabinet show on wide
 * screens; the camera frames the board inside `fitTarget`, the layout slot between the HUD bars.
 */
export interface Stage {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly rig: CameraRig;
  /** Called every frame with real elapsed seconds (clamped). */
  onFrame(callback: (dt: number) => void): void;
  dispose(): void;
}

export interface CameraRig {
  /** Add trauma (0..1); the camera shakes with trauma squared and settles by itself. */
  shake(trauma: number): void;
  /** Signed seam impulse in radians. Zero settles the cabinet immediately. */
  rock(impulse: number): void;
  /** Ease toward a lean: yaw and pitch offsets in radians, dolly as a distance factor. */
  lean(yaw: number, pitch: number, dolly: number): void;
}

export interface StageOptions {
  /** The element whose box the board must fill. */
  readonly fitTarget: HTMLElement;
  /** World-space size the camera must always show in full. */
  readonly fitWidth: number;
  readonly fitHeight: number;
  readonly prefs: Prefs;
}

const FOV_DEGREES = 30;
const BASE_PITCH = 0.07;
const MAX_PIXELS = 4_000_000;

export function createStage(container: HTMLElement, options: StageOptions): Stage {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral keeps enamel, cobalt and vermilion close to their specified hues.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The glass board samples the scene behind it from a second render; it is blurred by the
  // glass's roughness anyway, so a smaller one costs little to the eye.
  renderer.transmissionResolutionScale = coarse ? 0.5 : 0.75;
  container.append(renderer.domElement);

  // Text on the board is DOM positioned over the canvas: crisp at any DPI, readable by
  // assistive technology, and styled with the same CSS as the HUD.
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'stage-labels';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  const backdrop = backdropTexture();
  scene.background = backdrop;
  const pmrem = new THREE.PMREMGenerator(renderer);
  // A sharper environment (less pre-blur) so metal shows the room's lights as crisp shapes.
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.015).texture;
  scene.environment = environment;
  // A daylit room: the environment carries most of the light, so enamel reads pale and brass
  // has a room to reflect.
  scene.environmentIntensity = 0.9;
  pmrem.dispose();

  // Key: warm, high and to the left, so pegs and discs throw shadows down and to the right.
  const key = new THREE.DirectionalLight(0xfff4e4, 1.6);
  key.position.set(-3.2, 5.2, 7.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  const reach = Math.max(options.fitWidth, options.fitHeight) * 0.62;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 25;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 3;
  // Fill from behind, so the band behind the glass is not in shade.
  const rim = new THREE.DirectionalLight(0xfff8ee, 0.9);
  rim.position.set(4, 3, -7);
  // Little flat fill: the hemisphere lit every side of every object equally, which is the
  // flat, shadowless look of a cartoon. Form now comes from the key, the rim and reflections.
  scene.add(key, key.target, rim, new THREE.HemisphereLight(0xfffaf2, 0x1a1b20, 0.28));

  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 0.1, 80);

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  // No bloom: in a lit room, glows are colour and opacity, not light spilling past white.
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new OutputPass());

  // Framing: distance that fits the board into fitTarget, and a view offset that centres it there.
  let fitDistance = 10;
  const resize = (): void => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const pixelRatio = Math.min(
      window.devicePixelRatio,
      2,
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    labels.setSize(width, height);

    const box = container.getBoundingClientRect();
    const slot = options.fitTarget.getBoundingClientRect();
    const slotWidth = Math.max(1, slot.width);
    const slotHeight = Math.max(1, slot.height);
    const cx = slot.left - box.left + slotWidth / 2;
    const cy = slot.top - box.top + slotHeight / 2;
    const fullWidth = 2 * Math.max(cx, width - cx);
    const fullHeight = 2 * Math.max(cy, height - cy);
    camera.setViewOffset(
      fullWidth,
      fullHeight,
      fullWidth / 2 - cx,
      fullHeight / 2 - cy,
      width,
      height,
    );
    const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES / 2));
    fitDistance =
      (fullHeight / (2 * halfTan)) *
      // Leave room above the bins for the camera tilt. The side rails need less margin.
      Math.max((options.fitHeight * 1.06) / slotHeight, (options.fitWidth * 1.02) / slotWidth);
    // A short slot (the workshop open on a phone) pushes the camera far back: keep the board,
    // and the band behind it inside the clip range.
    camera.near = Math.max(0.1, fitDistance * 0.35);
    camera.far = fitDistance * 1.6 + 30;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  observer.observe(options.fitTarget);
  resize();

  // Camera rig: idle sway, lean toward targets, trauma shake. Reduced motion keeps it still.
  const lean = { yaw: 0, pitch: 0, dolly: 1 };
  const leanTarget = { yaw: 0, pitch: 0, dolly: 1 };
  let trauma = 0;
  let roll = 0;
  let rollKick = 0;
  let clock = 0;
  const focus = new THREE.Vector3();
  const place = (dt: number): void => {
    clock += dt;
    const ease = 1 - Math.exp(-dt * 3.2);
    lean.yaw += (leanTarget.yaw - lean.yaw) * ease;
    lean.pitch += (leanTarget.pitch - lean.pitch) * ease;
    lean.dolly += (leanTarget.dolly - lean.dolly) * ease;
    trauma = Math.max(0, trauma - dt * 1.8);
    let yaw = lean.yaw;
    let pitch = BASE_PITCH + lean.pitch;
    if (!options.prefs.reducedMotion) {
      yaw += Math.sin(clock * 0.21) * 0.012;
      pitch += Math.sin(clock * 0.29 + 1.3) * 0.008;
    }
    const d = fitDistance * lean.dolly;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * d,
      Math.sin(pitch) * d,
      Math.cos(yaw) * Math.cos(pitch) * d,
    );
    focus.set(0, 0, 0);
    camera.lookAt(focus);
    // Damped oscillation in real time. Adding to the kick preserves the current angle
    // when a second chip crosses before the first swing has settled.
    if (options.prefs.reducedMotion || Math.abs(roll) + Math.abs(rollKick) < 0.0001) {
      roll = rollKick = 0;
    } else {
      const phase = dt * 13;
      const decay = Math.exp(-3.5 * dt);
      const nextRoll = decay * (roll * Math.cos(phase) + rollKick * Math.sin(phase));
      rollKick = decay * (rollKick * Math.cos(phase) - roll * Math.sin(phase));
      roll = nextRoll;
      camera.rotateZ(roll);
    }
    const shake = trauma * trauma;
    if (shake > 0 && !options.prefs.reducedMotion) {
      camera.rotateZ((Math.random() - 0.5) * 0.03 * shake);
      camera.translateX((Math.random() - 0.5) * 0.12 * shake);
      camera.translateY((Math.random() - 0.5) * 0.12 * shake);
    }
  };

  const callbacks: ((dt: number) => void)[] = [];
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    const dt = Math.min(timer.getDelta(), 0.1);
    for (const callback of callbacks) callback(dt);
    place(dt);
    composer.render(dt);
    labels.render(scene, camera);
  });

  return {
    scene,
    camera,
    renderer,
    rig: {
      shake(amount) {
        trauma = Math.min(1, trauma + amount);
      },
      rock(impulse) {
        if (impulse === 0 || options.prefs.reducedMotion) {
          roll = rollKick = 0;
          return;
        }
        // Cap the oscillator amplitude even if several Mint chips leave the same rail.
        const limit = Math.sqrt(Math.max(0, 0.075 ** 2 - roll * roll));
        rollKick = THREE.MathUtils.clamp(rollKick + impulse, -limit, limit);
      },
      lean(yaw, pitch, dolly) {
        if (options.prefs.reducedMotion) return;
        leanTarget.yaw = yaw;
        leanTarget.pitch = pitch;
        leanTarget.dolly = dolly;
      },
    },
    onFrame(callback) {
      callbacks.push(callback);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      composer.dispose();
      renderTarget.dispose();
      environment.dispose();
      backdrop.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
