import * as THREE from 'three';

/** Ink rings and hairlines stay on the glass for the drop. Only a new link draws from the card. */
export function createMiroWeb(pegRadius: number) {
  const root = new THREE.Group();
  root.name = 'Miró constellation';
  root.renderOrder = 16;
  const ringGeometry = new THREE.RingGeometry(pegRadius * 1.28, pegRadius * 1.57, 36);
  const strokeGeometry = new THREE.PlaneGeometry(1, 1);
  const ink = (opacity: number) =>
    new THREE.MeshBasicMaterial({
      color: 0xffca56,
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    });
  const threadInk = ink(0.65);
  const traceInk = ink(0.8);
  const nodes = new Map<
    number,
    { ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; pulse: number }
  >();
  const traces: { stroke: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; age: number }[] = [];

  function stroke(from: THREE.Vector3, to: THREE.Vector3, material: THREE.MeshBasicMaterial) {
    const mesh = new THREE.Mesh(strokeGeometry, material);
    mesh.position.copy(from);
    mesh.rotation.z = Math.atan2(to.y - from.y, to.x - from.x);
    mesh.scale.set(Math.hypot(to.x - from.x, to.y - from.y), pegRadius * 0.18, 1);
    root.add(mesh);
    return mesh;
  }

  return {
    root,
    link(id: number, peg: THREE.Vector3, card: THREE.Vector3 | undefined, reduced: boolean) {
      if (nodes.has(id)) return;
      const ring = new THREE.Mesh(ringGeometry, ink(0.86));
      ring.position.copy(peg).setZ(0.024);
      let nearest: THREE.Vector3 | undefined;
      for (const node of nodes.values()) {
        const at = node.ring.position;
        if (!nearest || at.distanceToSquared(peg) < nearest.distanceToSquared(peg)) nearest = at;
      }
      if (nearest) {
        const line = stroke(nearest, ring.position, threadInk);
        line.position.lerp(ring.position, 0.5);
        line.position.z -= 0.002;
      }
      root.add(ring);
      nodes.set(id, { ring, pulse: 0 });
      if (card && !reduced) {
        const from = card.clone();
        const to = ring.position.clone();
        // Draw on the front glass so the path can cross the catcher fascia.
        from.z = to.z = 0.36;
        const line = stroke(from, to, traceInk);
        line.visible = false;
        traces.push({ stroke: line, from, to, age: 0 });
      }
    },
    fire(id: number, reduced: boolean) {
      const node = nodes.get(id);
      if (node && !reduced) node.pulse = 1;
    },
    update(dt: number) {
      for (const node of nodes.values()) {
        if (!node.pulse) continue;
        node.pulse = Math.max(0, node.pulse - dt * 3);
        node.ring.scale.setScalar(1 + node.pulse * 0.32);
        node.ring.material.opacity = 0.86 + node.pulse * 0.14;
      }
      for (let i = traces.length - 1; i >= 0; i--) {
        const trace = traces[i]!;
        trace.age += dt / 0.42;
        if (trace.age >= 1) {
          root.remove(trace.stroke);
          traces.splice(i, 1);
          continue;
        }
        const head = Math.min(1, trace.age * 1.5);
        const tail = Math.max(0, trace.age * 1.5 - 0.5);
        trace.stroke.visible = true;
        trace.stroke.position.lerpVectors(trace.from, trace.to, (head + tail) / 2);
        trace.stroke.scale.x = trace.from.distanceTo(trace.to) * (head - tail);
      }
    },
    clear() {
      for (const node of nodes.values()) node.ring.material.dispose();
      root.clear();
      nodes.clear();
      traces.length = 0;
    },
  };
}
