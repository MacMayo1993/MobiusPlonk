import * as THREE from 'three';
import { endlessProgress, ROUNDS, type Cabinet, type Stage } from '../core/index.ts';
import type { CabinetFrame } from './coords.ts';

// The cabinet follows the Contract, even when Endless starts reusing the daylight paintings.
const finishes = {
  brass: { metal: '#dab474', enamel: '#24394a', light: '#96c5da' },
  copper: { metal: '#f1a56d', enamel: '#103e3e', light: '#72e0c4' },
  lapis: { metal: '#f4c563', enamel: '#142855', light: '#70bfff' },
  eclipse: { metal: '#ffcf70', enamel: '#241936', light: '#ef9c58' },
  endless: { metal: '#c5eaff', enamel: '#13253d', light: '#7ff4ec' },
};
type Finish = keyof typeof finishes;
const turn = Math.PI * 2;

export function cabinetFinish(level: number): Finish {
  if (level > ROUNDS.length) return 'endless';
  if (level === ROUNDS.length) return 'eclipse';
  if (level >= 7) return 'lapis';
  if (level >= 4) return 'copper';
  return 'brass';
}

// Silver, rose gold and pale electrum rotate with the Endless bosses.
// Share the same swatches with the relic gallery, rim, engraving and bin faces.
const cycleMetals = [
  finishes.endless,
  { metal: '#f4b898', enamel: '#351d35', light: '#ff9d8a' },
  { metal: '#f5df93', enamel: '#0e3436', light: '#86f5bf' },
];
export function finishPalette(level: number) {
  const cycle = endlessProgress(level)?.cycle;
  return cycle ? cycleMetals[(cycle - 1) % cycleMetals.length]! : finishes[cabinetFinish(level)];
}
type Palette = ReturnType<typeof finishPalette>;

/** The two end caps are mirror images. Each level seats one more pair of
 * beveled stones, growing out from a central clasp with one cut per stage. */
