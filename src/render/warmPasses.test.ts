import * as THREE from 'three';
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { expect, it, vi } from 'vitest';
import { warmPasses } from './warmPasses.ts';

it('warms the shadow variants offscreen and restores the active target even on failure', () => {
  const source = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  source.add(sun);
  const texture = new THREE.Texture();
  const previous = new THREE.WebGLRenderTarget();
  const dispose = vi.fn();
  const render = vi.fn((sample: THREE.Scene) => {
    expect(sample.background).toBe(texture);
    expect(sample.children.filter((n) => n instanceof THREE.Mesh && n.castShadow)).toHaveLength(5);
    const clone = sample.children.find((n) => n instanceof THREE.DirectionalLight)!;
    expect(clone.shadow.mapSize.x).toBe(2);
    expect(clone).not.toBe(sun);
  });
  const renderer = {
    getRenderTarget: () => previous,
    setRenderTarget: vi.fn(),
    compile: vi.fn(),
    render,
  };
  const output = {
    renderToScreen: true,
    render: (_r: unknown, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget) => {
      expect(output.renderToScreen).toBe(false);
      for (const target of [a, b]) {
        expect([target.width, target.height]).toEqual([1, 1]);
        target.addEventListener('dispose', dispose);
      }
      throw new Error('output failed');
    },
  };
  expect(() =>
    warmPasses(
      renderer as unknown as THREE.WebGLRenderer,
      source,
      output as unknown as OutputPass,
      texture,
    ),
  ).toThrow('output failed');
  expect(renderer.compile).toHaveBeenCalledBefore(render);
  expect(output.renderToScreen).toBe(true);
  expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(previous);
  expect(sun.shadow.mapSize.x).toBe(2048);
  expect(source.children).toEqual([sun]);
  expect(dispose).toHaveBeenCalledTimes(2);
  previous.dispose();
  texture.dispose();
});
