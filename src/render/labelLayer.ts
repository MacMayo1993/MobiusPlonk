import * as THREE from 'three';
import { ScoreLabel } from './scoreLabel.ts';
import { placeScores, type ScoreBox } from './scoreLayout.ts';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/**
 * Places the board's CSS2DObject labels over the canvas. It keeps three's CSS2DRenderer contract:
 * the same culling, the label's `center` and `rotation2D`, and the nearest label on top within
 * a `renderOrder`. The `onBeforeRender` and `onAfterRender` hooks are not called; no label
 * uses them.
 *
 * CSS2DRenderer rewrites every label's transform on every frame. The camera's idle sway moves
 * a label about 0.2px a second, so each frame restyled and repainted some twenty labels for
 * motion nobody can see. This layer snaps positions to device pixels and writes a style only
 * when its value changes, so a label at rest costs nothing.
 */
export type LabelLayer = {
  readonly domElement: HTMLElement;
  readonly scores: readonly ScoreBox[];
  setSize(width: number, height: number, top?: number, bottom?: number): void;
  render(scene: THREE.Object3D, camera: THREE.Camera): void;
};

type Mark = {
  shown: boolean | undefined;
  x: number;
  y: number;
  angle: number;
  cx: number;
  cy: number;
  z: number;
  distance: number;
};

const isLabel = (object: THREE.Object3D): object is CSS2DObject =>
  (object as Partial<{ isCSS2DObject: boolean }>).isCSS2DObject === true;

export function createLabelLayer(
  domElement: HTMLElement = document.createElement('div'),
  pixelRatio = (): number => globalThis.devicePixelRatio || 1,
): LabelLayer {
  domElement.style.overflow = 'hidden';
  let halfWidth = 0;
  let halfHeight = 0;
  let snap = 1;
  const marks = new WeakMap<CSS2DObject, Mark>();
  const stack: CSS2DObject[] = [];
  const scores: ScoreBox[] = [];
  const tags: ScoreLabel[] = [];
  let top = 0;
  let bottom = 0;
  const viewProjection = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let view: THREE.Camera;

  const mark = (label: CSS2DObject): Mark => {
    let m = marks.get(label);
    if (!m) {
      m = { shown: undefined, x: NaN, y: NaN, angle: NaN, cx: NaN, cy: NaN, z: NaN, distance: 0 };
      marks.set(label, m);
    }
    return m;
  };
  const show = (label: CSS2DObject, m: Mark, shown: boolean): void => {
    if (m.shown === shown) return;
    m.shown = shown;
    label.element.style.display = shown ? '' : 'none';
  };
  const hide = (object: THREE.Object3D): void => {
    if (isLabel(object)) show(object, mark(object), false);
    const children = object.children;
    for (let i = 0; i < children.length; i++) hide(children[i]!);
  };
  const byDepth = (a: CSS2DObject, b: CSS2DObject): number =>
    a.renderOrder !== b.renderOrder
      ? b.renderOrder - a.renderOrder
      : marks.get(a)!.distance - marks.get(b)!.distance;

  const position = (object: CSS2DObject, m: Mark, px: number, py: number): void => {
    const style = object.element.style;
    const cx = 100 * object.center.x;
    const cy = 100 * object.center.y;
    const x = Math.round(px * snap) / snap;
    const y = Math.round(py * snap) / snap;
    const angle = -object.rotation2D;
    if (cx !== m.cx || cy !== m.cy) style.transformOrigin = `${cx}% ${cy}%`;
    if (x !== m.x || y !== m.y || angle !== m.angle || cx !== m.cx || cy !== m.cy) {
      // CSS knows the new text width one frame before ResizeObserver does.
      style.transform =
        object instanceof ScoreLabel
          ? `translate(clamp(4px, ${x}px - 50%, 100vw - 100% - 4px), ${y}px) translateY(-50%)`
          : `translate(${-cx}%, ${-cy}%) translate(${x}px, ${y}px) rotate(${angle}rad)`;
      m.x = x;
      m.y = y;
      m.angle = angle;
      m.cx = cx;
      m.cy = cy;
    }
  };

  const visit = (object: THREE.Object3D): void => {
    if (!object.visible) {
      hide(object);
      return;
    }
    if (isLabel(object)) {
      const m = mark(object);
      at.setFromMatrixPosition(object.matrixWorld);
      m.distance = at.distanceToSquared(eye);
      at.applyMatrix4(viewProjection);
      const shown = at.z >= -1 && at.z <= 1 && object.layers.test(view.layers);
      show(object, m, shown);
      if (shown) {
        const x = (at.x + 1) * halfWidth;
        const y = (1 - at.y) * halfHeight;
        if (object instanceof ScoreLabel) {
          const box = object.box;
          box.x = x;
          box.y = y;
          at.setFromMatrixPosition(object.matrixWorld).applyMatrix4(view.matrixWorldInverse);
          box.gap = Math.max(
            5,
            (object.clearance * halfHeight * view.projectionMatrix.elements[5]) / -at.z,
          );
          object.measure(halfHeight * 2);
          scores.push(box);
          tags.push(object);
        } else position(object, m, x, y);
        if (object.element.parentNode !== domElement) domElement.appendChild(object.element);
      }
      stack.push(object);
    }
    const children = object.children;
    for (let i = 0; i < children.length; i++) visit(children[i]!);
  };

  return {
    domElement,
    scores,
    setSize(width, height, start = 0, end = height) {
      top = Math.max(0, start);
      bottom = Math.min(height, end);
      halfWidth = width / 2;
      halfHeight = height / 2;
      domElement.style.width = width + 'px';
      domElement.style.height = height + 'px';
    },
    render(scene, camera) {
      if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
      if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
      view = camera;
      snap = pixelRatio();
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      eye.setFromMatrixPosition(camera.matrixWorld);
      stack.length = 0;
      scores.length = tags.length = 0;
      visit(scene);
      if (scores.length) {
        placeScores(scores, 2 * halfWidth, top, bottom);
        for (const tag of tags) {
          const b = tag.box;
          if (b.compact !== tag.element.hasAttribute('data-compact'))
            tag.element.toggleAttribute('data-compact', b.compact);
          position(tag, marks.get(tag)!, b.left + b.width / 2, b.top + b.height / 2);
        }
      }
      // Stable sort: ties keep scene order, as in CSS2DRenderer.
      stack.sort(byDepth);
      for (let i = 0; i < stack.length; i++) {
        const label = stack[i]!;
        const m = marks.get(label)!;
        const z = stack.length - i;
        if (m.z !== z) {
          m.z = z;
          label.element.style.zIndex = String(z);
        }
      }
    },
  };
}
