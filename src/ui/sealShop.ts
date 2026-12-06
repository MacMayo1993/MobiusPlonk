import { PARTS, type PartId } from '../core/index.ts';
import {
  anchorsAvailable,
  levelFor,
  partRarity,
  SEAL_SHOP,
  type MintCommand,
  type MintPlacement,
  type MintSkin,
  type MintState,
} from '../meta/mint.ts';
import { button, el } from './dom.ts';
import { itemArt } from './workshopArt.ts';

const RARITY_LABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare' } as const;

/** Collapse a Stitch Pair's two sockets into one board-loadout chip for display. */
function uniquePlacements(placements: readonly MintPlacement[]): MintPlacement[] {
  const result: MintPlacement[] = [];
  let seenStitch = false;
  for (const entry of placements) {
    if (entry.part === 'stitchPair') {
      if (seenStitch) continue;
      seenStitch = true;
    }
    result.push(entry);
  }
  return result;
}

/**
 * Balatro-inspired Seal Shop:
 * - Top shelf: parts currently bolted onto your Mint board with remaining run charges (`5/5` or
 *   permanent `∞`), plus 1-tap permanent Anchors earned every 3 Mint levels.
 * - Shop counter: foil Peg Pack (10 seals, pick 1 of 3) beside Vouchers & Finishes.
 * - Pack reveal: 3 fanned rarity-badged cards; picking one drops straight into 3D board placement.
 */
