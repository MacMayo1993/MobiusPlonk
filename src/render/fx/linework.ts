import * as THREE from 'three';

// A single indexed stream for engraved lines and glints, in cabinet space.
// Every strip has its own ink and opacity. Stop before allocating another batch.
export const MAX_STROKES = 576;
export function createLinework() {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(MAX_STROKES * 12), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const colours = new THREE.BufferAttribute(new Float32Array(MAX_STROKES * 16), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const indices = new Uint16Array(MAX_STROKES * 6);
  for (let i = 0; i < MAX_STROKES; i++) {
    const j = i * 4;
    indices.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], i * 6);
  }
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  );
  mesh.name = 'Cabinet engraving';
  mesh.renderOrder = 18;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const tint = new THREE.Color();
  let count = 0,
    last = -1;
  function line(
    x: number,
    y: number,
    u: number,
    v: number,
    width: number,
    ink: number,
    alpha: number,
    end = width,
  ) {
    if (count >= MAX_STROKES || alpha < 0.015) return;
    const dx = u - x,
      dy = v - y,
      len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.0001) return;
    const a = (-0.5 * dy) / len,
      b = (0.5 * dx) / len;
    const j = count++ * 4;
    positions.setXYZ(j, x + a * width, y + b * width, 0.21);
    positions.setXYZ(j + 1, x - a * width, y - b * width, 0.21);
    positions.setXYZ(j + 2, u + a * end, v + b * end, 0.21);
    positions.setXYZ(j + 3, u - a * end, v - b * end, 0.21);
    if (ink !== last) {
      tint.setHex(ink);
      last = ink;
    }
    for (let i = j; i < j + 4; i++) colours.setXYZW(i, tint.r, tint.g, tint.b, alpha);
  }
  function arc(
    x: number,
    y: number,
    r: number,
    from: number,
    span: number,
    ink: number,
    alpha: number,
    width = 0.022,
    steps = 18,
    aspect = 1,
  ) {
    let a = x + Math.cos(from) * r,
      b = y + Math.sin(from) * r * aspect;
    for (let i = 1; i <= steps; i++) {
      const angle = from + (i * span) / steps,
        c = x + Math.cos(angle) * r,
        d = y + Math.sin(angle) * r * aspect;
      line(a, b, c, d, width, ink, alpha);
      a = c;
      b = d;
    }
  }
  function star(x: number, y: number, s: number, ink: number, alpha: number, rot = 0) {
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2,
        r = (i % 2 ? 0.72 : 1) * s;
      line(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, s * 0.68, ink, alpha, 0);
    }
  }
  return {
    mesh,
    line,
    arc,
    star,
    begin() {
      count = 0;
      mesh.visible = false;
    },
    end() {
      mesh.visible = count > 0;
      geometry.setDrawRange(0, count * 6);
      if (!count) return;
      for (const attr of [positions, colours]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * 4 * attr.itemSize);
        attr.needsUpdate = true;
      }
    },
  };
}
export type Linework = ReturnType<typeof createLinework>;
