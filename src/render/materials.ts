import * as THREE from 'three';
import { PALETTE } from './palette.ts';

/**
 * Shared surface recipes. Brass leans on the environment map for its colour, so it gets a
 * stronger environment response than the dim room around the cabinet would give it.
 */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xe0b25a,
    metalness: 0.8,
    roughness: 0.28,
    envMapIntensity: 3.2,
    // The room around the cabinet is neutral grey; a little warmth keeps brass from reading as steel.
    emissive: 0x5a3c0c,
    emissiveIntensity: 0.3,
  });
}

export function lacquerMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.lacquer,
    roughness: 0.4,
    metalness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.18,
  });
}
