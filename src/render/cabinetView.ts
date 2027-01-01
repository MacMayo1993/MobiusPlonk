import { createPairTransfers } from './fx/pairTransfers.ts';
import { hazardMotion, hazardStroke } from './fx/hazardMotion.ts';
import type { Quality } from './adaptiveQuality.ts';
import { rotatedBins } from '../core/index.ts';
import { SCORE_INKS } from './scoreTrace.ts';
import {
  HEAD_BORDER,
  HEAD_IVORY,
  headOutline,
  PEG_HEADS,
  PEG_JOB,
  crystalCharge,
  type PegJob,
} from './pegFinish.ts';
import {
  FACE_HEIGHT,
  dotGeometry,
  headGeometry,
  machinePose,
  splitFace,
  studGeometry,
} from './pegMachines.ts';
import { MachineBatch } from './machineBatch.ts';
import { paintedMaterial } from './pegPaint.ts';
import { createBadgeClearance } from './badgeClearance.ts';
import { alignPegLayers } from './pegProjection.ts';
import { PegInstances, TintedPegInstances } from './pegInstances.ts';
import { instanceTints } from './instanceTints.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import {
  AIM,
  itemRarity,
  buildPegs,
  pegRingRadius,
  pegCapRadius,
  chuteX,
  jackpotBin,
  isPairedPart,
  pegPairs,
  PAIR_RULES,
  FACING_VECTORS,
  HAZARDS,
  meterX,
  socketsFor,
  PARTS,
  PHYSICS,
  playWidth,
  slabCount,
  PART_TABLES,
  PLONK_RANK,
  RELICS,
  sugarChips,
  type BinRow,
  type BinSpec,
  type Cabinet,
  type Stage,
  type Facing,
  type Face,
  type HazardId,
  type MeterZone,
  type MeterZoneKind,
  type PartId,
  type Side,
  type StampId,
  type LedgerEvent,
} from '../core/index.ts';
import type { Arrow, FieldSpec } from '../core/index.ts';
import type { ChipFinish } from './finishes.ts';
import { drawnDiscRadius, SLAB_Z, type CabinetFrame } from './coords.ts';
import { DISC_Z } from './discsView.ts';
import { createBinPulses } from './fx/binPulses.ts';
import { createPegFlares, type PegSignal } from './fx/pegFlares.ts';
import { createPegIcons } from './fx/pegIcons.ts';
import { createRailFold } from './fx/railFold.ts';
import { createCaseLights } from './fx/caseLights.ts';
import { CatchSpring, catchCompression } from './fx/catcher.ts';
import { createRailInlays } from './fx/railInlays.ts';
import { createPegMarks, type PegMark } from './fx/pegMarks.ts';
import { createMotifCollars } from './fx/motifCollars.ts';
import {
  brassMaterial,
  CATCHER_GLASS_OPACITY,
  catcherGlassMaterial,
  catcherReflectionMaterial,
  gunmetalMaterial,
  obsidianMaterial,
  steelMaterial,
} from './materials.ts';
import {
  FACE_GLOW,
  GUARD_COLOR,
  HAZARD_COLORS,
  HAZARD_LOOKS,
  HOLE_BLACK,
  METER_COLORS,
  PALETTE,
  PART_COLORS,
} from './palette.ts';
import { createCapSettings, createCabinetInlay } from './cabinetFinish.ts';
import type { Prefs } from './prefs.ts';
import {
  beamTexture,
  etchTexture,
  frostedGlassTexture,
  glowTexture,
  METER_TEXTURE_HEIGHT,
  OPEN_COLUMN,
  METER_TEXTURE_WIDTH,
  meterTexture,
  opticalGlassRoughnessTexture,
  shadowTexture,
} from './textures.ts';

/** The board's own materials, for the coats laid over them (`looks/finishes.ts`). */
export interface CabinetSurfaces {
  /** The slab's face, in world units. */
  readonly size: { readonly width: number; readonly height: number };
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly cover: THREE.MeshPhysicalMaterial;
  readonly metals: readonly THREE.MeshPhysicalMaterial[];
  readonly stones: readonly THREE.MeshPhysicalMaterial[];
  readonly jewels: readonly THREE.MeshPhysicalMaterial[];
  /** Studs, heads and machines. Their geometry has no UVs, so they take no maps. */
  readonly enamel: THREE.MeshPhysicalMaterial;
  /** Half the width of a part's head, in world units. */
  readonly partSize: number;
}

export interface CabinetView {
  setQuality(quality: Quality): void;
  readonly root: THREE.Group;
  readonly surfaces: CabinetSurfaces;
  /** Level-specific case hardware, light and engraving. Level 1 restores the base finish. */
  setFinish(level: number, stage?: Stage): void;
  revealFinish(): void;
  pegRank(id: number): number;
  setPhonePegFaces(enabled: boolean): void;
  /** Hang the idle disc over a chute (the Mint, the title screen). */
  setSelectedChute(index: number): void;
  showMintChute(visible: boolean): void;
  /** The drop meter along the launch line (a Contract while aiming); null hides it. */
  setMeter(zones: readonly MeterZone[] | null): void;
  /** Hang the idle disc at a meter position. */
  setMeterPosition(at: number): void;
  /** The meter zone under the idle disc: gold for a crit, crimson for a negadisc. */
  setIdleZone(zone: MeterZoneKind | null): void;
  /** How many discs wait side by side: the drop that a launch here would make. */
  setIdleCount(count: number): void;
  setIdleDiscVisible(visible: boolean): void;
  /** The idle disc's finish: a Mint tier, a negadisc, or undefined for the Contract chip. */
  setIdleFinish(finish: ChipFinish | undefined): void;
  setPhased(ids: readonly number[]): void;
  exhaustBand(id: number): void;
  setPlacements(
    placements: ReadonlyMap<number, PartId>,
    ranks?: ReadonlyMap<number, number>,
    taken?: readonly number[],
  ): void;
  /** Which way each Vane Magnet points (missing: its default, the nearer rail). */
  setFacing(facing: ReadonlyMap<number, Facing>): void;
  /** The hazards the house planted this round. */
  setPegMemory(id: number, value: number, novaBonusMilli?: number): void;
  setSlabs(
    target: number | null,
    lit: readonly number[],
    columns?: readonly number[] | null,
    centers?: number,
  ): void;
  holdSpring(id: number, held: boolean): void;
  setHazards(
    hazards: ReadonlyMap<number, HazardId>,
    guards?: ReadonlyMap<number, number>,
    reversed?: boolean,
    /** Hazard post to the Quotient Peg that answers it. A calmed Rift keeps its pull. */
    calms?: ReadonlyMap<number, number>,
  ): void;
  /** Each socket retains its motif when the part above it changes. */
  setStamps(stamps: ReadonlyMap<number, StampId>): void;
  /** Show the fitted rim at a point in its installation, ending at 1. */
  fitMotif(id: number, progress: number): void;
  motifEvent(event: LedgerEvent, animate?: boolean): void;
  resetMotifs(): void;
  installPeg(pegId: number, rebuild?: boolean): void;
  /**
   * Trace the rim and show a scoring pattern on the glass. Strength 1
   * is a plain direct hit. A physical strike supplies its cabinet-space contact side.
   */
  flashPeg(
    pegId: number,
    strength?: number,
    colour?: number,
    rim?: { x: number; y: number },
    signal?: PegSignal,
  ): void;
  clearPegEffects(): void;
  /** Light a peg's internal filament in `colour`, dimming smoothly to zero over `seconds`. */
  glowFilament(pegId: number, colour: number, seconds?: number, accumulate?: boolean): void;
  protectChips: ReturnType<typeof createBadgeClearance>['update'];
  foldRail(side: Side, y: number, leaving: boolean): void;
  markRail(side: Side, y: number, face: Face): void;
  clearRailMarks(): void;
  flashRail(side: Side, colour: number, strength?: number): void;
  /** Light the top or bottom brass launch slit at `cabinetX` as a PLONK slides through. */
  flashSlit(edge: 'top' | 'bottom', cabinetX: number, colour: number): void;
  setJackpots(pots: Readonly<Record<number, number>>, swapped?: boolean, shift?: number): void;
  pulseJackpot(pegId: number, bin: number): void;
  clearJackpotPulses(): void;
  recordContact(pegId: number): void;
  showPayout(net: number): void;
  /** One gold lap of the case when a live score reaches the round goal. */
  showGoal(): void;
  flashBin(row: BinRow, index: number, recoil: boolean, weight?: number): void;
  /** A chip rests in this bin while its score is still counting: hold a slow glow. */
  holdBin(row: BinRow, index: number): void;
  /** Every held bin's score is final. */
  releaseBins(): void;
  /** 0 = at rest, 1 = a disc is on the band: the glass and the room behind it light up. */
  setBacklight(amount: number): void;
  pegPosition(pegId: number): THREE.Vector3;
  /** The colour a peg glows in: its part's colour, or brass. */
  pegGlow(pegId: number): number;
  binPosition(row: BinRow, index: number): THREE.Vector3;
  /** Workshop placement: a ring on every socket the part can go to; null hides them. */
  setTopPegs(ids: readonly number[]): void;
  setSockets(marks: readonly SocketMark[] | null): void;
  /** Preview a part on these sockets; [] (or null) clears it. */
  setHover(pegIds: readonly number[], part: PartId | null): void;
  /** Highlight an inspected or hovered peg and draw sight-lines to the pegs it interacts with. */
  setInspect(pegId: number | null, targets?: readonly number[], colour?: number): void;
  /** While placing a field part: its reach and (Seam Magnet) kick, drawn at the socket. Null clears. */
  setFieldPreview(
    preview: {
      readonly pegId: number;
      readonly colour: number;
      readonly field: { readonly spec: FieldSpec; readonly arrow: Arrow };
      readonly kick?: Arrow;
    } | null,
  ): void;
  update(dt: number, pull?: number): void;
}

export interface SocketMark {
  readonly pegId: number;
  /** Placing here removes the part already installed. */
  readonly occupied: boolean;
  /** How busy the socket was last level, 0 to 1. Absent before any hits are recorded. */
  readonly heat?: number;
}

export interface CabinetViewOptions {
  readonly compact?: boolean;
  /** Keep the lit rims visible outside the replay's travelling spotlight. */
  readonly flareOverlay?: boolean;
  readonly prefs: Prefs;
  /** Builds a disc mesh (shared with drop playback so both look the same). */
  readonly makeDisc: (finish?: ChipFinish) => THREE.Object3D;
}

interface Rail {
  readonly fold: ReturnType<typeof createRailFold>;
  readonly slot: THREE.MeshBasicMaterial;
  readonly haloMaterial: THREE.MeshBasicMaterial;
  readonly colour: THREE.Color;
  glow: number;
}

interface Bin {
  /** Where the arch front stands as its spring moves: the batches copy it, the label rides it. */
  readonly front: THREE.Group;
  readonly height: number;
  readonly spring: CatchSpring;
  /** This bin's instance in the back glass, mist and glint batches. */
  readonly slot: number;
  /** Its row's arch fronts, and its instance among them. */
  readonly fronts: THREE.InstancedMesh;
  readonly arch: number;
  /** A chip goes on through it to the other end. */
  readonly open: boolean;
  /** The glint's sway on the front's glass, set by the spring. */
  glintY: number;
  glintTilt: number;
  readonly glintSize: THREE.Vector2;
  readonly label: HTMLElement;
  lit: boolean;
  galton: number;
  target: boolean;
  /** A chip landed here during a live drop and its score is not final yet. */
  held: boolean;
  readonly centre: THREE.Vector3;
  /** World Y of the inner glass lip where directional impact pulses launch. */
  readonly lipY: number;
  /** The payout colour the glass lights up in when a chip lands. */
  readonly light: number;
  glow: number;
}

/** A landing lights the bin's glass from inside in its payout colour, then fades. */
const BIN_FLASH = 1.4;

const SPECIAL_PEG_SCALE = 1.2;
const BASE_PEG_SCALE = 1.14;
const _binLight = new THREE.Color();
const _binMark = new THREE.Color();
const _binEmissive = new THREE.Color();
const _glint = new THREE.Matrix4();
const _glintAt = new THREE.Matrix4();
const _glintPos = new THREE.Vector3();
const _glintTurn = new THREE.Quaternion();
const _glintScale = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

/** Thickness of the frame outside each rail, in world units. */
export const RAIL_HOUSING = 0.11;
/**
 * The casing. Its walls run from behind the back slab to `CASE_FRONT`, well clear of the pin
 * heads, so the pins sit in a cavity rather than on a sheet; the cover glass is set into that
 * cavity just under the lip, so the board is seen through glass and the frame stands proud of
 * it. Without this the frame ended flush with the pin tops and the board read as a flat plate.
 */
export const CASE_BACK = -0.19;
export const CASE_FRONT = 0.3;
const COVER_Z = 0.22;
/** How far the case stands proud of the board top and bottom; the band's casing matches it. */
export const CASE_RIM = 0.16;
/**
 * How far back the band's loop runs, from the case to its far straight. At 13 the far straight
 * shrank to half the board in perspective, so the loop read as running impossibly far back
 * behind a shallow case. At 6 the far straight's lower edge sits just under the bottom peg row,
 * as asked; its upper edge then runs behind the top bins (9.5 put it on the gold bars, but the
 * lower edge rose above the bottom pegs).
 */
export const LOOP_DEPTH = 6;
/**
 * Front face of the enclosure's back wall, for a board of this half-height. At the twist the
 * band's width turns to point along z, so it reaches its half-width (the board's) past the far
 * straight, and its casing CASE_RIM more; the wall clears both, or the band would cut through it.
 */
export function backWallZ(halfHeight: number): number {
  return (CASE_FRONT + CASE_BACK) / 2 - LOOP_DEPTH - (halfHeight + CASE_RIM) - 0.3;
}
/** Thickness of the glass board; its front face is z = 0. */
export const GLASS = 0.14;
/** Etching strength on the unlit glass, before the cabinet backlight is applied. */
const ETCH_REST = 0.62;
/** Keep daylight through the peg field halfway between unlit glass and a full seam reveal. */
const REST_REVEAL = 0.5;
const GLASS_MILK = 0.8;
const GLASS_ROUGH = 0.13;
const GLASS_TINT = new THREE.Color(0x9cb9cf);
const DAYLIGHT = new THREE.Color(0xe3edf4);
const OPEN_LIGHT = new THREE.Color(OPEN_COLUMN);
const WHITE = new THREE.Color(0xffffff);
/** Whisper-soft gallery glow inside each recessed smoked-glass arch chamber. */
const BIN_MIST_REST = 0.14;
/** An open column's two mouths are lit, so the way through is plain before anything falls in it. */
const OPEN_MIST = 0.34;
const CAST_SHADOW = 0.32;

