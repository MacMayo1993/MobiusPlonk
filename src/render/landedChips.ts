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
      if (coin.matrixAutoUpdate) coin.updateMatrix();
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

/** The group order flying chips draw at: after the board's effects, before nothing else. */
export const FLIGHT_ORDER = 50;

/**
 * Chips in flight, drawn by die piece: one instanced draw per geometry and material covers
 * every chip in the air, where each chip used to cost a draw per piece (eight for a plain chip).
 * The pieces stay on their coin, hidden, so the score rim's die swap (which changes a piece's
 * geometry and material) and everything that reads the coin's transform keep working; only
 * the drawing moves here. The batches share one group at the coin's own render order, so they
 * still draw after the board's effects. A piece that writes no depth (the relic trim decal)
 * draws after every chip's solid pieces, so a chip in front still covers another's decal.
 *
 * Call `begin`, `add` each visible coin, then `end`, whenever a coin moves, turns or hides.
 * Allocation free once each coin and each geometry/material pair has been seen.
 */
export function createFlyingChips(root: THREE.Group) {
  type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const layer = new THREE.Group();
  layer.name = 'Flying chips';
  layer.renderOrder = FLIGHT_ORDER;
  root.add(layer);
  const lookup = new Map<THREE.BufferGeometry, Map<THREE.Material, THREE.InstancedMesh>>();
  const batches: THREE.InstancedMesh[] = [];
  const pieces = new WeakMap<THREE.Object3D, Piece[]>();
  const pose = new THREE.Matrix4();

  function piecesOf(coin: THREE.Object3D): Piece[] {
    let list = pieces.get(coin);
    if (!list) {
      list = coin.children.filter(
        (part): part is Piece => part instanceof THREE.Mesh && !Array.isArray(part.material),
      );
      for (const part of list) {
        part.updateMatrix();
        part.visible = false;
      }
      pieces.set(coin, list);
    }
    return list;
  }

  function build(piece: Piece, capacity: number, from?: THREE.InstancedMesh): THREE.InstancedMesh {
    const batch = new THREE.InstancedMesh(piece.geometry, piece.material, capacity);
    batch.name = 'Flying chip pieces';
    batch.castShadow = piece.castShadow;
    batch.frustumCulled = false;
    batch.renderOrder = piece.material.depthWrite ? 0 : 1;
    batch.count = 0;
    batch.visible = false;
    if (from) {
      batch.instanceMatrix.array.set(from.instanceMatrix.array);
      batch.count = from.count;
      batch.visible = from.visible;
      layer.remove(from);
      from.dispose();
      batches[batches.indexOf(from)] = batch;
    } else batches.push(batch);
    layer.add(batch);
    return batch;
  }

  function batchFor(piece: Piece): THREE.InstancedMesh {
    let byMaterial = lookup.get(piece.geometry);
    if (!byMaterial) {
      byMaterial = new Map();
      lookup.set(piece.geometry, byMaterial);
    }
    let batch = byMaterial.get(piece.material);
    if (!batch) batch = build(piece, 8);
    else if (batch.count === batch.instanceMatrix.count)
      batch = build(piece, batch.count * 2, batch);
    else return batch;
    byMaterial.set(piece.material, batch);
    return batch;
  }

  return {
    begin(): void {
      for (const batch of batches) batch.count = 0;
    },
    add(coin: THREE.Object3D): void {
      // A coin that poses itself (`discsView.ts`) has its matrix ready.
      if (coin.matrixAutoUpdate) coin.updateMatrix();
      const list = piecesOf(coin);
      for (let i = 0; i < list.length; i++) {
        const piece = list[i]!;
        const batch = batchFor(piece);
        pose.multiplyMatrices(coin.matrix, piece.matrix);
        batch.setMatrixAt(batch.count++, pose);
      }
    },
    end(): void {
      for (const batch of batches) {
        batch.visible = batch.count > 0;
        if (batch.visible) batch.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
