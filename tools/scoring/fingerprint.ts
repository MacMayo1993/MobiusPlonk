import { createHash } from 'node:crypto';
import { encodeRun } from '../../src/core/index.ts';
import { auditRun, replayCases, replayCommands } from './fixtures.ts';

const hash = (input: unknown) => createHash('sha256').update(JSON.stringify(input)).digest('hex');

export function scoringFingerprints() {
  return replayCases.map(({ loadout, seed }) => {
    const start = auditRun(seed, loadout);
    return {
      loadout,
      seed,
      save: hash(encodeRun(start)),
      drops: replayCommands(start).map(({ at, outcome, state, drop }) => {
        const { ledger, tracks, ...results } = drop;
        const events = ledger.map((event) => {
          // Audit metadata is deliberately separate from the original ordered event contract.
          const original = { ...event } as typeof event & { audit?: unknown };
          delete original.audit;
          return original;
        });
        return {
          at,
          outcome,
          payout: drop.settlement.payout,
          cash: drop.cashEarned,
          replay: hash({ events, tracks, results, state }),
        };
      }),
    };
  });
}
