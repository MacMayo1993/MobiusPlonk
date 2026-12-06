import * as THREE from 'three';
import { PALETTE } from './palette.ts';
import { brushedRoughnessTexture, powderCoatTexture, turnedRoughnessTexture } from './textures.ts';

/** Shared surface recipes. */

/*
 * Metals are fully metallic. At metalness 0.7 and roughness 0.55 they were half paint, half
 * metal: lit evenly from every side, which read as white plastic beads and toy brass. A real
 * metal has no diffuse colour of its own; it shows the room, tinted, and its character is in
 * how rough the surface is and in the marks the tool left. Those marks are roughness maps, so
 * highlights break up along them instead of sitting on the surface as one smooth blob.
 */
let turned: THREE.Texture | null = null;
let brushed: THREE.Texture | null = null;
let powder: THREE.Texture | null = null;
const turnedMap = (): THREE.Texture => (turned ??= turnedRoughnessTexture());
const brushedMap = (): THREE.Texture => (brushed ??= brushedRoughnessTexture());
const powderMap = (): THREE.Texture => (powder ??= powderCoatTexture());

/**
 * Brass: brushed flat stock for the bin blades, lips and inlays, and a chip's bezel. Machined,
 * not polished, so it is a satin metal rather than a mirror.
 */
export function brassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xc79a4a,
    metalness: 1,
    roughness: 0.36,
    roughnessMap: brushedMap(),
    // A thin lacquer, as instrument brass has, gives a second, sharper highlight over the satin.
    clearcoat: 0.35,
    clearcoatRoughness: 0.18,
  });
}

/**
 * Turned steel for the pins: concentric tool marks on the head and fine rings round the barrel.
 * Tinted back towards brass per instance where a peg carries something (`PIN_BRASS`).
 */
export function steelMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xc9cdd3,
    metalness: 1,
    roughness: 0.3,
    roughnessMap: turnedMap(),
  });
}

/**
 * The case's colour, shared by every black surface: the plate, the band's border rails, and the
 * enclosure's floor, ceiling and back. Black, not graphite: at 0x2f343d the lit faces came out
 * mid-grey, so the case read as grey plastic and the box behind the glass as a grey room.
 */
export const CASE_BLACK = 0x0a0b0d;

/**
 * The casing: a dark moulded plate, powder-coated. Matte, with no clearcoat: any sheen off the
 * key light lifts a black face to grey, and it slid about as the camera swayed, so every black
 * surface read as a different black. The coat's grain is a bump map, so the surface has texture
 * where light grazes it without gaining a sheen.
 */
export function caseMaterial(): THREE.MeshPhysicalMaterial {
  const map = powderMap();
  return new THREE.MeshPhysicalMaterial({
    color: CASE_BLACK,
    metalness: 0,
    roughness: 0.85,
    bumpMap: map,
    bumpScale: 0.35,
  });
}

/**
 * The enclosure's inside (floor, ceiling and back wall behind the band): the same matte plate a
 * shade lighter than the case, so it reads as the inner surface of the box rather than as a hole.
 */
export function interiorMaterial(): THREE.MeshPhysicalMaterial {
  const material = caseMaterial();
  material.color.set(0x2a2c31);
  return material;
}

export function enamelMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.enamel,
    metalness: 0,
    roughness: 0.4,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
}
