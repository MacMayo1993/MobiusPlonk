import * as THREE from 'three';
import { PALETTE } from './palette.ts';

/** Shared surface recipes. */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xd9ad5c,
    metalness: 0.9,
    roughness: 0.45,
    // The room is dim and neutral; a little warmth keeps brass from reading as steel.
    emissive: 0x3a2508,
    emissiveIntensity: 0.18,
  });
}

/** The cabinet's machined frame: dark anodised metal with a soft clearcoat. */
export function graphiteMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.graphite,
    metalness: 0.55,
    roughness: 0.42,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });
}
