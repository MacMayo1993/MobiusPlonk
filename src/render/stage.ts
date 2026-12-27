import { adaptiveQuality, pixelCap, type Quality } from './adaptiveQuality.ts';
import { coveredFrames } from './coveredFrames.ts';
import { warmPasses } from './warmPasses.ts';
import { lightSky } from './sky.ts';
import { galleryLayout, SHELF, SHELF_MOUNT, type GalleryLayout } from './galleryLayout.ts';
import { createSkyTwist } from './fx/skyTwist.ts';
import { createSeamLens } from './fx/seamLens.ts';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import type { Prefs } from './prefs.ts';
import { backdropFor, fitBackdropCover } from './backdrops.ts';
import { backdropTexture } from './textures.ts';
import { createLabelLayer, type LabelLayer } from './labelLayer.ts';
import { axisOffset, focusEase, focusPan } from './focusView.ts';

/**
 * Procedural dark-studio environment for PMREM reflections: deep charcoal walls with crisp HDR
 * softbox strips so machined steel, brass, smoked glass and the anodized Möbius band catch sharp
 * photographic highlights against true dark shadows instead of a flat white room.
 */
function createStudioEnvironment(): { scene: THREE.Scene; dispose(): void } {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x090b0f);
  const disposables: { dispose(): void }[] = [];

  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Dark studio enclosure with soft charcoal walls so metals catch smooth natural gradients.
  const roomGeo = track(new THREE.BoxGeometry(28, 22, 28));
  const roomMat = track(new THREE.MeshBasicMaterial({ color: 0x171a22, side: THREE.BackSide }));
  studio.add(new THREE.Mesh(roomGeo, roomMat));

  const addPanel = (
    w: number,
    h: number,
    pos: readonly [number, number, number],
    look: readonly [number, number, number],
    hex: number,
    intensity: number,
  ): void => {
    const geo = track(new THREE.PlaneGeometry(w, h));
    const color = new THREE.Color(hex).multiplyScalar(intensity);
    const mat = track(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(look[0], look[1], look[2]);
    studio.add(mesh);
  };

  // Overhead primary softbox: broad and diffused so curved metal gets smooth photographic sheen.
  addPanel(16, 4.2, [0, 9.8, 4.5], [0, 0, 0], 0xfff6ea, 2.5);
  // Front-left key softbox aligned with the shadow-casting directional key light.
  addPanel(7.5, 10, [-9.5, 5.2, 8.5], [0, 0, 0], 0xeef3fc, 2.1);
  // Right warm edge-rim strip: gently separates brass inlays and pin edges.
  addPanel(5.5, 11, [10.5, 1.8, 5.0], [0, 0, 0], 0xfce9d4, 1.45);
  // Back overhead rim strip: grazes the curved Möbius band behind the board.
  addPanel(14, 4.0, [0, 5.5, -10.5], [0, 0, -4], 0xe2eaf6, 1.8);
  // Soft cool lower fill card so undersides keep subtle metallic readability.
  addPanel(16, 7, [0, -9.8, 5.5], [0, 0, 0], 0x2a3140, 0.8);
  // Behind-camera architectural skylight reflections (+Z): keeps chips naturally shaded while
  // giving the clearcoat cover glass real highlights that glide as the camera sways.
  addPanel(5.8, 11.5, [-5.6, 3.2, 13.5], [0, 0, 0], 0xeef3fb, 1.26);
  addPanel(2.4, 10.5, [6.1, -1.2, 13.5], [0, 0, 0], 0xf7efe4, 0.92);

  return {
    scene: studio,
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}

/**
 * Renderer, lights, the render pass, camera rig and frame loop. Knows nothing about the game:
 * callers add objects to `scene` and register per-frame callbacks.
 *
 * The canvas fills the window so the band and the room around the cabinet show on wide
 * screens; the camera frames the board inside `fitTarget`, the layout slot between the HUD bars.
 */
export interface Stage {
  readonly seam: ReturnType<typeof createSeamLens>;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly rig: CameraRig;
  /** Lend the existing canvas and multisample pass to a modal. The game stays parked. */
  present(
    host: HTMLElement,
    scene: THREE.Scene,
    camera: THREE.Camera,
    frame: (aspect: number) => void,
  ): {
    draw(): void;
    close(): void;
  };
  /** Called every frame with real elapsed seconds (clamped). */
  onFrame(callback: (dt: number, drawing: boolean) => void): void;
  /** Repaint after a board edit under an unchanged sheet. */
  invalidate(): void;
  setHeadroom(height: number): void;
  /**
   * Make room for the gallery's cards, over the board or beside it (galleryLayout.ts). `scene` names
   * what else is on the screen; a new one measures the room again.
   */
  seatGallery(scene: string, spread?: boolean): void;
  /** Give the board the full width on a phone and rest it above the bottom buttons. */
  setTopAligned(top: boolean): void;
  setBoardView(scale: number, panX: number, panY: number): void;
  /** Switch the painted surrealist backdrop & paired directional lighting for the active level. */
  setBackdrop(mode: 'menu' | 'mint' | 'game', round?: number): void;
  /** Ease the room's light: 1 is the painting's own, lower darkens it, higher brightens it. */
  setMood(level: number): void;
  /** Turn the painted sky over to `face`'s side, sweeping from the rail the PLONK reached. */
  twistSky(face: 0 | 1, from: 'left' | 'right'): void;
  /** Sweep a turned sky back to the painting. */
  untwistSky(): void;
  /**
   * Carry the board from where it is on screen now to wherever the next layout puts it, and turn
   * the sky over to the next painting. Call before the change. Reduced motion cuts instead.
   */
  glide(mode?: 'title' | 'recap'): void;
  /** The next `setBackdrop` turns the sky over instead of cutting to its painting. */
  revealSky(): void;
  /** Turn the whole cabinet against a still sky, in radians. 0 faces the player. */
  setSpin(angle: number): void;
  /** Extra camera magnification on top of the fit (1 = fit; the title screen uses more). */
  setFrameScale(factor: number): void;
  /**
   * Ease in on a world point at `zoom` times the fit, `lift` slot heights above the slot's
   * centre, following the camera's sway; null eases back to the board view. Reduced motion
   * keeps the board view.
   */
  setFocus(target: THREE.Vector3 | null, zoom?: number, lift?: number): void;
  /** Drop a close-up at once, with no easing (leaving the screen). */
  resetFocus(): void;
  /** A close-up is on screen, or still easing in or out. */
  focusing(): boolean;
  /**
   * Build the shaders for everything now in the scene, hidden objects included, so nothing
   * compiles mid-drop when it first appears. Resolves once the driver has them, where it can tell.
   */
  warmShaders(): Promise<void>;
  /** Measurement only (`?perf`): hooks round each drawn frame. Null removes them. */
  instrument(hooks: FrameHooks | null): void;
  /** Measurement only: draw straight to the canvas, skipping the multisampled pass. */
  setDirectRender(direct: boolean): void;
  /** Measurement only: cap the pixel ratio below the usual 2. */
  setPixelRatioCap(cap: number): void;
  dispose(): void;
}

export interface FrameHooks {
  /**
   * A frame is about to run (a hidden page draws none). `paused` frames are the slow redraws
   * behind a pause or the Field Guide, not gameplay.
   */
  start(time: number, paused: boolean): void;
  /** Simulation, effects and the camera are updated; the scene is about to be drawn. */
  beforeDraw(): void;
  /** The scene is drawn; DOM labels and glass overlays follow. */
  afterDraw(): void;
  /** The frame's work is done. */
  end(): void;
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
  /** The clear stretch of the screen at the board's height, in pixels, between any side panels. */
  readonly clearSides?: () => readonly [left: number, right: number];
  /** Where the gallery's cards go in the current layout. */
  readonly onGallery?: (layout: GalleryLayout) => void;
  /** Position screen-space guides against the camera that just drew the cabinet. */
  isPaused?(): boolean;
  /** A stable occluding page or dialog, or null while the cabinet is active. */
  cover?(): HTMLElement | null;
  /** Sample visible play only. Manual profiling retains its own switches. */
  measurePlay?(): boolean;
  setQuality?(quality: Quality): void;
  afterRender?(
    camera: THREE.Camera,
    width: number,
    height: number,
    scores: LabelLayer['scores'],
  ): void;
  /** World-space size the camera must always show in full. */
  readonly fitWidth: number;
  readonly fitHeight: number;
  readonly prefs: Prefs;
}

const FOV_DEGREES = 30;
const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES / 2));
/** Seconds to ease in on a focus point, and back out to the board view. */
const FOCUS_IN = 0.8;
const FOCUS_OUT = 0.65;
/** Seconds for the title's board to reach its place in a run. */
const GLIDE_SECONDS = 0.85;
/** Pixels at the bottom of a phone's board slot for the level plate and the zoom buttons. */
const BUTTON_ROW = 54;
const BASE_PITCH = 0.07;
const MAX_PIXELS = 4_000_000;
const ROOM_LIGHT = { environment: 0.92, rim: 1.28, hemi: 0.26 } as const;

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
  const fullGlass = coarse ? 0.5 : 0.75;
  renderer.transmissionResolutionScale = fullGlass;
  const quality = adaptiveQuality();
  const frames = coveredFrames();
  let current: Quality = 'full';
  container.append(renderer.domElement);

  // Text on the board is DOM positioned over the canvas: crisp at any DPI, readable by
  // assistive technology, and styled with the same CSS as the HUD.
  const labels = createLabelLayer();
  labels.domElement.className = 'stage-labels';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  // The stationary scene root is shared by WebGL and the CSS2D overlay. Update its
  // children once per frame instead of letting both renderers walk the hierarchy.
  scene.matrixWorldAutoUpdate = false;
  const fallbackBackdrop = backdropTexture();
  let activeBackdrop: THREE.Texture = fallbackBackdrop;
  let activeFlip = false;
  let disposed = false;
  let activeBackdropKey = '';
  const textureLoader = new THREE.TextureLoader();
  const backdropCache = new Map<string, THREE.Texture>();
  scene.background = activeBackdrop;
  const twist = createSkyTwist(options.prefs);
  twist.setPainting(activeBackdrop);
  scene.add(twist.mesh);
  /** The next painting arrives by turning the sky over. */
  let revealNext = false;
  const showPainting = (painting: THREE.Texture): void => {
    const previous = activeBackdrop;
    activeBackdrop = painting;
    fitBackdropCover(painting, viewport.x || 1, viewport.y || 1, activeFlip);
    if (revealNext && previous !== painting) twist.reveal(previous, painting);
    else twist.setPainting(painting);
    revealNext = false;
    scene.background = twist.active() ? null : painting;
  };
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = createStudioEnvironment();
  const environment = pmrem.fromScene(studio.scene, 0.025).texture;
  studio.dispose();
  scene.environment = environment;
  scene.environmentIntensity = ROOM_LIGHT.environment;
  pmrem.dispose();

  // Key: a low afternoon sun from the upper left, so pins and chips throw long shadows down and
  // to the right across the glass, the raking light of a surrealist plain.
  const key = new THREE.DirectionalLight(0xffe4c0, 1.9);
  key.position.set(-5.1, 6.8, 5.1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  const reach = Math.max(options.fitWidth, options.fitHeight) * 0.62;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 25;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 2.5;
  // Cool rim from behind-right to outline the anodized band twist and machined hardware.
  const rim = new THREE.DirectionalLight(0xd9e9fe, ROOM_LIGHT.rim);
  rim.position.set(6, 2, -3.2);
  // A faint fill: sky blue from above, a little warm earth from below. Low, so contact shadows
  // stay real.
  const hemi = new THREE.HemisphereLight(0xbcd2ea, 0x3c352c, ROOM_LIGHT.hemi);
  scene.add(key, key.target, rim, hemi);
  const targetKeyColor = new THREE.Color(0xffe4c0);
  let targetKeyIntensity = 1.9;
  const targetRimColor = new THREE.Color(0xd9e9fe);
  const targetHemiSky = new THREE.Color(0xbcd2ea);
  const targetHemiGround = new THREE.Color(0x3c352c);

  const camera = new THREE.PerspectiveCamera(FOV_DEGREES, 1, 0.1, 80);

  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: coarse ? 2 : 4,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  // No bloom: in a lit room, glows are colour and opacity, not light spilling past white.
  const boardPass = new RenderPass(scene, camera);
  composer.addPass(boardPass);
  const output = new OutputPass();
  const seam = createSeamLens(output, options.prefs);
  composer.addPass(output);

  // Framing: distance that fits the board into fitTarget, and a view offset that centres it there.
  const viewport = new THREE.Vector2();
  let fitDistance = 10;
  let headroom = 0;
  let galleryOn = false;
  let galleryScene = '';
  let gallerySpread = true;
  let topAligned = false;
  let scale = 1;
  let frameScale = 1;
  let panX = 0;
  let panY = 0;
  let boardPx = 1;
  const slotSize = new THREE.Vector2();
  const slotCentre = new THREE.Vector2();
  /** The board's origin on screen, as last projected. */
  const boardAt = new THREE.Vector2();
  // A close-up on one point, blended over the board view by `focusMix`.
  const focusTarget = new THREE.Vector3();
  const focusLocal = new THREE.Vector3();
  const focusOffset = { x: 0, y: 0 };
  const focusShift = { x: 0, y: 0 };
  let focusZoom = 1;
  let focusLift = 0;
  let focusGoal = 0;
  let focusProgress = 0;
  let focusMix = 0;
  let fullFrameHeight = 1;
  // Where a glide began: the board's width and its origin on screen, in pixels.
  const glideFrom = { width: 1, x: 0, y: 0 };
  let glideLeft = 0;
  let recapGlide = false;
  // Include phone browser tabs: browser chrome can remain visible even during play.
  const roomyBoard = window.matchMedia(
    '(max-width: 640px), (pointer: coarse) and (max-height: 640px), (display-mode: fullscreen), (display-mode: standalone)',
  );
  /** A run on a portrait phone: the board takes the full width, so `resize` sets every margin. */
  const fillsPhone = (): boolean => topAligned && viewport.x <= 640;
  const fitScale = (): number =>
    !fillsPhone() && (roomyBoard.matches || document.fullscreenElement) ? 0.93 : 1;
  const projectView = (): void => {
    frames.wake();
    const { x: width, y: height } = viewport;
    const { x: cx, y: cy } = slotCentre;
    const fullWidth = 2 * Math.max(cx, width - cx);
    const fullHeight = 2 * Math.max(cy, height - cy);
    const fit = fitScale();
    fullFrameHeight = fullHeight;
    let viewScale = scale;
    let viewX = panX;
    let viewY = panY;
    if (focusMix > 0) {
      const zoom = Math.max(scale, focusZoom);
      const shift = focusPan(
        focusOffset,
        zoom * fit * frameScale,
        slotSize.x,
        slotSize.y,
        focusLift,
        focusShift,
      );
      viewScale += (zoom - scale) * focusMix;
      viewX += (shift.x - panX) * focusMix;
      viewY += (shift.y - panY) * focusMix;
    }
    camera.zoom = viewScale * fit * frameScale;
    let x = cx + viewX * slotSize.x;
    let y = cy + viewY * slotSize.y;
    if (glideLeft > 0) {
      const mix = focusEase(glideLeft);
      const lift = (px: number) => (headroom / 2) * (px / options.fitWidth);
      const width = boardPx * camera.zoom;
      const originY = y + lift(width);
      // Dip toward the board on the way, so the move reads as a drop and not a resize.
      const px =
        width *
        (glideFrom.width / width) ** mix *
        (recapGlide ? 1 : 1 + 0.09 * Math.sin(Math.PI * glideLeft));
      camera.zoom *= px / width;
      x += (glideFrom.x - x) * mix;
      y = originY + (glideFrom.y - originY) * mix - lift(px);
    }
    boardAt.set(x, y + (headroom / 2) * ((boardPx * camera.zoom) / options.fitWidth));
    camera.setViewOffset(
      fullWidth,
      fullHeight,
      fullWidth / 2 - x,
      fullHeight / 2 - y,
      width,
      height,
    );
    container.style.setProperty('--board-px', (boardPx * camera.zoom).toFixed(0));
  };
  let pixelRatioCap = 2;
  // Auto-quality's ceiling. The manual cap above can only lower it further.
  let adaptiveCap = pixelCap('full');
  const pixelRatioFor = (width: number, height: number): number =>
    Math.min(
      window.devicePixelRatio,
      pixelRatioCap,
      adaptiveCap,
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
  let presentation: (() => void) | null = null;
  const resize = (): void => {
    if (presentation) return;
    quality.reset();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const pixelRatio = pixelRatioFor(width, height);
    viewport.set(width, height);
    // Crop the active surrealist painting to cover the screen without stretching.
    fitBackdropCover(activeBackdrop, width, height, activeFlip);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);

    const box = container.getBoundingClientRect();
    const slot = options.fitTarget.getBoundingClientRect();
    labels.setSize(width, height, slot.top - box.top, slot.bottom - box.top);
    const slotWidth = Math.max(1, slot.width);
    const slotHeight = Math.max(1, slot.height);
    // World units per pixel. On compact phone viewports, tighten the framing margin so the
    // cabinet fills the available width and height without clipping rails or bins.
    const compact = width <= 640 || height <= 640;
    const fills = fillsPhone();
    let heightPad = fills ? 1.1 : compact ? 1.025 : 1.06;
    const widthPad = fills ? 1 : compact ? 1.035 : 1.02;
    const cx = slot.left - box.left + slotWidth / 2;
    if (galleryOn) {
      const scaleFor = (over: number): number =>
        Math.min(
          slotHeight / ((options.fitHeight + over) * heightPad),
          slotWidth / (options.fitWidth * widthPad),
        );
      // What a board at its full width leaves over it, once the bottom buttons have their row.
      const snug = fills ? 1.005 : heightPad;
      const spare =
        ((slotHeight - (fills ? BUTTON_ROW : 0)) * options.fitWidth * widthPad) /
          (slotWidth * snug) -
        options.fitHeight;
      const roomy = spare >= SHELF.height + SHELF_MOUNT;
      const [clearLeft, clearRight] = options.clearSides?.() ?? [0, width];
      const seat = galleryLayout({
        boardWidth: options.fitWidth,
        shelfScale:
          (roomy
            ? slotWidth / (options.fitWidth * widthPad)
            : scaleFor(SHELF.height + SHELF_MOUNT)) * fitScale(),
        openScale: scaleFor(0) * fitScale(),
        spare,
        viewport: width,
        spread: gallerySpread,
        slotHeight,
        beside: Math.min(cx - clearLeft, clearRight - cx),
      });
      headroom = seat.kind === 'sides' ? 0 : seat.height + SHELF_MOUNT;
      if (seat.kind === 'shelf' && roomy) heightPad = snug;
      options.onGallery?.(seat);
    }
    const unitsPerPx = Math.max(
      ((options.fitHeight + headroom) * heightPad) / slotHeight,
      (options.fitWidth * widthPad) / slotWidth,
    );
    // When the width limits the board, a top-aligned board leaves the bottom buttons their row and
    // sits midway in the rest, so a tall phone has no empty half.
    const spare = topAligned
      ? Math.max(0, slotHeight - ((options.fitHeight + headroom) * heightPad) / unitsPerPx)
      : 0;
    const cy = slot.top - box.top + slotHeight / 2 - Math.min(spare, BUTTON_ROW) / 2;
    const fullHeight = 2 * Math.max(cy, height - cy);
    slotSize.set(slotWidth, slotHeight);
    slotCentre.set(cx, cy);
    fitDistance = (fullHeight / (2 * halfTan)) * unitsPerPx;
    // The board's width on screen, for labels that must fit its bins (styles.css .bin-label).
    boardPx = options.fitWidth / unitsPerPx;

    // A short slot (the workshop open on a phone) pushes the camera far back: keep the board,
    // and the band behind it inside the clip range.
    camera.near = Math.max(0.1, fitDistance * 0.35);
    camera.far = fitDistance * 1.6 + 30;
    projectView();
  };
  const observer = new ResizeObserver(resize);
  roomyBoard.addEventListener('change', resize);
  document.addEventListener('fullscreenchange', resize);
  observer.observe(container);
  observer.observe(options.fitTarget);
  resize();

  // Camera rig: idle sway, lean toward targets, trauma shake. Reduced motion keeps it still.
  const lean = { yaw: 0, pitch: 0, dolly: 1 };
  const leanTarget = { yaw: 0, pitch: 0, dolly: 1 };
  let trauma = 0;
  let mood = 1;
  let moodTarget = 1;
  let roll = 0;
  let rollKick = 0;
  let spin = 0;
  let clock = 0;
  const focus = new THREE.Vector3();
  const place = (dt: number): void => {
    clock += dt;
    const ease = 1 - Math.exp(-dt * 3.2);
    key.color.lerp(targetKeyColor, ease);
    if (mood !== moodTarget) {
      mood += (moodTarget - mood) * (1 - Math.exp(-dt * 6));
      if (Math.abs(mood - moodTarget) < 0.004) mood = moodTarget;
      scene.backgroundIntensity = mood;
      scene.environmentIntensity = ROOM_LIGHT.environment * mood;
      rim.intensity = ROOM_LIGHT.rim * mood;
      hemi.intensity = ROOM_LIGHT.hemi * mood;
    }
    twist.update(dt, mood);
    scene.background = twist.active() ? null : activeBackdrop;
    key.intensity += (targetKeyIntensity * mood - key.intensity) * ease;
    rim.color.lerp(targetRimColor, ease);
    hemi.color.lerp(targetHemiSky, ease);
    hemi.groundColor.lerp(targetHemiGround, ease);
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
    if (glideLeft > 0) {
      glideLeft = options.prefs.reducedMotion
        ? 0
        : Math.max(0, glideLeft - dt / (recapGlide ? 0.34 : GLIDE_SECONDS));
      projectView();
    }
    // Walking the camera round a still sky looks the same as turning the cabinet, and keeps every
    // projected label attached. It backs off a little so the near rail clears the lens.
    yaw -= spin;
    const d = fitDistance * lean.dolly * (1 + 0.14 * Math.sin(spin) ** 2);
    const focusHeight = headroom / 2;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * d,
      Math.sin(pitch) * d + focusHeight,
      Math.cos(yaw) * Math.cos(pitch) * d,
    );
    focus.set(0, focusHeight, 0);
    camera.lookAt(focus);
    if (focusGoal > 0 || focusMix > 0) {
      // Track the point from the swaying camera, before roll and shake, so it holds still.
      camera.updateMatrixWorld();
      focusLocal.copy(focusTarget).applyMatrix4(camera.matrixWorldInverse);
      axisOffset(focusLocal.x, focusLocal.y, focusLocal.z, halfTan, fullFrameHeight, focusOffset);
      const duration = focusGoal > 0 ? FOCUS_IN : FOCUS_OUT;
      focusProgress = THREE.MathUtils.clamp(
        focusProgress + (focusGoal > 0 ? dt : -dt) / duration,
        0,
        1,
      );
      focusMix = focusEase(focusProgress);
      projectView();
    }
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
    // The half-twist: the cabinet rolls one way as it leaves and the other as it arrives.
    if (spin) camera.rotateZ(Math.sin(2 * spin) * 0.14);
    const shake = trauma * trauma;
    if (shake > 0 && !options.prefs.reducedMotion) {
      camera.rotateZ((Math.random() - 0.5) * 0.03 * shake);
      camera.translateX((Math.random() - 0.5) * 0.12 * shake);
      camera.translateY((Math.random() - 0.5) * 0.12 * shake);
    }
  };

  const callbacks: ((dt: number, drawing: boolean) => void)[] = [];
  const timer = new THREE.Timer();
  let lastFrame = -Infinity;
  let hooks: FrameHooks | null = null;
  let direct = false;
  const resume = () => {
    presentation?.();
    frames.wake();
    quality.reset();
  };
  document.addEventListener('visibilitychange', resume);
  renderer.domElement.addEventListener('webglcontextrestored', resume);
  renderer.setAnimationLoop((time) => {
    if (presentation) {
      timer.update(time);
      return;
    }
    const paused = options.isPaused?.() ?? false;
    if (document.hidden || (paused && time - lastFrame < 100)) return;
    lastFrame = time;
    const cover = options.cover?.() ?? null;
    if (paused || cover || !options.measurePlay?.()) quality.reset();
    else {
      const next = quality.sample(time);
      if (next !== current) {
        current = next;
        renderer.transmissionResolutionScale = next === 'full' ? fullGlass : fullGlass * 0.65;
        // Reallocate the render targets only when the drawn resolution actually changes.
        adaptiveCap = pixelCap(next);
        if (pixelRatioFor(viewport.x, viewport.y) !== renderer.getPixelRatio()) resize();
        options.setQuality?.(next);
      }
    }
    timer.update(time);
    // A slow load can leave the first frame timestamp earlier than Timer creation.
    // Never run the cabinet lighting fades backwards.
    const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
    const drawing = frames.shouldDraw(cover, dt);
    if (drawing) hooks?.start(time, paused || !!cover);
    // Timekeeping (especially Mint flights and deposits) never waits for a paint.
    for (const callback of callbacks) callback(dt, drawing);
    if (!drawing) return;
    place(dt);
    seam.update(camera, viewport, dt);
    scene.updateMatrixWorld();
    hooks?.beforeDraw();
    if (direct) renderer.render(scene, camera);
    else composer.render(dt);
    hooks?.afterDraw();
    labels.render(scene, camera);
    options.afterRender?.(camera, viewport.x, viewport.y, labels.scores);
    hooks?.end();
  });

  return {
    seam,
    scene,
    camera,
    renderer,
    invalidate: frames.wake,
    present(host, page, lens, frame) {
      const canvas = renderer.domElement;
      const next = canvas.nextSibling;
      host.append(canvas);
      boardPass.scene = page;
      boardPass.camera = lens;
      seam.clear();
      let aspect = 1;
      let width = 0,
        height = 0;
      function draw() {
        if (presentation !== refresh) return;
        frame(aspect);
        composer.render(0);
      }
      function fit() {
        if (presentation !== refresh) return;
        width = Math.max(1, host.clientWidth);
        height = Math.max(1, host.clientHeight);
        aspect = width / height;
        renderer.setSize(width, height, false);
        composer.setSize(width, height);
      }
      const refresh = () => {
        fit();
        draw();
      };
      presentation = refresh;
      const watch = new ResizeObserver(() => {
        if (host.clientWidth !== width || host.clientHeight !== height) refresh();
      });
      watch.observe(host);
      fit();
      return {
        draw,
        close() {
          watch.disconnect();
          presentation = null;
          boardPass.scene = scene;
          boardPass.camera = camera;
          container.insertBefore(
            canvas,
            next?.parentNode === container ? next : container.firstChild,
          );
          resize();
        },
      };
    },
    setMood(level) {
      moodTarget = level;
      frames.wake();
    },
    twistSky: twist.turn,
    untwistSky: twist.turnBack,
    glide(mode = 'title') {
      if (options.prefs.reducedMotion || boardPx <= 0) return;
      recapGlide = mode === 'recap';
      glideFrom.width = boardPx * camera.zoom;
      glideFrom.x = boardAt.x;
      glideFrom.y = boardAt.y;
      glideLeft = 1;
      if (!recapGlide) revealNext = true;
      frames.wake();
    },
    setSpin(angle) {
      if (angle === spin) return;
      spin = angle;
      // Labels crowd into a line as the board turns edge on.
      labels.domElement.style.opacity = angle ? (Math.cos(angle) ** 2).toFixed(3) : '';
      frames.wake();
    },
    revealSky() {
      if (!options.prefs.reducedMotion) revealNext = true;
    },
    setFrameScale(factor) {
      if (factor === frameScale) return;
      frameScale = factor;
      projectView();
    },
    setFocus(target, zoom = 2, lift = 0) {
      if (!target || options.prefs.reducedMotion) {
        focusGoal = 0;
        return;
      }
      focusTarget.copy(target);
      focusZoom = zoom;
      focusLift = lift;
      focusGoal = 1;
    },
    focusing: () => focusGoal > 0 || focusMix > 0,
    resetFocus() {
      if (focusGoal === 0 && focusMix === 0) return;
      focusGoal = 0;
      focusProgress = 0;
      focusMix = 0;
      projectView();
    },
    setBoardView(nextScale, nextX, nextY) {
      scale = nextScale;
      panX = nextX;
      panY = nextY;
      projectView();
    },
    instrument(next) {
      hooks = next;
    },
    setDirectRender(next) {
      direct = next;
    },
    setPixelRatioCap(cap) {
      if (cap === pixelRatioCap) return;
      pixelRatioCap = cap;
      resize();
    },
    setHeadroom(height) {
      if (height === headroom && !galleryOn) return;
      galleryOn = false;
      headroom = height;
      resize();
    },
    seatGallery(scene, spread = true) {
      if (galleryOn && scene === galleryScene) return;
      galleryOn = true;
      galleryScene = scene;
      gallerySpread = spread;
      resize();
    },
    setTopAligned(top) {
      if (top === topAligned) return;
      topAligned = top;
      resize();
    },
    setBackdrop(mode, round = 1) {
      const spec = backdropFor(mode, round);
      if (spec.key === activeBackdropKey) return;
      frames.wake();
      activeBackdropKey = spec.key;
      activeFlip = spec.chiralFlip;
      targetKeyColor.setHex(spec.keyHex);
      targetKeyIntensity = spec.keyIntensity;
      targetRimColor.setHex(spec.rimHex);
      targetHemiSky.setHex(spec.hemiSky);
      targetHemiGround.setHex(spec.hemiGround);
      const cached = backdropCache.get(spec.key);
      if (cached) {
        backdropCache.delete(spec.key);
        backdropCache.set(spec.key, cached);
        showPainting(cached);
        return;
      }
      const requestedKey = spec.key;
      textureLoader.load(
        spec.url,
        (tex) => {
          if (disposed || activeBackdropKey !== requestedKey) {
            tex.dispose();
            return;
          }
          const painted: THREE.Texture = tex;
          painted.image = lightSky(tex.image, spec.sky);
          tex.generateMipmaps = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          backdropCache.get(spec.key)?.dispose();
          backdropCache.set(spec.key, tex);
          if (backdropCache.size > 2) {
            const oldest = backdropCache.entries().next().value!;
            backdropCache.delete(oldest[0]);
            oldest[1].dispose();
          }
          showPainting(tex);
          frames.wake();
        },
        undefined,
        () => {
          // Keep procedural sky fallback if an asset is unavailable.
        },
      );
    },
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
    async warmShaders() {
      // A shader is built for the target it draws into: the multisampled pass draws linear and
      // untoned, the canvas toned and sRGB. Build the ones the loop actually draws with.
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(direct ? null : renderTarget);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(previous);
      if (!direct) warmPasses(renderer, scene, output, activeBackdrop);
      await ready;
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      document.removeEventListener('visibilitychange', resume);
      renderer.domElement.removeEventListener('webglcontextrestored', resume);
      roomyBoard.removeEventListener('change', resize);
      document.removeEventListener('fullscreenchange', resize);
      composer.dispose();
      renderTarget.dispose();
      environment.dispose();
      twist.mesh.geometry.dispose();
      (twist.mesh.material as THREE.Material).dispose();
      fallbackBackdrop.dispose();
      for (const tex of backdropCache.values()) tex.dispose();
      backdropCache.clear();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
