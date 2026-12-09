import { buildPartDemo } from '../app/cardDemos.ts';
import { buildPegs, PARTS, PHYSICS, STARTER_CABINET, type LedgerEvent } from '../core/index.ts';
import type { MintPlacement } from '../meta/mint.ts';
import { scoreInk } from '../render/scoreTrace.ts';
import { PART_JEWELS } from './workshopArt.ts';
import { button, el } from './dom.ts';

const pegs = buildPegs(STARTER_CABINET);
const cssInk = (ink: number) => '#' + ink.toString(16).padStart(6, '0');

/** A short, isolated replay around the chosen peg. It owns only its canvas and animation frame. */
export function pegDemo(p: MintPlacement) {
  const scene = buildPartDemo(p.part, p.rank ?? 0, p.facing);
  const { drop } = scene;
  const targets = [...scene.placements].filter(([, part]) => part === p.part).map(([id]) => id);
  const hits = drop.ledger.filter(
    (e): e is Extract<LedgerEvent, { kind: 'contact' }> =>
      e.kind === 'contact' && e.part === p.part,
  );
  const first = hits[0]?.tick ?? 0;
  const payoff =
    p.part === 'escrowPeg' ? hits.find((e) => e.face === 1 && e.pegMemory === 0) : hits[0];
  const begin = Math.max(0, first - 52),
    end = Math.min(drop.ticks, (payoff?.tick ?? first) + 78);
  const panel = el('div', 'mint-peg-demo');
  const canvas = el('canvas');
  canvas.width = 680;
  canvas.height = 320;
  canvas.setAttribute('aria-label', PARTS[p.part].name + ' practice drop');
  const caption = el('p', 'demo-caption');
  const ctx = canvas.getContext('2d')!;
  const pins = targets.map((id) => pegs[id]!);
  const left = Math.min(...pins.map((v) => v.x)),
    right = Math.max(...pins.map((v) => v.x));
  const top = Math.min(...pins.map((v) => v.y)),
    bottom = Math.max(...pins.map((v) => v.y));
  const scale = Math.min(canvas.width / (right - left + 250), canvas.height / (bottom - top + 240));
  const x = (v: number) => canvas.width / 2 + (v - (left + right) / 2) * scale;
  const y = (v: number) => canvas.height / 2 + (v - (top + bottom) / 2) * scale;
  function circle(cx: number, cy: number, r: number, fill: string, stroke?: string) {
    ctx.beginPath();
    ctx.arc(x(cx), y(cy), r * scale, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const cues = drop.ledger.filter(
    (e) =>
      e.tick >= begin &&
      e.tick <= end &&
      ((e.kind === 'contact' && e.part === p.part) ||
        (e.kind === 'pulse' && targets.includes(e.sourcePegId)) ||
        (e.kind === 'warp' && targets.includes(e.pegId))),
  );
  function description(e: LedgerEvent): string {
    if (e.kind === 'warp') return 'Out through the partner socket';
    if (e.kind !== 'contact' && e.kind !== 'pulse') return '';
    if (p.part === 'escrowPeg' && e.kind === 'contact' && e.pegMemory)
      return `${e.face === 0 ? 'Blue' : 'Red'} banks · ${Math.abs(e.pegMemory)} PLONKS held`;
    const ops = e.ops.map((op) =>
      op.kind === 'addChips'
        ? `+${op.chips} PLONKS`
        : op.kind === 'addMult'
          ? `+${op.milli / 1000} mult`
          : `×${op.factorMilli / 1000} mult`,
    );
    if (e.cash) ops.push(`+$${e.cash}`);
    const action =
      e.kind === 'pulse'
        ? 'Neighbor pulse'
        : p.part === 'escrowPeg'
          ? 'Pot collected'
          : e.face === 0
            ? 'Blue hit'
            : 'Red hit';
    return [action, ...ops].join(' · ');
  }
  function draw(tick: number) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const peg of pegs) {
      const part = scene.placements.get(peg.id);
      circle(
        peg.x,
        peg.y,
        part ? 11 : 5,
        part ? PART_JEWELS[part] : '#ad9e83',
        part ? '#463e30' : undefined,
      );
    }
    // A persistent outline makes the featured peg readable among helpers before the first hit.
    for (const peg of pins) {
      ctx.strokeStyle = '#61513f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x(peg.x), y(peg.y), 16 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    const cue = cues.findLast((e) => e.tick <= tick);
    const warp = cues.find((e) => e.kind === 'warp' && e.tick >= tick && e.tick - tick <= 22);
    const highlight =
      warp?.kind === 'warp' ? warp.toPegId : cue && 'pegId' in cue ? cue.pegId : undefined;
    if (highlight !== undefined && (warp || (cue && tick - cue.tick < 32))) {
      const peg = pegs[highlight]!;
      const ink = cue && 'ops' in cue ? scoreInk(cue) : undefined;
      ctx.strokeStyle = ink !== undefined ? cssInk(ink) : '#583d8d';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(x(peg.x), y(peg.y), 18 * scale, 0, Math.PI * 2);
      ctx.stroke();
      if (cue?.kind === 'pulse') {
        const source = pegs[cue.sourcePegId]!;
        ctx.beginPath();
        ctx.moveTo(x(source.x), y(source.y));
        ctx.lineTo(x(peg.x), y(peg.y));
        ctx.stroke();
      }
    }
    for (const track of drop.tracks) {
      const i = Math.floor(tick - track.startTick);
      if (i < 0 || i >= track.xs.length) continue;
      circle(track.xs[i]!, track.ys[i]!, 13, track.faces[i] ? '#bf593c' : '#437bb3', '#fff1cc');
    }
    const text = cue ? description(cue) : 'Watch the highlighted peg';
    if (caption.textContent !== text) caption.textContent = text;
  }
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);
  const reduced =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.dataset.motion === 'reduced';
  function replay() {
    stop();
    if (reduced) {
      draw(payoff?.tick ?? first);
      return;
    }
    const start = performance.now();
    function advance(now: number) {
      const tick = Math.min(end, begin + ((now - start) / 1000) * PHYSICS.tickHz * 0.62);
      draw(tick);
      if (tick < end) frame = requestAnimationFrame(advance);
    }
    advance(start);
  }
  panel.append(canvas, caption, button('Replay', 'btn', replay));
  replay();
  return { panel, stop };
}
