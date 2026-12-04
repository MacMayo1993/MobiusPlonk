import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { buildPegs, chuteX, playWidth, type Cabinet, type PartId } from '../core/index.ts';
import { PALETTE, PART_COLORS } from './palette.ts';

/** Cabinet units (prototype pixels) per world unit. */
const UNITS_PER_WORLD = 100;

export interface CabinetView {
  readonly root: THREE.Group;
  /** World-space size of the visible cabinet (rails to bins, plates included), for camera framing. */
  readonly worldWidth: number;
  readonly worldHeight: number;
  setSelectedChute(index: number): void;
  setPlacements(placements: ReadonlyMap<number, PartId>): void;
  update(dt: number): void;
}

export interface CabinetViewOptions {
  readonly reducedMotion: boolean;
}

/**
 * Static cabinet: backboard, rails, pegs, bins and chute plates, plus an idle disc over the
 * selected chute. Drop playback will live in its own module and add discs to `root`.
 */
export function createCabinetView(cabinet: Cabinet, options: CabinetViewOptions): CabinetView {
  const toWorld = (x: number, y: number, z = 0): THREE.Vector3 =>
    new THREE.Vector3(
      (x - cabinet.width / 2) / UNITS_PER_WORLD,
      (cabinet.height / 2 - y) / UNITS_PER_WORLD,
      z,
    );
  const w = (units: number): number => units / UNITS_PER_WORLD;

  const root = new THREE.Group();
  root.name = 'cabinet';
  // Centre the visible cabinet on the world origin so the camera can frame it.
  root.position.y = -w((cabinet.binBottom + cabinet.launchY - 80) / 2 - cabinet.height / 2);

  const brass = new THREE.MeshStandardMaterial({
    color: PALETTE.brass,
    metalness: 0.85,
    roughness: 0.32,
  });
  const enamel = new THREE.MeshStandardMaterial({ color: PALETTE.enamel, roughness: 0.85 });

  // Backboard spans the play area from the launch line to the bottom of the bins.
  const boardTop = cabinet.launchY - 40;
  const boardHeight = cabinet.binBottom - boardTop;
  const backboard = new THREE.Mesh(
    new THREE.PlaneGeometry(w(playWidth(cabinet)), w(boardHeight)),
    enamel,
  );
  backboard.position.copy(
    toWorld((cabinet.railLeft + cabinet.railRight) / 2, boardTop + boardHeight / 2, -0.08),
  );
  root.add(backboard);

  // Brass rails: the two edges joined by the seam.
  const railGeometry = new THREE.BoxGeometry(w(10), w(boardHeight), w(16));
  for (const x of [cabinet.railLeft - 5, cabinet.railRight + 5]) {
    const rail = new THREE.Mesh(railGeometry, brass);
    rail.position.copy(toWorld(x, boardTop + boardHeight / 2, 0));
    root.add(rail);
  }

  // Pegs as one instanced mesh; installed parts are shown by instance colour.
  const pegs = buildPegs(cabinet);
  const pegGeometry = new THREE.CylinderGeometry(
    w(cabinet.pegRadius),
    w(cabinet.pegRadius),
    w(14),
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

  const colour = new THREE.Color();
  const setPlacements = (placements: ReadonlyMap<number, PartId>): void => {
    for (const peg of pegs) {
      const part = placements.get(peg.id);
      pegMesh.setColorAt(peg.id, colour.setHex(part ? PART_COLORS[part] : PALETTE.brass));
    }
    if (pegMesh.instanceColor) pegMesh.instanceColor.needsUpdate = true;
  };

  // Bins with DOM labels.
  const binWidth = playWidth(cabinet) / cabinet.bins.length;
  const binHeight = cabinet.binBottom - cabinet.binTop;
  cabinet.bins.forEach((bin, i) => {
    const fill =
      bin.effect.kind === 'mult'
        ? PALETTE.binMult
        : bin.effect.kind === 'chips'
          ? PALETTE.binChips
          : PALETTE.binCash;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w(binWidth - 6), w(binHeight - 6), w(6)),
      new THREE.MeshStandardMaterial({ color: fill, roughness: 0.7 }),
    );
    const cx = cabinet.railLeft + (i + 0.5) * binWidth;
    mesh.position.copy(toWorld(cx, cabinet.binTop + binHeight / 2, -0.04));
    const label = document.createElement('div');
    label.className = `bin-label bin-${bin.effect.kind}`;
    label.textContent = bin.label;
    const labelObject = new CSS2DObject(label);
    mesh.add(labelObject);
    root.add(mesh);
  });

  // Chute plates along the top.
  const chuteWidth = playWidth(cabinet) / cabinet.chutes;
  const plateMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.enamel, roughness: 0.6 });
  const selectedPlateMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.cobalt,
    roughness: 0.5,
  });
  const plates: THREE.Mesh[] = [];
  for (let i = 0; i < cabinet.chutes; i++) {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(w(chuteWidth - 8), w(26), w(6)),
      plateMaterial,
    );
    plate.position.copy(toWorld(chuteX(cabinet, i), boardTop - 18, 0));
    plates.push(plate);
    root.add(plate);
  }

  // Idle disc: cobalt on the cap facing the camera, vermilion on the back.
  const discGeometry = new THREE.CylinderGeometry(
    w(cabinet.discRadius),
    w(cabinet.discRadius),
    w(5),
    48,
  );
  discGeometry.rotateX(Math.PI / 2);
  const disc = new THREE.Mesh(discGeometry, [
    brass,
    new THREE.MeshStandardMaterial({ color: PALETTE.cobalt, metalness: 0.3, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: PALETTE.vermilion, metalness: 0.3, roughness: 0.4 }),
  ]);
  root.add(disc);

  let selected = 0;
  const setSelectedChute = (index: number): void => {
    selected = index;
    plates.forEach((plate, i) => {
      plate.material = i === index ? selectedPlateMaterial : plateMaterial;
    });
    disc.position.copy(toWorld(chuteX(cabinet, index), cabinet.launchY, 0.05));
  };

  // Idle flip every few seconds to hint at the twist (skipped with reduced motion).
  let clock = 0;
  const FLIP_PERIOD = 3;
  const FLIP_TIME = 0.45;
  const update = (dt: number): void => {
    if (options.reducedMotion) return;
    clock += dt;
    const phase = clock % FLIP_PERIOD;
    const flips = Math.floor(clock / FLIP_PERIOD);
    const progress = Math.min(1, phase / FLIP_TIME);
    const eased = progress * progress * (3 - 2 * progress);
    disc.rotation.y = (flips + eased) * Math.PI;
  };

  const starter = new Map<number, PartId>();
  for (const { row, col, part } of cabinet.starterParts) {
    const peg = pegs.find((p) => p.row === row && p.col === col);
    if (peg) starter.set(peg.id, part);
  }
  setPlacements(starter);
  setSelectedChute(selected);

  return {
    root,
    worldWidth: w(playWidth(cabinet) + 40),
    worldHeight: w(cabinet.binBottom - (boardTop - 40)),
    setSelectedChute,
    setPlacements,
    update,
  };
}
