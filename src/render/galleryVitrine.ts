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
import { createSavantFx } from './fx/savantFx.ts';

export interface GalleryVitrine {
  setCovered(indices: readonly number[]): void;
  readout(id: RelicId, text: string): void;
  readonly root: THREE.Group;
  /** Fit the owned cards to the six standard frames, or seven with Non-Euclidean. */
  setRelics(relics: readonly RelicId[], stamps?: CardStamps): void;
  /** Hit-test the visible gallery frames at the current board zoom. */
  relicAt(event: MouseEvent): RelicId | null;
  /**
   * Light up the frame of a card that answered during a drop. `read` is the way the gallery was
   * read (1 left to right for blue, −1 right to left for red): frames that answer the same event
   * light one after another in that direction, in that face's colour.
   */
  pulse(relic: RelicId, read?: 1 | -1): void;
  /** Allow rearranging (between drops and in the workshop), or lock the vitrine for a drop. */
  setArrangeable(on: boolean): void;
  /** Lift a card: the next frame tapped trades places with it. */
  lift(relic: RelicId): void;
  /** Put down a lifted or grabbed card where it is. True if one was up. */
  cancelArrange(): boolean;
  linkMiroPeg(id: number, position: THREE.Vector3, reduced: boolean): void;
  fireMiroPeg(id: number, reduced: boolean): void;
  showChiricoMirror(from: THREE.Vector3, to: THREE.Vector3, reduced: boolean): void;
  showEuclidProof(points: readonly THREE.Vector3[], colour: number, reduced: boolean): void;
  showDaliSplash(centre: THREE.Vector3, targets: readonly THREE.Vector3[], reduced: boolean): void;
  showEscherWarp(from: THREE.Vector3, to: THREE.Vector3, reduced: boolean): void;
  showMagritteTwin(at: THREE.Vector3, reduced: boolean): void;
  showMobiusLoop(centre: THREE.Vector3, span: number, reduced: boolean): void;
  showGaltonFork(at: THREE.Vector3, reduced: boolean): void;
  showGaltonBell(bins: readonly THREE.Vector3[], reduced: boolean): void;
  clearMiroWeb(): void;
  update(dt: number): void;
}

interface FrameSlot {
  readonly housing: THREE.Group;
  readonly button: HTMLButtonElement;
  readonly tag: CSS2DObject;
  relic: RelicId | null;
  flash: number;
  /** Seconds until a queued pulse lights this frame (the reading sweep). */
  wait: number;
  /** The colour the queued pulse lights in. */
  waitRead: 1 | -1 | 0;
}

/** Rearranging the gallery: the app turns moves into `reorderGallery` commands. */
export interface VitrineArrange {
  /**
   * The element that takes taps over the cabinet (the board). While the board is live it sits
   * above the frames, so the vitrine hit-tests presses on it.
   */
  readonly surface: HTMLElement;
  /** Move the card in frame `from` to frame `to`. False if the move was refused. */
  move(from: number, to: number): boolean;
  /** Tell the player (and a screen reader) what just happened. */
  announce(text: string): void;
}

/** Pixels a pointer must travel before a press on a card becomes a drag. */
const DRAG_START_PX = 7;
/** Milliseconds a still press takes to lift a card for tap-to-swap. */
const LIFT_PRESS_MS = 450;
/** Seconds between frames lighting in one reading sweep. */
const SWEEP_STEP = 0.085;

/** Keep a card recognisable in six or seven frames. Full names remain in the inspector,
 * accessible label and scoring line. A tiny frame can show just its artwork. */
