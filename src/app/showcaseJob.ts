import type { Cabinet, PartId, RelicId, RunState } from '../core/index.ts';
import {
  showcaseSearch,
  type ShowcaseExample,
  type ShowcaseHazards,
  type ShowcaseSearch,
} from './pegShowcase.ts';
import { relicShowcaseSearch } from './relicShowcase.ts';

/**
 * A showcase's example search, as plain data so it can be posted to a worker: a part placed
 * on `sockets`, or a card taken, with the run as the next drop sees it (`nextDropState`).
 */
export type ShowcaseJob =
  | {
      readonly kind: 'part';
      readonly run: RunState;
      readonly cab: Cabinet;
      readonly part: PartId;
      readonly sockets: readonly number[];
      /** The hazards it answers, when it answers any. */
      readonly house?: ShowcaseHazards;
    }
  | { readonly kind: 'card'; readonly next: RunState; readonly cab: Cabinet; readonly id: RelicId };

/** The search a job describes, stepped one preview drop at a time. */
export function jobSearch(job: ShowcaseJob): ShowcaseSearch {
  return job.kind === 'part'
    ? showcaseSearch(job.run, job.cab, job.part, job.sockets, job.house)
    : relicShowcaseSearch(job.next, job.cab, job.id);
}

/** The whole search at once: what the worker runs. */
export function runShowcaseJob(job: ShowcaseJob): ShowcaseExample | null {
  const search = jobSearch(job);
  while (!search.advance());
  return search.result();
}
