import * as THREE from 'three';
import { PALETTE } from './palette.ts';

/** Shared surface recipes. */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xd2a24e,
    metalness: 0.9,
    roughness: 0.38,
  });
}

/** The cabinet's frame: pale enamel over steel, glossy. */
export function enamelMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.enamel,
    metalness: 0,
    roughness: 0.4,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
}
