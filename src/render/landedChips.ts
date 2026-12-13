import * as THREE from 'three';

/**
 * Settled chips keep their own pose, transparent trim, halo and score. Group only the
 * solid die pieces, so one draw per metal or enamel also covers an entire stack.
 * Matrices are local to the discs root, including the face turn and Heavy Coin scale.
 */
export function createLandedChips(root: THREE.Group) {
  type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const batches = new Map<string, THREE.InstancedMesh>();
  const parts = new WeakMap<THREE.Object3D, Solid[]>();
  const pose = new THREE.Matrix4();
  function solids(coin: THREE.Object3D) {
    let meshes = parts.get(coin);
    if (!meshes) {
      meshes = coin.children.filter(
        (part): part is Solid =>
          part instanceof THREE.Mesh && !Array.isArray(part.material) && !part.material.transparent,
      );
      for (const part of meshes) {
        part.updateMatrix();
        coin.remove(part);
      }
      parts.set(coin, meshes);
    }
    return meshes;
  }

  return (coins: readonly THREE.Object3D[]): void => {
    for (const batch of batches.values()) batch.count = 0;
    for (const coin of coins) {
      if (!coin.visible) continue;
      coin.updateMatrix();
      for (const part of solids(coin)) {
        const key = part.geometry.id + '/' + part.material.id;
        let batch = batches.get(key);
        if (!batch || batch.count === batch.instanceMatrix.count) {
          const next = new THREE.InstancedMesh(
            part.geometry,
            part.material,
            batch ? batch.count * 2 : 16,
          );
          next.castShadow = part.castShadow;
          next.receiveShadow = part.receiveShadow;
          next.frustumCulled = false;
          next.count = batch?.count ?? 0;
          if (batch) {
            next.instanceMatrix.array.set(batch.instanceMatrix.array);
            root.remove(batch);
            batch.dispose();
          }
          batch = next;
          root.add(batch);
          batches.set(key, batch);
        }
        pose.multiplyMatrices(coin.matrix, part.matrix);
        batch.setMatrixAt(batch.count++, pose);
      }
    }
    for (const batch of batches.values()) {
      batch.visible = batch.count > 0;
      if (batch.visible) batch.instanceMatrix.needsUpdate = true;
    }
  };
}
