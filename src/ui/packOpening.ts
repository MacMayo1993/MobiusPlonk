import { itemRarity, PARTS, RARITY_LABEL, type CardRarity, type PartId } from '../core/index.ts';
import { button, el } from './dom.ts';
import { fillCardFront } from './workshop.ts';

/**
 * The Peg Pack ceremony in the Avante Carde Shoppe. The pack lifts off the counter, the player
 * tears it along the gilt seam (drag, tap, or Enter), light spills out, and three wisps leave
 * the pack and bloom one by one into the finished Shoppe cards, rarest last. The pack's contents
 * are already committed (`openPack` in meta/mint.ts) before any of this plays: this is
 * presentation only, and skipping or closing it changes nothing but what is on screen.
 */

export type PackCue = 'tear' | 'conjure' | 'reveal';

export interface PackStageOptions {
  readonly pack: readonly PartId[];
  /** PLÖNK RUNs a pack part lasts on the Mint board. */
  readonly runs: number;
  /** `ceremony` plays the sealed pack, the tear and the reveal; `settled` starts face up. */
  readonly mode: 'ceremony' | 'settled';
  /** `page` fills the viewport over the Shoppe; `inline` sits inside it. */
  readonly variant: 'page' | 'inline';
  readonly reducedMotion: boolean;
  /** The Shoppe's pack, so the ceremony's pack can lift off it. */
  readonly from?: DOMRect | null;
  onPick(index: number, part: PartId): void;
  onSkip(): void;
  /** Close the ceremony and leave the cards waiting in the Shoppe. */
  onLater?(): void;
  onCue?(cue: PackCue, rarity: CardRarity): void;
}

export interface PackStage {
  readonly element: HTMLElement;
  /** Begin once the element is in the document (it measures the layout). */
  start(): void;
  /** Stop every timer and animation: the stage has been closed. */
  dispose(): void;
}

const RANK: Readonly<Record<CardRarity, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

/** Where the seam runs, as a share of the pack's height (%). */
const SEAM = 17;
/** Depth of the heat-sealed crimp teeth at the top and bottom of the pack (%). */
const CRIMP = 2.2;
/** A drag past this share of the seam finishes the tear on release. */
const TEAR_COMMIT = 0.55;

/** Sparks thrown when a card turns face up, and how far they fly (px), by rarity. */
const BURST: Readonly<Record<CardRarity, { readonly count: number; readonly reach: number }>> = {
  common: { count: 12, reach: 86 },
  uncommon: { count: 16, reach: 104 },
  rare: { count: 22, reach: 132 },
  epic: { count: 30, reach: 168 },
  legendary: { count: 34, reach: 184 },
};

/** How long a card trembles before it turns over (ms), by rarity: the rarer, the longer. */
const SUSPENSE: Readonly<Record<CardRarity, number>> = {
  common: 90,
  uncommon: 160,
  rare: 360,
  epic: 720,
  legendary: 820,
};

const GOLDEN_ANGLE = 2.399963229728653;
const frac = (value: number): number => value - Math.floor(value);

/** Evenly scattered spark offsets: golden-angle spokes with a fixed jitter, no randomness. */
function scatter(count: number, reach: number, seed: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i + seed * 0.37) * GOLDEN_ANGLE;
    const distance = reach * (0.5 + 0.5 * frac((i + 1) * 0.618034 + seed * 0.29));
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      size: 0.55 + 0.9 * frac(i * 0.4142 + seed * 0.113),
      spin: (i % 2 === 0 ? 1 : -1) * (90 + 160 * frac(i * 0.7071)),
    };
  });
}

/** The torn edge across the seam, left to right, as polygon points in %. */
function seamEdge(): string[] {
  const steps = 26;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const wobble = i === 0 || i === steps ? 0 : (frac(i * 0.618034 + 0.17) * 2 - 1) * 0.9;
    return `${((i / steps) * 100).toFixed(2)}% ${(SEAM + wobble).toFixed(2)}%`;
  });
}

/** A crimped edge of sawtooth teeth at height `y`, pointing away from the pack by `depth`. */
function crimpEdge(y: number, depth: number): string[] {
  const teeth = 18;
  return Array.from({ length: teeth * 2 + 1 }, (_, i) => {
    const x = (i / (teeth * 2)) * 100;
    return `${x.toFixed(2)}% ${(i % 2 === 0 ? y : y + depth).toFixed(2)}%`;
  });
}

const seam = seamEdge();
/** The strip above the seam, and the pouch below it: together they tile the whole pack. */
const FLAP_CLIP = `polygon(${[...crimpEdge(0, CRIMP), ...[...seam].reverse()].join(', ')})`;
const BODY_CLIP = `polygon(${[...seam, ...crimpEdge(100, -CRIMP).reverse()].join(', ')})`;

