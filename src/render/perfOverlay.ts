import * as THREE from 'three';
import './perfOverlay.css';
import { createFrameRecorder, type FrameReport, type PerfStats } from './perfRecorder.ts';
import type { Stage } from './stage.ts';

/**
 * `?perf`: a measurement panel for real devices. It times each gameplay frame (the interval
 * the player sees), splits the frame's own code into update, draw and labels, measures how
 * long the main thread stays busy after it (layout, paint, GPU back-pressure), counts shader
 * compiles and long tasks outside frames, and reports the whole frame's draw calls and
 * triangles (the glass's second scene render, the shadow pass and the output pass included).
 * Switches turn off the costs a phone is most likely to choke on: the glass's transmission
 * render, shadows, the multisampled pass and pixel ratio. Numbers are written twice a
 * second; the per-frame path allocates nothing except the one message that times the main
 * thread after the frame.
 */

/** About four seconds at 60 fps. */
const WINDOW = 240;
const REPORT_MS = 500;
const PIXEL_CAPS = [2, 1.5, 1, 0.75] as const;
const LONG_TASKS = 32;

export { frameStats } from './perfRecorder.ts';

export interface PerfOverlayOptions {
  readonly host?: HTMLElement;
  /** What the game is doing now (speed, steering, dropping or aiming), for the readout. */
  readonly describe?: () => string;
}

const ms = (n: number): string => n.toFixed(1).padStart(5);
const row = (label: string, s: PerfStats): string =>
  `${label.padEnd(7)} p50 ${ms(s.p50)}  p95 ${ms(s.p95)}  max ${ms(s.worst)}`;

/** The readout, as text a tester can paste back. */
export function formatReport(
  report: FrameReport,
  extra: {
    readonly longTasks: string;
    readonly programs: number;
    readonly calls: number;
    readonly triangles: number;
    readonly pixels: string;
    readonly switches: string;
    readonly context: string;
    readonly gpu: string;
  },
): string {
  const { interval, fps, beforeHitch: prior, worst } = report;
  return [
    `${fps.toFixed(0)} fps · ${interval.frames} frames${extra.context ? ' · ' + extra.context : ''}`,
    `>33 ms ${report.over33} · >50 ms ${report.over50}`,
    row('frame', interval),
    ...(report.over33
      ? [
          prior
            ? `Before longest gap · update ${prior.update.toFixed(1)} · draw ${prior.draw.toFixed(1)} · labels ${prior.labels.toFixed(1)} · after ${prior.after.toFixed(1)} ms · ${prior.shaders} new shaders`
            : 'Before longest gap · outside sample',
        ]
      : []),
    row('code', report.code),
    row(' update', report.update),
    row(' draw', report.draw),
    row(' labels', report.labels),
    row('after', report.after),
    worst
      ? `worst code ${worst.code.toFixed(1)} = update ${worst.update.toFixed(1)} + draw ${worst.draw.toFixed(1)} + labels ${worst.labels.toFixed(1)}; after ${worst.after.toFixed(1)}; ${worst.shaders} new shaders`
      : 'worst code -',
    `shaders ${extra.programs} · ${report.shaders} new in window`,
    `long tasks outside frames: ${extra.longTasks}`,
    `calls ${extra.calls} · tris ${(extra.triangles / 1000).toFixed(1)}k · ${extra.pixels}`,
    extra.switches,
    extra.gpu,
  ].join('\n');
}

