import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * Light between pegs while a part is being placed. `ready` paths flow from a peg on the board to
 * each socket that would complete a combination with it. `open` paths are dashed: they reach the
 * empty sockets a missing partner could take. A joined path runs out from the new peg, then holds.
 * A path to a hazard ends in a ring that springs shut round the post.
 *
 * One instanced draw, animated in the shader: a frame only moves the clock.
 */
export interface PathMark {
  readonly from: number;
  readonly to: number;
  readonly colour: number;
  readonly style: 'ready' | 'open';
}

export interface JoinedPath {
  readonly from: number;
  readonly to: number;
  readonly colour: number;
  /** Close a ring on the peg at `to`. `hold` stays as long as the path does; `pass` fades, light
   * and all, because nothing on the board links the two pegs. */
  readonly seal?: 'hold' | 'pass';
}

export interface ComboPaths {
  readonly mesh: THREE.InstancedMesh;
  /** Replace the placement marks. Each gets a ring on the socket at its `to` end. */
  mark(marks: readonly PathMark[]): void;
  /** Run light out along each path. `arrive` fires as each reaches its peg. */
  join(paths: readonly JoinedPath[], arrive: (path: JoinedPath) => void, seconds?: number): void;
  /** Light is still on its way to a peg. */
  joining(): boolean;
  clear(): void;
  update(dt: number): void;
}

/** Seconds for the light to run one path, and between one path setting off and the next. */
export const PATH_RUN = 0.42;
export const PATH_GAP = 0.08;
const FADE = 0.35;
const STYLE = { ready: 1, open: 2, join: 3, joinPass: 3.3, seal: 4 } as const;
/** The ring's quad, in peg radii, and where it settles in that quad: just outside the spikes. */
const SEAL_SIZE = 9;
const SEAL_REST = 0.52;
/** Seconds a `pass` ring stays before it goes. */
const SEAL_PASS = 1.1;

