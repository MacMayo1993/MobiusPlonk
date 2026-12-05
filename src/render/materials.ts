import * as THREE from 'three';
import { PALETTE } from './palette.ts';

/** Shared surface recipes. */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xf1bd66,
    metalness: 0.9,
    roughness: 0.28,
  });
}

/** The cabinet's frame: petrol enamel over steel, glossy. */
export function enamelMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.enamel,
    metalness: 0,
    roughness: 0.4,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
}