/** The Shoppe's folio crest. `uid` keeps its gradient id unique when two crests are on screen. */
export function folioCrest(uid: string): string {
  const sky = `folio-sky-${uid}`;
  return `<svg viewBox="0 0 112 72" aria-hidden="true">
    <defs>
      <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3c6ea2" stop-opacity="0.9"/>
        <stop offset="58%" stop-color="#6fa3cd" stop-opacity="0.58"/>
        <stop offset="60%" stop-color="#9e4d33" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#3b2016" stop-opacity="0.92"/>
      </linearGradient>
    </defs>
    <path d="M12 64 V34 A44 30 0 0 1 100 34 V64 Z" fill="url(#${sky})" stroke="#e5c377" stroke-width="1.4"/>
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
  </svg>`;
}

/** The Avante Carde card back: a gilt lattice round the Möbius loop and its two faces. */
const CARD_BACK = `<svg viewBox="0 0 100 140" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <rect x="8" y="8" width="84" height="124" rx="7" fill="none" stroke="#efe0bb" stroke-width="1.1" opacity="0.75"/>
  <rect x="12.5" y="12.5" width="75" height="115" rx="5" fill="none" stroke="#efe0bb" stroke-width="0.6" stroke-dasharray="1.6 2.2" opacity="0.55"/>
  <ellipse cx="50" cy="70" rx="29" ry="39" fill="rgba(18,12,28,0.55)" stroke="#e5c377" stroke-width="1.4"/>
  <ellipse cx="50" cy="70" rx="24.5" ry="34.5" fill="none" stroke="#e5c377" stroke-width="0.6" opacity="0.6"/>
  <g transform="translate(50 70) scale(0.66) translate(-56 -37)">
    <path d="M29 37 C29 26 42 23 50 31 L62 43 C70 51 83 48 83 37 C83 26 70 23 62 31 L50 43 C42 51 29 48 29 37 Z" fill="none" stroke="#f3d893" stroke-width="3" stroke-linecap="round"/>
    <circle cx="37" cy="37" r="6.6" fill="#437bb3" stroke="#f5e3b3" stroke-width="1.6"/>
    <circle cx="37" cy="37" r="2" fill="#eef6ff"/>
    <circle cx="75" cy="37" r="6.6" fill="#b85637" stroke="#f5e3b3" stroke-width="1.6"/>
    <line x1="72.2" y1="35.2" x2="77.8" y2="35.2" stroke="#ffefe4" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="72.2" y1="38.8" x2="77.8" y2="38.8" stroke="#ffefe4" stroke-width="1.5" stroke-linecap="round"/>
  </g>
  <path d="M50 34 l2 4 l-2 4 l-2 -4 Z M50 98 l2 4 l-2 4 l-2 -4 Z" fill="#efe0bb" opacity="0.85"/>
  <path d="M18 18 l3 0 l-3 3 Z M82 18 l-3 0 l3 3 Z M18 122 l3 0 l-3 -3 Z M82 122 l-3 0 l3 -3 Z" fill="#efe0bb" opacity="0.8"/>
  <text x="50" y="25" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="5.2" font-weight="700" letter-spacing="1.6" fill="#efe0bb" opacity="0.85">AVANTE</text>
  <text x="50" y="119.5" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="5.2" font-weight="700" letter-spacing="1.6" fill="#efe0bb" opacity="0.85">CARDE</text>
</svg>`;

/**
 * Plays Web Animations in sequence. Skipping finishes everything in flight and makes every
 * later step instant, so a sequence written with `await` simply runs to its end at once.
 */
class Timeline {
  private fast = false;
  private disposed = false;
  private readonly live = new Set<Animation>();
  private readonly waits = new Set<() => void>();

  get skipping(): boolean {
    return this.fast;
  }

  get alive(): boolean {
    return !this.disposed;
  }

  /**
   * Animate `node`. With `settle`, it runs when the animation ends and the animation is then
   * dropped, so the node rests on its stylesheet state; without it, the last frame is held.
   */
  play(
    node: Element,
    frames: Keyframe[],
    timing: KeyframeAnimationOptions,
    settle?: () => void,
  ): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const anim = node.animate(frames, {
      fill: 'both',
      ...timing,
      ...(this.fast ? { duration: 0, delay: 0 } : {}),
    });
    this.live.add(anim);
    return anim.finished.then(
      () => {
        this.live.delete(anim);
        if (settle && !this.disposed) {
          settle();
          anim.cancel();
        }
      },
      () => {
        this.live.delete(anim);
      },
    );
  }

  wait(ms: number): Promise<void> {
    if (this.fast || this.disposed) return Promise.resolve();
    return new Promise((resolve) => {
      const done = (): void => {
        window.clearTimeout(timer);
        this.waits.delete(done);
        resolve();
      };
      const timer = window.setTimeout(done, ms);
      this.waits.add(done);
    });
  }

  skip(): void {
    if (this.fast) return;
    this.fast = true;
    for (const anim of [...this.live]) anim.finish();
    for (const done of [...this.waits]) done();
  }

  dispose(): void {
    this.disposed = true;
    for (const anim of [...this.live]) anim.cancel();
    for (const done of [...this.waits]) done();
  }
}