const BIN_LIGHT: Record<BinSpec['effect']['kind'], number> = {
  mult: SCORE_INKS.factor,
  chips: SCORE_INKS.chips,
  cash: SCORE_INKS.cash,
};

/**
 * The cabinet: a ruled glass slab in a dark moulded case, under a cover pane, so the Möbius
 * band behind it is always in view. The case is dark because glass cannot read against a
 * background of its own value: pale on pale left the cover's edges and highlights nothing to
 * catch against, and the band's colour washed out. Steel pins run through the glass, tinted
 * back to brass where one carries a part, and parts sit on them as enamel jewels. The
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
  const { compact = false } = options;
  const root = new THREE.Group();
  root.name = 'cabinet';
  const glow = glowTexture();

  const brass = brassMaterial();
  const gunmetal = gunmetalMaterial();
  const obsidian = obsidianMaterial();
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
  const inlay = createCabinetInlay(cabinet, frame);
  const trimMaterial = new THREE.MeshBasicMaterial({ map: inlay.trim });
  const pocketLight = new THREE.Color();

  // The slab transmits the painted scene through its frost. A flip clears it the rest of the way.
  const frostMap = frostedGlassTexture();
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: GLASS_TINT.clone(),
    metalness: 0,
    roughness: GLASS_ROUGH,
    roughnessMap: frostMap,
    transmission: GLASS_MILK,
    thickness: GLASS,
    ior: 1.52,
    attenuationColor: new THREE.Color(0x5c7d99),
    attenuationDistance: 2.1,
    clearcoat: 0.32,
    clearcoatRoughness: 0.08,
    specularIntensity: 0.65,
    emissive: 0x000000,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(boardWidth, boardHeight, GLASS),
    glassMaterial,
  );
  glass.position.z = -GLASS / 2;
  glass.renderOrder = 5;
  // Keep the thin tint in the scene for shader warm-up. It still clears on
  // crossings, but does not need a second full render behind the glass.
  const lightGlass = new THREE.Mesh(
    glass.geometry,
    new THREE.MeshBasicMaterial({
      color: 0x526981,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  lightGlass.position.copy(glass.position);
  lightGlass.renderOrder = glass.renderOrder;
  lightGlass.visible = false;
  root.add(glass, lightGlass);

  // Real-time directional shadow receiver sitting flush on the smoked glass slab: transmissive
  // materials skip shadow maps in three.js, so this plane lets chips, rocking pins and the bezel
  // cast crisp live shadows onto the frosted glass (fading back as the glass clears on traversal).
  const shadowCatcherMaterial = new THREE.ShadowMaterial({
    color: 0x070c16,
    opacity: CAST_SHADOW,
    depthWrite: false,
  });
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    shadowCatcherMaterial,
  );
  shadowCatcher.position.z = 0.0008;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.renderOrder = 9;
  root.add(shadowCatcher);

  // Delicate laser-etched glass markings on the front face (no painted diagonal sheen sticker).
  const etch = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    wash(0xffffff, ETCH_REST, etchTexture(cabinet, frame)),
  );
  etch.position.z = 0.0015;
  etch.renderOrder = 11;
  root.add(etch);

  // A wash of colour on the enclosure's back wall for a crossing, in the colour of the face
  // that left. It sits behind the band, so the band stands out against it. Sized to the wall,
  // which closes the box: anything larger would be hidden by the floor and ceiling anyway.
  const backGlowMaterial = wash(FACE_GLOW[0], 0);
  const backGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth * 1.4, boardHeight * 1.1),
    backGlowMaterial,
  );
  // Just in front of the wall, clear of it rather than on it.
  backGlow.position.z = backWallZ(halfHeight) + 0.03;
  backGlow.renderOrder = 4;
  root.add(backGlow);

  // The caps carry the same metal inlay as the side rails, with a dark inner reveal.
  const capWidth = boardWidth + 2 * RAIL_HOUSING;
  const caseDepth = CASE_FRONT - CASE_BACK;
  const caseZ = (CASE_FRONT + CASE_BACK) / 2;
  // Moulded parts have radiused edges; a box's knife edges are what make a model read as CG.
  const capGeometry = new RoundedBoxGeometry(capWidth, CASE_RIM, caseDepth, 3, 0.025);
  const inlayGeometry = new THREE.PlaneGeometry(0.108, capWidth - 0.14);
  const revealGeometry = new THREE.BoxGeometry(capWidth - 0.08, 0.018, 0.01);
  for (const sign of [1, -1]) {
    const cap = shadowed(new THREE.Mesh(capGeometry, obsidian), true);
    cap.position.set(0, sign * (halfHeight + CASE_RIM / 2), caseZ);
    // The inlay runs along the front lip of the dark stone casing.
    const trim = new THREE.Mesh(inlayGeometry, trimMaterial);
    trim.rotation.z = (sign * Math.PI) / 2;
    trim.position.set(0, sign * (halfHeight + 0.084), CASE_FRONT + 0.005);
    const reveal = new THREE.Mesh(revealGeometry, gunmetal);
    reveal.position.set(0, sign * (halfHeight + 0.026), CASE_FRONT + 0.001);
    root.add(cap, trim, reveal);
  }

  const capSettings = createCapSettings(boardWidth, halfHeight + 0.084, CASE_FRONT + 0.006);
  root.add(capSettings.mesh);

  // Recessed machined brass socket-head fasteners anchoring the casing frame.
  {
    const boltProfile = [
      [0.022, 0],
      [0.036, 0.004],
      [0.036, 0.016],
      [0.028, 0.022],
      [0.014, 0.022],
      [0.014, 0.012],
      [0, 0.012],
    ];
    const boltGeometry = new THREE.LatheGeometry(
      boltProfile.map(([r, h]) => new THREE.Vector2(r!, h!)),
      16,
    );
    boltGeometry.rotateX(Math.PI / 2);
    const boltCoords: [number, number][] = [
      [-(halfWidth + RAIL_HOUSING * 0.5), halfHeight + CASE_RIM * 0.5],
      [halfWidth + RAIL_HOUSING * 0.5, halfHeight + CASE_RIM * 0.5],
      [-(halfWidth + RAIL_HOUSING * 0.5), -(halfHeight + CASE_RIM * 0.5)],
      [halfWidth + RAIL_HOUSING * 0.5, -(halfHeight + CASE_RIM * 0.5)],
      [-(halfWidth + RAIL_HOUSING * 0.5), 0],
      [halfWidth + RAIL_HOUSING * 0.5, 0],
    ];
    const bolts = new THREE.InstancedMesh(boltGeometry, brass, boltCoords.length);
    const bMat = new THREE.Matrix4();
    boltCoords.forEach(([bx, by], i) => {
      bMat.makeTranslation(bx, by, CASE_FRONT - 0.004);
      bolts.setMatrixAt(i, bMat);
    });
    bolts.instanceMatrix.needsUpdate = true;
    root.add(bolts);
  }

  // Floor and ceiling inside the cavity, in the same plate as the case, filling the strip above
  // the top bins and below the bottom ones. Without them the glass ran off its own top and
  // bottom edges with the room showing through, and the board read as a pane rather than as a
  // closed box.
  const linerHeight = len(10);
  const linerGeometry = new THREE.BoxGeometry(boardWidth, linerHeight, caseDepth);
  for (const sign of [1, -1]) {
    const liner = shadowed(new THREE.Mesh(linerGeometry, obsidian), true);
    liner.position.set(0, sign * (halfHeight - linerHeight / 2), caseZ);
    root.add(liner);
  }

  // The seam runs along the inside lip of the inlaid rails.
  // The groove is where a disc leaves the board for the dichroic crystal band.
  const housingGeometry = new RoundedBoxGeometry(
    RAIL_HOUSING,
    boardHeight + 0.32,
    caseDepth,
    3,
    0.025,
  );

  const haloGeometry = new THREE.PlaneGeometry(0.9, boardHeight);
  // Sample only the glow texture's middle row: a horizontal falloff the full height of the rail.
  const haloUv = haloGeometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < haloUv.count; i++) haloUv.setY(i, 0.5);
  const lipGeometry = new THREE.BoxGeometry(0.025, boardHeight, 0.018);
  const makeRail = (side: Side): Rail => {
    const sign = side === 'left' ? -1 : 1;
    const housing = shadowed(new THREE.Mesh(housingGeometry, obsidian), true);
    housing.position.set(sign * (halfWidth + RAIL_HOUSING / 2), 0, caseZ);
    // Machined brass lip lining the inner edge of the seam portal.
    const lip = shadowed(new THREE.Mesh(lipGeometry, brass), true);
    lip.position.set(sign * (halfWidth + 0.012), 0, CASE_FRONT);
    const slot = trimMaterial.clone();
    const fold = createRailFold(boardHeight, sign);
    slot.side = THREE.DoubleSide;
    slot.vertexColors = true;
    const strip = new THREE.Mesh(fold.geometry, slot);
    strip.position.set(sign * (halfWidth + RAIL_HOUSING * 0.6), 0, CASE_FRONT + 0.004);

    const haloMaterial = wash(0xffffff, 0);
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.position.set(sign * halfWidth, 0, 0.16);
    halo.renderOrder = 30;
    root.add(housing, lip, strip, halo);
    return { fold, slot, haloMaterial, colour: new THREE.Color(PALETTE.ink), glow: 0 };
  };
  const rails: Record<Side, Rail> = { left: makeRail('left'), right: makeRail('right') };

  const railInlays = createRailInlays(
    halfWidth + RAIL_HOUSING * 0.55,
    CASE_FRONT + 0.012,
    options.prefs,
  );
  root.add(railInlays.mesh);

  // Machined brass & obsidian launch slits across the top (blue drops) and bottom (red crits &
  // rising launches) just inside each bin lip, with a local glow pulse at the exact drop point.
  interface LaunchSlit {
    readonly glowMesh: THREE.Mesh;
    readonly glowMat: THREE.MeshBasicMaterial;
    readonly baseY: number;
    glow: number;
  }
  const slitBodyGeo = new THREE.BoxGeometry(boardWidth - 0.04, 0.046, 0.036);
  const slitLipGeo = new THREE.BoxGeometry(boardWidth - 0.02, 0.016, 0.044);
  const slitGlowGeo = new THREE.PlaneGeometry(0.95, 0.22);
  const makeSlit = (cabinetY: number): LaunchSlit => {
    const pos = toWorld(cabinet.width / 2, cabinetY, 0.045);
    const channel = new THREE.Mesh(slitBodyGeo, obsidian);
    channel.position.set(0, pos.y, 0.045);
    const upperLip = shadowed(new THREE.Mesh(slitLipGeo, brass), true);
    upperLip.position.set(0, pos.y + 0.03, 0.052);
    const lowerLip = shadowed(new THREE.Mesh(slitLipGeo, brass), true);
    lowerLip.position.set(0, pos.y - 0.03, 0.052);
    const glowMat = wash(FACE_GLOW[0], 0);
    const glowMesh = new THREE.Mesh(slitGlowGeo, glowMat);
    glowMesh.position.set(0, pos.y, 0.24);
    glowMesh.renderOrder = 32;
    root.add(channel, upperLip, lowerLip, glowMesh);
    return { glowMesh, glowMat, baseY: pos.y, glow: 0 };
  };
  const topSlitY = cabinet.topBins ? cabinet.topBins.bottom + 3 : cabinet.launchY - 8;
  const slits: Partial<Record<'top' | 'bottom', LaunchSlit>> = {
    top: makeSlit(topSlitY),
    ...(cabinet.topBins ? { bottom: makeSlit(cabinet.binTop - 3) } : {}),
  };

  // The cover: a real tempered optical glass pane set into the casing in front of the pins.
  // Its reflection comes physically from the studio PMREM (with subtle optical coating variance)
  // so highlights glide smoothly across the pane whenever the camera sways or rocks.
  const coverRoughMap = opticalGlassRoughnessTexture();
  const pane = new THREE.MeshPhysicalMaterial({
    color: 0xe6f0f5,
    metalness: 0,
    roughness: 0.045,
    roughnessMap: coverRoughMap,
    transparent: true,
    opacity: 0.032,
    reflectivity: 0.92,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    ior: 1.54,
    specularIntensity: 1,
    envMapIntensity: 1.45,
    depthWrite: false,
  });
  // Deflect the reflected studio light without rotating the camera, cabinet or hit targets.
  const steeringReflection = { value: 0 };
  const steeringInk = new THREE.Color(0x55f5fb);
  // Blending fades a transparent surface's reflections with its body, so a pane this clear shows
  // about 3% of them. This much of the reflection stands on its own opacity instead.
  pane.onBeforeCompile = (shader) => {
    shader.uniforms.steering = steeringReflection;
    shader.fragmentShader =
      'uniform float steering;\n' +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
       normal = normalize(normal + vec3(steering * .19, 0., 0.));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
         vec3 shine = .5 * (totalSpecular + (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat);
         float body = diffuseColor.a;
         diffuseColor.a = clamp(body + max(shine.r, max(shine.g, shine.b)), 0., .7);
         outgoingLight = (totalDiffuse * body + shine) / max(diffuseColor.a, .001);
       }
       #include <opaque_fragment>`,
        );
  };
  // A pane is read from its edges: cool dichroic crystal cyan-silver rim harmonizing with the
  // Escher prism glass Möbius band behind the board.
  const paneEdge = new THREE.MeshPhysicalMaterial({
    color: 0x9fd0e6,
    metalness: 0.08,
    roughness: 0.08,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1,
    ior: 1.54,
    specularIntensity: 1,
  });
  // BoxGeometry material order is +x, -x, +y, -y, +z, -z: the four sides are the glass edge.
  const aperture = boardHeight - 2 * linerHeight;
  const cover = new THREE.Mesh(new THREE.BoxGeometry(boardWidth, aperture, 0.088), [
    paneEdge,
    paneEdge,
    paneEdge,
    paneEdge,
    pane,
    pane,
  ]);
  // The casing's shadow thrown into its own cavity, over the slab and under the pins.
  const cavityShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(boardWidth, boardHeight),
    wash(0xffffff, 1, inlay.cavity),
  );
  cavityShadow.position.z = 0.004;
  cavityShadow.renderOrder = 10;
  root.add(cavityShadow);
  cover.position.z = COVER_Z;
  cover.renderOrder = 40;
  root.add(cover);

  // Plain sockets carry open glass tubes. Installed parts sit on machined posts.
  const pegs = buildPegs(cabinet);
  const pegPositions = pegs.map((peg) => toWorld(peg.x, peg.y, 0));
  const caseLights = createCaseLights(boardWidth, aperture, pegPositions, options.prefs);
  caseLights.rim.position.z = COVER_Z + 0.005;
  root.add(caseLights.rim, caseLights.marks);
  const capRadius = len(pegCapRadius(cabinet));
  // Studs, heads and machines carry their colour and finish per vertex: one shader for them all.
  const painted = paintedMaterial();
  const tubes = new THREE.InstancedMesh(
    studGeometry(len(pegRingRadius(cabinet)) + capRadius * 0.12),
    painted,
    pegs.length,
  );
  tubes.renderOrder = 15;
  // A glass-mounted foot, a recessed barrel and a flat machined head. The barrel retains the
  // peg's contact radius at chip height; height is purely visual, and a tall domed crown read
  // as a marble rather than as a pin pressed into a board.
  const crownZ = capRadius * 1.43;
  const jewelZ = crownZ - capRadius * 0.14;
  // Miniature blown-glass Edison light bulb profile: tapered neck seating into the brass socket
  // and a smooth rounded glass globe catching specular reflections.
  const profile = [
    [0, -GLASS + 0.01],
    [0.44, -GLASS + 0.01],
    [0.44, 0],
    [0.72, 0.014],
    [0.68, crownZ * 0.24],
    [0.88, crownZ * 0.44],
    [1.06, crownZ * 0.64],
    [1.08, crownZ * 0.8],
    [0.94, crownZ * 0.94],
    [0.64, crownZ * 1.04],
    [0.32, crownZ * 1.09],
    [0, crownZ * 1.11],
  ];
  const postGeometry = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r! * capRadius, h!)),
    compact ? 14 : 20,
  );
  postGeometry.rotateX(Math.PI / 2);
  const pinGlass = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    metalness: 0.02,
    roughness: 0.05,
    ior: 1.52,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    emissive: new THREE.Color(0xf7e6c5),
    emissiveIntensity: 0.16,
  });
  const posts = shadowed(new THREE.InstancedMesh(postGeometry, pinGlass, pegs.length));
  posts.renderOrder = 15;
  // Delicate pinpoint incandescent tungsten filament seated inside each clear glass bulb.
  const filamentGeometry = new THREE.SphereGeometry(capRadius * 0.25, 10, 8);
  filamentGeometry.scale(0.85, 0.85, 1.35);
  const filamentMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const filaments = new THREE.InstancedMesh(filamentGeometry, filamentMaterial, pegs.length);
  filaments.renderOrder = 14;
  // Turned antique-brass miniature Edison screw-socket collar seating each bulb into the board.
  const grommetProfile = [
    [capRadius * 0.68, 0],
    [capRadius * 0.98, 0],
    [capRadius * 0.98, 0.01],
    [capRadius * 0.9, 0.014],
    [capRadius * 0.96, 0.02],
    [capRadius * 0.84, 0.026],
    [capRadius * 0.68, 0.026],
  ];
  const grommetGeometry = new THREE.LatheGeometry(
    grommetProfile.map(([r, h]) => new THREE.Vector2(r!, h!)),
    compact ? 14 : 18,
  );
  grommetGeometry.rotateX(Math.PI / 2);
  const socketBrass = brass.clone();
  socketBrass.color.setHex(0xcead78);
  socketBrass.metalness = 0.76;
  const grommets = shadowed(
    new THREE.InstancedMesh(grommetGeometry, socketBrass, pegs.length),
    true,
  );
  // Soft contact AO directly beneath each pin base; directional cast shadows come live from
  // `shadowCatcher` above.
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    wash(0x030711, 0.54, shadowTexture(true)),
    pegs.length,
  );
  shadows.renderOrder = 12;
  const jewelGeometry = new THREE.SphereGeometry(
    capRadius * 0.94,
    compact ? 18 : 28,
    compact ? 8 : 12,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  jewelGeometry.rotateX(Math.PI / 2);
  const jewelMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    ior: 1.62,
    specularIntensity: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
  const jewels = shadowed(new THREE.InstancedMesh(jewelGeometry, jewelMaterial, pegs.length));

  // A part's head is one of Euclid's figures in one of his inks, which says what the part does. The
  // contact barrel stays exact at chip height; the head stands over it.
  const hazardIron = steelMaterial();
  hazardIron.color.setHex(0x946856);
  hazardIron.roughness = 0.68;
  const bezelDepth = capRadius * 0.34;
  const bezelZ = crownZ * 0.72;

  const headUnit = capRadius * 1.7;
  const headBatch = (geometry: THREE.BufferGeometry, count = pegs.length) =>
    new THREE.InstancedMesh(geometry, painted, count);
  const heads = Object.fromEntries(
    (Object.keys(PEG_HEADS) as PegJob[]).map((job) => {
      const { rim, face } = headGeometry(job, headUnit);
      return [job, { rim: shadowed(headBatch(rim)), face: headBatch(face) }];
    }),
  ) as unknown as Record<PegJob, { rim: THREE.InstancedMesh; face: THREE.InstancedMesh }>;
  const headMeshes = Object.values(heads).flatMap(({ rim, face }) => [rim, face]);
  // Up to MAX_DOTS rarity dots a peg.
  const dots = headBatch(dotGeometry(headUnit), pegs.length * MAX_DOTS);
  const machines = new MachineBatch(pegs.length, headUnit, painted);

  const shardBezelGeometry = starBezelGeometry(5, capRadius * 1.43, capRadius * 0.84, bezelDepth);
  const shardBezels = shadowed(
    new THREE.InstancedMesh(shardBezelGeometry, hazardIron, pegs.length),
  );

  const halos = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.84, 0.84),
    new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      opacity: 0.864,
      color: new THREE.Color(1.2, 1.2, 1.2),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    pegs.length,
  );
  halos.renderOrder = 30;
  // Parts whose look is their rule. A Chiral Bumper's face is split, cobalt on the left and
  // vermilion on the right: the side it sends each face. A One-Sided Peg has no brass post,
  // only a vermilion ring, because cobalt discs pass through it.
  const splitGeometry = splitFace(heads.move.face.geometry, PALETTE.cobalt, PALETTE.vermilion);
  const splitFaces = headBatch(splitGeometry);
  // Inside a motif's round bore a Chiral Bumper's face is round like every other head's.
  const splitRounds = headBatch(
    splitFace(heads.score.face.geometry, PALETTE.cobalt, PALETTE.vermilion),
  );
  const gateTube = capRadius * 0.22;
  const gateGeometry = new THREE.TorusGeometry(
    capRadius * 1.18 - gateTube,
    gateTube,
    compact ? 8 : 12,
    compact ? 28 : 40,
  );
  const gateRings = shadowed(
    new THREE.InstancedMesh(
      gateGeometry,
      new THREE.MeshPhysicalMaterial({
        color: PALETTE.vermilion,
        roughness: 0.26,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      }),
      pegs.length,
    ),
  );
  const batches = {
    tubes: new TintedPegInstances(tubes),
    grommets: new PegInstances(grommets),
    posts: new TintedPegInstances(posts),
    filaments: new TintedPegInstances(filaments),
    shardBezels: new PegInstances(shardBezels),
    jewels: new TintedPegInstances(jewels),
    splitFaces: new TintedPegInstances(splitFaces),
    splitRounds: new TintedPegInstances(splitRounds),
    dots: new TintedPegInstances(dots),
    gateRings: new PegInstances(gateRings),
    halos: new TintedPegInstances(halos),
  };
  const headBatches = Object.fromEntries(
    Object.entries(heads).map(([job, { rim, face }]) => [
      job,
      { rim: new TintedPegInstances(rim), face: new TintedPegInstances(face) },
    ]),
  ) as Record<PegJob, { rim: TintedPegInstances; face: TintedPegInstances }>;
  // Flares: a white-hot core, a halo and a ripple ring over each peg that is struck.
  const flares = createPegFlares(pegPositions, capRadius * 1.15, capRadius * 4.2);
  if (options.flareOverlay) flares.root.renderOrder = 1;
  // Marks on the glass for pegs whose rule reaches past them: fields, arrows, hazards.
  const pegMarks = createPegMarks(pegPositions, capRadius * 1.12, crownZ + 0.02, compact);
  let faceScale = 1;
  const collars = createMotifCollars(pegPositions, capRadius, boardWidth);
  let stamps: ReadonlyMap<number, StampId> = new Map();
  // The hazards' emblems (1 draw call). Parts carry machines.
  const pegIcons = createPegIcons(pegs.length, capRadius);
  // Persistent luminous threads linking installed Stitch Pair & Wormhole Pair sockets.
  const transfers = createPairTransfers(pegPositions, options.prefs);
  root.add(transfers.mesh);
  const pairThreads = new THREE.Group();
  pairThreads.renderOrder = 13;
  const pegFaces = [
    tubes,
    grommets,
    filaments,
    posts,
    ...headMeshes,
    splitFaces,
    splitRounds,
    shardBezels,
    jewels,
    gateRings,
    pegIcons.mesh,
  ];
  alignPegLayers([...pegFaces.flatMap((mesh) => mesh.material), ...collars.materials]);
  // The socket posts already cast a moving silhouette. Keep those, the case,
  // contact shading and the chips, dropping only the detailed cap shadows.
  const ornateCasters = pegFaces.filter(
    (mesh) => mesh.castShadow && mesh !== posts && mesh !== grommets,
  );
  root.add(
    shadows,
    ...pegFaces,
    dots,
    machines.mesh,
    halos,
    flares.root,
    pegMarks.root,
    collars.root,
    pairThreads,
  );

  const badges = new Map<number, CSS2DObject>();
  const clearance = createBadgeClearance(badges);
  let badgeRanks: ReadonlyMap<number, number> = new Map();
  const badgeSymbol = (part: PartId | undefined, value: number, id: number) => {
    const tuned = PART_TABLES[badgeRanks.get(id) ?? 0]!;
    const cap = badgeRanks.get(id) === PLONK_RANK ? 'plonkCapMilli' : 'capMilli';
    switch (part) {
      case 'supernovaPeg':
        return value + '/' + tuned.supernovaPeg.params.threshold;
      case 'turnstile':
        return '➜';
      case 'springCup':
        return '≋';
      case 'escrowPeg':
        return String(Math.abs(value));
      case 'bankShot':
        return value > 0 ? '↗' + value : '↗';
      case 'splitterPrism':
        return value ? '✓' : '◇';
      // Parts that grow or wear down show where they are.
      case 'abacusPeg':
        return `+${value}`;
      case 'tallyPeg':
        return `+${tuned.tallyPeg.params.chips + value}`;
      case 'emberPeg':
        return `+${((tuned.emberPeg.params.multMilli + value) / 1000).toFixed(1)}`;
      case 'sugarPeg':
        return String(sugarChips(value, tuned.sugarPeg.params));
      case 'fusePeg':
        return `×${tuned.fusePeg.params.drops - value}`;
      case 'crucible':
        return value > 0 ? `$${value}` : '◡';
      case 'lantern':
        return String(slabCount(value));
      case 'monolith':
        return `×${(Math.min(tuned.monolith.params[cap], 1000 + value * tuned.monolith.params.gainMilli) / 1000).toFixed(2)}`;
      case 'ouroboros':
        return `×${(
          Math.min(
            tuned.ouroboros.params[cap],
            1000 +
              Math.floor(value / tuned.ouroboros.params.crossingsPerStack) *
                tuned.ouroboros.params.gainMilli,
          ) / 1000
        ).toFixed(2)}`;
      case 'bellows':
        return `+${tuned.bellows.params.baseChips + value * tuned.bellows.params.chipsPerCollision}`;
      case 'debtCollector':
        return `+${(
          (tuned.debtCollector.params.baseMultMilli +
            value * tuned.debtCollector.params.multPerDebtMilli) /
          1000
        ).toFixed(2)}`;
      case 'pendulumWeight':
        return `+${tuned.pendulumWeight.params.paintChips}`;
      default:
        return '';
    }
  };
  const charge = new Float32Array(pegs.length);
  const parts: (PartId | undefined)[] = pegs.map(() => undefined);
  const facings: (Facing | undefined)[] = pegs.map(() => undefined);
  let guards: ReadonlyMap<number, number> = new Map();
  let calms: ReadonlyMap<number, number> = new Map();
  let reversed = false;
  const hazards: (HazardId | undefined)[] = pegs.map(() => undefined);
  /** A Black Hole's spiral, as a share of the reach of its pull. */
  const HOLE_MARK_SCALE = 0.55;
  // Both magnets keep their permanent markings within three peg radii.
  const magnetMarkRadius = len(cabinet.pegRadius * 3);
  const markFor = (id: number): PegMark | null => {
    const part = parts[id];
    const hazard = part ? undefined : hazards[id];
    if (part === 'seamMagnet') {
      const peg = pegs[id]!;
      return {
        kind: 'seam',
        colour: PART_COLORS.seamMagnet,
        radius: magnetMarkRadius,
        // Pull cone opens inward from the nearer rail toward the centre of the board.
        angle: peg.x * 2 < cabinet.width ? 0 : Math.PI,
      };
    }
    if (part === 'vaneMagnet') {
      const peg = pegs[id]!;
      const facing = facings[id] ?? (peg.x * 2 < cabinet.width ? 6 : 2);
      const arrow = FACING_VECTORS[facing]!;
      return {
        kind: 'vane',
        colour: PART_COLORS.vaneMagnet,
        radius: magnetMarkRadius,
        // The board's y grows downward; the world's grows up.
        angle: Math.atan2(-arrow.y, arrow.x),
      };
    }
    if (part === 'blackHole') {
      return {
        kind: 'pull',
        colour: PART_COLORS.blackHole,
        // Drawn smaller than its pull reaches, so it doesn't swamp the pegs round it.
        radius: len(PARTS.blackHole.params.fieldRadius) * HOLE_MARK_SCALE,
      };
    }
    if (hazard === 'rift' && !guards.has(id)) {
      return {
        kind: 'rift',
        colour: calms.has(id) ? GUARD_COLOR : HAZARD_COLORS.rift,
        radius: len(HAZARDS.rift.params.fieldRadius),
      };
    }
    if (hazard)
      return {
        kind: 'hazard',
        colour: reversed || guards.has(id) || calms.has(id) ? GUARD_COLOR : HAZARD_COLORS[hazard],
        radius: capRadius * 3.2,
      };
    return null;
  };
  const springs = new Set<number>();
  const pegHeat = new Float32Array(pegs.length);
  const filamentHex = new Uint32Array(pegs.length);
  const filamentLeft = new Float32Array(pegs.length);
  const filamentSpan = new Float32Array(pegs.length);
  const filamentCol = new THREE.Color();
  // Seconds since the last physical strike, its push direction and its strength.
  const lockTime = 0.28;
  const unlockTime = 0.23;
  const installing = new Float32Array(pegs.length);
  const spinAxis = new THREE.Vector3(0, 0, 1);
  const knockAge = new Float32Array(pegs.length).fill(KNOCK_SETTLE);
  const knockX = new Float32Array(pegs.length);
  const knockY = new Float32Array(pegs.length);
  const knockPower = new Float32Array(pegs.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const shadowRotation = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    -Math.atan2(5.2, 3.2),
  );
  const tilt = new THREE.Quaternion();
  const tiltAxis = new THREE.Vector3();
  const squash = new THREE.Matrix4();
  const base = new THREE.Vector3();
  const lift = new THREE.Vector3();
  const flareTip = new THREE.Vector3();
  const colour = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  const glowColour = new THREE.Color();
  const pegGlowHex = (id: number): number => {
    const part = parts[id];
    if (part) return PART_COLORS[part];
    const hazard = hazards[id];
    return hazard ? HAZARD_COLORS[hazard] : PALETTE.spark;
  };
  const bezelPos = new THREE.Vector3();
  const machineTurn = new THREE.Quaternion();
  const machineSize = new THREE.Vector3();
  const faceTint = new THREE.Color();
  const rimTint = new THREE.Color();
  const headInks = new Map(
    Object.entries(PEG_HEADS).map(([job, { ink }]) => [job as PegJob, new THREE.Color(ink)]),
  );
  // Ivory, then copper, silver and gold as a part climbs its ranks.
  const rankRims = [HEAD_IVORY, '#d98a5f', '#c9d8e6', '#ffcf45'].map((c) => new THREE.Color(c));
  const facingAxis = new THREE.Vector3(0, 0, 1);
  const facingQuat = new THREE.Quaternion();
  const facingTurn = (id: number): THREE.Quaternion => {
    const facing = facings[id] ?? (pegs[id]!.x * 2 < cabinet.width ? 6 : 2);
    const arrow = FACING_VECTORS[facing]!;
    return facingQuat.setFromAxisAngle(facingAxis, Math.atan2(-arrow.y, arrow.x));
  };
  const bezelTint = (hazard: HazardId | undefined): readonly [number, number, number] => {
    if (hazard && hazard !== 'rift') return [0.58, 0.34, 0.24];
    if (hazard === 'rift') return [0.46, 0.14, 0.2];
    return [1, 1, 1];
  };
  // At a rail a head shrinks to stay on the glass.
  const headFit = (id: number, job: PegJob, size: number): number => {
    const room = boardWidth / 2 - Math.abs(pegPositions[id]!.x) - 0.01;
    return Math.min(1, room / (headWidths[job] * headUnit * size * faceScale));
  };
  let phased = new Set<number>();
  const placePeg = (id: number): void => {
    const growth = charge[id]!;
    const heat = Math.min(1, pegHeat[id]!);
    const part = parts[id];
    const hazard = part ? undefined : hazards[id];
    const look = part ? partLook(part) : hazard ? 'shard' : 'none';
    const rank = part ? (badgeRanks.get(id) ?? 0) : 0;
    const motif = hazards[id] || phased.has(id) ? undefined : stamps.get(id);
    const normalSize = phased.has(id)
      ? 0
      : part || hazard
        ? SPECIAL_PEG_SCALE * (1 + 0.023 * rank)
        : BASE_PEG_SCALE;
    const setting = part ? normalSize / SPECIAL_PEG_SCALE : 0.79;
    const clearance = motif ? collars.railFit(id, motif, setting, faceScale) : 1;
    const size = normalSize * clearance;
    collars.set(id, motif, setting * clearance, faceScale);
    const age = knockAge[id]!;
    const struck = !installing[id] && age < KNOCK_SETTLE && !options.prefs.reducedMotion;
    const stroke =
      struck && hazard ? hazardMotion(hazard, age / KNOCK_SETTLE, knockPower[id]!) : undefined;
    const deformation = struck && !motif && !hazard ? squash : undefined;
    // The face of a stamped peg fits inside a moving metal rim. Keep the
    // inlay exposed even on a hot, fully upgraded peg.
    const swell =
      options.prefs.reducedMotion || motif || hazard
        ? 0
        : struck
          ? 0.28 - 0.24 * Math.exp(-age / 0.12)
          : 0.28;
    const remaining = installing[id]!;
    // Upgrades lift the old head free before the new metal locks down.
    const liftOff =
      remaining > lockTime
        ? 1 - THREE.MathUtils.smoothstep(remaining, lockTime, lockTime + unlockTime)
        : Math.max(0, (remaining - 0.09) / (lockTime - 0.09));
    const snap = remaining > 0 && remaining < 0.09 ? Math.sin((Math.PI * remaining) / 0.09) : 0;
    const pop =
      size * (stroke?.radius ?? 1) * (1 + swell * heat) * (1 + 0.32 * liftOff - 0.09 * snap);
    const plain = look === 'none';
    const head = look === 'head' || look === 'split' ? PEG_JOB[part!] : null;
    const post = hazard ? 1 : 0;
    // The knock: a swing along the push direction that dies away, as an offset and a lean.
    base.copy(pegPositions[id]!);
    tilt.identity();
    if (remaining > 0) {
      // Drop into the stationary brass socket. The bezel and its engraving
      // turn together, overshoot the stop, then settle facing the right way.
      base.z += 0.54 * liftOff * liftOff;
      tilt.setFromAxisAngle(spinAxis, (Math.PI / 2) * liftOff + 0.085 * snap);
    } else if (stroke) {
      tilt.setFromAxisAngle(spinAxis, stroke.turn);
    } else if (struck && motif) {
      // A keyed cap can twist on its spring, but cannot slide sideways
      // through the rim. Keep its lens, teeth and icon on the post axis.
      const direction = knockX[id]! < 0 ? -1 : 1;
      const twist = Math.sin(age * 38) * Math.exp(-age / 0.115);
      tilt.setFromAxisAngle(spinAxis, direction * knockPower[id]! * 0.17 * twist);
    } else if (struck) {
      const power = knockPower[id]!;
      const swing = Math.sin(KNOCK_RATE * age) * Math.exp(-age / KNOCK_DECAY) * power;
      const x = knockX[id]!;
      const y = knockY[id]!;
      const squeeze = Math.min(0.42, 0.28 * power) * Math.exp(-age / 0.085) * Math.cos(age * 27);
      base.x += x * capRadius * (squeeze + swing * 0.12);
      base.y += y * capRadius * (squeeze + swing * 0.12);
      tilt.setFromAxisAngle(tiltAxis.set(-y, x, 0), swing * 0.2);
      // Compress along the impact normal and bulge across it, about the moved post centre.
      const across = 0.45 * squeeze;
      const delta = -squeeze - across;
      const xx = 1 + across + delta * x * x;
      const xy = delta * x * y;
      const yy = 1 + across + delta * y * y;
      squash.set(
        xx,
        xy,
        0,
        (1 - xx) * base.x - xy * base.y,
        xy,
        yy,
        0,
        (1 - yy) * base.y - xy * base.x,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      );
    }
    const heightScale =
      size *
      (1 + 0.25 * growth + rank * 0.07) *
      (stroke?.height ?? 1) *
      ((look === 'none' ? 0.85 : 1) + (hazard ? 0 : 0.32 * heat));
    // Short shadows under the open gates; the full posts stand well clear of the glass.
    const reach = look === 'ring' ? gateTube * size : crownZ * heightScale;
    const shadowCentre = lift.copy(pegPositions[id]!);
    shadowCentre.x += (reach + base.z) * 0.19;
    shadowCentre.y -= (reach + base.z) * 0.32;
    shadowCentre.z = 0.003;
    const shadowScale = motif ? (part ? 1.3 : 1.48) : look !== 'none' && look !== 'ring' ? 1.18 : 1;
    matrix.compose(
      shadowCentre,
      shadowRotation,
      scale.set(
        (capRadius * size * 3.05 + reach * 1.08) * shadowScale,
        capRadius * size * 2.94 * shadowScale,
        1,
      ),
    );
    shadows.setMatrixAt(id, matrix);
    matrix.compose(pegPositions[id]!, quaternion, scale.setScalar(post * size));
    batches.grommets.set(id, post ? matrix : null);
    matrix.compose(base, tilt, scale.set(pop * post, pop * post, heightScale * post));
    if (deformation) matrix.premultiply(deformation);
    batches.posts.set(id, post ? matrix : null);
    matrix.compose(base, tilt, plain ? scale.set(pop, pop, heightScale) : scale.setScalar(0));
    if (deformation) matrix.premultiply(deformation);
    batches.tubes.set(id, plain ? matrix : null);
    // Internal filament: flashes in the PLONK's circle colour on hit, or glows in a Motif's colour
    // for 1s per hit on part/motif interactions, then slowly dims down to zero.
    const filFrac = filamentSpan[id]! > 0 ? Math.min(1, filamentLeft[id]! / filamentSpan[id]!) : 0;
    const filEnergy = filFrac * (0.3 + 0.7 * filFrac);
    const showFilament = filEnergy > 0.002 && post !== 0;
    const filPos = lift
      .set(0, 0, crownZ * 0.48 * heightScale)
      .applyQuaternion(tilt)
      .add(base);
    const filScale = pop * (0.55 + 1.05 * filEnergy);
    matrix.compose(filPos, tilt, showFilament ? scale.setScalar(filScale) : scale.setScalar(0));
    if (deformation) matrix.premultiply(deformation);
    batches.filaments.set(id, showFilament ? matrix : null);
    if (showFilament) {
      filamentCol.setHex(filamentHex[id]!).lerp(white, 0.28 * filEnergy * filEnergy);
      filamentCol.multiplyScalar(0.18 + 1.15 * filEnergy);
      batches.filaments.color(id, filamentCol);
    }
    // A struck stud or post picks up the face or motif colour.
    const [mr, mg, mb] = bezelTint(hazard);
    const [hr, hg, hb] = hazard && hazard !== 'rift' ? HAZARD_LOOKS[hazard].post : [1, 1, 1];
    const postCol = colour.setRGB(
      mr! * hr! * (1 + 1.1 * heat),
      mg! * hg! * (1 + 0.95 * heat),
      mb! * hb! * (1 + 0.6 * heat),
    );
    if (filEnergy > 0.002) {
      filamentCol.setHex(filamentHex[id]!);
      // An ivory stud takes the PLONK's colour outright, deepened so it reads on the ivory.
      if (plain) filamentCol.multiply(filamentCol).multiplyScalar(1.5);
      postCol.lerp(filamentCol, plain ? Math.min(1, 2.5 * filEnergy) : 0.48 * filEnergy);
    }
    batches.posts.color(id, postCol);
    batches.tubes.color(id, postCol);

    // Sculpted horological bezel crown mounted above chip height.
    bezelPos
      .set(0, 0, bezelZ * heightScale)
      .applyQuaternion(tilt)
      .add(base);
    const bezelScale = (hazard ? 1.24 : 1.44) * pop;
    const setBezel = (batch: PegInstances, shown: boolean): void => {
      if (!shown || motif) {
        batch.set(id, null);
        return;
      }
      matrix.compose(bezelPos, tilt, scale.set(bezelScale, bezelScale, pop));
      if (deformation) matrix.premultiply(deformation);
      batch.set(id, matrix);
    };
    setBezel(batches.shardBezels, look === 'shard');

    const at = lift
      .set(0, 0, (jewelZ + bezelDepth * 0.36) * heightScale)
      .applyQuaternion(tilt)
      .add(base);
    const flareHeight =
      look === 'ring'
        ? 2 * gateTube * size
        : crownZ * heightScale + (look === 'none' ? 0 : capRadius * 0.72 * pop);
    const tip = flareTip.set(0, 0, flareHeight).applyQuaternion(tilt).add(base);
    flares.follow(id, tip.x, tip.y, tip.z + 0.012, deformation);

    const setJewel = (batch: PegInstances, shown: boolean, zScale = 0.62, xyScale = 1): void => {
      if (!shown) {
        batch.set(id, null);
        return;
      }
      matrix.compose(
        at,
        tilt,
        scale.set(
          pop * xyScale * (1.38 + 0.12 * growth),
          pop * xyScale * (1.38 + 0.12 * growth),
          pop * zScale * (1 + 0.25 * growth),
        ),
      );
      if (deformation) matrix.premultiply(deformation);
      batch.set(id, matrix);
    };
    // Under a stamped peg's rim the jewel is a dark dish for its head to sit in.
    const dish = !!motif && !!head;
    setJewel(batches.jewels, look === 'shard' || dish, dish ? 0.2 : 0.58, dish ? 0.95 : 0.82);

    // A Rift's jewel is a dark core that lights in its colour when struck.
    const jCol = colour.setHex(
      hazard && hazard !== 'rift' ? HAZARD_LOOKS[hazard].jewel : HOLE_BLACK,
    );
    if (hazard === 'rift') jCol.lerp(glowColour.setHex(HAZARD_COLORS.rift), 0.7 * heat);
    else if (!dish) jCol.lerp(white, 0.55 * heat);
    batches.jewels.color(id, jCol);

    // The head: an ivory border and an inked face, or only the face inside a motif's rim.
    const machine = head || look === 'ring' ? part : undefined;
    const headScale = !head ? 0 : motif ? pop * 0.84 : pop * headFit(id, head, size);
    // A motif's rim has a round bore, so its head is a round face that keeps its job's ink.
    const seatScale =
      head && motif ? headScale * (PEG_HEADS.score.reach / PEG_HEADS[head].reach) : headScale;
    const seatLift = head && motif ? -PEG_HEADS[head].lift : 0;
    const headAt = lift
      .set(0, 0, bezelZ * heightScale)
      .applyQuaternion(tilt)
      .add(base);
    for (const job of HEAD_JOBS) {
      const { rim, face } = headBatches[job];
      if (job !== (motif && head ? 'score' : head)) {
        rim.set(id, null);
        face.set(id, null);
        continue;
      }
      matrix.compose(headAt, tilt, scale.set(headScale, headScale, pop));
      if (deformation) matrix.premultiply(deformation);
      rim.set(id, motif ? null : matrix);
      rim.color(id, rimTint.copy(rankRims[rank]!).multiplyScalar(1 + 0.25 * heat));
      // A struck face brightens in its own ink, and a charging one takes on the growth ink.
      faceTint.copy(headInks.get(head!)!);
      if (growth) faceTint.lerp(glowColour.setHex(SCORE_INKS.growth), 0.7 * growth);
      if (filEnergy > 0.002)
        faceTint.lerp(
          filamentCol.setHex(filamentHex[id]!),
          (head === 'move' ? 0.3 : 0.16) * filEnergy,
        );
      faceTint.multiplyScalar(1 + 0.9 * heat);
      face.set(id, look === 'split' ? null : matrix);
      face.color(id, faceTint);
    }
    matrix.compose(headAt, tilt, scale.set(headScale, headScale, pop));
    if (deformation) matrix.premultiply(deformation);
    faceTint.setScalar(1 + 0.9 * heat);
    batches.splitFaces.set(id, look === 'split' && !motif ? matrix : null);
    batches.splitFaces.color(id, faceTint);
    batches.splitRounds.set(id, look === 'split' && motif ? matrix : null);
    batches.splitRounds.color(id, faceTint);

    // What stands on the face keeps its own proportions, however wide the face is drawn.
    const reach3 = seatScale * faceScale;
    const rarity = head ? RARITY_DOTS[itemRarity('part', part!)] : 0;
    // Dots and machines move up together to share a small face.
    const shift = motif ? seatLift : rarity && head ? (head === 'mult' ? 0.13 : 0.08) : 0;
    for (let i = 0; i < MAX_DOTS; i++) {
      const slot = id * MAX_DOTS + i;
      if (!head || i >= rarity || motif) {
        batches.dots.set(slot, null);
        continue;
      }
      const dotAt = bezelPos
        .set(
          (i - (rarity - 1) / 2) * 0.2 * headUnit * reach3,
          PEG_HEADS[head].dots * headUnit * reach3,
          bezelZ * heightScale + FACE_HEIGHT * headUnit * pop,
        )
        .applyQuaternion(tilt)
        .add(base);
      matrix.compose(dotAt, tilt, scale.setScalar(reach3));
      if (deformation) matrix.premultiply(deformation);
      batches.dots.set(slot, matrix);
    }
    if (machine) {
      const { at: seat, lean } = machines.machine(machine);
      machinePose(
        machine,
        struck ? age / KNOCK_SETTLE : 1,
        knockPower[id]!,
        springs.has(id),
        machineTurn,
        machineSize,
      );
      // A vane points where it sends a PLONK, and swings about that.
      if (machine === 'vaneMagnet') machineTurn.premultiply(facingTurn(id));
      // An open ring has no face, so its machine stands in the ring itself.
      const grown = head ? reach3 : pop * (RING_REACH / PEG_HEADS[PEG_JOB[machine]].reach);
      const floor = head ? bezelZ * heightScale + FACE_HEIGHT * headUnit * pop : 0;
      const seatAt = bezelPos
        .set(seat.x * grown, (seat.y + shift * headUnit) * grown, floor + seat.z * grown)
        .applyQuaternion(tilt)
        .add(base);
      machineTurn.premultiply(lean).premultiply(tilt);
      matrix.compose(seatAt, machineTurn, machineSize.multiplyScalar(grown));
      if (deformation) matrix.premultiply(deformation);
      machines.set(id, machine, matrix);
      machines.color(id, faceTint.setScalar(1 + 0.8 * heat));
    } else machines.set(id, null);

    const ring = look === 'ring' ? pop * 1.3 : 0;
    matrix.compose(
      lift
        .set(0, 0, (gateTube + 0.02 * heat) * size)
        .applyQuaternion(tilt)
        .add(base),
      tilt,
      scale.setScalar(ring),
    );
    if (deformation) matrix.premultiply(deformation);
    batches.gateRings.set(id, ring ? matrix : null);

    // A hazard's emblem floats on its dark dome.
    if (hazard) {
      const iconZ = (jewelZ + bezelDepth * 0.36) * heightScale + capRadius * 0.56 * pop + 0.01;
      const iconAt = lift.set(0, 0, iconZ).applyQuaternion(tilt).add(base);
      pegIcons.set(id, hazard, iconAt, tilt, pop * 1.14, deformation);
    } else pegIcons.set(id, null, base, tilt, 0);

    // At rest a peg adds no light to the board. A hit washes its colour over the glass round it.
    const halo = Math.max(
      part ? 0.9 * Math.sqrt(heat) : 0,
      filEnergy > 0.002 ? 0.72 * filEnergy : 0,
    );
    matrix.compose(
      toWorld(pegs[id]!.x, pegs[id]!.y, 0.012),
      quaternion,
      scale.setScalar(halo * size),
    );
    batches.halos.set(id, halo ? matrix : null);
    const haloHex = filEnergy > 0.002 ? filamentHex[id]! : pegGlowHex(id);
    batches.halos.color(id, colour.setHex(haloHex));
  };
  const refreshPegs = (): void => {
    shadows.instanceMatrix.needsUpdate = true;
    pegIcons.flush();
  };
  for (const peg of pegs) placePeg(peg.id);
  refreshPegs();

  // Bins: sleek recessed smoked-crystal Roman arch chambers with real 3D physical pocket depth so
  // chips drop behind the translucent arch fascia while the Magritte sky breathes softly through.
  const binWidth = len(playWidth(cabinet) / cabinet.bins.length);
  const bins: Record<BinRow, Bin[]> = { top: [], bottom: [] };
  const pulseGeometry = new THREE.SphereGeometry(0.065, 12, 8);
  const pulseMaterial = new THREE.MeshBasicMaterial({
    color: 0x95c7f5,
    depthTest: false,
    depthWrite: false,
  });
  const jackpotPulses: { mesh: THREE.Mesh; pegId: number; bin: number; progress: number }[] = [];
  const firstPulse = new THREE.Mesh(pulseGeometry, pulseMaterial);
  firstPulse.renderOrder = 45;
  firstPulse.visible = false;
  root.add(firstPulse);
  jackpotPulses.push({ mesh: firstPulse, pegId: 0, bin: 0, progress: 0 });
  const reflection = catcherReflectionMaterial();
  // Pocket Z layout: glass slab at z = 0, chips travel at DISC_Z = 0.048 (±0.042 -> 0.006..0.090),
  // smoked-glass arch fascia stands proud at z = 0.095..0.132 so chips drop cleanly inside.
  const pocketDepth = SLAB_Z + 0.038;
  const fasciaZ = SLAB_Z;
  const fasciaThick = 0.026;
  const fasciaBevel = 0.006;
  const pillarW = 0.022;
  const sillH = 0.024;

  const archGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x16202c,
    metalness: 0.08,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const archRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9b388,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.6,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const dividerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x121922,
    metalness: 0.15,
    roughness: 0.24,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
  });

  const makeArchFasciaGeometry = (
    width: number,
    height: number,
    inverted: boolean,
  ): THREE.ExtrudeGeometry => {
    const hw = width / 2;
    const hh = height / 2;
    const outer = new THREE.Shape();
    outer.moveTo(-hw, -hh);
    outer.lineTo(hw, -hh);
    outer.lineTo(hw, hh);
    outer.lineTo(-hw, hh);
    outer.closePath();

    // Semicircular Roman archway cutout framing the recessed pocket.
    const hole = new THREE.Path();
    const openHw = hw - pillarW * 0.72;
    const archR = Math.min(openHw, height * 0.34);
    const segs = 20;
    if (!inverted) {
      // Bottom bins: arch curves across the top, solid stone sill along the bottom.
      const baseY = -hh + sillH;
      const springY = hh - 0.036 - archR;
      hole.moveTo(-openHw, baseY);
      hole.lineTo(openHw, baseY);
      hole.lineTo(openHw, springY);
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI;
        hole.lineTo(Math.cos(a) * openHw, springY + Math.sin(a) * archR);
      }
      hole.closePath();
    } else {
      // Top bins: mirror symmetry — arch curves across the bottom, solid stone lintel along the top.
      const topY = hh - sillH;
      const springY = -hh + 0.036 + archR;
      hole.moveTo(-openHw, topY);
      hole.lineTo(-openHw, springY);
      for (let s = 0; s <= segs; s++) {
        const a = Math.PI + (s / segs) * Math.PI;
        hole.lineTo(Math.cos(a) * openHw, springY + Math.sin(a) * archR);
      }
      hole.lineTo(openHw, topY);
      hole.closePath();
    }
    outer.holes.push(hole);
    return new THREE.ExtrudeGeometry(outer, {
      depth: fasciaThick,
      bevelEnabled: true,
      bevelThickness: fasciaBevel,
      bevelSize: fasciaBevel * 0.75,
      bevelSegments: 2,
    });
  };

  // Every divider fin and sill, in place; merged into one mesh once both rows are built.
  const dividerParts: THREE.BufferGeometry[] = [];
  // Each part of a bin draws once for every bin: the back glass, the mist and the glint in one
  // batch each, the arch fronts in one per row (their arch shape depends on the row). What one
  // bin does on its own (its glass and rim lighting up, its mist taking the payout colour, its
  // front springing on a catch) lives in per-instance data the frame loop writes.
  const binCount = cabinet.bins.length + (cabinet.topBins?.bins.length ?? 0);
  const binBatch = (
    material: THREE.Material,
    order: number,
    name: string,
    tints: Record<string, number> = {},
  ): THREE.InstancedMesh => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    for (const [attribute, size] of Object.entries(tints))
      geometry.setAttribute(
        attribute,
        new THREE.InstancedBufferAttribute(new Float32Array(binCount * size), size),
      );
    const batch = new THREE.InstancedMesh(geometry, material, binCount);
    batch.name = name;
    batch.renderOrder = order;
    batch.frustumCulled = false;
    root.add(batch);
    return batch;
  };
  // Airy recessed smoked-glass pocket backing letting the Magritte sky breathe softly through.
  const binTile = instanceTints(catcherGlassMaterial(), { opacity: true, emissive: true });
  binTile.opacity = 1;
  const backGlasses = binBatch(binTile, 10, 'Bin back glass', {
    instanceOpacity: 1,
    instanceEmissive: 3,
  });
  // Warm gallery spotlight wash inside the recessed alcove.
  const binMist = instanceTints(wash(0xffffff, 1, glow), { opacity: true });
  const mists = binBatch(binMist, 11, 'Bin mist', { instanceOpacity: 1 });
  const glints = binBatch(reflection, 13, 'Bin glints');
  // Translucent smoked-crystal front arch fascia with a fine brushed-gilt chamfered rim.
  instanceTints(archRimMat, { emissive: true });
  const tileOpacity = backGlasses.geometry.getAttribute('instanceOpacity') as THREE.BufferAttribute;
  const tileEmissive = backGlasses.geometry.getAttribute(
    'instanceEmissive',
  ) as THREE.BufferAttribute;
  const mistOpacity = mists.geometry.getAttribute('instanceOpacity') as THREE.BufferAttribute;
  const placeBin = new THREE.Matrix4();
  /** Copy a bin's front (and the glint riding it) into its batches. */
  const syncFront = (bin: Bin): void => {
    bin.front.updateMatrix();
    bin.fronts.setMatrixAt(bin.arch, bin.front.matrix);
    _glintPos.set(0, bin.glintY, fasciaThick + 0.004);
    _glintTurn.setFromAxisAngle(_zAxis, bin.glintTilt);
    _glintScale.set(bin.glintSize.x, bin.glintSize.y, 1);
    _glint.compose(_glintPos, _glintTurn, _glintScale);
    glints.setMatrixAt(bin.slot, _glintAt.multiplyMatrices(bin.front.matrix, _glint));
  };
  const binFrontsMoved = (): void => {
    glints.instanceMatrix.needsUpdate = true;
    for (const row of ['top', 'bottom'] as const)
      if (bins[row][0]) bins[row][0].fronts.instanceMatrix.needsUpdate = true;
  };
  /** Write one instance's value; 1 if it changed (the caller flags the upload once). */
  const writeTint = (attribute: THREE.BufferAttribute, i: number, value: number): number => {
    const next = Math.fround(value);
    if (attribute.array[i] === next) return 0;
    attribute.array[i] = next;
    return 1;
  };
  const writeColour = (attribute: THREE.BufferAttribute, i: number, colour: THREE.Color): number =>
    writeTint(attribute, i * 3, colour.r) |
    writeTint(attribute, i * 3 + 1, colour.g) |
    writeTint(attribute, i * 3 + 2, colour.b);
  const writeEmissive = (
    attribute: THREE.BufferAttribute,
    i: number,
    colour: THREE.Color,
    scale: number,
  ): number =>
    writeTint(attribute, i * 3, colour.r * scale) |
    writeTint(attribute, i * 3 + 1, colour.g * scale) |
    writeTint(attribute, i * 3 + 2, colour.b * scale);

  const addBinRow = (row: BinRow, specs: readonly BinSpec[], top: number, bottom: number): void => {
    const height = len(bottom - top);
    const centreY = toWorld(0, (top + bottom) / 2).y;
    const inverted = row === 'top';
    const fasciaGeo = makeArchFasciaGeometry(binWidth - 0.004, height, inverted);
    fasciaGeo.setAttribute(
      'instanceEmissive',
      new THREE.InstancedBufferAttribute(new Float32Array(specs.length * 3), 3),
    );
    const fronts = new THREE.InstancedMesh(fasciaGeo, [archGlassMat, archRimMat], specs.length);
    fronts.name = `Bin arch fronts (${row})`;
    fronts.renderOrder = 12;
    fronts.frustumCulled = false;
    root.add(fronts);
    const pillarGeo = new THREE.BoxGeometry(pillarW, height, pocketDepth);
    const sillGeo = new THREE.BoxGeometry(binWidth - 0.004, sillH, pocketDepth);
    const glintSize = new THREE.Vector2(binWidth - pillarW * 1.2, height - sillH);

    // Full-depth smoked-glass divider fins flanking every arch chamber for true 3D pocket depth.
    for (let p = 0; p <= specs.length; p++) {
      const px = -halfWidth + p * binWidth;
      dividerParts.push(pillarGeo.clone().translate(px, centreY, 0));
    }

    specs.forEach((bin, i) => {
      const x = -halfWidth + (i + 0.5) * binWidth;
      const light = BIN_LIGHT[bin.effect.kind];
      const slot = allBinsBuilt++;

      backGlasses.setMatrixAt(
        slot,
        placeBin
          .makeScale(binWidth - pillarW * 1.1, height - sillH * 0.8, 1)
          .setPosition(x, centreY, 0.004),
      );
      tileOpacity.setX(slot, CATCHER_GLASS_OPACITY);
      mists.setMatrixAt(
        slot,
        placeBin.makeScale(binWidth * 0.94, height * 0.94, 1).setPosition(x, centreY, 0.008),
      );
      mists.setColorAt(slot, _binLight.setHex(0xf3e7cf));

      // Slim dark smoked-glass backstop floor/ceiling at the closed end of each pocket.
      const sillY = inverted ? centreY + height / 2 - sillH / 2 : centreY - height / 2 + sillH / 2;
      // An open column has none: a chip goes on through to the other end.
      const open = i === cabinet.openColumn;
      if (!open) dividerParts.push(sillGeo.clone().translate(x, sillY, 0));
      mistOpacity.setX(slot, open ? OPEN_MIST : BIN_MIST_REST);

      const label = document.createElement('div');
      label.className = `bin-label bin-${bin.effect.kind}${open ? ' bin-open' : ''}`;
      label.textContent = bin.label;
      const tag = new CSS2DObject(label);
      tag.position.set(0, inverted ? 0.02 : -0.02, fasciaThick + fasciaBevel + 0.012);

      const front = new THREE.Group();
      front.position.set(x, centreY, fasciaZ);
      front.add(tag);
      root.add(front);
      const record: Bin = {
        front,
        height,
        spring: new CatchSpring(),
        slot,
        fronts,
        arch: i,
        open,
        glintY: 0,
        glintTilt: 0,
        glintSize,
        label,
        lit: false,
        galton: 0,
        target: false,
        held: false,
        centre: new THREE.Vector3(x, centreY, DISC_Z),
        lipY: toWorld(0, row === 'bottom' ? top : bottom).y,
        light,
        glow: 0,
      };
      syncFront(record);
      bins[row].push(record);
    });
  };
  let allBinsBuilt = 0;
  addBinRow('bottom', cabinet.bins, cabinet.binTop, cabinet.binBottom);
  if (cabinet.topBins) {
    addBinRow('top', cabinet.topBins.bins, cabinet.topBins.top, cabinet.topBins.bottom);
  }
  // The fins and sills never move and share one material: one draw for all of them, not one
  // each (26 on the starter cabinet). Merged, they sort as one object, so their place among the
  // bins' glass is fixed by render order instead of by each box's depth: after the etching, chip
  // reflections and mist on the glass behind them (11), before the arch fronts ahead (12).
  const dividers = new THREE.Mesh(mergeGeometries(dividerParts), dividerGlassMat);
  dividers.name = 'Bin dividers';
  dividers.position.z = pocketDepth / 2 + 0.002;
  dividers.renderOrder = 11.5;
  root.add(dividers);
  for (const part of dividerParts) part.dispose();

  const allBins = [...bins.top, ...bins.bottom];
  const binPulses = createBinPulses(binWidth, allBins, options.prefs);
  root.add(binPulses.root);

  // The drop meter: a strip printed along the launch line, redrawn for each drop's zones.
  const meterLeft = toWorld(meterX(cabinet, 0), cabinet.launchY, 0);
  const meterRight = toWorld(meterX(cabinet, AIM.span), cabinet.launchY, 0);
  const meterWidth = meterRight.x - meterLeft.x;
  const meterMaterial = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const meter = new THREE.Mesh(
    new THREE.PlaneGeometry(meterWidth, (meterWidth * METER_TEXTURE_HEIGHT) / METER_TEXTURE_WIDTH),
    meterMaterial,
  );
  meter.position.set((meterLeft.x + meterRight.x) / 2, meterLeft.y, 0.004);
  meter.renderOrder = 14;
  meter.visible = false;
  root.add(meter);

  // Idle discs over the selected chute or meter position (several side by side for a Twin
  // Hopper drop or a crit), an aiming beam down the glass, and a soft shadow under them.
  const IDLE_MAX = 3;
  let idleFinish: ChipFinish | undefined;
  let idleDiscs = Array.from({ length: IDLE_MAX }, () => options.makeDisc());
  let idleCount = 1;
  let meterActive = false;
  const idleSpacing = len(2 * PHYSICS.hopperOffset);
  const placeIdleDiscs = (): void => {
    idleDiscs.forEach((disc, i) => {
      disc.visible = !meterActive && i < idleCount;
      disc.position.x = (2 * i - (idleCount - 1)) * (idleSpacing / 2);
    });
    idleHalo.visible = !meterActive;
  };
  const beamLength = len(cabinet.binTop - cabinet.launchY);
  const beamMaterial = wash(FACE_GLOW[0], 0.22, beamTexture());
  const beamRest = new THREE.Color(FACE_GLOW[0]);
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(len(cabinet.discRadius * 1.8), beamLength),
    beamMaterial,
  );
  beam.renderOrder = 15;
  const idleHaloMaterial = wash(PALETTE.ink, 0.3);
  const idleHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), idleHaloMaterial);
  idleHalo.renderOrder = 30;
  const idle = new THREE.Group();
  idle.add(...idleDiscs, beam, idleHalo);
  beam.position.set(0, -beamLength / 2, 0.003 - DISC_Z);
  placeIdleDiscs();
  idleHalo.position.z = 0.004 - DISC_Z;
  root.add(idle);
  // Two brass guide rails form an open throat directly above the release point.
  const mintChute = new THREE.Group();
  const jaw = new THREE.BoxGeometry(len(3), len(16), len(6));
  for (const side of [-1, 1]) {
    const guide = new THREE.Mesh(jaw, brass);
    guide.position.set(side * len(drawnDiscRadius(cabinet) + 3), len(7), 0);
    guide.rotation.z = -side * 0.32;
    mintChute.add(guide);
  }
  mintChute.visible = false;
  root.add(mintChute);
  let idleZone: MeterZoneKind | null = null;

  // Placement: socket rings, a hover ring with a preview jewel, and the Stitch Pair thread.
  const SOCKET_OPEN = new THREE.Color(PALETTE.mint);
  const SOCKET_TAKEN = new THREE.Color(0xc0843c);
  const lit = (hex: number, opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false });
  const ringInner = capRadius + 0.06;
  const FULL_RING = new THREE.Color(1, 1, 1);
  const ringTint = new THREE.Color();
  // The brass diamond warns of a replacement even when hue differences are hard to see.
  const socketRings = (segments: number, radius: number, colour: THREE.Color) => {
    const mesh = new THREE.InstancedMesh(
      new THREE.RingGeometry(radius, radius + 0.045, segments),
      new THREE.MeshBasicMaterial({
        color: colour,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
      pegs.length,
    );
    // Give every ring a tint now, so the shader compiles with the board's.
    for (let i = 0; i < pegs.length; i++) mesh.setColorAt(i, FULL_RING);
    mesh.renderOrder = 31;
    mesh.count = 0;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const topPegs = socketRings(32, ringInner * 1.45, new THREE.Color(0xffda7a));
  const openSockets = socketRings(32, ringInner, SOCKET_OPEN);
  const replacementSockets = socketRings(4, ringInner * 1.3, SOCKET_TAKEN);
  const hoverRings = [0, 1].map(() => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(ringInner + 0.02, ringInner + 0.075, 48),
      lit(PALETTE.ink, 0.9),
    );
    ring.renderOrder = 32;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wash(PALETTE.mint, 0.35));
    halo.renderOrder = 30;
    const see = (
      rim: THREE.BufferGeometry,
      face: THREE.BufferGeometry,
      ink: THREE.ColorRepresentation,
    ) => {
      const mesh = new THREE.Group();
      const top = new THREE.Mesh(face, lit(0xffffff, 0.95));
      (top.material as THREE.MeshBasicMaterial).color.set(ink);
      top.renderOrder = 1;
      mesh.add(new THREE.Mesh(rim, lit(0xf7edd4, 0.95)), top);
      mesh.scale.set(1, 1, 0.6).multiplyScalar(SPECIAL_PEG_SCALE);
      mesh.position.z = bezelZ * SPECIAL_PEG_SCALE - 0.12;
      return mesh;
    };
    const split = see(heads.move.rim.geometry, splitGeometry, 0xffffff);
    const splitTop = (split.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    splitTop.vertexColors = true;
    const gate = new THREE.Group();
    gate.add(new THREE.Mesh(gateGeometry, lit(PALETTE.vermilion, 0.9)));
    const previews: Record<PegJob | 'split' | 'ring', THREE.Group> = {
      ...(Object.fromEntries(
        HEAD_JOBS.map((job) => [
          job,
          see(heads[job].rim.geometry, heads[job].face.geometry, PEG_HEADS[job].ink),
        ]),
      ) as Record<PegJob, THREE.Group>),
      split,
      ring: gate,
    };
    // Above the post it will replace, so the preview is not hidden under the brass cap.
    previews.ring.scale.setScalar(1.08 * SPECIAL_PEG_SCALE);
    previews.ring.position.z = (crownZ + gateTube) * SPECIAL_PEG_SCALE - 0.12;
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

  // Board inspection highlight ring + sight-lines connecting inspected/hovered pegs to targets.
  const inspectRingMat = lit(PALETTE.brass, 0.95);
  const inspectRing = new THREE.Mesh(
    new THREE.RingGeometry(capRadius * 1.44, capRadius * 1.62, 48),
    inspectRingMat,
  );
  inspectRing.renderOrder = 33;
  inspectRing.visible = false;
  const inspectLines = new THREE.Group();
  inspectLines.renderOrder = 32;
  const lineGeom = new THREE.PlaneGeometry(1, 0.022);
  const makeLinkBar = (fromId: number, toId: number, hex: number, opacity: number, z: number) => {
    const from = pegPositions[fromId]!;
    const to = pegPositions[toId]!;
    const bar = new THREE.Mesh(lineGeom, lit(hex, opacity));
    bar.position.copy(from).add(to).multiplyScalar(0.5).setZ(z);
    bar.scale.set(from.distanceTo(to), 1, 1);
    bar.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
    return bar;
  };
  const clearGroup = (group: THREE.Group): void => {
    while (group.children.length > 0) {
      const child = group.children.pop() as THREE.Mesh;
      (child.material as THREE.Material).dispose();
    }
  };
  const bandBars = new Map<number, THREE.Mesh>();
  let takenSockets: readonly number[] = [];
  const refreshPairs = () => {
    clearGroup(pairThreads);
    bandBars.clear();
    const layout = new Map<number, PartId>();
    parts.forEach((part, id) => {
      if (part && !takenSockets.includes(id)) layout.set(id, part);
    });
    for (const [target, source] of [...guards, ...calms]) {
      const part = layout.get(source);
      if (part) pairThreads.add(makeLinkBar(source, target, PART_COLORS[part], 0.72, 0.064));
    }
    const pairs = pegPairs(cabinet, layout);
    transfers.set(pairs);
    for (const { a, b, effect } of pairs) {
      const tone = PAIR_RULES[effect].color;
      const line = makeLinkBar(a, b, tone, 0.83, 0.067);
      line.scale.y = 1.35;
      const jewel = makeLinkBar(a, b, tone, 1, 0.07);
      jewel.rotation.z += Math.PI / 4;
      jewel.scale.set(0.074, 3.35, 1);
      pairThreads.add(line, jewel);
    }
    for (const peg of pegs) {
      const part = parts[peg.id];
      if (!part || !isPairedPart(part)) continue;
      const pair = socketsFor(cabinet, part, peg.id);
      if (!pair || pair[0] !== peg.id || parts[pair[1]!] !== part) continue;
      const band = part === 'rubberBandPeg';
      const bar = makeLinkBar(
        peg.id,
        pair[1]!,
        PART_COLORS[part],
        band ? 0.94 : part === 'stitchPair' ? 0.34 : 0.42,
        band ? 0.08 : 0.008,
      );
      if (band) {
        bar.scale.y = 1.7;
        bandBars.set(peg.id, bar);
      }
      pairThreads.add(bar);
    }
  };
  root.add(inspectRing, inspectLines);

  // Placement preview of a field part: where it pulls (inner disc + cone) and a Seam Magnet's kick.
  const fieldPreview = new THREE.Group();
  fieldPreview.renderOrder = 30;
  root.add(fieldPreview);
  const clearFieldPreview = (): void => {
    for (const child of fieldPreview.children as THREE.Mesh[]) child.geometry.dispose();
    clearGroup(fieldPreview);
  };

  // Widen the local artwork around each socket. Instance translations, post height, field
  // radii and simulated contacts stay in cabinet coordinates. Preview jewels reuse these meshes'
  // geometries, so collect each geometry once even when several objects share it.
  const faceGeometry = new Set<THREE.BufferGeometry>();
  const faceInstances: THREE.InstancedMesh[] = [];
  for (const object of [
    ...pegFaces,
    shadows,
    collars.root,
    flares.root,
    openSockets,
    replacementSockets,
    inspectRing,
    ...hoverRings.map((hover) => hover.ring),
  ]) {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh) faceGeometry.add(child.geometry);
      if (child instanceof THREE.InstancedMesh) faceInstances.push(child);
    });
  }
  const positionBadge = (badge: CSS2DObject, id: number): void => {
    badge.position.copy(pegPositions[id]!);
    badge.position.y -= capRadius * 1.6 * SPECIAL_PEG_SCALE * faceScale;
    badge.position.z = crownZ * SPECIAL_PEG_SCALE + 0.1;
  };

  let backlight = 0;
  /** Bins holding a landing whose score is still counting, and the clock their glow breathes to. */
  let held = 0;
  let breathClock = 0;
  const releaseHeld = (): void => {
    if (!held) return;
    held = 0;
    for (const bin of allBins) {
      if (!bin.held) continue;
      bin.held = false;
      bin.label.classList.remove('is-counting');
    }
  };
  let clock = 0;
  const FLIP_PERIOD = 3.2;
  const FLIP_TIME = 0.45;
  const lastExit = new THREE.Color(FACE_GLOW[0]);

  function setFinish(level: number, stage: Stage = 1): void {
    capSettings.apply(level, stage);
    const finish = inlay.apply(level);
    if (!finish) return;
    pocketLight.set(finish.light);
    caseLights.tint(finish.light);
    brass.color.set(finish.metal);
    obsidian.color.set(finish.enamel);
    archRimMat.color.set(finish.metal);
    binTile.color.set(finish.enamel);
  }
  setFinish(1);

  return {
    root,
    surfaces: {
      size: { width: boardWidth, height: boardHeight },
      glass: glassMaterial,
      cover: pane,
      metals: [brass, socketBrass, gunmetal],
      stones: [obsidian],
      jewels: [jewelMaterial, pinGlass],
      enamel: painted,
      partSize: headUnit,
    },
    setQuality(quality) {
      for (const mesh of ornateCasters) mesh.castShadow = quality === 'full';
      collars.setLacquer(quality === 'full');
      glass.visible = quality !== 'light';
      lightGlass.visible = !glass.visible;
    },
    setFinish,
    setPhonePegFaces(enabled) {
      const next = enabled ? 1.38 : 1;
      if (next === faceScale) return;
      const ratio = next / faceScale;
      faceScale = next;
      for (const { id } of pegs) placePeg(id);
      for (const geometry of faceGeometry) geometry.scale(ratio, ratio, 1);
      for (const mesh of faceInstances) {
        mesh.boundingSphere = null;
      }
      pinGlass.opacity = enabled ? 0.44 : 0.34;
      for (const [id, badge] of badges) positionBadge(badge, id);
    },
    setSelectedChute(index) {
      idle.position.copy(toWorld(chuteX(cabinet, index), cabinet.launchY, DISC_Z));
      mintChute.position.copy(idle.position);
    },
    showMintChute(visible) {
      mintChute.visible = visible;
    },
    setMeter(zones) {
      meterActive = zones !== null;
      // The Contract draws one continuous guide from the HUD chip over the cabinet.
      meter.visible = false;
      placeIdleDiscs();
      beam.visible = !meterActive;
      if (!zones) return;
      meterMaterial.map?.dispose();
      meterMaterial.map = meterTexture(zones, AIM.span);
      meterMaterial.needsUpdate = true;
    },
    setMeterPosition(at) {
      idle.position.copy(toWorld(meterX(cabinet, at), cabinet.launchY, DISC_Z));
    },
    setIdleZone(zone) {
      if (zone === idleZone) return;
      idleZone = zone;
      const hex = zone ? METER_COLORS[zone] : null;
      beamMaterial.color.copy(hex === null ? beamRest : colour.setHex(hex));
      beamMaterial.opacity = zone ? 0.3 : 0.16;
      idleHaloMaterial.color.setHex(hex ?? PALETTE.ink);
    },
    setIdleCount(count) {
      const next = Math.max(1, Math.min(IDLE_MAX, count));
      if (next === idleCount) return;
      idleCount = next;
      placeIdleDiscs();
    },
    setIdleDiscVisible(visible) {
      idle.visible = visible;
    },
    setIdleFinish(finish) {
      if (finish === idleFinish) return;
      idleFinish = finish;
      const next = idleDiscs.map((old, i) => {
        const disc = options.makeDisc(typeof finish === 'string' && i > 0 ? undefined : finish);
        disc.position.copy(old.position);
        disc.rotation.copy(old.rotation);
        disc.visible = old.visible;
        return disc;
      });
      idle.remove(...idleDiscs);
      idle.add(...next);
      idleDiscs = next;
    },
    setSlabs(target, lit, columns, centers = 0) {
      const { firstSlot, lastSlot, maxClosingFactor } = RELICS.savantGalton.params;
      for (const row of ['top', 'bottom'] as const) {
        bins[row].forEach((bin, index) => {
          const slab = index + (row === 'top' ? cabinet.bins.length : 0);
          bin.target = target === slab;
          bin.lit = lit.includes(slab);
          bin.galton =
            index + 1 >= firstSlot && index + 1 <= lastSlot
              ? Math.min(1, centers / maxClosingFactor)
              : 0;
          bin.label.classList.toggle('mirror-slab', bin.target);
          bin.label.classList.toggle('house-slab', bin.lit);
          bin.label.classList.toggle('closing-column', !!columns);
          bin.label.classList.toggle('column-lit', !!columns?.includes(index));
          // The emissive itself is set each frame in update, mixed with any landing flash.
        });
      }
    },
    setPegMemory(id, value, novaBonusMilli) {
      const badge = badges.get(id);
      const glyph = badge?.element.firstElementChild;
      const fired = parts[id] === 'supernovaPeg' && novaBonusMilli !== undefined;
      const next = fired ? 1 : Math.fround(crystalCharge(parts[id], value, badgeRanks.get(id)));
      if (charge[id] !== next) {
        charge[id] = next;
        placePeg(id);
        refreshPegs();
      }
      if (!glyph || !badge) return;
      badge.element.classList.toggle(
        'is-charged',
        next > 0 || (parts[id] === 'crucible' && value > 0),
      );
      if (parts[id] === 'splitterPrism' || parts[id] === 'abacusPeg') badge.visible = value > 0;
      const symbol = fired ? '✦ +' + novaBonusMilli / 10 + '%' : badgeSymbol(parts[id], value, id);
      if (glyph.textContent !== symbol) glyph.textContent = symbol;
      badge.element.classList.toggle('points-left', parts[id] === 'turnstile' && value === 0);
      badge.element.classList.toggle('vermilion-pot', parts[id] === 'escrowPeg' && value < 0);
    },
    holdSpring(id, held) {
      const badge = badges.get(id);
      if (!badge || parts[id] !== 'springCup') return;
      if (held) springs.add(id);
      else springs.delete(id);
      placePeg(id);
      refreshPegs();
      badge.visible = held;
      badge.element.classList.toggle('compressed', held);
    },
    exhaustBand(id) {
      const bar = bandBars.get(id);
      if (bar) bar.visible = false;
    },
    setPhased(ids) {
      if (ids.length === phased.size && ids.every((id) => phased.has(id))) return;
      const changed = new Set([...phased, ...ids]);
      phased = new Set(ids);
      for (const n of changed) placePeg(n);
      refreshPegs();
    },
    setPlacements(placements, ranks = new Map(), taken = []) {
      takenSockets = taken;
      springs.clear();
      badgeRanks = ranks;
      charge.fill(0);
      for (const peg of pegs) {
        const part = placements.get(peg.id);
        if (parts[peg.id] !== part) installing[peg.id] = 0;
        parts[peg.id] = part;
        const symbol = badgeSymbol(parts[peg.id], 0, peg.id);
        const old = badges.get(peg.id);
        if (old) {
          clearance.unobserve(old.element);
          old.removeFromParent();
          badges.delete(peg.id);
        }
        if (symbol) {
          const label = document.createElement('span');
          label.className = 'peg-badge';
          if (/[0-9]/.test(symbol) || parts[peg.id] === 'crucible')
            label.classList.add('peg-value');
          label.classList.toggle('points-left', parts[peg.id] === 'turnstile');
          const glyph = document.createElement('span');
          glyph.textContent = symbol;
          label.append(glyph);
          const badge = new CSS2DObject(label);
          // The engraving already identifies an idle spring, unused prism or empty abacus.
          badge.visible = part !== 'springCup' && part !== 'splitterPrism' && part !== 'abacusPeg';
          positionBadge(badge, peg.id);
          root.add(badge);
          badges.set(peg.id, badge);
          clearance.observe(label);
        }
        placePeg(peg.id);
        pegMarks.set(peg.id, markFor(peg.id));
      }
      refreshPairs();
      refreshPegs();
    },
    setFacing(facing) {
      for (const peg of pegs) {
        facings[peg.id] = facing.get(peg.id);
        placePeg(peg.id);
        pegMarks.set(peg.id, markFor(peg.id));
      }
      refreshPegs();
    },
    setHazards(next, sources = new Map(), turnabout = false, calmed = new Map()) {
      guards = sources;
      calms = calmed;
      reversed = turnabout;
      for (const peg of pegs) {
        if (hazards[peg.id] !== next.get(peg.id)) knockAge[peg.id] = KNOCK_SETTLE;
        hazards[peg.id] = next.get(peg.id);
        placePeg(peg.id);
        pegMarks.set(peg.id, markFor(peg.id));
      }
      refreshPairs();
      refreshPegs();
    },
    clearPegEffects() {
      collars.reset();
      transfers.reset();
      caseLights.clear();
      binPulses.clear();
      for (const bin of allBins) {
        bin.glow = 0;
        bin.spring.advance(0, true);
        bin.front.position.y = bin.centre.y;
        bin.front.scale.y = 1;
        bin.front.rotation.x = bin.glintY = bin.glintTilt = 0;
        syncFront(bin);
        bin.label.classList.remove('is-hit');
      }
      binFrontsMoved();
      releaseHeld();
      for (const bar of bandBars.values()) bar.visible = true;
      flares.clear();
      for (const [id, badge] of badges) {
        if (springs.delete(id)) {
          badge.visible = false;
          badge.element.classList.remove('compressed');
          placePeg(id);
        }
      }
      for (let id = 0; id < pegHeat.length; id++) {
        if (!installing[id] && !pegHeat[id] && !filamentLeft[id] && knockAge[id]! >= KNOCK_SETTLE)
          continue;
        installing[id] = 0;
        pegHeat[id] = 0;
        filamentLeft[id] = filamentSpan[id] = 0;
        knockAge[id] = KNOCK_SETTLE;
        badges.get(id)?.element.classList.remove('is-struck');
        placePeg(id);
      }
      refreshPegs();
    },
    installPeg(pegId, rebuild = false) {
      if (parts[pegId] && !options.prefs.reducedMotion)
        installing[pegId] = lockTime + (rebuild ? unlockTime : 0);
    },
    flashPeg(pegId, strength = 1, colour, rim, signal) {
      const at = pegPositions[pegId];
      if (!at) return;
      badges.get(pegId)?.element.classList.add('is-struck');
      pegHeat[pegId] = Math.max(pegHeat[pegId]!, strength);
      const glowsAs = parts[pegId] || hazards[pegId];
      flares.flare(
        pegId,
        colour ?? (glowsAs ? pegGlowHex(pegId) : 0xfff1cb),
        strength,
        rim,
        !glowsAs,
        signal,
        stamps.has(pegId) && !hazards[pegId] && !phased.has(pegId),
      );
      if (!rim || hazards[pegId] || options.prefs.reducedMotion) return;
      const dx = -rim.x;
      const dy = rim.y;
      const length = Math.hypot(dx, dy);
      if (length < 1e-5) return;
      knockX[pegId] = dx / length;
      knockY[pegId] = dy / length;
      knockAge[pegId] = 0;
      knockPower[pegId] = Math.min(1.6, strength);
    },
    glowFilament(pegId, colourHex, seconds = 0.65, accumulate = false) {
      if (!pegPositions[pegId]) return;
      filamentHex[pegId] = colourHex;
      const next = accumulate
        ? Math.min(4, filamentLeft[pegId]! + seconds)
        : Math.max(filamentLeft[pegId]!, seconds);
      filamentLeft[pegId] = next;
      filamentSpan[pegId] = accumulate ? Math.max(filamentSpan[pegId]!, next) : next;
      placePeg(pegId);
      refreshPegs();
    },
    protectChips: clearance.update,
    markRail(side, y, face) {
      railInlays.mark(side, toWorld(0, y, 0).y, face);
    },
    foldRail(side, y, leaving) {
      if (!options.prefs.reducedMotion) rails[side].fold.open(toWorld(0, y, 0).y, leaving);
    },
    clearRailMarks() {
      railInlays.clear();
      rails.left.fold.clear();
      rails.right.fold.clear();
    },
    flashRail(side, hex, strength = 1) {
      const rail = rails[side];
      rail.glow = Math.max(rail.glow, strength);
      rail.colour.setHex(hex);
      rail.haloMaterial.color.setHex(hex);
      lastExit.setHex(hex);
    },
    flashSlit(edge, cabinetX, hex) {
      const slit = slits[edge];
      if (!slit) return;
      const world = toWorld(cabinetX, 0, 0);
      slit.glowMesh.position.set(world.x, slit.baseY, 0.24);
      slit.glowMat.color.setHex(hex);
      slit.glow = 1;
    },
    setJackpots(pots, swapped = false, shift = 0) {
      for (const row of ['top', 'bottom'] as const) {
        const originals = (row === 'top') !== swapped ? cabinet.topBins?.bins : cabinet.bins;
        if (!originals) continue;
        const specs = rotatedBins(originals, row === 'top' ? shift : -shift);
        bins[row].forEach((bin, i) => {
          const spec = specs[i]!,
            total = row === 'bottom' ? (pots[i] ?? 0) : 0;
          const label = bin.label;
          const text = total
            ? spec.effect.kind === 'chips'
              ? '+' + (spec.effect.chips + total)
              : spec.label + ' +' + total
            : spec.label;
          if (label.textContent !== text) label.textContent = text;
          label.classList.toggle('jackpot-charged', total > 0);
        });
      }
    },
    pulseJackpot(pegId, bin) {
      if (options.prefs.reducedMotion) {
        bins.bottom[bin]!.glow = 0.6;
        return;
      }
      let pulse = jackpotPulses.find((p) => !p.mesh.visible);
      if (!pulse) {
        const mesh = new THREE.Mesh(pulseGeometry, pulseMaterial);
        mesh.renderOrder = 45;
        root.add(mesh);
        pulse = { mesh, pegId, bin, progress: 0 };
        jackpotPulses.push(pulse);
      }
      pulse.pegId = pegId;
      pulse.bin = bin;
      pulse.progress = 0;
      pulse.mesh.position.copy(pegPositions[pegId]!).setZ(crownZ + 0.04);
      pulse.mesh.visible = true;
    },
    clearJackpotPulses() {
      for (const pulse of jackpotPulses) pulse.mesh.visible = false;
    },
    recordContact: caseLights.touch,
    showPayout: caseLights.pay,
    showGoal: caseLights.goal,
    flashBin(row, index, recoil, weight = 1) {
      const bin = bins[row][index];
      if (!bin) return;
      bin.glow = options.prefs.flashes && !options.prefs.reducedMotion ? 1 : 0.42;
      if (recoil && !options.prefs.reducedMotion) bin.spring.impact(weight);
      // A cluster of simultaneous landings shares the strike until the glow fades.
      bin.label.classList.add('is-hit');
      if (recoil) caseLights.catchAt(row, bin.centre.x);
      binPulses.fire(bin, recoil ? weight : 0.45);
    },
    holdBin(row, index) {
      const bin = bins[row][index];
      if (!bin || bin.held) return;
      bin.held = true;
      held++;
      bin.label.classList.add('is-counting');
    },
    releaseBins: releaseHeld,
    setBacklight(amount) {
      backlight = amount;
    },
    revealFinish: capSettings.reveal,
    pegRank: (id) => badgeRanks.get(id) ?? 0,
    pegPosition: (pegId) => pegPositions[pegId]!,
    pegGlow: pegGlowHex,
    binPosition: (row, index) => bins[row][index]?.centre ?? new THREE.Vector3(),
    setTopPegs(ids) {
      topPegs.count = 0;
      for (const id of ids) {
        const p = pegPositions[id];
        if (!p) continue;
        matrix.makeTranslation(p.x, p.y, 0.24);
        topPegs.setMatrixAt(topPegs.count++, matrix);
      }
      topPegs.instanceMatrix.needsUpdate = true;
    },
    setSockets(next) {
      openSockets.count = replacementSockets.count = 0;
      for (const mark of next ?? []) {
        const mesh = mark.occupied ? replacementSockets : openSockets;
        const centre = pegPositions[mark.pegId]!;
        // A busy socket's ring is brighter and wider, so the difference is not only colour.
        const heat = mark.occupied ? 1 : (mark.heat ?? 1);
        const size = mark.heat === undefined || mark.occupied ? 1 : 0.86 + 0.34 * heat;
        matrix.makeScale(size, size, 1).setPosition(centre.x, centre.y, 0.12);
        mesh.setColorAt(mesh.count, ringTint.setScalar(0.3 + 0.7 * heat));
        mesh.setMatrixAt(mesh.count++, matrix);
      }
      openSockets.instanceColor!.needsUpdate = true;
      replacementSockets.instanceColor!.needsUpdate = true;
      openSockets.instanceMatrix.needsUpdate = true;
      replacementSockets.instanceMatrix.needsUpdate = true;
    },
    motifEvent(event, animate = true) {
      const moving = animate && !options.prefs.reducedMotion;
      collars.read(event, moving);
      if (animate) transfers.read(event);
      if (!moving || (event.kind !== 'contact' && event.kind !== 'house')) return;
      const id = event.pegId;
      if (!hazards[id] || hazards[id] !== event.hazard || guards.has(id) || reversed) return;
      const stroke = hazardStroke(event);
      if (!stroke) return;
      knockPower[id] = stroke;
      knockAge[id] = 0;
    },
    resetMotifs() {
      collars.reset();
      transfers.reset();
    },
    fitMotif: collars.fitMotif,
    setStamps(next) {
      const previous = stamps;
      stamps = next;
      for (const { id } of pegs) if (next.get(id) !== previous.get(id)) placePeg(id);
      refreshPegs();
    },
    setHover(pegIds, part) {
      const peg = pegIds[0] === undefined ? undefined : pegs[pegIds[0]];
      const target = part === 'jackpotPeg' && peg ? jackpotBin(cabinet, peg.x) : null;
      bins.bottom.forEach((bin, i) => bin.label.classList.toggle('jackpot-target', i === target));
      const look = partLook(part ?? undefined);
      const shape = look === 'head' && part ? PEG_JOB[part] : look;
      hoverRings.forEach((hover, i) => {
        const id = part ? pegIds[i] : undefined;
        hover.group.visible = id !== undefined;
        if (id === undefined || !part) return;
        hover.group.position.copy(pegPositions[id]!).setZ(0.12);
        for (const [kind, mesh] of Object.entries(hover.previews)) mesh.visible = kind === shape;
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
    setFieldPreview(preview) {
      clearFieldPreview();
      if (!preview || !pegPositions[preview.pegId]) return;
      const at = pegPositions[preview.pegId]!;
      const hex = preview.colour;
      const add = (geometry: THREE.BufferGeometry, opacity: number, z: number): void => {
        const mesh = new THREE.Mesh(geometry, lit(hex, opacity));
        mesh.position.copy(at).setZ(z);
        mesh.renderOrder = 30;
        fieldPreview.add(mesh);
      };
      const { spec, arrow } = preview.field;
      const radius = len(spec.radius);
      if (spec.coneMinDot === undefined) {
        add(new THREE.CircleGeometry(radius, 64), 0.16, 0.03);
        add(new THREE.RingGeometry(radius - 0.02, radius, 64), 0.7, 0.031);
      } else {
        // The board's y grows downward; the world's grows up.
        const angle = Math.atan2(-arrow.y, arrow.x);
        const half = Math.acos(Math.max(-1, Math.min(1, spec.coneMinDot)));
        const inner = len(spec.innerRadius ?? 0);
        if (inner > 0) add(new THREE.RingGeometry(inner - 0.02, inner, 48), 0.35, 0.03);
        add(
          new THREE.RingGeometry(radius - 0.02, radius, 48, 1, angle - half, half * 2),
          0.75,
          0.031,
        );
      }
      if (preview.kick) {
        const kick = preview.kick;
        const angle = Math.atan2(-kick.y, kick.x);
        const length = capRadius * 4;
        const shaft = new THREE.PlaneGeometry(length, 0.035);
        shaft.translate(length / 2, 0, 0);
        shaft.rotateZ(angle);
        add(shaft, 0.95, 0.034);
        const head = new THREE.CircleGeometry(capRadius * 0.7, 3);
        head.translate(length, 0, 0);
        head.rotateZ(angle);
        add(head, 0.95, 0.034);
      }
    },
    setInspect(pegId, targets = [], colourHex = PALETTE.brass) {
      clearGroup(inspectLines);
      if (pegId === null || !pegPositions[pegId]) {
        inspectRing.visible = false;
        return;
      }
      inspectRing.visible = true;
      inspectRing.position.copy(pegPositions[pegId]!).setZ(0.025);
      inspectRingMat.color.setHex(colourHex);
      for (const targetId of targets) {
        if (targetId === pegId || !pegPositions[targetId]) continue;
        inspectLines.add(makeLinkBar(pegId, targetId, colourHex, 0.72, 0.02));
      }
    },
    update(dt, pull = 0) {
      for (const pulse of jackpotPulses) {
        if (!pulse.mesh.visible) continue;
        pulse.progress = Math.min(1, pulse.progress + dt / 0.32);
        const target = bins.bottom[pulse.bin]!;
        pulse.mesh.position.lerpVectors(pegPositions[pulse.pegId]!, target.centre, pulse.progress);
        pulse.mesh.position.z = crownZ + 0.04;
        if (pulse.progress === 1) {
          pulse.mesh.visible = false;
          target.glow = Math.max(target.glow, 0.65);
        }
      }
      clock += dt;
      if (openSockets.count || replacementSockets.count) {
        const pulse = options.prefs.reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(clock * 4);
        openSockets.material.opacity = replacementSockets.material.opacity = 0.5 + 0.45 * pulse;
      }
      for (const hover of hoverRings) {
        if (!hover.group.visible) continue;
        const beat = options.prefs.reducedMotion ? 1 : 1 + 0.08 * Math.sin(clock * 6);
        hover.ring.scale.setScalar(beat);
      }
      if (inspectRing.visible) {
        const beat = options.prefs.reducedMotion ? 1 : 1 + 0.05 * Math.sin(clock * 5);
        inspectRing.scale.setScalar(beat);
      }
      let pegsDirty = false;
      for (let i = 0; i < pegHeat.length; i++) {
        const knocked = knockAge[i]! < KNOCK_SETTLE;
        const lit = filamentLeft[i]! > 0;
        if (pegHeat[i]! <= 0 && !knocked && !lit && !installing[i]) continue;
        if (installing[i])
          installing[i] = options.prefs.reducedMotion ? 0 : Math.max(0, installing[i]! - dt);
        if (pegHeat[i]! > 0) {
          pegHeat[i] = Math.max(0, pegHeat[i]! - dt * 2.2);
          if (!pegHeat[i]) badges.get(i)?.element.classList.remove('is-struck');
        }
        if (knocked)
          knockAge[i] = options.prefs.reducedMotion
            ? KNOCK_SETTLE
            : Math.min(KNOCK_SETTLE, knockAge[i]! + dt);
        if (lit) {
          filamentLeft[i] = Math.max(0, filamentLeft[i]! - dt);
          if (filamentLeft[i] === 0) filamentSpan[i] = 0;
        }
        placePeg(i);
        pegsDirty = true;
      }
      if (pegsDirty) refreshPegs();
      flares.update(dt, !options.prefs.reducedMotion);
      pegIcons.update(dt, options.prefs.reducedMotion);
      pegMarks.update(dt, options.prefs.reducedMotion);
      collars.update(dt, options.prefs.reducedMotion);
      transfers.update(dt);
      binPulses.update(dt);
      capSettings.update(dt, options.prefs.reducedMotion);
      caseLights.update(dt);
      railInlays.update(dt);

      steeringReflection.value = options.prefs.reducedMotion ? 0 : pull;
      pane.opacity = 0.032 + Math.abs(steeringReflection.value) * 0.042;
      for (const rail of Object.values(rails)) {
        const pressure = Math.max(0, rail === rails.left ? -pull : pull);
        rail.fold.update(dt, options.prefs.reducedMotion);
        rail.glow = Math.max(0, rail.glow - dt * 1.8);
        // Tint the inlay and the reflected light beside it as a PLONK crosses.
        const crossing = Math.min(1, rail.glow * 1.5);
        rail.slot.color.copy(WHITE).lerp(steeringInk, pressure).lerp(rail.colour, crossing);
        rail.haloMaterial.color.copy(steeringInk).lerp(rail.colour, crossing);
        rail.haloMaterial.opacity = Math.max(
          Math.min(1, rail.glow) * 0.6,
          pressure * (options.prefs.flashes ? 0.42 : 0.24),
        );
      }
      for (const slit of Object.values(slits)) {
        if (!slit || slit.glow <= 0) continue;
        slit.glow = Math.max(0, slit.glow - dt * 2.4);
        slit.glowMat.opacity = slit.glow * 0.85;
        slit.glowMesh.scale.set(0.65 + (1 - slit.glow) * 0.7, 0.85 + slit.glow * 0.45, 1);
      }
      // A held bin breathes slowly (about 1.4 s a cycle); reduced motion holds it steady.
      breathClock = held ? breathClock + dt : 0;
      const breath = options.prefs.reducedMotion
        ? 0.6
        : 0.35 + 0.35 * (1 - Math.cos(breathClock * 4.5));
      let moved = false;
      let tinted = 0;
      for (const row of ['top', 'bottom'] as const) {
        for (const bin of bins[row]) {
          if (bin.spring.speed || bin.spring.depth) {
            const depth = bin.spring.advance(dt, options.prefs.reducedMotion);
            const sign = row === 'top' ? 1 : -1;
            const compression = catchCompression(depth, bin.height);
            bin.front.scale.y = 1 - compression;
            bin.front.rotation.x = -sign * depth * 0.74;
            bin.front.position.y =
              bin.centre.y +
              ((sign * bin.height) / 2) * (1 - bin.front.scale.y * Math.cos(bin.front.rotation.x));
            bin.glintY = -sign * depth * 0.65;
            bin.glintTilt = sign * depth * 0.45;
            syncFront(bin);
            moved = true;
          }
          bin.glow = Math.max(0, bin.glow - dt * 1.2);
          const flash = bin.glow * bin.glow;
          tinted =
            writeTint(
              tileOpacity,
              bin.slot,
              Math.min(
                0.72,
                CATCHER_GLASS_OPACITY + flash * 0.28 + (bin.target ? 0.12 : bin.lit ? 0.08 : 0),
              ),
            ) | tinted;
          _binEmissive
            .copy(bin.open ? OPEN_LIGHT : pocketLight)
            .lerp(_binLight.setHex(bin.light), Math.min(1, bin.glow * 1.4));
          tinted = writeColour(mists.instanceColor!, bin.slot, _binEmissive) | tinted;
          tinted =
            writeTint(
              mistOpacity,
              bin.slot,
              Math.min(
                0.62,
                (bin.open ? OPEN_MIST : BIN_MIST_REST) +
                  flash * 0.44 +
                  (bin.target ? 0.14 : bin.lit ? 0.08 : 0) +
                  (bin.held ? 0.16 * breath : 0),
              ),
            ) | tinted;
          if (bin.glow <= 0.02 && bin.label.classList.contains('is-hit')) {
            bin.label.classList.remove('is-hit');
          }
          // Recessed travertine arch interior & chamfered stone bevel catch a warm gallery
          // spotlight in the payout colour when a chip drops inside.
          const markHex = bin.target ? 0xd8b367 : bin.lit ? 0x67b69e : 0x000000;
          const markStrength = bin.target ? 0.42 : bin.lit ? 0.24 : 0;
          _binMark.setHex(markHex).multiplyScalar(markStrength);
          if (bin.galton) _binMark.add(_binLight.setHex(0xffb938).multiplyScalar(0.8 * bin.galton));
          if (bin.held) _binMark.add(_binLight.setHex(bin.light).multiplyScalar(breath));
          _binLight.setHex(bin.light).multiplyScalar(flash * BIN_FLASH);
          _binEmissive.copy(_binMark).add(_binLight);
          tinted = writeEmissive(tileEmissive, bin.slot, _binEmissive, 0.55) | tinted;
          const rim = bin.fronts.geometry.getAttribute('instanceEmissive') as THREE.BufferAttribute;
          if (writeEmissive(rim, bin.arch, _binEmissive, 0.42)) rim.needsUpdate = true;
        }
      }
      if (moved) binFrontsMoved();
      if (tinted) {
        tileOpacity.needsUpdate = true;
        tileEmissive.needsUpdate = true;
        mistOpacity.needsUpdate = true;
        mists.instanceColor!.needsUpdate = true;
      }

      const flip = Math.min(1, backlight * 1.15);
      const reveal = REST_REVEAL + (1 - REST_REVEAL) * flip;
      (etch.material as THREE.MeshBasicMaterial).opacity = ETCH_REST * (1 - 0.92 * reveal);
      shadowCatcherMaterial.opacity = CAST_SHADOW * (1 - 0.6 * reveal);
      cavityShadow.material.opacity = 1 - 0.7 * flip;
      backGlowMaterial.color.copy(DAYLIGHT).lerp(lastExit, flip);
      backGlowMaterial.opacity = reveal * 0.1;
      lightGlass.material.opacity = 0.28 - 0.22 * reveal;
      glassMaterial.emissive.setHex(0x000000);
      glassMaterial.transmission = GLASS_MILK + (0.96 - GLASS_MILK) * reveal;
      glassMaterial.roughness = GLASS_ROUGH * (1 - 0.92 * reveal) + 0.03 * reveal;
      glassMaterial.clearcoat = 0.32 + reveal * 0.58;
      glassMaterial.color.copy(GLASS_TINT).lerp(WHITE, reveal);

      if (idle.visible) {
        // Over a meter zone the shadow becomes a glow of the zone's colour, and beats.
        const beat = idleZone
          ? 0.42 + 0.14 * Math.sin(clock * 12)
          : 0.24 + 0.06 * Math.sin(clock * 2.4);
        idleHaloMaterial.opacity = options.prefs.reducedMotion ? (idleZone ? 0.5 : 0.28) : beat;
        idleHalo.scale.setScalar(idleZone ? 1.5 + 0.25 * (idleCount - 1) : 1);
        if (!options.prefs.reducedMotion) {
          const progress = Math.min(1, (clock % FLIP_PERIOD) / FLIP_TIME);
          const eased = progress * progress * (3 - 2 * progress);
          idleDiscs.forEach((disc, i) => {
            disc.position.y = Math.sin(clock * 1.7 + i * 0.9) * 0.015;
            disc.rotation.y = (Math.floor(clock / FLIP_PERIOD) + eased) * Math.PI * 2;
          });
        }
      }
    },
  };
}

/** A knocked peg's swing: radians per second, decay time, and when it is still again. */
const KNOCK_RATE = 2 * Math.PI * 15;
const KNOCK_DECAY = 0.11;
const KNOCK_SETTLE = 0.6;
/** How much of an open ring's bore its machine fills, in head units. */
const RING_REACH = 0.6;

type PartLook = 'head' | 'split' | 'ring' | 'shard';
const headWidths = Object.fromEntries(
  (Object.keys(PEG_HEADS) as PegJob[]).map((job) => [
    job,
    Math.max(...headOutline(job, HEAD_BORDER).map(([x]) => x)),
  ]),
) as Record<PegJob, number>;
const MAX_DOTS = 3;
const HEAD_JOBS = Object.keys(PEG_HEADS) as PegJob[];
const RARITY_DOTS = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 3 } as const;

/** Every part stands on its job's head, but for two whose rule is a different body. */
function partLook(part: PartId | undefined): Exclude<PartLook, 'shard'> | 'none' {
  if (!part) return 'none';
  if (part === 'chiralBumper') return 'split';
  if (part === 'oneSidedPeg' || part === 'vanishingPointPeg') return 'ring';
  return 'head';
}

/** Notched iron star bezel for Hazards so hostile pegs read immediately against smooth brass. */
function starBezelGeometry(
  points: number,
  outerRadius: number,
  innerRadius: number,
  depth: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = points * 2;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const bevel = outerRadius * 0.04;
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, depth - bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
}
