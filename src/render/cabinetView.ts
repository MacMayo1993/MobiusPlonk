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
  type Side,
} from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';
import { brassMaterial, lacquerMaterial } from './materials.ts';
import { DISC_Z } from './discsView.ts';
import { FACE_GLOW, PALETTE, PART_COLORS } from './palette.ts';
import type { Prefs } from './prefs.ts';
import { boardTexture, glowTexture } from './textures.ts';

export interface CabinetView {
  readonly root: THREE.Group;
  setSelectedChute(index: number): void;
  setIdleDiscVisible(visible: boolean): void;
  setPlacements(placements: ReadonlyMap<number, PartId>): void;
  /** Light a peg up; strength 1 is a direct hit. */
  flashPeg(pegId: number, strength?: number): void;
  flashRail(side: Side, colour: number, strength?: number): void;
  flashBin(row: BinRow, index: number): void;
  /** 0 = solid enamel, 1 = lit from behind and see-through (the band shows). */
  setBacklight(amount: number): void;
  pegPosition(pegId: number): THREE.Vector3;
  /** The colour a peg glows in: its part's colour, or brass. */
  pegGlow(pegId: number): number;
  binPosition(row: BinRow, index: number): THREE.Vector3;
  /** Workshop placement: a ring on every socket the part can go to; null hides them. */
  setSockets(marks: readonly SocketMark[] | null): void;
  /** Preview a placement on these sockets in the part's colour; [] clears it. */
  setHover(pegIds: readonly number[], colour: number): void;
  update(dt: number): void;
}

export interface SocketMark {
  readonly pegId: number;
  /** Placing here removes the part already installed. */
  readonly occupied: boolean;
}

export interface CabinetViewOptions {
  readonly prefs: Prefs;
  /** Builds a disc mesh (shared with drop playback so both look the same). */
  readonly makeDisc: () => THREE.Object3D;
}

interface Rail {
  readonly material: THREE.MeshStandardMaterial;
  readonly haloMaterial: THREE.MeshBasicMaterial;
  glow: number;
}

/** Thickness of the brass housing outside each rail, in world units. */
export const RAIL_HOUSING = 0.11;

const BIN_FILL: Record<BinSpec['effect']['kind'], number> = {
  mult: PALETTE.binMult,
  chips: PALETTE.binChips,
  cash: PALETTE.binCash,
};
const BIN_GLOW: Record<BinSpec['effect']['kind'], number> = {
  mult: 0xff7a4a,
  chips: 0x4f9dff,
  cash: 0x3ee08f,
};

/**
 * The cabinet in depth: an enamel board between brass rails, lacquer caps, brass posts with
 * enamel jewels for parts, recessed bins, and the idle disc with its aiming light.
 */