interface Slot {
  readonly index: number;
  readonly part: PartId;
  readonly rarity: CardRarity;
  readonly root: HTMLElement;
  readonly travel: HTMLElement;
  readonly card: HTMLElement;
  readonly flipper: HTMLElement;
  readonly flash: HTMLElement;
  readonly select: HTMLButtonElement;
}

type Phase = 'sealed' | 'tearing' | 'revealing' | 'ready';

export function packStage(options: PackStageOptions): PackStage {
  const { pack, runs, mode, variant, reducedMotion } = options;
  const tl = new Timeline();
  const cue = (name: PackCue, rarity: CardRarity): void => {
    if (tl.alive) options.onCue?.(name, rarity);
  };

  const rarities = pack.map((id) => itemRarity('part', id));
  const best = rarities.reduce<CardRarity>((top, r) => (RANK[r] > RANK[top] ? r : top), 'common');

  const stage = el('div', `pack-ceremony pc-tint rarity-${best} is-${variant}`);
  if (reducedMotion) stage.classList.add('is-calm');

  // Atmosphere: rotating rays tinted by the pack's best card, and drifting gilt dust.
  const rays = el('div', 'pc-rays');
  const glitter = el('div', 'pc-glitter');
  for (const node of [rays, glitter]) node.setAttribute('aria-hidden', 'true');
  if (variant === 'page') stage.append(rays, glitter);

  // Heading
  const head = el('header', 'pc-head');
  const kicker = el('span', 'pc-kicker', 'Avante Carde Folio');
  const title = el('strong', 'pc-title');
  const sub = el('span', 'pc-sub');
  head.append(kicker, title, sub);
  const announce = el('p', 'sr-only');
  announce.setAttribute('aria-live', 'polite');
  stage.append(head, announce);

  const skipAnim = button('Skip ▸▸', 'pc-skip-anim', (event) => {
    event.stopPropagation();
    tl.skip();
  });
  skipAnim.hidden = true;
  if (variant === 'page') stage.append(skipAnim);

  // Arena: the pack and the row of cards share the middle of the stage.
  const arena = el('div', 'pc-arena');
  const fx = el('div', 'pc-fx');
  fx.setAttribute('aria-hidden', 'true');

  // --- The pack ---
  const lift = el('div', 'pc-pack-lift');
  const float = el('div', 'pc-pack-float');
  const packBtn = el('button', 'pc-pack');
  packBtn.type = 'button';
  packBtn.dataset.autofocus = '';
  packBtn.setAttribute('aria-label', 'Tear open the Peg Pack');
  const shadow = el('span', 'pc-pack-shadow');
  const body = el('span', 'pc-pack-body');
  body.style.clipPath = BODY_CLIP;
  const crest = el('span', 'pc-pack-crest');
  crest.innerHTML = folioCrest('ceremony');
  body.append(
    el('span', 'pc-foil'),
    el('span', 'pc-pack-badge', `Curated · 1 of ${pack.length}`),
    crest,
    el('strong', 'pc-pack-title', 'Peg Pack'),
    el('span', 'pc-pack-sub', `${pack.length} curios · ${runs} runs`),
    el('span', 'pc-pack-mark', 'Avante Carde'),
  );
  const leak = el('span', 'pc-leak');
  const flap = el('span', 'pc-flap');
  flap.style.clipPath = FLAP_CLIP;
  flap.append(el('span', 'pc-foil'), el('span', 'pc-flap-notch'));
  const seamLine = el('span', 'pc-seam');
  seamLine.append(el('span', 'pc-seam-burn'), el('span', 'pc-seam-spark'));
  for (const node of [shadow, body, leak, flap, seamLine]) node.setAttribute('aria-hidden', 'true');
  packBtn.append(shadow, body, leak, flap, seamLine);
  const hint = el('span', 'pc-hint', 'Swipe across the seam to tear');
  hint.setAttribute('aria-hidden', 'true');
  float.append(packBtn, hint);
  lift.append(float);

  const light = el('div', 'pc-light');
  light.setAttribute('aria-hidden', 'true');

  // --- The cards: the finished Shoppe face, with the Avante Carde back ---
  const row = el('div', 'pc-row');
  row.setAttribute('role', 'radiogroup');
  row.setAttribute('aria-label', 'Curios in this pack');
  const slots: Slot[] = pack.map((part, index) => {
    const rarity = rarities[index]!;
    const def = PARTS[part];
    const root = el('div', `pc-slot pc-tint rarity-${rarity}`);
    root.style.setProperty('--i', String(index));
    const travel = el('div', 'pc-travel');
    const aura = el('span', 'pc-aura');
    aura.setAttribute('aria-hidden', 'true');
    const card = el('div', `card card-part is-joker rarity-${rarity} pc-card`);
    card.dataset.part = part;
    const flipper = el('div', 'card-flipper');
    const front = el('span', 'card-face card-front');
    fillCardFront(front, { id: part, kind: 'part', name: def.name });
    const back = el('span', 'card-face card-back pc-back');
    back.innerHTML = CARD_BACK;
    flipper.append(front, back);
    card.append(flipper);
    card.setAttribute('aria-hidden', 'true');
    const flash = el('span', 'pc-flash');
    flash.setAttribute('aria-hidden', 'true');
    travel.append(aura, card, flash);
    const select = button('', 'pc-select', () => choose(index));
    select.setAttribute('role', 'radio');
    select.setAttribute('aria-checked', 'false');
    select.setAttribute('aria-label', `${def.name}, ${RARITY_LABEL[rarity]}`);
    select.disabled = true;
    root.append(travel, select);
    attachCardTilt(select, card);
    return { index, part, rarity, root, travel, card, flipper, flash, select };
  });
  row.append(...slots.map((slot) => slot.root));
  row.addEventListener('keydown', (event) => {
    if (phase !== 'ready') return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (selected + step + slots.length) % slots.length;
    choose(next);
    slots[next]!.select.focus();
  });

  arena.append(light, lift, row, fx);
  stage.append(arena);

  // --- The placard under the row: the chosen card's effect and the decision ---
  const dock = el('div', 'pc-dock');
  const placard = el('div', 'pc-placard pc-tint');
  placard.setAttribute('aria-live', 'polite');
  const meta = el('div', 'pc-placard-meta');
  const pill = el('span', 'pc-rarity');
  meta.append(pill, el('span', 'pc-meta-note', `Peg part · lasts ${runs} runs`));
  const name = el('strong', 'pc-placard-name');
  const text = el('p', 'pc-placard-text item-description');
  placard.append(meta, name, text);
  const actions = el('div', 'pc-actions');
  const place = button('Place on board', 'btn btn-primary pc-place', () => {
    if (phase !== 'ready') return;
    options.onPick(selected, pack[selected]!);
  });
  const skipFolio = button('Skip folio', 'btn pc-skip-folio', () => {
    if (phase === 'ready') options.onSkip();
  });
  actions.append(place, skipFolio);
  if (variant === 'page' && options.onLater) {
    const later = button('Decide later', 'btn pc-later', () => options.onLater?.());
    actions.append(later);
  }
  dock.append(placard, actions);
  stage.append(dock);

  let phase: Phase = mode === 'ceremony' ? 'sealed' : 'ready';
  let selected = 0;

  function choose(index: number): void {
    selected = index;
    const slot = slots[index]!;
    for (const other of slots) {
      const on = other === slot;
      other.root.classList.toggle('is-selected', on);
      other.select.setAttribute('aria-checked', String(on));
      other.select.tabIndex = on ? 0 : -1;
    }
    const def = PARTS[slot.part];
    placard.className = `pc-placard pc-tint rarity-${slot.rarity}`;
    placard.dataset.part = slot.part;
    pill.textContent = RARITY_LABEL[slot.rarity];
    name.textContent = def.name;
    text.textContent = def.summary;
    place.setAttribute('aria-label', `Place ${def.name} on the Mint board`);
  }

  /** The card a reveal should end on: the rarest, and the latest of equals. */
  const finale = (): number =>
    slots.reduce(
      (top, slot) => (RANK[slot.rarity] >= RANK[slots[top]!.rarity] ? slot.index : top),
      0,
    );

  function setHeading(state: Phase): void {
    if (state === 'ready') {
      title.textContent = `Choose 1 of ${pack.length} Curios`;
      sub.textContent = `Lasts ${runs} runs · carried into every PLÖNK RUN`;
    } else if (state === 'revealing') {
      title.textContent = 'The folio opens…';
      sub.textContent = 'Tap anywhere to reveal at once';
    } else {
      title.textContent = 'Tear open your Peg Pack';
      sub.textContent = `${pack.length} curios sealed inside`;
    }
  }

  function becomeReady(): void {
    phase = 'ready';
    stage.classList.remove('is-revealing');
    stage.classList.add('is-ready');
    skipAnim.hidden = true;
    setHeading('ready');
    for (const slot of slots) {
      slot.root.classList.add('is-shown', 'is-revealed');
      slot.card.classList.add('is-face-up');
      slot.select.disabled = false;
    }
    choose(finale());
    announce.textContent = `Peg Pack opened: ${slots
      .map((slot) => `${PARTS[slot.part].name} (${RARITY_LABEL[slot.rarity]})`)
      .join(', ')}.`;
  }

  // --- Tearing ---
  let tear = 0;
  let dragFrom: { x: number; width: number } | null = null;
  let moved = 0;
  let hintTimer = 0;

  const setTear = (value: number): void => {
    tear = Math.max(tear, Math.min(1, value));
    packBtn.style.setProperty('--tear', tear.toFixed(3));
  };

  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    stage.classList.remove('is-hinting');
    if (phase !== 'sealed') return;
    hintTimer = window.setTimeout(() => {
      if (phase === 'sealed') stage.classList.add('is-hinting');
    }, 1400);
  };

  packBtn.addEventListener('pointerdown', (event) => {
    if (phase !== 'sealed' || event.button > 0) return;
    const rect = packBtn.getBoundingClientRect();
    dragFrom = { x: event.clientX, width: rect.width };
    moved = 0;
    packBtn.setPointerCapture(event.pointerId);
    stage.classList.remove('is-hinting');
    packBtn.classList.add('is-dragging');
  });
  packBtn.addEventListener('pointermove', (event) => {
    if (!dragFrom || phase !== 'sealed') return;
    const dx = event.clientX - dragFrom.x;
    moved = Math.max(moved, Math.abs(dx));
    if (tear === 0 && Math.abs(dx) > 4) packBtn.classList.toggle('from-right', dx < 0);
    setTear(Math.abs(dx) / (dragFrom.width * 0.8));
    if (tear >= 1) {
      dragFrom = null;
      packBtn.classList.remove('is-dragging');
      void finishTear();
    }
  });
  const release = (): void => {
    if (!dragFrom) return;
    dragFrom = null;
    packBtn.classList.remove('is-dragging');
    if (phase !== 'sealed') return;
    if (moved < 6 || tear >= TEAR_COMMIT) void finishTear();
    else armHint();
  };
  packBtn.addEventListener('pointerup', release);
  packBtn.addEventListener('pointercancel', release);
  packBtn.addEventListener('click', (event) => {
    // Pointer presses are handled above; this is Enter or Space.
    if (event.detail === 0 && phase === 'sealed') void finishTear();
  });
  packBtn.addEventListener('lostpointercapture', release);

  // Pointer tilt on the sealed pack, like the Shoppe's pack on the counter.
  packBtn.addEventListener('pointermove', (event) => {
    if (reducedMotion || event.pointerType === 'touch' || dragFrom || phase !== 'sealed') return;
    const rect = packBtn.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    packBtn.style.setProperty('--rx', `${((0.5 - ny) * 10).toFixed(2)}deg`);
    packBtn.style.setProperty('--ry', `${((nx - 0.5) * 12).toFixed(2)}deg`);
    packBtn.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
  });
  packBtn.addEventListener('pointerleave', () => {
    packBtn.style.removeProperty('--rx');
    packBtn.style.removeProperty('--ry');
    packBtn.style.removeProperty('--mx');
  });

  /** Arena-relative centre of an element's box. */
  const centreOf = (node: Element): { x: number; y: number } => {
    const a = arena.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2 - a.left, y: r.top + r.height / 2 - a.top };
  };

  async function finishTear(): Promise<void> {
    if (phase !== 'sealed') return;
    phase = 'tearing';
    window.clearTimeout(hintTimer);
    stage.classList.remove('is-hinting');
    if (tear < 1) {
      packBtn.classList.add('is-auto');
      setTear(1);
      await tl.wait(reducedMotion ? 120 : 380);
    }
    if (!tl.alive) return;
    await burst();
  }

  /** The flap comes away, light pours out, and three wisps leave for the card slots. */
  async function burst(): Promise<void> {
    phase = 'revealing';
    stage.classList.add('is-torn', 'is-revealing');
    setHeading('revealing');
    skipAnim.hidden = false;
    // Keep keyboard focus in the dialog: the pack it was on is about to go.
    if (document.activeElement === packBtn) skipAnim.focus({ preventScroll: true });
    packBtn.disabled = true;
    cue('tear', best);

    const a = arena.getBoundingClientRect();
    const p = packBtn.getBoundingClientRect();
    const mouth = { x: p.left + p.width / 2 - a.left, y: p.top + (p.height * SEAM) / 100 - a.top };

    if (reducedMotion) {
      await Promise.all([
        tl.play(
          flap,
          [{ opacity: 1, visibility: 'visible' }, { opacity: 0 }],
          { duration: 220 },
          () => {},
        ),
        tl.play(lift, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 120 }, () =>
          stage.classList.add('is-pack-gone'),
        ),
      ]);
      for (const slot of revealOrder()) {
        if (!tl.alive) return;
        await revealCalm(slot);
      }
      if (tl.alive) becomeReady();
      focusChoice();
      return;
    }

    // The flap: from wherever the drag left it, up and away.
    const dir = packBtn.classList.contains('from-right') ? -1 : 1;
    const peeled = getComputedStyle(flap).transform;
    void tl.play(
      flap,
      [
        { transform: peeled === 'none' ? 'none' : peeled, opacity: 1, visibility: 'visible' },
        {
          offset: 0.35,
          transform: `translate(${dir * 46}px, -64px) rotate(${dir * -22}deg)`,
          opacity: 1,
          visibility: 'visible',
        },
        {
          transform: `translate(${dir * 150}px, -150px) rotate(${dir * -58}deg)`,
          opacity: 0,
          visibility: 'visible',
        },
      ],
      { duration: 760, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
      () => {},
    );
    void tl.play(
      packBtn,
      [
        { translate: '0 0', scale: '1' },
        { translate: '0 7px', scale: '0.97' },
        { translate: '0 -4px', scale: '1.015' },
        { translate: '0 0', scale: '1' },
      ],
      { duration: 340, easing: 'ease-out' },
      () => {},
    );

    // A flash at the mouth, and a column of light standing up out of it.
    const flare = el('span', 'pc-flare');
    flare.style.left = `${mouth.x}px`;
    flare.style.top = `${mouth.y}px`;
    fx.append(flare);
    void tl
      .play(
        flare,
        [
          { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1 },
          { transform: 'translate(-50%, -50%) scale(2.6)', opacity: 0 },
        ],
        { duration: 700, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
      )
      .then(() => flare.remove());
    light.style.left = `${mouth.x}px`;
    light.style.top = `${mouth.y}px`;
    void tl.play(
      light,
      [
        { transform: 'translate(-50%, -100%) scaleY(0)', opacity: 0 },
        { offset: 0.3, transform: 'translate(-50%, -100%) scaleY(1)', opacity: 0.95 },
        { transform: 'translate(-50%, -100%) scaleY(1.06)', opacity: 0 },
      ],
      { duration: 1500, easing: 'ease-out' },
    );
    throwSparks(fx, mouth, BURST[best].count, BURST[best].reach * 0.9, 7, 'pc-spark is-gold');

    await tl.wait(190);
    if (!tl.alive) return;

    // Three wisps fly from the mouth to their slots and wait there.
    const orbs = slots.map((slot, i) => {
      const target = centreOf(slot.root);
      const orb = el('span', `pc-orb pc-tint rarity-${slot.rarity}`);
      orb.append(el('span', 'pc-orb-core'));
      fx.append(orb);
      const arc = Math.min(mouth.y - 40, (mouth.y + target.y) / 2 - 90);
      const midX = (mouth.x + target.x) / 2 + (target.x - mouth.x) * 0.15;
      const frames: Keyframe[] = [
        { transform: `translate(${mouth.x}px, ${mouth.y}px) scale(0.3)`, opacity: 0 },
        { offset: 0.12, opacity: 1 },
        { offset: 0.5, transform: `translate(${midX}px, ${arc}px) scale(1.15)` },
        { transform: `translate(${target.x}px, ${target.y}px) scale(1)`, opacity: 1 },
      ];
      const timing = { duration: 640, delay: i * 80, easing: 'cubic-bezier(0.3, 0.7, 0.25, 1)' };
      void tl.play(orb, frames, timing);
      // A short comet tail behind each wisp.
      for (let t = 1; t <= 3; t++) {
        const ghost = el('span', 'pc-orb is-ghost');
        ghost.style.setProperty('--fade', String(1 - t * 0.24));
        fx.append(ghost);
        void tl
          .play(ghost, frames, { ...timing, delay: timing.delay + t * 34 })
          .then(() => ghost.remove());
      }
      slot.root.dataset.orb = String(i);
      return orb;
    });

    await tl.wait(150);
    if (!tl.alive) return;
    // The emptied pack sinks away.
    void tl.play(
      lift,
      [
        { transform: 'none', opacity: 1, filter: 'none' },
        { transform: 'translateY(46px) scale(0.86)', opacity: 0, filter: 'blur(3px)' },
      ],
      { duration: 560, easing: 'cubic-bezier(0.5, 0, 0.75, 0.6)' },
      () => stage.classList.add('is-pack-gone'),
    );

    await tl.wait(700);
    for (const slot of revealOrder()) {
      if (!tl.alive) return;
      await bloom(slot, orbs[slot.index]!);
    }
    await tl.wait(560);
    if (!tl.alive) return;
    for (const orb of orbs) orb.remove();
    becomeReady();
    focusChoice();
  }

  /** Commons first, the rarest last; equal rarities keep pack order. */
  const revealOrder = (): Slot[] =>
    [...slots].sort((x, y) => RANK[x.rarity] - RANK[y.rarity] || x.index - y.index);

  /**
   * A wisp gathers sparks and blooms into a card back, the card trembles (longer when rarer),
   * then turns face up in a burst of its rarity's colour. Returns as the card turns, so the
   * next wisp can begin while this one's sparks are still falling.
   */
  async function bloom(slot: Slot, orb: HTMLElement): Promise<void> {
    const at = { x: slot.root.offsetWidth / 2, y: slot.root.offsetHeight / 2 };
    const sparks = el('span', 'pc-sparks');
    slot.root.append(sparks);

    // Gather: the wisp swells into its rarity's colour as sparks rush in.
    orb.classList.add('is-charging');
    cue('conjure', slot.rarity);
    gatherSparks(sparks, 12, 92, slot.index + 3);
    await tl.wait(300);
    if (!tl.alive) return;

    // Bloom: the card back unfolds out of the light.
    void tl
      .play(orb, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out' })
      .then(() => orb.remove());
    slot.root.classList.add('is-shown');
    await tl.play(
      slot.travel,
      [
        {
          transform: 'scale(0.06) rotate(-210deg)',
          opacity: 0,
          filter: 'brightness(3.2) blur(5px)',
        },
        {
          offset: 0.58,
          transform: 'scale(1.07) rotate(5deg)',
          opacity: 1,
          filter: 'brightness(1.5) blur(0px)',
        },
        { transform: 'scale(1) rotate(0deg)', opacity: 1, filter: 'brightness(1) blur(0px)' },
      ],
      { duration: 540, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
      () => {},
    );
    if (!tl.alive) return;

    // Suspense: rarer cards hold on, shaking, as their glow builds.
    const hold = SUSPENSE[slot.rarity];
    slot.root.classList.add('is-charging');
    if (!tl.skipping && RANK[slot.rarity] >= RANK.rare) {
      const shakes = Math.max(4, Math.round(hold / 60));
      const frames: Keyframe[] = Array.from({ length: shakes + 1 }, (_, i) => {
        const amp = i === shakes ? 0 : (1.2 + (3.2 * i) / shakes) * (i % 2 === 0 ? 1 : -1);
        return { rotate: `${amp.toFixed(2)}deg`, translate: `${(amp * 0.6).toFixed(2)}px 0` };
      });
      await tl.play(slot.travel, frames, { duration: hold, easing: 'linear' }, () => {});
    } else {
      await tl.wait(hold);
    }
    if (!tl.alive) return;

    // Turn: the face comes up; at the edge-on moment, the burst.
    void tl.play(
      slot.flipper,
      [
        { transform: 'rotateY(180deg) scale(1)' },
        { offset: 0.5, transform: 'rotateY(90deg) scale(1.12)' },
        { transform: 'rotateY(0deg) scale(1)' },
      ],
      { duration: 500, easing: 'cubic-bezier(0.3, 0.55, 0.2, 1)' },
      () => slot.card.classList.add('is-face-up'),
    );
    await tl.wait(250);
    if (!tl.alive) return;
    slot.root.classList.remove('is-charging');
    slot.root.classList.add('is-revealed');
    cue('reveal', slot.rarity);
    void tl.play(
      slot.flash,
      [
        { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 0.95 },
        { transform: 'translate(-50%, -50%) scale(1.9)', opacity: 0 },
      ],
      { duration: 620, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
    );
    void tl.play(
      slot.travel,
      [{ scale: '1' }, { scale: '1.07' }, { scale: '1' }],
      { duration: 380, easing: 'ease-out' },
      () => {},
    );
    const { count, reach } = BURST[slot.rarity];
    throwSparks(sparks, at, count, reach, slot.index + 11, 'pc-spark');
    if (RANK[slot.rarity] >= RANK.rare) shake(RANK[slot.rarity] >= RANK.epic ? 7 : 3.5);
    void tl.wait(1000).then(() => sparks.remove());
    await tl.wait(230);
  }

  /** Reduced motion: each card simply fades in face up, one after another. */
  async function revealCalm(slot: Slot): Promise<void> {
    slot.card.classList.add('is-face-up');
    slot.root.classList.add('is-shown', 'is-revealed');
    cue('reveal', slot.rarity);
    await tl.play(slot.travel, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }, () => {});
    await tl.wait(200);
  }

  function shake(amp: number): void {
    const frames: Keyframe[] = [0, 1, -0.8, 0.6, -0.35, 0.15, 0].map((k, i) => ({
      translate: `${(k * amp).toFixed(1)}px ${(((i % 2 === 0 ? -1 : 1) * k * amp) / 2).toFixed(1)}px`,
    }));
    void tl.play(arena, frames, { duration: 340, easing: 'ease-out' }, () => {});
  }

  function throwSparks(
    host: HTMLElement,
    at: { x: number; y: number },
    count: number,
    reach: number,
    seed: number,
    className: string,
  ): void {
    if (tl.skipping) return;
    for (const s of scatter(count, reach, seed)) {
      const spark = el('span', className);
      spark.style.left = `${at.x}px`;
      spark.style.top = `${at.y}px`;
      host.append(spark);
      void tl
        .play(
          spark,
          [
            { transform: `translate(-50%, -50%) scale(${s.size}) rotate(0deg)`, opacity: 1 },
            {
              offset: 0.7,
              opacity: 0.9,
            },
            {
              transform: `translate(calc(-50% + ${s.x.toFixed(1)}px), calc(-50% + ${(s.y + 18).toFixed(1)}px)) scale(0.15) rotate(${s.spin.toFixed(0)}deg)`,
              opacity: 0,
            },
          ],
          { duration: 620 + 260 * s.size, easing: 'cubic-bezier(0.12, 0.8, 0.3, 1)' },
        )
        .then(() => spark.remove());
    }
  }

  function gatherSparks(host: HTMLElement, count: number, reach: number, seed: number): void {
    if (tl.skipping) return;
    const at = { x: host.offsetWidth / 2, y: host.offsetHeight / 2 };
    for (const [i, s] of scatter(count, reach, seed).entries()) {
      const spark = el('span', 'pc-spark is-gather');
      spark.style.left = `${at.x}px`;
      spark.style.top = `${at.y}px`;
      host.append(spark);
      void tl
        .play(
          spark,
          [
            {
              transform: `translate(calc(-50% + ${s.x.toFixed(1)}px), calc(-50% + ${s.y.toFixed(1)}px)) scale(0.3)`,
              opacity: 0,
            },
            { offset: 0.4, opacity: 1 },
            { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
          ],
          { duration: 340, delay: (i % 4) * 22, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)' },
        )
        .then(() => spark.remove());
    }
  }

  function focusChoice(): void {
    if (!tl.alive || variant !== 'page') return;
    slots[selected]?.select.focus({ preventScroll: true });
  }

  // During the reveal, a tap anywhere shows every card at once.
  stage.addEventListener('click', (event) => {
    if (phase !== 'revealing') return;
    if (event.target instanceof Element && event.target.closest('.pc-actions')) return;
    tl.skip();
  });

  return {
    element: stage,
    start() {
      if (mode === 'settled') {
        becomeReady();
        return;
      }
      setHeading('sealed');
      stage.classList.add('is-sealed');
      if (reducedMotion) {
        void tl.play(lift, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }, () => {});
        armHint();
        return;
      }
      // Lift the pack off the Shoppe counter into the middle of the stage.
      const to = packBtn.getBoundingClientRect();
      const from = options.from;
      const frames: Keyframe[] =
        from && from.width > 0 && to.width > 0
          ? [
              {
                transform: `translate(${(from.left + from.width / 2 - (to.left + to.width / 2)).toFixed(1)}px, ${(from.top + from.height / 2 - (to.top + to.height / 2)).toFixed(1)}px) scale(${(from.width / to.width).toFixed(3)})`,
                opacity: 0.5,
              },
              {
                offset: 0.62,
                transform: 'translateY(-16px) scale(1.04) rotate(-2.5deg)',
                opacity: 1,
              },
              { transform: 'none', opacity: 1 },
            ]
          : [
              { transform: 'translateY(70px) scale(0.8)', opacity: 0 },
              {
                offset: 0.62,
                transform: 'translateY(-14px) scale(1.04) rotate(-2deg)',
                opacity: 1,
              },
              { transform: 'none', opacity: 1 },
            ];
      void tl.play(
        lift,
        frames,
        { duration: 780, easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)' },
        () => {},
      );
      armHint();
    },
    dispose() {
      window.clearTimeout(hintTimer);
      tl.dispose();
    },
  };
}

/** Pointer tilt and a sheen that follows the pointer across a face-up card. */
function attachCardTilt(target: HTMLElement, card: HTMLElement): void {
  const reset = (): void => {
    card.classList.remove('is-tilting');
    for (const prop of ['--rx', '--ry', '--mx', '--my']) card.style.removeProperty(prop);
  };
  target.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || !card.classList.contains('is-face-up')) return;
    if (document.documentElement.dataset.motion === 'reduced') return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    card.classList.add('is-tilting');
    card.style.setProperty('--rx', `${((0.5 - ny) * 14).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((nx - 0.5) * 16).toFixed(2)}deg`);
    card.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
  });
  target.addEventListener('pointerleave', reset);
  target.addEventListener('pointercancel', reset);
}
