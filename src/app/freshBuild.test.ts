import { expect, it, vi } from 'vitest';
import { builtFiles, createFreshBuild, isNewer } from './freshBuild.ts';

const page = (hash: string) =>
  `<link rel="manifest" href="./plonk.webmanifest" />
   <script type="module" crossorigin src="./assets/index-${hash}.js"></script>
   <link rel="stylesheet" crossorigin href="./assets/index-css1.css">`;
const running = new Set(builtFiles(page('old')));
const settle = () => new Promise((done) => setTimeout(done));

it('reads the hashed files and nothing else', () => {
  expect([...running]).toEqual(['assets/index-old.js', 'assets/index-css1.css']);
});

it('calls a page newer only when it loads a file this one did not', () => {
  expect(isNewer(running, page('new'))).toBe(true);
  expect(isNewer(running, page('old'))).toBe(false);
  // An error page, and the dev server, which has no hashes to compare.
  expect(isNewer(running, '<h1>404</h1>')).toBe(false);
  expect(isNewer(new Set(), page('new'))).toBe(false);
});

it('asks at most once a minute, survives a failure and reports an update once', async () => {
  let clock = 0;
  const fetchPage = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page('old'))
    .mockResolvedValue(page('new'));
  const onReady = vi.fn();
  const fresh = createFreshBuild(running, fetchPage, onReady, () => clock);
  fresh.check();
  fresh.check();
  await settle();
  expect(fetchPage).toHaveBeenCalledTimes(1);
  clock = 60_000;
  fresh.check();
  await settle();
  expect(fresh.ready).toBe(false);
  clock = 120_000;
  fresh.check();
  await settle();
  expect(fresh.ready).toBe(true);
  clock = 180_000;
  fresh.check();
  expect(fetchPage).toHaveBeenCalledTimes(3);
  expect(onReady).toHaveBeenCalledTimes(1);
});