export function createPerfOverlay(stage: Stage, options: PerfOverlayOptions = {}) {
  const { renderer, scene } = stage;
  const host = options.host ?? document.body;
  const recorder = createFrameRecorder(WINDOW);
  const programs = (): number => renderer.info.programs?.length ?? 0;
  let calls = 0;
  let triangles = 0;
  let nextReport = 0;

  // Count every render in the frame, not only the last pass.
  renderer.info.autoReset = false;

  // Main-thread time after a frame: a message posted at the end of the frame runs once the
  // browser has done the frame's style, layout and paint and is no longer held up by the GPU.
  const channel = new MessageChannel();
  channel.port1.onmessage = ({ data }: MessageEvent<{ slot: number; ended: number }>) => {
    recorder.after(data.slot, performance.now() - data.ended, data.ended);
  };

  // Long tasks that are not a frame: input handlers, the Workshop, a drop simulated at launch.
  // Chromium reports these; Safari does not.
  const longAt = new Float64Array(LONG_TASKS);
  const longFor = new Float32Array(LONG_TASKS);
  let longNext = 0;
  let observer: PerformanceObserver | undefined;
  if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (recorder.overlapsFrame(entry.startTime, entry.duration)) continue;
        longAt[longNext] = entry.startTime;
        longFor[longNext] = entry.duration;
        longNext = (longNext + 1) % LONG_TASKS;
      }
    });
    observer.observe({ type: 'longtask', buffered: false });
  }
  const longTasks = (since: number): string => {
    if (!observer) return 'not reported by this browser';
    let n = 0;
    let worst = 0;
    for (let i = 0; i < LONG_TASKS; i++) {
      if (!(longFor[i]! > 0) || !(longAt[i]! >= since)) continue;
      n++;
      worst = Math.max(worst, longFor[i]!);
    }
    return n ? `${n}, max ${worst.toFixed(0)} ms` : 'none';
  };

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
  // Expanded, only the buttons take taps: the readout lets them through to the game.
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
      // A new setting starts a fresh window, so the numbers describe it alone.
      if (fresh) {
        recorder.reset();
        nextReport = 0;
      }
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
  button(
    () => 'Reset',
    () => {},
  );
  // Clipboard needs a secure page; a phone on the LAN dev server gets a prompt to copy from.
  const copy = button(
    () => 'Copy',
    () => {
      const slow = recorder.slowFrames();
      const text = [
        summary(),
        ...(slow.length
          ? [
              'Slow intervals in active time (ms). Timings refer to the preceding frame.',
              'elapsed,interval,update,draw,labels,after,new shaders',
              ...slow.map(({ elapsed, span, prior }) =>
                [
                  elapsed.toFixed(1),
                  span.toFixed(1),
                  ...(prior
                    ? [
                        prior.update.toFixed(1),
                        prior.draw.toFixed(1),
                        prior.labels.toFixed(1),
                        prior.after.toFixed(1),
                        prior.shaders,
                      ]
                    : ['', '', '', '', '']),
                ].join(','),
              ),
            ]
          : []),
      ].join('\n');
      if (!window.isSecureContext || !navigator.clipboard) {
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
  const summary = (report = recorder.report()): string => {
    renderer.getDrawingBufferSize(size);
    return formatReport(report, {
      longTasks: longTasks(report.since),
      programs: programs(),
      calls,
      triangles,
      pixels: `dpr ${renderer.getPixelRatio().toFixed(2)} ${size.x}×${size.y}`,
      switches: `glass ${settings.glass ? 'on' : 'off'} · shadows ${settings.shadows ? 'on' : 'off'} · MSAA pass ${settings.post ? 'on' : 'off'}`,
      context: options.describe?.() ?? '',
      gpu,
    });
  };

  stage.instrument({
    start(time, paused) {
      renderer.info.reset();
      recorder.start(time, paused, performance.now(), programs());
    },
    beforeDraw() {
      recorder.beforeDraw(performance.now());
    },
    afterDraw() {
      recorder.afterDraw(performance.now());
    },
    end() {
      const now = performance.now();
      const slot = recorder.end(now, programs());
      if (slot >= 0) channel.port2.postMessage({ slot, ended: now });
      calls = renderer.info.render.calls;
      triangles = renderer.info.render.triangles;
      if (now < nextReport) return;
      nextReport = now + REPORT_MS;
      // A rebuilt cabinet brings new glass: keep it off too.
      if (!settings.glass) holdGlassOff();
      const report = recorder.report();
      const { interval } = report;
      const fps = report.fps;
      const next = `${fps.toFixed(0)} fps · p95 ${interval.p95.toFixed(1)} ms · >33 ${report.over33} · >50 ${report.over50}`;
      if (next !== lastLine) line.textContent = lastLine = next;
      if (body.hidden) return;
      const text = summary(report);
      if (text !== lastText) readout.textContent = lastText = text;
    },
  });
  // Coming back from another tab is not a slow frame.
  const onVisibility = (): void => recorder.gap();
  document.addEventListener('visibilitychange', onVisibility);
  host.append(panel);

  return {
    dispose() {
      stage.instrument(null);
      stage.setDirectRender(false);
      stage.setPixelRatioCap(2);
      releaseGlass();
      renderer.info.autoReset = true;
      observer?.disconnect();
      channel.port1.close();
      document.removeEventListener('visibilitychange', onVisibility);
      panel.remove();
    },
  };
}