export function createCapSettings(width: number, y: number, z: number) {
  const profile = [
    [1, 0, 0x241812],
    [1, 0.18, 0x6f4b2a],
    [0.84, 0.6, 0xffeaba],
    [0.72, 0.61, 0xfff4d6],
    [0.62, 0.36, 0x1b1111],
    [0.57, 0.5, 0x576c70],
    [0.36, 1, 0xffffff],
    [0, 1, 0xe2f9ff],
  ] as const;
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    8,
  );
  const colors = [];
  for (let ring = 0; ring <= 8; ring++)
    for (const [, , color] of profile) colors.push(...new THREE.Color(color).toArray());
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.rotateX(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      metalness: 0.48,
      roughness: 0.31,
    }),
    4 * ROUNDS.length + 6,
  );
  mesh.name = 'Cabinet milestones';
  mesh.frustumCulled = false;
  let current = 0;
  let currentStage: Stage | undefined;
  // Store the exact finished poses. Each new Endless level seats the stones
  // from the clasp outwards, with no extra draw or work once they lock.
  const poses = new Float32Array(mesh.instanceMatrix.array.length);
  let elapsed = Infinity;
  const wave = new THREE.Matrix4();
  const seatTime = 1.16;
  function update(dt: number, still: boolean) {
    if (elapsed >= seatTime) return;
    elapsed = still ? seatTime : Math.min(seatTime, elapsed + dt);
    for (let i = 0; i < mesh.count; i++) {
      wave.fromArray(poses, i * 16);
      const x = wave.elements[12]!,
        y = wave.elements[13]!;
      const t = THREE.MathUtils.clamp((elapsed - (0.59 * Math.abs(x)) / (width / 2)) / 0.55, 0, 1);
      if (t < 1) {
        const lift = Math.sin(t * Math.PI),
          travel = (1 - t) ** 3;
        wave.elements[0] *= 0.12 + 0.88 * t + 0.24 * lift;
        wave.elements[5] *= 0.22 + 0.78 * t + 0.28 * lift;
        wave.setPosition(x * (1 - 0.65 * travel), y - Math.sign(y) * 0.045 * lift, z + 0.09 * lift);
      }
      mesh.setMatrixAt(i, wave);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    mesh,
    update,
    reveal() {
      if (endlessProgress(current)) elapsed = 0;
    },
    apply(level: number, stage: Stage) {
      if (current === level && currentStage === stage) return;
      const changing = current !== level;
      current = level;
      currentStage = stage;
      const progress = endlessProgress(level);
      const count = progress?.step ?? level;
      const gap = (width / 2 - 0.53) / (progress?.length ?? ROUNDS.length);
      const finish = finishPalette(level);
      const metal = new THREE.Color(finish.metal);
      const jewel = new THREE.Color(finish.light).multiplyScalar(1.5);
      const matrix = new THREE.Matrix4();
      mesh.count = 0;
      function seat(x: number, side: number, radius: number, color: THREE.Color) {
        matrix.makeScale(radius, 0.066, 0.045).setPosition(x, side * y, z);
        mesh.setMatrixAt(mesh.count, matrix);
        mesh.setColorAt(mesh.count++, color);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < stage; i++) seat(0.17 * (i - (stage - 1) / 2), side, 0.08, jewel);
        for (let i = 1; i <= count; i++) {
          const x = 0.31 + i * gap;
          const radius = gap * (i === count ? 0.46 : 0.34);
          for (const sign of [-1, 1]) seat(sign * x, side, radius, i === count ? jewel : metal);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      poses.set(mesh.instanceMatrix.array);
      elapsed = changing && progress ? 0 : Infinity;
    },
  };
}

function plate(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { g, texture };
}

// A single milled strip runs along the stiles and turns sideways across both caps.
function border(g: CanvasRenderingContext2D, finish: Finish, palette: Palette, level: number) {
  const { metal, enamel, light } = palette;
  const { width, height } = g.canvas;
  const bevel = g.createLinearGradient(0, 0, width, 0);
  bevel.addColorStop(0, '#171415');
  bevel.addColorStop(0.09, metal);
  bevel.addColorStop(0.18, '#fff1bf');
  bevel.addColorStop(0.26, '#654327');
  bevel.addColorStop(0.32, '#090e1c');
  bevel.addColorStop(0.62, enamel);
  bevel.addColorStop(0.7, metal);
  bevel.addColorStop(0.84, '#775833');
  bevel.addColorStop(1, '#12121a');
  g.fillStyle = bevel;
  g.fillRect(0, 0, width, height);
  const glint = g.createLinearGradient(0, 0, 0, height);
  for (const stop of [0, 0.5]) {
    glint.addColorStop(stop, '#080812aa');
    glint.addColorStop(stop + 0.14, '#130f2000');
    glint.addColorStop(stop + 0.19, '#fff9d666');
    glint.addColorStop(stop + 0.27, '#ffeacf00');
  }
  glint.addColorStop(1, '#080812aa');
  g.fillStyle = glint;
  g.fillRect(0, 0, width, height);

  // Streaks follow the cut. A few paired hairlines break up the reflected
  // highlight, always in the same places when the cabinet is repainted.
  let seed = 861;
  const grain = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 260; i++) {
    const x = grain() < 0.5 ? 2 + grain() * 6 : 22 + grain() * 6;
    g.fillStyle = i % 3 ? '#ffe8be29' : '#341a0e3e';
    g.fillRect(x, grain() * height, 0.85, 6 + grain() * 80);
  }
  for (let i = 0; i < 22; i++) {
    const x = grain() * width,
      y = grain() * height;
    g.fillStyle = '#39241473';
    g.fillRect(x, y, 1.3, 16);
    g.fillStyle = '#fff6d59c';
    g.fillRect(x + 1.3, y + 1, 0.7, 14);
  }

  // Repeat the late-game motif outside the peg field, even on a fully equipped board.
  if (finish === 'endless') {
    g.save();
    g.fillStyle = enamel;
    g.fillRect(3, 0, width - 6, height);
    const progress = endlessProgress(level)!;
    const turns = 6 + progress.step;
    // Strands accumulate facets within a cycle and reverse handedness at the boss.
    for (const side of [-1, 1]) {
      g.strokeStyle = side === 1 ? metal : light;
      g.lineWidth = 5;
      g.beginPath();
      for (let y = 0; y <= height; y += 2) {
        g.lineTo(
          width / 2 +
            side * 10 * Math.sin((turn * turns * y) / height) * (progress.cycle % 2 ? 1 : -1),
          y,
        );
      }
      g.stroke();
    }
    for (let n = 1; n < 2 * turns; n++) {
      const y = (height * n) / (2 * turns);
      g.fillStyle = n % 2 ? metal : light;
      g.beginPath();
      g.moveTo(16, y - 12);
      g.lineTo(25, y);
      g.lineTo(16, y + 12);
      g.lineTo(7, y);
      g.closePath();
      g.fill();
      g.fillStyle = enamel;
      g.fillRect(13, y - 4, 6, 8);
    }
    g.restore();
    return;
  }
  // Pierced lozenges become closer together as the setting gains ornament.
  const count = finish === 'brass' ? 4 : finish === 'copper' ? 8 : 12;
  for (let i = 0; i < count; i++) {
    const y = (height * (i + 0.5)) / count;
    if (finish === 'eclipse') {
      const corona = g.createRadialGradient(16, y, 8, 16, y, 33);
      corona.addColorStop(0, '#fff5ac');
      corona.addColorStop(0.3, light);
      corona.addColorStop(1, '#ff770000');
      g.fillStyle = corona;
      g.fillRect(0, y - 33, width, 66);
      g.fillStyle = enamel;
      g.beginPath();
      g.arc(16, y, 9, 0, turn);
      g.fill();
      continue;
    }
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(16, y - 23);
    g.lineTo(29, y);
    g.lineTo(16, y + 23);
    g.lineTo(3, y);
    g.closePath();
    g.fill();
    g.fillStyle = enamel;
    g.fillRect(9, y - 8, 14, 16);
    g.fillStyle = light;
    g.fillRect(12, y - 5, 8, 10);
  }
}

