import * as THREE from 'three';
import { PALETTE } from './palette.ts';

/** Shared surface recipes. */
/**
 * Machined brass, not polished: the posts are instrument hardware set into a board, and a
 * near-mirror finish read as glossy marbles. Shared with a chip's bezel, which is struck metal
 * for the same reason.
 */
export function brassMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xc79c52,
    metalness: 0.72,
    roughness: 0.55,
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
