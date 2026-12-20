import { runShowcaseJob, type ShowcaseJob } from './showcaseJob.ts';

// The showcase's example searches, off the main thread: each costs a dozen preview drops.
self.onmessage = ({ data }: MessageEvent<{ ticket: number; job: ShowcaseJob }>) => {
  self.postMessage({ ticket: data.ticket, example: runShowcaseJob(data.job) });
};
