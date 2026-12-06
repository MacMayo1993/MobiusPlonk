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
/**
 * The case's colour, shared by every black surface: the plate, the band's border rails, and the
 * enclosure's floor, ceiling and back. Black, not graphite: at 0x2f343d the lit faces came out
 * mid-grey, so the case read as grey plastic and the box behind the glass as a grey room.
 */
export const CASE_BLACK = 0x0a0b0d;

export function caseMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: CASE_BLACK,
    metalness: 0,
    // Matte, with no clearcoat: any sheen off the key light lifts a black face to grey, and it
    // slid about as the camera swayed, so every black surface read as a different black.
    roughness: 0.85,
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
