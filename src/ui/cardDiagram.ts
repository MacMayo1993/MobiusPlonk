import {
  chordEndpoints,
  buildPegs,
  RELICS,
  PLONK_RANK,
  type RunState,
  type Cabinet,
  type DropResult,
  type RelicId,
} from '../core/index.ts';
import { el } from './dom.ts';

export interface CardDiagram {
  cab: Cabinet;
  run: RunState;
  last?: DropResult;
}
export function diagramFor(
  id: RelicId,
  cab: Cabinet,
  run: RunState,
  last?: DropResult,
): CardDiagram | undefined {
  if (
    !['heavyCoin', 'lodestone', 'euclidsChord', 'rowLedger', 'columnLedger', 'kleinLoop'].includes(
      id,
    )
  )
    return;
  return { cab, run, ...(last ? { last } : {}) };
}

/** A measured inset of this cabinet, drawn only when the player opens the card. */
export function cardDiagram(id: RelicId, { cab, run, last }: CardDiagram): HTMLElement {
  const ns = 'http://www.w3.org/2000/svg';
  const fig = el('figure', 'card-diagram');
  const svg = document.createElementNS(ns, 'svg');
  const heavy = id === 'heavyCoin',
    pull = id === 'lodestone',
    chord = id === 'euclidsChord',
    klein = id === 'kleinLoop';
  svg.setAttribute('viewBox', heavy ? '0 0 140 54' : '0 0 ' + cab.width + ' ' + cab.height);
  svg.setAttribute('aria-hidden', 'true');
  const dot = (x: number, y: number, r: number, fill: string, stroke = 'none') => {
    const c = document.createElementNS(ns, 'circle');
    for (const [k, v] of Object.entries({
      cx: x,
      cy: y,
      r,
      fill,
      stroke,
      'stroke-width': heavy ? 1 : 4,
    }))
      c.setAttribute(k, String(v));
    svg.append(c);
  };
  const max = run.relicRanks?.[id] === PLONK_RANK;
  const pegs = buildPegs(cab);
  const hits = new Map<number, number>();
  for (const e of last?.ledger ?? [])
    if (e.kind === 'contact' && (!klein || !e.passed))
      hits.set(e.pegId, 1 + (hits.get(e.pegId) ?? 0));
  const text = el('figcaption');
  if (heavy) {
    const scale =
      (max ? RELICS.heavyCoin.params.plonkRadiusMilli : RELICS.heavyCoin.params.radiusMilli) / 1000;
    svg.classList.add('coin-comparison');
    dot(36, 27, cab.discRadius, '#4177a6', '#153c5c');
    dot(104, 27, cab.discRadius * scale, '#b56635', '#603715');
    text.textContent = 'Standard  ·  Heavy Coin (+' + Math.round((scale - 1) * 100) + '% diameter)';
  } else {
    const parts = new Set(run.placements.map((p) => p.pegId));
    const unique = [...hits.keys()];
    const pair = chord
      ? chordEndpoints(cab, pegs, run.chord)?.map((p) => p.id)
      : klein && unique.length >= 4
        ? [unique[0]!, unique[3]!]
        : undefined;
    if (pull)
      for (const p of pegs)
        if (parts.has(p.id))
          dot(
            p.x,
            p.y,
            max ? RELICS.lodestone.params.plonkReach : RELICS.lodestone.params.reach,
            '#4278a52b',
            '#4278a5',
          );
    if (pair) {
      const [a, b] = pair.map((i) => pegs[i]!);
      const line = document.createElementNS(ns, 'line');
      for (const [k, v] of Object.entries({
        x1: a!.x,
        y1: a!.y,
        x2: b!.x,
        y2: b!.y,
        stroke: '#93422e',
        'stroke-width': 6,
      }))
        line.setAttribute(k, String(v));
      svg.append(line);
    }
    for (const p of pegs) {
      const hit = hits.get(p.id) ?? 0;
      const hot = pull ? parts.has(p.id) : pair ? pair.includes(p.id) : hit > 0;
      dot(
        p.x,
        p.y,
        hot ? (pull || pair ? 16 : Math.min(21, 10 + hit * 2)) : 8,
        hot ? (pull ? '#326992' : '#a94527') : '#8c8474',
      );
    }
    text.textContent = pull
      ? 'Blue circles show pull range.'
      : pair
        ? klein
          ? 'Last route · first and fourth solid pegs.'
          : 'Current portal route.'
        : last
          ? 'Last drop · larger marks mean more hits.'
          : 'No previous route yet.';
  }
  fig.append(svg, text);
  return fig;
}
