import { buildPegs, type Cabinet } from '../core/index.ts';
import type { RoundContributions } from '../app/roundContributions.ts';
import { el, button, compactScore, score } from './dom.ts';

export function mountHeatmap(cab: Cabinet, top: number, height: number) {
  const pegs = buildPegs(cab);
  const overlay = el('div', 'house-glass heat-glass');
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('app')!.append(overlay);
  let data: RoundContributions | null = null,
    counts = true;
  const bar = el('div', 'heat-key');
  const legend = el('span');
  legend.setAttribute('role', 'status');
  const toggle = button('Heatmap', 'btn', () => show(!!overlay.hidden));
  const hits = button('Hits', 'btn', () => {
    counts = true;
    draw();
  });
  const points = button('Points', 'btn', () => {
    counts = false;
    draw();
  });
  bar.append(hits, points, legend);
  let selected: number | null = null;
  const hint = 'Use arrow keys to inspect sockets';
  hits.title = points.title = hint;
  bar.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (selected === null) return inspect(0);
    const p = pegs[selected]!;
    const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const next = vertical
      ? pegs
          .filter((q) => q.row === p.row + step)
          .sort((a, b) => Math.abs(p.x - a.x) - Math.abs(p.x - b.x))[0]
      : pegs.find((q) => q.row === p.row && q.col === p.col + step);
    if (next) inspect(next.id);
  });
  function inspect(id: number) {
    if (selected !== null)
      overlay.querySelector('[data-peg="' + selected + '"]')?.classList.remove('reading');
    selected = id;
    overlay.querySelector('[data-peg="' + id + '"]')?.classList.add('reading');
    const p = pegs[id]!;
    legend.textContent =
      'Row ' +
      (p.row + 1) +
      ' · Peg ' +
      (p.col + 1) +
      ' · ' +
      (data?.pegHits ? (data.pegHits[id] ?? 0) : '–') +
      ' hits · ' +
      score(data?.pegPoints?.[id] ?? 0) +
      ' pts';
  }
  function draw() {
    selected = null;
    hits.setAttribute('aria-pressed', String(counts));
    points.setAttribute('aria-pressed', String(!counts));
    const values = counts ? data?.pegHits : data?.pegPoints;
    const active = pegs.filter((p) => (data?.pegHits?.[p.id] ?? 0) > 0).length;
    const max = Math.max(1, ...pegs.map((p) => Math.abs(values?.[p.id] ?? 0)));
    legend.textContent = counts
      ? active + ' of ' + pegs.length + ' pegs hit'
      : 'Gains · gold / losses · red';
    const shapes = pegs
      .map((p) => {
        const n = values?.[p.id] ?? 0;
        const scale = Math.sqrt(Math.abs(n) / max);
        const r = n ? 17 + 9 * scale : 10;
        const color = n < 0 ? '#ff7357' : counts ? '#54ceff' : '#ffcc5b';
        return `<g data-peg="${p.id}" transform="translate(${p.x} ${p.y})">
      <circle r="${r + 4}" fill="#111827" stroke="${n ? color : '#978779'}" stroke-width="${n ? 3 : 1.5}"/>
      <circle r="${r}" fill="${color}" opacity="${n ? 0.28 + 0.72 * scale : 0}"/>
      ${n ? `<text y="6" fill="${scale > 0.35 ? '#121b24' : '#fff'}" font-size="${Math.min(21, (3 * r) / compactScore(n).length)}" text-anchor="middle" font-weight="bold">${compactScore(n)}</text>` : ''}</g>`;
      })
      .join('');
    overlay.innerHTML = `<svg viewBox="${cab.railLeft} ${top} ${cab.railRight - cab.railLeft} ${height}" preserveAspectRatio="none">${shapes}</svg>`;
  }
  function show(visible: boolean) {
    overlay.hidden = bar.hidden = !visible;
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.textContent = visible ? 'Hide map' : 'Heatmap';
    if (visible) {
      draw();
      if (toggle.matches(':focus-visible')) (counts ? hits : points).focus({ preventScroll: true });
    }
  }
  show(false);
  return {
    overlay,
    toggle,
    bar,
    inspect,
    update(setup: boolean, next: RoundContributions | null) {
      data = next;
      hits.disabled = !next?.pegHits;
      if (overlay.hidden) counts = !!next?.pegHits;
      toggle.disabled = !next?.pegHits && !Object.keys(next?.pegPoints ?? {}).length;
      if (!setup || toggle.disabled) show(false);
    },
  };
}
