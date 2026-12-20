import { afterEach, describe, expect, it, vi } from 'vitest';
import { STARTER_CABINET as cab, startContract, step, type RunState } from '../core/index.ts';
import { nextDropState } from './relicShowcase.ts';
import { runShowcaseJob, type ShowcaseJob } from './showcaseJob.ts';

/** The Workshop after clearing round one on seed 7, with Brass Resonance just taken. */
function job(): ShowcaseJob {
  const cleared: RunState = step(
    { ...startContract(7), stage: 3, roundScore: 3e9 },
    { type: 'launch', at: 500 },
  ).state;
  const run = { ...cleared, relics: [...cleared.relics, 'brassResonance' as const] };
  return { kind: 'card', next: nextDropState(run), cab, id: 'brassResonance' };
}

/** A stand-in worker: messages cross by structured clone, answers come a task later. */
function fakeWorker(mode: 'answer' | 'fail') {
  const posted: unknown[] = [];
  class FakeWorker {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    onmessageerror: (() => void) | null = null;
    postMessage(data: { ticket: number; job: ShowcaseJob }) {
      const copy = structuredClone(data);
      posted.push(copy);
      setTimeout(() => {
        if (mode === 'fail') this.onerror?.();
        else
          this.onmessage?.({
            data: structuredClone({ ticket: copy.ticket, example: runShowcaseJob(copy.job) }),
          });
      }, 0);
    }
    terminate() {}
  }
  vi.stubGlobal('Worker', FakeWorker);
  return posted;
}

/** A fresh copy of the module: a failed worker is never retried within one. */
async function load() {
  vi.resetModules();
  return import('./offThreadSearch.ts');
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('off-thread showcase search', () => {
  const expected = runShowcaseJob(job());

  afterEach(() => vi.unstubAllGlobals());

  it('takes the worker answer and does no search on this thread', async () => {
    const posted = fakeWorker('answer');
    const { offThreadSearch } = await load();
    const search = offThreadSearch(job());
    expect(search.advance()).toBe(false);
    expect(search.advance()).toBe(false);
    expect(posted).toHaveLength(1);
    await settle();
    expect(search.advance()).toBe(true);
    const found = search.result()!;
    expect(found).toEqual(expected);
    // The cue is still one of the drop's own events after the copy.
    expect(found.drop.ledger).toContain(found.cue);
  });

  it('searches here, one drop a call, when the worker fails, and never tries it again', async () => {
    const posted = fakeWorker('fail');
    const { offThreadSearch } = await load();
    const search = offThreadSearch(job());
    expect(search.advance()).toBe(false);
    await settle();
    while (!search.advance());
    expect(search.result()).toEqual(expected);
    const again = offThreadSearch(job());
    while (!again.advance());
    expect(posted).toHaveLength(1);
    expect(again.result()).toEqual(expected);
  });

  it('searches here with no worker at all', async () => {
    vi.stubGlobal('Worker', undefined);
    const { offThreadSearch } = await load();
    const search = offThreadSearch(job());
    let steps = 1;
    while (!search.advance()) steps++;
    expect(steps).toBeGreaterThan(1);
    expect(search.result()).toEqual(expected);
  });
});