export function createComboPaths(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  prefs: Prefs,
): ComboPaths {
  const capacity = positions.length * 4;
  const geometry = new THREE.PlaneGeometry(1, 1);
  // x: style, y: start time (join, seal), zw: the quad's size, so dashes keep their shape. A seal
  // has no dashes: its w is 1 when the ring holds.
  const info = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('info', info);
  const uniforms = { clock: { value: 0 }, amount: { value: 1 }, still: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 info;
      varying vec2 at;
      varying vec4 path;
      varying vec3 ink;
      void main() {
        at = uv;
        path = info;
        ink = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #define PASS ${SEAL_PASS.toFixed(1)}
      uniform float clock, amount, still;
      varying vec2 at;
      varying vec4 path;
      varying vec3 ink;
      void main() {
        float ring = step(path.x, 0.0);
        float style = abs(path.x);
        float open = step(1.5, style) * step(style, 2.5);
        float joined = step(2.5, style);
        float alpha, hot = 0.0;
        if (style > 3.5) {
          float age = clock - path.y;
          float t = mix(max(0.0, age), 9.0, still);
          // A damped spring: it snaps in, overshoots onto the post and rings out.
          float spring = exp(-6.5 * t) * cos(13.0 * t);
          float shut = 1.0 - exp(-6.5 * t);
          float radius = ${SEAL_REST.toFixed(2)} + 0.42 * spring;
          vec2 p = (at - 0.5) * 2.0;
          float d = length(p);
          float line = 1.0 - smoothstep(0.018, 0.038, abs(d - radius));
          // Four brackets meet as it shuts.
          float mouth = 0.3 * (1.0 - shut);
          float gap = smoothstep(mouth - 0.05, mouth, min(abs(p.x), abs(p.y)));
          // Shutting throws one faint wave off the post.
          float front = ${SEAL_REST.toFixed(2)} + 0.9 * max(0.0, t - 0.12);
          float wave = (1.0 - smoothstep(0.02, 0.1, abs(d - front))) * step(0.12, t) *
            (1.0 - smoothstep(0.6, 0.98, d)) * (1.0 - still);
          float halo = (1.0 - smoothstep(0.0, 0.13, abs(d - radius))) * 0.35;
          hot = (1.0 - still) * exp(-abs(t - 0.13) * 11.0);
          alpha = max(max(line * gap, halo), wave * 0.55) * step(0.0, age + still * 9.0);
          alpha *= mix(1.0 - smoothstep(PASS, PASS + 0.5, age), 1.0, path.w);
        } else if (ring > 0.5) {
          vec2 p = (at - 0.5) * 2.0;
          float d = length(p);
          float beat = 0.5 + 0.5 * sin(clock * 4.0) * (1.0 - still);
          float line = 1.0 - smoothstep(0.05, 0.1, abs(d - 0.8));
          // A fainter ring opens from the socket on every beat.
          float open01 = fract(clock * 0.65);
          float wave = (1.0 - smoothstep(0.03, 0.12, abs(d - mix(0.35, 0.95, open01)))) *
            (1.0 - open01) * (1.0 - still);
          // Four gaps set a combination ring apart from the plain socket rings without hue.
          float gap = smoothstep(0.12, 0.2, min(abs(p.x), abs(p.y)));
          float halo = (1.0 - smoothstep(0.55, 1.0, d)) * smoothstep(0.3, 0.6, d);
          alpha = max(line * gap * mix(1.0, 0.7, open), max(halo * (0.25 + 0.25 * beat), wave * 0.7) * (1.0 - open));
        } else {
          float edge = abs(at.y - 0.5) * 2.0;
          float along = at.x * path.z;
          // Two strands wind round each other between the pegs, meeting at both ends.
          float reach = sin(at.x * 3.14159265);
          float wind = sin(along * 7.5 - clock * 3.2 * (1.0 - still)) * 0.3 * reach;
          float side = (at.y - 0.5) * 2.0;
          float strand = min(abs(side - wind), abs(side + wind));
          float core = 1.0 - smoothstep(0.09, 0.26, strand);
          float halo = (1.0 - smoothstep(0.0, 1.0, edge)) * 0.45;
          float flow = fract(along * 1.6 - clock * 0.9);
          float pulse = smoothstep(0.35, 0.95, flow) * (1.0 - smoothstep(0.95, 1.0, flow));
          pulse *= 1.0 - still;
          float dash = step(fract(along * 7.0), 0.55);
          alpha = mix(max(core * (0.6 + 0.4 * pulse), halo), core * dash * 0.8, open);
          hot = pulse * core * (1.0 - open);
          if (joined > 0.5) {
            float head = max(still * 2.0, (clock - path.y) / ${PATH_RUN.toFixed(2)});
            float front = head - at.x;
            float tip = (exp(-abs(front) * 9.0) + 0.8 * exp(-abs(front) * 30.0)) *
              (1.0 - smoothstep(1.0, 1.5, head));
            alpha = step(0.0, front) * max(core, halo) + tip * (1.0 - smoothstep(0.0, 1.0, edge));
            hot = max(tip, hot * step(0.0, front));
            float since = clock - path.y - ${PATH_RUN.toFixed(2)};
            alpha *= 1.0 - step(3.1, style) * smoothstep(PASS, PASS + 0.5, since);
          }
        }
        gl_FragColor = vec4(mix(ink * 1.5, vec3(2.0, 1.85, 1.5), hot * 0.8), min(1.0, alpha) * amount);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'Combination paths';
  mesh.frustumCulled = false;
  // Over the showcase's dim (spotlight order 1000). Depth still tucks the light behind the pegs.
  mesh.renderOrder = 1005;
  const colour = new THREE.Color();
  mesh.setColorAt(0, colour);
  mesh.count = 0;
  mesh.visible = false;
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();

  function put(hex: number, style: number, start: number, width: number, height: number): void {
    if (mesh.count >= capacity) return;
    const i = mesh.count++;
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, colour.setHex(hex));
    info.setXYZW(i, style, start, width, height);
  }
  function beam(from: number, to: number, hex: number, style: number, start = 0): void {
    const a = positions[from];
    const b = positions[to];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const height = capRadius * (style >= STYLE.join ? 1.7 : 1);
    matrix.makeRotationZ(Math.atan2(dy, dx)).scale(scale.set(length, height, 1));
    matrix.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, 0.09);
    put(hex, style, start, length, height);
  }
  function halo(id: number, hex: number, style: number): void {
    const at = positions[id];
    if (!at) return;
    const size = capRadius * 3.7;
    matrix.makeScale(size, size, 1).setPosition(at.x, at.y, 0.13);
    put(hex, -style, 0, size, size);
  }
  function seal(id: number, hex: number, start: number, holds: boolean): void {
    const at = positions[id];
    if (!at) return;
    const size = capRadius * SEAL_SIZE;
    matrix.makeScale(size, size, 1).setPosition(at.x, at.y, 0.13);
    put(hex, -STYLE.seal, start, size, holds ? 1 : 0);
  }
  function upload(): void {
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    info.needsUpdate = true;
  }

  let waiting: { path: JoinedPath; at: number }[] = [];
  let arrive: (path: JoinedPath) => void = () => {};
  let until = Infinity;
  function reset(): void {
    waiting = [];
    until = Infinity;
    mesh.count = 0;
    uniforms.clock.value = 0;
    uniforms.amount.value = 1;
  }
  return {
    mesh,
    mark(marks) {
      reset();
      for (const { from, to, colour: hex, style } of marks) {
        beam(from, to, hex, STYLE[style]);
        halo(to, hex, STYLE[style]);
      }
      upload();
    },
    join(paths, onArrive, seconds = Infinity) {
      reset();
      arrive = onArrive;
      until = seconds;
      paths.forEach((path, i) => {
        const start = i * PATH_GAP;
        const style = path.seal === 'pass' ? STYLE.joinPass : STYLE.join;
        beam(path.from, path.to, path.colour, style, start);
        if (path.seal) seal(path.to, path.colour, start + PATH_RUN, path.seal === 'hold');
        waiting.push({ path, at: start + PATH_RUN });
      });
      upload();
    },
    joining: () => waiting.length > 0,
    clear() {
      reset();
      mesh.visible = false;
    },
    update(dt) {
      if (!mesh.visible) return;
      // Read every frame: Settings can change while a path is up, and a showcase holds its paths.
      const still = prefs.reducedMotion;
      uniforms.still.value = still ? 1 : 0;
      const now = (uniforms.clock.value += dt);
      while (waiting[0] && (still || now >= waiting[0].at)) arrive(waiting.shift()!.path);
      if (now > until) {
        uniforms.amount.value = 1 - (now - until) / FADE;
        if (uniforms.amount.value <= 0) this.clear();
      }
    },
  };
}
