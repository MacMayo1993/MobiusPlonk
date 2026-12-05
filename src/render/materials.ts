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
/**
 * The casing: a dark moulded plate. Everything here used to be pale enamel on a pale room, and
 * glass cannot read against a background of its own value — its edges and highlights had nothing
 * to catch against, so every glass element was invisible. Dark gives the cover something to sit
 * on, and makes the band's cobalt and vermilion carry instead of washing out.
 */
export function caseMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x2f343d,
    metalness: 0.06,
    roughness: 0.66,
    // Barely any. At 0.9 the case took a bright sheen off the key light that slid about as the
    // camera swayed, and every black surface read as a different black depending on its angle.
    clearcoat: 0.1,
    clearcoatRoughness: 0.55,
  });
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