export function createCabinetView(
  cabinet: Cabinet,
  frame: CabinetFrame,
  options: CabinetViewOptions,
): CabinetView {
  const { toWorld, len } = frame;
  const root = new THREE.Group();
  root.name = 'cabinet';
  const glow = glowTexture();

  const brass = brassMaterial();
  const lacquer = lacquerMaterial();
  const additive = (colour: number, opacity = 1): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({
      map: glow,
      color: colour,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  const shadowed = <T extends THREE.Object3D>(object: T, receive = false): T => {
    object.castShadow = true;
    object.receiveShadow = receive;
    return object;
  };

  const boardWidth = len(playWidth(cabinet));
  const boardHeight = len(frame.bottom - frame.top);
  const halfWidth = boardWidth / 2;
  const halfHeight = boardHeight / 2;

  // The board. Transparent so the crossing can light it from behind and show the band.
  const boardMaterial = new THREE.MeshPhysicalMaterial({
    map: boardTexture(cabinet, frame),
    roughness: 0.55,
    clearcoat: 0.5,
    clearcoatRoughness: 0.35,
    transparent: true,
    emissive: 0xc8fff2,
    emissiveIntensity: 0,
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(boardWidth, boardHeight), boardMaterial);
  board.receiveShadow = true;
  board.renderOrder = 10;
  root.add(board);

  // Light behind the board for the crossing; invisible until backlit.
  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth * 1.9, boardHeight * 1.5),
    additive(PALETTE.band, 0),
  );
  backGlow.position.z = -2.2;
  backGlow.renderOrder = 4;
  root.add(backGlow);

  // Lacquer caps along the top and bottom edges, with brass trim.
  const capWidth = boardWidth + 2 * RAIL_HOUSING;
  const capGeometry = new THREE.BoxGeometry(capWidth, 0.16, 0.3);
  const trimGeometry = new THREE.CylinderGeometry(0.024, 0.024, capWidth, 16);
  trimGeometry.rotateZ(Math.PI / 2);
  for (const sign of [1, -1]) {
    const cap = shadowed(new THREE.Mesh(capGeometry, lacquer), true);
    cap.position.set(0, sign * (halfHeight + 0.08), 0.0);
    const trim = shadowed(new THREE.Mesh(trimGeometry, brass));
    trim.position.set(0, sign * (halfHeight + 0.005), 0.15);
    root.add(cap, trim);
  }

  // Rails: brass housings outside the play area and a rod at the rail line. They flash in
  // the face colour when a disc goes through.
  const housingGeometry = new THREE.BoxGeometry(RAIL_HOUSING, boardHeight + 0.32, 0.3);
  const rodGeometry = new THREE.CylinderGeometry(0.045, 0.045, boardHeight, 20);
  const haloGeometry = new THREE.PlaneGeometry(0.9, boardHeight);
  // Sample only the glow texture's middle row: a horizontal falloff the full height of the rail.
  const haloUv = haloGeometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < haloUv.count; i++) haloUv.setY(i, 0.5);
  const makeRail = (side: Side): Rail => {
    const sign = side === 'left' ? -1 : 1;
    const material = brass.clone();
    material.emissive.setHex(0xffffff);
    material.emissiveIntensity = 0;
    const housing = shadowed(new THREE.Mesh(housingGeometry, lacquer), true);
    housing.position.set(sign * (halfWidth + RAIL_HOUSING / 2), 0, 0);
    const rod = shadowed(new THREE.Mesh(rodGeometry, material));
    rod.position.set(sign * (halfWidth + 0.045), 0, 0.12);
    const haloMaterial = additive(0xffffff, 0);
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.position.set(sign * halfWidth, 0, 0.16);
    halo.renderOrder = 30;
    root.add(housing, rod, halo);
    return { material, haloMaterial, glow: 0 };
  };
  const rails: Record<Side, Rail> = { left: makeRail('left'), right: makeRail('right') };

  // Pegs: brass posts (one instanced mesh), enamel jewels on parts, and additive halos.
  const pegs = buildPegs(cabinet);
  const pegPositions = pegs.map((peg) => toWorld(peg.x, peg.y, 0));
  // Profile from the base up (LatheGeometry faces point outward in that order).
  const postGeometry = new THREE.LatheGeometry(
    [
      [0.14, 0],
      [0.122, 0.012],
      [0.104, 0.04],
      [0.108, 0.15],
      [0.118, 0.165],
      [0.114, 0.18],
      [0.09, 0.2],
      [0.05, 0.212],
      [0.0001, 0.215],
    ].map(([r, h]) => new THREE.Vector2(r! * (len(cabinet.pegRadius) / 0.115), h!)),
    32,
  );
  postGeometry.rotateX(Math.PI / 2);
  const posts = shadowed(new THREE.InstancedMesh(postGeometry, brass, pegs.length));
  const jewelGeometry = new THREE.SphereGeometry(0.082, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  jewelGeometry.rotateX(Math.PI / 2);
  const jewels = shadowed(
    new THREE.InstancedMesh(
      jewelGeometry,
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        emissive: 0x222222,
      }),
      pegs.length,
    ),
  );
  const halos = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.8, 0.8),
    new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    pegs.length,
  );
  halos.renderOrder = 30;
  root.add(posts, jewels, halos);

  const parts: (PartId | undefined)[] = pegs.map(() => undefined);
  const pegHeat = new Float32Array(pegs.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const colour = new THREE.Color();
  const placePeg = (id: number): void => {
    const heat = pegHeat[id]!;
    const pop = 1 + 0.22 * Math.min(1, heat);
    matrix.compose(pegPositions[id]!, quaternion, scale.set(pop, pop, 1 + 0.4 * Math.min(1, heat)));
    posts.setMatrixAt(id, matrix);
    const jewel = parts[id] ? pop : 0;
    matrix.compose(
      toWorld(pegs[id]!.x, pegs[id]!.y, 0.19 + 0.08 * Math.min(1, heat)),
      quaternion,
      scale.set(jewel, jewel, jewel),
    );
    jewels.setMatrixAt(id, matrix);
    const halo = heat > 0 ? 0.3 + 0.38 * heat : 0;
    matrix.compose(toWorld(pegs[id]!.x, pegs[id]!.y, 0.23), quaternion, scale.setScalar(halo));
    halos.setMatrixAt(id, matrix);
    colour.setHex(pegGlowHex(id)).multiplyScalar(heat * 1.7);
    halos.setColorAt(id, colour);
  };
  const pegGlowHex = (id: number): number => {
    const part = parts[id];
    return part ? PART_COLORS[part] : PALETTE.spark;
  };
  const refreshPegs = (): void => {
    posts.instanceMatrix.needsUpdate = true;
    jewels.instanceMatrix.needsUpdate = true;
    halos.instanceMatrix.needsUpdate = true;
    if (halos.instanceColor) halos.instanceColor.needsUpdate = true;
  };
  for (const peg of pegs) {
    jewels.setColorAt(peg.id, colour.setHex(PALETTE.brass));
    placePeg(peg.id);
  }
  refreshPegs();

  // Bins: tinted recessed panels between brass dividers, with a brass lip and DOM labels.
  const binWidth = len(playWidth(cabinet) / cabinet.bins.length);
  const bins: Record<
    BinRow,
    { material: THREE.MeshStandardMaterial; centre: THREE.Vector3; glow: number }[]
  > = { top: [], bottom: [] };
  const addBinRow = (row: BinRow, specs: readonly BinSpec[], top: number, bottom: number): void => {
    const height = len(bottom - top);
    const centreY = toWorld(0, (top + bottom) / 2).y;
    const lipY = toWorld(0, row === 'bottom' ? top : bottom).y;
    const dividerGeometry = new THREE.BoxGeometry(0.035, height, 0.16);
    specs.forEach((bin, i) => {
      const x = -halfWidth + (i + 0.5) * binWidth;
      const material = new THREE.MeshStandardMaterial({
        color: BIN_FILL[bin.effect.kind],
        roughness: 0.6,
        emissive: BIN_GLOW[bin.effect.kind],
        emissiveIntensity: 0,
      });
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(binWidth - 0.04, height - 0.03),
        material,
      );
      panel.position.set(x, centreY, 0.003);
      panel.receiveShadow = true;
      const label = document.createElement('div');
      label.className = `bin-label bin-${bin.effect.kind}`;
      label.textContent = bin.label;
      const tag = new CSS2DObject(label);
      tag.position.z = 0.05;
      panel.add(tag);
      root.add(panel);
      bins[row].push({ material, centre: new THREE.Vector3(x, centreY, DISC_Z), glow: 0 });
      if (i > 0) {
        const divider = shadowed(new THREE.Mesh(dividerGeometry, brass));
        divider.position.set(-halfWidth + i * binWidth, centreY, 0.08);
        root.add(divider);
      }
    });
    const lip = shadowed(new THREE.Mesh(new THREE.BoxGeometry(boardWidth, 0.035, 0.14), brass));
    lip.position.set(0, lipY, 0.07);
    root.add(lip);
  };
  addBinRow('bottom', cabinet.bins, cabinet.binTop, cabinet.binBottom);
  if (cabinet.topBins) {
    addBinRow('top', cabinet.topBins.bins, cabinet.topBins.top, cabinet.topBins.bottom);
  }

  // Idle disc over the selected chute, an aiming light down the board, and a halo under it.
  const idleDisc = options.makeDisc();
  const beamLength = len(cabinet.binTop - cabinet.launchY);
  const beamTexture = (() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const g = canvas.getContext('2d')!;
    const across = g.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across;
    g.fillRect(0, 0, 64, 256);
    g.globalCompositeOperation = 'destination-in';
    const down = g.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, 'rgba(0,0,0,1)');
    down.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = down;
    g.fillRect(0, 0, 64, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(len(cabinet.discRadius * 2.4), beamLength),
    new THREE.MeshBasicMaterial({
      map: beamTexture,
      color: FACE_GLOW[0],
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  beam.renderOrder = 15;
  const idleHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), additive(FACE_GLOW[0], 0.8));
  idleHalo.renderOrder = 30;
  const idle = new THREE.Group();
  idle.add(idleDisc, beam, idleHalo);
  beam.position.set(0, -beamLength / 2, 0.004);
  idleHalo.position.z = 0.01;
  root.add(idle);

  // Placement: socket rings, a hover ring with a preview jewel, and the Stitch Pair thread.
  // Ink colours with normal blending: light added to cream enamel would wash out to white.
  const SOCKET_OPEN = new THREE.Color(0x0f9e88);
  const SOCKET_TAKEN = new THREE.Color(0xc77d0a);
  const ink = (colour: number, opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false });
  const sockets = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.16, 0.21, 48),
    ink(0xffffff, 0.9),
    pegs.length,
  );
  sockets.renderOrder = 31;
  sockets.count = 0;
  sockets.frustumCulled = false;
  root.add(sockets);
  let marks: readonly SocketMark[] = [];
  const hoverRings = [0, 1].map(() => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.27, 48), ink(0x0b7f6d, 0.95));
    ring.renderOrder = 32;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(PALETTE.band, 1));
    halo.renderOrder = 30;
    const preview = new THREE.Mesh(
      jewelGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
    );
    preview.position.z = 0.2 - 0.24;
    const group = new THREE.Group();
    group.add(halo, ring, preview);
    group.visible = false;
    root.add(group);
    return { group, ring, halo, preview };
  });
  const thread = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.045), ink(0x0b7f6d, 0.85));
  thread.renderOrder = 31;
  thread.visible = false;
  root.add(thread);
  const tint = (mesh: THREE.Mesh, hex: number): void => {
    (mesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  };

  let backlight = 0;
  let clock = 0;
  const FLIP_PERIOD = 3.2;
  const FLIP_TIME = 0.45;

  return {
    root,
    setSelectedChute(index) {
      idle.position.copy(toWorld(chuteX(cabinet, index), cabinet.launchY, DISC_Z));
    },
    setIdleDiscVisible(visible) {
      idle.visible = visible;
    },
    setPlacements(placements) {
      for (const peg of pegs) {
        parts[peg.id] = placements.get(peg.id);
        jewels.setColorAt(peg.id, colour.setHex(pegGlowHex(peg.id)));
        placePeg(peg.id);
      }
      if (jewels.instanceColor) jewels.instanceColor.needsUpdate = true;
      refreshPegs();
    },
    flashPeg(pegId, strength = 1) {
      pegHeat[pegId] = Math.max(pegHeat[pegId]!, strength);
    },
    flashRail(side, hex, strength = 1) {
      const rail = rails[side];
      rail.glow = Math.max(rail.glow, strength);
      rail.material.emissive.setHex(hex);
      rail.haloMaterial.color.setHex(hex);
    },
    flashBin(row, index) {
      const bin = bins[row][index];
      if (bin) bin.glow = 1;
    },
    setBacklight(amount) {
      backlight = amount;
    },
    pegPosition: (pegId) => pegPositions[pegId]!,
    pegGlow: pegGlowHex,
    binPosition: (row, index) => bins[row][index]?.centre ?? new THREE.Vector3(),
    setSockets(next) {
      marks = next ?? [];
      sockets.count = marks.length;
      marks.forEach((mark, i) => {
        matrix.compose(
          pegPositions[mark.pegId]!.clone().setZ(0.24),
          quaternion,
          scale.setScalar(1),
        );
        sockets.setMatrixAt(i, matrix);
        sockets.setColorAt(i, mark.occupied ? SOCKET_TAKEN : SOCKET_OPEN);
      });
      sockets.instanceMatrix.needsUpdate = true;
      if (sockets.instanceColor) sockets.instanceColor.needsUpdate = true;
    },
    setHover(pegIds, hex) {
      hoverRings.forEach((hover, i) => {
        const id = pegIds[i];
        hover.group.visible = id !== undefined;
        if (id === undefined) return;
        hover.group.position.copy(pegPositions[id]!).setZ(0.24);
        tint(hover.preview, hex);
      });
      const [a, b] = pegIds;
      thread.visible = a !== undefined && b !== undefined;
      if (a !== undefined && b !== undefined) {
        const from = pegPositions[a]!;
        const to = pegPositions[b]!;
        thread.position.copy(from).add(to).multiplyScalar(0.5).setZ(0.235);
        thread.scale.set(from.distanceTo(to), 1, 1);
      }
    },
    update(dt) {
      clock += dt;
      if (marks.length > 0) {
        const pulse = options.prefs.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(clock * 4);
        (sockets.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.45 * pulse;
      }
      for (const hover of hoverRings) {
        if (!hover.group.visible) continue;
        const beat = options.prefs.reducedMotion ? 1 : 1 + 0.08 * Math.sin(clock * 6);
        hover.ring.scale.setScalar(beat);
      }
      let pegsDirty = false;
      for (let i = 0; i < pegHeat.length; i++) {
        if (pegHeat[i]! <= 0) continue;
        pegHeat[i] = Math.max(0, pegHeat[i]! - dt * 2.6);
        placePeg(i);
        pegsDirty = true;
      }
      if (pegsDirty) refreshPegs();

      for (const rail of Object.values(rails)) {
        rail.glow = Math.max(0, rail.glow - dt * 1.8);
        rail.material.emissiveIntensity = rail.glow * 3;
        rail.haloMaterial.opacity = Math.min(1, rail.glow);
      }
      for (const row of ['top', 'bottom'] as const) {
        for (const bin of bins[row]) {
          bin.glow = Math.max(0, bin.glow - dt * 1.2);
          bin.material.emissiveIntensity = bin.glow * 2.2;
        }
      }

      boardMaterial.opacity = 1 - 0.62 * backlight;
      boardMaterial.emissiveIntensity = 0.35 * backlight;
      (backGlow.material as THREE.MeshBasicMaterial).opacity = backlight * 0.9;

      if (idle.visible) {
        const breathe = options.prefs.reducedMotion ? 0.8 : 0.65 + 0.25 * Math.sin(clock * 2.4);
        (idleHalo.material as THREE.MeshBasicMaterial).opacity = breathe;
        if (!options.prefs.reducedMotion) {
          idleDisc.position.y = Math.sin(clock * 1.7) * 0.015;
          const progress = Math.min(1, (clock % FLIP_PERIOD) / FLIP_TIME);
          const eased = progress * progress * (3 - 2 * progress);
          idleDisc.rotation.y = (Math.floor(clock / FLIP_PERIOD) + eased) * Math.PI * 2;
        }
      }
    },
  };
}
