import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  GALLERY_SLOTS,
  galleryCapacity,
  STAMPS,
  type CardStamps,
  isSavant,
  itemRarity,
  RELICS,
  type Cabinet,
  type RelicDef,
  type RelicId,
} from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import {
  brassMaterial,
  catcherReflectionMaterial,
  gunmetalMaterial,
  obsidianMaterial,
  steelMaterial,
} from './materials.ts';
import { relicShopFace } from '../ui/workshop.ts';
import { relicLabel } from '../ui/relicLabel.ts';
import { createMiroWeb } from './fx/miroWeb.ts';

export interface GalleryVitrine {
  readonly root: THREE.Group;
  /** Fit the owned cards to the six standard frames, or seven with Negative. */
  setRelics(relics: readonly RelicId[], stamps?: CardStamps): void;
  /** Hit-test the visible gallery frames at the current board zoom. */
  relicAt(event: MouseEvent): RelicId | null;
  /** Light up only the border of the matching frame when a Relic or Avante fires during a drop. */
  pulse(relic: RelicId): void;
  linkMiroPeg(id: number, position: THREE.Vector3, reduced: boolean): void;
  fireMiroPeg(id: number, reduced: boolean): void;
  clearMiroWeb(): void;
  update(dt: number): void;
}

interface FrameSlot {
  readonly housing: THREE.Group;
  readonly button: HTMLButtonElement;
  readonly tag: CSS2DObject;
  relic: RelicId | null;
  flash: number;
}

/** Use the rendered Shoppe font. Keep words intact and allow up to two lines at cabinet scale. */
function fitGalleryName(button: Element): void {
  const plate = button.querySelector<HTMLElement>('.card-name');
  const name = plate?.firstChild;
  if (!plate || !name || !plate.offsetWidth) return;
  const range = document.createRange();
  range.selectNodeContents(name);
  const fits = () => {
    const lines = Array.from(range.getClientRects());
    const style = getComputedStyle(plate);
    const width =
      plate.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return lines.length <= 2 && lines.every((line) => line.width <= width);
  };
  plate.style.removeProperty('--name-fit');
  if (fits()) return;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 7; i++) {
    const scale = (low + high) / 2;
    plate.style.setProperty('--name-fit', String(scale));
    if (fits()) low = scale;
    else high = scale;
  }
  plate.style.setProperty('--name-fit', String(low));
}

/**
 * Top-of-board 6-Frame Gallery Vitrine for Plönk Run.
 * Reuses the Mint hopper's exact smoked-glass showcase footprint perched above the Galton board,
 * replacing the coin rail and 1–6 dropper arms with 6 recessed gilt-and-travertine picture frames
 * that display active Relics and Savant artwork.
 */
