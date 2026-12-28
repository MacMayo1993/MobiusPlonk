import type * as THREE from 'three';

/**
 * Dresses materials that belong to other modules, and gives each back exactly as it was. Only the
 * properties a look sets are remembered, so per-frame writes to the others carry on.
 */
export type Dress = Partial<
  Pick<
    THREE.MeshPhysicalMaterial,
    | 'metalness'
    | 'roughness'
    | 'normalMap'
    | 'roughnessMap'
    | 'clearcoat'
    | 'clearcoatRoughness'
    | 'iridescence'
    | 'iridescenceIOR'
    | 'iridescenceThicknessRange'
    | 'iridescenceThicknessMap'
    | 'specularIntensity'
    | 'opacity'
  >
> & {
  readonly normalScale?: number;
  /**
   * Strength of the room's reflection. three.js takes `envMapIntensity` only from a material with
   * its own `envMap`; one lit by `scene.environment` ignores it. So this gives it that same map.
   */
  readonly shine?: number;
};

export function createWardrobe(room: () => THREE.Texture | null = () => null) {
  const worn = new Map<THREE.MeshPhysicalMaterial, Record<string, unknown>>();
  const shining = new Map<THREE.MeshPhysicalMaterial, number>();
  let level = 1;
  return {
    wear(material: THREE.MeshPhysicalMaterial, dress: Dress): void {
      let own = worn.get(material);
      if (!own) worn.set(material, (own = {}));
      const { normalScale, shine, ...rest } = dress;
      const set: Record<string, unknown> = rest;
      if (shine !== undefined) {
        shining.set(material, shine);
        set['envMap'] = room();
        set['envMapIntensity'] = shine * level;
      }
      if (normalScale !== undefined) {
        own['normalScale'] ??= material.normalScale.x;
        material.normalScale.setScalar(normalScale);
      }
      for (const [key, value] of Object.entries(set)) {
        if (!(key in own)) own[key] = material[key as keyof THREE.MeshPhysicalMaterial];
        Object.assign(material, { [key]: value });
      }
      material.needsUpdate = true;
    },
    strip(): void {
      for (const [material, { normalScale, ...own }] of worn) {
        Object.assign(material, own);
        if (typeof normalScale === 'number') material.normalScale.setScalar(normalScale);
        material.needsUpdate = true;
      }
      worn.clear();
      shining.clear();
    },
    /** A copy made of a dressed material owes the same originals. */
    copied(from: THREE.MeshPhysicalMaterial, to: THREE.MeshPhysicalMaterial): void {
      const own = worn.get(from);
      if (own) worn.set(to, { ...own });
      const shine = shining.get(from);
      if (shine !== undefined) shining.set(to, shine);
    },
    /** Follow the room as it dims: their own map cuts these materials off from the scene's light. */
    light(next: number): void {
      if (next === level) return;
      level = next;
      for (const [material, shine] of shining) material.envMapIntensity = shine * level;
    },
  };
}
export type Wardrobe = ReturnType<typeof createWardrobe>;
