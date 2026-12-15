import { ABILITIES } from '../core/content/upgrades.ts';
/**
 * Who scored a drop. Every scored ledger event is split into the shares of the things that
 * scored it (a part, its stamp, an Echo Chamber's echo, the seam, the bins, a relic), so the HUD
 * can name each gain as it lands and the receipt can rank what a drop was built on.
 *
 * A source's worth is honest about multipliers: the drop is replayed without that source's
 * operations, and the worth is how much the payout falls. Pure; presentation only.
 */

import {
  ScoreReplay,
  DISCS,
  formatMilli,
  HAZARDS,
  MILLI,
  PARTS,
  RELICS,
  settle,
  splitStampReward,
  STAMPS,
  payoutProduct,
  type AppliedDrop,
  type DropResult,
  type HazardId,
  type LedgerEvent,
  type PartId,
  type ScoreOp,
} from '../core/index.ts';
import { HAZARD_COLORS, PART_COLORS, PIN_GOLD, STAMP_COLORS } from '../render/palette.ts';
import { css } from './models.ts';

export interface Source {
  /** Stable key: `part:mint`, `stamp:gilt`, `hazard:rift`, `relic:…`, `disc:…`, plain, seam, bins. */
  readonly id: string;
  readonly label: string;
  /** CSS colour for its swatch. */
  readonly colour: string;
}

export interface Share {
  readonly source: Source;
  readonly ops: readonly ScoreOp[];
  readonly cash: number;
  readonly continuation?: true;
  readonly payoutFactor?: number;
  /** A gallery card's frame (0 = leftmost) and the way it was read: 1 Blue →, −1 ← Red. */
  readonly slot?: number;
  readonly read?: 1 | -1;
}

/** Where a gallery card hung and which way it was read when it paid. */
export interface GalleryReads {
  /** Its frame, counted from the left from 0. */
  readonly slot: number;
  /** Payments read left to right (a blue chip, Blue →). */
  readonly blue: number;
  /** Payments read right to left (a red chip, ← Red). */
  readonly red: number;
}

export interface ReceiptLine {
  readonly source: Source;
  /** Scored events it had a share in. */
  readonly hits: number;
  readonly chips: number;
  readonly multMilli: number;
  /** Factor in thousandths → applications. A source can pay several different PLONKs. */
  readonly factors: ReadonlyMap<number, number>;
  readonly cash: number;
  /** How much the payout falls if this source's operations are taken out of the drop. */
  readonly worth: number;
  /** For a gallery card: its frame and the directions its payments were read in. */
  readonly gallery?: GalleryReads;
  readonly payoutFactor?: number;
  readonly triggered?: { kind: 'return' | 'spawn' | 'polish'; count: number };
}

export interface Receipt {
  /** Most valuable first. */
  readonly lines: readonly ReceiptLine[];
  readonly chips: number;
  readonly multMilli: number;
  readonly payout: number;
  readonly cash: number;
}

const PLAIN: Source = { id: 'plain', label: 'Plain pegs', colour: css(PIN_GOLD) };
const SEAM: Source = { id: 'seam', label: 'Seam crossings', colour: '#6da8d9' };
const BINS: Source = { id: 'bins', label: 'Bins', colour: '#dfb459' };

const hazardSource = (id: HazardId): Source => ({
  id: `hazard:${id}`,
  label: HAZARDS[id].name,
  colour: css(HAZARD_COLORS[id]),
});
const partSource = (part: PartId): Source => ({
  id: `part:${part}`,
  label: PARTS[part].name,
  colour: css(PART_COLORS[part]),
});