export function sealShop(
  state: () => MintState,
  purchase: (command: MintCommand) => boolean,
  onPickPackCard?: (index: number, part: PartId) => void,
) {
  const body = el('div', 'modal-body seal-shop');

  // Header wallet + Mint-level anchor readout.
  const head = el('div', 'seal-shop-head');
  const wallet = el('strong', 'seal-wallet');
  const anchorMeta = el('span', 'seal-anchor-meta');
  head.append(wallet, anchorMeta);
  body.append(head);

  // Top strip: current Mint board parts & durability charges.
  const loadoutSection = el('section', 'seal-loadout');
  const loadoutLabel = el('div', 'seal-section-label', 'Mint board · carried into every PLÖNK RUN');
  const loadoutStrip = el('div', 'loadout-strip');
  loadoutSection.append(loadoutLabel, loadoutStrip);
  body.append(loadoutSection);

  // --- Main Shop Counter (hidden while a pack is open) ---
  const counter = el('div', 'seal-counter');

  // Foil Booster Pack stand
  const packArea = el('div', 'pack-stand');
  const packCard = button('', 'booster-pack', () => {
    if (purchase({ type: 'openPack' })) update();
  });
  const packBadge = el('span', 'booster-badge', 'Pick 1 of 3');
  const packCrest = el('span', 'booster-crest');
  packCrest.setAttribute('aria-hidden', 'true');
  packCrest.innerHTML =
    '<span class="booster-dot is-cobalt"></span><span class="booster-slash"></span><span class="booster-dot is-vermilion"></span>';
  const packTitle = el('strong', 'booster-title', 'Peg Pack');
  const packSub = el('span', 'booster-sub', `All ${Object.keys(PARTS).length} parts · 5 runs`);
  const packPrice = el('span', 'booster-price', `${SEAL_SHOP.packPrice} seals`);
  packCard.append(packBadge, packCrest, packTitle, packSub, packPrice);
  packArea.append(packCard);

  // Vouchers & Finishes column
  const vouchers = el('div', 'voucher-shelf');
  vouchers.append(el('div', 'seal-section-label', 'Vouchers & finishes'));
  const paintVouchers: (() => void)[] = [];
  const voucherItem = (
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
    vouchers.append(row);
    paintVouchers.push(() => {
      const [label, enabled] = offer(state());
      buy.textContent = label;
      buy.setAttribute('aria-label', name + ' · ' + label);
      buy.disabled = !enabled;
    });
    return row;
  };
  const price = (s: MintState, n: number): [string, boolean] => [n + ' seals', s.seals >= n];
  voucherItem(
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
  const boostOffer = (s: MintState, cost: number): [string, boolean] => {
    const minutes = Math.ceil((s.doubleUntil - Date.now()) / 60000);
    return minutes > 0 ? [minutes + ' min left', false] : price(s, cost);
  };
  voucherItem(
    'Double discs',
    'Release two discs per drop for 2 hours. Counts while away.',
    () => ({ type: 'buyDouble', now: Date.now() }),
    (s) => boostOffer(s, SEAL_SHOP.doublePrice),
  );
  voucherItem(
    '4× Brass',
    'Earn four times the brass per drop for 2 hours, including while away.',
    () => ({ type: 'buyQuadBrass', now: Date.now() }),
    (s) => boostOffer(s, SEAL_SHOP.quadPrice),
  );
  for (const id of Object.keys(SEAL_SHOP.skins) as MintSkin[]) {
    const skin = SEAL_SHOP.skins[id];
    const row = voucherItem(
      skin.name,
      id === 'aurora' ? 'Disc finish · jade and violet' : 'Disc finish · ivory and blue',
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
  voucherItem(
    'Original finish',
    'Show each chip’s tier metal.',
    () => ({ type: 'selectSkin', skin: null }),
    (s) => (s.skin === null ? ['Equipped', false] : ['Equip', true]),
  );

  counter.append(packArea, vouchers);
  body.append(counter);

  // --- Pack Reveal View (shown whenever `state.pendingPack` is non-null) ---
  const packView = el('div', 'pack-reveal');
  packView.hidden = true;
  const packHead = el('div', 'pack-reveal-head');
  packHead.append(
    el('strong', 'pack-reveal-title', 'Peg Pack · Choose 1 of 3'),
    el(
      'span',
      'pack-reveal-sub',
      `Lasts ${SEAL_SHOP.partRuns} runs · carried into every PLÖNK RUN`,
    ),
  );
  const packGrid = el('div', 'pack-cards');
  const skipBtn = button('Skip pack', 'btn pack-skip', () => {
    if (purchase({ type: 'skipPack' })) update();
  });
  packView.append(packHead, packGrid, skipBtn);
  body.append(packView);

  let renderedPackKey = '';
  let renderedLoadoutKey = '';

  function paintLoadout(s: MintState): void {
    const anchors = anchorsAvailable(s);
    const level = levelFor(s.lifetime);
    const nextAnchorLevel =
      (Math.floor(level / SEAL_SHOP.anchorEveryLevels) + 1) * SEAL_SHOP.anchorEveryLevels;
    anchorMeta.textContent =
      anchors > 0
        ? `${anchors} permanent ${anchors === 1 ? 'anchor' : 'anchors'} ready`
        : nextAnchorLevel <= 15
          ? `Next ∞ anchor at Lv ${nextAnchorLevel}`
          : 'All ∞ anchors unlocked';
    anchorMeta.classList.toggle('is-ready', anchors > 0);

    const entries = uniquePlacements(s.placements);
    const key =
      entries.map((e) => `${e.pegId}:${e.part}:${e.runsLeft ?? 'inf'}`).join('|') + `|a${anchors}`;
    if (key === renderedLoadoutKey) return;
    renderedLoadoutKey = key;

    loadoutStrip.replaceChildren(
      ...entries.map((entry) => {
        const def = PARTS[entry.part];
        const card = el('div', 'loadout-chip');
        const art = el('span', 'loadout-art');
        art.append(itemArt(entry.part));
        const info = el('div', 'loadout-info');
        const charge = el(
          'span',
          entry.runsLeft === undefined
            ? 'loadout-charge is-perm'
            : entry.runsLeft === 1
              ? 'loadout-charge is-low'
              : 'loadout-charge',
          entry.runsLeft === undefined ? '∞ Perm' : `${entry.runsLeft}/${SEAL_SHOP.partRuns} runs`,
        );
        info.append(el('span', 'loadout-name', def.name), charge);
        card.append(art, info);
        if (entry.runsLeft !== undefined && anchors > 0) {
          const anchorBtn = button('Anchor ∞', 'btn loadout-anchor', () => {
            if (purchase({ type: 'anchorPart', pegId: entry.pegId })) update();
          });
          anchorBtn.title = 'Use a Mint-level anchor to make this peg permanent across all runs';
          card.append(anchorBtn);
        }
        return card;
      }),
    );
  }

  function paintPack(pack: readonly PartId[] | null): void {
    const open = pack !== null;
    counter.hidden = open;
    packView.hidden = !open;
    if (!pack) {
      renderedPackKey = '';
      return;
    }
    const key = pack.join(',');
    if (key === renderedPackKey) return;
    renderedPackKey = key;
    packGrid.replaceChildren(
      ...pack.map((id, index) => {
        const def = PARTS[id];
        const rarity = partRarity(id);
        const card = el('div', `pack-card is-${rarity}`);
        card.style.setProperty('--i', String(index));
        const badge = el('span', `pack-rarity is-${rarity}`, RARITY_LABEL[rarity]);
        const art = el('span', 'pack-card-art');
        art.append(itemArt(id));
        const title = el('strong', 'pack-card-name', def.name);
        const summary = el('p', 'pack-card-summary', def.summary);
        const pick = button('Place on board', 'btn btn-primary pack-card-pick', () => {
          onPickPackCard?.(index, id);
        });
        card.append(badge, art, title, summary, pick);
        return card;
      }),
    );
  }

  function update() {
    const s = state();
    wallet.textContent = s.seals === 1 ? '1 seal' : `${s.seals} seals`;
    packCard.disabled = s.seals < SEAL_SHOP.packPrice || s.pendingPack !== null;
    packCard.classList.toggle('is-poor', s.seals < SEAL_SHOP.packPrice);
    paintLoadout(s);
    paintPack(s.pendingPack);
    for (const draw of paintVouchers) draw();
  }
  update();
  return { body, update };
}
