import { RELICS } from '../core/index.ts';
import { setCardText } from './cardText.ts';
import { el } from './dom.ts';
import { savantPortrait, type SavantId } from './workshopArt.ts';

/** Artist plate shared by the shop reverse and the board inspection view. */
export function savantProfile(id: SavantId, portrait: Element = savantPortrait(id)): HTMLElement {
  const artist = RELICS[id];
  const profile = el('div', 'savant-profile');
  const identity = el('div', 'savant-identity');
  identity.append(portrait, el('small', '', `${artist.era} · ${artist.style}`));
  const ability = artist.summary.replace(/^[^:]+: /, '');
  profile.append(identity, setCardText(el('p', 'item-description'), ability));
  return profile;
}
