import * as THREE from 'three';

/**
 * Three keeps one shader per material. Give the same material to a plain mesh and to an instanced
 * one and it swaps between their two shaders on every draw, and each swap rebuilds the full list
 * of shader settings and joins it into a key. The cabinet did that some twenty times a frame.
 *
 * So each kind of object gets its own twin of the material. A twin inherits from its source, so
 * a colour, a glow or a coat set on the source still shows on every object that wears it.
 */
export function splitSharedMaterials(root: THREE.Object3D): void {
  const twins = new Map<THREE.Material, Map<string, THREE.Material>>();
  const depths = new Map<string, THREE.MeshDepthMaterial>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mesh = node as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
    const { material } = mesh;
    if (Array.isArray(material)) return;
    const kind = kindOf(mesh, material);
    if (mesh.castShadow && !mesh.customDepthMaterial && plainShadow(material))
      mesh.customDepthMaterial = depthFor(depths, kind, material);
    let kinds = twins.get(material);
    if (!kinds) twins.set(material, (kinds = new Map([[kind, material]])));
    let own = kinds.get(kind);
    if (!own) kinds.set(kind, (own = twinOf(material)));
    mesh.material = own;
  });
}

/** What the renderer compares to decide whether a material's shader still fits the object. */
function kindOf(mesh: THREE.Mesh, material: THREE.Material): string {
  const colour = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  const alpha = material.vertexColors && colour?.itemSize === 4 ? '/alpha' : '';
  if (mesh instanceof THREE.BatchedMesh) return 'batch' + alpha;
  if (mesh instanceof THREE.InstancedMesh)
    return (mesh.instanceColor ? 'tinted' : 'instanced') + alpha;
  return 'mesh' + alpha;
}

export function twinOf<T extends THREE.Material>(source: T): T {
  const twin = Object.create(source) as T;
  Object.defineProperties(twin, {
    uuid: { value: THREE.MathUtils.generateUUID(), writable: true },
    // The renderer listens here to release the twin's shader, not the source's.
    _listeners: { value: {}, writable: true },
  });
  source.addEventListener('dispose', () => {
    THREE.EventDispatcher.prototype.dispatchEvent.call(twin, { type: 'dispose' } as never);
  });
  return twin;
}

/** The renderer makes its own shadow materials for cut-out and displaced surfaces. */
function plainShadow(material: THREE.Material): boolean {
  const { displacementMap } = material as Partial<THREE.MeshStandardMaterial>;
  return material.alphaTest === 0 && !material.alphaToCoverage && !displacementMap;
}

function depthFor(
  depths: Map<string, THREE.MeshDepthMaterial>,
  kind: string,
  material: THREE.Material,
): THREE.MeshDepthMaterial {
  const { map } = material as Partial<THREE.MeshStandardMaterial>;
  const key = kind + (map ? '/map' : '');
  let depth = depths.get(key);
  if (!depth) depths.set(key, (depth = new THREE.MeshDepthMaterial()));
  return depth;
}