const shortNames: Partial<Record<RelicId, string>> = {
  twistedRibbon: 'Ribbon',
  twinHopper: 'Twin',
  brassResonance: 'Brass',
  polarityPolish: 'Polish',
  pocketMagnet: 'Magnet',
  extraToken: 'Token',
  steadyHand: 'Steady',
  gildedNotch: 'Gilded',
  groundingStrap: 'Strap',
  lookingGlass: 'Glass',
  fullHouse: 'House',
  antipodeLauncher: 'Launch',
  pendulumDrop: 'Swing',
  solarInversion: 'Solar',
  euclidsChord: 'Chord',
  kleinLoop: 'Klein',
  apertureShift: 'Shift',
  goldNotchMitosis: 'Mitosis',
  prismCascade: 'Prism',
  ghostReel: 'Reel',
  kingmaker: 'Kingmaker',
  billiardResonance: 'Billiard',
  violetFusion: 'Violet',
  chorusEffect: 'Chorus',
  sympatheticBins: 'Bins',
  frontispiece: 'Front',
  dittoMark: 'Ditto',
  colophon: 'End',
  savantMagritte: 'Magritte',
  savantDali: 'Dalí',
  savantEscher: 'Escher',
  savantChirico: 'Chirico',
  savantMiro: 'Miró',
  savantMobius: 'Möbius',
  savantGalton: 'Galton',
  rowLedger: 'Row',
  columnLedger: 'Column',
  kickStart: 'Kick',
  moonDust: 'Moon',
  ironHeart: 'Iron',
  springRim: 'Spring',
  velvetRim: 'Velvet',
  sidecar: 'Sidecar',
  railJet: 'Jet',
  redshift: 'Redshift',
  skippingStone: 'Skip',
  wishbone: 'Wish',
  heavyCoin: 'Heavy',
  lodestone: 'Lode',
  returnTrip: 'Return',
  tallyStick: 'Tally',
};

