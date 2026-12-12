import { splitStampReward, type DropResult, type LedgerEvent } from './events.ts';
import { applyOp, settle, START_TALLY, type DropTally } from './scoring.ts';

export interface AppliedDrop {
  readonly before: number;
  readonly requested: number;
  readonly after: number;
  readonly delta: number;
  readonly cashBefore: number;
  readonly dropCash: number;
  readonly cashAfterDrop: number;
  readonly quota: number;
}

function operationCause(event: Extract<LedgerEvent, { ops: unknown }>, index: number) {
  switch (event.kind) {
    case 'cross':
      return event.tolled ? 'turnstile-toll' : 'cross';
    case 'contact': {
      const motifStart =
        event.stamp === 'fractal'
          ? Math.floor(event.ops.length / 2)
          : event.stamp && event.stamp !== 'renaissance'
            ? event.ops.length - 1
            : event.ops.length;
      if (index >= motifStart) return event.stamp === 'fractal' ? 'fractal-repeat' : 'peg-motif';
      const echo = event.audit?.echo;
      if (echo && index >= echo.start && index < echo.start + echo.count) return 'echo-repeat';
      if (event.audit?.hazardOps && index >= event.audit.hazardOps) return 'hazard-repeat';
      return 'direct-contact';
    }
    case 'bin':
      if (index < event.binOps) return 'catcher';
      if (event.jackpotCollected && index === event.ops.length - 1) return 'jackpot';
      return index < event.binOps + (event.audit?.copiedOps ?? 0)
        ? 'carbon-copy-repeat'
        : 'disc-bonus';
    case 'relic':
      if (event.cardStamp) return event.cardStamp === 'fractal' ? 'fractal-repeat' : 'card-motif';
      if (event.proofPegs) return 'euclid-replay';
      if (event.audit?.galtonClosing) return 'galton-closing';
      if (event.relic === 'dittoMark') return 'gallery-repeat';
      if (event.relic === 'savantDali' || event.relic === 'sympatheticBins')
        return 'catcher-repeat';
      return 'relic';
    default:
      return event.kind;
  }
}

function cashSources(event: LedgerEvent) {
  if (!('cash' in event) || !event.cash) return [];
  if (event.kind !== 'contact') {
    if (event.audit?.proof) {
      return event.audit.proof
        .filter(({ cash }) => cash !== 0)
        .map(({ pegId, cash }) => ({ cause: 'euclid-replay', pegId, amount: cash }));
    }
    if (event.kind === 'bin') return [{ cause: 'catcher', amount: event.cash }];
    return [{ cause: operationCause(event, 0), amount: event.cash }];
  }
  const motif = event.stamp ? splitStampReward(event.stamp, event.ops, event.cash).reward.cash : 0;
  const echo = event.audit?.echo?.cash ?? 0;
  const direct = event.cash - motif - echo;
  return [
    ...(direct ? [{ cause: 'direct-contact', amount: direct }] : []),
    ...(echo ? [{ cause: 'echo-repeat', amount: echo }] : []),
    ...(motif
      ? [{ cause: event.stamp === 'fractal' ? 'fractal-repeat' : 'peg-motif', amount: motif }]
      : []),
  ];
}

/** Expand the authoritative ledger on demand, with the same clamping and rounding as gameplay. */
export function traceDrop(drop: DropResult, applied?: AppliedDrop, finalWallet?: number) {
  let tally: DropTally = START_TALLY;
  let cash = 0;
  const events = drop.ledger.map((event, sequence) => {
    const before = tally;
    const cashBefore = cash;
    const proofPegs =
      'ops' in event
        ? event.audit?.proof?.flatMap(({ pegId, ops }) => Array<number>(ops).fill(pegId))
        : undefined;
    const operations =
      'ops' in event
        ? event.ops.map((op, index) => {
            const before = tally;
            tally = { ...tally, ...applyOp(tally, op) };
            return {
              cause: operationCause(event, index),
              op,
              before,
              after: tally,
              ...(proofPegs?.[index] !== undefined && { pegId: proofPegs[index] }),
            };
          })
        : [];
    if ('after' in event) {
      tally = event.after;
      cash += event.cash;
    }
    return {
      sequence,
      event,
      before,
      operations,
      after: tally,
      cashBefore,
      cashAfter: cash,
      cashSources: cashSources(event),
    };
  });
  return {
    events,
    tally,
    settlement: {
      beforeMirror: settle({ chips: tally.chips, multMilli: tally.multMilli }).raw,
      ...drop.settlement,
    },
    cash,
    ...(applied && {
      round: applied,
      ...(finalWallet !== undefined && {
        wallet: { roundClearCash: finalWallet - applied.cashAfterDrop, final: finalWallet },
      }),
    }),
  };
}
