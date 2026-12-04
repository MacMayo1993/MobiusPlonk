import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

/**
 * Renderer, camera and frame loop. Knows nothing about the game: callers add objects to
 * `scene` and register per-frame callbacks.
 */
export interface Stage {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  /** Called every frame with real elapsed seconds (clamped). */
  onFrame(callback: (dt: number) => void): void;
  dispose(): void;
}

export interface StageOptions {
  /** World-space size the camera must always show in full. */
  readonly fitWidth: number;
  readonly fitHeight: number;
  /** Clear colour behind the scene; match the page so the canvas edge disappears. */
  readonly background: number;
}

const FOV_DEGREES = 28;

export function createStage(container: HTMLElement, options: StageOptions): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral keeps the art direction's enamel, cobalt and vermilion close to their specified hues.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(options.background);
  container.append(renderer.domElement);

  // Text labels are DOM elements positioned over the canvas: crisp at any DPI, readable by
  // assistive technology, and styled with the same CSS as the HUD.
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'stage-labels';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.7;
  pmrem.dispose();

  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(-2, 4, 6);
  scene.add(key, new THREE.HemisphereLight(0xfff8ec, 0x8c7a5a, 0.6));

  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 0.1, 100);

  const resize = (): void => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    labels.setSize(width, height);
    camera.aspect = width / height;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES / 2));
    const distanceForHeight = options.fitHeight / 2 / halfTan;
    const distanceForWidth = options.fitWidth / 2 / (halfTan * camera.aspect);
    camera.position.set(0, 0, Math.max(distanceForHeight, distanceForWidth));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const callbacks: ((dt: number) => void)[] = [];
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    timer.update(time);
    const dt = Math.min(timer.getDelta(), 0.1);
    for (const callback of callbacks) callback(dt);
    renderer.render(scene, camera);
    labels.render(scene, camera);
  });

  return {
    scene,
    camera,
    renderer,
    onFrame(callback) {
      callbacks.push(callback);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