function fitGalleryName(button: Element): void {
  const plate = button.querySelector<HTMLElement>('.card-name');
  const name = plate?.firstChild;
  if (!plate || !name || !button.clientWidth) return;
  const id = button.getAttribute('data-relic') as RelicId;
  const full = RELICS[id].name;
  const range = document.createRange();
  plate.hidden = false;
  name.textContent = full;
  const style = getComputedStyle(plate);
  const width = plate.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const fits = () => {
    range.selectNodeContents(name);
    const lines = Array.from(range.getClientRects());
    return (
      lines.length > 0 &&
      lines.length <= 2 &&
      lines.every((line) => line.width <= width + 0.5) &&
      lines.length * parseFloat(style.lineHeight) <= button.clientHeight * 0.44
    );
  };
  if (fits()) return;
  const short = shortNames[id];
  if (short) name.textContent = short;
  plate.hidden = !short || !fits();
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
  arrange?: VitrineArrange,
): GalleryVitrine {
  const root = new THREE.Group();
  root.name = 'Gallery vitrine';
  root.visible = false;
  const web = createMiroWeb(frame.len(cabinet.pegRadius));
  const savantFx = createSavantFx(frame.len(cabinet.pegRadius));
  root.add(web.root, savantFx.root);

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

  // End-cap chevrons, inlaid on the brass brackets: blue reads from the left (→), red from the
  // right (←). They brighten while a card is being moved, to recall both directions.
  const chevrons: HTMLElement[] = [];
  for (const side of [-1, 1] as const) {
    const mark = document.createElement('span');
    const blue = side < 0;
    mark.className = `vitrine-chevron ${blue ? 'is-blue' : 'is-red'}`;
    mark.setAttribute('aria-hidden', 'true');
    mark.title = blue
      ? 'Blue PLONKS read the gallery left to right'
      : 'Red PLONKS read it right to left';
    mark.innerHTML =
      '<svg viewBox="0 0 12 12"><path d="' +
      (blue ? 'M3.5 2 L8.5 6 L3.5 10' : 'M8.5 2 L3.5 6 L8.5 10') +
      '"/></svg>';
    const tag = new CSS2DObject(mark);
    tag.position.set(side * (width / 2 + 0.055), base + 0.49, 0.36);
    root.add(tag);
    chevrons.push(mark);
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
      wait: 0,
      waitRead: 0,
    };
    const index = i;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (takeClick(index)) return;
      if (slot.relic) onInspect(slot.relic);
    });
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      suppressClick = false;
      pressStart(index, e, btn);
    });
    btn.addEventListener('pointermove', (e) => pressMove(e));
    btn.addEventListener('pointerup', (e) => pressEnd(e, false));
    btn.addEventListener('pointercancel', (e) => pressEnd(e, true));
    btn.addEventListener('keydown', (e) => keyDown(index, e));
    // A long press lifts the card; keep the phone's own long-press menu out of the way.
    btn.addEventListener('contextmenu', (e) => {
      if (arrangeable) e.preventDefault();
    });
    slot.tag.position.set(x, y, 0.32);
    root.add(slot.tag);
    slots.push(slot);
    sizeObserver.observe(btn);
  }

  let lastKey: string | null = null;

  // Rearranging -------------------------------------------------------------------------------
  let arrangeable = false;
  /** Cards hung, left to right (the gallery is compact: frames 0 … count − 1). */
  let count = 0;
  /** A card lifted for tap-to-swap. */
  let lifted: number | null = null;
  /** A card picked up with the keyboard: where it started and where it is now. */
  let grabbed: { from: number; at: number } | null = null;
  /** A press on a card that may become a drag or a long-press lift. */
  let press: {
    readonly slot: number;
    readonly pointer: number;
    readonly x: number;
    readonly pitch: number;
    dragging: boolean;
    target: number;
    timer: number;
  } | null = null;
  let suppressClick = false;

  const nameAt = (slot: number): string => {
    const id = slots[slot]?.relic;
    return id ? RELICS[id].name : 'Empty frame';
  };
  const showArranging = (): void => {
    const on = arrangeable && (lifted !== null || grabbed !== null || !!press?.dragging);
    for (const mark of chevrons) mark.classList.toggle('is-lit', on);
    slots.forEach((slot, i) => {
      slot.button.classList.toggle('is-lifted', lifted === i || grabbed?.at === i);
      slot.button.classList.toggle(
        'is-drop-target',
        lifted !== null && lifted !== i && !!slot.relic,
      );
    });
  };
  const shiftCards = (from: number | null, to: number, dx: number, pitch: number): void => {
    slots.forEach((slot, i) => {
      let shift = 0;
      if (from !== null && i === from) shift = dx;
      else if (from !== null && from < to && i > from && i <= to) shift = -pitch;
      else if (from !== null && from > to && i < from && i >= to) shift = pitch;
      if (shift) slot.button.style.setProperty('--shift', `${shift}px`);
      else slot.button.style.removeProperty('--shift');
      slot.button.classList.toggle('is-dragging', from !== null && i === from);
    });
  };
  const focusFrame = (slot: number): void => slots[slot]?.button.focus({ preventScroll: true });
  const move = (from: number, to: number): boolean =>
    from !== to && to >= 0 && to < count && !!arrange?.move(from, to);
  /** Trade two frames' cards: two moves, both free. */
  const swap = (a: number, b: number): boolean => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    return move(lo, hi) && (hi - lo === 1 || move(hi - 1, lo));
  };
  const tapToSwap = (target: number): void => {
    const from = lifted!;
    lifted = null;
    if (target !== from) {
      const a = nameAt(from);
      const b = nameAt(target);
      if (swap(from, target)) arrange?.announce(`${a} and ${b} traded frames.`);
    }
    showArranging();
  };
  /**
   * A click on frame `slot` (null: elsewhere) that rearranging uses up: the click that ends a
   * drag or a long press, a tap that trades places with a lifted card, or a tap away that puts
   * the lifted card down (so it cannot also launch a drop).
   */
  const takeClick = (slot: number | null): boolean => {
    if (suppressClick) {
      suppressClick = false;
      return true;
    }
    if (lifted === null) return false;
    if (slot !== null && slots[slot]?.relic) tapToSwap(slot);
    else cancelArrange();
    return true;
  };
  /** The occupied frame under a point, by the buttons' boxes at the current zoom. */
  const frameAt = (x: number, y: number): number | null => {
    if (!root.visible) return null;
    for (let i = 0; i < count; i++) {
      const r = slots[i]!.button.getBoundingClientRect();
      if (r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return i;
    }
    return null;
  };
  let captor: Element | null = null;
  const pressStart = (slot: number, e: PointerEvent, from: Element): boolean => {
    if (!arrangeable || !slots[slot]!.relic || e.button !== 0 || count < 2) return false;
    captor = from;
    const a = slots[0]!.button.getBoundingClientRect();
    const b = slots[1]!.button.getBoundingClientRect();
    press = {
      slot,
      pointer: e.pointerId,
      x: e.clientX,
      pitch: Math.max(1, b.left - a.left),
      dragging: false,
      target: slot,
      timer: window.setTimeout(() => {
        if (!press || press.dragging) return;
        // A still, long press lifts the card: tap another frame to trade places, or keep
        // holding and slide it along the rail.
        lifted = press.slot;
        suppressClick = true;
        arrange?.announce(`${nameAt(lifted)} lifted. Tap another card to trade places.`);
        showArranging();
      }, LIFT_PRESS_MS),
    };
    return true;
  };
  const pressMove = (e: PointerEvent): void => {
    if (!press || e.pointerId !== press.pointer) return;
    const dx = e.clientX - press.x;
    if (!press.dragging) {
      if (Math.abs(dx) < DRAG_START_PX) return;
      press.dragging = true;
      window.clearTimeout(press.timer);
      lifted = null;
      captor?.setPointerCapture(e.pointerId);
    }
    press.target = Math.max(0, Math.min(count - 1, Math.round(press.slot + dx / press.pitch)));
    shiftCards(press.slot, press.target, dx, press.pitch);
    showArranging();
  };
  const pressEnd = (e: PointerEvent, cancelled: boolean): void => {
    if (!press || e.pointerId !== press.pointer) return;
    const { slot, target, dragging, timer } = press;
    window.clearTimeout(timer);
    press = null;
    if (!dragging) return;
    suppressClick = true;
    shiftCards(null, 0, 0, 0);
    if (!cancelled && target !== slot) {
      const name = nameAt(slot);
      if (move(slot, target)) arrange?.announce(`${name} moved to frame ${target + 1}.`);
    }
    showArranging();
  };
  const keyDown = (slot: number, e: KeyboardEvent): void => {
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusFrame(e.key === 'Home' ? 0 : Math.max(0, count - 1));
      return;
    }
    if (side && (grabbed || (e.shiftKey && arrangeable))) {
      // Carry the card one frame: a grabbed card, or the focused one with Shift.
      e.preventDefault();
      const at = grabbed ? grabbed.at : slot;
      const name = nameAt(at);
      if (move(at, at + side)) {
        if (grabbed) grabbed.at = at + side;
        focusFrame(at + side);
        arrange?.announce(`${name}, frame ${at + side + 1} of ${count}.`);
      }
      showArranging();
      return;
    }
    if (side) {
      e.preventDefault();
      focusFrame(Math.max(0, Math.min(count - 1, slot + side)));
      return;
    }
    if (e.key === 'Enter' && arrangeable && slots[slot]!.relic && count > 1) {
      // Enter picks a card up and sets it down; Space still opens it.
      e.preventDefault();
      if (grabbed) {
        arrange?.announce(`${nameAt(grabbed.at)} set down in frame ${grabbed.at + 1}.`);
        grabbed = null;
      } else {
        grabbed = { from: slot, at: slot };
        arrange?.announce(
          `${nameAt(slot)} picked up. Left and right arrows move it, Enter sets it down, Escape puts it back.`,
        );
      }
      showArranging();
      return;
    }
    if (e.key === 'Escape' && (grabbed || lifted !== null)) {
      e.preventDefault();
      e.stopPropagation();
      if (grabbed && grabbed.at !== grabbed.from) {
        const name = nameAt(grabbed.at);
        if (move(grabbed.at, grabbed.from)) {
          focusFrame(grabbed.from);
          arrange?.announce(`${name} back in frame ${grabbed.from + 1}.`);
        }
      }
      grabbed = null;
      lifted = null;
      showArranging();
    }
  };
  const cancelArrange = (): boolean => {
    const up = lifted !== null || grabbed !== null || press !== null;
    if (press) {
      window.clearTimeout(press.timer);
      press = null;
      shiftCards(null, 0, 0, 0);
    }
    lifted = null;
    grabbed = null;
    showArranging();
    return up;
  };
  // While the board is live it covers the frames: press, drag and tap through it. Capture, so a
  // press on a card comes before the board's own pan and launch.
  const surface = arrange?.surface;
  if (surface) {
    surface.addEventListener(
      'pointerdown',
      (e) => {
        // A click that never came (some browsers skip it after a long press) uses nothing up.
        suppressClick = false;
        const slot = frameAt(e.clientX, e.clientY);
        if (slot !== null && pressStart(slot, e, surface)) e.stopImmediatePropagation();
      },
      true,
    );
    surface.addEventListener(
      'pointermove',
      (e) => {
        if (!press || press.pointer !== e.pointerId) return;
        pressMove(e);
        if (press?.dragging) e.stopImmediatePropagation();
      },
      true,
    );
    surface.addEventListener('pointerup', (e) => pressEnd(e, false), true);
    surface.addEventListener('pointercancel', (e) => pressEnd(e, true), true);
    surface.addEventListener(
      'click',
      (e) => {
        if (takeClick(frameAt(e.clientX, e.clientY))) e.stopImmediatePropagation();
      },
      true,
    );
    surface.addEventListener(
      'contextmenu',
      (e) => {
        if (arrangeable && frameAt(e.clientX, e.clientY) !== null) e.preventDefault();
      },
      true,
    );
  }
  // A tap on the HUD, away from the board, puts a lifted card down.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (lifted === null) return;
      const target = e.target as Element | null;
      if (target?.closest?.('.vitrine-frame') || (surface && target && surface.contains(target)))
        return;
      cancelArrange();
    },
    true,
  );
  let sweepAt = -1;
  let sweepCount = 0;

  const light = (slot: FrameSlot): void => {
    slot.flash = 1;
    slot.button.classList.remove('is-read-blue', 'is-read-red');
    slot.button.classList.add(
      'is-firing',
      ...(slot.waitRead === 1 ? ['is-read-blue'] : slot.waitRead === -1 ? ['is-read-red'] : []),
    );
  };

  return {
    root,
    linkMiroPeg(id, position, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantMiro');
      web.link(id, position, card?.tag.position, reduced);
    },
    fireMiroPeg: web.fire,
    showChiricoMirror(from, to, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantChirico');
      savantFx.chiricoMirror(from, to, card?.tag.position, reduced);
    },
    showEuclidProof(points, colour, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantEuclid');
      savantFx.euclidProof(points, colour, card?.tag.position, reduced);
    },
    showDaliSplash(centre, targets, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantDali');
      savantFx.daliSplash(centre, targets, card?.tag.position, reduced);
    },
    showEscherWarp(from, to, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantEscher');
      savantFx.escherWarp(from, to, card?.tag.position, reduced);
    },
    showMagritteTwin(at, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantMagritte');
      savantFx.magritteTwin(at, card?.tag.position, reduced);
    },
    showMobiusLoop(centre, span, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantMobius');
      savantFx.mobiusLoop(centre, span, card?.tag.position, reduced);
    },
    showGaltonFork(at, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantGalton');
      savantFx.galtonFork(at, card?.tag.position, reduced);
    },
    showGaltonBell(bins, reduced) {
      const card = slots.find((slot) => slot.relic === 'savantGalton');
      savantFx.galtonBell(bins, card?.tag.position, reduced);
    },
    clearMiroWeb() {
      web.clear();
      savantFx.clear();
    },
    setRelics(relics, stamps = {}) {
      const capacity = galleryCapacity(stamps);
      const visible = relics.slice(0, capacity);
      const key = capacity + '|' + visible.map((id) => id + ':' + (stamps[id] ?? '')).join(',');
      if (key === lastKey) return;
      lastKey = key;
      count = visible.length;
      if (lifted !== null && lifted >= count) lifted = null;
      if (grabbed && grabbed.at >= count) grabbed = null;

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
        delete slot.button.dataset.progress;
        if (id) slot.button.dataset.relic = id;
        else delete slot.button.dataset.relic;
        slot.button.disabled = !id;
        slot.button.replaceChildren();
        slot.button.style.removeProperty('--shift');

        if (!id) {
          slot.button.className = 'vitrine-frame is-empty';
          slot.button.setAttribute('aria-label', `Avante frame ${i + 1}: empty`);
          continue;
        }

        const def = RELICS[id] as RelicDef;
        const avante = isSavant(id);
        const rarity = itemRarity('relic', id);
        const label = relicLabel(def);
        slot.button.className = `${avante ? 'vitrine-frame gallery-plate is-savant' : 'vitrine-frame gallery-plate is-relic'} rarity-${rarity}`;
        slot.button.setAttribute(
          'aria-label',
          `Frame ${i + 1} of ${visible.length}. ${label}: ${def.name}${stamps[id] ? ' · ' + STAMPS[stamps[id]!].name : ''} — ${def.summary}`,
        );
        slot.button.append(relicShopFace(id, stamps[id]));
      }
      requestAnimationFrame(fitNames);
      showArranging();
    },
    readout(id, text) {
      const button = slots.find((s) => s.relic === id)?.button;
      if (!button || (button.dataset.progress ?? '') === text) return;
      if (text) button.dataset.progress = text;
      else delete button.dataset.progress;
    },
    setCovered(indices) {
      slots.forEach((slot, i) => slot.button.toggleAttribute('data-covered', indices.includes(i)));
    },
    setArrangeable(on) {
      if (on === arrangeable) return;
      arrangeable = on;
      if (!on) cancelArrange();
      for (const slot of slots) {
        slot.button.classList.toggle('is-arrangeable', on);
        if (on && slot.relic)
          slot.button.setAttribute('aria-keyshortcuts', 'Enter Shift+ArrowLeft Shift+ArrowRight');
        else slot.button.removeAttribute('aria-keyshortcuts');
      }
      showArranging();
    },
    lift(relic) {
      const at = slots.findIndex((slot) => slot.relic === relic);
      if (!arrangeable || at < 0 || count < 2) return;
      grabbed = null;
      lifted = at;
      arrange?.announce(`${nameAt(at)} lifted. Tap another card to trade places.`);
      showArranging();
    },
    cancelArrange,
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
    pulse(relic, read) {
      const slot = slots.find((s) => s.relic === relic);
      if (!slot) return;
      // Cards answering one event arrive together, already in reading order: light them one
      // after another so the sweep runs the way the chip read the gallery.
      const now = performance.now();
      sweepCount = now - sweepAt < 40 ? Math.min(sweepCount + 1, Math.max(0, count - 1)) : 0;
      sweepAt = now;
      slot.wait = sweepCount * SWEEP_STEP;
      slot.waitRead = read ?? 0;
      if (slot.wait === 0) light(slot);
    },
    update(dt) {
      web.update(dt);
      savantFx.update(dt);
      for (const slot of slots) {
        if (slot.wait > 0) {
          slot.wait = Math.max(0, slot.wait - dt);
          if (slot.wait === 0) light(slot);
        }
        if (slot.flash <= 0) continue;
        slot.flash = Math.max(0, slot.flash - dt * 1.9);
        if (slot.flash === 0)
          slot.button.classList.remove('is-firing', 'is-read-blue', 'is-read-red');
      }
    },
  };
}