/** One scored event split by source, in the order the simulation built its ops. */
export function sharesOf(
  event: LedgerEvent,
  partAt: (pegId: number) => PartId | undefined,
): Share[] {
  if (!('ops' in event)) return [];
  const shares = baseShares(event, partAt);
  if (!event.credits?.length) return shares;
  // Keep the embedded bonus at the original index. Fractal's second half still belongs to the stamp.
  const split: Share[] = [];
  let offset = 0;
  for (const share of shares) {
    let start = 0,
      emitted = false;
    const append = (ops: readonly ScoreOp[]) => {
      if (!ops.length && (emitted || !share.cash)) return;
      split.push({
        ...share,
        ops,
        cash: emitted ? 0 : share.cash,
        ...(emitted && { continuation: true }),
      });
      emitted = true;
    };
    for (const c of event.credits) {
      const i = c.index - offset;
      if (i < 0 || i >= share.ops.length) continue;
      const op = share.ops[i]!,
        own = share.ops.slice(start, i);
      if (op.kind === 'addChips' && c.op.kind === 'addChips' && op.chips !== c.op.chips)
        own.push({ kind: 'addChips', chips: op.chips - c.op.chips });
      if (op.kind === 'addMult' && c.op.kind === 'addMult' && op.milli !== c.op.milli)
        own.push({ kind: 'addMult', milli: op.milli - c.op.milli });
      append(own);
      split.push({
        source: { id: 'relic:' + c.relic, label: RELICS[c.relic].name, colour: '#c19f66' },
        ops: [c.op],
        slot: c.slot,
        read: c.read,
        cash: 0,
      });
      start = i + 1;
    }
    append(share.ops.slice(start));
    offset += share.ops.length;
  }
  return split;
}
function baseShares(
  event: Extract<LedgerEvent, { ops: readonly ScoreOp[] }>,
  partAt: (pegId: number) => PartId | undefined,
): Share[] {
  const { ops, cash } = event;
  switch (event.kind) {
    case 'transfer':
      return [{ source: partSource(event.part), ops, cash, continuation: true }];
    case 'verdict':
      return [{ source: { id: 'verdict', label: event.label, colour: '#bf7130' }, ops, cash }];
    case 'contact': {
      // A contact's ops are: the peg's own, then an Echo Chamber's repeat, then the style's tail
      // (one op, or for a Fractal a repeat of everything before it).
      let own = ops;
      let ownCash = cash;
      const shares: Share[] = [];
      const stamp = event.stamp;
      if (stamp) {
        const source: Source = {
          id: `stamp:${stamp}`,
          label: STAMPS[stamp].name,
          colour: css(STAMP_COLORS[stamp]),
        };
        const { base, reward } = splitStampReward(stamp, ops, cash);
        own = base.ops;
        ownCash = base.cash;
        shares.push({ source, ...reward });
      }
      const source = event.part
        ? partSource(event.part)
        : event.hazard
          ? hazardSource(event.hazard)
          : PLAIN;
      if (event.echoed) {
        const echo = event.audit?.echo ?? {
          start: Math.floor(own.length / 2),
          count: Math.floor(own.length / 2),
          cash: Math.floor(ownCash / 2),
        };
        return [
          { source, ops: own.slice(0, echo.start), cash: ownCash - echo.cash },
          {
            source: partSource('echoChamber'),
            ops: own.slice(echo.start, echo.start + echo.count),
            cash: echo.cash,
          },
          { source, ops: own.slice(echo.start + echo.count), cash: 0, continuation: true },
          ...shares,
        ];
      }
      return [{ source, ops: own, cash: ownCash }, ...shares];
    }
    case 'pulse': {
      if (event.pulseRelic)
        return [
          {
            source: {
              id: 'relic:' + event.pulseRelic,
              label: RELICS[event.pulseRelic].name,
              colour: '#c19f66',
            },
            ops,
            cash,
          },
        ];
      // A pulse is the pulsing part's doing.
      const part = partAt(event.sourcePegId);
      return [{ source: part ? partSource(part) : PLAIN, ops, cash }];
    }
    case 'stamp':
      return [
        {
          source: {
            id: `stamp:${event.stamp}`,
            label: STAMPS[event.stamp].name,
            colour: css(STAMP_COLORS[event.stamp]),
          },
          ops,
          cash,
        },
      ];
    case 'cross': {
      if (event.tolled) return [{ source: hazardSource('toll'), ops, cash }];
      // The crossing carries the disc design for playback. Its reward comes from the seam.
      if (event.bankShot)
        return [
          { source: partSource('bankShot'), ops: ops.slice(0, 1), cash: 0 },
          { source: SEAM, ops: ops.slice(1), cash },
        ];
      return [{ source: SEAM, ops, cash }];
    }
    case 'upgrade':
      return [
        {
          source: {
            id: (event.landingBonus ? 'disc:' : 'upgrade:') + event.ability,
            label: ABILITIES[event.ability].name + (event.landingBonus ? '' : ' upgrade'),
            colour: '#d7b86a',
          },
          ops,
          cash,
        },
      ];
    case 'relic':
      return [
        {
          source: {
            id: event.cardStamp
              ? `cardStamp:${event.relic}:${event.cardStamp}`
              : `relic:${event.relic}`,
            label: event.cardStamp
              ? `${RELICS[event.relic].name} · ${STAMPS[event.cardStamp].name}`
              : RELICS[event.relic].name,
            colour: event.cardStamp ? css(STAMP_COLORS[event.cardStamp]) : '#c19f66',
          },
          ops,
          cash,
          ...(event.payoutFactor && { payoutFactor: event.payoutFactor }),
          ...(event.slot !== undefined && { slot: event.slot }),
          ...(event.read !== undefined && { read: event.read }),
        },
      ];
    case 'bin': {
      const shares: Share[] = [{ source: BINS, ops: ops.slice(0, event.binOps), cash }];
      const disc = event.copyStamp ? 'carbonCopy' : event.discBonus;
      const bonusEnd = ops.length - Number(!!event.jackpotCollected);
      if (disc)
        shares.push({
          source: { id: `disc:${disc}`, label: DISCS[disc].name, colour: '#96bae8' },
          ops: ops.slice(event.binOps, bonusEnd),
          cash: 0,
        });
      if (event.jackpotCollected)
        shares.push({ source: partSource('jackpotPeg'), ops: ops.slice(bonusEnd), cash: 0 });
      return shares;
    }
  }
}

