import { sealPack } from './packGesture.ts';
import {
  isPairedPart,
  cabinetById,
  socketsFor,
  itemRarity,
  PARTS,
  RARITY_LABEL,
  type PartId,
} from '../core/index.ts';
import {
  anchorsAvailable,
  levelFor,
  SEAL_SHOP,
  type MintCommand,
  type MintPlacement,
  type MintSkin,
  type MintState,
} from '../meta/mint.ts';
import { button, el } from './dom.ts';
import { greetCards } from './cardEntrance.ts';
import { rubricate, tutorialLettering } from './narration.ts';
import { PACK_LABEL } from './packArt.ts';
import { itemArt } from './workshopArt.ts';

/** Attach subtle 3D gallery-card tilt and specular glint tracking on pointer hover. */
function attachTilt(node: HTMLElement, maxTilt = 10): void {
  const reset = () => {
    node.classList.remove('is-tilting');
    node.style.setProperty('--rx', '0deg');
    node.style.setProperty('--ry', '0deg');
    node.style.setProperty('--mx', '50%');
    node.style.setProperty('--my', '35%');
  };
  node.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    if (node instanceof HTMLButtonElement && node.disabled) return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    const rx = (0.5 - ny) * maxTilt;
    const ry = (nx - 0.5) * (maxTilt + 2);
    node.classList.add('is-tilting');
    node.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    node.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    node.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    node.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
  });
  node.addEventListener('pointerleave', reset);
  node.addEventListener('pointercancel', reset);
}

/** Inline bespoke surrealist-gallery SVG medallions for the Avante Garde Carde Shoppe. */
const SHOPPE_ART = {
  sealEmblem: `<svg viewBox="0 0 32 32" aria-hidden="true">
    <polygon points="16,2 26,7 30,16 26,25 16,30 6,25 2,16 6,7" fill="rgba(72,112,47,0.28)" stroke="#d4ae62" stroke-width="1.35"/>
    <polygon points="16,6 23,10 26,16 23,22 16,26 9,22 6,16 9,10" fill="rgba(172,207,129,0.18)" stroke="#accf81" stroke-width="1"/>
    <path d="M10.5 16c0-2.2 1.8-3.5 3.4-2.2l4.2 4.4c1.6 1.3 3.4 0 3.4-2.2s-1.8-3.5-3.4-2.2l-4.2 4.4c-1.6 1.3-3.4 0-3.4-2.2Z" fill="none" stroke="#f5e3b3" stroke-width="1.65" stroke-linecap="round"/>
  </svg>`,
  folioCrest: `<svg viewBox="0 0 112 72" aria-hidden="true">
    <defs>
      <linearGradient id="ag-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3c6ea2" stop-opacity="0.9"/>
        <stop offset="58%" stop-color="#6fa3cd" stop-opacity="0.58"/>
        <stop offset="60%" stop-color="#9e4d33" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#3b2016" stop-opacity="0.92"/>
      </linearGradient>
    </defs>
    <path d="M12 64 V34 A44 30 0 0 1 100 34 V64 Z" fill="url(#ag-sky)" stroke="#e5c377" stroke-width="1.4"/>
    <path d="M16 42 Q32 36 46 41 T78 40 T96 42" fill="none" stroke="rgba(255,246,228,0.45)" stroke-width="1"/>
    <line x1="56" y1="7" x2="56" y2="15" stroke="#ebd089" stroke-width="1" opacity="0.7"/>
    <line x1="56" y1="57" x2="56" y2="63" stroke="#ebd089" stroke-width="1" opacity="0.55"/>
    <path d="M29 37 C29 26 42 23 50 31 L62 43 C70 51 83 48 83 37 C83 26 70 23 62 31 L50 43 C42 51 29 48 29 37 Z" fill="none" stroke="#f3d893" stroke-width="2.3" stroke-linecap="round"/>
    <circle cx="37" cy="37" r="6.2" fill="#437bb3" stroke="#f5e3b3" stroke-width="1.4"/>
    <circle cx="37" cy="37" r="1.9" fill="#eef6ff"/>
    <circle cx="75" cy="37" r="6.2" fill="#b85637" stroke="#f5e3b3" stroke-width="1.4"/>
    <line x1="72.4" y1="35.3" x2="77.6" y2="35.3" stroke="#ffefe4" stroke-width="1.35" stroke-linecap="round"/>
    <line x1="72.4" y1="38.7" x2="77.6" y2="38.7" stroke="#ffefe4" stroke-width="1.35" stroke-linecap="round"/>
    <circle cx="56" cy="18" r="1.8" fill="#f5e3b3"/>
  </svg>`,
  discStamp: `<svg viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="18" cy="18" r="14" fill="rgba(193,159,102,0.12)" stroke="#d4ae62" stroke-width="1.3" stroke-dasharray="2.5 2"/>
    <circle cx="18" cy="18" r="10" fill="rgba(184,86,55,0.22)" stroke="#e5c377" stroke-width="1.4"/>
    <path d="M13 18h10M18 13v10" stroke="#f6e6be" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="18" cy="18" r="3" fill="#dfb459" stroke="#18140f" stroke-width="1"/>
  </svg>`,
  doubleDiscs: `<svg viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="14" cy="19" r="8.2" fill="rgba(67,123,179,0.34)" stroke="#98c8ea" stroke-width="1.4"/>
    <circle cx="14" cy="19" r="2.2" fill="#e6f3ff"/>
    <circle cx="22.5" cy="16.5" r="8.2" fill="rgba(184,86,55,0.36)" stroke="#f0c888" stroke-width="1.4"/>
    <line x1="19.5" y1="15" x2="25.5" y2="15" stroke="#fff0e4" stroke-width="1.3" stroke-linecap="round"/>
    <line x1="19.5" y1="18" x2="25.5" y2="18" stroke="#fff0e4" stroke-width="1.3" stroke-linecap="round"/>
  </svg>`,
  quadBrass: `<svg viewBox="0 0 36 36" aria-hidden="true">
    <circle cx="18" cy="18" r="12.5" fill="rgba(223,180,89,0.18)" stroke="#ebd089" stroke-width="1.4"/>
    <path d="M18 4v4M18 28v4M4 18h4M28 18h4" stroke="#d4ae62" stroke-width="1.3" stroke-linecap="round"/>
    <text x="18" y="21.5" text-anchor="middle" font-family="EB Garamond Variable, Georgia, serif" font-weight="700" font-size="11.5" fill="#f7e2a8">4×</text>
  </svg>`,
} as const;

