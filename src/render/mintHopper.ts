import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { chuteX, MINT, type Cabinet } from '../core/index.ts';
import { hopperLine, type MintState } from '../meta/mint.ts';
import { drawnDiscRadius, type CabinetFrame } from './coords.ts';
import { brassMaterial, gunmetalMaterial, steelMaterial } from './materials.ts';
import { FACE_GLOW, mintFinish } from './palette.ts';
import { glowTexture } from './textures.ts';

/** Height above the cabinet reserved for the two shelves and their mounting brackets. */
export const HOPPER_HEIGHT = 1.12;
const FEED_SECONDS = 0.42;
const RETURN_SECONDS = 0.38;

export function createMintHopper(
  cabinet: Cabinet,
  frame: CabinetFrame,
  makeDisc: (finish: number) => THREE.Object3D,
  onSelectChute?: (chute: number) => void,
) {
  const root = new THREE.Group();
  root.name = 'Mint return hopper';
  root.visible = false;
  const left = frame.toWorld(cabinet.railLeft, frame.top).x;
  const width = frame.len(cabinet.railRight - cabinet.railLeft);
  const base = frame.worldHeight / 2 + 0.16;
  const waitingY = base + 0.75;
  const feedY = base + 0.28;
  const pitch = width / MINT.maxSlots;
  // Keep queued coins inside their wells, growing to board size as they leave the rack.
  const rackScale = Math.min(1, (pitch - 0.03) / frame.len(2 * drawnDiscRadius(cabinet)));
  const coinZ = 0.37;
  const steel = gunmetalMaterial();
  const chrome = steelMaterial();
  chrome.roughness = 0.22;
  const brass = brassMaterial();
  const glassBack = new THREE.MeshPhysicalMaterial({
    color: 0x172332,
    metalness: 0,
    roughness: 0.12,
    transmission: 0.72,
    thickness: 0.16,
    ior: 1.5,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const glassRim = new THREE.MeshPhysicalMaterial({
    color: 0xd7ecff,
    metalness: 0.1,
    roughness: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const cube = new THREE.BoxGeometry();
  function bar(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    material: THREE.Material = steel,
  ) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.scale.set(w, h, depth);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  // Every brass bar is the unit cube placed and sized: one instanced draw for all of them (25 on
  // the starter cabinet), built once the chutes are laid out. The coin stops change width; only
  // their matrices are rewritten, and only when the width changes.
  const brassBars: THREE.Object3D[] = [];
  function brassBar(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    turn = 0,
  ) {
    const placed = new THREE.Object3D();
    placed.position.set(x, y, z);
    placed.scale.set(w, h, depth);
    placed.rotation.z = turn;
    placed.updateMatrix();
    brassBars.push(placed);
    return placed;
  }
  // Smoked optical glass backing chamber + crisp cut-glass perimeter bevels.
  const backPane = bar(0, base + 0.49, 0.14, width + 0.06, 0.96, 0.06, glassBack);
  backPane.renderOrder = 9;
  const tint = bar(
    0,
    base + 0.49,
    0.14,
    width + 0.06,
    0.96,
    0.06,
    new THREE.MeshBasicMaterial({
      color: 0x172332,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  tint.renderOrder = backPane.renderOrder;
  tint.visible = false;
  brassBar(0, base + 0.98, 0.22, width + 0.14, 0.036, 0.18);
  bar(0, base + 0.965, 0.32, width + 0.08, 0.016, 0.04, glassRim);
  bar(0, base + 0.02, 0.22, width + 0.08, 0.02, 0.08, glassRim);

  // Machined gunmetal side pillars inlaid with Vermilion (left) & Cobalt (right) rail accents.
  for (const side of [-1, 1]) {
    bar(side * (width / 2 + 0.055), base + 0.48, 0.24, 0.085, 1.02, 0.28, steel);
    const accent = new THREE.MeshBasicMaterial({
      color: side < 0 ? FACE_GLOW[1] : FACE_GLOW[0],
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    bar(side * (width / 2 + 0.018), base + 0.48, 0.36, 0.02, 0.92, 0.03, accent);
  }

  // Four machined steel corner rivets matching the optical glass landing slots.
  const rivetGeo = new THREE.SphereGeometry(0.024, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  rivetGeo.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const ry of [base + 0.09, base + 0.91]) {
      const rivet = new THREE.Mesh(rivetGeo, chrome);
      rivet.position.set(sx * (width / 2 + 0.055), ry, 0.385);
      root.add(rivet);
    }
  }

  // Polished cylindrical steel upper cooling rail + translucent lower feed rail.
  const railGeo = new THREE.CylinderGeometry(0.022, 0.022, width + 0.02, 16);
  railGeo.rotateZ(Math.PI / 2);
  const coolRail = new THREE.Mesh(railGeo, chrome);
  coolRail.position.set(0, waitingY - 0.17, 0.28);
  root.add(coolRail);
  bar(0, feedY - 0.145, 0.3, width, 0.018, 0.08, glassRim);

  // Narrow brass stops hold each returning coin above the feed rail.
  const wellX = (i: number) => left + (i + 0.5) * pitch;
  const stopBase = brassBars.length;
  const stops = Array.from({ length: MINT.maxSlots }, (_, i) =>
    brassBar(wellX(i), waitingY - 0.15, coinZ, 0.24, 0.042, 0.12),
  );

  // Soft golden underglow spotlight that tracks the currently selected drop mouth.
  const activeGlowMat = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color: 0xedcd87,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const activeGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.65), activeGlowMat);
  activeGlow.position.set(0, base + 0.04, 0.26);
  activeGlow.renderOrder = 10;
  root.add(activeGlow);
  // Each mouth sits on the top cap, aligned with its numbered launch slot.
  const mouths: HTMLButtonElement[] = [];
  const mouthXs: number[] = [];
  for (let i = 0; i < cabinet.chutes; i++) {
    const x = frame.toWorld(chuteX(cabinet, i), frame.top).x;
    mouthXs.push(x);
    const number = document.createElement('button');
    number.type = 'button';
    number.className = 'hopper-mouth';
    number.textContent = String(i + 1);
    number.setAttribute('aria-label', `Select chute ${i + 1}`);
    number.addEventListener('pointerdown', (event) => event.stopPropagation());
    number.addEventListener('click', (event) => {
      event.stopPropagation();
      onSelectChute?.(i);
    });
    const tag = new CSS2DObject(number);
    tag.position.set(x, base - 0.075, 0.49);
    root.add(tag);
    mouths.push(number);
    for (const side of [-1, 1])
      brassBar(x + side * 0.225, base + 0.035, 0.38, 0.045, 0.28, 0.18, -side * 0.52);
  }
  const brassMesh = new THREE.InstancedMesh(cube, brass, brassBars.length);
  brassMesh.name = 'Hopper brass';
  brassBars.forEach((placed, i) => brassMesh.setMatrixAt(i, placed.matrix));
  // The stops' widths change after the bounds would be measured; the batch is one draw anyway.
  brassMesh.frustumCulled = false;
  root.add(brassMesh);

  const pockets = stops.map(() => {
    const holder = new THREE.Group();
    const label = document.createElement('span');
    label.className = 'hopper-countdown';
    const tag = new CSS2DObject(label);
    tag.position.set(0, 0.18, 0.04);
    holder.add(tag);
    root.add(holder);
    holder.visible = false;
    return {
      holder,
      tag,
      label,
      finish: -1,
      disc: null as THREE.Object3D | null,
      start: new THREE.Vector3(),
      target: new THREE.Vector3(),
      elapsed: 0,
      motion: 'held' as 'held' | 'feed' | 'return',
    };
  });
  const mouth = new THREE.Vector3();
  const picker = new THREE.Raycaster();
  const trayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -coinZ);
  const hit = new THREE.Vector3();

  return {
    root,
    setLightGlass(light: boolean) {
      backPane.visible = !light;
      tint.visible = light;
    },
    coolingSlotAt(event: MouseEvent, camera: THREE.Camera, canvas: HTMLElement): number | null {
      if (!root.visible) return null;
      const rect = canvas.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        (2 * (event.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (event.clientY - rect.top)) / rect.height,
      );
      picker.setFromCamera(pointer, camera);
      if (!picker.ray.intersectPlane(trayPlane, hit)) return null;
      const slot = pockets.findIndex(
        ({ holder, tag }) =>
          holder.visible &&
          tag.visible &&
          Math.abs(hit.x - holder.position.x) < pitch / 2 &&
          hit.y > holder.position.y - 0.18 &&
          hit.y < holder.position.y + 0.31,
      );
      return slot < 0 ? null : slot;
    },
    mouthAt(event: MouseEvent, camera: THREE.Camera, canvas: HTMLElement): number | null {
      if (!root.visible) return null;
      const rect = canvas.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        (2 * (event.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (event.clientY - rect.top)) / rect.height,
      );
      picker.setFromCamera(pointer, camera);
      if (!picker.ray.intersectPlane(trayPlane, hit)) return null;
      if (hit.y < base - 0.24 || hit.y > base + 0.24) return null;
      const halfSpan = width / (cabinet.chutes * 2);
      const chute = mouthXs.findIndex((x) => Math.abs(hit.x - x) <= halfSpan);
      return chute < 0 ? null : chute;
    },
    isReturning(slot: number) {
      return root.visible && pockets[slot]?.motion === 'return';
    },
    clear() {
      for (const p of pockets) {
        p.motion = 'held';
        p.holder.visible = false;
        p.tag.visible = false;
      }
    },
    feed(slot: number, target: THREE.Vector3, reduced: boolean): number {
      const p = pockets[slot];
      if (!p || !p.holder.visible || !root.visible || reduced) return 0;
      p.motion = 'feed';
      p.elapsed = 0;
      p.start.copy(p.holder.position);
      p.target.copy(target);
      p.tag.visible = false;
      return FEED_SECONDS;
    },
    receive(slot: number, at: THREE.Vector3) {
      const p = pockets[slot];
      if (!p || !root.visible) return;
      p.motion = 'return';
      p.elapsed = 0;
      p.start.copy(at);
      p.holder.position.copy(at);
      p.holder.visible = true;
    },
    update(
      state: MintState,
      lastSlot: number,
      airborne: ReadonlyMap<number, unknown>,
      dt: number,
      now: number,
      reduced: boolean,
    ) {
      if (!root.visible) return;
      mouths.forEach((label, i) => {
        const selected = i === state.chute;
        label.classList.toggle('is-selected', selected);
        label.setAttribute('aria-pressed', String(selected));
      });
      const targetGlowX = mouthXs[state.chute] ?? 0;
      activeGlow.position.x = reduced
        ? targetGlowX
        : THREE.MathUtils.lerp(activeGlow.position.x, targetGlowX, 1 - Math.exp(-dt * 18));
      const ready = hopperLine(
        state.rack.length,
        lastSlot,
        state.queuedSlot,
        (i) => state.rack[i] != null && !airborne.has(i) && (state.readyAt[i] ?? 0) <= now,
      );
      for (const [i, p] of pockets.entries()) {
        const tier = state.rack[i];
        const holding = tier != null && !airborne.has(i) && (state.readyAt[i] ?? 0) > now;
        const stop = stops[i]!;
        const stopWidth = holding ? 0.3 : 0.05;
        if (stop.scale.x !== stopWidth) {
          stop.scale.x = stopWidth;
          stop.updateMatrix();
          brassMesh.setMatrixAt(stopBase + i, stop.matrix);
          brassMesh.instanceMatrix.needsUpdate = true;
        }
        if (p.motion === 'feed') {
          p.elapsed += dt;
          const t = reduced ? 1 : Math.min(1, p.elapsed / FEED_SECONDS);
          p.disc?.scale.setScalar(THREE.MathUtils.lerp(rackScale, 1, t * t));
          // Move to the mouth before falling through it. The launch point is latched per chip.
          mouth.set(p.target.x, feedY, coinZ);
          if (t < 0.35) p.holder.position.lerpVectors(p.start, mouth, t / 0.35);
          else {
            const down = (t - 0.35) / 0.65;
            p.holder.position.lerpVectors(mouth, p.target, down * down);
            p.holder.position.z = THREE.MathUtils.lerp(coinZ, p.target.z, down ** 6);
          }
          if (t < 1) continue;
          p.motion = 'held';
          p.holder.visible = false;
        }
        if (tier == null || airborne.has(i)) {
          p.holder.visible = false;
          p.tag.visible = false;
          continue;
        }
        const finish = mintFinish(tier, state.skin);
        if (finish !== p.finish) {
          if (p.disc) p.holder.remove(p.disc);
          p.finish = finish;
          p.disc = makeDisc(finish);
          p.holder.add(p.disc);
        }
        const rank = ready.indexOf(i);
        const feedIndex = (state.chute * 2 + rank) % MINT.maxSlots;
        const x = holding ? wellX(i) : wellX(feedIndex);
        p.target.set(x, holding ? waitingY : feedY, coinZ);
        if (p.motion === 'return' && !reduced) {
          p.elapsed += dt;
          const t = Math.min(1, p.elapsed / RETURN_SECONDS);
          p.disc?.scale.setScalar(THREE.MathUtils.lerp(1, rackScale, t));
          const side = p.start.x < 0 ? left - 0.08 : left + width + 0.08;
          if (t < 0.18)
            p.holder.position.set(
              THREE.MathUtils.lerp(p.start.x, side, t / 0.18),
              p.start.y,
              coinZ,
            );
          else if (t < 0.72)
            p.holder.position.set(
              side,
              THREE.MathUtils.lerp(p.start.y, p.target.y, (t - 0.18) / 0.54),
              coinZ,
            );
          else
            p.holder.position.set(
              THREE.MathUtils.lerp(side, x, (t - 0.72) / 0.28),
              p.target.y,
              coinZ,
            );
          if (t === 1) p.motion = 'held';
        } else {
          p.motion = 'held';
          p.disc?.scale.setScalar(rackScale);
          if (!p.holder.visible || reduced) p.holder.position.copy(p.target);
          else p.holder.position.lerp(p.target, 1 - Math.exp(-dt * 18));
        }
        p.holder.visible = true;
        p.tag.visible = holding && p.motion === 'held';
        if (holding) {
          p.label.classList.toggle('is-queued', state.queuedSlot === i);
          const text = Math.ceil((state.readyAt[i]! - now) / 1000) + 's';
          if (p.label.textContent !== text) p.label.textContent = text;
        }
      }
    },
  };
}
