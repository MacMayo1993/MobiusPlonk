import * as THREE from 'three';
import './perfOverlay.css';
import type { Stage } from './stage.ts';

/**
 * `?perf`: a measurement panel for real devices. It times each drawn frame (the interval the
 * player sees, and the CPU spent inside the frame), counts the whole frame's draw calls and
 * triangles (the glass's second scene render and the output pass included), and lets the
 * tester switch off the costs a phone is most likely to choke on: the glass's transmission
 * render, shadows, the multisampled pass, and pixel ratio. The numbers are written twice a
 * second; nothing is allocated per frame.
 */

/** About four seconds at 60 fps. */
const WINDOW = 240;
const REPORT_MS = 500;
const PIXEL_CAPS = [2, 1.5, 1, 0.75] as const;

export interface PerfStats {
  readonly frames: number;
  readonly p50: number;
  readonly p95: number;
  readonly worst: number;
}

/** Percentiles of the first `count` samples; `scratch` is sorted in place (no allocation). */
export function frameStats(samples: Float32Array, count: number, scratch: Float32Array): PerfStats {
  const n = Math.min(count, samples.length);
  if (!n) return { frames: 0, p50: 0, p95: 0, worst: 0 };
  const view = scratch.subarray(0, n);
  view.set(samples.subarray(0, n));
  view.sort();
  const at = (q: number) => view[Math.min(n - 1, Math.floor(q * n))]!;
  return { frames: n, p50: at(0.5), p95: at(0.95), worst: view[n - 1]! };
}

