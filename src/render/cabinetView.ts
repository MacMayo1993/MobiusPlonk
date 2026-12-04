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
import { CHIP_GROW, DISC_Z } from './discsView.ts';
import { brassMaterial, enamelMaterial } from './materials.ts';
import { FACE_GLOW, PALETTE, PART_COLORS } from './palette.ts';
import type { Prefs } from './prefs.ts';
import { beamTexture, etchTexture, glowTexture, sheenTexture } from './textures.ts';

export interface CabinetView {
  readonly root: THREE.Group;
  setSelectedChute(index: number): void;
  setIdleDiscVisible(visible: boolean): void;
  /** The idle disc's finish: a Mint tier, or undefined for the Contract chip. */
  setIdleFinish(finish: number | undefined): void;
  setPlacements(placements: ReadonlyMap<number, PartId>): void;
  /** Light a peg up; strength 1 is a direct hit. */
  flashPeg(pegId: number, strength?: number): void;
  flashRail(side: Side, colour: number, strength?: number): void;
  flashBin(row: BinRow, index: number): void;
  /** 0 = at rest, 1 = a disc is on the band: the glass and the room behind it light up. */
  setBacklight(amount: number): void;
  pegPosition(pegId: number): THREE.Vector3;
  /** The colour a peg glows in: its part's colour, or brass. */
  pegGlow(pegId: number): number;
  binPosition(row: BinRow, index: number): THREE.Vector3;
  /** Workshop placement: a ring on every socket the part can go to; null hides them. */
  setSockets(marks: readonly SocketMark[] | null): void;
  /** Preview a placement on these sockets in the part's colour; [] clears it. */
  /** Preview a part on these sockets; [] (or null) clears it. */
  setHover(pegIds: readonly number[], part: PartId | null): void;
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
  readonly makeDisc: (finish?: number) => THREE.Object3D;
}

interface Rail {
  readonly slot: THREE.MeshBasicMaterial;
  readonly haloMaterial: THREE.MeshBasicMaterial;
  readonly colour: THREE.Color;
  glow: number;
}

interface Bin {
  readonly tile: THREE.MeshStandardMaterial;
  readonly centre: THREE.Vector3;
  glow: number;
}

/** Thickness of the frame outside each rail, in world units. */
export const RAIL_HOUSING = 0.11;
/** Thickness of the glass board; its front face is z = 0. */
export const GLASS = 0.14;
/** Opacity of the printing on the glass, and of a bin's tint, at rest. */
const ETCH_REST = 0.85;
/** The glass at rest: how much light it lets through, and how frosted it is. */
const GLASS_MILK = 0.6;
const GLASS_ROUGH = 0.2;
const BIN_REST = 0.14;

const BIN_LIGHT: Record<BinSpec['effect']['kind'], number> = {
  mult: FACE_GLOW[1],
  chips: FACE_GLOW[0],
  cash: PALETTE.mint,
};