function engraving(
  g: CanvasRenderingContext2D,
  finish: Finish,
  radius: number,
  palette: Palette,
  level: number,
) {
  const { metal, light } = palette;
  g.save();
  g.scale(radius, radius);
  const ring = (r: number) => {
    g.beginPath();
    g.arc(0, 0, r, 0, turn);
    g.stroke();
  };
  g.strokeStyle = metal;
  g.lineWidth = 0.008;
  g.globalAlpha = 0.43;
  // Graduations are cut first, then the inner dial and compass work.
  ring(1);
  if (level > 2) ring(0.91);
  g.fillStyle = metal;
  for (let i = 0; i < 72; i++) {
    g.fillRect(-0.004, -0.987, 0.008, i % 6 === 0 ? 0.066 : 0.025);
    g.rotate(turn / 72);
  }
  g.globalAlpha = 0.31;
  g.strokeStyle = light;
  // Intersecting compass circles give way to the eclipse and finally a twisted double loop.
  if (finish === 'brass') {
    g.restore();
    return;
  }
  if (finish === 'copper') {
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(0.44, 0, 0.44, 0, turn);
      g.stroke();
      g.rotate(turn / 6);
    }
  } else if (finish === 'endless') {
    g.globalAlpha = 0.5;
    for (let j = -2; j <= 2; j++) {
      g.beginPath();
      for (let i = 0; i <= 192; i++) {
        const t = (turn * i) / 192;
        g.lineTo(
          0.79 * Math.sin(t) + j * 0.04 * Math.cos(t),
          0.42 * Math.sin(2 * t) + j * 0.04 * Math.sin(t),
        );
      }
      g.stroke();
    }
  } else {
    for (const tilt of [-0.52, 0.52]) {
      g.beginPath();
      g.ellipse(0, 0, 0.9, 0.42, tilt, 0, turn);
      g.stroke();
    }
    if (finish === 'eclipse') {
      const sun = g.createRadialGradient(0, 0, 0.36, 0, 0, 0.78);
      sun.addColorStop(0, '#ffb341');
      sun.addColorStop(1, '#ff9b1500');
      g.fillStyle = sun;
      g.fillRect(-1, -1, 2, 2);
      g.fillStyle = '#080418';
      g.globalAlpha = 0.8;
      g.beginPath();
      g.arc(0, 0, 0.36, 0, turn);
      g.fill();
      g.strokeStyle = metal;
      g.lineWidth = 0.018;
      ring(0.36);
    }
  }
  g.restore();
}

