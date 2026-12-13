import * as THREE from 'three';
import { isMotionRelic, type RelicId } from '../core/index.ts';

/** A single transparent die around the coin. Its centre stays clear of either
 * printed face, including washers and the fusion gem. Coordinates use a 100-unit
 * radius with the airborne steel lip at 118.5. */
export function createTrimArt() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 352;
  canvas.hidden = true;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(176, 176);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const ink = '#251d35';
  function jewel(path: string, metal: string, light: string) {
    const outline = new Path2D(path);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 10;
    ctx.stroke(outline);
    ctx.fillStyle = metal;
    ctx.fill(outline);
    ctx.lineWidth = 3;
    ctx.strokeStyle = light;
    ctx.stroke(outline);
  }
  function arc(angle: number, span: number, colour: string) {
    for (const [width, paint, r] of [
      [24, ink, 125],
      [17, colour, 125],
      [4, '#fff8da', 131],
    ] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, r, angle - span, angle + span);
      ctx.lineWidth = width;
      ctx.strokeStyle = paint;
      ctx.stroke();
    }
  }
  let stamp = '';
  const setRelics = (relics: readonly RelicId[]) => {
    const next = relics
      .filter((id) => isMotionRelic(id) || id === 'sidecar' || id === 'wishbone')
      .sort()
      .join();
    if (next === stamp) return false;
    stamp = next;
    canvas.hidden = !stamp;
    if (!stamp) return true;
    ctx.clearRect(-176, -176, 352, 352);
    // Bumpers occupy alternate arcs, leaving the cardinal points for fittings.
    const elastic = relics.includes('springRim');
    const padded = relics.includes('velvetRim');
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * (i + 0.5)) / 2;
      if (elastic && (!padded || i % 2 === 0)) {
        arc(a - 0.23, 0.13, '#00eea8');
        arc(a + 0.23, 0.13, '#00eea8');
      } else if (padded) arc(a, 0.36, '#ed5999');
    }
    if (relics.includes('moonDust')) {
      jewel('M-65 -139 Q0 -93 65 -139 Q0 -172 -65 -139Z', '#67dafa', '#e2feff');
    }
    if (relics.includes('ironHeart')) {
      jewel('M-44 127 L0 115 44 127 0 167Z', '#bf4724', '#ffb34d');
      jewel('M-18 130 L0 124 18 130 0 148Z', '#ff9a40', '#fff2b7');
    }
    if (relics.includes('kickStart')) {
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, 1);
        jewel('M105 -25 L170 -43 144 -9 155 -9 115 32Z', '#f5ad14', '#fff6b2');
        jewel('M118 -13 L145 -22 122 6Z', '#fff4b6', '#fff9d6');
        ctx.restore();
      }
    }
    if (relics.includes('redshift')) {
      jewel('M-37 -112 L0 -161 37 -112 0 -124Z', '#ef2940', '#ffd2ae');
    }
    if (relics.includes('railJet')) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        jewel('M109 36 L166 18 146 50 162 54 122 73Z', '#904bfe', '#f0d2ff');
        jewel('M116 44 L143 35 128 56Z', '#edbdff', '#fff7ff');
        ctx.restore();
      }
    }
    if (relics.includes('skippingStone')) {
      for (const angle of [-0.49, 0, 0.49]) {
        ctx.save();
        ctx.rotate(angle);
        const y = angle === 0 && relics.includes('ironHeart') ? 115 : 142;
        ctx.translate(0, y);
        jewel('M-24 0 Q-12 -23 16 -13 Q34 1 12 14 Q-20 20 -24 0Z', '#16bccc', '#c2fffc');
        ctx.restore();
      }
    }
    if (relics.includes('wishbone')) {
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.scale(sign, sign);
        ctx.rotate(-Math.PI / 4);
        jewel(
          'M-30 -158 Q-23 -132 -9 -126 L-9 -108 H9 V-126 Q23 -132 30 -158 L14 -160 Q0 -120 -14 -160Z',
          '#fff2bf',
          '#ffc361',
        );
        ctx.restore();
      }
    }
    if (relics.includes('sidecar')) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 98, -side * 98);
        ctx.beginPath();
        ctx.arc(0, 0, 23, 0, Math.PI * 2);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.fillStyle = '#fff1b8';
        ctx.fill();
        ctx.strokeStyle = '#58388d';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.restore();
      }
    }
    return true;
  };
  return { canvas, setRelics };
}

export function createRelicTrim(radius: number) {
  const { canvas, setRelics: paint } = createTrimArt();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    visible: false,
  });
  material.forceSinglePass = true;
  const geometry = new THREE.PlaneGeometry(radius * 3.52, radius * 3.52);
  const setRelics = (relics: readonly RelicId[]) => {
    if (!paint(relics)) return;
    material.visible = !canvas.hidden;
    texture.needsUpdate = true;
  };
  return { canvas, geometry, material, setRelics };
}
