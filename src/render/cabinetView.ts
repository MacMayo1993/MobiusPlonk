import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  buildPegs,
  chuteX,
  playWidth,
  type BinRow,
  type BinSpec,
  type Cabinet,
  type PartId,
} from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import { PALETTE, PART_COLORS } from './palette.ts';

export interface CabinetView {
  readonly root: THREE.Group;
  setSelectedChute(index: number): void;
  setIdleDiscVisible(visible: boolean): void;
  setPlacements(placements: ReadonlyMap<number, PartId>): void;
  flashPeg(pegId: number): void;
  flashRails(): void;
  flashBin(row: BinRow, index: number): void;
  update(dt: number): void;
}

export interface CabinetViewOptions {
  readonly reducedMotion: boolean;
  /** Builds a disc mesh (shared with drop playback so both look the same). */
  readonly makeDisc: () => THREE.Object3D;
}

/** Static cabinet plus feedback: peg glow, rail flash, bin flash, and the idle disc. */
export function createCabinetView(
  cabinet: Cabinet,
  frame: CabinetFrame,
  options: CabinetViewOptions,
): CabinetView {
  const { toWorld, len } = frame;
  const root = new THREE.Group();
  root.name = 'cabinet';

  const brass = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    metalness: 0.85,
    roughness: 0.32,
  });
  const enamel = new THREE.MeshStandardMaterial({ color: PALETTE.enamel, roughness: 0.85 });

  const boardHeight = frame.bottom - frame.top;
  const midX = (cabinet.railLeft + cabinet.railRight) / 2;
  const backboard = new THREE.Mesh(
    new THREE.PlaneGeometry(len(playWidth(cabinet)), len(boardHeight)),
    enamel,
  );
  backboard.position.copy(toWorld(midX, (frame.top + frame.bottom) / 2, -0.08));
  root.add(backboard);

  // Rails: the two edges joined by the seam. They glow when a disc crosses.
  const railMaterial = brass.clone();
  railMaterial.emissive.setHex(PALETTE.brass);
  railMaterial.emissiveIntensity = 0;
  const railGeometry = new THREE.BoxGeometry(len(10), len(boardHeight), len(16));
  for (const x of [cabinet.railLeft - 5, cabinet.railRight + 5]) {
    const rail = new THREE.Mesh(railGeometry, railMaterial);
    rail.position.copy(toWorld(x, (frame.top + frame.bottom) / 2, 0));
    root.add(rail);
  }

  // Pegs: one instanced mesh; parts shown by instance colour; glow by lerping toward white.
  const pegs = buildPegs(cabinet);
  const pegGeometry = new THREE.CylinderGeometry(
    len(cabinet.pegRadius),
    len(cabinet.pegRadius),
    len(14),
    32,
  );
  pegGeometry.rotateX(Math.PI / 2);
  const pegMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.8,
    roughness: 0.3,
  });
  const pegMesh = new THREE.InstancedMesh(pegGeometry, pegMaterial, pegs.length);
  const matrix = new THREE.Matrix4();
  for (const peg of pegs) {
    matrix.setPosition(toWorld(peg.x, peg.y, 0));
    pegMesh.setMatrixAt(peg.id, matrix);
  }
  root.add(pegMesh);
  const baseColours = pegs.map(() => new THREE.Color(PALETTE.brass));
  const glow = new Float32Array(pegs.length);
  const white = new THREE.Color(0xffffff);
  const scratch = new THREE.Color();
  const paintPegs = (): void => {
    for (const peg of pegs) {
      scratch.copy(baseColours[peg.id]!).lerp(white, glow[peg.id]! * 0.75);
      pegMesh.setColorAt(peg.id, scratch);
    }
    if (pegMesh.instanceColor) pegMesh.instanceColor.needsUpdate = true;
  };

  // Bin rows with DOM labels.
  const binWidth = playWidth(cabinet) / cabinet.bins.length;
  const binMaterials: Record<BinRow, THREE.MeshStandardMaterial[]> = { top: [], bottom: [] };
  const addBinRow = (row: BinRow, bins: readonly BinSpec[], top: number, bottom: number): void => {
    const height = bottom - top;
    bins.forEach((bin, i) => {
      const fill =
        bin.effect.kind === 'mult'
          ? PALETTE.binMult
          : bin.effect.kind === 'chips'
            ? PALETTE.binChips
            : PALETTE.binCash;
      const material = new THREE.MeshStandardMaterial({
        color: fill,
        roughness: 0.7,
        emissive: PALETTE.brass,
        emissiveIntensity: 0,
      });
      binMaterials[row].push(material);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(len(binWidth - 6), len(height - 6), len(6)),
        material,
      );
      mesh.position.copy(toWorld(cabinet.railLeft + (i + 0.5) * binWidth, top + height / 2, -0.04));
      const label = document.createElement('div');
      label.className = `bin-label bin-${bin.effect.kind}`;
      label.textContent = bin.label;
      mesh.add(new CSS2DObject(label));
      root.add(mesh);
    });
  };
  addBinRow('bottom', cabinet.bins, cabinet.binTop, cabinet.binBottom);
  if (cabinet.topBins) {
    addBinRow('top', cabinet.topBins.bins, cabinet.topBins.top, cabinet.topBins.bottom);
  }

  // Idle disc over the selected chute; flips every few seconds to hint at the twist.
  const idleDisc = options.makeDisc();
  root.add(idleDisc);

  let railGlow = 0;
  const binGlow: Record<BinRow, Float32Array> = {
    top: new Float32Array(cabinet.bins.length),
    bottom: new Float32Array(cabinet.bins.length),
  };
  let clock = 0;
  const FLIP_PERIOD = 3;
  const FLIP_TIME = 0.45;

  const setPlacements = (placements: ReadonlyMap<number, PartId>): void => {
    for (const peg of pegs) {
      const part = placements.get(peg.id);
      baseColours[peg.id]!.setHex(part ? PART_COLORS[part] : PALETTE.brass);
    }
    paintPegs();
  };

  return {
    root,
    setSelectedChute(index) {
      idleDisc.position.copy(toWorld(chuteX(cabinet, index), cabinet.launchY, 0.05));
    },
    setIdleDiscVisible(visible) {
      idleDisc.visible = visible;
    },
    setPlacements,
    flashPeg(pegId) {
      glow[pegId] = 1;
    },
    flashRails() {
      railGlow = 1;
    },
    flashBin(row, index) {
      binGlow[row][index] = 1;
    },
    update(dt) {
      let pegsDirty = false;
      for (let i = 0; i < glow.length; i++) {
        if (glow[i]! > 0) {
          glow[i] = Math.max(0, glow[i]! - dt * 3);
          pegsDirty = true;
        }
      }
      if (pegsDirty) paintPegs();
      railGlow = Math.max(0, railGlow - dt * 2.5);
      railMaterial.emissiveIntensity = railGlow * 0.9;
      for (const row of ['top', 'bottom'] as const) {
        binGlow[row].forEach((g, i) => {
          binGlow[row][i] = Math.max(0, g - dt * 1.5);
          binMaterials[row][i]!.emissiveIntensity = binGlow[row][i]! * 0.6;
        });
      }
      if (!options.reducedMotion && idleDisc.visible) {
        clock += dt;
        const progress = Math.min(1, (clock % FLIP_PERIOD) / FLIP_TIME);
        const eased = progress * progress * (3 - 2 * progress);
        idleDisc.rotation.y = (Math.floor(clock / FLIP_PERIOD) + eased) * Math.PI;
      }
    },
  };
}
