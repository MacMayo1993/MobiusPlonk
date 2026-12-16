import {
  catcherBins,
  PARTS,
  trapdoorCatches,
  encounter,
  activeChoices,
  buildPegs,
  bandAnchors,
  isExhibit,
  strength,
  type Cabinet,
  type DropFrame,
  type Exhibit,
  type RelicId,
  type RunState,
} from '../core/index.ts';
import { el } from './dom.ts';

/** A read-only drawing on the playfield plane. No new hit targets over the meter. */
export function mountExhibitGlass(cab: Cabinet, top: number, height: number) {
  const overlay = el('div', 'house-glass exhibit-glass');
  const pegs = buildPegs(cab);
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('app')!.append(overlay);
  const left = cab.railLeft,
    right = cab.railRight,
    width = right - left;
  const gold = '#ffda78',
    blue = '#7cdeff',
    red = '#ff9078';
  let play: ((tick: number) => void) | undefined;
  function show(run: RunState | null, active: readonly RelicId[], drop?: DropFrame) {
    play = undefined;
    overlay.hidden = true;
    overlay.replaceChildren();
    if (
      !run ||
      (!active.some(isExhibit) && run.exhibits?.pawn === undefined && !run.boardMemory?.coats)
    )
      return;
    const choices = activeChoices(run, cab);
    const has = (id: Exhibit) => active.includes(id);
    const at = (id: Exhibit, fallback: number) => choices[id]?.[0] ?? fallback;
    const trace = run.exhibits?.trace;
    let art = '';
    const ring = (n: number | undefined, color: string, r = 17, pattern = '') => {
      const p = n === undefined ? undefined : pegs[n];
      if (!p) return;
      art +=
        '<circle cx="' +
        p.x +
        '" cy="' +
        p.y +
        '" r="' +
        r +
        '" stroke="' +
        color +
        '" stroke-dasharray="' +
        (pattern || 'none') +
        '"/>';
    };
    if (run.exhibits?.pawn !== undefined) ring(run.exhibits.pawn, '#f2bb75', 19, '4 6');
    // A small arc fills in thirds as coats dry, without covering the peg icon.
    for (const [key, value] of Object.entries(run.boardMemory?.coats ?? {})) {
      const peg = pegs[Number(key)];
      if (!peg || run.hazards.some((h) => h.pegId === peg.id)) continue;
      const percent = (100 * value) / PARTS.wetPaintPeg.params.maxCoatMilli;
      art += `<circle cx="${peg.x}" cy="${peg.y}" r="15" pathLength="100" stroke="#59e0c4" stroke-width="2" stroke-dasharray="${percent} 100"/>`;
    }
    if (has('wetPaint'))
      for (const hit of trace?.paint.slice(0, strength('wetPaint', run.relicRanks?.wetPaint)) ?? [])
        ring(hit.peg, hit.face ? red : blue, 16, hit.face ? '8 4' : '');
    if (has('afterimage')) for (const n of trace?.trail ?? []) ring(n, '#cfbcff', 20, '3 6');
    if (has('bookmark'))
      ring(trace?.stops.find((t) => t.event === choices.bookmark?.[0])?.peg, gold, 23);
    if (has('stencil')) ring(choices.stencil?.[1], blue, 18);
    if (has('badPress')) ring(choices.badPress?.[1], '#80ebac', 20);
    if (has('forbiddenFruit')) ring(choices.forbiddenFruit?.[0], red, 21, '14 4');
    if (has('safetyPin')) ring(choices.safetyPin?.[1], gold, 20, '6 4');
    const hidden = new Set(has('vanishingPoint') ? choices.vanishingPoint : []);
    for (const n of hidden) ring(n, '#c6dbed', 12, '2 6');
    if (has('rubberBand')) {
      const [a, b] = bandAnchors(cab, pegs, hidden, choices.rubberBand).map((n) => pegs[n]);
      if (a && b)
        art += `<path data-band="" d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${gold}" stroke-width="5"/>`;
    }
    if (has('mobiusScissors')) {
      const n = at('mobiusScissors', Math.floor((cab.rows.length - 1) / 2));
      const y = (cab.rows[n]!.y + cab.rows[n + 1]!.y) / 2;
      art += `<path data-cut="" d="M${left} ${y}H${right}" stroke="${red}" stroke-dasharray="8 7"/>`;
    }
    if (has('binaryStar')) {
      const y = cab.rows[at('binaryStar', Math.floor(cab.rows.length / 2))]!.y;
      art += `<path d="M${left} ${y}h27M${right} ${y}h-27" stroke="${blue}" stroke-width="6"/>`;
    }
    if (has('kleinBottle')) {
      const x = at('kleinBottle', 0) ? right : left;
      const y = ((cab.topBins?.bottom ?? cab.launchY) + cab.binTop) / 2;
      art += `<path d="M${x} ${y - 40}v80m-8-8 8 8 8-8M${x - 8} ${y - 32}l8-8 8 8" stroke="${gold}"/>`;
    }
    const n = cab.bins.length;
    const rotation = has('carousel') ? choices.carousel?.[0] : 0;
    const shift = rotation === 1 ? 1 : rotation === 2 ? -1 : 0;
    const swapped = has('trapdoor') && encounter(run, cab).swapped;
    for (const upper of [false, true]) {
      const y = upper ? cab.topBins?.bottom : cab.binTop;
      if (y === undefined) continue;
      const dir = upper ? 1 : -1;
      const x = (c: number) => left + (width * (c + 0.5)) / n;
      if (has('trapdoor')) {
        const bins = catcherBins(cab, upper, shift, swapped);
        bins.forEach((bin, i) => {
          if (!trapdoorCatches(bin, i + (upper ? n : 0), choices.trapdoor?.[0])) return;
          art += `<path data-trap="" d="M${x(i) - 16} ${y}l16 ${dir * 15} 16 ${-dir * 15}" stroke="${red}" stroke-width="6"/>`;
        });
      }
      if (has('calledShot')) {
        const center = x(at('calledShot', Math.floor(n / 2)));
        art += `<path d="M${center - 24} ${y}v${dir * 15}M${center + 24} ${y}v${dir * 15}" stroke="${gold}" stroke-width="5"/>`;
      }
    }
    const shadow = has('antipodalTwins') && drop;
    if (shadow)
      art += `<circle data-shadow="" r="${cab.discRadius}" stroke="${blue}" stroke-dasharray="6 4" visibility="hidden"/>`;
    if (drop && has('hotPotato'))
      art += '<circle data-holder="" r="18" stroke="' + gold + '" visibility="hidden"/>';
    if (drop && (has('windingNumber') || has('glassCannon')))
      for (const t of drop.tracks) {
        if (has('glassCannon'))
          art +=
            '<circle data-rim="' +
            t.discId +
            '" r="19" stroke="' +
            gold +
            '" stroke-width="4" pathLength="100" visibility="hidden"/>';
        if (has('windingNumber'))
          art +=
            '<text data-wraps="' +
            t.discId +
            '" font-size="18" font-weight="700" text-anchor="middle" stroke="#192236" fill="white" paint-order="stroke" visibility="hidden"/>';
      }
    if (!art) return;
    overlay.innerHTML = `<svg viewBox="${left} ${top} ${width} ${height}" preserveAspectRatio="none" fill="none" stroke-width="3" stroke-linecap="round" opacity=".92">${art}</svg>`;
    overlay.hidden = false;
    if (!drop) return;
    const ghost = overlay.querySelector('[data-shadow]'),
      star = overlay.querySelector('[data-holder]');
    let count = drop.tracks.length;
    const rim = Array.from(overlay.querySelectorAll('[data-rim]')).map((node) => ({
      node,
      id: Number(node.getAttribute('data-rim')),
    }));
    const counts = Array.from(overlay.querySelectorAll('[data-wraps]')).map((node) => ({
      node,
      id: Number(node.getAttribute('data-wraps')),
    }));
    const charges = new Map<number, number>(),
      wraps = new Map<number, number>();
    const cues = drop.ledger;
    let cursor = 0,
      holder = -1;
    const position = (node: Element, id: number, tick: number, mirror: boolean, text = false) => {
      const track = drop.tracks[id],
        i = tick - (track?.startTick ?? 0);
      if (!track || i < 0 || i >= track.xs.length) {
        node.setAttribute('visibility', 'hidden');
        return;
      }
      const x = track.xs[i]!,
        y = track.ys[i]!;
      node.setAttribute('visibility', 'visible');
      if (text) {
        node.setAttribute('x', String(x));
        node.setAttribute('y', String(y - 25));
        return;
      }
      node.setAttribute('cx', String(mirror ? left + right - x : x));
      node.setAttribute(
        'cy',
        String(mirror ? (cab.topBins?.bottom ?? cab.launchY) + cab.binTop - y : y),
      );
    };
    play = (tick) => {
      // Splits and returns create new tracks after launch on a steered board.
      while (count < drop.tracks.length) {
        const id = drop.tracks[count++]!.discId;
        for (const [nodes, attr] of [
          [rim, 'data-rim'],
          [counts, 'data-wraps'],
        ] as const) {
          const first = nodes[0]?.node;
          if (!first) continue;
          const node = first.cloneNode(false) as Element;
          node.setAttribute(attr, String(id));
          node.removeAttribute('stroke-dasharray');
          node.setAttribute('visibility', 'hidden');
          first.parentNode?.appendChild(node);
          nodes.push({ node, id });
        }
      }
      while (cursor < cues.length && cues[cursor]!.tick <= tick) {
        const e = cues[cursor++]!;
        if (e.kind === 'cross' && !e.tolled && counts.length)
          wraps.set(e.discId, (wraps.get(e.discId) ?? 0) + (e.from === 'left' ? -1 : 1));
        if (e.kind === 'contact' && e.compounded) charges.delete(e.discId);
        if (e.kind !== 'relic' || e.cardStamp) continue;
        if (e.relic === 'glassCannon') {
          const max = strength('glassCannon', run.relicRanks?.glassCannon);
          const loss = e.ops[0];
          const charge = e.structural
            ? Math.max(
                0,
                (charges.get(e.discId) ?? 0) + (loss?.kind === 'addMult' ? loss.milli : 0),
              )
            : max;
          charges.set(e.discId, charge);
          rim
            .find((n) => n.id === e.discId)
            ?.node.setAttribute('stroke-dasharray', String((100 * charge) / max) + ' 100');
        }
        if (e.fusion || (e.relic === 'tradingPlaces' && e.ops.some((op) => op.kind === 'addMult')))
          charges.delete(e.discId);
        if (e.relic === 'hotPotato') holder = e.structural ? e.discId : -1;
        if (e.fusion?.otherId === holder) holder = e.discId;
        const mark =
          e.relic === 'trapdoor'
            ? 'trap'
            : e.relic === 'mobiusScissors'
              ? 'cut'
              : e.relic === 'rubberBand' && e.note === 'Band snapped'
                ? 'band'
                : null;
        if (mark) overlay.querySelectorAll('[data-' + mark + ']').forEach((node) => node.remove());
      }
      for (const { node, id } of rim) {
        if (charges.get(id)) position(node, id, Math.trunc(tick), false);
        else node.setAttribute('visibility', 'hidden');
      }
      for (const { node, id } of counts)
        if (wraps.has(id)) {
          const n = wraps.get(id)!;
          const text = (n > 0 ? '+' : '') + n;
          if (node.textContent !== text) node.textContent = text;
          position(node, id, Math.trunc(tick), false, true);
        }
      if (ghost) position(ghost, 0, Math.trunc(tick), true);
      if (star) position(star, holder, Math.trunc(tick), false);
    };
  }
  return { overlay, show, tick: (t: number) => play?.(t) };
}