/**
 * The cabinet: a slab of clear glass between pale enamel rails, so the Möbius band behind it is
 * always in view. Brass posts run through the glass; parts sit on them as enamel jewels. The
 * markings are printed on the glass in ink. Bins are tinted glass cells with a coloured strip
 * each; the idle disc hangs over its chute with an aiming beam.
 *
 * The room is lit, so nothing here is additive light: glows are washes of colour drawn with
 * normal blending, and a chip's light on the glass is a soft shadow.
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
  const enamel = enamelMaterial();
  const wash = (colour: number, opacity = 1, map: THREE.Texture = glow) =>
    new THREE.MeshBasicMaterial({
      map,
      color: colour,
      transparent: true,
      opacity,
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

  // The glass is milky: part clear, part pale, so the band behind it reads as soft colour and
  // the chips in front, in the same colours at full strength, stand out from it. It clears
  // while a chip rides the band, so the ride shows through. Transmission shows what is behind
  // (the band, opaque); the glass writes no depth so washes behind it still draw over it.
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: GLASS_ROUGH,
    transmission: GLASS_MILK,
    thickness: GLASS,
    ior: 1.5,
    attenuationColor: new THREE.Color(0xc4dcff),
    attenuationDistance: 2.5,
    specularIntensity: 0.5,
    emissive: 0x000000,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(boardWidth, boardHeight, GLASS),
    glassMaterial,
  );
  glass.position.z = -GLASS / 2;
  glass.renderOrder = 5;
  root.add(glass);

  // Markings printed on the front face, and a faint reflection across it.
  const etch = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    wash(PALETTE.ink, ETCH_REST, etchTexture(cabinet, frame)),
  );
  etch.position.z = 0.0015;
  etch.renderOrder = 11;
  const sheen = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    wash(0xffffff, 0.14, sheenTexture()),
  );
  sheen.position.z = 0.002;
  sheen.renderOrder = 11;
  root.add(etch, sheen);

  // A wash of colour on the wall behind the band for a crossing, in the colour of the face
  // that left. It sits behind the band, so the band stands out against it.
  const backGlowMaterial = wash(FACE_GLOW[0], 0);
  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth * 2.6, boardHeight * 1.8),
    backGlowMaterial,
  );
  backGlow.position.z = -4.2;
  backGlow.renderOrder = 4;
  root.add(backGlow);

  // Caps along the top and bottom edges: enamel bars with a brass inlay line.
  const capWidth = boardWidth + 2 * RAIL_HOUSING;
  const capGeometry = new THREE.BoxGeometry(capWidth, 0.16, 0.3);
  const inlayGeometry = new THREE.BoxGeometry(capWidth, 0.014, 0.012);
  for (const sign of [1, -1]) {
    const cap = shadowed(new THREE.Mesh(capGeometry, enamel), true);
    cap.position.set(0, sign * (halfHeight + 0.08), -0.04);
    const inlay = new THREE.Mesh(inlayGeometry, brass);
    inlay.position.set(0, sign * (halfHeight + 0.08), 0.112);
    root.add(cap, inlay);
  }

  // Rails: enamel housings with an inked groove down the inner face. The groove is where a disc
  // leaves the board for the band, and it flares in the face colour when one goes through.
  const housingGeometry = new THREE.BoxGeometry(RAIL_HOUSING, boardHeight + 0.32, 0.3);
  const slotGeometry = new THREE.PlaneGeometry(0.03, boardHeight);
  const haloGeometry = new THREE.PlaneGeometry(0.9, boardHeight);
  // Sample only the glow texture's middle row: a horizontal falloff the full height of the rail.
  const haloUv = haloGeometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < haloUv.count; i++) haloUv.setY(i, 0.5);
  const makeRail = (side: Side): Rail => {
    const sign = side === 'left' ? -1 : 1;
    const housing = shadowed(new THREE.Mesh(housingGeometry, enamel), true);
    housing.position.set(sign * (halfWidth + RAIL_HOUSING / 2), 0, -0.04);
    const slot = new THREE.MeshBasicMaterial({ color: PALETTE.ink });
    const strip = new THREE.Mesh(slotGeometry, slot);
    strip.position.set(sign * (halfWidth + 0.02), 0, 0.111);
    const haloMaterial = wash(0xffffff, 0);
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.position.set(sign * halfWidth, 0, 0.16);
    halo.renderOrder = 30;
    root.add(housing, strip, halo);
    return { slot, haloMaterial, colour: new THREE.Color(PALETTE.ink), glow: 0 };
  };
  const rails: Record<Side, Rail> = { left: makeRail('left'), right: makeRail('right') };
  const railRest = new THREE.Color(PALETTE.ink);

  // Pegs: brass posts set into the glass (one instanced mesh), enamel jewels on the ones that
  // carry parts, and a wash of colour round a post that is hit. Posts are drawn a little slimmer than their collision
  // radius and chips a little larger, so contacts still look exact.
  const pegs = buildPegs(cabinet);
  const pegPositions = pegs.map((peg) => toWorld(peg.x, peg.y, 0));
  const capRadius = len(cabinet.pegRadius) - CHIP_GROW;
  // Profile from the bottom up (LatheGeometry faces point outward in that order), unit radius.
  const postGeometry = new THREE.LatheGeometry(
    [
      [0.0001, -GLASS + 0.01],
      [0.45, -GLASS + 0.01],
      [0.45, -0.004],
      [1, 0],
      [1, 0.05],
      [0.9, 0.058],
      [0.9, 0.064],
      [0.97, 0.07],
      [0.97, 0.08],
      [0.78, 0.092],
      [0.0001, 0.094],
    ].map(([r, h]) => new THREE.Vector2(r! * capRadius, h!)),
    40,
  );
  postGeometry.rotateX(Math.PI / 2);
  const posts = shadowed(new THREE.InstancedMesh(postGeometry, brass, pegs.length));
  const jewelGeometry = new THREE.SphereGeometry(
    capRadius * 0.72,
    28,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  jewelGeometry.rotateX(Math.PI / 2);
  const jewels = shadowed(
    new THREE.InstancedMesh(
      jewelGeometry,
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
      pegs.length,
    ),
  );
  const halos = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.8, 0.8),
    new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
    pegs.length,
  );
  halos.renderOrder = 30;
  // Parts whose look is their rule. A Chiral Bumper's jewel is split, cobalt on the left and
  // vermilion on the right: the side it sends each face. A One-Sided Peg has no brass post,
  // only a vermilion ring, because cobalt discs pass through it.
  const splitGeometry = splitJewelGeometry(jewelGeometry);
  const splitJewels = shadowed(
    new THREE.InstancedMesh(
      splitGeometry,
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
      pegs.length,
    ),
  );
  const gateTube = capRadius * 0.2;
  const gateGeometry = new THREE.TorusGeometry(capRadius - gateTube, gateTube, 10, 40);
  const gateRings = shadowed(
    new THREE.InstancedMesh(
      gateGeometry,
      new THREE.MeshPhysicalMaterial({
        color: PALETTE.vermilion,
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
      }),
      pegs.length,
    ),
  );
  root.add(posts, jewels, splitJewels, gateRings, halos);

  const parts: (PartId | undefined)[] = pegs.map(() => undefined);
  const pegHeat = new Float32Array(pegs.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const colour = new THREE.Color();
  const pegGlowHex = (id: number): number => {
    const part = parts[id];
    return part ? PART_COLORS[part] : PALETTE.spark;
  };
  const placePeg = (id: number): void => {
    const heat = Math.min(1, pegHeat[id]!);
    const pop = 1 + 0.18 * heat;
    const look = partLook(parts[id]);
    const post = look === 'ring' ? 0 : 1;
    matrix.compose(
      pegPositions[id]!,
      quaternion,
      scale.set(pop * post, pop * post, (1 + 0.5 * heat) * post),
    );
    posts.setMatrixAt(id, matrix);
    const at = toWorld(pegs[id]!.x, pegs[id]!.y, 0.082 + 0.05 * heat);
    const jewel = (shown: boolean): THREE.Matrix4 =>
      matrix.compose(at, quaternion, shown ? scale.set(pop, pop, pop * 0.6) : scale.setScalar(0));
    jewels.setMatrixAt(id, jewel(look === 'jewel'));
    splitJewels.setMatrixAt(id, jewel(look === 'split'));
    const ring = look === 'ring' ? pop : 0;
    matrix.compose(at.setZ(gateTube + 0.02 * heat), quaternion, scale.setScalar(ring));
    gateRings.setMatrixAt(id, matrix);
    // The wash shrinks as it fades: with normal blending a dimmer colour would be a darker one.
    const halo = 0.62 * Math.sqrt(heat);
    matrix.compose(toWorld(pegs[id]!.x, pegs[id]!.y, 0.12), quaternion, scale.setScalar(halo));
    halos.setMatrixAt(id, matrix);
    halos.setColorAt(id, colour.setHex(pegGlowHex(id)));
  };
  const refreshPegs = (): void => {
    posts.instanceMatrix.needsUpdate = true;
    jewels.instanceMatrix.needsUpdate = true;
    splitJewels.instanceMatrix.needsUpdate = true;
    gateRings.instanceMatrix.needsUpdate = true;
    halos.instanceMatrix.needsUpdate = true;
    if (halos.instanceColor) halos.instanceColor.needsUpdate = true;
  };
  for (const peg of pegs) {
    jewels.setColorAt(peg.id, colour.setHex(PALETTE.brass));
    placePeg(peg.id);
  }
  refreshPegs();

  // Bins: tinted glass cells between brass blades, a coloured strip along the far edge of
  // each, and DOM labels.
  const binWidth = len(playWidth(cabinet) / cabinet.bins.length);
  const bins: Record<BinRow, Bin[]> = { top: [], bottom: [] };
  const addBinRow = (row: BinRow, specs: readonly BinSpec[], top: number, bottom: number): void => {
    const height = len(bottom - top);
    const centreY = toWorld(0, (top + bottom) / 2).y;
    const mouthY = toWorld(0, row === 'bottom' ? top : bottom).y;
    const floorY = toWorld(0, row === 'bottom' ? bottom : top).y;
    const inward = row === 'bottom' ? 1 : -1;
    const bladeGeometry = new THREE.BoxGeometry(0.026, height, 0.13);
    const tileGeometry = new THREE.PlaneGeometry(binWidth - 0.05, height - 0.04);
    const stripGeometry = new THREE.PlaneGeometry(binWidth - 0.16, 0.026);
    specs.forEach((bin, i) => {
      const x = -halfWidth + (i + 0.5) * binWidth;
      const light = BIN_LIGHT[bin.effect.kind];
      const tile = new THREE.MeshStandardMaterial({
        color: light,
        roughness: 0.25,
        transparent: true,
        opacity: BIN_REST,
        depthWrite: false,
      });
      const panel = new THREE.Mesh(tileGeometry, tile);
      panel.position.set(x, centreY, 0.003);
      panel.renderOrder = 12;
      const strip = new THREE.MeshBasicMaterial({ color: light });
      const stripMesh = new THREE.Mesh(stripGeometry, strip);
      stripMesh.position.set(x, floorY + inward * 0.05, 0.004);
      const label = document.createElement('div');
      label.className = `bin-label bin-${bin.effect.kind}`;
      label.textContent = bin.label;
      const tag = new CSS2DObject(label);
      tag.position.z = 0.05;
      panel.add(tag);
      root.add(panel, stripMesh);
      bins[row].push({
        tile,
        centre: new THREE.Vector3(x, centreY, DISC_Z),
        glow: 0,
      });
      if (i > 0) {
        const blade = shadowed(new THREE.Mesh(bladeGeometry, brass));
        blade.position.set(-halfWidth + i * binWidth, centreY, 0.065);
        root.add(blade);
      }
    });
    const lip = shadowed(new THREE.Mesh(new THREE.BoxGeometry(boardWidth, 0.024, 0.13), brass));
    lip.position.set(0, mouthY, 0.065);
    root.add(lip);
  };
  addBinRow('bottom', cabinet.bins, cabinet.binTop, cabinet.binBottom);
  if (cabinet.topBins) {
    addBinRow('top', cabinet.topBins.bins, cabinet.topBins.top, cabinet.topBins.bottom);
  }

  // Idle disc over the selected chute, an aiming beam down the glass, and its soft shadow.
  let idleDisc = options.makeDisc();
  let idleFinish: number | undefined;
  const beamLength = len(cabinet.binTop - cabinet.launchY);
  const beamMaterial = wash(FACE_GLOW[0], 0.16, beamTexture());
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(len(cabinet.discRadius * 1.6), beamLength),
    beamMaterial,
  );
  beam.renderOrder = 15;
  const idleHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), wash(PALETTE.ink, 0.3));
  idleHalo.renderOrder = 30;
  const idle = new THREE.Group();
  idle.add(idleDisc, beam, idleHalo);
  beam.position.set(0, -beamLength / 2, 0.003 - DISC_Z);
  idleHalo.position.z = 0.004 - DISC_Z;
  root.add(idle);

  // Placement: socket rings, a hover ring with a preview jewel, and the Stitch Pair thread.
  const SOCKET_OPEN = new THREE.Color(PALETTE.mint);
  const SOCKET_TAKEN = new THREE.Color(0xd9820f);
  const lit = (hex: number, opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false });
  const ringInner = capRadius + 0.06;
  const sockets = new THREE.InstancedMesh(
    new THREE.RingGeometry(ringInner, ringInner + 0.035, 48),
    lit(0xffffff, 0.9),
    pegs.length,
  );
  sockets.renderOrder = 31;
  sockets.count = 0;
  sockets.frustumCulled = false;
  root.add(sockets);
  let marks: readonly SocketMark[] = [];
  const hoverRings = [0, 1].map(() => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringInner + 0.02, ringInner + 0.075, 48),
      lit(PALETTE.ink, 0.9),
    );
    ring.renderOrder = 32;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wash(PALETTE.mint, 0.35));
    halo.renderOrder = 30;
    const see = (geometry: THREE.BufferGeometry, material: THREE.MeshBasicMaterial) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.scale.set(1, 1, 0.6);
      mesh.position.z = 0.09 - 0.12;
      return mesh;
    };
    const previews: Record<PartLook, THREE.Mesh> = {
      jewel: see(jewelGeometry, lit(0xffffff, 0.9)),
      split: see(splitGeometry, new THREE.MeshBasicMaterial({ vertexColors: true })),
      ring: see(gateGeometry, lit(PALETTE.vermilion, 0.9)),
    };
    // Above the post it will replace, so the preview is not hidden under the brass cap.
    previews.ring.scale.setScalar(1.08);
    previews.ring.position.z = 0.1 + gateTube - 0.12;
    const group = new THREE.Group();
    group.add(halo, ring, ...Object.values(previews));
    group.visible = false;
    root.add(group);
    return { group, ring, halo, previews };
  });
  const thread = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.03), lit(PALETTE.mint, 0.9));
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
  const lastExit = new THREE.Color(FACE_GLOW[0]);

  return {
    root,
    setSelectedChute(index) {
      idle.position.copy(toWorld(chuteX(cabinet, index), cabinet.launchY, DISC_Z));
    },
    setIdleDiscVisible(visible) {
      idle.visible = visible;
    },
    setIdleFinish(finish) {
      if (finish === idleFinish) return;
      idleFinish = finish;
      const next = options.makeDisc(finish);
      next.position.copy(idleDisc.position);
      next.rotation.copy(idleDisc.rotation);
      idle.remove(idleDisc);
      idle.add(next);
      idleDisc = next;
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
      rail.colour.setHex(hex);
      rail.haloMaterial.color.setHex(hex);
      lastExit.setHex(hex);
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
          pegPositions[mark.pegId]!.clone().setZ(0.12),
          quaternion,
          scale.setScalar(1),
        );
        sockets.setMatrixAt(i, matrix);
        sockets.setColorAt(i, mark.occupied ? SOCKET_TAKEN : SOCKET_OPEN);
      });
      sockets.instanceMatrix.needsUpdate = true;
      if (sockets.instanceColor) sockets.instanceColor.needsUpdate = true;
    },
    setHover(pegIds, part) {
      const look = partLook(part ?? undefined);
      hoverRings.forEach((hover, i) => {
        const id = part ? pegIds[i] : undefined;
        hover.group.visible = id !== undefined;
        if (id === undefined || !part) return;
        hover.group.position.copy(pegPositions[id]!).setZ(0.12);
        for (const [kind, mesh] of Object.entries(hover.previews)) mesh.visible = kind === look;
        tint(hover.previews.jewel, PART_COLORS[part]);
      });
      const [a, b] = pegIds;
      thread.visible = a !== undefined && b !== undefined;
      if (a !== undefined && b !== undefined) {
        const from = pegPositions[a]!;
        const to = pegPositions[b]!;
        thread.position.copy(from).add(to).multiplyScalar(0.5).setZ(0.115);
        thread.scale.set(from.distanceTo(to), 1, 1);
        thread.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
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
        // At rest an inked groove; flashing, the face colour, with a wash beside it.
        rail.slot.color.copy(railRest).lerp(rail.colour, Math.min(1, rail.glow * 1.5));
        rail.haloMaterial.opacity = Math.min(1, rail.glow) * 0.6;
      }
      for (const row of ['top', 'bottom'] as const) {
        for (const bin of bins[row]) {
          bin.glow = Math.max(0, bin.glow - dt * 1.2);
          bin.tile.opacity = BIN_REST + bin.glow * 0.45;
        }
      }

      // A disc on the band tints the wall behind the glass and fades the printing back.
      (etch.material as THREE.MeshBasicMaterial).opacity = ETCH_REST * (1 - 0.4 * backlight);
      backGlowMaterial.color.copy(lastExit);
      backGlowMaterial.opacity = backlight * 0.3;
      glassMaterial.emissive.copy(lastExit).multiplyScalar(0.03 * backlight);
      glassMaterial.transmission = GLASS_MILK + (1 - GLASS_MILK) * backlight;
      glassMaterial.roughness = GLASS_ROUGH * (1 - 0.7 * backlight);

      if (idle.visible) {
        const breathe = options.prefs.reducedMotion ? 0.28 : 0.24 + 0.06 * Math.sin(clock * 2.4);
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

type PartLook = 'jewel' | 'split' | 'ring';

/** How a peg's part is drawn: most are a jewel in the part's colour. */
function partLook(part: PartId | undefined): PartLook | 'none' {
  if (!part) return 'none';
  if (part === 'chiralBumper') return 'split';
  if (part === 'oneSidedPeg') return 'ring';
  return 'jewel';
}

/** The jewel dome split down the middle: cobalt on the left, vermilion on the right. */
function splitJewelGeometry(dome: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = dome.toNonIndexed();
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const left = new THREE.Color(PALETTE.cobalt);
  const right = new THREE.Color(PALETTE.vermilion);
  // Whole triangles take one colour, so the split is a clean edge, not a blend.
  for (let i = 0; i < position.count; i += 3) {
    const x = position.getX(i) + position.getX(i + 1) + position.getX(i + 2);
    const c = x < 0 ? left : right;
    for (let k = 0; k < 3; k++) c.toArray(colours, (i + k) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}
