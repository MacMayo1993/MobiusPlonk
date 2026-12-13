import {
  buildPegs,
  canDraw,
  drawPoint,
  DRAWING,
  HOUSE_RULES,
  PARTS,
  PLANS,
  PLAN_IDS,
  VISITORS,
  type Cabinet,
  type Command,
  type Drawing,
  type Encounter,
  type Peg,
  type PlanId,
  type RunState,
} from '../core/index.ts';
import { el, button, money } from './dom.ts';
import type { ModalHost } from './modal.ts';
import './constructions.css';

type Order = (command: Command) => boolean;
const xy = (p: { x: number; y: number }) => p.x.toFixed(1) + ' ' + p.y.toFixed(1);
const ring = (p: Peg, r: number) => `<circle cx="${p.x}" cy="${p.y}" r="${r}"/>`;
function blueprint(d: Drawing, pegs: readonly Peg[]) {
  const a = pegs[d.from]!,
    b = pegs[d.to]!;
  const path =
    'M' + Array.from({ length: 51 }, (_, i) => xy(drawPoint(d.kind, a, b, i / 50))).join(' L');
  const r = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2) * DRAWING.lensRatio;
  const arc = d.kind === 'vesica' ? `<g class="lens">${ring(a, r)}${ring(b, r)}</g>` : '';
  const kick = d.kind === 'tangent' ? (b.x < 300 ? -1 : 1) : 0;
  const forks = (d.kind === 'bisector' ? [-1, 1] : kick ? [kick] : [])
    .map(
      (side) =>
        `<path class="kick" transform="translate(${xy(b)}) scale(${side} 1)" d="M12 0H46 M37 -8L46 0L37 8"/>`,
    )
    .join('');
  const pivot = drawPoint(d.kind, a, b, 0.78),
    tip = drawPoint(d.kind, a, b, 0.8);
  const angle = (Math.atan2(tip.y - pivot.y, tip.x - pivot.x) * 180) / Math.PI;
  return `<g class="instrument ${d.kind}">${arc}
 <path class="bevel" d="${path}"/><path class="channel" d="${path}"/><path class="engraving" d="${path}"/>
 <g class="joints">${ring(a, 19)}${ring(b, 15)}</g>${forks}
 <path class="pointer" d="M-8 -8 L6 0 L-8 8" transform="translate(${xy(pivot)}) rotate(${angle})"/></g>`;
}
export function mountInstruments(
  board: HTMLElement,
  cab: Cabinet,
  top: number,
  height: number,
  host: ModalHost,
  order: Order,
) {
  const pegs = buildPegs(cab);
  const overlay = el('div', 'house-glass');
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('app')!.append(overlay);
  let run: RunState | null = null;
  let plan: Encounter | null = null;
  let progress = 0;
  const badge = button('', 'house-badge', () => {
    if (!plan || !run) return;
    const body = el('div', 'modal-body house-notes');
    const visitor = plan.visitor;
    if (visitor) {
      body.append(el('h3', '', VISITORS[visitor].name), el('p', '', VISITORS[visitor].text));
      if (visitor === 'collector' && plan.taken.length) {
        const part = run.placements.find((p) => p.pegId === plan!.taken[0])?.part;
        if (part) body.append(el('p', '', PARTS[part].name + ' is on loan.'));
      }
      if (visitor === 'curator')
        body.append(
          el(
            'p',
            '',
            plan.covered.length
              ? 'Covered frames · ' + plan.covered.map((i) => i + 1).join(', ')
              : 'No cards to cover.',
          ),
        );
      if (visitor === 'auctioneer' && !run.bid) {
        for (const offer of ['pass', 'premium'] as const) {
          const price = plan.price + (offer === 'premium' ? HOUSE_RULES.premiumExtra : 0);
          const buy = button(
            (offer === 'pass' ? 'Protect mult' : 'Protect + 25%') + ' · ' + money(price),
            'btn',
            () => {
              if (order({ type: 'bid', offer })) modal.close();
            },
          );
          buy.disabled = price > run.cash;
          body.append(buy);
        }
      }
    }
    for (const d of run.drawings ?? [])
      body.append(
        el('h3', '', PLANS[d.kind].name + ' · ' + d.left + ' left'),
        el('p', '', PLANS[d.kind].text),
      );
    const modal = host.open({ title: 'House rules', body });
  });
  badge.hidden = true;
  board.append(badge);
  function route() {
    if (!plan || plan.visitor !== 'cartographer') return;
    const target = plan.route[progress];
    for (const marker of overlay.querySelectorAll<SVGGElement>('[data-column]'))
      marker.style.display = Number(marker.dataset.column) === target ? '' : 'none';
    badge.textContent =
      target === undefined
        ? 'Route complete ✓'
        : 'Trace ' +
          plan.route
            .slice(progress)
            .map((n) => n + 1)
            .join(' → ');
  }
  return {
    overlay,
    land(bin: number) {
      if (plan?.visitor === 'cartographer' && plan.route[progress] === bin) {
        progress++;
        route();
      }
    },
    show(state: RunState | null, c: Encounter | null, playing: boolean) {
      run = state;
      plan = c;
      const drawings = state?.drawings ?? [];
      overlay.hidden = !state || !c || !(c.visitor || drawings.length);
      badge.hidden = overlay.hidden || !!state?.workshop;
      badge.disabled = playing;
      if (!state || !c || overlay.hidden) return;
      const v = c.visitor;
      const labels = {
        bookmaker: 'Bet on ' + (c.column + 1) + ' · avoid',
        collector: 'The Collector',
        cartographer: 'Trace',
        curator: !c.covered.length
          ? 'The Curator'
          : 'Curator · ' + c.covered.map((i) => i + 1).join(' & '),
        illusionist: c.swapped ? 'Catchers swapped' : 'Catchers normal',
        mimic: 'Mimic · up to −' + c.gain.toLocaleString('en-US'),
        mathematician: 'Ratio · 10–100',
        auctioneer: state.bid
          ? state.bid === 'premium'
            ? 'Premium · +25%'
            : 'Protected'
          : playing
            ? 'House · −25%'
            : 'Bid from ' + money(c.price),
      };
      badge.textContent = v ? labels[v] : 'Constructions · ' + drawings.length;
      badge.title = [
        v && VISITORS[v].text,
        ...drawings.map((d) => PLANS[d.kind].name + ' · ' + d.left + ' left'),
      ]
        .filter(Boolean)
        .join(' ');
      const w = cab.railRight - cab.railLeft;
      const markers = v === 'bookmaker' ? [c.column] : v === 'cartographer' ? c.route : [];
      progress = c.progress;
      overlay.innerHTML = `<svg viewBox="${cab.railLeft} ${top} ${w} ${height}" preserveAspectRatio="none">
 <defs><radialGradient id="orb-brass" cx="30%" cy="22%" r="78%"><stop stop-color="#fff9d2"/><stop offset=".45" stop-color="#d4a451"/><stop offset="1" stop-color="#815522"/></radialGradient></defs>
 ${drawings.map((d) => blueprint(d, pegs)).join('')}
 ${c.taken.map((i) => `<g class="sequestered">${ring(pegs[i]!, 32)}<path d="M-16 -16L16 16M-16 16L16 -16" transform="translate(${xy(pegs[i]!)})"/></g>`).join('')}
 ${markers.map((index) => `<g class="wager" data-column="${index}">${[(cab.topBins?.bottom ?? 80) - 12, cab.binTop + 12].map((y) => `<g transform="translate(${cab.railLeft + ((index + 0.5) * w) / cab.bins.length} ${y})"><circle r="13" fill="url(#orb-brass)"/><text y="6">${index + 1}</text></g>`).join('')}</g>`).join('')}
 </svg>`;
      route();
    },
  };
}
export function openConstructions(host: ModalHost, run: RunState, cab: Cabinet, order: Order) {
  const pegs = buildPegs(cab),
    existing = run.drawings ?? [];
  const body = el('section', 'drawing-book');
  const close = button('Back', 'btn', () => modal.close());
  const top = el('header');
  top.append(close, el('h2', '', 'Constructions'), el('b', '', money(run.cash)));
  const sheet = el('div', 'drawing-sheet');
  body.append(top, sheet);
  const modal = host.open({
    title: 'Constructions',
    body,
    fullPage: true,
    className: 'drawing-scrim',
  });
  const list = (restore?: PlanId) => {
    const grid = el('div', 'drawing-grid');
    sheet.replaceChildren(
      el(
        'p',
        'drawing-caption',
        `${existing.length} of ${DRAWING.slots} fitted · Lasts ${DRAWING.life} drops`,
      ),
      grid,
    );
    for (const kind of PLAN_IDS) {
      const def = PLANS[kind];
      const card = button('', 'plan-card', () => place(kind));
      const art = el('span');
      const sample = [
        { x: kind === 'vesica' ? 91 : 54, y: kind === 'vesica' ? 70 : 42 },
        {
          x: kind === 'vesica' ? 151 : kind === 'tangent' ? 100 : kind === 'bisector' ? 134 : 188,
          y: kind === 'vesica' ? 70 : 104,
        },
      ] as Peg[];
      art.innerHTML = `<svg aria-hidden="true" viewBox="0 0 242 146">${blueprint({ kind, from: 0, to: 1, left: 3 }, sample)}</svg>`;
      card.append(art, el('strong', '', def.name), el('b', '', money(def.price)));
      card.disabled = existing.length >= DRAWING.slots;
      grid.append(card);
      if (kind === restore) card.focus();
    }
    // Frame the complete illustration, including forks, joints and the spiral.
    // Read the eight mounted samples together, never the live board geometry.
    const samples = Array.from(grid.querySelectorAll('svg'), (svg) => ({
      svg,
      box: svg.getBBox(),
    }));
    for (const { svg, box } of samples) {
      const x = box.x + box.width / 2 - 121;
      const y = box.y + box.height / 2 - 73;
      svg.setAttribute('viewBox', `${x} ${y} 242 146`);
    }
    for (const d of existing)
      sheet.append(el('p', 'drawing-active', PLANS[d.kind].name + ' · ' + d.left + ' drops left'));
    if (existing.length === DRAWING.slots)
      sheet.append(
        el('p', 'drawing-caption', 'Both slots filled. Use Undo or play until one expires.'),
      );
  };
  const place = (kind: PlanId) => {
    const def = PLANS[kind];
    const board = el('div', 'drawing-map');
    const map = el('div', 'drawing-preview');
    const note = el('p', 'drawing-caption');
    note.setAttribute('aria-live', 'polite');
    let from: number | null = null,
      to: number | null = null;
    const fit = button('', 'btn btn-primary', () => {
      if (from !== null && to !== null && order({ type: 'construct', kind, from, to }))
        modal.close();
    });
    const first = pegs[0]!.y - 28,
      last = pegs.at(-1)!.y + 28;
    const dots = pegs.map((p) => {
      const dot = button('', 'drawing-peg', () => {
        if (from === null || from === p.id || to !== null) {
          from = from === p.id ? null : p.id;
          to = null;
        } else to = p.id;
        refresh();
      });
      dot.style.left = ((p.x - cab.railLeft) * 100) / (cab.railRight - cab.railLeft) + '%';
      dot.style.top = ((p.y - first) * 100) / (last - first) + '%';
      const part = run.placements.find((x) => x.pegId === p.id);
      if (part) dot.classList.add('has-part');
      dot.setAttribute(
        'aria-label',
        `Row ${p.row + 1} peg ${p.col + 1}` + (part ? ' · ' + PARTS[part.part].name : ''),
      );
      return dot;
    });
    board.append(map, ...dots);
    function refresh() {
      note.textContent =
        from === null
          ? 'Choose an entrance peg'
          : to === null
            ? 'Choose a lit exit · tap the entrance to reset'
            : 'Check the path or tap a new entrance';
      const preview = from !== null && to !== null ? [{ kind, from, to, left: DRAWING.life }] : [];
      map.innerHTML = `<svg viewBox="${cab.railLeft} ${first} ${cab.railRight - cab.railLeft} ${last - first}" preserveAspectRatio="none">${[...existing, ...preview].map((d) => blueprint(d, pegs)).join('')}</svg>`;
      dots.forEach((dot, i) => {
        dot.disabled =
          from === null || to !== null
            ? !pegs.some((p) => canDraw(cab, existing, kind, i, p.id, pegs))
            : from !== i && !canDraw(cab, existing, kind, from, i, pegs);
        dot.setAttribute('aria-pressed', String(i === from || i === to));
        dot.textContent = i === from ? 'A' : i === to ? 'B' : '';
      });
      fit.disabled = !preview.length || run.cash < def.price;
      fit.textContent = (run.cash < def.price ? 'Need ' : 'Build · ') + money(def.price);
    }
    const tools = el('div', 'drawing-tools');
    tools.append(
      button('All plans', 'btn', () => list(kind)),
      fit,
    );
    sheet.replaceChildren(
      el('h3', '', def.name),
      el('p', 'drawing-detail', def.text),
      board,
      note,
      tools,
    );
    refresh();
    body.scrollTop = 0;
    tools.firstElementChild?.scrollIntoView({ block: 'nearest' });
    (dots.find((dot) => !dot.disabled) ?? tools.querySelector('button'))?.focus();
  };
  list();
}
