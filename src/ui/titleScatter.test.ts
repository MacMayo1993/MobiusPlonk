import { afterEach, expect, it, vi } from 'vitest';
import { scatterPoint, scatterTitle } from './titleScatter.ts';

afterEach(() => vi.unstubAllGlobals());

it('leaves from the letter, bends on the way and lands exactly on the peg', () => {
  const at = { x: 0, y: 0 };
  const go = (t: number) => {
    scatterPoint({ x: 10, y: 20 }, { x: 110, y: 420 }, 40, t, at);
    return { ...at };
  };
  expect(go(-0.4)).toEqual({ x: 10, y: 20 });
  expect(go(1).x).toBeCloseTo(110);
  expect(go(1.3).y).toBeCloseTo(420);
  expect(go(0.5).x).toBeGreaterThan(50);
});

it('is thrown outward before it falls, and still meets the peg', () => {
  const at = { x: 0, y: 0 };
  const from = { x: 100, y: 100 };
  const peg = { x: 100, y: 500 };
  scatterPoint(from, peg, 0, 0.25, at, { x: -80, y: -60 });
  expect(at.x).toBeLessThan(40);
  expect(at.y).toBeLessThan(110);
  scatterPoint(from, peg, 0, 1, at, { x: -80, y: -60 });
  expect(at).toEqual(peg);
});

/** A page whose lettering is one solid block, with frames run by hand. */
function page() {
  const frames: ((time: number) => void)[] = [];
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (_, name) =>
      name === 'getImageData'
        ? (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8Array(w * h * 4).fill(255),
          })
        : () => {},
    set: () => true,
  });
  const canvas = { setAttribute() {}, getContext: () => pen, remove: vi.fn() };
  vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844, devicePixelRatio: 1 });
  vi.stubGlobal('document', {
    documentElement: { dataset: { motion: 'reduced' } },
    createElement: () => canvas,
    body: { append() {} },
  });
  vi.stubGlobal('getComputedStyle', () => ({}));
  vi.stubGlobal('requestAnimationFrame', (run: (time: number) => void) => frames.push(run));
  const box = { x: 100, y: 200, left: 100, top: 200, right: 200, bottom: 240 };
  const letter = {
    textContent: 'P',
    getBoundingClientRect: () => ({ ...box, width: 100, height: 40 }),
  };
  return { frames, canvas, letters: [letter as unknown as HTMLElement] };
}

// 200 ms frames are a phone struggling to build the run: the flight stretches, and the page waits.
it.each([16, 200])('finishes once, after every peg is lit, with %i ms frames', (step) => {
  const { frames, canvas, letters } = page();
  const landed = new Set<number>();
  const litAtDone: number[] = [];
  const place = (_: number, out: { x: number; y: number }) => {
    out.x = out.y = 0;
  };
  const start = performance.now();
  scatterTitle(
    letters,
    20,
    place,
    (i) => landed.add(i),
    () => litAtDone.push(landed.size),
  );
  for (let time = start + step; frames.length; time += step) frames.shift()!(time);
  expect(litAtDone).toEqual([20]);
  expect(canvas.remove).toHaveBeenCalledTimes(1);
});

it('still finishes when there is no lettering to throw, after the caller has set up', async () => {
  const { letters } = page();
  const done = vi.fn();
  scatterTitle(letters, 0, () => {}, vi.fn(), done);
  expect(done).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(done).toHaveBeenCalledTimes(1);
});

it('recovers from sustained 10 fps while still lighting every destination', () => {
  const { frames, letters } = page();
  const start = performance.now(),
    done = vi.fn();
  const hit = new Set<number>();
  scatterTitle(
    letters,
    20,
    () => {},
    (i) => hit.add(i),
    done,
  );
  for (let i = 1; i <= 12 && frames.length; i++) frames.shift()!(start + 100 * i);
  expect(hit.size).toBe(20);
  expect(done).toHaveBeenCalledTimes(1);
  expect(frames.length).toBe(0);
});