export function createGalleryVitrine(
  cabinet: Cabinet,
  frame: CabinetFrame,
  onInspect: (relic: RelicId) => void,
): GalleryVitrine {
  const root = new THREE.Group();
  root.name = 'Gallery vitrine';
  root.visible = false;
  const web = createMiroWeb(frame.len(cabinet.pegRadius));
  root.add(web.root);

  const left = frame.toWorld(cabinet.railLeft, frame.top).x;
  const width = frame.len(cabinet.railRight - cabinet.railLeft);
  const base = frame.worldHeight / 2 + 0.16;
  const pitch = width / GALLERY_SLOTS;

  const steel = gunmetalMaterial();
  const obsidian = obsidianMaterial();
  const brass = brassMaterial();

  const glassBack = new THREE.MeshPhysicalMaterial({
    color: 0xeef5ff,
    metalness: 0.04,
    roughness: 0.1,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const reflection = catcherReflectionMaterial();
  const paneGeometry = new THREE.PlaneGeometry(pitch - 0.022, 0.92);
  const glassRim = new THREE.MeshPhysicalMaterial({
    color: 0xd7ecff,
    metalness: 0.1,
    roughness: 0.14,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });

  const cube = new THREE.BoxGeometry();
  const bar = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    material: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(cube, material);
    mesh.scale.set(w, h, depth);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };

  // Rolled rails capture the glass at each end, with a polished lip facing the lights.
  const railGeometry = new RoundedBoxGeometry(width + 0.19, 0.062, 0.16, 3, 0.026);
  const silver = steelMaterial();
  for (const offset of [0, 0.98]) {
    const rail = new THREE.Mesh(railGeometry, silver);
    rail.position.set(0, base + offset, 0.25);
    root.add(rail);
    bar(0, base + offset, 0.332, width + 0.1, 0.016, 0.008, brass);
  }
  bar(0, base + 0.04, 0.22, width + 0.08, 0.012, 0.08, glassRim);

  const capGeometry = new RoundedBoxGeometry(0.1, 1.04, 0.24, 3, 0.035);
  const screwGeometry = new THREE.CylinderGeometry(0.032, 0.032, 0.015, 16);
  screwGeometry.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.055);
    const cap = new THREE.Mesh(capGeometry, steel);
    cap.position.set(x, base + 0.49, 0.22);
    root.add(cap);
    bar(side * (width / 2 + 0.014), base + 0.49, 0.34, 0.014, 0.92, 0.025, brass);
    for (const offset of [0.07, 0.91]) {
      const screw = new THREE.Mesh(screwGeometry, brass);
      screw.position.set(x, base + offset, 0.348);
      root.add(screw);
      bar(x, base + offset, 0.357, 0.042, 0.008, 0.003, obsidian).rotation.z = side * 0.55;
    }
  }

  // 6 individual Avante card frames aligned directly above the 6 board columns.
  const slots: FrameSlot[] = [];
  const sizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) fitGalleryName(entry.target);
  });
  const fitNames = () => slots.forEach((slot) => fitGalleryName(slot.button));
  document.fonts.addEventListener('loadingdone', fitNames);

  for (let i = 0; i < GALLERY_SLOTS + 1; i++) {
    const housing = new THREE.Group();
    root.add(housing);
    const x = left + (i + 0.5) * pitch;
    const y = base + 0.49;
    const pane = new THREE.Mesh(paneGeometry, glassBack);
    pane.position.set(0, y, 0.17);
    pane.renderOrder = 10;
    const glint = new THREE.Mesh(paneGeometry, reflection);
    glint.position.set(0, y, 0.3);
    glint.renderOrder = 13;
    housing.add(pane, glint);

    // Subtle thin dark-glass divider mullions between the 6 Avante slots.
    if (i > 0) {
      housing.add(bar(-pitch / 2, y, 0.2, 0.012, 0.88, 0.04, obsidian));
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vitrine-frame is-empty';
    btn.style.setProperty('--slot-idx', String(i));
    btn.setAttribute('aria-label', `Avante frame ${i + 1}: empty`);
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());

    const slot: FrameSlot = {
      housing,
      button: btn,
      tag: new CSS2DObject(btn),
      relic: null,
      flash: 0,
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (slot.relic) onInspect(slot.relic);
    });
    slot.tag.position.set(x, y, 0.32);
    root.add(slot.tag);
    slots.push(slot);
    sizeObserver.observe(btn);
  }

  let lastKey: string | null = null;

  return {
    root,
    linkMiroPeg(id, position, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantMiro');
      web.link(id, position, card?.tag.position, reduced);
    },
    fireMiroPeg: web.fire,
    clearMiroWeb: web.clear,
    setRelics(relics, stamps = {}) {
      const capacity = galleryCapacity(stamps);
      const visible = relics.slice(0, capacity);
      const key = capacity + '|' + visible.map((id) => id + ':' + (stamps[id] ?? '')).join(',');
      if (key === lastKey) return;
      lastKey = key;

      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]!;
        const active = i < capacity;
        slot.housing.visible = slot.tag.visible = active;
        slot.button.hidden = !active;
        slot.tag.position.x = slot.housing.position.x = left + ((i + 0.5) * width) / capacity;
        slot.housing.scale.x = GALLERY_SLOTS / capacity;
        slot.button.style.width = `calc(var(--board-px, 360) * ${(0.138 * GALLERY_SLOTS) / capacity}px)`;
        const id = visible[i] ?? null;
        slot.relic = id;
        slot.button.disabled = !id;
        slot.button.replaceChildren();

        if (!id) {
          slot.button.className = 'vitrine-frame is-empty';
          slot.button.setAttribute('aria-label', `Avante frame ${i + 1}: empty`);
          continue;
        }

        const def = RELICS[id] as RelicDef;
        const avante = isSavant(id);
        const rarity = itemRarity('relic', id);
        const label = relicLabel(def);
        slot.button.className = `${avante ? 'vitrine-frame is-savant' : 'vitrine-frame is-relic'} rarity-${rarity}`;
        slot.button.setAttribute(
          'aria-label',
          `${label}: ${def.name}${stamps[id] ? ' · ' + STAMPS[stamps[id]!].name : ''} — ${def.summary}`,
        );
        slot.button.append(relicShopFace(id, stamps[id]));
      }
      requestAnimationFrame(fitNames);
    },
    relicAt(event) {
      if (!root.visible) return null;
      const { clientX, clientY } = event;
      for (const slot of slots) {
        if (!slot.relic) continue;
        const r = slot.button.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          return slot.relic;
        }
      }
      return null;
    },
    pulse(relic) {
      const slot = slots.find((s) => s.relic === relic);
      if (!slot) return;
      slot.flash = 1;
      slot.button.classList.add('is-firing');
    },
    update(dt) {
      web.update(dt);
      for (const slot of slots) {
        if (slot.flash <= 0) continue;
        slot.flash = Math.max(0, slot.flash - dt * 1.9);
        if (slot.flash === 0) slot.button.classList.remove('is-firing');
      }
    },
  };
}