/** What some ops add, in words: "+35 chips · +0.40 mult · ×1.25 · +$1". */
export function opsText(ops: readonly ScoreOp[], cash = 0): string {
  const factors = new Map<number, number>();
  const { chips, mult } = countOps(ops, factors);
  return summary(chips, mult, factors, cash);
}

// Multiplying a source's factors together invents a multiplier when they hit
// different PLONKs or when additive rewards sit between two boosts.
function countOps(ops: readonly ScoreOp[], factors: Map<number, number>) {
  let chips = 0;
  let mult = 0;
  for (const op of ops) {
    if (op.kind === 'addChips') chips += op.chips;
    else if (op.kind === 'addMult') mult += op.milli;
    else if (op.factorMilli !== MILLI)
      factors.set(op.factorMilli, (factors.get(op.factorMilli) ?? 0) + 1);
  }
  return { chips, mult };
}

const signed = (n: number, text: string): string => `${n < 0 ? '−' : '+'}${text}`;
const preciseMult = (n: number) => formatMilli(n, n % 10 ? 3 : 2);

function summary(
  chips: number,
  mult: number,
  factors: ReadonlyMap<number, number>,
  cash: number,
): string {
  const parts: string[] = [];
  if (chips !== 0) parts.push(signed(chips, `${Math.abs(chips).toLocaleString('en-US')} PLONKS`));
  if (mult !== 0) parts.push(signed(mult, `${preciseMult(Math.abs(mult))} mult`));
  for (const [factor, count] of factors)
    parts.push(`×${preciseMult(factor)}` + (count === 1 ? '' : ` (${count} times)`));
  if (cash !== 0) parts.push(signed(cash, `$${Math.abs(cash)}`));
  return parts.join(' · ');
}

/** A receipt line's additions in words. */
export function lineText(line: ReceiptLine): string {
  const terms = [summary(line.chips, line.multMilli, line.factors, line.cash)];
  if (line.payoutFactor) terms.push('×' + preciseMult(line.payoutFactor) + ' payout');
  if (line.triggered) {
    const { kind, count } = line.triggered;
    if (kind === 'polish') terms.push(`Boosted ${count} peg ${count === 1 ? 'reward' : 'rewards'}`);
    else
      terms.push(
        `${kind === 'return' ? 'Returned' : 'Spawned'} ${count} ${count === 1 ? 'chip' : 'chips'}`,
      );
  }
  return terms.filter(Boolean).join(' · ');
}

/** The live line for one event: each source that scored and what it added. */
export function describe(
  event: LedgerEvent,
  partAt: (pegId: number) => PartId | undefined,
): { readonly shares: readonly Share[]; readonly multiplies: boolean } | null {
  const shares = sharesOf(event, partAt).filter(
    (s) => s.ops.length > 0 || s.cash !== 0 || s.payoutFactor !== undefined,
  );
  if (shares.length === 0) return null;
  const multiplies = shares.some((s) =>
    s.ops.some((op) => op.kind === 'mulMult' && op.factorMilli > MILLI),
  );
  return { shares, multiplies };
}

