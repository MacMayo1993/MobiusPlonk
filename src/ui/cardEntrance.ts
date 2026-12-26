import type { CardRarity } from '../core/index.ts';
import { middle, rays, ripple, shower } from './sparkle.ts';

/** Light for each rarity as its card turns over. Commons arrive quietly, so the rest mean it. */
const WELCOME: Partial<Record<CardRarity, { readonly ink: string; readonly count: number }>> = {
  uncommon: { ink: '#74d394', count: 8 },
  rare: { ink: '#6db4ee', count: 16 },
  epic: { ink: '#b98af0', count: 26 },
  legendary: { ink: '#ffcf5c', count: 40 },
};
/** When a card shows its face, matching the deal in shopLeaf.css and styles.css. */
const FIRST_MS = 380;
const EACH_MS = 130;

export const welcomeFor = (rarity: CardRarity) => WELCOME[rarity] ?? null;

/** The strongest card in a pack is the one players remember, so its light is the biggest. */
export function greetCards(row: HTMLElement): void {
  Array.from(row.children).forEach((card, i) => {
    const rarity = (/(?:rarity|is)-(uncommon|rare|epic|legendary)/.exec(card.className) ?? [])[1];
    greetCard(card, (rarity ?? 'common') as CardRarity, FIRST_MS + i * EACH_MS);
  });
}

/** One card's own light, after a delay. A card that has left the page by then gets none. */
export function greetCard(card: Element, rarity: CardRarity, delay: number): void {
  const welcome = welcomeFor(rarity);
  if (!welcome) return;
  window.setTimeout(() => {
    const at = middle(card.isConnected ? card : null);
    if (!at) return;
    const { ink, count } = welcome;
    ripple(at.x, at.y, ink, at.w * 0.95, 0.55);
    if (count > 20) rays(at.x, at.y, ink, at.w * 1.5, 0.9);
    shower({ ...at, count, colours: [ink, '#fffbe8'], speed: 420, life: 0.7, gravity: 120 });
  }, delay);
}
