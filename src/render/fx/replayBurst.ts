import * as THREE from 'three';

/** A small fan of cut-metal sparks, sampled directly at the age of the strike.
 * The same frame is visible when paused, played slowly, or scrubbed backwards. */
export function createReplayBurst() {
  const star = new THREE.Shape();
  star.moveTo(1, 0);
  for (let i = 1; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const r = i % 2 ? 0.21 : 1;
    star.lineTo(r * Math.cos(angle), r * Math.sin(angle));
  }
  star.closePath();
  const mesh = new THREE.InstancedMesh(
    new THREE.ShapeGeometry(star),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    24,
  );
  mesh.name = 'Replay strike glints';
  mesh.renderOrder = 48;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const transform = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const ink = new THREE.Color();
  const pearl = new THREE.Color(0xfff6dc);
  return {
    mesh,
    show(at: THREE.Vector3, seconds: number, colour: number, bright: boolean, inward: boolean) {
      const age = seconds / (bright ? 0.52 : 0.34);
      if (age >= 1) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mesh.position.set(at.x, at.y, 0.16);
      mesh.count = bright ? 24 : 10;
      mesh.material.opacity = 1 - age * age;
      const t = inward ? (1 - age) ** 2 : 1 - (1 - age) ** 2;
      for (let i = 0; i < mesh.count; i++) {
        const angle = i * 2.39996 + 0.2;
        const spread = ((i * 17) % 23) / 23;
        const r = 0.19 + (0.15 + 0.25 * spread) * (bright ? 1.45 : 1) * (0.23 + 0.77 * t);
        const size = (bright ? 0.026 : 0.019) * (0.65 + 0.6 * spread) * (1 - 0.55 * age);
        const ray = i % 3 !== 0;
        transform.makeRotationZ(ray ? angle : age * 1.2);
        transform.scale(
          scale.set(ray ? size * (3.5 - 2.5 * age) : size * 1.4, ray ? size * 0.54 : size * 1.4, 1),
        );
        transform.setPosition(r * Math.cos(angle), r * Math.sin(angle) - age * age * 0.13, 0);
        mesh.setMatrixAt(i, transform);
        mesh.setColorAt(
          i,
          ink
            .setHex(colour)
            .lerp(pearl, ray ? 0.08 : 0.68)
            .multiplyScalar(2.5),
        );
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}
