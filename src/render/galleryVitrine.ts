import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  GALLERY_SLOTS,
  isSavant,
  RELICS,
  type Cabinet,
  type RelicDef,
  type RelicId,
} from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import { brassMaterial, gunmetalMaterial, obsidianMaterial } from './materials.ts';
import { itemArt } from '../ui/workshopArt.ts';

export interface GalleryVitrine {
  readonly root: THREE.Group;
  /** Sync the 6 museum picture frames inside the smoked-glass vitrine to owned Relics & Avantes. */
  setRelics(relics: readonly RelicId[]): void;
  /** Hit-test a screen pointer event against the 6 vitrine card frames (works at any board zoom). */
  relicAt(event: MouseEvent): RelicId | null;
  /** Light up only the border of the matching frame when a Relic or Avante fires during a drop. */
  pulse(relic: RelicId): void;
  update(dt: number): void;
}

interface FrameSlot {
  readonly button: HTMLButtonElement;
  readonly artWrap: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly tag: CSS2DObject;
  relic: RelicId | null;
  flash: number;
}

/**
 * Top-of-board 6-Frame Gallery Vitrine for Plönk Run.
 * Reuses the Mint hopper's exact smoked-glass showcase footprint perched above the Galton board,
 * replacing the coin rail and 1–6 dropper arms with 6 recessed gilt-and-travertine picture frames
 * that display active Relics and Legendary Savant portraits.
 */
export function createGalleryVitrine(
  cabinet: Cabinet,
  frame: CabinetFrame,
  onInspect: (relic: RelicId) => void,
): GalleryVitrine {
  const root = new THREE.Group();
  root.name = 'Gallery vitrine';
  root.visible = false;

  const left = frame.toWorld(cabinet.railLeft, frame.top).x;
  const width = frame.len(cabinet.railRight - cabinet.railLeft);
  const base = frame.worldHeight / 2 + 0.16;
  const pitch = width / GALLERY_SLOTS;

  const steel = gunmetalMaterial();
  const obsidian = obsidianMaterial();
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
    opacity: 0.32,
    depthWrite: false,
  });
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

  // Sleek smoked optical glass display case (matching the Mint vitrine silhouette, zero wood paneling).
  const backPane = bar(0, base + 0.49, 0.14, width + 0.06, 0.96, 0.06, glassBack);
  backPane.renderOrder = 9;
  bar(0, base + 0.98, 0.22, width + 0.14, 0.036, 0.18, steel);
  bar(0, base + 0.96, 0.32, width + 0.08, 0.014, 0.03, glassRim);
  bar(0, base + 0.02, 0.22, width + 0.08, 0.018, 0.08, glassRim);
  bar(0, base + 0.005, 0.24, width + 0.12, 0.02, 0.14, obsidian);

  // Dark brushed gunmetal side pillars with delicate brass hairline trim.
  for (const side of [-1, 1]) {
    bar(side * (width / 2 + 0.055), base + 0.49, 0.22, 0.085, 1.02, 0.26, steel);
    bar(side * (width / 2 + 0.014), base + 0.49, 0.34, 0.014, 0.92, 0.025, brass);
  }

  // 6 individual Avante card frames aligned directly above the 6 board columns.
  const slots: FrameSlot[] = [];

  for (let i = 0; i < GALLERY_SLOTS; i++) {
    const x = left + (i + 0.5) * pitch;
    const y = base + 0.49;

    // Subtle thin dark-glass divider mullions between the 6 Avante slots.
    if (i > 0) {
      bar(left + i * pitch, y, 0.2, 0.012, 0.88, 0.04, obsidian);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vitrine-frame is-empty';
    btn.setAttribute('aria-label', `Avante frame ${i + 1}: empty`);
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());

    const artWrap = document.createElement('span');
    artWrap.className = 'vitrine-art';
    const nameEl = document.createElement('span');
    nameEl.className = 'vitrine-name';
    btn.append(artWrap, nameEl);

    const slot: FrameSlot = {
      button: btn,
      artWrap,
      nameEl,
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
  }

  let lastKey = '';

  return {
    root,
    setRelics(relics) {
      const visible = relics.slice(0, GALLERY_SLOTS);
      const key = visible.join(',');
      if (key === lastKey) return;
      lastKey = key;

      for (let i = 0; i < GALLERY_SLOTS; i++) {
        const slot = slots[i]!;
        const id = visible[i] ?? null;
        slot.relic = id;
        slot.artWrap.replaceChildren();

        if (!id) {
          slot.button.className = 'vitrine-frame is-empty';
          slot.button.setAttribute('aria-label', `Avante frame ${i + 1}: empty`);
          slot.nameEl.textContent = '';
          continue;
        }

        const def = RELICS[id] as RelicDef;
        const avante = isSavant(id);
        slot.button.className = avante ? 'vitrine-frame is-savant' : 'vitrine-frame is-relic';
        slot.button.setAttribute(
          'aria-label',
          `${avante ? 'Avante' : 'Relic'}: ${def.name} — ${def.summary}`,
        );
        slot.artWrap.append(itemArt(id));
        const shortName = def.name.includes(' ') ? def.name.split(' ').at(-1)! : def.name;
        slot.nameEl.textContent = shortName;
      }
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
      for (const slot of slots) {
        if (slot.flash <= 0) continue;
        slot.flash = Math.max(0, slot.flash - dt * 1.9);
        if (slot.flash === 0) slot.button.classList.remove('is-firing');
      }
    },
  };
}
