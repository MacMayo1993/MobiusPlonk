import type { ShowcaseExample, ShowcaseSearch } from './pegShowcase.ts';
import { jobSearch, type ShowcaseJob } from './showcaseJob.ts';

interface Waiting {
  found(example: ShowcaseExample | null): void;
  /** The worker failed: search on this thread instead. */
  failed(): void;
}

let worker: Worker | null = null;
let broken = false;
let tickets = 0;
const waiting = new Map<number, Waiting>();

function searchWorker(): Worker | null {
  if (broken || typeof Worker === 'undefined') return null;
  try {
    if (!worker) {
      const started = new Worker(new URL('./showcaseSearch.worker.ts', import.meta.url), {
        type: 'module',
      });
      started.onmessage = ({
        data,
      }: MessageEvent<{ ticket: number; example: ShowcaseExample | null }>) => {
        const job = waiting.get(data.ticket);
        waiting.delete(data.ticket);
        job?.found(data.example);
      };
      started.onerror = started.onmessageerror = () => giveUp();
      worker = started;
    }
    return worker;
  } catch {
    giveUp();
    return null;
  }
}

/** A worker that fails once is not tried again; every search waiting on it goes on here. */
function giveUp(): void {
  broken = true;
  worker?.terminate();
  worker = null;
  const stranded = [...waiting.values()];
  waiting.clear();
  for (const job of stranded) job.failed();
}

/**
 * A showcase search run in a worker, so a phone's camera move keeps its frames: `advance`
 * only checks for the answer. With no worker it steps the same search here, one preview drop
 * per call, as before. Either way the example is the same: the search is pure.
 */
export function offThreadSearch(job: ShowcaseJob): ShowcaseSearch {
  let here: ShowcaseSearch | null = null;
  let answer: ShowcaseExample | null | undefined;
  let sent = false;
  const local = (): ShowcaseSearch => (here ??= jobSearch(job));
  return {
    advance() {
      if (here) return here.advance();
      if (answer !== undefined) return true;
      if (!sent) {
        sent = true;
        const thread = searchWorker();
        if (!thread) return local().advance();
        const ticket = ++tickets;
        waiting.set(ticket, {
          found: (example) => (answer = example),
          failed: () => void local(),
        });
        try {
          thread.postMessage({ ticket, job });
        } catch {
          // Not clonable: search here.
          waiting.delete(ticket);
          return local().advance();
        }
      }
      return false;
    },
    result: () => (here ? here.result() : (answer ?? null)),
  };
}
