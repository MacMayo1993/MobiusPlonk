import { buildPegs, type Cabinet } from '../core/index.ts';
import type { MapMode } from '../app/pegMoments.ts';
import type { RoundContributions } from '../app/roundContributions.ts';
import { el, button, compactScore, score } from './dom.ts';

export function mountHeatmap(
  cab: Cabinet,
  top: number,
  height: number,
  replay: (mode: MapMode, peg: number) => boolean,
) {
  const pegs = buildPegs(cab);
  // Keep the small sockets legible on phones. The legend always shows the exact total.
  const abbreviated = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumSignificantDigits: 2,
  });
  const overlay = el('div', 'house-glass heat-glass');
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('app')!.append(overlay);
  let data: RoundContributions | null = null,
    mode: MapMode = 'hits';
  const bar = el('div', 'heat-key');
  const legend = el('span');
  legend.setAttribute('role', 'status');
  const toggle = button('Heatmap', 'btn', () => show(!!overlay.hidden));
  const modes: MapMode[] = ['hits', 'value', 'synergy', 'losses'];
  const controls = modes.map((key) => {
    const tab = button(key[0]!.toUpperCase() + key.slice(1), 'btn', () => {
      mode = key;
      draw();
    });
    tab.title = 'Arrow keys inspect pegs. Enter plays the selected interaction.';
    return tab;
  });
  bar.append(...controls, legend);
  let selected: number | null = null;
  function values() {
    if (mode === 'synergy') return data?.pegLinks;
    if (mode === 'losses') return data?.pegLosses;
    return mode === 'hits' ? data?.pegHits : data?.pegPoints;
  }
  function jump(id: number) {
    inspect(id);
    if (!replay(mode, id)) legend.textContent += ' · No replay';
  }
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && selected !== null) {
      e.preventDefault();
      jump(selected);
      return;
    }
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
    const n = values()?.[id] ?? 0;
    const unit =
      mode === 'synergy'
        ? 'linked hits'
        : mode === 'losses'
          ? 'pts lost'
          : mode === 'hits'
            ? 'hits'
            : 'net pts';
    legend.textContent = 'R' + (p.row + 1) + ' C' + (p.col + 1) + ' · ' + score(n) + ' ' + unit;
  }
  function draw() {
    selected = null;
    controls.forEach((tab, i) => tab.setAttribute('aria-pressed', String(mode === modes[i])));
    const totals = values();
    const max = Math.max(1, ...pegs.map((p) => Math.abs(totals?.[p.id] ?? 0)));
    const key = {
      hits: 'Direct hits',
      value: 'Net points',
      synergy: 'Linked hits',
      losses: 'Points lost',
    };
    const any = Object.values(totals ?? {}).some(Boolean);
    legend.textContent = key[mode] + (any ? ' · Tap a peg to replay' : ' · None recorded');
    const shapes = pegs
      .map((p) => {
        const n = totals?.[p.id] ?? 0;
        const label =
          Math.abs(n) < 1000 || Math.abs(n) >= 1e15 ? compactScore(n) : abbreviated.format(n);
        const scale = Math.sqrt(Math.abs(n) / max);
        const r = n ? 17 + 9 * scale : 10;
        const color =
          mode === 'losses' || n < 0
            ? '#ff826b'
            : mode === 'synergy'
              ? '#64e4bd'
              : mode === 'hits'
                ? '#54ceff'
                : '#ffcc5b';
        return `<g data-peg="${p.id}" transform="translate(${p.x} ${p.y})">
      <circle r="${r + 4}" fill="#111827" stroke="${n ? color : '#978779'}" stroke-width="${n ? 3 : 1.5}"/>
      <circle r="${r}" fill="${color}" opacity="${n ? 0.28 + 0.72 * scale : 0}"/>
      ${n ? `<text y="6" fill="${scale > 0.35 ? '#121b24' : '#fff'}" font-size="${Math.min(21, (3.45 * r) / label.length)}" text-anchor="middle" font-weight="bold">${label}</text>` : ''}</g>`;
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
      if (toggle.matches(':focus-visible'))
        controls[modes.indexOf(mode)]!.focus({ preventScroll: true });
    }
  }
  show(false);
  return {
    overlay,
    toggle,
    bar,
    inspect: jump,
    update(setup: boolean, next: RoundContributions | null) {
      data = next;
      controls[0]!.disabled = !next?.pegHits;
      if (overlay.hidden) mode = next?.pegHits ? 'hits' : 'value';
      toggle.disabled = !next?.pegHits && !Object.keys(next?.pegPoints ?? {}).length;
      if (!setup || toggle.disabled) show(false);
    },
  };
}
