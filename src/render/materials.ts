import * as THREE from 'three';
import { PALETTE } from './palette.ts';
import {
  brushedRoughnessTexture,
  powderCoatTexture,
  travertineBumpTexture,
  slabReflectionTexture,
  travertineTexture,
  turnedRoughnessTexture,
} from './textures.ts';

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
let travertineAlbedo: THREE.Texture | null = null;
let travertineBump: THREE.Texture | null = null;
const turnedMap = (): THREE.Texture => (turned ??= turnedRoughnessTexture());
const brushedMap = (): THREE.Texture => (brushed ??= brushedRoughnessTexture());
const powderMap = (): THREE.Texture => (powder ??= powderCoatTexture());
const travertineMap = (): THREE.Texture => (travertineAlbedo ??= travertineTexture());
const travertineBumpMap = (): THREE.Texture => (travertineBump ??= travertineBumpTexture());

export const CATCHER_GLASS_OPACITY = 0.22;

export function catcherGlassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x131d29,
    metalness: 0.04,
    roughness: 0.26,
    transparent: true,
    opacity: CATCHER_GLASS_OPACITY,
    depthWrite: false,
  });
}

let slabReflection: THREE.Texture | undefined;
export function catcherReflectionMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: (slabReflection ??= slabReflectionTexture()),
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
}

/**
 * Brass: brushed flat stock for the bin blades, lips and inlays, and a chip's bezel. Machined,
 * not polished, so it is a satin metal rather than a mirror.
 */
export function brassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xbf9c61,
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
 * Dark brushed gunmetal / anodized steel for recessed pin grommets, precision rail lips, and
 * structural hardware clamps inside the Möbius chamber.
 */
export function gunmetalMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x262a34,
    metalness: 0.92,
    roughness: 0.34,
    roughnessMap: brushedMap(),
    clearcoat: 0.2,
    clearcoatRoughness: 0.25,
  });
}

/**
 * Brushed anodized metal for the Möbius band faces: real metallic specular highlights bend along
 * the 180° twist while preserving deep cobalt and vermilion colour saturation.
 */
export function anodizedBandMaterial(
  color: number,
  bumpMap: THREE.Texture,
  emissiveMap: THREE.Texture,
  emissiveIntensity: number,
  side: THREE.Side,
): THREE.MeshPhysicalMaterial {
  // Deepen slightly so under neutral studio light the band reads as real satin-anodized metal
  // rather than bright painted plastic.
  const deep = new THREE.Color(color).multiplyScalar(0.76);
  return new THREE.MeshPhysicalMaterial({
    color: deep,
    metalness: 0.56,
    roughness: 0.34,
    roughnessMap: brushedMap(),
    bumpMap,
    bumpScale: 0.014,
    clearcoat: 0.28,
    clearcoatRoughness: 0.22,
    emissive: deep,
    emissiveMap,
    emissiveIntensity,
    side,
  });
}

/**
 * The enclosure's inside (floor, ceiling, structural baffles and backplate behind the band):
 * dark anodized slate with subtle metallic sheen so it stays deep at rest and catches grazing
 * cobalt/vermilion reflections when the chamber lights ignite during a traversal.
 */
export function interiorMaterial(): THREE.MeshPhysicalMaterial {
  const map = powderMap();
  return new THREE.MeshPhysicalMaterial({
    color: 0x12141b,
    metalness: 0.38,
    roughness: 0.56,
    bumpMap: map,
    bumpScale: 0.22,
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

/**
 * Honed Roman travertine limestone for the de Chirico arch alcoves and Galton board stone frame:
 * warm mineral strata with subtle surface pores and matte stone light response.
 */
export function travertineMaterial(tint = 0xe4dac9): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    map: travertineMap(),
    bumpMap: travertineBumpMap(),
    bumpScale: 0.018,
    metalness: 0.03,
    roughness: 0.78,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
  });
}

/**
 * Dark honed slate / obsidian stone for recessed alcove interiors, inner board liners, and
 * architectural shadow reveals.
 */
export function obsidianMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x1a1c20,
    bumpMap: travertineBumpMap(),
    bumpScale: 0.012,
    metalness: 0.14,
    roughness: 0.64,
    clearcoat: 0.12,
    clearcoatRoughness: 0.35,
  });
}

/**
 * Escher Dichroic Prism Glass for the Möbius band: translucent optical crystal that refracts
 * cobalt on the falling face and terracotta on the rising face, with crisp etched tessellation
 * lines catching specular highlights across the 180° twist.
 */
export function dichroicCrystalBandMaterial(
  color: number,
  bumpMap: THREE.Texture,
  etchMap: THREE.Texture,
  emissiveIntensity: number,
  side: THREE.Side,
): THREE.MeshPhysicalMaterial {
  const crystal = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: crystal,
    metalness: 0.06,
    roughness: 0.08,
    roughnessMap: brushedMap(),
    bumpMap,
    bumpScale: 0.008,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    specularIntensity: 1,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    emissive: new THREE.Color(0xf4f8ff).lerp(crystal, 0.25),
    emissiveMap: etchMap,
    emissiveIntensity,
    side,
  });
}
