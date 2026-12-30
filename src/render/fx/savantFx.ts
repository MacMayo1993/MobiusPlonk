import * as THREE from 'three';

/** One continuous handoff from the pocket to the launch rail. */
export function stairPosition(
  from: THREE.Vector3,
  to: THREE.Vector3,
  t: number,
  radius: number,
  out: THREE.Vector3,
) {
  out.lerpVectors(from, to, t);
  out.x += radius * 2.25 * Math.sin(3 * Math.PI * t);
  return out;
}

interface TimedEffect {
  readonly group: THREE.Group;
  readonly materials: readonly THREE.MeshBasicMaterial[];
  readonly baseOpacities: readonly number[];
  readonly duration: number;
  age: number;
  readonly onUpdate?: (t: number) => void;
}

interface TraceBeam {
  readonly stroke: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  age: number;
}

/**
 * Signature glass-plane visual interactions for all Avante Savants (mirroring `miroWeb.ts`).
 * Every Savant draws a trace beam from its Gallery Vitrine card straight to the board and paints
 * a brief, unmistakable geometric figure showing exactly how it altered the drop.
 */
export function createSavantFx(pegRadius: number) {
  const root = new THREE.Group();
  root.name = 'Savant board interactions';
  root.renderOrder = 16;

  const ringGeo = new THREE.RingGeometry(pegRadius * 1.25, pegRadius * 1.56, 32);
  const diamondGeo = new THREE.RingGeometry(pegRadius * 1.35, pegRadius * 1.72, 4);
  const treadGeo = new THREE.BoxGeometry(1, 1, 1);
  const shardGeo = new THREE.CircleGeometry(pegRadius, 3);
  const strokeGeo = new THREE.PlaneGeometry(1, 1);

  const effects: TimedEffect[] = [];
  const traces: TraceBeam[] = [];

  const makeMat = (color: number, opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });

  // A short-lived figure otherwise releases the last reference to its
  // double-sided shader before the next Savant can draw.
  const sample = new THREE.Mesh(strokeGeo, makeMat(0xffffff, 0));
  sample.visible = false;
  root.add(sample);

  const makeSegment = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    thickness: number,
    mat: THREE.MeshBasicMaterial,
    z: number,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(strokeGeo, mat);
    mesh.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, z);
    mesh.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
    mesh.scale.set(Math.max(0.001, Math.hypot(to.x - from.x, to.y - from.y)), thickness, 1);
    return mesh;
  };

  const spawnTrace = (
    card: THREE.Vector3 | undefined,
    target: THREE.Vector3,
    color: number,
    reduced: boolean,
  ): void => {
    if (!card || reduced) return;
    const from = card.clone().setZ(0.36);
    const to = target.clone().setZ(0.36);
    const mat = makeMat(color, 0.84);
    const line = new THREE.Mesh(strokeGeo, mat);
    line.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
    line.scale.set(0.001, pegRadius * 0.2, 1);
    line.visible = false;
    root.add(line);
    traces.push({ stroke: line, material: mat, from, to, age: 0 });
  };

  const addTimed = (
    group: THREE.Group,
    materials: THREE.MeshBasicMaterial[],
    duration: number,
    onUpdate?: (t: number) => void,
  ): void => {
    root.add(group);
    effects.push({
      group,
      materials,
      baseOpacities: materials.map((m) => m.opacity),
      duration,
      age: 0,
      ...(onUpdate ? { onUpdate } : {}),
    });
  };

  return {
    root,

    /** G. de Chirico: metaphysical mirror chord across the center axis onto the mirror peg. */
    chiricoMirror(
      from: THREE.Vector3,
      to: THREE.Vector3,
      card: THREE.Vector3 | undefined,
      reduced: boolean,
    ) {
      const color = 0xe8b468;
      spawnTrace(card, to, color, reduced);
      const group = new THREE.Group();
      const lineMat = makeMat(color, 0.72);
      const ringMat = makeMat(0xffe09e, 0.92);
      const chord = makeSegment(from, to, pegRadius * 0.16, lineMat, 0.026);
      const mid = new THREE.Mesh(diamondGeo, ringMat);
      mid.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, 0.028);
      mid.scale.setScalar(0.55);
      const mirrorRing = new THREE.Mesh(diamondGeo, ringMat);
      mirrorRing.position.set(to.x, to.y, 0.028);
      group.add(chord, mid, mirrorRing);
      addTimed(group, [lineMat, ringMat], 0.85, (t) => {
        if (!reduced)
          mirrorRing.scale.setScalar(0.95 + 0.35 * Math.sin(Math.min(1, t * 2) * Math.PI));
      });
    },

    /** Euclid: compass-and-straightedge reverse proof walking backwards along `points`. */
    euclidProof(
      points: readonly THREE.Vector3[],
      color: number,
      card: THREE.Vector3 | undefined,
      reduced: boolean,
    ) {
      if (!points.length) return;
      spawnTrace(card, points[0]!, color, reduced);
      const group = new THREE.Group();
      const ringMat = makeMat(color, 0.92);
      const lineMat = makeMat(0xfff1c8, 0.78);
      const rings: THREE.Mesh[] = [];
      const segments: { mesh: THREE.Mesh; fullLen: number }[] = [];
      points.forEach((pt, idx) => {
        const r = new THREE.Mesh(ringGeo, ringMat);
        r.position.set(pt.x, pt.y, 0.028);
        group.add(r);
        rings.push(r);
        if (idx > 0) {
          const prev = points[idx - 1]!;
          const seg = makeSegment(prev, pt, pegRadius * 0.19, lineMat, 0.026);
          group.add(seg);
          segments.push({ mesh: seg, fullLen: seg.scale.x });
        }
      });
      addTimed(group, [ringMat, lineMat], 1.15, (t) => {
        if (reduced) return;
        const progress = t * (segments.length + 1) * 1.45;
        segments.forEach((seg, idx) => {
          const k = Math.max(0.001, Math.min(1, progress - idx));
          seg.mesh.scale.x = seg.fullLen * k;
        });
        rings.forEach((r, idx) => {
          const pulse = Math.max(0, 1 - Math.abs(progress - idx) * 1.6);
          r.scale.setScalar(1 + pulse * 0.3);
        });
      });
    },

    /** Salvador Dalí: twin golden-amber splash arcs spilling sideways into adjacent bins. */
    daliSplash(
      centre: THREE.Vector3,
      targets: readonly THREE.Vector3[],
      card: THREE.Vector3 | undefined,
      reduced: boolean,
    ) {
      if (!targets.length) return;
      const color = 0xf2be54;
      spawnTrace(card, centre, color, reduced);
      const group = new THREE.Group();
      const arcMat = makeMat(color, 0.88);
      const ringMat = makeMat(0xffe6a0, 0.9);
      const rings: THREE.Mesh[] = [];
      const dir = centre.y > 0 ? -1 : 1;
      for (const target of targets) {
        const steps = 6;
        let prev = centre.clone();
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const next = new THREE.Vector3(
            THREE.MathUtils.lerp(centre.x, target.x, u),
            THREE.MathUtils.lerp(centre.y, target.y, u) + Math.sin(u * Math.PI) * 0.42 * dir,
            0.03,
          );
          group.add(makeSegment(prev, next, pegRadius * 0.22, arcMat, 0.03));
          prev = next;
        }
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(target.x, target.y, 0.032);
        ring.scale.setScalar(1.35);
        group.add(ring);
        rings.push(ring);
      }
      addTimed(group, [arcMat, ringMat], 0.95, (t) => {
        if (!reduced) {
          for (const r of rings) r.scale.setScalar(1.1 + t * 0.75);
        }
      });
    },

    /** M.C. Escher: impossible vertical tessellation corridor warping from bin back to top. */
    escherWarp(
      from: THREE.Vector3,
      to: THREE.Vector3,
      card: THREE.Vector3 | undefined,
      reduced: boolean,
    ) {
      const color = 0x9eb8e8;
      spawnTrace(card, from, color, reduced);
      const group = new THREE.Group();
      const railMat = makeMat(0x4d8fee, 0.87);
      const ringMat = makeMat(0xffefba, 1);
      group.renderOrder = 42;
      // The stairs climb over the occupied board, above its smoked glass.
      railMat.depthTest = ringMat.depthTest = false;
      ringMat.color.multiplyScalar(1.65);
      const exitRing = new THREE.Mesh(ringGeo, ringMat);
      exitRing.position.set(from.x, from.y, 0.03);
      const entryRing = new THREE.Mesh(ringGeo, ringMat);
      entryRing.position.set(to.x, to.y, 0.03);
      group.add(exitRing, entryRing);
      // Each turn reverses the apparent perspective of the next flight.
      const stairs: THREE.Group[] = [];
      const half = pegRadius * 2;
      for (let i = 1; i < 18; i++) {
        const step = new THREE.Group();
        step.renderOrder = 42;
        stairPosition(from, to, i / 18, pegRadius, step.position).z = 0.17;
        const turn = Math.cos((i * Math.PI) / 6);
        step.rotation.z = turn * 0.32;
        const tread = new THREE.Mesh(treadGeo, railMat);
        tread.scale.set(2 * half, half * 0.43, 0.027);
        const edge = new THREE.Mesh(strokeGeo, ringMat);
        edge.renderOrder = 1;
        edge.scale.set(2 * half, half * 0.14, 1);
        edge.position.set(0, half * 0.19, 0.016);
        step.add(tread, edge);
        group.add(step);
        stairs.push(step);
      }
      addTimed(group, [railMat, ringMat], card ? 0.72 : 1.05, (t) => {
        if (!reduced) {
          const progress = THREE.MathUtils.smoothstep(t, 0, card ? 0.62 : 0.65);
          stairs.forEach((step, i) => {
            step.visible = progress * 18 + 3 >= i;
            step.scale.x = 0.72 + 0.44 * Math.max(0, 1 - Math.abs(i - 18 * progress) / 4);
          });
          exitRing.scale.setScalar(1 + t * 0.7);
          entryRing.scale.setScalar(1.6 - t * 0.55);
        }
      });
    },

    /** René Magritte: surreal split-face bloom cleaving into blue-down and red-up twins. */
    magritteTwin(at: THREE.Vector3, card: THREE.Vector3 | undefined, reduced: boolean) {
      spawnTrace(card, at, 0x9bd2f2, reduced);
      const group = new THREE.Group();
      const blueMat = makeMat(0x6da8d9, 0.92);
      const redMat = makeMat(0xd9815e, 0.92);
      const blueRing = new THREE.Mesh(ringGeo, blueMat);
      blueRing.position.set(at.x, at.y - pegRadius * 0.65, 0.03);
      const redRing = new THREE.Mesh(ringGeo, redMat);
      redRing.position.set(at.x, at.y + pegRadius * 0.65, 0.03);
      const downSeg = makeSegment(
        at,
        new THREE.Vector3(at.x, at.y - 0.58, 0.03),
        pegRadius * 0.2,
        blueMat,
        0.03,
      );
      const upSeg = makeSegment(
        at,
        new THREE.Vector3(at.x, at.y + 0.58, 0.03),
        pegRadius * 0.2,
        redMat,
        0.03,
      );
      group.add(blueRing, redRing, downSeg, upSeg);
      const glass = makeMat(0xcdf4ff, 0.95);
      glass.color.multiplyScalar(1.8);
      glass.depthTest = false;
      group.renderOrder = 42;
      const shards = Array.from({ length: 8 }, (_, i) => {
        const shard = new THREE.Mesh(shardGeo, glass);
        shard.position.set(at.x, at.y, 0.17);
        shard.scale.set(0.49, 1.17, 1);
        shard.rotation.z = (i * Math.PI) / 4;
        shard.visible = false;
        group.add(shard);
        return shard;
      });
      addTimed(group, [blueMat, redMat, glass], card ? 0.46 : 0.84, (t) => {
        if (!reduced) {
          for (const [i, shard] of shards.entries()) {
            const angle = (i * Math.PI) / 4;
            const distance = pegRadius * (1.7 + 5 * t);
            shard.visible = true;
            shard.position.set(
              at.x + distance * Math.cos(angle),
              at.y + distance * Math.sin(angle),
              0.17,
            );
            shard.rotation.set(0, t * 3 + i * 0.41, angle + t * 2);
          }
          blueRing.position.y = at.y - pegRadius * (0.65 + t * 2.2);
          redRing.position.y = at.y + pegRadius * (0.65 + t * 2.2);
          blueRing.scale.setScalar(1 + t * 0.45);
          redRing.scale.setScalar(1 + t * 0.45);
        }
      });
    },

    /** August Möbius: glowing figure-8 infinity lemniscate across the cabinet's central twist. */
    mobiusLoop(
      centre: THREE.Vector3,
      span: number,
      card: THREE.Vector3 | undefined,
      reduced: boolean,
    ) {
      spawnTrace(card, centre, 0xffd26a, reduced);
      const group = new THREE.Group();
      const blueMat = makeMat(0x6da8d9, 0.88);
      const redMat = makeMat(0xd9815e, 0.88);
      const goldMat = makeMat(0xffd26a, 0.95);
      const rx = span * 0.26;
      const ry = span * 0.14;
      const steps = 28;
      let prev: THREE.Vector3 | null = null;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const denom = 1 + Math.sin(a) * Math.sin(a);
        const px = centre.x + (rx * Math.cos(a)) / denom;
        const py = centre.y + (ry * Math.sin(a) * Math.cos(a) * 1.45) / denom;
        const pt = new THREE.Vector3(px, py, 0.032);
        if (prev) {
          const mat = pt.x < centre.x ? blueMat : redMat;
          group.add(makeSegment(prev, pt, pegRadius * 0.22, mat, 0.032));
        }
        prev = pt;
      }
      const knot = new THREE.Mesh(diamondGeo, goldMat);
      knot.position.set(centre.x, centre.y, 0.034);
      knot.scale.setScalar(0.85);
      group.add(knot);
      addTimed(group, [blueMat, redMat, goldMat], 1.1, (t) => {
        if (!reduced) {
          const s = 0.9 + 0.18 * Math.sin(t * Math.PI);
          group.scale.setScalar(s);
          group.position.set(centre.x * (1 - s), centre.y * (1 - s), 0);
        }
      });
    },

    /** Francis Galton: probability fork branches splitting left & right from the peg. */
    galtonFork(at: THREE.Vector3, card: THREE.Vector3 | undefined, reduced: boolean) {
      const color = 0xf4d27a;
      spawnTrace(card, at, color, reduced);
      const group = new THREE.Group();
      const mat = makeMat(0xffd468, 0.98);
      mat.color.multiplyScalar(1.5);
      group.position.z = 0.14;
      const left = new THREE.Vector3(at.x - 0.44, at.y - 0.36, 0.03);
      const right = new THREE.Vector3(at.x + 0.44, at.y - 0.36, 0.03);
      group.add(
        makeSegment(at, left, pegRadius * 0.29, mat, 0.03),
        makeSegment(at, right, pegRadius * 0.29, mat, 0.03),
      );
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(at.x, at.y, 0.032);
      group.add(ring);
      const tips: THREE.Mesh[] = [];
      for (const node of [left, right])
        for (const dx of [-0.21, 0.21]) {
          const end = new THREE.Vector3(node.x + dx, node.y - 0.25, 0.17);
          const arm = makeSegment(node, end, pegRadius * 0.22, mat, 0.17);
          const tip = new THREE.Mesh(diamondGeo, mat);
          tip.scale.setScalar(0.42);
          tip.position.copy(end);
          group.add(arm, tip);
          tips.push(arm, tip);
        }
      addTimed(group, [mat], card ? 0.46 : 0.86, (t) => {
        if (!reduced) {
          ring.scale.setScalar(1 + t * 0.85);
          for (const [i, tip] of tips.entries()) tip.visible = t >= (i % 2 ? 0.28 : 0.14);
        }
      });
    },

    /** Francis Galton: golden center-slot bell highlight on closing multiplier. */
    galtonBell(bins: readonly THREE.Vector3[], card: THREE.Vector3 | undefined, reduced: boolean) {
      if (!bins.length) return;
      const color = 0xffd26a;
      spawnTrace(card, bins[0]!, color, reduced);
      const group = new THREE.Group();
      const mat = makeMat(color, 0.92);
      const rings: THREE.Mesh[] = [];
      for (const b of bins) {
        const ring = new THREE.Mesh(ringGeo, mat);
        ring.position.set(b.x, b.y, 0.034);
        ring.scale.setScalar(1.45);
        group.add(ring);
        rings.push(ring);
      }
      addTimed(group, [mat], 1.15, (t) => {
        if (!reduced) {
          for (const r of rings) r.scale.setScalar(1.25 + t * 0.65);
        }
      });
    },

    update(dt: number) {
      for (let i = effects.length - 1; i >= 0; i--) {
        const fx = effects[i]!;
        fx.age += dt;
        const t = Math.min(1, fx.age / fx.duration);
        if (t >= 1) {
          root.remove(fx.group);
          for (const m of fx.materials) m.dispose();
          effects.splice(i, 1);
          continue;
        }
        fx.onUpdate?.(t);
        const fade = 1 - t * t;
        fx.materials.forEach((m, idx) => {
          m.opacity = fx.baseOpacities[idx]! * fade;
        });
      }
      for (let i = traces.length - 1; i >= 0; i--) {
        const trace = traces[i]!;
        trace.age += dt / 0.38;
        if (trace.age >= 1) {
          root.remove(trace.stroke);
          trace.material.dispose();
          traces.splice(i, 1);
          continue;
        }
        const head = Math.min(1, trace.age * 1.5);
        const tail = Math.max(0, trace.age * 1.5 - 0.5);
        trace.stroke.visible = true;
        trace.stroke.position.lerpVectors(trace.from, trace.to, (head + tail) / 2);
        trace.stroke.scale.x = Math.max(0.001, trace.from.distanceTo(trace.to) * (head - tail));
      }
    },

    clear() {
      for (const fx of effects) {
        root.remove(fx.group);
        for (const m of fx.materials) m.dispose();
      }
      effects.length = 0;
      for (const trace of traces) {
        root.remove(trace.stroke);
        trace.material.dispose();
      }
      traces.length = 0;
    },
  };
}
