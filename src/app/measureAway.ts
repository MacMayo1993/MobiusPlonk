import { collectAway, type AwayReport, type MintState } from '../meta/mint.ts';

let worker: Worker | null = null;

/** The clock queue submits one return at a time. Fall back to the same rules on worker failure. */
export async function measureAway(state: MintState, now: number): Promise<AwayReport | undefined> {
  try {
    worker ??= new Worker(new URL('./mintCalibration.worker.ts', import.meta.url), {
      type: 'module',
    });
    const active = worker;
    return await new Promise<AwayReport | undefined>((resolve, reject) => {
      active.onmessage = (event: MessageEvent<AwayReport | undefined>) => resolve(event.data);
      active.onerror = active.onmessageerror = () => reject(new Error('Calibration worker failed'));
      active.postMessage({ state, now });
    });
  } catch {
    worker?.terminate();
    worker = null;
    return collectAway(state, now).away;
  }
}
