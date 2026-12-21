import * as THREE from 'three';
import { INLAYS } from '../../art/pegInlays.ts';
import { ABSTRACT_TURN, DIES, dieArcs, type Die, type PegMotif } from '../../art/motif.ts';
import type { LedgerEvent, StampId } from '../../core/index.ts';
import { TintedPegInstances } from '../pegInstances.ts';

// One shared strip sampled across the machining profile. Green is roughness,
// blue is metalness. The two raised rims are polished, the seat holds enamel.
function finishMap() {
  const data = new Uint8Array(128 * 4);
  for (let i = 0; i < 128; i++) {
    const t = (i + 0.5) / 128;
    const enamel = t > 0.3 && t < 0.78;
    const grain = 5 * Math.cos(41 * i) + 8 * Math.sin(7 * i);
    data.set([0, enamel ? 76 : 99 + grain, enamel ? 111 : 237, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, 1, 128);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Paint the strip once at creation time. The modulo carries a cut across
// the join in the ring, including the garnet at three o'clock.
function inlayRows(die: Die, width: number, enamel: THREE.Color) {
  const cuts = INLAYS[die].map(({ colour, points }) => ({ tone: new THREE.Color(colour), points }));
  const row = new Array<THREE.Color>(width);
  const crossings: number[] = [];
  return (v: number) => {
    row.fill(enamel);
    for (const { tone, points } of cuts) {
      crossings.length = 0;
      let [a, b] = points.at(-1)!;
      for (const [c, d] of points) {
        if ((b <= v && v < d) || (d <= v && v < b))
          crossings.push(a + ((c - a) * (v - b)) / (d - b));
        a = c;
        b = d;
      }
      crossings.sort((l, r) => l - r);
      for (let i = 0; i < crossings.length; i += 2) {
        const start = Math.ceil((crossings[i]! * width) / 360 - 0.5);
        const end = Math.ceil((crossings[i + 1]! * width) / 360 - 0.5);
        for (let x = start; x < end; x++) row[(x + width) % width] = tone;
      }
    }
    return row;
  };
}

// Arc length runs across the texture, distance from the bore runs up it.
// Filter the dark grooves together with their bevels as they get smaller than
// a pixel. Interpolating bright vertex colours on those thin facets can put
// a sample outside the metal and leave coloured specks at phone resolution.
function caseFinish(die: Die) {
  const { metal, inlay } = DIES[die];
  const brass = new THREE.Color(metal);
  const enamel = new THREE.Color(inlay);
  const well = new THREE.Color(0x281f16);
  const ramp: [number, THREE.Color, number][] = [
    [0, well, 1],
    [0.13, brass, 0.42],
    [0.21, brass, 1.1],
    [0.265, well, 1],
    [0.3, enamel, 0.78],
    [0.78, well, 1],
    [0.82, brass, 1.1],
    [0.9, brass, 0.97],
    [0.97, brass, 0.42],
    [1, well, 1],
  ];
  const width = 256,
    height = 64;
  const data = new Uint8Array(width * height * 4);
  const paint = inlayRows(die, width, enamel);
  const base = new THREE.Color();
  const ink = new THREE.Color();
  const stop = (i: number) => {
    const [, tone, strength] = ramp[i]!;
    return tone.clone().multiplyScalar(strength);
  };
  for (let y = 0; y < height; y++) {
    const t = (y + 0.5) / height;
    const across = (t - 0.3) / 0.48;
    const row = across >= 0 && across < 1 ? paint(across) : null;
    const sheen = row ? 0.85 + 0.25 * Math.sin(across * Math.PI) : 1;
    if (!row) {
      const i = ramp.findIndex(([v]) => v > t);
      const from = ramp[i - 1]![0];
      base.lerpColors(stop(i - 1), stop(i), (t - from) / (ramp[i]![0] - from));
    }
    for (let x = 0; x < width; x++) {
      const hairline = Math.sin(35 * y + x * 0.05) * 0.03 + Math.sin(71 * y + 61 * x) * 0.024;
      const cut =
        die === 'renaissance' && t > 0.38 && t < 0.71
          ? 0.14 * Math.cos((2 * Math.PI * 48 * x) / width)
          : 0;
      ink.copy(row?.[x] ?? base).multiplyScalar(sheen * (1 + hairline + cut));
      // The two rivets occupy the wide shoulders of the diamond. They rotate
      // with the case and are still legible in a paused or reduced-motion drop.
      if (die === 'abstract') {
        const dx = (((x + 0.5) % (width / 2)) - width / 4) / (width * 0.02);
        const dy = (t - 0.54) / 0.15;
        const d = dx * dx + dy * dy;
        if (d < 1.55) ink.copy(d < 1 ? brass : well).multiplyScalar(d < 1 ? 1.54 + 0.55 * dy : 0.7);
      }
      ink.convertLinearToSRGB();
      const k = (y * width + x) * 4;
      data[k] = Math.round(255 * Math.min(1, ink.r));
      data[k + 1] = Math.round(255 * Math.min(1, ink.g));
      data[k + 2] = Math.round(255 * Math.min(1, ink.b));
      data[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Rotate through the middle of the enamel. Pivoting at the glass would swing
// the visible lip sideways relative to the fixed centre of the post.
const PIVOT = 0.16;

/** Revolve the stepped section from the dark bore out to the chamfer and
 * down to the foot. The hole is round even in a non-circular case. */
function collarGeometry(die: Die, radius: number) {
  const spec = DIES[die];
  // Position across the band, height and position on the finish strip.
  const profile: [number, number, number][] = [
    [0, 0, 0],
    [0.01, 0.153, 0.08],
    [0.11, 0.212, 0.17],
    [0.21, 0.201, 0.23],
    [0.26, 0.145, 0.31],
    [0.36, 0.15, 0.42],
    [0.53, 0.173, 0.55],
    [0.68, 0.145, 0.68],
    [0.74, 0.164, 0.745],
    [0.79, 0.208, 0.805],
    [0.91, 0.187, 0.885],
    [0.985, 0.11, 0.96],
    [1, 0, 1],
  ];
  const verts: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const stride = profile.length;
  for (const arc of dieArcs(die)) {
    const first = verts.length / 3;
    for (const [i, a] of arc.entries()) {
      const x = Math.cos(a),
        y = Math.sin(a);
      const outer = spec.radius(a);
      const bore = die === 'minimalist' || die === 'broken' ? 0.59 : 0.535;
      for (const [j, [u, z, v]] of profile.entries()) {
        const r = bore + (outer - bore) * u;
        verts.push(r * x, r * y, z - PIVOT);
        uv.push(i / spec.steps, v);
        if (i && j) {
          const k = first + i * stride + j;
          triangles.push(k - stride - 1, k - stride, k, k - stride - 1, k, k - 1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.scale(radius, radius, radius);
  geometry.computeVertexNormals();
  return geometry;
}

const DURATION = 0.36;
const TURN_TIME = 0.24;

// Motion of the metal alone, in radians. Keep the cap engraving readable.
// X/Y rock the physical bevel through the light. Z turns the enamel around
// the post. All but the Abstract latch return to the original registration.
function strikePose(pose: THREE.Euler, die: Die, t: number, latch: number) {
  if (t >= 1) return pose.set(0, 0, latch);
  const phase = Math.PI * t;
  const pulse = Math.sin(phase);
  const swing = Math.sin(2 * phase);
  switch (die) {
    case 'euclidean': {
      // A short, stiff torsion spring with a diminishing backswing.
      const kick = Math.sin(4 * phase) * (1 - t) ** 3;
      return pose.set(0.15 * kick, 0, -0.48 * kick);
    }
    case 'abstract':
      // Only the first payment advances the pins. Later hits kick the stop.
      return pose.set(0, 0.11 * pulse, latch + 0.16 * swing * (1 - t));
    case 'surreal':
      // The oval rolls around both axes like a gimbal.
      return pose.set(
        0.18 * pulse * Math.cos(2 * phase),
        0.18 * pulse * swing,
        0.68 * swing * (1 - t),
      );
    case 'renaissance': {
      // Index one garnet clockwise. The six identical sectors line up again
      // at sixty degrees, with a small recoil as the ratchet catches.
      const index = 1 - (1 - t) ** 3 + 0.1 * pulse ** 2;
      return pose.set(0.09 * pulse, 0, (-Math.PI / 3) * index);
    }
    case 'fractal':
      // The original and the copy kick in opposite directions.
      return pose.set(0, 0.14 * swing, 0.44 * swing * (1 - 0.32 * t));
    case 'broken':
      // The two halves spring loose on the first touch, then stay spent.
      return pose.set(0.16 * swing * (1 - t), 0, -0.91 * swing * (1 - t) ** 2);
    case 'minimalist':
      // An unbroken ring tips once at settlement.
      return pose.set(-0.14 * pulse ** 2, 0, 0);
  }
}

/** One instanced batch per visible outline, shared shader and finish map. Resting
 * sockets cost no per-frame matrix writes, even on a fully equipped board. */
export function createMotifCollars(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  boardWidth: number,
) {
  const root = new THREE.Group();
  const meshes: THREE.InstancedMesh[] = [];
  const finish = finishMap();
  const radius = capRadius * 2.42;
  const halfWidths = new Map<Die, number>();
  const fit = new Float32Array(positions.length).fill(1);
  const reach = new Float32Array(positions.length).fill(radius);
  const batches = new Map<Die, TintedPegInstances>();
  const colour = new THREE.Color();
  // Auto-quality trades the clear lacquer, the costliest lobe in three's
  // standard lighting, for the same metal without it. Both share the textures.
  const lacquered: THREE.Material[] = [];
  const plain: THREE.Material[] = [];
  for (const die of Object.keys(DIES) as Die[]) {
    const surface = {
      map: caseFinish(die),
      metalness: 1,
      roughness: 1,
      metalnessMap: finish,
      roughnessMap: finish,
      envMapIntensity: 1.26,
    };
    const material = new THREE.MeshPhysicalMaterial({
      ...surface,
      clearcoat: 0.33,
      clearcoatRoughness: 0.225,
    });
    lacquered.push(material);
    plain.push(new THREE.MeshStandardMaterial(surface));
    const geometry = collarGeometry(die, radius);
    // Reserve the swept radius including the thickness of the tilted lip.
    // Compute this once, before the phone layout widens the geometry.
    const vertices = geometry.getAttribute('position');
    let sweep = 0;
    for (let i = 0; i < vertices.count; i++)
      sweep = Math.max(sweep, Math.hypot(vertices.getX(i), vertices.getY(i), vertices.getZ(i)));
    halfWidths.set(die, sweep);
    const mesh = new THREE.InstancedMesh(geometry, material, positions.length);
    mesh.name = 'motif-' + die;
    // Tinted from the start: warm-up builds the instance-colour variant the first strike uses.
    batches.set(die, new TintedPegInstances(mesh));
    meshes.push(mesh);
    root.add(mesh);
  }
  // Changing `clearcoat` would rebuild the shader mid-drop. Swap materials instead, and
  // keep one hidden batch in the plain finish so start-up compiles its shader too: same
  // instancing, instance colour and attributes as the visible batches.
  const warmPlain = new THREE.InstancedMesh(meshes[0]!.geometry, plain[0]!, 1);
  warmPlain.name = 'motif-plain-warm-up';
  warmPlain.setColorAt(0, colour);
  warmPlain.visible = false;
  root.add(warmPlain);
  function setLacquer(on: boolean) {
    meshes.forEach((mesh, i) => {
      mesh.material = (on ? lacquered : plain)[i]!;
    });
  }

  const sockets: (PegMotif | undefined)[] = [];
  const spent = new Set<number>();
  const moving = new Set<number>();
  const age = new Float32Array(positions.length);
  const turn = new Float32Array(positions.length);
  const matrix = new THREE.Matrix4();
  const pose = new THREE.Euler();
  const size = new THREE.Vector3();
  const shape = (id: number, stamp: PegMotif): Die =>
    stamp === 'minimalist' && spent.has(id) ? 'broken' : stamp;

  function place(id: number, fitted = 1) {
    const stamp = sockets[id]!;
    const die = shape(id, stamp);
    const batch = batches.get(die)!;
    const p = positions[id]!;
    const t = age[id]! / DURATION;
    const beat = t >= 1 ? 0 : Math.sin(Math.PI * t * (stamp === 'fractal' ? 2 : 1)) ** 2;
    const angle = stamp === 'abstract' ? ABSTRACT_TURN * (1 - (1 - turn[id]!) ** 3) : 0;
    // The actual engraved rim descends over the post, then turns into its stop.
    // Only the preview calls place with an unfinished pose.
    const travel = 1 - fitted;
    const height = travel * travel * (3 - 2 * travel);
    const reveal = Math.min(1, 0.001 + fitted * 3);
    const scale = fit[id]! * reveal;
    strikePose(pose, die, t, angle);
    pose.x += 0.58 * height;
    pose.z += Math.PI * 0.57 * height;
    matrix.makeRotationFromEuler(pose);
    // The rim rides up the post just enough to keep its low edge above the glass.
    const lift = reach[id]! * Math.hypot(matrix.elements[2], matrix.elements[6]);
    matrix.scale(size.set(scale, scale, reveal));
    matrix.setPosition(
      p.x,
      p.y + radius * 2.4 * height,
      radius * (PIVOT + 4 * height) + 0.007 + lift + 0.009 * beat,
    );
    batch.set(id, matrix);
    batch.color(
      id,
      colour.setScalar(1 + beat * 0.85 - (stamp === 'abstract' ? 0.34 * turn[id]! : 0)),
    );
  }

  function set(id: number, stamp: StampId | undefined, scale = 1, faceScale = 1) {
    const next = stamp === 'nonEuclidean' ? undefined : stamp;
    const previous = sockets[id];
    if (previous === next) {
      if (
        next &&
        (fit[id] !== Math.fround(scale) || reach[id] !== Math.fround(radius * scale * faceScale))
      ) {
        fit[id] = scale;
        reach[id] = radius * scale * faceScale;
        place(id);
      }
      return;
    }
    fit[id] = scale;
    reach[id] = radius * scale * faceScale;
    if (previous) batches.get(shape(id, previous))!.set(id, null);
    moving.delete(id);
    spent.delete(id);
    sockets[id] = next;
    age[id] = DURATION;
    turn[id] = 0;
    if (next) place(id);
  }

  function activate(id: number, animate: boolean) {
    const stamp = sockets[id];
    if (!stamp) return;
    // Simultaneous chips share one stroke. Never rewind an in-flight latch
    // or jerk the rim back to zero while another chip is crossing the post.
    if (animate && moving.has(id)) return;
    if (stamp === 'abstract') {
      spent.add(id);
      if (!animate) turn[id] = 1;
    }
    age[id] = animate ? 0 : DURATION;
    if (animate) moving.add(id);
    else moving.delete(id);
    place(id);
  }

  function read(event: LedgerEvent, animate: boolean) {
    if (event.kind === 'contact') {
      const id = event.pegId;
      // Minimalist pays on a miss. Even a pass-through records a touch in the simulation.
      if (sockets[id] === 'minimalist' && !spent.has(id)) {
        batches.get('minimalist')!.set(id, null);
        spent.add(id);
        activate(id, animate);
      } else if (event.stamp && event.stamp === sockets[id]) {
        // A pass-through can leave Fractal with no score or cash to copy.
        if (event.stamp === 'fractal' && !event.ops.length && !event.cash) return;
        activate(id, animate);
      }
    } else if (event.kind === 'stamp') {
      // Untouched at settlement. The ring stays intact.
      activate(event.pegId, animate);
    } else if (event.kind === 'relic' && event.relic === 'savantEuclid') {
      // Euclid resolves motifs again, but his proof is not a physical touch.
      for (const id of event.proofPegs ?? []) {
        if (sockets[id] !== 'minimalist') activate(id, animate);
      }
    }
  }

  function update(dt: number, still: boolean) {
    for (const id of moving) {
      age[id] = still ? DURATION : age[id]! + dt;
      if (sockets[id] === 'abstract')
        turn[id] = still ? 1 : Math.min(1, turn[id]! + dt / TURN_TIME);
      place(id);
      if (age[id]! >= DURATION) moving.delete(id);
    }
  }

  function reset() {
    update(0, true);
    for (const id of spent) {
      if (sockets[id] === 'minimalist') batches.get('broken')!.set(id, null);
      turn[id] = 0;
      spent.delete(id);
      place(id);
    }
  }
  // Scale the whole assembly at the rails, so the bore stays round and the
  // face, rank teeth and surround keep the same clearance as the centre pegs.
  function railFit(id: number, stamp: StampId, scale: number, faceScale: number) {
    if (stamp === 'nonEuclidean') return 1;
    const room = boardWidth / 2 - Math.abs(positions[id]!.x) - 0.008;
    return Math.min(1, room / (halfWidths.get(stamp)! * scale * faceScale));
  }

  return {
    root,
    meshes,
    /** Both finishes, so a shader patch reaches whichever one is showing. */
    materials: [...lacquered, ...plain],
    setLacquer,
    set,
    fitMotif(id: number, progress: number) {
      if (sockets[id]) place(id, progress);
    },
    read,
    reset,
    update,
    railFit,
  };
}
