import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { splitSharedMaterials, twinOf } from './materialTwins.ts';

const box = new THREE.BoxGeometry();

describe('material twins', () => {
  it('gives each kind of object its own material, and shares it within a kind', () => {
    const paint = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    const a = new THREE.Mesh(box, paint);
    const b = new THREE.Mesh(box, paint);
    const many = new THREE.InstancedMesh(box, paint, 2);
    const tinted = new THREE.InstancedMesh(box, paint, 2);
    tinted.setColorAt(0, new THREE.Color('red'));
    root.add(a, b, many, tinted);
    splitSharedMaterials(root);
    expect(a.material).toBe(paint);
    expect(b.material).toBe(paint);
    expect(new Set([paint, many.material, tinted.material]).size).toBe(3);
    expect(new Set([paint.uuid, many.material.uuid, tinted.material.uuid]).size).toBe(3);
  });

  it('leaves everything alone when it runs again', () => {
    const paint = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    const many = new THREE.InstancedMesh(box, paint, 2);
    root.add(new THREE.Mesh(box, paint), many);
    splitSharedMaterials(root);
    const first = many.material;
    splitSharedMaterials(root);
    expect(many.material).toBe(first);
  });

  it('shows what is later set on the source', () => {
    const paint = new THREE.MeshStandardMaterial({ opacity: 1 });
    const twin = twinOf(paint);
    paint.opacity = 0.4;
    paint.color.set('#123456');
    expect(twin.opacity).toBe(0.4);
    expect(twin.color.getHexString()).toBe('123456');
    expect(twin.isMeshStandardMaterial).toBe(true);
  });

  it('tells the renderer to let go of the twin when the source goes', () => {
    const paint = new THREE.MeshStandardMaterial();
    const twin = twinOf(paint);
    const gone = vi.fn();
    twin.addEventListener('dispose', gone);
    paint.dispose();
    expect(gone).toHaveBeenCalledOnce();
  });

  it('casts a shadow through one depth material per kind', () => {
    const paint = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    const a = new THREE.Mesh(box, paint);
    const b = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    const many = new THREE.InstancedMesh(box, paint, 2);
    const flat = new THREE.Mesh(box, paint);
    for (const mesh of [a, b, many]) mesh.castShadow = true;
    root.add(a, b, many, flat);
    splitSharedMaterials(root);
    expect(a.customDepthMaterial).toBe(b.customDepthMaterial);
    expect(many.customDepthMaterial).not.toBe(a.customDepthMaterial);
    expect(flat.customDepthMaterial).toBeUndefined();
  });
});