/** Print the inner shadow, reflected edge light and level engraving together on the existing
 * cavity plane. All coordinates remain in cabinet space, including on legacy layouts. */
function well(
  g: CanvasRenderingContext2D,
  finish: Finish,
  cabinet: Cabinet,
  frame: CabinetFrame,
  palette: Palette,
  level: number,
) {
  const { enamel, light, metal } = palette;
  const w = g.canvas.width;
  const h = g.canvas.height;
  g.clearRect(0, 0, w, h);
  const y = (p: number) => (h * (p - frame.top)) / (frame.bottom - frame.top);
  const top = y(cabinet.topBins?.bottom ?? cabinet.launchY);
  const bottom = y(cabinet.binTop);
  const field = g.createLinearGradient(0, 0, w, h);
  field.addColorStop(0, light + '48');
  field.addColorStop(0.38, enamel + '35');
  field.addColorStop(0.78, enamel + '99');
  field.addColorStop(1, metal + '40');
  g.fillStyle = field;
  g.fillRect(0, 0, w, h);
  if (level > 1) {
    g.save();
    g.translate(w / 2, (top + bottom) / 2);
    engraving(g, finish, Math.min(w, bottom - top) * 0.428, palette, level);
    g.restore();
  }
  // Deep lip under the upper-left key, a bounced highlight on the opposite bevel.
  for (const side of [-1, 1]) {
    g.save();
    if (side === 1) {
      g.translate(w, h);
      g.rotate(Math.PI);
    }
    const edge = g.createLinearGradient(0, 0, w * 0.17, 0);
    edge.addColorStop(0, '#030710fa');
    edge.addColorStop(0.12, side === 1 ? '#050b16be' : '#071221eb');
    edge.addColorStop(0.2, light + (side === 1 ? 'bf' : '73'));
    edge.addColorStop(0.25, enamel + 'a8');
    edge.addColorStop(1, enamel + '00');
    g.fillStyle = edge;
    g.fillRect(0, 0, w * 0.17, h);
    g.restore();
  }
  for (const bank of [top, bottom]) {
    const dir = bank === top ? 1 : -1;
    const shade = g.createLinearGradient(0, bank, 0, bank + dir * w * 0.11);
    shade.addColorStop(0, '#030812ce');
    shade.addColorStop(0.4, '#04091752');
    shade.addColorStop(1, '#03081200');
    g.fillStyle = shade;
    g.fillRect(0, bank, w, dir * w * 0.11);
    g.fillStyle = metal;
    g.fillRect(0, bank, w, 2);
  }
}

/** Reuse both GPU allocations. Repaint only when the engraving or palette changes. */
export function createCabinetInlay(cabinet: Cabinet, frame: CabinetFrame) {
  const strip = plate(32, 1024);
  const field = plate(
    768,
    Math.round((768 * (frame.bottom - frame.top)) / (cabinet.railRight - cabinet.railLeft)),
  );
  let current: Palette | undefined;
  let engravingLevel = 0;
  return {
    trim: strip.texture,
    cavity: field.texture,
    apply(level: number) {
      const finish = cabinetFinish(level);
      const palette = finishPalette(level);
      const nextEngraving = finish === 'endless' ? level : Math.min(level, 3);
      if (palette === current && nextEngraving === engravingLevel) return;
      if (palette !== current || finish === 'endless') {
        border(strip.g, finish, palette, level);
        strip.texture.needsUpdate = true;
      }
      current = palette;
      engravingLevel = nextEngraving;
      well(field.g, finish, cabinet, frame, palette, level);
      field.texture.needsUpdate = true;
      return palette;
    },
  };
}
