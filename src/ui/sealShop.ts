import { SEAL_SHOP, type MintCommand, type MintSkin, type MintState } from '../meta/mint.ts';
import { button, el } from './dom.ts';

/** The seal wallet and shop share one compact Mint button. The board stays visible between purchases. */
export function sealShop(state: () => MintState, purchase: (command: MintCommand) => boolean) {
  const body = el('div', 'modal-body seal-shop');
  const wallet = el('strong', 'seal-wallet');
  body.append(wallet, el('p', '', 'Earn seals by clearing rounds on a run.'));
  const paint: (() => void)[] = [];
  const item = (
    name: string,
    detail: string,
    command: () => MintCommand,
    offer: (s: MintState) => [string, boolean],
  ) => {
    const row = el('div', 'mint-upgrade');
    const text = el('div', 'mint-upgrade-text');
    text.append(el('strong', 'mint-upgrade-name', name), el('span', 'mint-upgrade-effect', detail));
    const buy = button('', 'btn mint-upgrade-buy', () => {
      purchase(command());
      update();
    });
    row.append(text, buy);
    body.append(row);
    paint.push(() => {
      const [label, enabled] = offer(state());
      buy.textContent = label;
      buy.setAttribute('aria-label', name + ' · ' + label);
      buy.disabled = !enabled;
    });
    return row;
  };
  const price = (s: MintState, n: number): [string, boolean] => [n + ' seals', s.seals >= n];
  item(
    'Disc stamp',
    'Permanent · +2 brass per disc released, per rank.',
    () => ({ type: 'buyStamp' }),
    (s) => {
      const cost = SEAL_SHOP.stampPrices[s.stampLevel];
      return cost === undefined
        ? ['Rank 3 · Max', false]
        : ['Rank ' + (s.stampLevel + 1) + ' · ' + cost + ' seals', s.seals >= cost];
    },
  );
  item(
    'Double discs',
    'Release two discs per drop for 2 hours. Counts while away.',
    () => ({ type: 'buyDouble', now: Date.now() }),
    (s) => {
      const minutes = Math.ceil((s.doubleUntil - Date.now()) / 60000);
      return minutes > 0 ? [minutes + ' min left', false] : price(s, SEAL_SHOP.doublePrice);
    },
  );
  for (const id of Object.keys(SEAL_SHOP.skins) as MintSkin[]) {
    const skin = SEAL_SHOP.skins[id];
    const row = item(
      skin.name,
      id === 'aurora' ? 'Disc finish · jade and violet' : 'Disc finish · ivory and cobalt',
      () => ({ type: 'selectSkin', skin: id }),
      (s) =>
        s.skin === id
          ? ['Equipped', false]
          : s.skins.includes(id)
            ? ['Equip', true]
            : price(s, skin.price),
    );
    row.classList.add('skin-preview', id);
  }
  item(
    'Original finish',
    'Show each chip’s tier metal.',
    () => ({ type: 'selectSkin', skin: null }),
    (s) => (s.skin === null ? ['Equipped', false] : ['Equip', true]),
  );
  function update() {
    wallet.textContent = state().seals + ' seals';
    for (const draw of paint) draw();
  }
  update();
  return { body, update };
}