// Each installed pair shares one invention and one set of charges.
function uniquePlacements(state: MintState): MintPlacement[] {
  const cab = cabinetById(state.cabinetId)!;
  return state.placements.filter(
    ({ part, pegId }) => !isPairedPart(part) || socketsFor(cab, part, pegId)?.[0] === pegId,
  );
}

/**
 * Avante Garde Carde Shoppe: the Mint's surrealist-gallery salon for Seals.
 * - Salon Treasury: engraved Seal ledger alongside Mint-level permanent `∞` Anchor plaque.
 * - Mint Board Exhibition: installed parts framed as miniature arched vitrines with run charges
 *   (`5/5` or permanent `∞`) and 1-tap permanent Anchors.
 * - Main Salon Counter: 3D-tilting Collector's Peg Pack Folio beside bespoke patronage plinths and
 *   an Atelier Disc Finishes specimen gallery.
 * - Pack Reveal: 3 fanned gallery exhibition cards; picking one drops straight into 3D placement.
 */
export function sealShop(
  state: () => MintState,
  purchase: (command: MintCommand) => boolean,
  onPickPackCard?: (index: number, part: PartId) => void,
  onClose?: () => void,
) {
  const body = el('section', 'run-guide shop-book mint-shop-book seal-shop avant-shoppe');
  body.setAttribute('aria-label', 'Avante Garde Carde Shoppe');

  const runningHead = el('header', 'guide-running-head');
  runningHead.append(
    el('span', '', tutorialLettering('Euclid’s Elements')),
    el('span', '', tutorialLettering('Book V · The Shoppe')),
  );

  const jumpTo = (target: HTMLElement): void => {
    // Keep the next Tab in the section we just scrolled to, even if all its buttons are disabled.
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      behavior: document.documentElement.dataset.motion === 'reduced' ? 'instant' : 'smooth',
      block: 'start',
    });
  };

  const folio = el('div', 'shop-book-folio mint-shop-folio');

  // --- Masthead & Salon Treasury ---
  const masthead = el('header', 'shop-book-masthead mint-shop-masthead');
  const mastTitle = el('div', 'ws-head-text');
  mastTitle.append(rubricate(el('h1', 'ws-sign'), 'Avante Garde Carde Shöppe'));

  const head = el('div', 'seal-shop-head avant-treasury');

  const sealLedger = el('div', 'avant-seal-ledger');
  const sealMedallion = el('span', 'avant-seal-medallion');
  sealMedallion.innerHTML = SHOPPE_ART.sealEmblem;
  const sealCopy = el('div', 'avant-seal-copy');
  const wallet = el('strong', 'seal-wallet');
  sealCopy.append(wallet);
  sealLedger.append(sealMedallion, sealCopy);

  const anchorBox = el('div', 'avant-anchor-box');
  const anchorMeta = el('span', 'seal-anchor-meta');
  const levelPill = el('span', 'avant-level-pill');
  anchorBox.append(levelPill, anchorMeta);

  head.append(sealLedger, anchorBox);
  masthead.append(mastTitle, head);
  folio.append(masthead);

  // --- Exhibit Rail: current Mint board parts & durability charges ---
  const loadoutSection = el('section', 'seal-loadout avant-bay shop-book-section');
  const loadoutHead = el('div', 'avant-bay-head');
  loadoutHead.append(
    el('h2', 'seal-section-label ws-bay-label', tutorialLettering('Mint board')),
    el('span', 'avant-bay-note', 'One starter invention'),
  );
  const loadoutStrip = el('div', 'loadout-strip');
  loadoutSection.append(loadoutHead, loadoutStrip);

  // --- Main Salon Counter (hidden while a pack is open) ---
  const counter = el('div', 'avant-salon');
  const topCounter = el('div', 'seal-counter');

  // Collector's Peg Pack Folio
  const packSection = el('section', 'pack-section avant-bay shop-book-section');
  const packSectionHead = el('div', 'avant-bay-head');
  packSectionHead.append(
    el('h2', 'seal-section-label ws-bay-label', tutorialLettering('Peg Pack')),
    el('span', 'avant-bay-note', 'Pick 1 of 3'),
  );
  const packArea = el('div', 'pack-stand');
  const packCard = button('', 'booster-pack byrne-booster', () => {
    if (purchase({ type: 'openPack' })) update();
  });
  attachTilt(packCard, 12);
  const packCrest = el('span', 'booster-crest');
  packCrest.setAttribute('aria-hidden', 'true');
  packCrest.append(sealPack(packCard, 'peg'));
  const packTitle = el('strong', 'booster-title', PACK_LABEL.peg);
  const packSub = el(
    'span',
    'booster-sub item-description',
    `${Object.keys(PARTS).length} possible pegs · ${SEAL_SHOP.partRuns} uses each`,
  );
  const packPrice = el('span', 'booster-price', `Open pack · ${SEAL_SHOP.packPrice} seals`);
  packCard.append(packCrest, packTitle, packSub, packPrice);
  packArea.append(packCard);
  packSection.append(packSectionHead, packArea);

  // Patronage & Stamps column
  const patronage = el('section', 'patron-shelf avant-bay shop-book-section');
  const patronHead = el('div', 'avant-bay-head');
  patronHead.append(
    el('h2', 'seal-section-label ws-bay-label', tutorialLettering('Upgrades & stamps')),
  );
  const patronList = el('div', 'avant-patron-list');
  patronage.append(patronHead, patronList);

  const paintPatronage: (() => void)[] = [];
  const price = (s: MintState, n: number): [string, boolean] => [n + ' seals', s.seals >= n];

  const patronItem = (
    name: string,
    detail: string,
    artSvg: string,
    command: () => MintCommand,
    offer: (s: MintState) => {
      readonly label: string;
      readonly enabled: boolean;
      readonly active?: boolean;
      readonly maxed?: boolean;
      readonly pips?: number;
    },
  ) => {
    const row = el('div', 'mint-upgrade avant-patron');
    const icon = el('span', 'avant-patron-art');
    icon.innerHTML = artSvg;
    const text = el('div', 'mint-upgrade-text');
    const titleRow = el('div', 'avant-patron-title-row');
    const nameEl = el('strong', 'mint-upgrade-name', name);
    const pipsEl = el('span', 'avant-rank-pips');
    pipsEl.setAttribute('aria-hidden', 'true');
    pipsEl.hidden = true;
    titleRow.append(nameEl, pipsEl);
    text.append(titleRow, el('span', 'mint-upgrade-effect item-description', detail));
    const buy = button('', 'btn mint-upgrade-buy avant-buy', () => {
      purchase(command());
      update();
    });
    row.append(icon, text, buy);
    patronList.append(row);
    paintPatronage.push(() => {
      const res = offer(state());
      buy.textContent = res.label;
      buy.setAttribute('aria-label', name + ' · ' + res.label);
      buy.disabled = !res.enabled;
      row.classList.toggle('is-active', Boolean(res.active));
      row.classList.toggle('is-maxed', Boolean(res.maxed));
      if (res.pips !== undefined) {
        pipsEl.hidden = false;
        const filled = res.pips;
        if (pipsEl.dataset.filled !== String(filled)) {
          pipsEl.dataset.filled = String(filled);
          pipsEl.replaceChildren(
            ...Array.from({ length: SEAL_SHOP.stampPrices.length }, (_, i) =>
              el('span', i < filled ? 'avant-pip is-filled' : 'avant-pip'),
            ),
          );
        }
      }
    });
    return row;
  };

  patronItem(
    'PLONK stamp',
    'Permanent · +2 brass per PLONK released, per rank.',
    SHOPPE_ART.discStamp,
    () => ({ type: 'buyStamp' }),
    (s) => {
      const cost = SEAL_SHOP.stampPrices[s.stampLevel];
      return cost === undefined
        ? { label: 'Rank III · Max', enabled: false, maxed: true, pips: s.stampLevel }
        : {
            label: `Rank ${s.stampLevel + 1} · ${cost} seals`,
            enabled: s.seals >= cost,
            pips: s.stampLevel,
          };
    },
  );

  const boostOffer = (s: MintState, cost: number) => {
    const minutes = Math.ceil((s.doubleUntil - Date.now()) / 60000);
    if (minutes > 0) return { label: `${minutes}m left`, enabled: false, active: true };
    const [label, enabled] = price(s, cost);
    return { label, enabled, active: false };
  };

  patronItem(
    'Double PLONKS',
    'Release two PLONKS per drop for 2 hours. Counts while away.',
    SHOPPE_ART.doubleDiscs,
    () => ({ type: 'buyDouble', now: Date.now() }),
    (s) => boostOffer(s, SEAL_SHOP.doublePrice),
  );

  patronItem(
    '4× Brass',
    'Earn four times the brass per drop for 2 hours, including while away.',
    SHOPPE_ART.quadBrass,
    () => ({ type: 'buyQuadBrass', now: Date.now() }),
    (s) => boostOffer(s, SEAL_SHOP.quadPrice),
  );

  // The pack comes first, so the page opens on what seals buy.
  topCounter.append(packSection, loadoutSection, patronage);

  // Atelier Disc Finishes Specimen Gallery
  const finishes = el('section', 'avant-finishes avant-bay shop-book-section');
  const finishHead = el('div', 'avant-bay-head');
  finishHead.append(
    el('h2', 'seal-section-label ws-bay-label', tutorialLettering('PLONK finishes')),
  );
  const finishGrid = el('div', 'avant-finish-grid');
  finishes.append(finishHead, finishGrid);

  const finishSpecs: readonly {
    readonly id: MintSkin | null;
    readonly name: string;
    readonly pigment: string;
    readonly swatchClass: string;
    readonly price?: number;
  }[] = [
    ...(Object.keys(SEAL_SHOP.skins) as MintSkin[]).map((id) => ({
      id,
      name: SEAL_SHOP.skins[id].name,
      pigment: id === 'aurora' ? 'Jade & violet glaze' : 'Ivory & cobalt glaze',
      swatchClass: `is-${id}`,
      price: SEAL_SHOP.skins[id].price,
    })),
    {
      id: null,
      name: 'Original finish',
      pigment: 'Struck tier metal',
      swatchClass: 'is-original',
    },
  ];

  for (const spec of finishSpecs) {
    const plaque = el('div', `avant-finish-plaque ${spec.swatchClass}`);
    const arch = el('div', 'avant-finish-arch');
    const disc = el('span', `avant-finish-disc ${spec.swatchClass}`);
    disc.setAttribute('aria-hidden', 'true');
    arch.append(disc);
    const meta = el('div', 'avant-finish-meta');
    meta.append(
      el('strong', 'avant-finish-name', spec.name),
      el('span', 'avant-finish-pigment item-description', spec.pigment),
    );
    const buy = button('', 'btn avant-finish-btn', () => {
      purchase({ type: 'selectSkin', skin: spec.id });
      update();
    });
    plaque.append(arch, meta, buy);
    finishGrid.append(plaque);

    paintPatronage.push(() => {
      const s = state();
      const equipped = s.skin === spec.id;
      const owned = spec.id === null || s.skins.includes(spec.id);
      const [label, enabled] = equipped
        ? ['Equipped', false]
        : owned
          ? ['Equip', true]
          : price(s, spec.price!);
      buy.textContent = label;
      buy.setAttribute('aria-label', `${spec.name} · ${label}`);
      buy.disabled = !enabled;
      plaque.classList.toggle('is-equipped', equipped);
      plaque.classList.toggle('is-owned', owned && !equipped);
    });
  }

  counter.append(topCounter, finishes);
  folio.append(counter);

  // --- Pack Reveal View (shown whenever `state.pendingPack` is non-null) ---
  const packView = el('div', 'pack-reveal');
  packView.hidden = true;
  const packHead = el('div', 'pack-reveal-head');
  packHead.append(
    el('strong', 'pack-reveal-title', 'Choose a peg'),
    el('span', 'pack-reveal-sub', `Lasts ${SEAL_SHOP.partRuns} uses · spends one when selected`),
  );
  const packGrid = el('div', 'pack-cards');
  const skipBtn = button('Skip pack', 'btn pack-skip', () => {
    if (purchase({ type: 'skipPack' })) update();
  });
  packView.append(packHead, packGrid, skipBtn);
  folio.append(packView);

  const indexBar = el('nav', 'tut-chapters shop-book-index');
  indexBar.setAttribute('aria-label', 'Mint Shoppe sections');
  indexBar.append(
    button(tutorialLettering('Peg Pack'), 'tut-chapter-tab', () => jumpTo(packSection)),
    button(tutorialLettering('Board'), 'tut-chapter-tab', () => jumpTo(loadoutSection)),
    button(tutorialLettering('Upgrades'), 'tut-chapter-tab', () => jumpTo(patronage)),
    button(tutorialLettering('Finishes'), 'tut-chapter-tab', () => jumpTo(finishes)),
  );

  const footer = el('nav', 'run-guide-actions shop-book-actions');
  footer.setAttribute('aria-label', 'Mint Shoppe navigation');
  const closeBtn = button(tutorialLettering('Return to Mint'), 'btn btn-primary', () => {
    onClose?.();
  });
  closeBtn.setAttribute('aria-label', 'Return to Mint');
  footer.append(closeBtn);

  body.append(runningHead, indexBar, folio, footer);

  let renderedPackKey = '';
  let renderedLoadoutKey = '';

  function paintLoadout(s: MintState): void {
    const anchors = anchorsAvailable(s);
    const level = levelFor(s.lifetime);
    levelPill.textContent = `Mint Lv ${level}`;
    const nextAnchorLevel =
      (Math.floor(level / SEAL_SHOP.anchorEveryLevels) + 1) * SEAL_SHOP.anchorEveryLevels;
    anchorMeta.textContent =
      anchors > 0
        ? `∞ ${anchors} ${anchors === 1 ? 'anchor' : 'anchors'} ready`
        : nextAnchorLevel <= 15
          ? `Next ∞ anchor · Lv ${nextAnchorLevel}`
          : 'All ∞ anchors unlocked';
    anchorMeta.classList.toggle('is-ready', anchors > 0);

    const entries = uniquePlacements(s);
    const key =
      entries.map((e) => `${e.pegId}:${e.part}:${e.runsLeft ?? 'inf'}`).join('|') + `|a${anchors}`;
    if (key === renderedLoadoutKey) return;
    renderedLoadoutKey = key;

    if (entries.length === 0) {
      loadoutStrip.replaceChildren(el('p', 'loadout-empty', 'Open a Peg Pack to add a Mint peg.'));
      return;
    }

    loadoutStrip.replaceChildren(
      ...entries.map((entry) => {
        const def = PARTS[entry.part];
        const isPerm = entry.runsLeft === undefined;
        const isLow = entry.runsLeft === 1;
        const card = el('div', `loadout-chip${isPerm ? ' is-perm' : ''}${isLow ? ' is-low' : ''}`);
        const art = el('span', 'loadout-art');
        art.append(itemArt(entry.part));
        const info = el('div', 'loadout-info');
        const charge = el(
          'span',
          isPerm ? 'loadout-charge is-perm' : isLow ? 'loadout-charge is-low' : 'loadout-charge',
          isPerm ? '∞ Permanent' : `${entry.runsLeft}/${SEAL_SHOP.partRuns} uses`,
        );
        info.append(el('span', 'loadout-name', def.name), charge);
        card.append(art, info);
        if (!isPerm && anchors > 0) {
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
    indexBar.hidden = open;
    packView.hidden = !open;
    // The folio shows only the three curios while a pack is open.
    folio.classList.toggle('is-revealing', open);
    if (open) folio.scrollTop = 0;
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
        const rarity = itemRarity('part', id);
        const card = el('div', `pack-card is-${rarity}`);
        card.dataset.part = id;
        card.style.setProperty('--i', String(index));
        attachTilt(card, 11);
        const badge = el('span', `pack-rarity is-${rarity}`, RARITY_LABEL[rarity]);
        const art = el('span', 'pack-card-art');
        art.append(itemArt(id));
        const title = el('strong', 'pack-card-name', def.name);
        const summary = el('p', 'pack-card-summary item-description', def.summary);
        const pick = button('Place on board', 'btn pack-card-pick', () => {
          onPickPackCard?.(index, id);
        });
        const holo = el('span', 'plate-holo');
        const glitter = el('span', 'plate-glitter');
        holo.setAttribute('aria-hidden', 'true');
        glitter.setAttribute('aria-hidden', 'true');
        card.append(badge, art, title, summary, pick, holo, glitter);
        return card;
      }),
    );
    greetCards(packGrid);
  }

  function update() {
    const active = document.activeElement;
    const section = active?.closest<HTMLElement>('.shop-book-section');
    const wasOpen = !packView.hidden;
    const s = state();
    wallet.textContent = s.seals === 1 ? '1 seal' : `${s.seals.toLocaleString('en-US')} seals`;
    packCard.disabled = s.seals < SEAL_SHOP.packPrice || s.pendingPack !== null;
    packCard.classList.toggle('is-poor', s.seals < SEAL_SHOP.packPrice);
    paintLoadout(s);
    paintPack(s.pendingPack);
    for (const draw of paintPatronage) draw();
    const isOpen = !packView.hidden;
    if (wasOpen !== isOpen && body.isConnected) {
      if (isOpen) packGrid.querySelector('button')?.focus();
      else if (packCard.disabled) jumpTo(packSection);
      else packCard.focus();
    } else if (
      section &&
      body.contains(section) &&
      (active?.matches(':disabled') || !active?.isConnected)
    ) {
      // An anchor, finish or upgrade can remove or disable its own purchase button.
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
    }
  }
  update();
  return { body, update };
}