function tallyRead(reads: GalleryReads | undefined, share: Share): GalleryReads {
  const blue = (reads?.blue ?? 0) + Number(share.read === 1);
  const red = (reads?.red ?? 0) + Number(share.read === -1);
  return { slot: share.slot!, blue, red };
}

/** A gallery line's tag on the receipt: "Frame 2 · Blue → 3 · ← Red 1". */
export function galleryTag(reads: GalleryReads): string {
  const parts = [`Frame ${reads.slot + 1}`];
  if (reads.blue) parts.push(`Blue → ${reads.blue}`);
  if (reads.red) parts.push(`← Red ${reads.red}`);
  return parts.join(' · ');
}

export function dropReceipt(
  drop: DropResult,
  partAt: (pegId: number) => PartId | undefined,
  applied?: AppliedDrop,
): Receipt {
  const frames = drop.ledger.map((event) => ({ event, shares: sharesOf(event, partAt) }));
  const sequence = frames.flatMap((frame) => frame.shares);

  const payoutOf = (skip: string): number => {
    const replay = new ScoreReplay();
    let factor = MILLI;
    for (const { event, shares } of frames) {
      replay.begin(event, skip === 'part:compoundPeg');
      for (const share of shares)
        if (share.source.id !== skip) {
          replay.apply(share.ops);
          if (share.payoutFactor) factor = payoutProduct(factor, share.payoutFactor);
        }
    }
    const tally = replay.total();
    const projected = factor !== MILLI ? { ...tally, mirrorFactor: factor } : tally;
    const payout = settle(projected, drop.settlement.taxMilli).payout;
    return applied
      ? Math.max(0, applied.before + (negativeLaunch ? -payout : payout)) - applied.before
      : payout;
  };
  const negativeLaunch = drop.ledger.some((event) => event.kind === 'launch' && event.dive);
  const whole = applied?.delta ?? drop.settlement.payout;
  type WorkingLine = ReceiptLine & { factors: Map<number, number> };
  const lines = new Map<string, WorkingLine>();
  const rowFor = (source: Source): WorkingLine =>
    lines.get(source.id) ?? {
      source,
      hits: 0,
      chips: 0,
      multMilli: 0,
      factors: new Map(),
      cash: 0,
      worth: 0,
    };
  for (const share of sequence) {
    if (!share.ops.length && !share.cash && !share.payoutFactor) continue;
    const line = rowFor(share.source);
    const added = countOps(share.ops, line.factors);
    const reads = share.slot === undefined ? line.gallery : tallyRead(line.gallery, share);
    lines.set(share.source.id, {
      ...line,
      hits: line.hits + Number(!share.continuation),
      chips: line.chips + added.chips,
      multMilli: line.multMilli + added.mult,
      cash: line.cash + share.cash,
      ...(reads && { gallery: reads }),
      ...(share.payoutFactor && {
        payoutFactor: payoutProduct(line.payoutFactor ?? MILLI, share.payoutFactor),
      }),
    });
  }
  for (const event of drop.ledger) {
    const relic =
      (event.kind === 'contact' || event.kind === 'pulse') && event.polished
        ? 'polarityPolish'
        : event.kind === 'launch' || event.kind === 'split'
          ? event.sourceRelic
          : undefined;
    if (!relic) continue;
    const source = { id: 'relic:' + relic, label: RELICS[relic].name, colour: '#c19f66' };
    const line = rowFor(source);
    const kind =
      relic === 'polarityPolish' ? 'polish' : relic === 'savantEscher' ? 'return' : 'spawn';
    lines.set(source.id, { ...line, triggered: { kind, count: (line.triggered?.count ?? 0) + 1 } });
  }
  const ranked = [...lines.values()]
    .map((line) => ({ ...line, worth: line.hits ? whole - payoutOf(line.source.id) : 0 }))
    .sort((a, b) => Math.abs(b.worth) - Math.abs(a.worth) || b.hits - a.hits);
  return {
    lines: ranked,
    chips: drop.finalTally.chips,
    multMilli: drop.finalTally.multMilli,
    payout: drop.settlement.payout,
    cash: drop.cashEarned,
  };
}
