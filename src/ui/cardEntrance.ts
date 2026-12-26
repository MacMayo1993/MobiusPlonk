import type { CardRarity } from '../core/index.ts';
import { middle, rays, ripple, shower } from './sparkle.ts';

/** Light for each rarity as its card turns over. Commons arrive quietly, so the rest mean it. */
const WELCOME: Partial<Record<CardRarity, { readonly ink: string; readonly count: number }>> = {
  uncommon: { ink: '#74d394', count: 8 },
  rare: { ink: '#6db4ee', count: 16 },
  epic: { ink: '#b98af0', count: 26 },
  legendary: { ink: '#ffcf5c', count: 40 },
};
export const welcomeFor = (rarity: CardRarity) => WELCOME[rarity] ?? null;

const life = { common: 405, uncommon: 455, rare: 510, epic: 575, legendary: 695 };

// Change the reveal sequence only. Pick indices, focus order and fan positions stay put.
export function dealOrder(rarities: readonly CardRarity[]) {
  const order = rarities.map((_, i) => i).sort((a, b) => life[rarities[a]!] - life[rarities[b]!]);
  return rarities.map((rarity, i) => ({
    delay: 65 + order.indexOf(i) * 118 + (rarity === 'legendary' ? 92 : 0),
    duration: life[rarity],
  }));
}

export function greetCards(row: HTMLElement) {
  if (
    document.documentElement.dataset.motion === 'reduced' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return;
  const cards = Array.from(row.children) as HTMLElement[];
  const rarities = cards.map(
    (card) =>
      (/(?:rarity|is)-(uncommon|rare|epic|legendary)/.exec(card.className)?.[1] ??
        'common') as CardRarity,
  );
  const timings = dealOrder(rarities);
  cards.forEach((card, i) => {
    const rarity = rarities[i]!;
    const timing = timings[i]!;
    card.style.setProperty('--turn-delay', timing.delay + 'ms');
    card.style.setProperty('--turn-time', timing.duration + 'ms');
    card.style.setProperty('--edge-ink', welcomeFor(rarity)?.ink ?? '#e8d4a8');
    card.classList.add('turning-plate');
    const foil = document.createElement('span');
    foil.className = 'turn-foil';
    foil.setAttribute('aria-hidden', 'true');
    // Both animations share the plate's clock. Cancellation or a hidden row
    // prevents a stale burst on a replacement pack.
    foil.addEventListener('animationstart', (e) => {
      if (
        e.animationName !== 'reveal-glint' ||
        e.target !== foil ||
        !card.isConnected ||
        document.hidden ||
        card.closest('[hidden], [inert], .paper-exit') ||
        card.parentElement !== row
      )
        return;
      celebrate(card, rarity);
    });
    const stop = (e: AnimationEvent) => {
      // A dropped frame can deliver the parent turn's end before the foil's
      // start. Both finish together, so retire the foil on its own last event.
      if (e.type === 'animationend') {
        if (e.target !== foil || e.animationName !== 'reveal-glint') return;
      } else if (e.target !== card || e.animationName !== 'turn-plate') return;
      card.removeEventListener('animationend', stop);
      card.removeEventListener('animationcancel', stop);
      card.classList.remove('turning-plate');
      foil.remove();
    };
    card.addEventListener('animationend', stop);
    card.addEventListener('animationcancel', stop);
    card.append(foil);
  });
}

function celebrate(card: Element, rarity: CardRarity) {
  const welcome = welcomeFor(rarity);
  if (
    !welcome ||
    !card.isConnected ||
    document.documentElement.dataset.motion === 'reduced' ||
    document.documentElement.hasAttribute('data-no-flashes')
  )
    return;
  const at = middle(card);
  if (!at) return;
  const { ink, count } = welcome;
  ripple(at.x, at.y, ink, at.w * 0.95, 0.55);
  if (count > 20) rays(at.x, at.y, ink, at.w * 1.5, 0.9);
  if (rarity === 'legendary') {
    ripple(at.x, at.y, '#fff4c3', at.w * 1.39, 0.69);
    shower({
      ...at,
      count: 16,
      colours: [ink, '#fff6d1'],
      shape: 'foil',
      wide: at.w * 0.44,
      speed: 265,
      life: 0.78,
      gravity: 250,
    });
  }
  shower({ ...at, count, colours: [ink, '#fffbe8'], speed: 420, life: 0.7, gravity: 120 });
}

/** The album displays a single plate outside of a deal. */
export function greetCard(card: Element, rarity: CardRarity, delay: number) {
  if (welcomeFor(rarity)) window.setTimeout(() => celebrate(card, rarity), delay);
}
