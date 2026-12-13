import {
  buildPegs,
  HOUSE_RULES,
  PARTS,
  VISITORS,
  type Cabinet,
  type Bid,
  type Encounter,
  type Peg,
  type RunState,
} from '../core/index.ts';
import { el, button, money } from './dom.ts';
import type { ModalHost } from './modal.ts';
import './houseVisitors.css';

const xy = (p: { x: number; y: number }) => p.x.toFixed(1) + ' ' + p.y.toFixed(1);
const ring = (p: Peg, r: number) => `<circle cx="${p.x}" cy="${p.y}" r="${r}"/>`;
export function mountHouseVisitors(
  board: HTMLElement,
  cab: Cabinet,
  top: number,
  height: number,
  host: ModalHost,
  bid: (offer: Bid) => boolean,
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
    if (!plan?.visitor || !run) return;
    const body = el('div', 'modal-body house-notes');
    const visitor = plan.visitor;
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
            if (bid(offer)) modal.close();
          },
        );
        buy.disabled = price > run.cash;
        body.append(buy);
      }
    }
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
      overlay.hidden = !state || !c?.visitor;
      badge.hidden = overlay.hidden || !!state?.workshop;
      badge.disabled = playing;
      if (!state || !c?.visitor) return;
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
      badge.textContent = labels[v];
      badge.title = VISITORS[v].text;
      const w = cab.railRight - cab.railLeft;
      const markers = v === 'bookmaker' ? [c.column] : v === 'cartographer' ? c.route : [];
      progress = c.progress;
      overlay.innerHTML = `<svg viewBox="${cab.railLeft} ${top} ${w} ${height}" preserveAspectRatio="none">
 <defs><radialGradient id="orb-brass" cx="30%" cy="22%" r="78%"><stop stop-color="#fff9d2"/><stop offset=".45" stop-color="#d4a451"/><stop offset="1" stop-color="#815522"/></radialGradient></defs>
 ${c.taken.map((i) => `<g class="sequestered">${ring(pegs[i]!, 32)}<path d="M-16 -16L16 16M-16 16L16 -16" transform="translate(${xy(pegs[i]!)})"/></g>`).join('')}
 ${markers.map((index) => `<g class="wager" data-column="${index}">${[(cab.topBins?.bottom ?? 80) - 12, cab.binTop + 12].map((y) => `<g transform="translate(${cab.railLeft + ((index + 0.5) * w) / cab.bins.length} ${y})"><circle r="13" fill="url(#orb-brass)"/><text y="6">${index + 1}</text></g>`).join('')}</g>`).join('')}
 </svg>`;
      route();
    },
  };
}