export function createPerfOverlay(stage: Stage, host: HTMLElement = document.body) {
  const { renderer, scene } = stage;
  const intervals = new Float32Array(WINDOW);
  const cpu = new Float32Array(WINDOW);
  const scratch = new Float32Array(WINDOW);
  let count = 0;
  let index = 0;
  let last = -1;
  let timed = false;
  let cpuStart = 0;
  let calls = 0;
  let triangles = 0;
  let nextReport = 0;

  // Count every render in the frame, not only the last pass.
  renderer.info.autoReset = false;

  const glass = new Set<THREE.MeshPhysicalMaterial>();
  const settings = { glass: true, shadows: renderer.shadowMap.enabled, post: true, cap: 0 };

  const refreshMaterials = (): void => {
    scene.traverse((object) => {
      const material = (object as THREE.Mesh).material;
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) m.needsUpdate = true;
    });
  };
  /** Pin transmission at 0 on every transmissive material, without fighting per-frame writes. */
  const holdGlassOff = (): void => {
    scene.traverse((object) => {
      const material = (object as THREE.Mesh).material;
      if (!(material instanceof THREE.MeshPhysicalMaterial) || glass.has(material)) return;
      if (material.transmission <= 0) return;
      Object.defineProperty(material, 'transmission', {
        configurable: true,
        get: () => 0,
        set: () => {},
      });
      material.needsUpdate = true;
      glass.add(material);
    });
  };
  const releaseGlass = (): void => {
    for (const material of glass) {
      delete (material as { transmission?: number }).transmission;
      material.needsUpdate = true;
    }
    glass.clear();
  };

  // Collapsed, it is one line that taps pass through, so the game stays playable under it.
  const panel = document.createElement('section');
  panel.className = 'perf-overlay';
  panel.setAttribute('aria-label', 'Performance');
  const head = document.createElement('div');
  head.className = 'perf-head';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'perf-toggle';
  toggle.textContent = 'perf';
  toggle.setAttribute('aria-expanded', 'false');
  const line = document.createElement('span');
  line.className = 'perf-line';
  head.append(toggle, line);
  const body = document.createElement('div');
  body.className = 'perf-body';
  body.hidden = true;
  const readout = document.createElement('pre');
  readout.className = 'perf-readout';
  const controls = document.createElement('div');
  controls.className = 'perf-controls';
  body.append(readout, controls);
  panel.append(head, body);
  toggle.addEventListener('click', () => {
    body.hidden = !body.hidden;
    toggle.setAttribute('aria-expanded', String(!body.hidden));
    lastText = '';
  });

  const button = (label: () => string, act: () => void, fresh = true): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label();
    b.addEventListener('click', () => {
      act();
      b.textContent = label();
      if (!fresh) return;
      // A new setting starts a fresh window, so the numbers describe it alone.
      count = index = 0;
      last = -1;
    });
    controls.append(b);
    return b;
  };
  button(
    () => 'Glass ' + (settings.glass ? 'on' : 'off'),
    () => {
      settings.glass = !settings.glass;
      if (settings.glass) releaseGlass();
      else holdGlassOff();
    },
  );
  button(
    () => 'Shadows ' + (settings.shadows ? 'on' : 'off'),
    () => {
      settings.shadows = !settings.shadows;
      renderer.shadowMap.enabled = settings.shadows;
      refreshMaterials();
    },
  );
  button(
    () => 'MSAA pass ' + (settings.post ? 'on' : 'off'),
    () => {
      settings.post = !settings.post;
      stage.setDirectRender(!settings.post);
    },
  );
  button(
    () => 'DPR ≤ ' + PIXEL_CAPS[settings.cap],
    () => {
      settings.cap = (settings.cap + 1) % PIXEL_CAPS.length;
      stage.setPixelRatioCap(PIXEL_CAPS[settings.cap]!);
    },
  );
  // Clipboard needs a secure page; a phone on the LAN dev server gets a prompt to copy from.
  const copy = button(
    () => 'Copy',
    () => {
      const text = summary();
      if (!window.isSecureContext) {
        window.prompt('Performance', text);
        return;
      }
      navigator.clipboard.writeText(text).then(
        () => (copy.textContent = 'Copied'),
        () => window.prompt('Performance', text),
      );
    },
    false,
  );

  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown GPU';
  const size = new THREE.Vector2();

  let lastText = '';
  let lastLine = '';
  const brief = (): string => {
    const frame = frameStats(intervals, count, scratch);
    const fps = frame.p50 ? 1000 / frame.p50 : 0;
    return `${fps.toFixed(0)} fps · p95 ${frame.p95.toFixed(1)} ms · ${calls} calls`;
  };
  const summary = (): string => {
    const frame = frameStats(intervals, count, scratch);
    const work = frameStats(cpu, count, scratch);
    renderer.getDrawingBufferSize(size);
    const fps = frame.p50 ? 1000 / frame.p50 : 0;
    return [
      `${fps.toFixed(0)} fps · ${frame.frames} frames`,
      `frame ms  p50 ${frame.p50.toFixed(1)}  p95 ${frame.p95.toFixed(1)}  max ${frame.worst.toFixed(1)}`,
      `cpu ms    p50 ${work.p50.toFixed(1)}  p95 ${work.p95.toFixed(1)}  max ${work.worst.toFixed(1)}`,
      `calls ${calls}  tris ${(triangles / 1000).toFixed(1)}k`,
      `dpr ${renderer.getPixelRatio().toFixed(2)}  ${size.x}×${size.y}`,
      `glass ${settings.glass ? 'on' : 'off'} · shadows ${settings.shadows ? 'on' : 'off'} · MSAA pass ${settings.post ? 'on' : 'off'}`,
      gpu,
    ].join('\n');
  };

  stage.instrument({
    start(time, paused) {
      // Paused redraws are throttled on purpose: time neither them nor the frame after.
      timed = !paused && last >= 0;
      if (timed) intervals[index] = time - last;
      last = paused ? -1 : time;
      renderer.info.reset();
      cpuStart = performance.now();
    },
    end() {
      const now = performance.now();
      if (timed) {
        cpu[index] = now - cpuStart;
        index = (index + 1) % WINDOW;
        count = Math.min(count + 1, WINDOW);
      }
      calls = renderer.info.render.calls;
      triangles = renderer.info.render.triangles;
      if (now < nextReport) return;
      nextReport = now + REPORT_MS;
      // A rebuilt cabinet brings new glass: keep it off too.
      if (!settings.glass) holdGlassOff();
      const next = brief();
      if (next !== lastLine) line.textContent = lastLine = next;
      if (body.hidden) return;
      const text = summary();
      if (text !== lastText) readout.textContent = lastText = text;
    },
  });
  // Coming back from another tab is not a slow frame.
  const onVisibility = (): void => {
    last = -1;
  };
  document.addEventListener('visibilitychange', onVisibility);
  host.append(panel);

  return {
    dispose() {
      stage.instrument(null);
      stage.setDirectRender(false);
      stage.setPixelRatioCap(2);
      releaseGlass();
      renderer.info.autoReset = true;
      document.removeEventListener('visibilitychange', onVisibility);
      panel.remove();
    },
  };
}
